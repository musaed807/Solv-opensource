
const $=id=>document.getElementById(id), audio=$('audio');
const voiceNames=['Natural','Soft Girl','Bright','Kid','Chipmunk','Robot','Demon','Deep Monster','Man','Ghost','Radio','Telephone','Alien','Weak','Megaphone'];
const roomNames=['Studio','Bathroom','Ball Park','Auditorium','Church','Chapel','Cathedral','Haunted Cavern','Garage','Concert Hall','Living Room','Jazz Club','Indoor Arena','Theater','Small Room','Opera House'];
const freqs=[31,63,125,250,500,1000,2000,4000,8000,16000];
const eqPresets={Flat:[0,0,0,0,0,0,0,0,0,0],Bass:[5,6,4,2,0,-1,-1,0,1,1],Vocal:[-2,-1,0,2,4,4,3,1,-1,-2],Bright:[-1,-1,-1,0,0,1,2,4,5,4],Club:[4,3,1,-1,-2,0,2,2,1,0],Radio:[-5,-3,0,2,3,2,1,-1,-3,-5]};
let ctx=null, graph=null, fileSource=null, micStream=null, micSource=null, activeSource=null;
let enabled=true,bypass=false,voice='Natural',room='Studio',eq=Array(10).fill(0),micMonitor=false,impulses={};
function chips(id,items,cb){const root=$(id);root.innerHTML='';items.forEach((name,i)=>{const b=document.createElement('button');b.className='chip'+(i===0?' active':'');b.textContent=name;b.onclick=()=>{[...root.children].forEach(x=>x.classList.remove('active'));b.classList.add('active');cb(name)};root.append(b)})}
chips('voices',voiceNames,n=>{voice=n;apply()});chips('rooms',roomNames,n=>{room=n;if(ctx){impulses[room]=impulse(room,ctx)}apply()});
Object.keys(eqPresets).forEach((name,i)=>{const b=document.createElement('button');b.className='chip'+(!i?' active':'');b.textContent=name;b.onclick=()=>{eq=[...eqPresets[name]];[...$('eq').querySelectorAll('input')].forEach((x,j)=>{x.value=eq[j];$('eqn'+j).textContent=eq[j]+' dB'});[...$('eqpresets').children].forEach(x=>x.classList.toggle('active',x===b));apply()};$('eqpresets').append(b)});
freqs.forEach((f,i)=>{const d=document.createElement('div');d.className='band';d.innerHTML=`<b id="eqn${i}">0 dB</b><input type="range" min="-12" max="12" value="0" step=".5"><small>${f>=1000?f/1000+'k':f}</small>`;d.querySelector('input').oninput=e=>{eq[i]=+e.target.value;$('eqn'+i).textContent=eq[i]+' dB';apply()};$('eq').append(d)});
const main=[['Output',0,180,80,'%'],['Pitch',-7,7,0,' st'],['Speed',.5,1.7,1,'×'],['Bass Boost',0,15,0,' dB'],['Noise Gate',0,100,0,'%'],['Presence',0,100,0,'%']];
const fx=[['Echo',0,100,0,'%'],['Echo Time',60,700,260,' ms'],['Reverb',0,100,0,'%'],['Stereo Width',0,180,100,'%'],['High Pass',20,500,20,' Hz'],['Low Pass',2000,20000,20000,' Hz'],['Compressor',0,100,0,'%'],['Distortion',0,100,0,'%']];
function addControls(id,arr){arr.forEach(([name,min,max,val,unit])=>{const key=name.toLowerCase().replaceAll(' ','');const d=document.createElement('div');d.className='control';d.dataset.key=key;d.innerHTML=`<label><span>${name}</span><output>${val}${unit}</output></label><input type="range" min="${min}" max="${max}" value="${val}" step="${name==='Speed'?'.01':1}">`;d.querySelector('input').oninput=e=>{d.querySelector('output').textContent=e.target.value+unit;apply()};$(id).append(d)})}
addControls('maincontrols',main);addControls('fxcontrols',fx);
['AMP 1 · PRE GAIN','AMP 2 · VOICE','AMP 3 · FX RETURN','AMP 4 · MASTER'].forEach((name,i)=>{const d=document.createElement('div');d.className='amp';d.innerHTML=`<b>${name}</b><input type="range" min="0" max="150" value="100"><div style="display:flex;justify-content:space-between;color:#a8956b;font-size:9px"><span>0%</span><output>100%</output><span>150%</span></div>`;d.querySelector('input').oninput=e=>{d.querySelector('output').textContent=e.target.value+'%';apply()};$('amps').append(d)});
const val=k=>{const e=document.querySelector(`[data-key="${k}"] input`);return e?+e.value:0};
const ampValues=()=>[...$('amps').querySelectorAll('input')].map(x=>+x.value/100);
function impulse(roomName,ac){const b=ac.createBuffer(2,Math.floor(ac.sampleRate*2.8),ac.sampleRate);const long=['Cathedral','Opera House','Church','Haunted Cavern','Ball Park'].includes(roomName);const decay=long?2.5:roomName==='Small Room'?.85:1.55;for(let c=0;c<2;c++){const a=b.getChannelData(c);for(let i=0;i<a.length;i++){const t=i/a.length;a[i]=(Math.random()*2-1)*Math.pow(1-t,decay)*(1-t)*.8}}return b}
function makeGraph(){
 if(ctx)return;
 ctx=new (window.AudioContext||window.webkitAudioContext)();
 const eqNodes=freqs.map((f,i)=>{const n=ctx.createBiquadFilter();n.type=i===0?'lowshelf':i===9?'highshelf':'peaking';n.frequency.value=f;n.Q.value=1;return n});
 const hp=ctx.createBiquadFilter();hp.type='highpass';
 const lp=ctx.createBiquadFilter();lp.type='lowpass';
 const bass=ctx.createBiquadFilter();bass.type='lowshelf';bass.frequency.value=110;
 const presence=ctx.createBiquadFilter();presence.type='peaking';presence.frequency.value=3200;presence.Q.value=1;
 const gate=ctx.createDynamicsCompressor();gate.ratio.value=8;gate.attack.value=.004;gate.release.value=.12;
 const comp=ctx.createDynamicsCompressor();
 const sh=ctx.createWaveShaper();
 const dry=ctx.createGain(), delay=ctx.createDelay(1), feedback=ctx.createGain(), echo=ctx.createGain();
 const convolver=ctx.createConvolver(), reverb=ctx.createGain();
 const splitter=ctx.createChannelSplitter(2), merger=ctx.createChannelMerger(2);
 // Correct mid/side stereo-width matrix (the previous graph referenced undefined nodes).
 const mid=ctx.createGain(),side=ctx.createGain();
 const lMid=ctx.createGain(),rMid=ctx.createGain(),lSide=ctx.createGain(),rSide=ctx.createGain();
 const midLeft=ctx.createGain(),midRight=ctx.createGain(),sideLeft=ctx.createGain(),sideRight=ctx.createGain();
 const widthOutL=ctx.createGain(),widthOutR=ctx.createGain();
 const sum=ctx.createGain(),master=ctx.createGain();
 const chain=[...eqNodes,hp,lp,bass,presence,gate,comp,sh];
 chain.forEach((n,i)=>{if(i)chain[i-1].connect(n)});
 const last=chain[chain.length-1];
 last.connect(dry);last.connect(delay);delay.connect(feedback);feedback.connect(delay);delay.connect(echo);
 last.connect(convolver);convolver.connect(reverb);
 dry.connect(sum);echo.connect(sum);reverb.connect(sum);
 sum.connect(splitter);
 splitter.connect(lMid,0);splitter.connect(rMid,1);splitter.connect(lSide,0);splitter.connect(rSide,1);
 lMid.gain.value=.5;rMid.gain.value=.5;lSide.gain.value=.5;rSide.gain.value=-.5;
 lMid.connect(mid);rMid.connect(mid);lSide.connect(side);rSide.connect(side);
 mid.connect(midLeft);mid.connect(midRight);side.connect(sideLeft);side.connect(sideRight);
 midLeft.connect(widthOutL);sideLeft.connect(widthOutL);midRight.connect(widthOutR);sideRight.connect(widthOutR);
 widthOutL.connect(merger,0,0);widthOutR.connect(merger,0,1);merger.connect(master);master.connect(ctx.destination);
 graph={eqNodes,hp,lp,bass,presence,gate,comp,sh,dry,delay,feedback,echo,convolver,reverb,sum,master,splitter,merger,mid,side,midLeft,midRight,sideLeft,sideRight,widthOutL,widthOutR,lMid,rMid,lSide,rSide};
 if(fileSource)fileSource.connect(eqNodes[0]);
 
 apply();
}
function voiceSettings(){const p={low:20,high:20000,tilt:0};if(['Deep Monster','Demon','Man'].includes(voice)){p.low=110;p.tilt=-2}if(['Chipmunk','Kid'].includes(voice)){p.high=11000;p.tilt=2}if(voice==='Bright'){p.high=15000;p.tilt=2}if(voice==='Radio'){p.low=350;p.high=3400}if(voice==='Telephone'){p.low=500;p.high=3000}if(voice==='Ghost'){p.low=180;p.high=6000;p.tilt=-1}if(voice==='Megaphone'){p.low=250;p.high=5000;p.tilt=2}if(voice==='Robot'){p.low=150;p.high=5000}if(voice==='Alien'){p.low=100;p.high=7000;p.tilt=1}return p}
function apply(){
 if(!ctx||!graph)return;
 const g=graph,v=voiceSettings(),muted=!enabled;
 g.eqNodes.forEach((n,i)=>n.gain.value=bypass||muted?0:eq[i]);
 g.hp.frequency.value=bypass?20:Math.max(val('highpass'),v.low);g.lp.frequency.value=bypass?20000:Math.min(val('lowpass'),v.high);
 g.bass.gain.value=bypass||muted?0:val('bassboost');
 g.presence.gain.value=bypass||muted?0:(val('presence')/100)*8+v.tilt;
 // Noise gate is a downward-expander style gate, not AI denoising.
 g.gate.threshold.value=-80+val('noisegate')*.55;g.gate.knee.value=8;g.gate.ratio.value=!bypass&&val('noisegate')?8:1;
 g.comp.threshold.value=-6-val('compressor')*.48;g.comp.ratio.value=bypass?1:1+val('compressor')/7;
 const curve=new Float32Array(2048),k=1+val('distortion')*.12;for(let i=0;i<curve.length;i++){const x=i*2/curve.length-1;curve[i]=Math.tanh(k*x)/Math.tanh(k)}g.sh.curve=!bypass&&val('distortion')?curve:null;
 g.delay.delayTime.value=val('echotime')/1000;g.feedback.gain.value=.2+val('echo')/250;g.echo.gain.value=bypass||muted?0:val('echo')/100;
 if(!impulses[room])impulses[room]=impulse(room,ctx);g.convolver.buffer=impulses[room];g.reverb.gain.value=bypass||muted?0:val('reverb')/100;
 const width=val('stereowidth')/100;g.sideLeft.gain.value=width;g.sideRight.gain.value=-width;
 const amps=ampValues();const gain=amps.reduce((a,b)=>a*b,1);g.master.gain.value=muted?0:Math.min(1.8,val('output')/100*gain);
 audio.playbackRate=val('speed')*Math.pow(2,val('pitch')/12);
 $('state').textContent=muted?'● STANDBY':'● ENGINE ACTIVE';
}
function fmt(t){return String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')}
$('file').onchange=e=>{const f=e.target.files[0];if(!f)return;audio.src=URL.createObjectURL(f);$('track').textContent=f.name;audio.onloadedmetadata=()=>{$('dur').textContent=fmt(audio.duration);$('play').disabled=false;$('seek').disabled=false;$('export').disabled=false;$('ab').disabled=false};if(!fileSource){makeGraph();fileSource=ctx.createMediaElementSource(audio);fileSource.connect(graph.eqNodes[0])}else{makeGraph()}enabled=true;$('power').classList.remove('off');$('power').textContent='إيقاف';apply()};
$('power').onclick=()=>{enabled=!enabled;$('power').classList.toggle('off',!enabled);$('power').textContent=enabled?'إيقاف':'تشغيل';apply()};
$('play').onclick=async()=>{makeGraph();await ctx.resume();if(audio.paused){await audio.play();$('play').textContent='Ⅱ'}else{audio.pause();$('play').textContent='▶'}};
audio.ontimeupdate=()=>{if(audio.duration){$('seek').value=audio.currentTime/audio.duration*1000;$('now').textContent=fmt(audio.currentTime)}};$('seek').oninput=()=>audio.currentTime=$('seek').value/1000*audio.duration;
$('mic').onclick=async()=>{try{makeGraph();await ctx.resume();if(micStream){if(micSource){try{micSource.disconnect()}catch(e){}}micStream.getTracks().forEach(t=>t.stop());micStream=null;micSource=null;$('mic').textContent='MIC INPUT';$('monitor').disabled=true;micMonitor=false;$('monitor').textContent='MONITOR OFF';return}micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});micSource=ctx.createMediaStreamSource(micStream);$('mic').textContent='MIC ACTIVE';$('monitor').disabled=false;apply()}catch(e){alert('اسمح للمتصفح باستخدام الميكروفون وافتح الموقع عبر HTTPS.')}};
$('monitor').onclick=()=>{if(!micSource)return;micMonitor=!micMonitor;if(micMonitor){micSource.connect(graph.eqNodes[0]);$('monitor').textContent='MONITOR ON'}else{try{micSource.disconnect(graph.eqNodes[0])}catch(e){}$('monitor').textContent='MONITOR OFF'}};
$('ab').onclick=()=>{bypass=!bypass;apply();$('ab').textContent=bypass?'BYPASS ON':'A/B BYPASS'};
$('save').onclick=()=>{const state={voice,room,eq,main:[...$('maincontrols').querySelectorAll('input')].map(x=>x.value),fx:[...$('fxcontrols').querySelectorAll('input')].map(x=>x.value),amps:ampValues().map(x=>x*100)};localStorage.setItem('solv-eax-preset',JSON.stringify(state));alert('تم حفظ الإعدادات على هذا الجهاز')};
$('load').onclick=()=>{const raw=localStorage.getItem('solv-eax-preset');if(!raw)return alert('مافي إعداد محفوظ');const s=JSON.parse(raw);voice=s.voice||'Natural';room=s.room||'Studio';eq=s.eq||Array(10).fill(0);[...$('eq').querySelectorAll('input')].forEach((x,i)=>{x.value=eq[i];$('eqn'+i).textContent=eq[i]+' dB'});[...$('maincontrols').querySelectorAll('input')].forEach((x,i)=>{x.value=s.main[i];x.dispatchEvent(new Event('input'))});[...$('fxcontrols').querySelectorAll('input')].forEach((x,i)=>{x.value=s.fx[i];x.dispatchEvent(new Event('input'))});[...$('amps').querySelectorAll('input')].forEach((x,i)=>{x.value=s.amps[i];x.dispatchEvent(new Event('input'))});apply()};
$('reset').onclick=()=>{eq.fill(0);[...$('eq').querySelectorAll('input')].forEach((x,i)=>{x.value=0;$('eqn'+i).textContent='0 dB'});[...document.querySelectorAll('.control input')].forEach(x=>{x.value=x.defaultValue;x.dispatchEvent(new Event('input'))});[...$('amps').querySelectorAll('input')].forEach((x,i)=>{x.value=100;x.dispatchEvent(new Event('input'))});voice='Natural';room='Studio';enabled=true;bypass=false;$('power').classList.remove('off');$('power').textContent='إيقاف';apply()};
async function exportWav(){
 if(!audio.src)return;const btn=$('export');btn.disabled=true;btn.textContent='RENDERING…';
 try{
  const response=await fetch(audio.src),ab=await response.arrayBuffer(),decoded=await new AudioContext().decodeAudioData(ab.slice(0));
  const rate=decoded.sampleRate,off=new OfflineAudioContext(2,Math.ceil(decoded.duration*rate),rate),s=off.createBufferSource();s.buffer=decoded;
  const chain2=[];let input=s;
  freqs.forEach((f,i)=>{const n=off.createBiquadFilter();n.type=i===0?'lowshelf':i===9?'highshelf':'peaking';n.frequency.value=f;n.Q.value=1;n.gain.value=bypass||!enabled?0:eq[i];input.connect(n);input=n;chain2.push(n)});
  const vs=voiceSettings(),hp=off.createBiquadFilter(),lp=off.createBiquadFilter(),bass=off.createBiquadFilter(),pres=off.createBiquadFilter(),gate=off.createDynamicsCompressor(),comp=off.createDynamicsCompressor(),sh=off.createWaveShaper();
  hp.type='highpass';hp.frequency.value=bypass?20:Math.max(val('highpass'),vs.low);lp.type='lowpass';lp.frequency.value=bypass?20000:Math.min(val('lowpass'),vs.high);
  bass.type='lowshelf';bass.frequency.value=110;bass.gain.value=bypass||!enabled?0:val('bassboost');pres.type='peaking';pres.frequency.value=3200;pres.Q.value=1;pres.gain.value=bypass||!enabled?0:val('presence')/100*8+vs.tilt;
  gate.threshold.value=-80+val('noisegate')*.55;gate.ratio.value=!bypass&&val('noisegate')?8:1;comp.threshold.value=-6-val('compressor')*.48;comp.ratio.value=bypass?1:1+val('compressor')/7;
  if(!bypass&&val('distortion')){const curve=new Float32Array(2048),k=1+val('distortion')*.12;for(let i=0;i<curve.length;i++){let x=i*2/curve.length-1;curve[i]=Math.tanh(k*x)/Math.tanh(k)}sh.curve=curve}
  input.connect(hp);hp.connect(lp);lp.connect(bass);bass.connect(pres);pres.connect(gate);gate.connect(comp);comp.connect(sh);
  const dry=off.createGain(),delay=off.createDelay(1),fb=off.createGain(),echo=off.createGain(),conv=off.createConvolver(),rev=off.createGain(),sum=off.createGain(),master=off.createGain();
  sh.connect(dry);sh.connect(delay);delay.delayTime.value=val('echotime')/1000;delay.connect(fb);fb.gain.value=.2+val('echo')/250;fb.connect(delay);delay.connect(echo);echo.gain.value=bypass||!enabled?0:val('echo')/100;
  sh.connect(conv);conv.buffer=impulse(room,off);conv.connect(rev);rev.gain.value=bypass||!enabled?0:val('reverb')/100;
  dry.connect(sum);echo.connect(sum);rev.connect(sum);
  const sp=off.createChannelSplitter(2),mg=off.createChannelMerger(2),width=Math.max(0,Math.min(1.8,val('stereowidth')/100));
  const ml=off.createGain(),mr=off.createGain(),sl=off.createGain(),sr=off.createGain(),mid=off.createGain(),side=off.createGain(),outL=off.createGain(),outR=off.createGain(),sideL=off.createGain(),sideR=off.createGain();
  sum.connect(sp);sp.connect(ml,0);sp.connect(mr,1);sp.connect(sl,0);sp.connect(sr,1);
  ml.gain.value=.5;mr.gain.value=.5;sl.gain.value=.5;sr.gain.value=-.5;
  ml.connect(mid);mr.connect(mid);sl.connect(side);sr.connect(side);mid.connect(outL);mid.connect(outR);side.connect(sideL);side.connect(sideR);
  sideL.gain.value=width;sideR.gain.value=-width;sideL.connect(outL);sideR.connect(outR);outL.connect(mg,0,0);outR.connect(mg,0,1);
  const amps=ampValues().reduce((a,b)=>a*b,1);master.gain.value=!enabled?0:Math.min(1.8,val('output')/100*amps);mg.connect(master);master.connect(off.destination);
  s.playbackRate.value=val('speed')*Math.pow(2,val('pitch')/12);s.start();const rendered=await off.startRendering(),blob=wav(rendered),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='SOLV-CARD-PRO.wav';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
 }catch(err){console.error(err);alert('تعذر التصدير. جرّب ملفاً أقصر أو بصيغة WAV/MP3.')}finally{btn.disabled=false;btn.textContent='EXPORT WAV'}
}
$('export').onclick=exportWav;
function wav(b){const ch=b.numberOfChannels,n=b.length*ch*2+44,buf=new ArrayBuffer(n),v=new DataView(buf);let p=0;function str(s){for(const c of s)v.setUint8(p++,c.charCodeAt(0))}str('RIFF');v.setUint32(p,n-8,true);p+=4;str('WAVE');str('fmt ');v.setUint32(p,16,true);p+=4;v.setUint16(p,1,true);p+=2;v.setUint16(p,ch,true);p+=2;v.setUint32(p,b.sampleRate,true);p+=4;v.setUint32(p,b.sampleRate*ch*2,true);p+=4;v.setUint16(p,ch*2,true);p+=2;v.setUint16(p,16,true);p+=2;str('data');v.setUint32(p,n-p-4,true);p+=4;const data=Array.from({length:ch},(_,i)=>b.getChannelData(i));for(let i=0;i<b.length;i++)for(let c=0;c<ch;c++){const x=Math.max(-1,Math.min(1,data[c][i]));v.setInt16(p,x<0?x*32768:x*32767,true);p+=2}return new Blob([buf],{type:'audio/wav'})}
