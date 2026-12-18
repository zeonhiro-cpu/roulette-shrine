(() => {
  "use strict";
  const OUTFIT_COUNT=10, POSE_COUNT=3;
  const two=n=>String(n).padStart(2,"0");
  const outfitPath=n=>`roulette-outfit-${two(n)}.webp`;
  const posePath=(n,p)=>`roulette-o${two(n)}-normal-${two(p)}.webp`;
  const labels=["ハート","猫とハイタッチ","キャンディ"];
  const chooseOutfit=random=>1+random(OUTFIT_COUNT);
  const choosePose=random=>1+random(POSE_COUNT);
  const api={OUTFIT_COUNT,POSE_COUNT,outfitPath,posePath,labels,chooseOutfit,choosePose};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else window.ROULETTE_ART=api;
})();
