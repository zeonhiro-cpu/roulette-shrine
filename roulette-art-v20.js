(() => {
  "use strict";
  const OUTFIT_COUNT=10, POSE_COUNT=3;
  const two=n=>String(n).padStart(2,"0");
  const outfitPath=n=>`roulette-watch-${two(n)}-v15.webp`;
  const fallbackPath=n=>`roulette-outfit-${two(n)}.webp`;
  const posePath=(n,p)=>`roulette-o${two(n)}-portrait-${two(p)}.webp`;
  const labels=["ハート","ダブルピース","ほっぺポーズ"];
  const chooseOutfit=random=>1+random(OUTFIT_COUNT);
  const choosePose=random=>1+random(POSE_COUNT);
  const api={OUTFIT_COUNT,POSE_COUNT,outfitPath,fallbackPath,posePath,labels,chooseOutfit,choosePose};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else window.ROULETTE_ART=api;
})();
