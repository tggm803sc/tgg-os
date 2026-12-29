package main

import (
 "bytes"
 "context"
 "embed"
 "errors"
 "io"
 "io/fs"
 "mime"
 "net"
 "net/http"
 "path"
 "strings"
 "time"
)

const previewAddr = "127.0.0.1:3002"
const workspaceURL = "http://127.0.0.1:3002/#windows"

//go:embed bundle
var embedded embed.FS

func tggIdentity(body []byte) bool {
 text:=strings.ToLower(string(body))
 // Accept the existing local OS before the launcher marker is available,
 // but never treat an unrelated listener or an arbitrary HTTP 200 as TGG.
 return strings.Contains(text,"<title>tgg os</title>") &&
  strings.Contains(text,`id="root"`) &&
  (strings.Contains(text,`name="tgg-app" content="tgg-os"`) ||
   (strings.Contains(text,"tgg os — one system for the whole tgg suite")&&strings.Contains(text,`type="module"`)))
}

func bundleFS() (fs.FS,error) {
 sub,err:=fs.Sub(embedded,"bundle")
 if err!=nil{return nil,err}
 index,err:=fs.ReadFile(sub,"index.html")
 if err!=nil||!tggIdentity(index){return nil,errors.New("embedded TGG OS build unavailable")}
 return sub,nil
}

func previewHandler(content fs.FS) http.Handler {
 statusHandler:=serviceStatusHandler(checkService)
 return http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
  w.Header().Set("X-Content-Type-Options","nosniff")
  w.Header().Set("Referrer-Policy","no-referrer")
  w.Header().Set("X-Frame-Options","DENY")
  w.Header().Set("Cache-Control","no-store")
  if r.Host!="127.0.0.1:3002" && r.Host!="localhost:3002" {http.Error(w,"local workspace only",http.StatusForbidden);return}
  if r.URL.Path==serviceStatusPath {statusHandler(w,r);return}
  if r.Method!=http.MethodGet&&r.Method!=http.MethodHead{w.Header().Set("Allow","GET, HEAD");http.Error(w,"static preview only",http.StatusMethodNotAllowed);return}
  name:=strings.TrimPrefix(r.URL.Path,"/")
  if name==""{name="index.html"}
  if name=="gravity/"{name="gravity/index.html"}
  if !fs.ValidPath(name)||strings.Contains(name,"\\")||strings.Contains(name,"\x00")||name=="source-placeholder.txt"{http.NotFound(w,r);return}
  for _,part:=range strings.Split(name,"/"){if strings.HasPrefix(part,"."){http.NotFound(w,r);return}}
  info,err:=fs.Stat(content,name)
  if err!=nil||info.IsDir(){http.NotFound(w,r);return}
  data,err:=fs.ReadFile(content,name)
  if err!=nil{http.NotFound(w,r);return}
  if name=="index.html"{w.Header().Set("X-TGG-Workspace","embedded-launcher")}
  if typ:=mime.TypeByExtension(path.Ext(name));typ!=""{w.Header().Set("Content-Type",typ)}
  http.ServeContent(w,r,name,time.Time{},bytes.NewReader(data))
 })
}

// A direct, unauthenticated loopback observation. No redirects, proxies,
// cookies, alternate addresses or model/private-service probes.
func probeAt(addr string) string {
 conn,err:=net.DialTimeout("tcp4",addr,250*time.Millisecond)
 if err!=nil{return "vacant"}
 conn.Close()
 tr:=&http.Transport{Proxy:nil,DialContext:(&net.Dialer{Timeout:500*time.Millisecond}).DialContext,DisableKeepAlives:true}
 defer tr.CloseIdleConnections()
 client:=http.Client{Transport:tr,Timeout:1200*time.Millisecond,CheckRedirect:func(*http.Request,[]*http.Request)error{return errors.New("redirect refused")}}
 response,err:=client.Get("http://"+addr+"/")
 if err!=nil{return "occupied"}
 defer response.Body.Close()
 body,err:=io.ReadAll(io.LimitReader(response.Body,65537))
 if err!=nil||len(body)>65536||response.StatusCode!=200||!tggIdentity(body){return "occupied"}
 return "tgg-os"
}

func ensurePreview(probe func()string,start func()error,wait func(time.Duration)) error {
 switch probe(){case "tgg-os":return nil;case "occupied":return errors.New("port 3002 belongs to an unrecognized service; left untouched")}
 // Exclusive loopback listen is the final race guard. If another launcher
 // wins the bind, it alone keeps running; no existing process is killed.
 if err:=start();err!=nil{return err}
 for i:=0;i<24;i++{
  switch probe(){case "tgg-os":return nil;case "occupied":return errors.New("unrecognized service appeared; left untouched")}
  wait(250*time.Millisecond)
 }
 return errors.New("TGG OS preview did not become ready")
}

func serveListener(content fs.FS,listener net.Listener,stop <-chan struct{}) error {
 server:=&http.Server{Handler:previewHandler(content),ReadHeaderTimeout:3*time.Second,IdleTimeout:30*time.Second,MaxHeaderBytes:16*1024}
 done:=make(chan struct{})
 defer close(done)
 go func(){
  select{case <-stop:
   ctx,cancel:=context.WithTimeout(context.Background(),3*time.Second);defer cancel();server.Shutdown(ctx)
  case <-done:}
 }()
 err:=server.Serve(listener)
 if errors.Is(err,http.ErrServerClosed){return nil}
 return err
}
