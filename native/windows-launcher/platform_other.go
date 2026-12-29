//go:build !windows

package main

import(
 "errors"
 "os"
 "os/exec"
 "os/signal"
 "syscall"
)
const(idYes=6;idNo=7;idCancel=2;choiceYesNo=4;choiceYesNoCancel=3)
func localBase()(string,error){return "",errors.New("native install is Windows only")}
func dialog(string,uint32,bool)int{return idCancel}
func showInfo(text string){_,_=os.Stderr.WriteString(text+"\n")}
func openBrowser()error{return openBrowserAt(workspaceURL)}
func openBrowserAt(string)error{return errors.New("native browser open is Windows only")}
func startSelf(exe string,args ...string)error{
 cmd:=exec.Command(exe,args...)
 if err:=cmd.Start();err!=nil{return err};return cmd.Process.Release()
}
func stopSignal()(<-chan struct{},func(),error){
 stop:=make(chan struct{});sig:=make(chan os.Signal,1);done:=make(chan struct{})
 signal.Notify(sig,os.Interrupt,syscall.SIGTERM)
 go func(){select{case <-sig:close(stop);case <-done:}}()
 return stop,func(){signal.Stop(sig);close(done)},nil
}
func signalStop()error{return errors.New("Windows owned stop event unavailable")}
func links(string,string)(string,error){return "",errors.New("per-user Windows shortcuts unavailable")}
