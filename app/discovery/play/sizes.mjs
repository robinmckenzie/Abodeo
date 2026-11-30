// PROTOTYPE, throwaway. The main moments at other window sizes.
import {launch} from "./lib.mjs";
const U="http://localhost:5190",bar='.screen-panel button[data-project-id]';
const byText=(s,t)=>`([...document.querySelectorAll("${s}")].find(e=>e.textContent.includes("${t}")))`;
for(const [w,h] of [[1920,1080],[1280,720],[1024,768],[390,844]]){
const b=await launch(w,h),n=`z${w}-`;
await b.goto(U+"/discover");await b.sleep(1500);await b.shot(n+"0");
await b.click(".button-main");await b.sleep(6500);await b.shot(n+"1");
await b.click(bar);await b.until("tick");await b.sleep(600);await b.click(".discovery-show-me");await b.sleep(500);await b.shot(n+"2");
await b.key("j");await b.sleep(700);await b.shot(n+"3");
await b.click(byText(".discovery-journal footer button","3."));await b.sleep(4500);
await b.click(bar);await b.sleep(1300);await b.click(".discovery-show-me");await b.sleep(500);await b.shot(n+"4");
await b.ev(`(()=>{const s=JSON.parse(sessionStorage.getItem("abodeo-discovery-state"));sessionStorage.setItem("abodeo-discovery-state",JSON.stringify({...s,questId:null,isEnded:true,xp:300,mist:0,endedAt:Date.now(),known:["add","keys","notes","move","people","menu","create","calendar"]}))})()`);
await b.goto(U+"/dashboard");await b.sleep(800);await b.shot(n+"5");
console.log(w,await b.st(),b.log.join("\n"));await b.close();}
