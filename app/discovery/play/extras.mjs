// PROTOTYPE, throwaway. Plays what run.mjs does not: hints by themselves, the
// other secrets, dragging, opening in place, jumping, starting again, leaving.
import {launch} from "./lib.mjs";
const b=await launch();const U="http://localhost:5190";
const T=(t,p)=>`([...document.querySelectorAll(".task")].find(t=>t.textContent.toLowerCase().includes("${t}"))?.querySelector(${JSON.stringify(p)}))`;
const bar='.screen-panel button[data-project-id]', barOf=t=>`([...document.querySelectorAll("${bar}")].find(e=>e.textContent.includes("${t}")))`;
const byText=(s,t)=>`([...document.querySelectorAll("${s}")].find(e=>e.textContent.includes("${t}")))`;
const say=async n=>console.log(n,"->",await b.st());
const shot=async n=>{await b.sleep(500);await b.shot(n)};
await b.goto(U+"/discover");await b.sleep(2000);
await b.ev(`localStorage.setItem("abodeo-project:real","untouched")`);
await b.click(".button-main");await b.sleep(6500);await shot("g1-auto-hint-open");await say("auto hint for open");
await b.click(bar);await b.until("tick");await b.sleep(14500);await say("auto hint for tick");await shot("g2-auto-hint-tick");
// Journal opened by J inside the window, and Esc closes only it.
await b.key("j");await shot("g3-journal-early");await b.key("Escape");await b.sleep(500);console.log("journal",await b.ev(`!!document.querySelector(".discovery-journal")`),"window",await b.ev(`!!document.querySelector(".project-window")`));
// Sound button
await b.click('.discovery-round:last-of-type');await say("sound");
// Jump to chapter 2.
await b.key("j");await b.sleep(500);await b.click(byText(".discovery-journal footer button","2."));await b.sleep(5000);await say("jump 2");await shot("g4-jump2");
await b.click(bar);await b.sleep(1200);
// Type several lines.
await b.click(".task-section .task-entry");await b.type("Sweep the path\nFeed the cat");await b.key("Enter");await b.sleep(800);await say("armful");await shot("g5-armful");
await b.until("rename");
// Drag breakfast above the gate, early (Instinct).
await b.sleep(1500);await b.click(T("gate",".task-title"));await b.key("a",2);await b.type("Fix the squeaky door");await b.key("Enter");await b.until("move");await shot("g6-move");
{const a=await b.pos(T("breakfast",".task-drag")),z=await b.pos(T("kettle",".task-title"));
await b.send("Input.setInterceptDrags",{enabled:false});
const m=(type,x,y,o={})=>b.send("Input.dispatchMouseEvent",{type,x,y,button:"left",buttons:1,...o});
await m("mouseMoved",a.x,a.y,{button:"none",buttons:0});await m("mousePressed",a.x,a.y,{clickCount:1});
for(let i=1;i<=10;i++){await m("mouseMoved",a.x,a.y+(z.y-8-a.y)*i/10);await b.sleep(40)}
await b.sleep(200);await b.shot("g7-dragging");await m("mouseReleased",a.x,z.y-8,{buttons:0,clickCount:1});await b.sleep(900);await say("drag");await shot("g8-dragged")}
await b.until("assign");
// Delete a task and undo it.
await b.move(T("cat",".task-title"));await b.click(T("cat",'[aria-label^="Delete"]'));await b.sleep(500);await shot("g9-deleted");
await b.click('[aria-label^="Undo deleting"]');await b.sleep(700);await say("undo");
// Notes
await b.click('.project-form textarea[name="notes"]');await b.type("Remember the jam");await b.sleep(1500);await say("notes");await shot("g10-notes");
// Assign the whole project, early.
await b.click('.project-form .assignee-option:nth-of-type(2)');await b.sleep(1000);await say("assign project");
await b.click(".project-form-close");await b.sleep(1500);await b.until("people");
// E, then everything in place.
await b.key("e");await b.sleep(800);await say("switch");await shot("g11-switched");
await b.click(bar);await b.sleep(1500);await shot("g12-in-place");await b.click(".discovery-show-me");await shot("g13-in-place-hint");
await b.click(".project-bar-collapse");await b.sleep(900);await shot("g14-in-place-closed");
// Logo, from People.
await b.click('.app-menu a[href="/people"]');await b.sleep(1500);await say("people");
await b.click(".app-layout h1 a");await b.sleep(1500);await say("logo");await shot("g15-logo");
// Jump to chapter 4, in place.
await b.key("j");await b.sleep(500);await shot("g16-journal");await b.click(byText(".discovery-journal footer button","4."));await b.sleep(5500);await say("jump 4");await shot("g17-jump4");
await b.key("e");await b.sleep(600);
await b.click(".add-project");await b.sleep(1200);await b.click(".discovery-show-me");await shot("g18-add-in-place");await b.type("Paint the shed");await shot("g19-create-hint");await b.click('[type="submit"]');await b.until("due");
await b.click(barOf("Paint"));await b.sleep(1200);await b.click(".discovery-show-me");await shot("g20-due-in-place");await b.click('.due-date-days button:last-of-type');await b.sleep(600);await b.click('.due-date-clear');await b.sleep(900);await say("undate");await b.until("boss");await b.click(".discovery-show-me");await shot("g21-boss-in-place");
await b.click(".project-bar-collapse");await b.sleep(1000);await b.click(barOf("Guests"));await b.sleep(1200);await shot("g22-guests-in-place");
for(const t of["table","lemonade","front door"]){await b.click(T(t,".checkbox"));await b.sleep(400)}
await b.sleep(8000);await say("ending");await shot("g23-ending-in-place");
await b.click(byText(".discovery-ending button","Keep"));await b.sleep(600);await shot("g24-after");
await b.key("j");await b.sleep(400);await b.click(byText(".discovery-journal footer button","1."));await b.sleep(5000);await say("jump 1");
await b.key("j");await b.sleep(400);await b.click(byText(".discovery-journal footer button","Leave"));await b.sleep(4000);
console.log(await b.ev(`location.pathname+" "+JSON.stringify(Object.keys(localStorage))+JSON.stringify(Object.keys(sessionStorage))+localStorage.getItem("abodeo-project:real")+document.documentElement.getAttributeNames()`));await shot("g25-left");
console.log(b.log.join("\n"));
await b.close();
