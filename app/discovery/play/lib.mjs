import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
// PROTOTYPE, throwaway. Headless Chrome for run.mjs. Takes a folder for screenshots.
const S = process.argv[2];
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function launch(w=1440,h=900) {
  mkdirSync(S + "/shots", {recursive:true});
  const dir = mkdtempSync(S + "/prof-");
  const port = 9300 + Math.floor(Math.random()*500);
  const p = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new","--remote-debugging-port="+port,"--user-data-dir="+dir,"--no-first-run","--mute-audio",`--window-size=${w},${h}`,"about:blank"], {stdio:"ignore"});
  let t; for (let i=0;i<50;i++){ await sleep(200); try { t=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x=>x.type==="page"); if(t)break; } catch{/* Not up yet. */} }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
  let id=0; const wait=new Map(); const log=[];
  ws.onmessage = e => { const m=JSON.parse(e.data); if(m.id){wait.get(m.id)?.(m);} else if(m.method==="Runtime.exceptionThrown") log.push("EXC "+(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text).slice(0,400)); else if(m.method==="Runtime.consoleAPICalled"&&["error","warning"].includes(m.params.type)) log.push(m.params.type+" "+m.params.args.map(a=>a.value||a.description).join(" ").slice(0,500)); };
  const send=(method,params={})=>new Promise(r=>{const i=++id;wait.set(i,m=>{wait.delete(i);if(m.error)console.log("CDPERR",method,m.error.message);r(m.result)});ws.send(JSON.stringify({id:i,method,params}))});
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:1,mobile:false});
  const ev=async x=>{const r=await send("Runtime.evaluate",{expression:x,awaitPromise:true,returnByValue:true}); if(r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value};
  const b={send,ev,log,sleep,
    goto:async u=>{await send("Page.navigate",{url:u});await sleep(3500)},
    shot:async n=>{const r=await send("Page.captureScreenshot",{format:"png"});writeFileSync(`${S}/shots/${n}.png`,Buffer.from(r.data,"base64"))},
    // expression giving an element
    pos:async x=>ev(`(()=>{const e=${x.startsWith("(")?x:`[...document.querySelectorAll(${JSON.stringify(x)})].find(e=>e.getBoundingClientRect().width>0)`};if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`),
    move:async x=>{const p=await b.pos(x); await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:p.x,y:p.y});return p},
    click:async x=>{const p=await b.pos(x);if(!p){console.log("NOT FOUND",x);return}
      await send("Input.dispatchMouseEvent",{type:"mouseMoved",...p});
      for(const type of["mousePressed","mouseReleased"])await send("Input.dispatchMouseEvent",{type,...p,button:"left",clickCount:1});await sleep(250)},
    type:async t=>{await send("Input.insertText",{text:t});await sleep(150)},
    key:async(key,mod=0)=>{const vk={Enter:13,Escape:27,j:74,e:69,a:65,Delete:46}[key];const text=key==="Enter"?"\r":key.length===1&&!mod?key:undefined;
      await send("Input.dispatchKeyEvent",{type:"keyDown",key,windowsVirtualKeyCode:vk,modifiers:mod,text});await send("Input.dispatchKeyEvent",{type:"keyUp",key,windowsVirtualKeyCode:vk,modifiers:mod});await sleep(200)},
    st:async()=>ev(`(()=>{const s=JSON.parse(sessionStorage.getItem("abodeo-discovery-state")||"null");return s&&[s.questId,s.isPausing,s.hasHint,s.xp,s.learned.join(","),s.found.join(",")].join(" | ")})()`),
    until:async(q,ms=8000)=>{for(let t=0;t<ms;t+=100){const s=await b.st();if(s&&s.startsWith(q+" | false"))return true;await sleep(100)}console.log("TIMEOUT waiting for",q,await b.st());return false},
    close:async()=>{await send("Browser.close");p.kill();}};
  return b;
}
