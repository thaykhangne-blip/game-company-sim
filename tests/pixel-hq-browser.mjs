// Chromium integration: walking to a department must leave the isometric Home mounted.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep, extname } from 'node:path';
import { spawn } from 'node:child_process';

const root=process.cwd(), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const bin=process.env.CHROME_BIN||
  ['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/opt/google/chrome/chrome'].find(existsSync);
if(!bin)throw new Error('Chrome/Chromium required for Pixel Home browser verification');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8'};
const server=createServer((req,res)=>{
  let file;
  try{
    let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(pathname==='/')pathname='/index.html';
    file=resolve(root,'.'+pathname);
  }catch{res.writeHead(400).end();return;}
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
  res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');
  const stream=createReadStream(file);
  stream.on('error',()=>{if(!res.headersSent)res.writeHead(404).end()});
  stream.pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=await mkdtemp(join(tmpdir(),'pixel-hq-browser-'));
const chrome=spawn(bin,[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu',
  '--no-first-run','--disable-background-networking','--remote-debugging-port=0',
  '--user-data-dir='+profile,'about:blank'
],{stdio:['ignore','pipe','pipe'],env:{...process.env,DBUS_SESSION_BUS_ADDRESS:''}});
let ws,stderr='';
chrome.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-3000)});
async function until(callback,label,timeout=10000){
  const end=Date.now()+timeout;let last;
  while(Date.now()<end){
    if(chrome.exitCode!==null)throw new Error('Chromium exited: '+stderr);
    try{const found=await callback();if(found)return found;}catch(e){last=e;}
    await sleep(75);
  }
  throw new Error('Timed out waiting for '+label+(last?': '+last.message:'')+' '+stderr);
}
try{
  const endpoint=await until(async()=>{
    const lines=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).trim().split('\n');
    return lines.length>=2?'ws://127.0.0.1:'+lines[0]+lines[1]:null;
  },'DevTools endpoint',30000);
  ws=new WebSocket(endpoint);
  await new Promise((resolve,reject)=>{
    ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});
  });
  let seq=0;const pending=new Map(),errors=[];
  ws.addEventListener('message',event=>{
    const packet=JSON.parse(event.data);
    if(packet.method==='Runtime.exceptionThrown')
      errors.push(packet.params?.exceptionDetails?.exception?.description||packet.params?.exceptionDetails?.text);
    const item=pending.get(packet.id);if(!item)return;
    clearTimeout(item.timer);pending.delete(packet.id);
    if(packet.error)item.reject(new Error(packet.error.message));else item.resolve(packet.result);
  });
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+' timed out'));},12000);
    pending.set(id,{resolve,reject,timer});
    ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
  });
  const target=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId:target.targetId,flatten:true});
  await send('Target.activateTarget',{targetId:target.targetId});
  await send('Page.enable',{},sessionId);await send('Runtime.enable',{},sessionId);
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'},sessionId);
  const evalJS=async expression=>{
    const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
    if(response.exceptionDetails)throw new Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);
    return response.result?.value;
  };
  await until(()=>evalJS('!!document.querySelector("#splash .big")'),'initial game screen',20000);
  await evalJS('window.setup()');
  await until(()=>evalJS('!!document.querySelector("#studio-name")'),'studio creation');
  await evalJS('window.mc(0)');
  await until(()=>evalJS('window.runtime.S.g && !document.querySelector("#nav").hidden'),'created studio');
  await evalJS('window.selectTab("home");window.__hqOriginalCanvas=document.querySelector("#pixel-hq-canvas")');
  const initial=await evalJS("({tab:runtime.tab,saveTab:runtime.S.ui.tab,scene:!!document.querySelector('#pixel-hq-canvas'),english:document.querySelector('.pixel-home-header')?.textContent.includes('STUDIO LOBBY'),vietnamese:document.querySelector('.pixel-home-header')?.textContent.includes('SẢNH CÔNG TY')})");
  assert.deepEqual(initial,{tab:'home',saveTab:'home',scene:true,english:true,vietnamese:false});
  assert.equal(await evalJS('window.pixelHqGo("research")'),true);
  await until(()=>evalJS('document.querySelector("#pixel-hq-overlay")?.hidden===false'),'CEO reaching Research door',16000);
  const research=await evalJS("({tab:runtime.tab,saveTab:runtime.S.ui.tab,sameCanvas:window.__hqOriginalCanvas===document.querySelector('#pixel-hq-canvas'),connected:window.__hqOriginalCanvas.isConnected,title:document.querySelector('#pixel-hq-dialog-title')?.textContent,content:document.querySelector('#pixel-hq-panel')?.textContent.slice(0,350),ariaModal:document.querySelector('.pixel-hq-dialog')?.getAttribute('aria-modal')})");
  assert.equal(research.tab,'home');assert.equal(research.saveTab,'home');
  assert.equal(research.sameCanvas,true);assert.equal(research.connected,true);
  assert.equal(research.title,'Research');assert.match(research.content,/research/i);
  assert.equal(research.ariaModal,'true');
  await mkdir('artifacts/browser-smoke',{recursive:true});
  const photo=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sessionId);
  await writeFile('artifacts/browser-smoke/pixel-room-dialog.png',Buffer.from(photo.data,'base64'));

  // In-dialog navigation switches the content only, never the outer tab.
  await evalJS('window.selectTab("finance");window.selectFinanceTab("analytics")');
  const finance=await evalJS("({tab:runtime.tab,saveTab:runtime.S.ui.tab,viewTab:runtime.S.ui.financeTab,title:document.querySelector('#pixel-hq-dialog-title')?.textContent,sameCanvas:window.__hqOriginalCanvas===document.querySelector('#pixel-hq-canvas'),content:document.querySelector('#pixel-hq-panel')?.textContent.slice(0,400)})");
  assert.equal(finance.tab,'home');assert.equal(finance.saveTab,'home');
  assert.equal(finance.viewTab,'analytics');assert.equal(finance.title,'Finance');
  assert.equal(finance.sameCanvas,true);assert.match(finance.content,/finance|analytics/i);
  await evalJS('window.closePixelHqRoom()');
  const closed=await evalJS("({hidden:document.querySelector('#pixel-hq-overlay')?.hidden,sameCanvas:window.__hqOriginalCanvas===document.querySelector('#pixel-hq-canvas'),tab:runtime.tab,saveTab:runtime.S.ui.tab})");
  assert.deepEqual(closed,{hidden:true,sameCanvas:true,tab:'home',saveTab:'home'});
  assert.deepEqual(errors,[],'no uncaught Chromium errors during room navigation');
  console.log('Pixel Home Chromium passed: walk to Research → dialog → Finance subtab → close on same Canvas.');
}finally{
  ws?.close();chrome.kill('SIGTERM');
  await new Promise(resolve=>server.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
