import {createServer} from 'node:http';
import {timingSafeEqual,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {queue} from './queue.mjs';
export function makeServer({token,origin,store,repositories,planning=false}){
 if(typeof token!=='string'||token.length<32)throw new Error('Strong session token required');
 const hash=x=>createHash('sha256').update(x).digest();
 const q=queue(store,repositories);
 return createServer(async(req,res)=>{
 const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 if(req.headers.origin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');}
 if(req.method==='OPTIONS'){res.writeHead(req.headers.origin===origin?204:403);return res.end();}
 if(!timingSafeEqual(hash(req.headers.authorization??''),hash('Bearer '+token)))return reply(401,{error:'Unauthorized'});
 try{
 if(req.method==='GET'&&req.url==='/v1/health')return reply(200,{status:'online',execution:false,capabilities:planning?['queue','proposal']:['queue']});
 if(req.method==='POST'&&req.url==='/v1/jobs'){
 let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>100000)return reply(413,{error:'Too large'});}
 const j=q.submit(JSON.parse(body));return reply(200,{clientTaskId:j.clientTaskId,repository:j.repository,jobId:j.jobId,status:j.status});
 }
 if(req.method==='GET'&&req.url.startsWith('/v1/jobs/')){const j=q.status(decodeURIComponent(req.url.slice(9)));return reply(j?200:404,j??{error:'Not found'});}
 return reply(404,{error:'Not found'});
 }catch{return reply(400,{error:'Invalid request or queue unavailable'});}
 });
}
export function fileStore(path){return {read(){try{return JSON.parse(readFileSync(path,'utf8'));}catch(e){if(e.code==='ENOENT')return [];throw e;}},write(jobs){writeFileSync(path+'.tmp',JSON.stringify(jobs),{mode:0o600});renameSync(path+'.tmp',path);}};}
