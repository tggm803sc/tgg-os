package main

import(
 "fmt"
 "io"
 "net/http"
 "net/url"
 "os"
 "os/exec"
 "path/filepath"
 "strconv"
 "strings"
 "testing"
 "time"
)
const firstFixture=`{"repositories":[{"name":"handoff-fixture-one","visibility":"private","branch":"main","url":"https://github.com/tggm803sc/handoff-fixture-one"},{"name":"handoff-fixture-two","visibility":"public","branch":"main","url":"https://github.com/tggm803sc/handoff-fixture-two"}],"privateReadiness":[]}`
const secondFixture=`{"repositories":[{"name":"handoff-conflict","visibility":"private","branch":"other","url":"https://github.com/tggm803sc/handoff-conflict"}],"privateReadiness":[]}`
func TestCatalogMetadataValidation(t *testing.T){
 valid,err:=parseCatalog([]byte(firstFixture));if err!=nil||len(valid.Repositories)!=2{t.Fatal("valid fixture rejected")}
 for _,bad:=range []string{
  `{"repositories":[],"privateReadiness":[],"path":"C:\\private"}`,
  `{"repositories":[{"name":"bad","visibility":"private","branch":"main","url":"https://github.com/other/bad"}],"privateReadiness":[]}`,
  `{"repositories":[{"name":"bad","visibility":"private","branch":"../secret","url":"https://github.com/tggm803sc/bad"}],"privateReadiness":[]}`,
  `{"repositories":[{"name":"bad","visibility":"private","branch":"main","url":"https://github.com/tggm803sc/bad","token":"secret"}],"privateReadiness":[]}`,
  `{"repositories":[],"privateReadiness":[{"gates":[]}]}`,
  `{"repositories":null,"privateReadiness":[]}`,
  `{"repositories":[],"privateReadiness":[]}`+"{}",
  strings.Repeat("x",catalogLimit+1),
 }{if _,err:=parseCatalog([]byte(bad));err==nil{t.Fatal("invalid catalog accepted")}}
 dir:=t.TempDir();selected:=filepath.Join(dir,"catalog.json")
 if err:=os.WriteFile(selected,[]byte(firstFixture),0600);err!=nil{t.Fatal(err)}
 if found,err:=loadCatalog(selected);err!=nil||len(found.Repositories)!=2{t.Fatal("selected JSON rejected")}
 if _,err=loadCatalog("catalog.json");err==nil{t.Fatal("relative input accepted")}
}
func handoffEndpoint(h catalogHandoff)string{
 u,_:=url.Parse(h.url)
 values,_:=url.ParseQuery(strings.TrimPrefix(u.Fragment,"windows?"))
 return "http://127.0.0.1:"+values.Get("catalogPort")+"/catalog/"+values.Get("catalogNonce")
}
func TestOneUseHandoffAndExactOrigin(t *testing.T){
 catalog,_:=parseCatalog([]byte(firstFixture));h,err:=beginHandoff(catalog,5*time.Second);if err!=nil{t.Fatal(err)};defer h.close()
 endpoint:=handoffEndpoint(h)
 request:=func(method,target,origin,body string)(int,string){
  req,_:=http.NewRequest(method,target,strings.NewReader(body));if origin!=""{req.Header.Set("Origin",origin)}
  res,e:=(&http.Client{Timeout:time.Second}).Do(req);if e!=nil{t.Fatal(e)}
  defer res.Body.Close();b,_:=io.ReadAll(res.Body)
  if origin!=catalogOrigin&&res.Header.Get("Access-Control-Allow-Origin")!=""{t.Fatal("unexpected CORS grant")}
  return res.StatusCode,string(b)
 }
 if status,_:=request("GET",endpoint,"https://outside.example","");status!=404{t.Fatal("unexpected response")}
 if status,_:=request("GET",endpoint+"/wrong",catalogOrigin,"");status!=404{t.Fatal("bad token/route")}
 if status,body:=request("GET",endpoint,catalogOrigin,"");status!=200||!strings.Contains(body,"handoff-fixture-one"){t.Fatal("valid one-use data missing")}
 if status,_:=request("GET",endpoint,catalogOrigin,"");status!=410{t.Fatal("handoff replay accepted")}
 if status,_:=request("POST",endpoint+"/ack",catalogOrigin,"arbitrary");status!=400{t.Fatal("invalid result accepted")}
 if status,_:=request("POST",endpoint+"/ack",catalogOrigin,"saved");status!=204{t.Fatal("ack not accepted")}
 select{case status:=<-h.done:if status!="saved"{t.Fatal(status)};case <-time.After(2*time.Second):t.Fatal("no receipt")}
}
func TestCatalogExpiry(t *testing.T){
 catalog,_:=parseCatalog([]byte(firstFixture));h,err:=beginHandoff(catalog,35*time.Millisecond);if err!=nil{t.Fatal(err)};defer h.close()
 select{case status:=<-h.done:if status!="expired"{t.Fatal(status)};case <-time.After(time.Second):t.Fatal("did not expire")}
}

func TestBrowserNativeCatalog(t *testing.T){
 if os.Getenv("TGG_HANDOFF_BROWSER_TEST")!="1"{t.Skip("isolated native browser acceptance only")}
 first,_:=parseCatalog([]byte(firstFixture));second,_:=parseCatalog([]byte(secondFixture))
 if selected:=os.Getenv("TGG_OWNER_CATALOG_TEST_FILE");selected!=""{
  var err error
  first,err=loadCatalog(selected);if err!=nil{t.Fatal("owner-only catalog rejected")}
  expected,e:=strconv.Atoi(os.Getenv("TGG_OWNER_CATALOG_EXPECTED_COUNT"))
  if e!=nil||len(first.Repositories)!=expected{t.Fatal("owner-only count mismatch")}
 }
 a,err:=beginHandoff(first,catalogTTL);if err!=nil{t.Fatal(err)};defer a.close()
 same,err:=beginHandoff(first,catalogTTL);if err!=nil{t.Fatal(err)};defer same.close()
 b,err:=beginHandoff(second,catalogTTL);if err!=nil{t.Fatal(err)};defer b.close()
 cmd:=exec.Command("node","scripts/accept-native-catalog-handoff.mjs")
 cmd.Dir=filepath.Join("..","..")
 cmd.Env=append(os.Environ(),"TGG_HANDOFF_FIRST_URL="+a.url,"TGG_HANDOFF_SAME_URL="+same.url,"TGG_HANDOFF_SECOND_URL="+b.url,"TGG_HANDOFF_EXPECTED_COUNT="+strconv.Itoa(len(first.Repositories)))
 cmd.Stdout=os.Stdout;cmd.Stderr=os.Stderr
 if err=cmd.Run();err!=nil{t.Fatal("native browser handoff interaction failed")}
 for _,item:=range []struct{h catalogHandoff;want string}{{a,"saved"},{same,"unchanged"},{b,"held"}}{
  select{case status:=<-item.h.done:if status!=item.want{t.Fatal("unexpected native receipt")}
  case <-time.After(3*time.Second):t.Fatal("browser did not acknowledge")}
 }
 fmt.Printf("PASS: one-use native local handoff confirmed %d approved metadata rows; differing existing catalog preserved.\n",len(first.Repositories))
}
