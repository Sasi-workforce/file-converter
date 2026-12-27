'use strict';
/* sound.js: the machine's noises, made on the spot with no audio files. Off until the switch is on. */
const Sound=(()=>{
 let on=false,c=null,out=null,hum=null;const LEVEL=.55;
 const noise=(c,len)=>{const b=c.createBuffer(1,Math.ceil(c.sampleRate*len),c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;const s=c.createBufferSource();s.buffer=b;return s};
 const filt=(c,type,f,q=.7)=>{const n=c.createBiquadFilter();n.type=type;n.frequency.value=f;n.Q.value=q;return n};
 const amp=(c,v=0)=>{const g=c.createGain();g.gain.value=v;return g};
 const line=(...n)=>{for(let i=1;i<n.length;i++)n[i-1].connect(n[i]);return n[0]};
 const fall=(g,t,v,len)=>{g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+len)};
 const tap=(c,o,t,v)=>{const n=noise(c,.03),g=amp(c);line(n,filt(c,'bandpass',2300,.9),g,o);fall(g,t,v,.022);n.start(t);const s=c.createOscillator(),k=amp(c);s.frequency.setValueAtTime(190,t);s.frequency.exponentialRampToValueAtTime(85,t+.05);line(s,k,o);fall(k,t,v*.9,.06);s.start(t);s.stop(t+.08)};
 const beep=(c,o,t,f,len,v)=>{const s=c.createOscillator(),g=amp(c);s.type='triangle';s.frequency.value=f;line(s,g,o);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.008);g.gain.setValueAtTime(v,t+len-.03);g.gain.linearRampToValueAtTime(0,t+len);s.start(t);s.stop(t+len+.02)};
 const play={
  key(c,o,t){tap(c,o,t,.42);tap(c,o,t+.075,.16)},
  /* rollers feed the sheet out in the same 14 steps as the paper slip */
  paper(c,o,t){const n=noise(c,.8),g=amp(c);line(n,filt(c,'bandpass',2100,.6),filt(c,'lowpass',5200),g,o);g.gain.setValueAtTime(0,t);for(let i=0;i<14;i++){g.gain.linearRampToValueAtTime(.2-.006*i,t+i*.05+.012);g.gain.linearRampToValueAtTime(.05,t+i*.05+.046)}g.gain.linearRampToValueAtTime(0,t+.76);n.start(t);tap(c,o,t+.72,.22);beep(c,o,t+.86,880,.13,.12)},
  bad(c,o,t){beep(c,o,t,233,.16,.24);beep(c,o,t+.23,196,.24,.24)},
  /* mains hum, a fan, and a carriage whose pitch follows the light: 2.3 s across, 2.3 s back */
  hum(c,o,t){const g=amp(c);g.connect(o);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+.3);const N=[],osc=(ty,f,v,...via)=>{const s=c.createOscillator(),k=amp(c,v);s.type=ty;s.frequency.value=f;line(s,...via,k,g);s.start(t);N.push(s);return s};
   osc('sawtooth',60,.16,filt(c,'lowpass',240));osc('sine',120,.07);const run=osc('sawtooth',150,.05,filt(c,'lowpass',620));
   const f=noise(c,2);f.loop=true;const band=filt(c,'bandpass',780,.8);line(f,band,amp2(c,.13),g);f.start(t);N.push(f);
   const l=c.createOscillator(),a=amp(c,38),b=amp(c,300);l.frequency.value=1/4.6;l.connect(a);a.connect(run.frequency);l.connect(b);b.connect(band.frequency);l.start(t);N.push(l);
   return{stop(t2){g.gain.cancelScheduledValues(t2);g.gain.setValueAtTime(1,t2);g.gain.linearRampToValueAtTime(0,t2+.35);for(const n of N)n.stop(t2+.4)}}}};
 const amp2=amp;
 const wake=()=>{if(!on)return false;const A=self.AudioContext||self.webkitAudioContext;if(!A)return false;try{if(!c){c=new A();out=amp(c,LEVEL);out.connect(c.destination)}if(c.state!=='running')c.resume().catch(()=>{});return true}catch{return false}};
 const go=n=>{if(wake()&&!document.hidden)try{play[n](c,out,c.currentTime+.005)}catch{}};
 const run=start=>{if(start){if(hum||!wake())return;const t=c.currentTime+.01;hum=play.hum(c,out,t);hum.t=t}else if(hum){const h=hum;hum=null;h.stop(Math.max(c.currentTime,h.t+.7))}};
 document.addEventListener('visibilitychange',()=>{if(c)out.gain.setTargetAtTime(document.hidden?0:LEVEL,c.currentTime,.05)});
 return{play,key:()=>go('key'),paper:()=>go('paper'),bad:()=>go('bad'),run,get on(){return on},set(v){on=v;if(v){if(navigator.userActivation?.isActive!==false)wake()}else{run(false);if(c)c.suspend().catch(()=>{})}},get state(){return{on,ctx:c?.state,hum:!!hum}}}})();
