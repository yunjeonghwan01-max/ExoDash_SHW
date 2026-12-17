(async()=>{
 const test=(cond,key)=>{if(!cond)throw new Error(key)};
 const next=()=>new Promise(ok=>requestAnimationFrame(ok));
 const result={};
 s.paused=true;update();await next();
 let time=s.time;await next();test(time===s.time,'pause');
 $('#hide').click();test($('main').classList.contains('hidden'),'hide');view.click();
 test(!$('main').classList.contains('hidden'),'show');
 $('#rate').value=3;$('#rate').oninput({target:$('#rate')});
 test(s.speedKmh===900,'speed');$('#track').click();test(!racing,'track');
 $('#height').value=563;$('#height').oninput({target:$('#height')});
 test(s.altitude===.563,'alt');$('#flight').click();
 await next();test(auto&&!s.paused,'start');
 const seen=[];for(const p of [.14,.29,.79,.9999]){s.progress=p;await next();seen.push(+s.altitude.toFixed(3))}
 test(seen[0]>0&&seen[1]===1&&seen[2]<seen[1]&&seen[3]===0&&!auto,'sky');result.altitude=seen;
 $('#play').click();select(2);$('#gravity button').click();test(s.gravityMode==='LOW','mode');
 await next();
 const host=document.createElement('canvas');host.width=960;host.height=540;
 const g=host.getContext('2d');g.scale(2,2);g.fillStyle='#ff2121';g.lineWidth=3;g.globalAlpha=.87;
 g.beginPath();g.rect(8,10,11,6);
 const verify=()=>test(g.getTransform().a===2&&g.lineWidth===3&&g.fillStyle==='#ff2121'&&Math.abs(g.globalAlpha-.87)<.001&&g.isPointInPath(24,23),'ctx');
 function render(params){
  const state=Object.freeze({...s,width:480,height:270,dpr:2,cameraX:-22038,cameraY:-96,...params});
  art.drawBackground(g,state);verify();art.drawForeground(g,state);verify();
 }
 let count=0;
 for(const quality of ['LOW','MEDIUM','HIGH']){
  for(let i=0;i<6;i++){
   const biome=names[i],nextBiome=names[(i+1)%6];
   for(const transition of [0,.47,1]){
    render({biome,nextBiome,transition,altitude:.52,quality});
    test(g.getImageData(825,230,1,1).data[3]===255,biome);count++;
   }
   await next();
  }
 }
 result.renders=count;art.dispose();art.init();render({biome:'CITY'});art.dispose();
 result.fps={};
 for(let i=0;i<6;i++){
  select(i);s.quality='HIGH';s.paused=false;s.altitude=.99;
  await next();await next();const a=await next();let b;
  for(let j=0;j<28;j++)b=await next();
  result.fps[names[i]]=Math.round(28000/(b-a));s.paused=true;
 }
 // Run the entire ascent and descent at 3x, including the optional track.
 select(4);racing=true;s.paused=true;$('#flight').click();
 let highest=0,steps=0;const begin=performance.now();
 while(auto&&performance.now()-begin<14000){
  await next();highest=Math.max(highest,s.altitude);steps++;
 }
 test(!auto&&highest===1&&s.altitude===0,'flight');
 result.flightFrames=steps;
 s.paused=true;
 return result;
})()
