import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {webcrypto} from 'node:crypto';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=html.split('<script>')[1].split('</script>')[0].replace(/renderAll\(\);setupProduction\(\);\s*$/, '');
class Param{constructor(value=0){this.value=value}setTargetAtTime(v){this.value=v}}
class Node{constructor(type){this.type=type;this.connections=[];for(let p of ['gain','pan','frequency','Q','threshold','ratio','attack','release','knee','delayTime'])this[p]=new Param()}connect(n){assert(n instanceof Node);this.connections.push(n);return n}disconnect(n){if(n){assert(this.connections.includes(n));this.connections=this.connections.filter(x=>x!==n)}else this.connections=[]}getFloatTimeDomainData(a){a.fill(0)}start(t,o,d){this.scheduled={t,o,d}}stop(){}}
class Buffer{constructor(ch,length,sampleRate){Object.assign(this,{numberOfChannels:ch,length,sampleRate,duration:length/sampleRate});this.a=Array.from({length:ch},()=>new Float32Array(length))}getChannelData(i){return this.a[i]}}
class AudioMock{constructor(){this.currentTime=0;this.sampleRate=44100;this.destination=new Node('destination');this.nodes=[]}node(type){const n=new Node(type);this.nodes.push(n);return n}createGain(){return this.node('gain')}createBiquadFilter(){return this.node('filter')}createDynamicsCompressor(){return this.node('compressor')}createWaveShaper(){return this.node('waveshaper')}createDelay(){return this.node('delay')}createConvolver(){return this.node('convolver')}createAnalyser(){return this.node('analyser')}createStereoPanner(){return this.node('panner')}createBuffer(ch,n,sr){return new Buffer(ch,n,sr)}createBufferSource(){return this.node('source')}resume(){return Promise.resolve()}}
const dom=new Map(),el=id=>{if(!dom.has(id))dom.set(id,{value:id==='projectName'?'Test':'' ,textContent:'',style:{},disabled:false,classList:{toggle(){},add(){},remove(){}},querySelectorAll(){return[]},addEventListener(){}});return dom.get(id)};
const document={getElementById:el,addEventListener(){},querySelectorAll(){return[]}};
const window={addEventListener(){}};const ctx=vm.createContext({document,window,crypto:webcrypto,Math,Float32Array,Uint8Array,ArrayBuffer,DataView,Blob,URL,console,AudioMock,Buffer,assert,requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout,clearTimeout});
vm.runInContext(code,ctx);
const result=await vm.runInContext(`(async()=>{
 let passes=[];const check=(label,fn)=>{fn();passes.push(label)};
 check('default channels and original six processors',()=>{assert.equal(tracks.length,3);assert.equal(FX.length,6);assert(Object.values(tracks[0].fx).every(f=>!f.on))});
 let b=new Buffer(1,88200,44100);b.getChannelData(0).fill(.25);let t=tracks[0];let c=insertBuffer(t,b,'Test fixture',2);
 check('clip data and duration',()=>{assert.equal(c.start,2);assert.equal(c.length,2);assert.equal(length(),4)});
 let offline=new AudioMock(),g=buildGraph(offline,offline.destination,false),ss=schedule(g,3,10);
 check('clip seek scheduling',()=>{assert.equal(ss.length,1);assert.equal(ss[0].scheduled.t,10);assert.equal(ss[0].scheduled.o,1);assert.equal(ss[0].scheduled.d,1)});
 check('offline routes to output; no monitor processing',()=>{assert(!g.monitor);assert(g.master.an.connections.includes(offline.destination))});
 check('dry bypass configuration',()=>{for(let def of FX){assert.equal(g.tracks.get(t.id).fx[def.key].dry.gain.value,1);assert.equal(g.tracks.get(t.id).fx[def.key].wet.gain.value,0)}});
 t.fx.eq.on=true;t.fx.eq.low=5;t.fx.comp.on=true;t.fx.comp.threshold=-24;t.fx.drive.on=true;t.fx.drive.mix=40;t.fx.delay.on=true;t.fx.delay.feedback=50;t.fx.verb.on=true;t.fx.verb.mix=25;t.fx.limit.on=true;updateMix(g,true);
 check('FX parameter routing',()=>{let f=g.tracks.get(t.id).fx;assert.equal(f.eq.lo.gain.value,5);assert.equal(f.eq.wet.gain.value,1);assert.equal(f.comp.node.threshold.value,-24);assert.equal(f.drive.wet.gain.value,.4);assert.equal(f.delay.feed.gain.value,.5);assert.equal(f.verb.wet.gain.value,.25);assert.equal(f.limit.wet.gain.value,1);assert(effectTail()>0)});
 t.volume=-6;t.pan=.5;t.mute=true;updateMix(g,true);
 check('mute and pan',()=>{assert.equal(g.tracks.get(t.id).v.gain.value,0);assert.equal(g.tracks.get(t.id).p.pan.value,.5)});
 t.mute=false;tracks[1].solo=true;updateMix(g,true);
 check('solo isolation',()=>{assert.equal(g.tracks.get(t.id).v.gain.value,0);assert.equal(g.tracks.get(tracks[1].id).v.gain.value,1)});
 tracks[1].solo=false;updateMix(g,true);check('track fader gain',()=>assert(Math.abs(g.tracks.get(t.id).v.gain.value-db(-6))<1e-8));
 const live=new AudioMock(),lg=buildGraph(live,live.destination,true);
 check('headphone path separated',()=>{assert(lg.monitor);assert(!lg.master.an.connections.includes(live.destination));assert(lg.monitor.out.connections.includes(live.destination))});
 profile='Bass';monitorMono=true;monitorMute=false;monitorLevel=-24;updateMonitor(lg,true);
 check('Bass, mono and level',()=>{assert.equal(lg.monitor.bass.gain.value,4);assert.equal(lg.monitor.mono.gain.value,1);assert.equal(lg.monitor.stereo.gain.value,0);assert.equal(lg.monitor.out.gain.value,db(-24))});
 profile='Night';monitorMute=true;updateMonitor(lg,true);check('Night compression and monitor mute',()=>{assert.equal(lg.monitor.normal.gain.value,0);assert.equal(lg.monitor.compressed.gain.value,1);assert.equal(lg.monitor.out.gain.value,0)});
 check('FX restore clamps invalid settings',()=>{let f=validateFx({eq:{on:true,cut:9000,low:-100},comp:{on:1,threshold:NaN}});assert.equal(f.eq.cut,300);assert.equal(f.eq.low,-15);assert(!f.comp.on)});
 let wav=await wavBlob(b).arrayBuffer(),v=new DataView(wav);
 check('PCM WAV format and samples',()=>{assert.equal(v.getUint16(20,true),1);assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(24,true),44100);assert.equal(v.getUint16(34,true),16);assert.equal(v.getUint32(40,true),176400);assert.equal(v.getInt16(44,true),8191)});
 check('shared buffer memory counted only once',()=>{insertBuffer(t,b,'Duplicate',0);assert.equal(audioMemory(),88200*4)});
 check('invalid or unsupported file constraints',()=>{assert.throws(()=>checkMemory(new Buffer(3,44100,44100)),/mono and stereo/)});
 check('HTML escaping',()=>assert.equal(esc('<script>'), '&lt;script&gt;'));
 check('formatted clock',()=>assert.equal(clock(65.1239),'01:05.123'));
 
 const sr=44100,tone=f=>{let x=new Float32Array(sr);for(let i=0;i<x.length;i++)x[i]=Math.sin(2*Math.PI*f*i/sr)*.3;return x},rms=(x,a=0,b=x.length)=>Math.sqrt(x.subarray(a,b).reduce((n,v)=>n+v*v,0)/(b-a));
 check('440 / 432 Hz tuning',()=>{assert.equal(noteFreq(69,440),440);assert.equal(noteFreq(69,432),432);assert(Math.abs(noteFreq(81,432)-864)<1e-8);assert.equal(noteLabel(60),'C4')});
 check('piano note synthesis and duration',()=>{let pcm=renderNotesPCM([{at:0,duration:.25,midi:69,ref:432,patch:'piano'}],sr);assert(pcm.length>=Math.floor(.53*sr));assert(rms(pcm)>.01);assert(pcm.every(Number.isFinite));assert(renderNotesPCM([]).length===0)});
 check('polyphonic piano peak protection',()=>{let n=Array.from({length:16},(_,i)=>({at:0,duration:.5,midi:48+i,ref:440,patch:'electric'})),pcm=renderNotesPCM(n,sr);assert(pcm.every(v=>Math.abs(v)<=.88001));assert(rms(pcm)>.01)});
 check('YIN pitch estimate',()=>{for(let f of [110,220,432,440,660]){let found=detectPitch(tone(f),sr,sr/2);assert(found&&Math.abs(found-f)<3, 'Expected '+f+' got '+found)}assert.equal(detectPitch(new Float32Array(sr),sr,sr/2),null)});
 check('chromatic and scale target',()=>{assert.equal(tunedTarget(432,432,0,'chromatic').midi,69);assert.equal(tunedTarget(277,440,0,'major').midi,60);assert.equal(tunedTarget(277,440,0,'minor').midi,60)});
 check('pitch processing finite and exact duration',()=>{let x=tone(430),plan=pitchPlan(x,sr,{ref:440,key:0,scale:'chromatic',strength:.8}),out=pitchGrains(x,sr,plan);assert.equal(out.length,x.length);assert(out.every(Number.isFinite));assert(plan.some(p=>Math.abs(p.ratio-1)>.001));assert(rms(out)>.05);let after=detectPitch(out,sr,sr/2);assert(after&&Math.abs(after-440)<Math.abs(430-440)*.5,'Output pitch '+after)});
 check('zero-strength pitch processing preserves signal',()=>{let x=tone(220),out=pitchGrains(x,sr,[{at:0,ratio:1}]);let max=0;for(let i=0;i<x.length;i++)max=Math.max(max,Math.abs(x[i]-out[i]));assert(max<1e-5,max)});
 check('noise gate attenuates low passages',()=>{let quiet=tone(220).map(v=>v*.002),out=gatePCM(quiet,sr,-45);assert(rms(out,sr/2)<rms(quiet,sr/2)*.1);let loud=tone(220),l=gatePCM(loud,sr,-45);assert(rms(l,sr/2)>rms(loud,sr/2)*.95)});
 check('de-esser reduces high band more than low band',()=>{let high=tone(8000),low=tone(250),highOut=deessPCM(high,sr,-38,.8),lowOut=deessPCM(low,sr,-38,.8);assert(rms(highOut,sr/2)<rms(high,sr/2)*.8);assert(rms(lowOut,sr/2)>rms(low,sr/2)*.90)});
 check('drum grid empty and patterned PCM duration',()=>{let pat=Array.from({length:4},()=>Array(16).fill(false)),silent=renderBeatPCM(pat,120,2,sr);assert.equal(silent.length,sr*4);assert(silent.every(x=>x===0));pat[0][0]=true;pat[1][4]=true;pat[2][8]=true;let beat=renderBeatPCM(pat,120,2,sr);assert(beat.some(v=>Math.abs(v)>.01));assert(beat.every(v=>Number.isFinite(v)&&Math.abs(v)<=.88001))});
 check('Star Mix raw audio statistics',()=>{let track=createTrack('Signal');insertBuffer(track,b,'fixture',0);let stats=trackStats(track);assert(Math.abs(stats.rms+12.041)<.02);assert(Math.abs(stats.peak+12.041)<.02);assert(stats.suggest<=-7)});
 return passes;
})()`,ctx);
console.log(JSON.stringify({verified:result,passed:result.length,scope:'JavaScript state, PCM serialization and mocked Web Audio node configuration. No real browser DSP or physical device runtime tested.'},null,2));
