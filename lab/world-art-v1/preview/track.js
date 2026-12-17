// Optional foreground for judging contrast. Independent of SpaceWorld.
const tones={
 ORIGINAL:['#93f4bb','#4ab7c3','#47cb99'],CITY:['#8392b6','#334772','#f24a51'],
 SPACE:['#93f4bb','#4ab7c3','#47cb99'],VOLCANO:['#8374ba','#403876','#ffb647'],
 SKY:['#ffb466','#ef6680','#ff7946'],ICE:['#b7fffa','#4aa8ed','#57dcfc']
};
function racePreview(c,w,h,d,id,slope=0){
 const palette=tones[id];
 const {sin,cos,PI}=Math,W=w*840/h,x=W*.245;
 c.save();c.scale(h/840,h/840);
 const terrain=u=>76*sin(u*.0051)+30*cos(u*.011);
 const road=u=>666+terrain(u)-terrain(d)*.49+slope*218*Math.tanh((u-d)/380);
 const ball=u=>{
  const phase=((u+475)%3420+3420)%3420;
  return road(u)-29-137*Math.max(0,sin(PI*phase/900))**2*(phase<900);
 };
 const path=new Path2D();
 for(let i=-6;i<W+9;i+=4)path.lineTo(i,road(i+d-x));
 const ground=new Path2D(path);ground.lineTo(W+8,1220);ground.lineTo(-8,1220);
 const g=c.createLinearGradient(0,555,0,880);
 g.addColorStop(0,palette[0]);g.addColorStop(1,palette[1]);
 c.fillStyle=g;c.fill(ground);
 c.save();c.clip(ground);
 for(let i=x-d%310-620;i<W+420;i+=310){
  c.fillStyle='#ffffff33';c.beginPath();c.moveTo(i,530);c.lineTo(i+68,530);c.lineTo(i-142,850);c.lineTo(i-210,850);c.fill();
 }
 c.translate(0,33);c.strokeStyle='#effff987';c.lineWidth=17;c.stroke(path);
 c.translate(0,42);c.strokeStyle='#476fb84d';c.lineWidth=12;c.stroke(path);c.restore();
 c.strokeStyle=palette[2];c.lineWidth=10;c.stroke(path);c.strokeStyle='white';c.lineWidth=3;c.stroke(path);
 for(let i=0;i<11;i++){
  const u=(i*711-d*1.14)%(W+210),v=130+i*317%565;
  const X=u<0?u+W+210:u;
  c.beginPath();c.moveTo(X-160,v);c.lineTo(X-118+i*3,v);
  c.lineWidth=1.2+i%2;
  const light=c.createLinearGradient(X-160,0,X-118+i*3,0);
  light.addColorStop(0,'#fff8');light.addColorStop(1,'#ffffff00');
  c.strokeStyle=light;c.stroke();
 }
 const tail=c.createLinearGradient(x-245,0,x,0);
 tail.addColorStop(0,'#ff73c800');tail.addColorStop(.7,'#ff70cfbb');tail.addColorStop(1,'white');
 c.fillStyle=tail;c.beginPath();
 for(let i=240;i>=0;i-=4)c.lineTo(x-i,ball(d-i)-(240-i)*.068);
 for(let i=0;i<=240;i+=4)c.lineTo(x-i,ball(d-i)+(240-i)*.068);
 c.fill();c.translate(x,ball(d));
 const disc=r=>{c.beginPath();c.arc(0,0,r,0,2*PI)};
 const aura=c.createRadialGradient(0,0,22,0,0,76);aura.addColorStop(0,'#ff60b5cc');aura.addColorStop(1,'#ff509900');
 disc(76);c.fillStyle=aura;c.fill();
 c.rotate(d/26);
 const body=c.createRadialGradient(-8,-9,3,0,0,26);body.addColorStop(0,'#ffadef');body.addColorStop(.55,'#ff4fa8');body.addColorStop(1,'#cc287f');
 disc(25);c.fillStyle=body;c.fill();c.strokeStyle='#fff';c.lineWidth=3;c.stroke();
 c.setLineDash([7,8]);disc(35);c.lineWidth=2;c.stroke();c.restore();
}
