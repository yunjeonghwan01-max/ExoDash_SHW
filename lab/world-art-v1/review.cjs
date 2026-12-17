const cp=require("node:child_process"),fs=require("fs"),url=require("url"),path=require('path');
const chrome=cp.spawn("C:/Program Files/Google/Chrome/Application/chrome.exe",["--headless=new","--disable-background-networking","--no-first-run","--no-default-browser-check","--remote-debugging-pipe","--user-data-dir="+path.join(process.env.TEMP,'ExoWorldReview05')],{windowsHide:true,stdio:['ignore','ignore','pipe','pipe','pipe']});
chrome.stderr.on('data',b=>{if(/FATAL/.test(b))console.error(String(b).slice(0,200))});
let id=0,sessionId,buf='',calls={};
function send(method,params={}){return new Promise((ok,fail)=>{calls[++id]=[ok,fail];chrome.stdio[3].write(JSON.stringify({method,params,id,sessionId})+'\0')})}
chrome.stdio[4].setEncoding("utf8").on("data",data=>{buf+=data;let a=buf.split('\0');buf=a.pop();for(let s of a){
 let m=JSON.parse(s);if(m.id)calls[m.id][m.error?1:0](m.error||m.result);
 if(m.method==='Runtime.exceptionThrown')console.error(m.params.exceptionDetails.exception.description);
}});
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
async function run(expression){
 let r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
 if(r.exceptionDetails)throw r.exceptionDetails.exception.description;return r.result.value;
}
async function size(width,height,mobile=false){
 await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
 await wait(150);
}
async function shot(name){
 await wait(65);
 fs.writeFileSync('shots/'+name+'.png',Buffer.from((await send("Page.captureScreenshot")).data,'base64'));
}
(async()=>{
 const {targetId}=await send("Target.createTarget",{url:"about:blank"});
 sessionId=(await send("Target.attachToTarget",{targetId,flatten:true})).sessionId;
 await send("Runtime.enable");
 await size(1280,720);
 await send('Page.navigate',{url:url.pathToFileURL(path.resolve('preview/index.html')).href});await wait(800);
 await run("s.paused=true;$('main').classList.add('hidden');s.quality='HIGH';");
 for(const [i,name,a=0,g='NORMAL',d=1624] of [[0,'original'],[1,'city'],[2,'space'],[2,'low',0,'LOW'],[2,'high',0,'HIGH'],[3,'volcano'],[4,'sky',1],[4,'ground'],[4,'cloud',.39],[4,'mid',.62],[5,'ice']]){
  await run("select("+i+");art.dispose();Object.assign(s,{altitude:"+a+",gravityMode:'"+g+"',cameraX:"+d+",time:3.6});paint()");
  await shot(name);
 }
 await size(844,390,true);
 await run("select(4);s.altitude=.88;$('main').classList.remove('hidden');racing=true;update()");
 await shot('mobile');
 await run("s.paused=false;update()");await wait(1500);await shot("mobile");
 await run("s.paused=true;update()");await size(1366,768);
 await run(fs.readFileSync("checks.js","utf8")).then(console.log);
 await run("s.paused=true;select(1);s.cameraX=2210;racing=true;update();$('main').classList.add('hidden')");await shot("race");
 await size(812,375,true);
 for(const i of [0,1,2,3,4,5]){
  await run("select("+i+");s.quality='MEDIUM';s.cameraX=4300;s.altitude=.235;racing=true;update()");
  await shot("run"+i);
 }
 await run("select(4);s.altitude=.5;racing=false;update()");await shot("half");
})().catch(console.error).finally(()=>send('Browser.close'));
