import {closeSync,openSync,readFileSync,renameSync,unlinkSync,writeFileSync,watch,realpathSync} from 'node:fs';
import {basename,dirname,isAbsolute,relative,join,sep} from 'node:path';
import {randomUUID} from 'node:crypto';

export function privateAssignmentStore(path,{cwd=process.cwd()}={}){
  if(!isAbsolute(path))throw new Error('Use an absolute private queue path outside the checkout');
  path=join(realpathSync(dirname(path)),basename(path));
  const r=relative(realpathSync(cwd),path);
  if(r!=='..'&&!r.startsWith('..'+sep)&&!isAbsolute(r))throw new Error('Use an absolute private queue path outside the checkout');
  return fn=>{
    const lock=path+'.lock';
    const fd=openSync(lock,'wx',0o600);
    let temp;
    try{
      return fn({
        read(){
          try{return JSON.parse(readFileSync(path,'utf8'));}
          catch(e){if(e.code==='ENOENT')return [];throw e;}
        },
        write(rows){
          temp=path+'.'+randomUUID()+'.tmp';
          writeFileSync(temp,JSON.stringify(rows),{mode:0o600,flag:'wx'});
          renameSync(temp,path);temp=null;
        },
      });
    }finally{
      if(temp)try{unlinkSync(temp);}catch{}
      closeSync(fd);unlinkSync(lock);
    }
  };
}

/** Wake the existing Gravity process on locally approved work. */
export function watchApprovedAssignments(path,runner){
  let active=false,pending=false,stopped=false;
  async function wake(){
    if(stopped)return;
    if(active){pending=true;return;}
    active=true;
    try{while(!stopped&&await runner.tick()){}}
    catch{ /* lock busy: watcher recovery; interrupted jobs never repeat a remote write */ }
    finally{
      active=false;
      if(pending&&!stopped){pending=false;queueMicrotask(wake);}
    }
  }
  const w=watch(dirname(path),(_,file)=>{if(file===basename(path))void wake();});
  const retry=setInterval(wake,8000);
  w.unref?.();
  retry.unref?.();
  queueMicrotask(wake);
  return ()=>{stopped=true;w.close();clearInterval(retry);};
}
