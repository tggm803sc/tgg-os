import {makeServer,fileStore} from './server.mjs';
import {resolve} from 'node:path';
const token=process.env.TGG_GRAVITY_TOKEN;
const origin=process.env.TGG_GRAVITY_ORIGIN;
if(!origin||new URL(origin).protocol!=='https:'||new URL(origin).origin!==origin)throw new Error('Set TGG_GRAVITY_ORIGIN to the trusted HTTPS frontend origin');
const repositories=(process.env.TGG_GRAVITY_REPOS??'').split(',').map(x=>x.trim()).filter(Boolean);
if(!repositories.length)throw new Error('Set TGG_GRAVITY_REPOS');
const server=makeServer({token,origin,repositories,store:fileStore(resolve(process.env.TGG_GRAVITY_STORE??'gravity-jobs.json'))});
server.listen(Number(process.env.PORT??8787),'127.0.0.1',()=>console.log('Gravity queue listening on loopback; HTTPS proxy required. AI execution disabled.'));
