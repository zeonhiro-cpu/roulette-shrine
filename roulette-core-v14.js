(() => {
  "use strict";
  const MAX_ITEMS = 1000;
  const modes = ["equal","weighted"];
  const validProbability = n => Number.isInteger(n) && n >= 0 && n <= 1000;
  function valid(settings) {
    const {mode,results} = settings || {};
    return modes.includes(mode) && Array.isArray(results) && results.length >= 1 &&
      results.length <= MAX_ITEMS && results.every(r => r && typeof r.name === "string" &&
        r.name.trim().length >= 1 && r.name.length <= 20 && validProbability(r.probability) &&
        typeof r.reward === "string" && r.reward.length <= 100 && typeof r.effect === "string") &&
      (mode === "equal" || results.reduce((s,r)=>s+r.probability,0) === 1000);
  }
  function equalTenths(count) {
    const base = Math.floor(1000/count), remainder = 1000%count;
    return Array.from({length:count},(_,i)=>base+(i<remainder?1:0));
  }
  function randomInt(upper, cryptoSource = globalThis.crypto) {
    if (!Number.isInteger(upper) || upper<1 || upper>4294967296) throw Error("Invalid range");
    const limit = 4294967296 - (4294967296 % upper);
    const a = new Uint32Array(1);
    do { cryptoSource.getRandomValues(a); } while (a[0]>=limit);
    return a[0]%upper;
  }
  function segments(settings) {
    if (!valid(settings)) throw Error("Invalid roulette settings");
    const n = settings.results.length;
    const weights = settings.mode === "equal" ? Array(n).fill(1) : settings.results.map(x=>x.probability);
    const total = weights.reduce((s,x)=>s+x,0);
    let running = 0;
    return weights.map((weight,index)=>{
      const start = running/total;
      running += weight;
      return {index,weight,start,end:running/total,probability:weight/total};
    });
  }
  function choose(settings, random = randomInt) {
    const slices=segments(settings);
    const total=slices.reduce((sum,s)=>sum+s.weight,0);
    let r=random(total);
    for(const slice of slices) {
      if(r<slice.weight) return slice;
      r-=slice.weight;
    }
    throw Error("No winning item");
  }
  const norm = v => ((v%360)+360)%360;
  function rotationFor(slice,current,extraTurns=5,fraction=.5) {
    // The pointer is fixed at 12 o'clock. A clockwise wheel rotation moves the
    // winning position to the pointer. Keep the stop point inside its sector.
    if(slice.weight<=0) throw Error("Zero probability item");
    const f=Math.max(.15,Math.min(.85,fraction));
    const target=norm(-360*(slice.start+(slice.end-slice.start)*f));
    return current+360*extraTurns+norm(target-norm(current));
  }
  function atPointer(slices,rotation) {
    const p=norm(-rotation)/360;
    return slices.find(s=>s.weight>0 && p>=s.start && p<s.end)?.index ?? -1;
  }
  function displayProbability(slice,mode) {
    const pct=slice.probability*100;
    if(mode==="weighted") return pct.toFixed(1)+"%";
    const rounded=Math.round(pct*100)/100;
    return Math.abs(pct-rounded)<1e-10 ? String(rounded)+"%" : "約"+pct.toFixed(2)+"%";
  }
  const api={MAX_ITEMS,valid,equalTenths,randomInt,segments,choose,norm,rotationFor,atPointer,displayProbability};
  if(typeof module!=="undefined" && module.exports)module.exports=api;
  else window.ROULETTE_CORE=api;
})();
