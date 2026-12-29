package main

import(
 "io/fs"
 "net"
 "net/http"
 "net/http/httptest"
 "os"
 "path/filepath"
 "strings"
 "testing"
 "testing/fstest"
 "time"
)
const testIndex=`<title>TGG OS</title><meta name="tgg-app" content="tgg-os"><div id="root"></div><script type="module" src="/assets/main.js"></script>`
func fixtureFS()fs.FS{return fstest.MapFS{"index.html":&fstest.MapFile{Data:[]byte(testIndex)},"assets/main.js":&fstest.MapFile{Data:[]byte("fixture")},"gravity/index.html":&fstest.MapFile{Data:[]byte("gravity")},"source-placeholder.txt":&fstest.MapFile{Data:[]byte("stub")}}}
func TestStaticHandler(t *testing.T){
 handler:=previewHandler(fixtureFS())
 for _,row:=range []struct{method,path,host string;status int}{
  {"GET","/","127.0.0.1:3002",200},{"HEAD","/assets/main.js","localhost:3002",200},{"GET","/gravity/","127.0.0.1:3002",200},
  {"GET","/assets/","127.0.0.1:3002",404},{"GET","/not-present","127.0.0.1:3002",404},
  {"GET","/../secret","127.0.0.1:3002",404},{"GET","/%2e%2e/secret","127.0.0.1:3002",404},
  {"GET","/source-placeholder.txt","127.0.0.1:3002",404},{"POST","/","127.0.0.1:3002",405},
  {"GET","/","outsider.example:3002",403},{"GET","/","127.0.0.1:4000",403},
 }{
  req:=httptest.NewRequest(row.method,row.path,nil);req.Host=row.host
  res:=httptest.NewRecorder();handler.ServeHTTP(res,req)
  if res.Code!=row.status{t.Errorf("%s %s -> %d want %d",row.method,row.path,res.Code,row.status)}
  if res.Header().Get("Access-Control-Allow-Origin")!=""{t.Fatal("unexpected CORS grant")}
 }
}
func TestIdentityAndProbe(t *testing.T){
 if !tggIdentity([]byte(testIndex)){t.Fatal("known marker must match")}
 old:=`<title>TGG OS</title><meta name="description" content="TGG OS — one system for the whole TGG suite."><div id="root"></div><script type="module"></script>`
 if !tggIdentity([]byte(old)){t.Fatal("existing OS must be reusable")}
 for _,bad:=range []string{"<title>TGG OS</title>","{\"ok\":true}","<title>Other</title><meta name=\"tgg-app\" content=\"tgg-os\"><div id=\"root\"></div>"}{
  if tggIdentity([]byte(bad)){t.Fatal("unrelated listener accepted")}
 }
 for _,row:=range []struct{body string;status int;want string}{{testIndex,200,"tgg-os"},{"other",200,"occupied"},{testIndex,302,"occupied"},{strings.Repeat("a",65537),200,"occupied"}}{
  srv:=httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){w.WriteHeader(row.status);w.Write([]byte(row.body))}))
  got:=probeAt(strings.TrimPrefix(srv.URL,"http://"));srv.Close()
  if got!=row.want{t.Errorf("probe %d got %s",row.status,got)}
 }
}
func TestPrepareReusesKnownAndRefusesUnknown(t *testing.T){
 for _,row:=range []struct{observed []string;startint int;bad bool}{
  {[]string{"tgg-os"},0,false},{[]string{"occupied"},0,true},
  {[]string{"vacant","vacant","tgg-os"},1,false},{[]string{"vacant","occupied"},1,true},
 }{
  i,calls:=0,0
  err:=ensurePreview(func()string{v:=row.observed[i];if i<len(row.observed)-1{i++};return v},func()error{calls++;return nil},func(time.Duration){})
  if calls!=row.startint||(err!=nil)!=row.bad{t.Fatalf("calls %d err %v",calls,err)}
 }
}
func TestLoopbackLifecycle(t *testing.T){
 listener,err:=net.Listen("tcp4","127.0.0.1:0");if err!=nil{t.Fatal(err)}
 stop:=make(chan struct{});done:=make(chan error,1)
 go func(){done<-serveListener(fixtureFS(),listener,stop)}()
 req,_:=http.NewRequest("GET","http://"+listener.Addr().String()+"/",nil);req.Host="127.0.0.1:3002"
 res,err:=(&http.Client{Timeout:time.Second}).Do(req)
 if err!=nil{t.Fatal(err)}
 res.Body.Close();if res.StatusCode!=200{t.Fatal(res.Status)}
 close(stop)
 select{case err:=<-done:if err!=nil{t.Fatal(err)};case <-time.After(5*time.Second):t.Fatal("owned preview did not stop")}
}
func TestOwnedInstallUninstallPreservesOtherFiles(t *testing.T){
 tmp:=t.TempDir();src:=filepath.Join(tmp,"setup.exe");if err:=os.WriteFile(src,[]byte("test launcher bytes"),0700);err!=nil{t.Fatal(err)}
 exe,err:=installOwned(src,tmp);if err!=nil{t.Fatal(err)}
 root:=installRoot(tmp)
 if exe!=filepath.Join(root,launcherFile)||!ownsInstall(root){t.Fatal("missing ownership")}
 if same,err:=installOwned(src,tmp);err!=nil||same!=exe{t.Fatal("idempotent install failed")}
 other:=filepath.Join(root,"do-not-touch.txt");os.WriteFile(other,[]byte("preserve"),0600)
 os.WriteFile(src,[]byte("different bytes"),0700)
 if _,err:=installOwned(src,tmp);err==nil{t.Fatal("unexpected overwrite")}
 if err:=removeOwnedInstall(root);err!=nil{t.Fatal(err)}
 if exists(exe)||exists(filepath.Join(root,ownerFile)){t.Fatal("owned files not removed")}
 if b,err:=os.ReadFile(other);err!=nil||string(b)!="preserve"{t.Fatal("unrelated data modified")}
}
func TestUnknownInstallPreserved(t *testing.T){
 tmp:=t.TempDir();src:=filepath.Join(tmp,"setup.exe");os.WriteFile(src,[]byte("setup"),0700)
 root,err:=checkInstallPath(tmp,true);if err!=nil{t.Fatal(err)}
 unrelated:=filepath.Join(root,launcherFile);os.WriteFile(unrelated,[]byte("unrelated"),0600)
 if _,err=installOwned(src,tmp);err==nil{t.Fatal("overwrote unowned file")}
 if err=removeOwnedInstall(root);err==nil{t.Fatal("removed unowned file")}
 b,_:=os.ReadFile(unrelated);if string(b)!="unrelated"{t.Fatal("unowned file changed")}
}
func TestClosedCommandGrammar(t *testing.T){
 for _,args:=range [][]string{{},{"--install","--startup","on"},{"--install","--startup","off"},{"--import-catalog","C:\\fixture.json"},{"--open"},{"--status"},{"--disable-startup"},{"--uninstall"},{"--prepare"},{"--serve"},{"--stop"}}{
  if _,_,err:=parseAction(args);err!=nil{t.Fatal(args,err)}
 }
 for _,args:=range [][]string{{"--install"},{"--install","--startup","maybe"},{"--open","http://evil"},{"--startup","--install"},{"--shell","cmd.exe"},{"--import-catalog"},{"--import-catalog","file.json","--replace"},{"--uninstall","C:\\Users"}}{
  if _,_,err:=parseAction(args);err==nil{t.Fatal("unexpected action",args)}
 }
}
