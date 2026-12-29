package main

import(
 "encoding/json"
 "errors"
 "fmt"
 "net"
 "os"
 "path/filepath"
 "time"
)

var buildRevision="development"
func ownedExe()(string,error){
 base,err:=localBase();if err!=nil{return "",err}
 root,err:=checkInstallPath(base,false)
 if err!=nil||!ownsInstall(root){return "",errors.New("TGG OS launcher is not installed or is not recognized")}
 return filepath.Join(root,launcherFile),nil
}
func installAction(src,startup string)(string,error){
 if startup!="on"&&startup!="off"{return "",errors.New("choose startup on or off explicitly")}
 if _,err:=bundleFS();err!=nil{return "",err}
 base,err:=localBase();if err!=nil{return "",err}
 exe,err:=installOwned(src,base);if err!=nil{return "",err}
 if _,err=links(exe,"install-menu");err!=nil{return "",err}
 if _,err=links(exe,"startup-"+startup);err!=nil{return "",err}
 return exe,nil
}
func uninstallAction(src string)error{
 base,err:=localBase();if err!=nil{return err}
 root:=installRoot(base)
 if !exists(root){return nil}
 checked,err:=checkInstallPath(base,false);if err!=nil{return err}
 if !ownsInstall(checked){return errors.New("unrecognized launcher files; nothing removed")}
 exe:=filepath.Join(root,launcherFile)
 if sameFilePath(src,exe){return errors.New("close installed launcher and run your downloaded TGG-OS-Setup.exe --uninstall")}
 if err=signalStop();err!=nil{return err}
 if _,err=links(exe,"uninstall-links");err!=nil{return err}
 return removeOwnedInstall(root)
}
func prepare(exe string)error{
 if _,err:=bundleFS();err!=nil{return err}
 return ensurePreview(func()string{return probeAt(previewAddr)},func()error{return startSelf(exe,"--serve")},time.Sleep)
}
func serve()error{
 content,err:=bundleFS();if err!=nil{return err}
 // Bind before creating the stop event. Losing a simultaneous bind must
 // not signal or terminate another already running instance.
 listener,err:=net.Listen("tcp4",previewAddr);if err!=nil{return err}
 defer listener.Close()
 stop,cleanup,err:=stopSignal();if err!=nil{return err};defer cleanup()
 return serveListener(content,listener,stop)
}
func open(exe string)error{
 if err:=prepare(exe);err!=nil{return err}
 return openBrowser()
}
func status()error{
 installed:=false
 startup:="not-installed"
 if exe,err:=ownedExe();err==nil{
  installed=true
  startup="unavailable"
  if value,err:=links(exe,"startup-status");err==nil&&(value=="enabled"||value=="disabled"){startup=value}
 }
 return json.NewEncoder(os.Stdout).Encode(map[string]any{"schema":ownerSchema,"revision":buildRevision,"installed":installed,"startup":startup,"preview":probeAt(previewAddr)})
}
func settings()error{
 exe,err:=ownedExe();if err!=nil{return err}
 result:=dialog("Start TGG OS automatically when you sign into Windows?\n\nYes: enable TGG OS startup.\nNo: disable TGG OS startup.\nCancel: no change.\n\nOnly the workspace opens; private AI, file and bridge services are not started or unlocked.",choiceYesNoCancel,true)
 switch result{
 case idYes:_,err=links(exe,"startup-on")
 case idNo:_,err=links(exe,"startup-off")
 default:return nil
 }
 if err==nil{showInfo("Startup setting saved for this Windows user. To uninstall, run your downloaded TGG-OS-Setup.exe --uninstall. Your projects and private services remain unchanged.")}
 return err
}
func interactive(src string)error{
 base,err:=localBase();if err!=nil{return err}
 dst:=filepath.Join(installRoot(base),launcherFile)
 if sameFilePath(src,dst){
  owned,err:=ownedExe();if err!=nil{return err};return open(owned)
 }
 if exists(dst)||exists(filepath.Join(installRoot(base),ownerFile)){
  exe,err:=ownedExe();if err!=nil{return err}
  answer:=dialog("TGG OS is already installed for this Windows user.\n\nYes: open the existing launcher.\nNo: uninstall the existing launcher.\nCancel: do nothing.\n\nTo update, uninstall the old launcher first, then reopen the new setup.",choiceYesNoCancel,false)
  if answer==idYes{return startSelf(exe,"--open")}
  if answer==idNo&&dialog("Uninstall the TGG OS launcher, its Start Menu shortcuts and startup entry? Project files, saves and private services will not be removed.",choiceYesNo,true)==idYes{return uninstallAction(src)}
  return nil
 }
 if dialog("Install TGG OS Workspace for this Windows user?\n\nNo administrator permissions, no system changes. The same TGG OS opens on loopback. Connect, SkyDrive, Ollama and other private services will not be installed or started.",choiceYesNo,true)!=idYes{return nil}
 startup:="off"
 if dialog("Open TGG OS automatically as soon as you sign into Windows?\n\nYou can change this in TGG OS Startup Settings in the Start Menu.",choiceYesNo,true)==idYes{startup="on"}
 exe,err:=installAction(src,startup);if err!=nil{return err}
 if dialog("TGG OS Workspace installed.\n\nOpen the workspace now?\n\nStartup: "+startup+"\nStart Menu: TGG OS Workspace and TGG OS Startup Settings.",choiceYesNo,false)==idYes{return startSelf(exe,"--open")}
 return nil
}

// Closed action grammar: no URLs, paths, shell commands or arbitrary args.
func parseAction(args []string)(string,string,error){
 if len(args)==0{return "interactive","",nil}
 if len(args)==2&&args[0]=="--import-catalog"&&args[1]!=""{return "import-catalog",args[1],nil}
 if len(args)==3&&args[0]=="--install"&&args[1]=="--startup"&&(args[2]=="on"||args[2]=="off"){return "install",args[2],nil}
 if len(args)==1{
  switch args[0]{case "--open","--startup","--prepare","--serve","--stop","--enable-startup","--disable-startup","--settings","--status","--uninstall":return args[0][2:],"",nil}
 }
 return "","",errors.New("unknown or incomplete launcher option")
}
func run(args []string,exe string)error{
 action,option,err:=parseAction(args);if err!=nil{return err}
 switch action{
 case "interactive":return interactive(exe)
 case "install":_,err=installAction(exe,option);return err
 case "uninstall":return uninstallAction(exe)
 case "settings":return settings()
 case "import-catalog":return importCatalog(exe,option)
 case "status":return status()
 case "serve":return serve()
 case "prepare":return prepare(exe)
 case "stop":return signalStop()
 case "open":return open(exe)
 case "startup":
  installed,err:=ownedExe();if err!=nil{return err}
  if !sameFilePath(exe,installed){return errors.New("startup requires the owned installed launcher")}
  return open(installed)
 case "enable-startup","disable-startup":
  installed,err:=ownedExe();if err!=nil{return err}
  mode:="startup-off";if action=="enable-startup"{mode="startup-on"}
  _,err=links(installed,mode);return err
 }
 return errors.New("unsupported launcher action")
}
func main(){
 exe,err:=os.Executable()
 if err==nil{err=run(os.Args[1:],exe)}
 if err!=nil{
  action,_,_:=parseAction(os.Args[1:])
  message:="TGG OS: "+err.Error()
  fmt.Fprintln(os.Stderr,message)
  if action=="interactive"||action=="open"||action=="startup"||action=="settings"{showInfo(message)}
  os.Exit(1)
 }
}
