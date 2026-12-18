(() => {
  "use strict";
  const $=id=>document.getElementById(id), core=window.ROULETTE_CORE, FX=window.OMIKUJI_EFFECTS;
  const cfg=window.OMIKUJI_CONFIG||{};
  const configured=cfg.supabaseUrl&&!cfg.supabaseUrl.startsWith("YOUR_")&&cfg.supabaseAnonKey&&!cfg.supabaseAnonKey.startsWith("YOUR_")&&window.supabase;
  const client=configured?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null;
  const colors=["#bf526c","#d9974e","#5e9a90","#9774a6","#c66c9d","#8f9c5b","#a95b59","#7396b3","#bd8270","#9f6190","#609c9e","#b18b44","#b45d7d","#7d83ad","#ce895d","#8f9b77","#a967ab","#b67f91","#5c9091","#b87653"];
  let settings=null,slices=[],busy=false,rotation=0;
  const canvas=$("wheel"),ctx=canvas.getContext("2d"),size=canvas.width,c=size/2,r=c-3;
  const reduced=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const turn=Math.PI*2;
  function drawWheel(){
    ctx.clearRect(0,0,size,size);
    if(!slices.length){ctx.fillStyle="#f6d8d9";ctx.beginPath();ctx.arc(c,c,r,0,turn);ctx.fill();return;}
    for(const s of slices){
      if(s.weight===0)continue;
      const begin=s.start*turn-Math.PI/2, end=s.end*turn-Math.PI/2;
      ctx.beginPath();ctx.moveTo(c,c);ctx.arc(c,c,r,begin,end);ctx.closePath();
      ctx.fillStyle=colors[s.index%colors.length];ctx.fill();
      if(s.probability>=.008){ctx.strokeStyle="#ffefd9";ctx.lineWidth=Math.min(5,s.probability*size*.35);ctx.stroke();}
      const mid=(begin+end)/2, ratio=s.probability;
      if(ratio<.012)continue; // tiny sectors remain accurate; full labels are listed below.
      ctx.save();ctx.translate(c,c);ctx.rotate(mid+Math.PI/2);
      ctx.fillStyle="#fff9ea";ctx.textAlign="center";ctx.textBaseline="middle";
      const font=ratio>=.2?46:ratio>=.1?37:ratio>=.05?29:22;
      ctx.font="800 "+font+"px sans-serif";
      ctx.shadowColor="#3e1b3059";ctx.shadowBlur=3;
      const offset=-r*.70;
      if(ratio>=.10){
        const maxWidth=Math.min(r*1.42,2*r*.70*Math.sin(Math.PI*Math.min(ratio,.5))*.85);
        ctx.fillText(String(s.index+1),0,offset-font*.6);
        let label=settings.results[s.index].name;
        while(ctx.measureText(label).width>maxWidth && label.length>1)label=label.slice(0,-1);
        if(label!==settings.results[s.index].name)label=label.slice(0,Math.max(1,label.length-1))+"…";
        ctx.font="700 "+Math.max(21,font*.72)+"px sans-serif";
        ctx.fillText(label,0,offset+font*.55,maxWidth);
      }else ctx.fillText(String(s.index+1),0,offset);
      ctx.restore();
    }
    ctx.beginPath();ctx.arc(c,c,r-3,0,turn);ctx.strokeStyle="#fff0bd";ctx.lineWidth=5;ctx.stroke();
  }
  function setRotation(value){rotation=value;canvas.style.transform="rotate("+value+"deg)";}
  function render(){
    slices=core.segments(settings);
    drawWheel();setRotation(0);
    $("prob-mode").textContent=settings.mode==="equal"?"均等抽選":"個別確率設定";
    $("prob-note").textContent=settings.mode==="equal"?
      "すべての項目が同じ確率です（1/"+settings.results.length+"）。":
      "円の面積は設定された確率に対応します。0%の項目は抽選対象外です。";
    const list=$("probabilities");list.replaceChildren();
    for(const s of slices){
      const li=document.createElement("li"),num=document.createElement("span"),label=document.createElement("span"),pct=document.createElement("span");
      num.className="number";num.textContent=String(s.index+1);num.style.background=colors[s.index%colors.length];
      label.className="item-label";label.textContent=settings.results[s.index].name;
      pct.className="percentage";pct.textContent=core.displayProbability(s,settings.mode);
      if(!s.weight)li.className="zero";
      li.append(num,label,pct);list.append(li);
    }
  }
  async function fetchSettings(){
    if(!client)throw Error("接続設定なし");
    const {data,error}=await client.from("roulette_settings").select("mode,results").eq("id",1).single();
    if(error||!core.valid(data))throw Error("設定を取得できません");
    return {mode:data.mode,results:data.results};
  }
  function errorDisplay(){
    $("wheel-status").textContent=client?"設定を読み込めません。通信・Supabaseの初期設定を確認してください。":"config.js の接続設定を確認してください。";
    $("spin-button").disabled=true;$("reload-button").hidden=false;
  }
  async function refresh(){
    if(busy)return;
    $("spin-button").disabled=true;$("reload-button").hidden=true;
    $("wheel-status").textContent="設定を読み込んでいます…";
    try{ settings=await fetchSettings();render();$("wheel-status").textContent="";$("spin-button").disabled=false;}
    catch(e){settings=null;errorDisplay();}
  }
  // Web Audio is unlocked directly from the spin button on mobile.
  let audio,lastSource=null,decoded=false,lastTick=0;
  const kinds=["premium","special","normal","sad","very-sad"];
  const buffers=new Map();
  const soundRequests=new Map(kinds.map(k=>[k,fetch("se-v63-"+k+".wav").then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)]));
  function unlock(){
    try{
      audio ||= new (window.AudioContext||window.webkitAudioContext)();
      audio.resume().catch(()=>{});
      if(!decoded){decoded=true;for(const [kind,p] of soundRequests){p.then(bytes=>bytes&&audio.decodeAudioData(bytes.slice(0))).then(b=>{if(b)buffers.set(kind,b)}).catch(()=>{});}}
    }catch(e){}
  }
  function stopSound(){if(lastSource){try{lastSource.stop();}catch(e){}lastSource=null;}}
  function tone(freq,length=.06,volume=.045,type="triangle",offset=0){
    if(!audio)return;
    try{
      const t=audio.currentTime+offset,osc=audio.createOscillator(),gain=audio.createGain();
      osc.frequency.value=freq;osc.type=type;gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.009);gain.gain.exponentialRampToValueAtTime(.0001,t+length);
      osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+length+.01);
      osc.onended=()=>{osc.disconnect();gain.disconnect();};
    }catch(e){}
  }
  function tick(now){if(now-lastTick<42||!audio)return;lastTick=now;tone(850,.055,.04);}
  function resultSound(kind){
    stopSound();
    if(!audio)return;
    const buffer=buffers.get(kind);
    if(buffer){
      try{const s=audio.createBufferSource(),g=audio.createGain();lastSource=s;s.buffer=buffer;g.gain.value=.72;s.connect(g);g.connect(audio.destination);s.onended=()=>{if(lastSource===s)lastSource=null;s.disconnect();g.disconnect();};s.start();return;}catch(e){}
    }
    const notes={premium:[523,659,784,1047],special:[784,988,1175],normal:[523,659,784],sad:[110],"very-sad":[147,73]};
    (notes[kind]||notes.normal).forEach((f,i)=>tone(f,.38,.12,"sine",i*.16));
  }
  function animate(to){
    return new Promise(resolve=>{
      const from=rotation,duration=reduced()?130:4400;
      const start=performance.now();
      let previous=core.atPointer(slices,from);
      function frame(now){
        const progress=Math.min(1,(now-start)/duration), eased=1-Math.pow(1-progress,4);
        setRotation(from+(to-from)*eased);
        const i=core.atPointer(slices,rotation);
        if(i!==previous&&!reduced())tick(now);
        previous=i;
        if(progress<1)requestAnimationFrame(frame);else{setRotation(to);resolve();}
      }
      requestAnimationFrame(frame);
    });
  }
  function showResult(item,slice,effect,mode){
    const section=$("roulette-result"),k=effect.kind;
    section.className="roulette-result "+k+"-luck";
    $("result-name").textContent=item.name;
    $("result-prob").textContent="抽選確率："+core.displayProbability(slice,mode);
    $("reward-name").textContent=item.reward.trim();
    $("reward-card").hidden=!item.reward.trim();
    $("result-sparkle").textContent={premium:"✦ ✨ ✦ ✨ ✦",special:"🌸 ♡ 🌸",normal:"✦ ◇ ✦",sad:"💧 ◇ 💧","very-sad":"☔ 💧 ☔"}[k];
    const layer=$("effect-particles");layer.replaceChildren();
    if(k!=="normal"&&!reduced()){
      const chars=k==="premium"?["✦","✨","◆","🎊"]:k==="special"?["🌸","♡","✧"]:["💧","│"];
      for(let i=0;i<(k==="premium"?40:22);i++){
        const el=document.createElement("span");el.textContent=chars[i%chars.length];el.style.left=Math.random()*100+"%";el.style.animationDelay=Math.random()*1.3+"s";layer.append(el);
      }
    }
    $("wheel-screen").hidden=true;section.hidden=false;
    resultSound(k);section.scrollIntoView({block:"start",behavior:"instant"});
  }
  function back(){
    stopSound();$("roulette-result").hidden=true;$("wheel-screen").hidden=false;
    $("spin-message").textContent="ルーレットを回そう！";$("wheel-status").textContent="";
    $("spin-button").disabled=!settings;
  }
  async function spin(){
    if(busy||!settings)return;
    busy=true;stopSound();unlock();$("spin-button").disabled=true;$("again-button").disabled=true;$("back-button").disabled=true;
    $("spin-message").textContent="運命のルーレット…";$("wheel-status").textContent="最新の設定を確認しています…";
    try{
      const latest=await fetchSettings();
      if(JSON.stringify(latest)!==JSON.stringify(settings)){settings=latest;render();}
      const fixed=settings,chosen=core.choose(fixed),item=fixed.results[chosen.index],effect=FX.resolve(item.effect);
      $("result-art").src=effect.art;$("result-art").alt="カシオレ巫女・"+effect.label;
      if(typeof $("result-art").decode==="function")$("result-art").decode().catch(()=>{});
      $("wheel-status").textContent="回転中…";
      const target=core.rotationFor(chosen,rotation,reduced()?0:5,.15+.7*core.randomInt(1000)/999);
      await animate(target);
      // The result must coincide with the sector beneath the pointer.
      if(core.atPointer(slices,rotation)!==chosen.index)throw Error("当選位置の検証に失敗");
      $("wheel-status").textContent=item.name+" に当選！";
      $("spin-message").textContent="結果を発表するよ！";
      if(!reduced())await new Promise(r=>setTimeout(r,650));
      showResult(item,chosen,effect,fixed.mode);
    }catch(e){
      settings=null;errorDisplay();$("spin-message").textContent="もう一度確認してね。";
    }finally{
      busy=false;$("spin-button").disabled=!settings;$("again-button").disabled=false;$("back-button").disabled=false;
    }
  }
  $("spin-button").addEventListener("click",spin);
  $("again-button").addEventListener("click",()=>{back();return spin();});
  $("back-button").addEventListener("click",back);
  $("reload-button").addEventListener("click",refresh);
  drawWheel();refresh();
})();
