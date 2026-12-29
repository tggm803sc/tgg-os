// Build the existing TGG OS, then embed that output into a single offline Windows executable.
// No package download by this script, no private data, no OS installation.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const mode=process.argv.slice(2);
if(mode.length>1 || (mode.length===1 && (mode[0]!=='--linux-review'||process.platform!=='linux'))) throw Error('Only --linux-review is allowed on a Linux test computer');
const linux=mode[0]==='--linux-review';
const staged=mkdtempSync(join(tmpdir(),'tgg-os-embed-'));
const out=join(root,'artifacts','windows-launcher');
const buildEnv={...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOSUMDB:'off',GOFLAGS:'',CGO_ENABLED:'0',GOOS:linux?'linux':'windows',GOARCH:'amd64',GOCACHE:join(staged,'gocache'),GOMODCACHE:join(staged,'gomodcache')};
function run(exe,args,options={}){const p=spawnSync(exe,args,{cwd:root,stdio:'inherit',...options});if(p.error)throw p.error;if(p.status!==0)throw Error('Build command failed');}
try {
 const revisionResult=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']});
 const sourceRevision=revisionResult.status===0&&/^[a-f0-9]{40}$/.test(revisionResult.stdout.trim())?revisionResult.stdout.trim():'unversioned-source';
 // No prebuild APK metadata refresh or service calls: use the checked-in source.
 run(process.execPath,[join(root,'node_modules','vite','bin','vite.js'),'build','--base=./']);
 const native=join(root,'native','windows-launcher');
 for(const entry of readdirSync(native).filter(p=>p.endsWith('.go')||p==='go.mod'))cpSync(join(native,entry),join(staged,entry));
 cpSync(join(root,'dist'),join(staged,'bundle'),{recursive:true});
 const index=join(staged,'bundle','index.html');
 let html=readFileSync(index,'utf8');
 if(!html.includes('<title>TGG OS</title>'))throw Error('Expected TGG OS title is missing');
 html=html.replace('<title>TGG OS</title>','<title>TGG OS</title><meta name="tgg-app" content="tgg-os">');
 // Keep the launcher local on first open; the existing CSS already has system font fallbacks.
 html=html.replace(/<link\b[^>]*\bhref="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*\/?\s*>/gi,'');
 writeFileSync(index,html);
 mkdirSync(out,{recursive:true});
 const name=linux?'tgg-os-native-review':'TGG-OS-Setup.exe';
 const destination=join(out,name);
 const ldflags='-s -w -X main.buildRevision='+sourceRevision+(linux?'':' -H windowsgui');
 run(process.env.TGG_GO||'go',['build','-buildvcs=false','-trimpath','-ldflags',ldflags,'-o',destination,'.'],{cwd:staged,env:buildEnv});
 const sha256=createHash('sha256').update(readFileSync(destination)).digest('hex');
 const receipt={schema:'tgg.os.launcher.build.v1',sourceRevision,platform:linux?'linux-amd64-review':'windows-amd64',file:name,sha256};
 writeFileSync(join(out,linux?'linux-review-build.json':'build-info.json'),JSON.stringify(receipt,null,2)+'\n');
 if(!linux)writeFileSync(join(out,'SHA256SUMS'),sha256+'  '+name+'\n');
 console.log(JSON.stringify(receipt));
}finally{rmSync(staged,{recursive:true,force:true});}
