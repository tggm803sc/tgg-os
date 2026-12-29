package main

import(
 "bytes"
 "context"
 "crypto/rand"
 "encoding/hex"
 "encoding/json"
 "errors"
 "fmt"
 "io"
 "net"
 "net/http"
 "net/url"
 "os"
 "path/filepath"
 "regexp"
 "runtime"
 "strings"
 "sync"
 "time"
)

const catalogLimit=100000
const catalogTTL=60*time.Second
const catalogOrigin="http://127.0.0.1:3002"
type repositoryMetadata struct{Name string `json:"name"`;Visibility string `json:"visibility"`;Branch string `json:"branch"`;URL string `json:"url"`}
type readinessMetadata struct{Title string `json:"title"`;Gates []string `json:"gates"`}
type operatorCatalog struct{Repositories []repositoryMetadata `json:"repositories"`;PrivateReadiness []readinessMetadata `json:"privateReadiness"`}
var repoPattern=regexp.MustCompile(`^[A-Za-z0-9._-]{1,100}$`)
func validRepo(name string)bool{return repoPattern.MatchString(name)&&name!="."&&name!=".."}
func validBranch(s string)bool{
 if len(s)==0||len(s)>255||strings.ContainsAny(s,"~^:?*[\\")||strings.Contains(s,"..")||strings.Contains(s,"@{")||strings.Contains(s,"//"){return false}
 for _,r:=range s{if r<=32||r==127{return false}}
 for _,part:=range strings.Split(s,"/"){if part==""||strings.HasPrefix(part,".")||strings.HasSuffix(part,".")||strings.HasSuffix(part,".lock"){return false}}
 return true
}
func validGate(s string)bool{
 if s==""{return true}
 if len(s)>1000||!strings.HasPrefix(s,"https://github.com/tggm803sc/"){return false}
 u,err:=url.Parse(s);if err!=nil||u.Scheme!="https"||u.Host!="github.com"||u.User!=nil||u.RawQuery!=""||strings.Contains(u.EscapedPath(),"%")||strings.Contains(u.Path,"\\"){return false}
 parts:=strings.Split(u.Path,"/")
 return len(parts)>2&&parts[1]=="tggm803sc"&&validRepo(parts[2])
}
func exactCatalogKeys(data json.RawMessage,fields ...string)bool{
 var row map[string]json.RawMessage
 if json.Unmarshal(data,&row)!=nil||len(row)!=len(fields){return false}
 for _,name:=range fields{if _,ok:=row[name];!ok{return false}}
 return true
}
func parseCatalog(data []byte)(operatorCatalog,error){
 var catalog operatorCatalog
 if len(data)>catalogLimit{return catalog,errors.New("catalog exceeds metadata limit")}
 data=bytes.TrimPrefix(data,[]byte{0xef,0xbb,0xbf})
 if !exactCatalogKeys(data,"repositories","privateReadiness"){return catalog,errors.New("invalid operator registry shape")}
 var raw struct{Repositories []json.RawMessage;PrivateReadiness []json.RawMessage}
 if json.Unmarshal(data,&raw)!=nil{return catalog,errors.New("invalid operator registry shape")}
 for _,row:=range raw.Repositories{if !exactCatalogKeys(row,"name","visibility","branch","url"){return catalog,errors.New("invalid repository shape")}}
 for _,row:=range raw.PrivateReadiness{if !exactCatalogKeys(row,"title","gates"){return catalog,errors.New("invalid readiness shape")}}
 decoder:=json.NewDecoder(bytes.NewReader(data));decoder.DisallowUnknownFields()
 if err:=decoder.Decode(&catalog);err!=nil{return catalog,errors.New("invalid metadata-only catalog")}
 var trailing any
 if err:=decoder.Decode(&trailing);!errors.Is(err,io.EOF){return catalog,errors.New("invalid catalog trailing data")}
 if catalog.Repositories==nil||catalog.PrivateReadiness==nil||len(catalog.Repositories)>100||len(catalog.PrivateReadiness)>100{return catalog,errors.New("invalid operator registry")}
 seen:=map[string]bool{}
 for _,row:=range catalog.Repositories{
  key:=strings.ToLower(row.Name)
  if !validRepo(row.Name)||seen[key]||!validBranch(row.Branch)||row.URL!="https://github.com/tggm803sc/"+row.Name||(row.Visibility!="public"&&row.Visibility!="private"&&row.Visibility!="internal"){return catalog,errors.New("invalid metadata row")}
  seen[key]=true
 }
 for _,row:=range catalog.PrivateReadiness{
  if len(row.Title)>200||row.Gates==nil||len(row.Gates)>5{return catalog,errors.New("invalid readiness row")}
  for _,r:=range row.Title{if r<32||r==127{return catalog,errors.New("invalid readiness title")}}
  for _,gate:=range row.Gates{if !validGate(gate){return catalog,errors.New("invalid readiness gate")}}
 }
 return catalog,nil
}
func loadCatalog(path string)(operatorCatalog,error){
 if !filepath.IsAbs(path)||!strings.EqualFold(filepath.Ext(path),".json")||!regular(path){return operatorCatalog{},errors.New("select an explicit local regular JSON catalog file")}
 if runtime.GOOS=="windows"&&(len(filepath.VolumeName(path))!=2||filepath.VolumeName(path)[1]!=':'){return operatorCatalog{},errors.New("network or device paths are not allowed")}
 f,err:=os.Open(path);if err!=nil{return operatorCatalog{},errors.New("selected catalog could not be read")};defer f.Close()
 data,err:=io.ReadAll(io.LimitReader(f,catalogLimit+1));if err!=nil{return operatorCatalog{},errors.New("catalog read failed")}
 return parseCatalog(data)
}

type catalogHandoff struct{url string;done <-chan string;close func()}
func beginHandoff(catalog operatorCatalog,ttl time.Duration)(catalogHandoff,error){
 // Bind a temporary one-file relay, not another permanent OS/Connect service.
 listener,err:=net.Listen("tcp4","127.0.0.1:0");if err!=nil{return catalogHandoff{},err}
 data,err:=json.Marshal(catalog);if err!=nil||len(data)>catalogLimit{listener.Close();return catalogHandoff{},errors.New("canonical catalog exceeds size limit")}
 nonceBytes:=make([]byte,32)
 if _,err=rand.Read(nonceBytes);err!=nil{listener.Close();return catalogHandoff{},err}
 nonce:=hex.EncodeToString(nonceBytes)
 address:=listener.Addr().String()
 port:=listener.Addr().(*net.TCPAddr).Port
 endpoint:="/catalog/"+nonce
 result:=make(chan string,1)
 var mu sync.Mutex
 served,acked:=false,false
 server:=&http.Server{ReadHeaderTimeout:2*time.Second,IdleTimeout:2*time.Second,MaxHeaderBytes:8*1024}
 server.Handler=http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
  if r.Host!=address||r.Header.Get("Origin")!=catalogOrigin||r.URL.RawQuery!=""||(r.URL.Path!=endpoint&&r.URL.Path!=endpoint+"/ack"){http.NotFound(w,r);return}
  w.Header().Set("Access-Control-Allow-Origin",catalogOrigin)
  w.Header().Set("Vary","Origin")
  w.Header().Set("Cache-Control","no-store")
  w.Header().Set("X-Content-Type-Options","nosniff")
  w.Header().Set("Referrer-Policy","no-referrer")
  mu.Lock();defer mu.Unlock()
  if r.URL.Path==endpoint&&r.Method=="GET" {
   if served{http.Error(w,"handoff used",410);return}
   served=true
   w.Header().Set("Content-Type","application/json")
   w.Write(data)
   return
  }
  if r.URL.Path==endpoint+"/ack"&&r.Method=="POST"&&served&&!acked{
   value,err:=io.ReadAll(io.LimitReader(r.Body,33))
   status:=string(value)
   if err!=nil||len(value)>32||(status!="saved"&&status!="unchanged"&&status!="held"&&status!="rejected"&&status!="failed"){http.Error(w,"invalid outcome",400);return}
   acked=true
   w.WriteHeader(http.StatusNoContent)
   result<-status
   return
  }
  http.Error(w,"handoff unavailable",405)
 })
 go func(){server.Serve(listener)}()
 var once sync.Once
 closed:=make(chan struct{})
 stop:=func(){once.Do(func(){close(closed);ctx,cancel:=context.WithTimeout(context.Background(),time.Second);defer cancel();server.Shutdown(ctx)})}
 completed:=make(chan string,1)
 go func(){timer:=time.NewTimer(ttl);defer timer.Stop();select{case value:=<-result:completed<-value;case <-timer.C:completed<-"expired";case <-closed:completed<-"expired"};stop()}()
 return catalogHandoff{url:fmt.Sprintf("%s?catalogPort=%d&catalogNonce=%s",workspaceURL,port,nonce),done:completed,close:stop},nil
}
func importCatalog(exe,path string)error{
 catalog,err:=loadCatalog(path);if err!=nil{return err}
 if err=prepare(exe);err!=nil{return err}
 handoff,err:=beginHandoff(catalog,catalogTTL);if err!=nil{return err}
 defer handoff.close()
 if err=openBrowserAt(handoff.url);err!=nil{return err}
 status:=<-handoff.done
 report:=struct{Status string `json:"catalogStatus"`;Count int `json:"repositoryCount"`}{status,len(catalog.Repositories)}
 json.NewEncoder(os.Stdout).Encode(report)
 switch status{case "saved","unchanged":return nil;case "held":return errors.New("existing catalog differs; left unchanged, use Workspace import and explicit Save if replacement is intended");default:return errors.New("catalog handoff not confirmed by the browser")}
}
