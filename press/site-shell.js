import { collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { deleteToken, getMessaging, getToken, isSupported } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-messaging.js";
import { firebaseVapidKey } from "./firebase-config.js";
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const baseURL = new URL("./", import.meta.url);
const readKey = "protoveres-press-read-notifications-v1";
function safeHref(value) {
  try { const url = new URL(value, baseURL); return url.origin === location.origin && url.pathname.startsWith(baseURL.pathname) ? url.href : baseURL.href; }
  catch { return baseURL.href; }
}
function timeValue(value) {
  if (value?.toDate) return value.toDate().getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(value || "");
  return Number.isFinite(parsed) ? parsed : 0;
}
export function initializePressShell(db, auth) {
  if (document.getElementById("pressUniversalRibbon")) return;
  const anchor = document.querySelector(".nav-wrap") || document.querySelector(".reader-top") || document.querySelector(".desk-head");
  if (!anchor) return;
  const ribbon = document.createElement("section");
  ribbon.className = "press-universal-ribbon"; ribbon.id = "pressUniversalRibbon";
  ribbon.setAttribute("aria-label","Press trends and notifications");
  ribbon.innerHTML = `
    <div class="press-ribbon-inner">
      <div class="press-trends"><strong><span class="trend-pulse"></span> TOP XU HƯỚNG · EDITOR PICKS</strong><div class="press-trend-links" id="pressTrendLinks"><span class="press-ribbon-loading">Loading editorial picks…</span></div></div>
      <div class="press-notify-wrap">
        <button class="press-notify-button" id="pressNotifyButton" type="button" aria-expanded="false" aria-controls="pressNotifyPanel"><span aria-hidden="true">♧</span> NEWS ALERTS <span class="press-notify-count" id="pressNotifyCount" hidden>0</span></button>
        <div class="press-notify-panel" id="pressNotifyPanel" hidden>
          <div class="press-notify-head"><div><strong>News alerts</strong><small>New stories and newsroom updates</small></div><button id="pressNotifyReadAll" type="button">Mark all read</button></div>
          <div class="press-push-control"><button id="pressPushToggle" type="button">Sign in to enable browser alerts</button><small id="pressPushStatus" role="status">Optional browser alerts for new Press stories. See the <a href="./privacy.html">Privacy Notice</a>.</small></div>
          <div id="pressNotifyItems" class="press-notify-items"><p class="press-ribbon-loading">Loading notifications…</p></div>
        </div>
      </div>
    </div>`;
  anchor.insertAdjacentElement("afterend",ribbon);
  const notifyButton=document.getElementById("pressNotifyButton"),panel=document.getElementById("pressNotifyPanel"),list=document.getElementById("pressNotifyItems"),count=document.getElementById("pressNotifyCount");
  const pushButton=document.getElementById("pressPushToggle"),pushStatus=document.getElementById("pressPushStatus");
  let currentUser=auth?.currentUser||null,pushDocs=[],pushActive=false,pushBusy=false,messaging=null;
  let notifications=[],staticStories=[],liveStories=[];
  let readIds=new Set();try{readIds=new Set(JSON.parse(localStorage.getItem(readKey)||"[]"))}catch{}
  const saveRead=()=>{try{localStorage.setItem(readKey,JSON.stringify([...readIds].slice(-300)))}catch{}};
  function renderTrends(){
    const merged=[...staticStories,...liveStories].sort((a,b)=>b.time-a.time);
    const picks=merged.filter(s=>s.trending||s.featured);
    const selected=(picks.length?picks:merged).slice(0,4);
    document.getElementById("pressTrendLinks").innerHTML=selected.map(s=>`<a href="${escapeHTML(safeHref(s.href))}">${escapeHTML(s.trendLabel||s.title)}</a>`).join("")||'<span class="press-ribbon-loading">No stories selected yet.</span>';
  }
  function renderNotifications(){
    notifications.sort((a,b)=>b.time-a.time);
    const unread=notifications.filter(n=>!readIds.has(n.id)).length;
    count.hidden=unread===0;count.textContent=unread>99?"99+":String(unread);
    notifyButton.setAttribute("aria-label",unread?`${unread} unread news alerts`:"News alerts");
    if(!notifications.length){list.innerHTML='<p class="press-notify-empty">No news alerts yet. New publications will appear here.</p>';return}
    list.innerHTML=notifications.slice(0,15).map(n=>`
      <a class="press-notify-item ${readIds.has(n.id)?"is-read":"is-unread"}" href="${escapeHTML(safeHref(n.href))}" data-notification-id="${escapeHTML(n.id)}">
        <span class="press-notify-dot"></span><span class="press-notify-copy"><strong>${escapeHTML(n.title)}</strong><span>${escapeHTML(n.body||"A new story has been published.")}</span><small>${escapeHTML(n.dateLabel||"Latest update")}</small></span>
      </a>`).join("");
    list.querySelectorAll("[data-notification-id]").forEach(link=>link.addEventListener("click",()=>{readIds.add(link.dataset.notificationId);saveRead();renderNotifications()}));
  }

  function setPushStatus(message,isError=false){
    pushStatus.textContent=message;
    pushStatus.dataset.state=isError?"error":"normal";
  }
  function updatePushButton(){
    if(!currentUser){pushButton.textContent="Sign in to enable browser alerts";pushButton.disabled=pushBusy;return;}
    pushButton.textContent=pushActive?"Turn off Press alerts":"Enable browser alerts";
    pushButton.disabled=pushBusy;
  }
  async function loadUserPushState(user){
    currentUser=user||null;pushDocs=[];pushActive=false;
    if(!currentUser){updatePushButton();setPushStatus("Sign in with Google first. Press alerts are optional.");return;}
    try{
      const snapshot=await getDocs(query(collection(db,"pressPushTokens"),where("uid","==",currentUser.uid)));
      pushDocs=snapshot.docs;
      pushActive=pushDocs.length>0;
      updatePushButton();
      setPushStatus(pushActive?"Browser alerts are enabled for this account. Turning them off removes all Press device subscriptions.":"No Press browser alerts are enabled for this account.");
    }catch(error){
      updatePushButton();
      setPushStatus("Could not check your Press alert settings. Firestore Rules may need updating.",true);
      console.info("Press push subscription lookup failed",error?.code||error);
    }
  }
  async function enablePressPush(){
    if(!auth||!currentUser)throw new Error("Sign in with Google before enabling Press alerts.");
    if(!("Notification" in window))throw new Error("This browser does not support notifications.");
    if(!("serviceWorker" in navigator))throw new Error("This browser does not support service workers.");
    if(!(await isSupported()))throw new Error("Firebase Web Push is not supported in this browser.");
    let permission=Notification.permission;
    if(permission==="default")permission=await Notification.requestPermission();
    if(permission!=="granted")throw new Error("Notification permission was not granted. Check this site's browser settings.");
    const scope=baseURL.pathname;
    const registration=await navigator.serviceWorker.register(new URL("./service-worker.js",import.meta.url),{scope});
    messaging=messaging||getMessaging(auth.app);
    const token=await getToken(messaging,{vapidKey:firebaseVapidKey,serviceWorkerRegistration:registration});
    if(!token)throw new Error("Firebase did not return a push token.");
    const id=btoa(token).replaceAll("+","-").replaceAll("/","_").replace(/=+$/g,"");
    await setDoc(doc(db,"pressPushTokens",id),{uid:currentUser.uid,token,updatedAt:serverTimestamp()},{merge:true});
    await loadUserPushState(currentUser);
    setPushStatus("Press browser alerts are enabled on this device. You can turn them off here at any time.");
  }
  async function disablePressPush(){
    if(!currentUser)throw new Error("Sign in to manage your Press alerts.");
    const snapshot=await getDocs(query(collection(db,"pressPushTokens"),where("uid","==",currentUser.uid)));
    await Promise.all(snapshot.docs.map(item=>deleteDoc(item.ref)));
    try{
      if(await isSupported()&&"serviceWorker" in navigator&&Notification.permission==="granted"){
        const registration=await navigator.serviceWorker.getRegistration(baseURL.pathname);
        if(registration){
          messaging=messaging||getMessaging(auth.app);
          await getToken(messaging,{vapidKey:firebaseVapidKey,serviceWorkerRegistration:registration});
          await deleteToken(messaging);
        }
      }
    }catch(error){console.info("Local Press FCM token cleanup skipped",error?.code||error);}
    pushDocs=[];pushActive=false;updatePushButton();
    setPushStatus("Press alerts are turned off for this account. Device subscriptions were removed.");
  }
  pushButton.addEventListener("click",async()=>{
    if(pushBusy)return;
    pushBusy=true;updatePushButton();
    try{
      if(!currentUser){
        if(!auth)throw new Error("Sign-in is not available on this page.");
        const credential=await signInWithPopup(auth,new GoogleAuthProvider());
        currentUser=credential.user;
        await loadUserPushState(currentUser);
        setPushStatus("Signed in. Click again to enable browser alerts.");
        return;
      }
      if(pushActive)await disablePressPush();
      else await enablePressPush();
    }catch(error){
      console.error("Press browser alerts",error);
      setPushStatus(error?.message||"Could not update Press browser alerts.",true);
    }finally{pushBusy=false;updatePushButton();}
  });
  if(auth)onAuthStateChanged(auth,user=>{void loadUserPushState(user);});
  else{pushButton.disabled=true;setPushStatus("Sign-in is unavailable on this page.",true);}

  notifyButton.addEventListener("click",()=>{const open=panel.hidden;panel.hidden=!open;notifyButton.setAttribute("aria-expanded",String(open))});
  document.getElementById("pressNotifyReadAll").addEventListener("click",()=>{notifications.forEach(n=>readIds.add(n.id));saveRead();renderNotifications()});
  document.addEventListener("click",event=>{if(!ribbon.contains(event.target)){panel.hidden=true;notifyButton.setAttribute("aria-expanded","false")}});
  fetch(new URL("./articles.json",import.meta.url),{cache:"no-store"}).then(r=>r.ok?r.json():[]).then(data=>{
    const stories=Array.isArray(data)?data.filter(s=>s.status==="published"):[];
    staticStories=stories.map(s=>({id:"static:"+s.id,title:s.title,category:s.category,href:s.url,trending:!!s.trending,featured:!!s.featured,trendLabel:s.trendLabel,time:timeValue(s.date)}));
    const staticNotices=stories.map(s=>({id:"static:"+s.id,title:"New story · "+(s.category||"News"),body:s.title,href:s.url,time:timeValue(s.date),dateLabel:s.date||"Latest edition"}));
    notifications=staticNotices.concat(notifications.filter(n=>n.source==="firestore"));
    renderTrends();renderNotifications();
  }).catch(()=>{document.getElementById("pressTrendLinks").innerHTML='<span class="press-ribbon-loading">See the latest stories below.</span>';renderNotifications()});
  try {
    onSnapshot(query(collection(db,"pressArticles"),where("status","==","published")),snapshot=>{
      liveStories=snapshot.docs.map(d=>{const a=d.data();return{id:"live:"+d.id,title:a.title||"Untitled story",category:a.category,href:"./story.html?id="+encodeURIComponent(d.id),trending:!!a.trending,featured:!!a.featured,trendLabel:a.trendLabel,time:timeValue(a.publishedAt||a.updatedAt)}});
      renderTrends();
    },error=>console.info("Live Press trends unavailable; static editorial picks remain visible.",error?.code||error));
    onSnapshot(query(collection(db,"pressNotifications"),where("visibility","==","public")),snapshot=>{
      const live=snapshot.docs.map(d=>{const a=d.data();return{id:"live:"+d.id,title:a.title||"Protoveres Press update",body:a.body||"A new story has been published.",href:a.href||"./",time:timeValue(a.createdAt),dateLabel:a.createdAt?.toDate?.().toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})||"Latest update",source:"firestore"}});
      notifications=notifications.filter(n=>n.source!=="firestore").concat(live);renderNotifications();
    },error=>console.info("Live Press alerts unavailable; static story alerts remain visible.",error?.code||error));
  }catch(error){console.info("Unable to subscribe to Press updates",error)}
}