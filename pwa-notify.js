/* 홈 화면 설치(PWA) + 알림 시간 설정. 기존 화면/데이터는 건드리지 않는 독립 모듈. */
(function(){
"use strict";
if(window.__ccPwaNotify)return;window.__ccPwaNotify=true;
var KEY="cc_notify_v1";var deferredInstall=null;
function load(){try{var v=JSON.parse(localStorage.getItem(KEY)||"null");if(v&&typeof v==="object")return{enabled:!!v.enabled,morning:v.morning||"07:30",evening:v.evening||"22:00",last:v.last||{}};}catch(e){}return{enabled:false,morning:"07:30",evening:"22:00",last:{}};}
function save(s){try{localStorage.setItem(KEY,JSON.stringify(s));}catch(e){}}
window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();deferredInstall=e;var b=document.getElementById("cc-install-btn");if(b)b.textContent="홈 화면에 설치";});
window.addEventListener("appinstalled",function(){deferredInstall=null;var b=document.getElementById("cc-install-btn");if(b)b.textContent="설치 완료";});
function isStandalone(){return window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;}
function showUpdate(reg){
 if(document.getElementById("cc-update-bar"))return;
 var bar=document.createElement("div");bar.id="cc-update-bar";bar.setAttribute("role","status");
 bar.style.cssText="position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:9999;display:flex;gap:10px;align-items:center;justify-content:space-between;padding:12px 14px;border-radius:14px;background:#0b2a4a;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.35);font-size:14px";
 var msg=document.createElement("span");msg.textContent="새 버전이 있어요.";
 var btn=document.createElement("button");btn.type="button";btn.textContent="새로고침";
 btn.style.cssText="flex:0 0 auto;border:0;border-radius:10px;padding:8px 14px;background:#2dd4bf;color:#042f2e;font-weight:700;cursor:pointer";
 btn.onclick=function(){btn.disabled=true;btn.textContent="적용 중…";if(reg.waiting)reg.waiting.postMessage({type:"SKIP_WAITING"});setTimeout(function(){location.reload();},1500);};
 var close=document.createElement("button");close.type="button";close.textContent="나중에";close.setAttribute("aria-label","새 버전 안내 닫기");
 close.style.cssText="flex:0 0 auto;border:0;background:transparent;color:#cbd5e1;cursor:pointer;font-size:14px";
 close.onclick=function(){bar.remove();};
 bar.appendChild(msg);bar.appendChild(btn);bar.appendChild(close);document.body.appendChild(bar);
}
if("serviceWorker" in navigator){
 var refreshing=false;
 navigator.serviceWorker.addEventListener("controllerchange",function(){if(refreshing)return;refreshing=true;location.reload();});
 navigator.serviceWorker.getRegistration().then(function(reg){
  if(!reg)return;
  if(reg.waiting&&navigator.serviceWorker.controller)showUpdate(reg);
  reg.addEventListener("updatefound",function(){var w=reg.installing;if(!w)return;w.addEventListener("statechange",function(){if(w.state==="installed"&&navigator.serviceWorker.controller)showUpdate(reg);});});
 }).catch(function(){});
}
function notify(title,body){
 var opts={body:body,icon:"/icon-512.png",badge:"/icon-512.png",tag:"cc-check"};
 if("serviceWorker" in navigator){navigator.serviceWorker.getRegistration().then(function(reg){if(reg&&reg.showNotification)reg.showNotification(title,opts);else if("Notification" in window)new Notification(title,opts);}).catch(function(){try{new Notification(title,opts);}catch(e){}});}
 else if("Notification" in window){try{new Notification(title,opts);}catch(e){}}
}
function tick(){
 var s=load();if(!s.enabled)return;
 if(!("Notification" in window)||Notification.permission!=="granted")return;
 var now=new Date();var hh=String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0");
 var day=now.getFullYear()+"-"+(now.getMonth()+1)+"-"+now.getDate();
 var jobs=[["morning",s.morning,"아침 컨디션 체크","오늘 컨디션을 30초만 체크해 보세요."],["evening",s.evening,"취침 전 체크","자기 전 컨디션을 가볍게 기록해 보세요."]];
 jobs.forEach(function(j){if(hh===j[1]&&s.last[j[0]]!==day){s.last[j[0]]=day;save(s);notify(j[2],j[3]);}});
}
setInterval(tick,20000);
function buildCard(){
 var s=load();
 var card=document.createElement("section");card.id="cc-pwa-card";
 card.style.cssText="margin:14px 0;padding:16px;border-radius:18px;border:1px solid rgba(120,150,180,.35);background:rgba(120,150,180,.10);color:inherit";
 var h=document.createElement("div");h.textContent="홈 화면 설치 · 알림";h.style.cssText="font-weight:800;font-size:16px;margin-bottom:6px";card.appendChild(h);
 var p=document.createElement("p");p.textContent="홈 화면에 설치하면 앱처럼 바로 열 수 있고, 오프라인에서도 화면이 열립니다.";p.style.cssText="margin:0 0 12px;font-size:13px;line-height:1.5;opacity:.85";card.appendChild(p);
 var install=document.createElement("button");install.type="button";install.id="cc-install-btn";
 install.textContent=isStandalone()?"이미 홈 화면 앱으로 열려 있어요":"홈 화면에 설치";
 install.style.cssText="width:100%;border:0;border-radius:12px;padding:12px;background:#0f766e;color:#fff;font-weight:700;font-size:15px;cursor:pointer;margin-bottom:16px";
 install.onclick=function(){
  if(isStandalone())return;
  if(deferredInstall){deferredInstall.prompt();deferredInstall.userChoice.then(function(){deferredInstall=null;});return;}
  var ua=navigator.userAgent||"";
  if(/iPhone|iPad|iPod/i.test(ua))alert("Safari 하단 공유 버튼을 누른 뒤 홈 화면에 추가를 선택하세요.");
  else alert("브라우저 메뉴에서 앱 설치 또는 홈 화면에 추가를 선택하세요.");
 };
 card.appendChild(install);
 var row=document.createElement("label");row.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:12px;font-weight:700;font-size:15px;margin-bottom:12px;cursor:pointer";
 var rowText=document.createElement("span");rowText.textContent="체크 알림 받기";row.appendChild(rowText);
 var toggle=document.createElement("input");toggle.type="checkbox";toggle.checked=!!s.enabled;toggle.setAttribute("aria-label","체크 알림 받기");toggle.style.cssText="width:22px;height:22px;accent-color:#0f766e;flex:0 0 auto";row.appendChild(toggle);card.appendChild(row);
 function timeRow(label,value){
  var wrap=document.createElement("label");wrap.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:14px;margin-bottom:10px";
  var t=document.createElement("span");t.textContent=label;wrap.appendChild(t);
  var input=document.createElement("input");input.type="time";input.value=value;input.setAttribute("aria-label",label);
  input.style.cssText="font-size:16px;padding:8px 10px;border-radius:10px;border:1px solid rgba(120,150,180,.5);background:transparent;color:inherit;color-scheme:light dark";
  wrap.appendChild(input);card.appendChild(wrap);return input;
 }
 var morning=timeRow("아침 체크 알림",s.morning);
 var evening=timeRow("취침 전 체크 알림",s.evening);
 var note=document.createElement("p");note.style.cssText="margin:4px 0 0;font-size:12px;line-height:1.5;opacity:.8";
 note.textContent="알림은 앱이 열려 있을 때 정한 시간에 울립니다. 앱을 완전히 닫은 상태의 백그라운드 푸시는 아직 지원하지 않습니다.";
 card.appendChild(note);
 var status=document.createElement("p");status.style.cssText="margin:8px 0 0;font-size:12px;line-height:1.5";card.appendChild(status);
 function refreshStatus(){
  if(!("Notification" in window))status.textContent="이 브라우저는 알림을 지원하지 않습니다.";
  else if(Notification.permission==="denied")status.textContent="알림 권한이 꺼져 있어요. 브라우저 사이트 설정에서 알림을 허용해 주세요.";
  else status.textContent=toggle.checked?"켜짐 · 아침 "+morning.value+" · 취침 전 "+evening.value:"꺼짐 (기본값)";
 }
 function persist(){var cur=load();cur.enabled=toggle.checked;cur.morning=morning.value||"07:30";cur.evening=evening.value||"22:00";save(cur);refreshStatus();}
 toggle.onchange=function(){
  if(toggle.checked&&"Notification" in window&&Notification.permission==="default"){Notification.requestPermission().then(function(perm){if(perm!=="granted")toggle.checked=false;persist();}).catch(function(){toggle.checked=false;persist();});}
  else if(toggle.checked&&(!("Notification" in window)||Notification.permission!=="granted")){toggle.checked=false;persist();}
  else persist();
 };
 morning.onchange=persist;evening.onchange=persist;refreshStatus();return card;
}
function findAnchor(){
 var els=document.querySelectorAll("div,section,h2,h3");
 for(var i=0;i<els.length;i++){var t=(els[i].textContent||"").trim();if(t==="화면 테마"||(t.indexOf("화면 테마")===0&&t.length<30)){
  var el=els[i];for(var d=0;d<5&&el.parentElement;d++){el=el.parentElement;if(el.querySelector&&el.querySelector("button")&&(el.textContent||"").indexOf("다크")>=0&&(el.textContent||"").length<300)return el;}
  return els[i];}}
 return null;
}
var scheduled=false;
function ensureCard(){var anchor=findAnchor();var existing=document.getElementById("cc-pwa-card");if(!anchor){if(existing)existing.remove();return;}if(existing||!anchor.parentElement)return;anchor.parentElement.insertBefore(buildCard(),anchor.nextSibling);}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(function(){scheduled=false;ensureCard();});}
new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
document.addEventListener("click",function(){setTimeout(schedule,350);},true);
schedule();
})();
