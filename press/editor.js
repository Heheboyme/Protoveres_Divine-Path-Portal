import { initializeApp,getApps } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getFirestore,doc,getDoc,collection,addDoc,getDocs,query,where,serverTimestamp,updateDoc,deleteDoc } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { initializePressShell } from "./site-shell.js";
const app=getApps().length?getApps()[0]:initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
initializePressShell(db);
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let user=null,isEditor=false,editId=null;

$("signInButton").addEventListener("click",async()=>{try{await signInWithPopup(auth,new GoogleAuthProvider())}catch(e){$("identityText").textContent=e.code==="auth/unauthorized-domain"?"This domain is not authorized in Firebase Authentication.":"Sign-in failed. Please try again."}});
$("signOutButton").addEventListener("click",()=>signOut(auth));
$("copyUid").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(user.uid);$("copyUid").textContent="Copied"}catch{$("uidValue").focus?.();$("copyUid").textContent="Select and copy the UID"}});
function resetForm(){editId=null;$("storyForm").reset();$("formHeading").textContent="Create a story";$("formStatus").textContent="";$("storySlug").disabled=false}
$("clearForm").addEventListener("click",resetForm);
$("storyTitle").addEventListener("input",()=>{if(editId)return;$("storySlug").value=$("storyTitle").value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90)});
async function saveStory(status){
 if(!isEditor||!user)return;
 const title=$("storyTitle").value.trim(),slug=$("storySlug").value.trim().toLowerCase(),excerpt=$("storyExcerpt").value.trim(),content=$("storyContent").value.trim(),category=$("storyCategory").value;
 if(!title||!slug||!excerpt||!content){$("formStatus").textContent="Complete the headline, slug, summary and article body first.";return}
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)){$("formStatus").textContent="Use a slug with lowercase letters, numbers and hyphens only.";return}
 const record={title,slug,excerpt,content,category,status,authorUid:user.uid,authorName:user.displayName||"Protoveres Press Editor",updatedAt:serverTimestamp()};
 try{
  if(editId){await updateDoc(doc(db,"pressArticles",editId),{...record,...(status==="published"?{publishedAt:serverTimestamp()}: {})})}
  else{record.createdAt=serverTimestamp();if(status==="published")record.publishedAt=serverTimestamp();const r=await addDoc(collection(db,"pressArticles"),record);editId=r.id}
  $("formStatus").textContent=status==="published"?"Story published to the public edition.":"Draft saved privately.";
  $("formStatus").classList.remove("error");
  $("formHeading").textContent="Editing: "+title;
  await loadArchive(); 
 }catch(e){console.error(e);$("formStatus").textContent="Save failed. Check that the Press Firestore rules are published and this account has editor access.";$("formStatus").classList.add("error")}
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
   const info=document.createElement("div");
   const title=document.createElement("strong");title.textContent=s.title||"Untitled";
   const meta=document.createElement("small");meta.textContent=`${s.category||"News"} · ${s.status||"draft"}`;
   info.append(title,meta);
   const actions=document.createElement("div");actions.className="row-actions";
   const edit=document.createElement("button");edit.textContent="Edit";edit.addEventListener("click",()=>{editId=s.id;$("storyTitle").value=s.title||"";$("storySlug").value=s.slug||"";$("storySlug").disabled=true;$("storyExcerpt").value=s.excerpt||"";$("storyContent").value=s.content||"";$("storyCategory").value=s.category||"Project updates";$("formHeading").textContent="Editing: "+(s.title||"Untitled");window.scrollTo({top:0,behavior:"smooth"})});
   const status=document.createElement("button");status.className="primary";status.textContent=s.status==="published"?"Unpublish":"Publish";status.addEventListener("click",async()=>{try{await updateDoc(doc(db,"pressArticles",s.id),{status:s.status==="published"?"draft":"published",updatedAt:serverTimestamp(),...(s.status!=="published"?{publishedAt:serverTimestamp()}:{})});await loadArchive()}catch(e){alert("Could not update publication status. Check Firestore Rules.")}});
   const remove=document.createElement("button");remove.textContent="Delete";remove.addEventListener("click",async()=>{if(!confirm("Delete this story permanently?"))return;try{await deleteDoc(doc(db,"pressArticles",s.id));if(editId===s.id)resetForm();await loadArchive()}catch(e){alert("Could not delete this story.")}});
   actions.append(edit,status,remove);row.append(info,actions);root.append(row);
  }
 }catch(e){console.error(e);root.textContent="The story archive is unavailable. Publish the Press Firestore rules and confirm editor access."}
}
async function loadModeration(){
 const comments=$("commentsPanel"),inbox=$("inboxPanel");
 comments.textContent="Loading comments…";inbox.textContent="Loading inbox…";
 try{
  const snap=await getDocs(query(collection(db,"pressComments"),where("status","==","pending")));
  if(snap.empty)comments.textContent="No comments are waiting for review.";
  else{
   comments.replaceChildren();
   snap.docs.forEach(d=>{
    const c=d.data(),row=document.createElement("div");row.className="moderation-row";
    const info=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small");
    title.textContent=c.authorName||"Reader";meta.textContent=c.articleTitle||c.articleSlug||"Story";
    const body=document.createElement("p");body.textContent=c.text||"";body.style.margin="6px 0 0";body.style.fontSize="11px";info.append(title,meta,body);
    const actions=document.createElement("div");actions.className="row-actions";
    const approve=document.createElement("button");approve.className="primary";approve.textContent="Approve";approve.onclick=async()=>{try{await updateDoc(doc(db,"pressComments",d.id),{status:"approved",reviewedAt:serverTimestamp()});loadModeration()}catch(e){alert("Unable to approve comment.")}};
    const reject=document.createElement("button");reject.textContent="Remove";reject.onclick=async()=>{try{await deleteDoc(doc(db,"pressComments",d.id));loadModeration()}catch(e){alert("Unable to remove comment.")}};
    actions.append(approve,reject);row.append(info,actions);comments.append(row);
   });
  }
 }catch(e){comments.textContent="Comment moderation is unavailable until Firestore Rules are published."}
 try{
  const snap=await getDocs(query(collection(db,"pressInbox"),where("status","==","new")));
  if(snap.empty)inbox.textContent="No new newsroom messages.";
  else{
   inbox.replaceChildren();
   snap.docs.forEach(d=>{
    const c=d.data(),row=document.createElement("div");row.className="moderation-row";
    const info=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small"),body=document.createElement("p");
    title.textContent=c.name||"Reader";meta.textContent=c.email||"";body.textContent=c.message||"";body.style.fontSize="11px";info.append(title,meta,body);
    const actions=document.createElement("div");actions.className="row-actions";const done=document.createElement("button");done.className="primary";done.textContent="Mark reviewed";done.onclick=async()=>{try{await updateDoc(doc(db,"pressInbox",d.id),{status:"reviewed",reviewedAt:serverTimestamp()});loadModeration()}catch(e){alert("Unable to update message.")}};actions.append(done);row.append(info,actions);inbox.append(row);
   });
  }
 }catch(e){inbox.textContent="The newsroom inbox is unavailable until Firestore Rules are published."}
}
document.querySelectorAll(".desk-tabs button").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".desk-tabs button").forEach(x=>x.classList.toggle("active",x===b));$("commentsPanel").hidden=b.dataset.panel!=="commentsPanel";$("inboxPanel").hidden=b.dataset.panel!=="inboxPanel"}));

onAuthStateChanged(auth,async u=>{
 user=u;isEditor=false;
 $("signInButton").hidden=!!u;$("signOutButton").hidden=!u;
 $("identityText").textContent=u?`Signed in: ${u.displayName||u.email||"Google account"}`:"Sign in with the editorial Google account.";
 $("accessInstructions").hidden=true;$("editorWorkspace").hidden=true;
 if(!u)return;
 $("uidValue").textContent=u.uid;
 try{
  const role=await getDoc(doc(db,"pressEditors",u.uid));
  isEditor=role.exists()&&role.data().role==="editor";
 }catch(e){$("identityText").textContent="Signed in, but the Press editor role could not be checked. Publish the Press Firestore rules first.";return}
 if(!isEditor){$("accessInstructions").hidden=false;$("identityText").textContent="Account signed in — editor permission is not configured.";return}
 $("identityText").textContent="Editorial access verified.";
 $("editorWorkspace").hidden=false;
 await Promise.all([loadArchive(),loadModeration()]);
});