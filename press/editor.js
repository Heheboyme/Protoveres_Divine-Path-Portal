import { initializeApp,getApps } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getFirestore,doc,getDoc,collection,addDoc,getDocs,query,where,serverTimestamp,updateDoc,deleteDoc,setDoc,Timestamp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { getStorage,ref as storageRef,uploadBytes,getDownloadURL,deleteObject } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-storage.js";
import { firebaseConfig } from "./firebase-config.js";
import { initializePressShell } from "./site-shell.js";
const app=getApps().length?getApps()[0]:initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),storage=getStorage(app);
initializePressShell(db);
const $=id=>document.getElementById(id);
let user=null,isEditor=false,editId=null,selectedCoverFile=null,removeExistingCover=false,existingCoverUrl="",existingCoverPath="",coverPreviewObjectUrl=null;

$("signInButton").addEventListener("click",async()=>{try{await signInWithPopup(auth,new GoogleAuthProvider())}catch(e){$("identityText").textContent=e.code==="auth/unauthorized-domain"?"This domain is not authorized in Firebase Authentication.":"Sign-in failed. Please try again."}});
$("signOutButton").addEventListener("click",()=>signOut(auth));
$("copyUid").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(user.uid);$("copyUid").textContent="Copied"}catch{$("copyUid").textContent="Select and copy the UID"}});
function setCoverPreview(url,temporary=false){
 if(coverPreviewObjectUrl){URL.revokeObjectURL(coverPreviewObjectUrl);coverPreviewObjectUrl=null}
 const image=$("coverPreviewImage"),empty=$("coverPreviewEmpty");
 if(url){image.src=url;image.hidden=false;empty.hidden=true;if(temporary)coverPreviewObjectUrl=url}
 else{image.removeAttribute("src");image.hidden=true;empty.hidden=false}
}
function resetForm(){
 editId=null;selectedCoverFile=null;removeExistingCover=false;existingCoverUrl="";existingCoverPath="";
 $("storyForm").reset();$("formHeading").textContent="Create a story";$("formStatus").textContent="";$("formStatus").classList.remove("error");$("storySlug").disabled=false;
 setCoverPreview(null);
}
$("storyCover").addEventListener("change",event=>{
 const file=event.target.files?.[0]||null;
 if(!file)return;
 const allowed=["image/jpeg","image/png","image/webp","image/gif"];
 if(!allowed.includes(file.type)||file.size>8*1024*1024){
  $("formStatus").textContent="Choose a JPG, PNG, WebP or GIF image no larger than 8 MB.";
  $("formStatus").classList.add("error");event.target.value="";selectedCoverFile=null;setCoverPreview(existingCoverUrl&&!removeExistingCover?existingCoverUrl:null);return;
 }
 selectedCoverFile=file;removeExistingCover=false;$("formStatus").textContent="";$("formStatus").classList.remove("error");
 setCoverPreview(URL.createObjectURL(file),true);
});
$("removeCover").addEventListener("click",()=>{
 selectedCoverFile=null;removeExistingCover=true;$("storyCover").value="";setCoverPreview(null);
 $("formStatus").textContent="The cover image will be removed when you save this story.";
});
$("clearForm").addEventListener("click",resetForm);
$("storyTitle").addEventListener("input",()=>{if(editId)return;$("storySlug").value=$("storyTitle").value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90)});

async function publishAlert(articleId,title,excerpt){
  await addDoc(collection(db,"pressNotifications"),{
    type:"new-article",title:"New story: "+title,body:excerpt||"A new story has been published.",
    articleId,href:"./story.html?id="+encodeURIComponent(articleId),
    visibility:"public",createdAt:serverTimestamp()
  });
}
async function saveStory(status){
 if(!isEditor||!user)return;
 const title=$("storyTitle").value.trim(),slug=$("storySlug").value.trim().toLowerCase(),excerpt=$("storyExcerpt").value.trim(),content=$("storyContent").value.trim(),category=$("storyCategory").value;
 if(!title||!slug||!excerpt||!content){$("formStatus").textContent="Complete the headline, slug, summary and article body first.";return}
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)){$("formStatus").textContent="Use a slug with lowercase letters, numbers and hyphens only.";return}
 const record={title,slug,excerpt,content,category,status,trending:$("storyTrending").checked,authorUid:user.uid,authorName:user.displayName||"Protoveres Press Editor",updatedAt:serverTimestamp()};
 let uploadedCoverRef=null,savedToFirestore=false;
 try{
  let previousStatus="draft";
  const articleRef=editId?doc(db,"pressArticles",editId):doc(collection(db,"pressArticles"));
  if(editId){
   const before=await getDoc(articleRef);
   previousStatus=before.exists()?before.data().status:"draft";
  }
  const oldCoverPath=existingCoverPath;
  const coverPatch={};
  if(selectedCoverFile){
   $("formStatus").textContent="Uploading cover image…";
   const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[selectedCoverFile.type];
   uploadedCoverRef=storageRef(storage,"press-covers/"+articleRef.id+"/"+Date.now()+"."+ext);
   await uploadBytes(uploadedCoverRef,selectedCoverFile,{contentType:selectedCoverFile.type,cacheControl:"public,max-age=31536000"});
   coverPatch.coverImageUrl=await getDownloadURL(uploadedCoverRef);
   coverPatch.coverImagePath=uploadedCoverRef.fullPath;
  }else if(removeExistingCover){
   coverPatch.coverImageUrl=null;coverPatch.coverImagePath=null;
  }
  Object.assign(record,coverPatch);
  if(status==="published")record.publishedAt=serverTimestamp();
  if(editId)await updateDoc(articleRef,record);
  else{record.createdAt=serverTimestamp();await setDoc(articleRef,record);editId=articleRef.id;}
  savedToFirestore=true;
  if((selectedCoverFile||removeExistingCover)&&oldCoverPath&&oldCoverPath!==record.coverImagePath){
   await deleteObject(storageRef(storage,oldCoverPath)).catch(error=>console.info("Old cover cleanup skipped",error?.code||error));
  }
  if(selectedCoverFile){existingCoverUrl=coverPatch.coverImageUrl;existingCoverPath=coverPatch.coverImagePath;}
  else if(removeExistingCover){existingCoverUrl="";existingCoverPath="";}
  selectedCoverFile=null;removeExistingCover=false;$("storyCover").value="";setCoverPreview(existingCoverUrl||null);
  if(status==="published"&&previousStatus!=="published")await publishAlert(editId,title,excerpt);
  $("formStatus").textContent=status==="published"?"Story published. A news alert has been created.":"Draft saved privately.";
  $("formStatus").classList.remove("error");
  $("formHeading").textContent="Editing: "+title;
  await loadArchive();
 }catch(e){
  if(uploadedCoverRef&&!savedToFirestore)await deleteObject(uploadedCoverRef).catch(()=>{});
  console.error(e);
  $("formStatus").textContent=e?.code==="storage/unauthorized"?"Cover upload was denied. Publish the Press Storage Rules from press/storage.rules, then try again.":"Save failed. Check Firestore/Storage Rules and this editor's access.";
  $("formStatus").classList.add("error");
 }
}
$("saveDraft").addEventListener("click",()=>saveStory("draft"));
$("publishStory").addEventListener("click",()=>saveStory("published"));

async function loadArchive(){
 const root=$("storyArchive");root.textContent="Loading…";
 try{
  const snap=await getDocs(collection(db,"pressArticles"));
  const stories=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0));
  if(!stories.length){root.textContent="No drafts or published stories yet.";return}
  root.replaceChildren();
  for(const s of stories){
   const row=document.createElement("div");row.className="article-row";
   const info=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small");
   title.textContent=s.title||"Untitled";meta.textContent=(s.category||"News")+" · "+(s.status||"draft");info.append(title,meta);
   const actions=document.createElement("div");actions.className="row-actions";
   const edit=document.createElement("button");edit.textContent="Edit";edit.addEventListener("click",()=>{editId=s.id;selectedCoverFile=null;removeExistingCover=false;existingCoverUrl=s.coverImageUrl||"";existingCoverPath=s.coverImagePath||"";$("storyCover").value="";setCoverPreview(existingCoverUrl||null);$("storyTitle").value=s.title||"";$("storySlug").value=s.slug||"";$("storySlug").disabled=true;$("storyExcerpt").value=s.excerpt||"";$("storyContent").value=s.content||"";$("storyCategory").value=s.category||"Project updates";$("storyTrending").checked=!!s.trending;$("formHeading").textContent="Editing: "+(s.title||"Untitled");window.scrollTo({top:0,behavior:"smooth"})});
   const status=document.createElement("button");status.className="primary";status.textContent=s.status==="published"?"Unpublish":"Publish";
   status.addEventListener("click",async()=>{try{
     const next=s.status==="published"?"draft":"published";
     await updateDoc(doc(db,"pressArticles",s.id),{status:next,updatedAt:serverTimestamp(),...(next==="published"?{publishedAt:serverTimestamp()}:{})});
     if(next==="published")await publishAlert(s.id,s.title,s.excerpt);
     await loadArchive();
   }catch(e){alert("Could not update publication status. Check Firestore Rules.")}});
   const remove=document.createElement("button");remove.textContent="Delete";remove.addEventListener("click",async()=>{if(!confirm("Delete this story permanently?"))return;try{await deleteDoc(doc(db,"pressArticles",s.id));if(editId===s.id)resetForm();await loadArchive()}catch(e){alert("Could not delete this story.")}});
   actions.append(edit,status,remove);row.append(info,actions);root.append(row);
  }
 }catch(e){console.error(e);root.textContent="The story archive is unavailable. Check that Press Firestore Rules are published."}
}

async function writeModLog(uid,action,reason,referenceId=null){
 await addDoc(collection(db,"pressModLog"),{
  uid,action,reason,referenceId,moderatorUid:user.uid,
  moderatorName:user.displayName||"Press editor",createdAt:serverTimestamp()
 });
}
async function applySanction(uid,action,reason,referenceId=null){
 if(!isEditor||!user||!uid)throw new Error("Editor access and a member UID are required.");
 const ref=doc(db,"pressUserStatus",uid);
 const old=await getDoc(ref),oldData=old.exists()?old.data():{};
 let status="active",until=null,warningCount=Number(oldData.warningCount||0);
 if(action==="warning"){status="warning";warningCount+=1;}
 else if(action==="suspend24"){status="suspended";until=Timestamp.fromDate(new Date(Date.now()+24*60*60*1000));}
 else if(action==="suspend7"){status="suspended";until=Timestamp.fromDate(new Date(Date.now()+7*24*60*60*1000));}
 else if(action==="ban"){status="banned";}
 const patch={status,reason:reason||"",warningCount,until,updatedAt:serverTimestamp(),updatedByUid:user.uid,updatedByName:user.displayName||"Press editor"};
 await setDoc(ref,patch,{merge:true});
 await writeModLog(uid,action,reason,referenceId);
 return status;
}
async function closeReport(reportId,status="reviewed"){
 await updateDoc(doc(db,"pressReports",reportId),{status,reviewedAt:serverTimestamp(),reviewedByUid:user.uid});
}
function openDiscipline(uid,reason){
 $("memberUid").value=uid||"";
 $("sanctionReason").value=reason||"";
 document.querySelectorAll(".desk-tabs button").forEach(b=>b.classList.toggle("active",b.dataset.panel==="membersPanel"));
 showDeskPanel("membersPanel");
 $("memberUid").focus();
}
function showDeskPanel(panelId){
 ["commentsPanel","reportsPanel","appealsPanel","inboxPanel","membersPanel"].forEach(id=>{$(id).hidden=id!==panelId});
}

async function loadComments(){
 const root=$("commentsPanel");root.textContent="Loading pending comments…";
 try{
  const snap=await getDocs(query(collection(db,"pressComments"),where("status","==","pending")));
  if(snap.empty){root.textContent="No comments are waiting for review.";return}
  root.replaceChildren();
  snap.docs.forEach(d=>{
   const c=d.data(),row=document.createElement("div");row.className="moderation-row";
   const info=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small"),body=document.createElement("p");
   title.textContent=c.authorName||"Reader";meta.textContent=(c.articleTitle||c.articleSlug||"Story")+" · "+d.id;
   body.textContent=c.text||"";body.style.margin="6px 0 0";body.style.fontSize="11px";info.append(title,meta,body);
   if(Array.isArray(c.riskFlags)&&c.riskFlags.length){const flags=document.createElement("div");flags.className="moderation-flags";c.riskFlags.forEach(flag=>{const tag=document.createElement("span");tag.className="moderation-flag";tag.textContent=flag;flags.append(tag)});info.append(flags)}
   const actions=document.createElement("div");actions.className="row-actions";
   const approve=document.createElement("button");approve.className="primary";approve.textContent="Approve";approve.onclick=async()=>{try{await updateDoc(doc(db,"pressComments",d.id),{status:"approved",reviewedAt:serverTimestamp(),reviewedByUid:user.uid});await loadComments()}catch(e){alert("Unable to approve comment. Check Rules.")}};
   const remove=document.createElement("button");remove.textContent="Reject";remove.onclick=async()=>{try{await deleteDoc(doc(db,"pressComments",d.id));await loadComments()}catch(e){alert("Unable to reject comment.")}};
   const warn=document.createElement("button");warn.textContent="Warn author";warn.onclick=()=>openDiscipline(c.authorUid||"", "Comment review: "+(c.articleTitle||c.articleSlug||"article")+" — "+(c.text||"").slice(0,180));
   actions.append(approve,remove,warn);row.append(info,actions);root.append(row);
  });
 }catch(e){root.textContent="Comment moderation unavailable until the updated Press Firestore Rules are published."}
}
async function loadInbox(){
 const root=$("inboxPanel");root.textContent="Loading newsroom inbox…";
 try{
  const snap=await getDocs(query(collection(db,"pressInbox"),where("status","==","new")));
  if(snap.empty){root.textContent="No new newsroom messages.";return}
  root.replaceChildren();
  snap.docs.forEach(d=>{
   const c=d.data(),row=document.createElement("div");row.className="moderation-row";
   const info=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small"),body=document.createElement("p");
   title.textContent=c.name||"Reader";meta.textContent=c.email||"";body.textContent=c.message||"";body.style.fontSize="11px";info.append(title,meta,body);
   const actions=document.createElement("div");actions.className="row-actions";const done=document.createElement("button");done.className="primary";done.textContent="Mark reviewed";done.onclick=async()=>{try{await updateDoc(doc(db,"pressInbox",d.id),{status:"reviewed",reviewedAt:serverTimestamp()});await loadInbox()}catch(e){alert("Unable to update message.")}};actions.append(done);row.append(info,actions);root.append(row);
  });
 }catch(e){root.textContent="The newsroom inbox is unavailable until the Press Firestore Rules are published."}
}
async function loadReports(){
 const root=$("reportsPanel");root.textContent="Loading open reports…";
 try{
  const snap=await getDocs(query(collection(db,"pressReports"),where("status","==","open")));
  if(snap.empty){root.textContent="No open reports. Reported content remains private unless reviewed.";return}
  root.replaceChildren();
  snap.docs.forEach(d=>{
   const r=d.data(),row=document.createElement("div");row.className="moderation-row";
   const info=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small"),body=document.createElement("p");
   title.textContent=r.reason||"Community report";meta.textContent=(r.targetType||"item")+" · report "+d.id+" · member "+(r.targetUid||"unknown");
   body.textContent=(r.excerpt||"")+(r.details?" | Reporter context: "+r.details:"");body.style.fontSize="11px";info.append(title,meta,body);
   const actions=document.createElement("div");actions.className="row-actions";
   const discipline=document.createElement("button");discipline.textContent="Review member";discipline.onclick=()=>openDiscipline(r.targetUid||"","Report "+d.id+": "+(r.reason||"")+" — "+(r.details||r.excerpt||""));
   const warn=document.createElement("button");warn.className="primary";warn.textContent="Warn";warn.onclick=async()=>{if(!r.targetUid){alert("This report has no target UID.");return}try{await applySanction(r.targetUid,"warning","Report "+d.id+": "+(r.reason||"")+" — "+(r.details||""));await closeReport(d.id);await loadReports()}catch(e){alert("Warning failed. Check Firestore Rules.")}};
   const suspend=document.createElement("button");suspend.textContent="Suspend 24h";suspend.onclick=async()=>{if(!r.targetUid)return;const reason="Report "+d.id+": "+(r.reason||"")+" — "+(r.details||"");if(!confirm("Apply a 24-hour Press participation suspension? Review the evidence first."))return;try{await applySanction(r.targetUid,"suspend24",reason,d.id);await closeReport(d.id);await loadReports()}catch(e){alert("Suspension failed. Check Firestore Rules.")}};
   const ban=document.createElement("button");ban.textContent="Ban Press";ban.onclick=async()=>{if(!r.targetUid)return;const reason="Report "+d.id+": "+(r.reason||"")+" — "+(r.details||"");if(!confirm("Permanently restrict this account from participating on Protoveres Press? This does not delete the Firebase account or affect Main Web."))return;try{await applySanction(r.targetUid,"ban",reason,d.id);await closeReport(d.id);await loadReports()}catch(e){alert("Press restriction failed. Check Firestore Rules.")}};
   const dismiss=document.createElement("button");dismiss.textContent="Dismiss";dismiss.onclick=async()=>{try{await closeReport(d.id,"dismissed");await loadReports()}catch(e){alert("Could not close report.")}};
   actions.append(discipline,warn,suspend,ban,dismiss);row.append(info,actions);root.append(row);
  });
 }catch(e){root.textContent="Reports are unavailable. Publish the updated Press Firestore Rules first."}
}
async function loadAppeals(){
 const root=$("appealsPanel");root.textContent="Loading appeals…";
 try{
  const snap=await getDocs(query(collection(db,"pressAppeals"),where("status","==","pending")));
  if(snap.empty){root.textContent="No appeals are waiting for review.";return}
  root.replaceChildren();
  snap.docs.forEach(d=>{
   const a=d.data(),row=document.createElement("div");row.className="moderation-row";
   const info=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small"),body=document.createElement("p");
   title.textContent=a.displayName||"Reader";meta.textContent="UID "+(a.uid||"unknown")+" · status at appeal: "+(a.statusAtSubmission||"unknown");
   body.textContent=a.message||"";body.style.fontSize="11px";info.append(title,meta,body);
   const actions=document.createElement("div");actions.className="row-actions";
   const accept=document.createElement("button");accept.className="primary";accept.textContent="Accept & lift restriction";accept.onclick=async()=>{if(!a.uid)return;try{await applySanction(a.uid,"active","Appeal accepted",d.id);await updateDoc(doc(db,"pressAppeals",d.id),{status:"accepted",reviewedAt:serverTimestamp(),reviewedByUid:user.uid});await loadAppeals()}catch(e){alert("Unable to accept appeal.")}};
   const decline=document.createElement("button");decline.textContent="Decline";decline.onclick=async()=>{try{await updateDoc(doc(db,"pressAppeals",d.id),{status:"declined",reviewedAt:serverTimestamp(),reviewedByUid:user.uid});await loadAppeals()}catch(e){alert("Unable to update appeal.")}};
   actions.append(accept,decline);row.append(info,actions);root.append(row);
  });
 }catch(e){root.textContent="Appeals are unavailable. Publish the updated Press Firestore Rules first."}
}
$("sanctionForm").addEventListener("submit",async event=>{
 event.preventDefault();
 const uid=$("memberUid").value.trim(),action=$("sanctionAction").value,reason=$("sanctionReason").value.trim();
 if(!uid||!reason)return;
 $("sanctionStatus").textContent="Applying action…";
 try{
  const status=await applySanction(uid,action,reason);
  $("sanctionStatus").textContent="Press member status updated: "+status+". This restriction applies to Press participation only.";
  $("sanctionForm").reset();await lookupMember(uid);
 }catch(e){console.error(e);$("sanctionStatus").textContent="Could not update member status. Check editor privileges and Firestore Rules."}
});
async function lookupMember(uid=$("memberUid").value.trim()){
 const root=$("memberStatusResult");if(!uid){root.textContent="Enter a UID first.";return}
 root.textContent="Checking…";
 try{
  const [statusSnap,history]=await Promise.all([
   getDoc(doc(db,"pressUserStatus",uid)),
   getDocs(query(collection(db,"pressModLog"),where("uid","==",uid)))
  ]);
  if(!statusSnap.exists()){root.textContent="No Press discipline record exists for this UID.";return}
  const s=statusSnap.data();
  root.textContent="Status: "+(s.status||"active")+" · warnings: "+(s.warningCount||0)+" · reason: "+(s.reason||"not recorded")+" · moderation log entries: "+history.size;
 }catch(e){root.textContent="Could not read member status or moderation history."}
}
$("lookupMember").addEventListener("click",()=>lookupMember());

document.querySelectorAll(".desk-tabs button").forEach(b=>b.addEventListener("click",()=>{
 document.querySelectorAll(".desk-tabs button").forEach(x=>x.classList.toggle("active",x===b));
 showDeskPanel(b.dataset.panel);
 if(b.dataset.panel==="commentsPanel")loadComments();
 if(b.dataset.panel==="inboxPanel")loadInbox();
 if(b.dataset.panel==="reportsPanel")loadReports();
 if(b.dataset.panel==="appealsPanel")loadAppeals();
}));
onAuthStateChanged(auth,async u=>{
 user=u;isEditor=false;
 $("signInButton").hidden=!!u;$("signOutButton").hidden=!u;
 $("identityText").textContent=u?"Signed in: "+(u.displayName||u.email||"Google account"):"Sign in with the editorial Google account.";
 $("accessInstructions").hidden=true;$("editorWorkspace").hidden=true;
 if(!u)return;
 $("uidValue").textContent=u.uid;
 try{const role=await getDoc(doc(db,"pressEditors",u.uid));isEditor=role.exists()&&role.data().role==="editor";}
 catch(e){
  $("accessInstructions").hidden=false;
  const code=e?.code||"unknown";
  $("identityText").textContent=code==="permission-denied"
   ?"Google sign-in succeeded, but Firestore denied access to pressEditors/"+u.uid+". The live rules may not yet include the Press editor permissions for this Firebase project."
   :"Google sign-in succeeded, but the editor permission lookup failed ("+code+"). Check the live Firestore rules and project configuration.";
  console.error("Press editor role lookup failed",e);
  return
}
 if(!isEditor){$("accessInstructions").hidden=false;$("identityText").textContent="Account signed in — editor permission is not configured.";return}
 $("identityText").textContent="Editorial access verified.";
 $("editorWorkspace").hidden=false;
 await Promise.all([loadArchive(),loadComments(),loadInbox(),loadReports(),loadAppeals()]);
});
