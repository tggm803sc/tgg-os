import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
const servers=[];
const seen=[];
const fixture=async(port,expected,code,body)=>{
 const server=createServer((req,res)=>{
  seen.push({port,path:req.url,method:req.method,token:Boolean(req.headers['x-tgg-token']),cookie:Boolean(req.headers.cookie)});
  if(req.url!==expected){res.writeHead(404);res.end();return}
  res.writeHead(code,{'Content-Type':port===10052?'text/html':'application/json'});res.end(body);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});
 servers.push(server);return server;
};
let browser;
try{
 await fixture(10050,'/health',200,JSON.stringify({ok:true,service:'tgg-connect',owner:'TGG',auth_required:true}));
 await fixture(10052,'/skydrive/',200,'<title>TGG SkyDrive</title><meta name="tgg-app" content="skydrive">');
 const astro=await fixture(42072,'/api/health/',403,JSON.stringify({error:'Missing or invalid TGG local API token. Reload the TGG Studio window.',version:'1.5.0'}));
 await fixture(42173,'/health',200,JSON.stringify({app:'tgg-video-studio',mode:'local-static'}));
 await fixture(8767,'/api/health',200,JSON.stringify({signature:'TGG_CHATGPT_LOCAL',version:'1.8.3',mode:'local-only',storage:'synthetic-private-never-return'}));
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage();
 await page.goto('http://127.0.0.1:3002/#windows');
 await page.getByRole('heading',{name:'One production desktop.'}).waitFor();
 assert.equal(seen.length,0,'no automatic probes');
 const receipt=page.waitForResponse(r=>r.url().endsWith('/_tgg/local-service-status'));
 await page.getByRole('button',{name:'Refresh local service status'}).click();
 assert.doesNotMatch(await (await receipt).text(),/synthetic-private-never-return|storage/);
 await page.getByText('Local snapshot received.',{exact:false}).waitFor();
 assert.equal(await page.getByText('Local authentication boundary answered · access not verified',{exact:true}).count(),2);
 assert.equal(await page.getByText('App available · unlock not verified',{exact:true}).count(),1);
 assert.deepEqual(seen.map(x=>x.port).sort(),[10050,10052,42072,42173,8767].sort());
 assert.ok(seen.every(x=>x.method==='GET'&&!x.token&&!x.cookie));
 assert.equal(await page.getByRole('link',{name:'Open local Work Desk ↗'}).getAttribute('href'),'http://127.0.0.1:42072/?open=work-desk');
 await page.getByRole('button',{name:'Apps & archives'}).click();
 const app={schema:'tgg.local-app-library.v1',generatedAt:new Date().toISOString(),records:[{id:'video-fixture',kind:'app',title:'Video fixture',version:'',readiness:'verified',summary:'Fixture only',localAppId:'video-studio'},{id:'chat-fixture',kind:'app',title:'Native ChatGPT fixture',version:'1.8.3',readiness:'verified',summary:'Fixture only',localAppId:'native-chatgpt'}]};
 await page.getByLabel('Import local app and archive catalog').setInputFiles({name:'app.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(app))});
 await page.getByRole('link',{name:'Open verified local Video Studio ↗'}).waitFor();
 assert.equal(await page.getByRole('link',{name:'Open verified local Video Studio ↗'}).getAttribute('href'),'http://127.0.0.1:42173/');
 assert.equal(await page.getByRole('link',{name:'Open verified local TGG ChatGPT ↗'}).getAttribute('href'),'http://127.0.0.1:8767/');
 await page.getByRole('button',{name:'Tools',exact:true}).click();

 await new Promise(resolve=>astro.close(resolve));
 await page.getByRole('button',{name:'Refresh local service status'}).click();
 await page.getByText('Local snapshot received.',{exact:false}).waitFor();
 assert.equal(await page.getByText('Local service not verified / unavailable',{exact:true}).count(),1);
 await page.reload();
 assert.equal(await page.getByText('Local authentication boundary answered · access not verified',{exact:true}).count(),0);
 const other=await browser.newPage();
 await other.goto('http://127.0.0.1:3003/#windows');
 await other.getByRole('button',{name:'Tools',exact:true}).click();
 assert.equal(await other.getByRole('button',{name:'Refresh local service status'}).count(),0);
 assert.equal(await other.getByRole('link',{name:'Open local Work Desk ↗'}).count(),0);
 const count=seen.length;
 const denied=await other.evaluate(async()=>{try{await fetch('http://127.0.0.1:3002/_tgg/local-service-status',{headers:{'X-TGG-Local-Status':'manual'}});return false}catch{return true}});
 assert.equal(denied,true);assert.equal(seen.length,count,'cross-origin request triggered probe');
 console.log('PASS: manual fixed local service status, auth/shell labels, offline transition, no credentials or automatic probes, exact Work Desk URL, nonlocal refusal.');
}finally{if(browser)await browser.close();for(const server of servers)if(server.listening)await new Promise(resolve=>server.close(resolve));}
