//go:build windows

package main

import(
 "crypto/sha256"
 "errors"
 "fmt"
 "os"
 "os/exec"
 "path/filepath"
 "strings"
 "syscall"
 "unsafe"
)

const(
 idYes=6
 idNo=7
 idCancel=2
 choiceYesNo=0x04
 choiceYesNoCancel=0x03
)
func localBase()(string,error){
 base:=os.Getenv("LOCALAPPDATA")
 if !filepath.IsAbs(base)||len(filepath.VolumeName(base))!=2||filepath.VolumeName(base)[1]!=':'{return "",errors.New("local per-user AppData unavailable")}
 return filepath.Clean(base),nil
}
var user32=syscall.NewLazyDLL("user32.dll")
var shell32=syscall.NewLazyDLL("shell32.dll")
var kernel32=syscall.NewLazyDLL("kernel32.dll")
func dialog(text string,buttons uint32,defaultNo bool)int{
 caption,_:=syscall.UTF16PtrFromString("TGG OS Workspace")
 message,_:=syscall.UTF16PtrFromString(text)
 style:=buttons|0x20
 if defaultNo{style|=0x100}
 res,_,_:=user32.NewProc("MessageBoxW").Call(0,uintptr(unsafe.Pointer(message)),uintptr(unsafe.Pointer(caption)),uintptr(style))
 return int(res)
}
func showInfo(text string){caption,_:=syscall.UTF16PtrFromString("TGG OS Workspace");message,_:=syscall.UTF16PtrFromString(text);user32.NewProc("MessageBoxW").Call(0,uintptr(unsafe.Pointer(message)),uintptr(unsafe.Pointer(caption)),0x40)}
func openBrowser()error{return openBrowserAt(workspaceURL)}
func openBrowserAt(destination string)error{
 if destination!=workspaceURL&&!strings.HasPrefix(destination,workspaceURL+"?catalogPort="){return errors.New("unrecognized workspace destination")}
 verb,_:=syscall.UTF16PtrFromString("open")
 target,_:=syscall.UTF16PtrFromString(destination)
 res,_,_:=shell32.NewProc("ShellExecuteW").Call(0,uintptr(unsafe.Pointer(verb)),uintptr(unsafe.Pointer(target)),0,0,1)
 if res<=32{return errors.New("could not open the default browser")}
 return nil
}
func startSelf(exe string,args ...string)error{
 cmd:=exec.Command(exe,args...)
 cmd.SysProcAttr=&syscall.SysProcAttr{HideWindow:true,CreationFlags:0x08000000}
 if err:=cmd.Start();err!=nil{return err}
 return cmd.Process.Release()
}
func namedStop()(string,error){
 base,err:=localBase();if err!=nil{return "",err}
 hash:=sha256.Sum256([]byte(strings.ToLower(installRoot(base))))
 return fmt.Sprintf("Local\\TGG.OS.Workspace.Preview.Stop.%x",hash[:12]),nil
}
func stopSignal()(<-chan struct{},func(),error){
 name,err:=namedStop();if err!=nil{return nil,nil,err}
 ptr,_:=syscall.UTF16PtrFromString(name)
 handle,_,callErr:=kernel32.NewProc("CreateEventW").Call(0,1,0,uintptr(unsafe.Pointer(ptr)))
 if handle==0{return nil,nil,callErr}
 if errors.Is(callErr,syscall.Errno(183)){kernel32.NewProc("CloseHandle").Call(handle);return nil,nil,errors.New("owned preview stop event already exists")}
 stop:=make(chan struct{})
 go func(){kernel32.NewProc("WaitForSingleObject").Call(handle,0xffffffff);close(stop)}()
 return stop,func(){kernel32.NewProc("SetEvent").Call(handle);<-stop;kernel32.NewProc("CloseHandle").Call(handle)},nil
}
func signalStop()error{
 name,err:=namedStop();if err!=nil{return err}
 ptr,_:=syscall.UTF16PtrFromString(name)
 handle,_,callErr:=kernel32.NewProc("OpenEventW").Call(0x0002,0,uintptr(unsafe.Pointer(ptr)))
 if handle==0{
  if errors.Is(callErr,syscall.Errno(2)){return nil} // no owned preview is running
  return errors.New("could not signal owned preview")
 }
 defer kernel32.NewProc("CloseHandle").Call(handle)
 res,_,_:=kernel32.NewProc("SetEvent").Call(handle)
 if res==0{return errors.New("could not stop owned preview")}
 return nil
}

// One fixed script: no interpolation of shell code or arbitrary arguments.
// Path arrives in ENV as data, and all shortcut names/actions are fixed.
const shortcutScript = `
$ErrorActionPreference='Stop'
$ws=New-Object -ComObject WScript.Shell
$exe=[IO.Path]::GetFullPath($env:TGG_OS_INSTALL_EXE)
$work=[IO.Path]::GetDirectoryName($exe)
$programs=$ws.SpecialFolders.Item('Programs')
$startup=$ws.SpecialFolders.Item('Startup')
if ([string]::IsNullOrWhiteSpace($programs) -or [string]::IsNullOrWhiteSpace($startup)){throw 'Missing per-user shortcut locations'}
$open=Join-Path $programs 'TGG OS Workspace.lnk'
$settings=Join-Path $programs 'TGG OS Startup Settings.lnk'
$boot=Join-Path $startup 'TGG OS Workspace Startup.lnk'
function Check-Owned([string]$file,[string]$arguments) {
 if (!(Test-Path -LiteralPath $file)) { return $false }
 $link=$ws.CreateShortcut($file)
 if (![string]::Equals($link.TargetPath,$exe,[StringComparison]::OrdinalIgnoreCase) -or $link.Arguments -cne $arguments){throw 'Unrelated link already exists; left untouched'}
 return $true
}
function New-Owned([string]$file,[string]$arguments,[string]$description) {
 if (Check-Owned $file $arguments){return}
 $link=$ws.CreateShortcut($file)
 $link.TargetPath=$exe
 $link.Arguments=$arguments
 $link.WorkingDirectory=$work
 $link.Description=$description
 $link.Save()
}
function Remove-Owned([string]$file,[string]$arguments) {
 if (Check-Owned $file $arguments){Remove-Item -LiteralPath $file}
}
switch -CaseSensitive ($env:TGG_OS_LINK_ACTION) {
 'install-menu' {
  if (!(Test-Path -LiteralPath $programs)){[void](New-Item -ItemType Directory -Path $programs)}
  [void](Check-Owned $open '--open')
  [void](Check-Owned $settings '--settings')
  New-Owned $open '--open' 'Open the TGG OS Workspace'
  New-Owned $settings '--settings' 'Enable or disable TGG OS at Windows sign-in'
 }
 'startup-on' {if (!(Test-Path -LiteralPath $startup)){[void](New-Item -ItemType Directory -Path $startup)};New-Owned $boot '--startup' 'Open only TGG OS at Windows sign-in'}
 'startup-off' {Remove-Owned $boot '--startup'}
 'startup-status' {if(Check-Owned $boot '--startup'){'enabled'}else{'disabled'}}
 'uninstall-links' {
  [void](Check-Owned $open '--open')
  [void](Check-Owned $settings '--settings')
  [void](Check-Owned $boot '--startup')
  Remove-Owned $boot '--startup'
  Remove-Owned $open '--open'
  Remove-Owned $settings '--settings'
 }
 default {throw 'Unknown shortcut action'}
}
`
func links(exe,action string)(string,error){
 switch action{case "install-menu","startup-on","startup-off","startup-status","uninstall-links":default:return "",errors.New("unknown shortcut action")}
 root:=os.Getenv("SystemRoot")
 if !filepath.IsAbs(root){return "",errors.New("Windows PowerShell location unavailable")}
 ps:=filepath.Join(root,"System32","WindowsPowerShell","v1.0","powershell.exe")
 if !regular(ps){return "",errors.New("Windows PowerShell unavailable")}
 cmd:=exec.Command(ps,"-NoProfile","-NonInteractive","-Command",shortcutScript)
 cmd.Env=append(os.Environ(),"TGG_OS_INSTALL_EXE="+exe,"TGG_OS_LINK_ACTION="+action)
 cmd.SysProcAttr=&syscall.SysProcAttr{HideWindow:true,CreationFlags:0x08000000}
 out,err:=cmd.Output()
 if err!=nil{return "",errors.New("shortcut action failed: existing unrelated links or Windows permissions may be blocking it")}
 return strings.TrimSpace(string(out)),nil
}
