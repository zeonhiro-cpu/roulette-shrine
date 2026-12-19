(() => {
  "use strict";
  // Original, synthesized drumroll and two-hit fanfare. No external audio or
  // downloads: the buffers are ready from the user's tap, including on iOS.
  function noise(seed) {
    let n=seed>>>0;
    return ()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/2147483648-1;};
  }
  const TAU=2*Math.PI;
  function soften(a, ceiling=.82) {
    let peak=0;
    for(let i=0;i<a.length;i++){a[i]=Math.tanh(a[i]);peak=Math.max(peak,Math.abs(a[i]));}
    if(peak>ceiling)for(let i=0;i<a.length;i++)a[i]*=ceiling/peak;
    return a;
  }
  function drumroll(sr){
    const duration=4.6, a=new Float32Array(Math.ceil(sr*duration)), rand=noise(0xCA5515);
    let t=0, hit=0;
    while(t<duration){
      const u=t/duration, start=Math.floor(t*sr), count=Math.min(Math.ceil(.13*sr),a.length-start);
      const level=(.16+.38*Math.pow(u,.76))*(hit%2===0?1:.86);
      let smooth=0, low=0;
      for(let j=0;j<count;j++){
        const s=j/sr, w=rand();smooth+=.36*(w-smooth);low+=.028*(smooth-low);
        const snap=(smooth-low)*1.9, env=Math.min(1,s/.0018)*Math.exp(-s/(.028+.006*u));
        const body=Math.sin(TAU*(185*s+7*(1-Math.exp(-35*s))))*.42*Math.exp(-s/.018);
        a[start+j]+=level*(snap*env+body);
      }
      t+=1/(15+17*Math.pow(u,.62))*(hit%2===0?.94:1.06);hit++;
    }
    // Fade only at the very end of natural playback. Actual stop follows the wheel.
    for(let i=Math.max(0,a.length-Math.floor(.012*sr));i<a.length;i++)a[i]*=(a.length-i)/(.012*sr);
    return soften(a,.78);
  }
  function fanfare(sr){
    const a=new Float32Array(Math.ceil(sr*1.85)), rand=noise(0x0A6E2026);
    const strikes=[
      {t:0,d:.20,notes:[196,293.665,392,493.883],amp:.65},
      {t:.225,d:1.55,notes:[130.813,261.626,329.628,391.995,523.251],amp:1}
    ];
    for(const {t,d,notes,amp} of strikes){
      const start=Math.floor(t*sr), count=Math.min(a.length-start,Math.ceil(sr*d));
      let slow=0;
      for(let j=0;j<count;j++){
        const s=j/sr, env=Math.min(1,s/.017)*Math.exp(-s/(d*.48))*Math.min(1,(d-s)/.13);
        const brightness=Math.exp(-s/.22);
        let chord=0;
        for(let k=0;k<notes.length;k++){
          const f=notes[k], p=TAU*f*s+.10*Math.sin(TAU*5.2*s);
          const brass=Math.sin(p)+(.42+.16*brightness)*Math.sin(2*p)+.22*Math.sin(3*p)+.095*Math.sin(4*p);
          chord+=brass*(k===0?1.15:1)/notes.length;
        }
        const w=rand();slow+=.08*(w-slow);
        const cymbal=(w-slow)*.24*Math.min(1,s/.003)*Math.exp(-s/(d*.27));
        const kick=.33*Math.sin(TAU*(94*s+2*(1-Math.exp(-38*s))))*Math.exp(-s/.065);
        const bell=.12*(Math.sin(TAU*1046.5*s)+.44*Math.sin(TAU*1568*s))*Math.exp(-s/.4);
        a[start+j]+=amp*(.77*chord*env+cymbal+kick+bell*Math.min(1,s/.008));
      }
    }
    return soften(a,.88);
  }
  function createPlayer(){
    let audio=null,rollBuffer=null,resultBuffer=null,current=null;
    function halt(){
      const old=current;current=null;
      if(old){try{old.source.stop();}catch(_){}try{old.source.disconnect();old.gain.disconnect();}catch(_){}}
    }
    function unlock(){
      try{
        if(!audio){
          const Audio=window.AudioContext||window.webkitAudioContext;
          if(!Audio)return;
          audio=new Audio();
        }
        // Resume synchronously within the user's click event.
        if(audio.state!=="running")audio.resume().catch(()=>{});
        if(!rollBuffer||!resultBuffer){
          const sr=audio.sampleRate||44100;
          const make=samples=>{const b=audio.createBuffer(1,samples.length,sr);b.getChannelData(0).set(samples);return b;};
          rollBuffer=make(drumroll(sr));resultBuffer=make(fanfare(sr));
        }
      }catch(_){}
    }
    function play(buffer,volume){
      halt();
      if(!audio||!buffer)return;
      try{
        const source=audio.createBufferSource(),gain=audio.createGain();
        source.buffer=buffer;gain.gain.value=volume;source.connect(gain);gain.connect(audio.destination);
        const item={source,gain};
        current=item;
        source.onended=()=>{if(current===item)current=null;try{source.disconnect();gain.disconnect();}catch(_){}};
        source.start();
      }catch(_){halt();}
    }
    return {unlock,stop:halt,roll:()=>play(rollBuffer,.86),result:()=>play(resultBuffer,.82)};
  }
  const api={createPlayer,drumroll,fanfare};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else window.ROULETTE_SOUND=api;
})();
