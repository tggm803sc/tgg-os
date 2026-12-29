package main

import(
 "crypto/sha256"
 "encoding/hex"
 "encoding/json"
 "errors"
 "fmt"
 "io"
 "os"
 "path/filepath"
 "strings"
 "time"
)

const launcherFile="TGG-OS.exe"
const ownerFile="launcher-owner.json"
const ownerSchema="tgg.os.launcher.v1"

type ownerRecord struct{Schema string `json:"schema"`; SHA256 string `json:"sha256"`}
func installRoot(base string)string{return filepath.Join(base,"TGG","OSLauncher")}
func plain(info os.FileInfo)bool{return info.Mode()&(os.ModeSymlink|os.ModeIrregular)==0}
func regular(path string)bool{info,err:=os.Lstat(path);return err==nil&&plain(info)&&info.Mode().IsRegular()}
func exists(path string)bool{_,err:=os.Lstat(path);return err==nil||!errors.Is(err,os.ErrNotExist)}
func fileSHA(path string)(string,error){
 if !regular(path){return "",errors.New("not a regular file")}
 f,err:=os.Open(path);if err!=nil{return "",err};defer f.Close()
 h:=sha256.New();if _,err=io.Copy(h,f);err!=nil{return "",err}
 return hex.EncodeToString(h.Sum(nil)),nil
}
func requireDir(dir string,create bool)error{
 info,err:=os.Lstat(dir)
 if errors.Is(err,os.ErrNotExist)&&create{
  if err=os.Mkdir(dir,0700);err!=nil&&!errors.Is(err,os.ErrExist){return err}
  info,err=os.Lstat(dir)
 }
 if err!=nil{return err}
 if !plain(info)||!info.IsDir(){return errors.New("launcher directory is not a regular directory")}
 return nil
}
func checkInstallPath(base string,create bool)(string,error){
 if !filepath.IsAbs(base){return "",errors.New("local absolute user storage required")}
 if err:=requireDir(base,false);err!=nil{return "",err}
 if err:=requireDir(filepath.Join(base,"TGG"),create);err!=nil{return "",err}
 root:=installRoot(base)
 if err:=requireDir(root,create);err!=nil{return "",err}
 return root,nil
}
func readOwner(root string)(ownerRecord,error){
 var rec ownerRecord
 name:=filepath.Join(root,ownerFile)
 if !regular(name){return rec,errors.New("launcher ownership receipt missing")}
 f,err:=os.Open(name);if err!=nil{return rec,err};defer f.Close()
 data,err:=io.ReadAll(io.LimitReader(f,1025));if err!=nil||len(data)>1024{return rec,errors.New("invalid ownership receipt")}
 if json.Unmarshal(data,&rec)!=nil||rec.Schema!=ownerSchema||len(rec.SHA256)!=64{return rec,errors.New("invalid ownership receipt")}
 if _,err:=hex.DecodeString(rec.SHA256);err!=nil{return rec,errors.New("invalid ownership receipt")}
 return rec,nil
}
func ownsInstall(root string)bool{
 rec,err:=readOwner(root);if err!=nil{return false}
 hash,err:=fileSHA(filepath.Join(root,launcherFile));return err==nil&&hash==rec.SHA256
}
func createExact(path string,data []byte)error{
 f,err:=os.OpenFile(path,os.O_WRONLY|os.O_CREATE|os.O_EXCL,0600);if err!=nil{return err}
 _,writeErr:=f.Write(data);if writeErr==nil{writeErr=f.Sync()}
 if closeErr:=f.Close();writeErr==nil{writeErr=closeErr}
 if writeErr!=nil{_ = os.Remove(path)}
 return writeErr
}
func installOwned(src,base string)(string,error){
 root,err:=checkInstallPath(base,true);if err!=nil{return "",err}
 dst:=filepath.Join(root,launcherFile);marker:=filepath.Join(root,ownerFile)
 incoming,err:=fileSHA(src);if err!=nil{return "",err}
 if exists(dst)||exists(marker){
  // Never overwrite an unrelated or different launcher. A verified copy
  // can repair only its own missing shortcuts; future updates uninstall first.
  if !ownsInstall(root){return "",errors.New("existing launcher files have no valid ownership receipt; left untouched")}
  installed,_:=fileSHA(dst)
  if installed!=incoming{return "",errors.New("different launcher installed; uninstall the old launcher before upgrading")}
  return dst,nil
 }
 srcFile,err:=os.Open(src);if err!=nil{return "",err};defer srcFile.Close()
 dest,err:=os.OpenFile(dst,os.O_WRONLY|os.O_CREATE|os.O_EXCL,0700);if err!=nil{return "",err}
 _,err=io.Copy(dest,srcFile);if err==nil{err=dest.Sync()}
 if closeErr:=dest.Close();err==nil{err=closeErr}
 if err!=nil{_ = os.Remove(dst);return "",err}
 hash,err:=fileSHA(dst)
 if err!=nil||hash!=incoming{_ = os.Remove(dst);return "",errors.New("installed launcher hash mismatch")}
 data,_:=json.Marshal(ownerRecord{ownerSchema,incoming})
 if err=createExact(marker,data);err!=nil{_ = os.Remove(dst);return "",err}
 return dst,nil
}
func sameFilePath(a,b string)bool{return strings.EqualFold(filepath.Clean(a),filepath.Clean(b))}
func removeOwnedInstall(root string)error{
 if !ownsInstall(root){return errors.New("unrecognized launcher files; nothing removed")}
 dst:=filepath.Join(root,launcherFile)
 // Stop signaling happens before this helper. On Windows the process may
 // take a moment to release the executable; retry only this owned file.
 var err error
 for i:=0;i<24;i++{
  if !ownsInstall(root){return errors.New("launcher ownership changed during removal; left untouched")}
  if err=os.Remove(dst);err==nil{break}
  time.Sleep(250*time.Millisecond)
 }
 if err!=nil{return fmt.Errorf("launcher still open; retry uninstall after closing it: %w",err)}
 if err=os.Remove(filepath.Join(root,ownerFile));err!=nil{return err}
 _=os.Remove(root) // only removes empty launcher directory; no recursive deletion.
 return nil
}
