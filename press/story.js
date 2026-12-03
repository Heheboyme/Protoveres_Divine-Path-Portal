import { initializeApp,getApps } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getFirestore,doc,getDoc,collection,addDoc,getDocs,query,where,serverTimestamp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { initializePressShell } from "./site-shell.js";

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
initializePressShell(db);
const $ = id => document.getElementById(id);
const safeText = value => String(value ?? "");
const esc = value => safeText(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let currentUser = null;
let articleSlug = document.body.dataset.storySlug || "";
const articleId = new URLSearchParams(location.search).get("id");

function showParagraphs(text) {
  const root = $("articleBody");
  root.replaceChildren();
  safeText(text).split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean).forEach(paragraph=>{
    const p = document.createElement("p");
    p.textContent = paragraph;
    root.appendChild(p);
  });
}
async function loadDynamicArticle() {
  if (!articleId) return;
  const snap = await getDoc(doc(db,"pressArticles",articleId));
  if (!snap.exists() || snap.data().status !== "published") {
    $("articleBody").innerHTML = '<p>This story is unavailable or has not been published.</p>';
    $("articleTitle").textContent = "Story unavailable";
    return;
  }
  const s = snap.data();
  articleSlug = s.slug || snap.id;
  $("articleTitle").textContent = s.title || "Untitled story";
  $("articleExcerpt").textContent = s.excerpt || "";
  $("articleCategory").textContent = s.category || "News";
  $("articleDate").textContent = s.dateLabel || (s.publishedAt?.toDate?.() ? s.publishedAt.toDate().toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"}) : "Latest edition");
  $("articleAuthor").textContent = s.authorName || "Protoveres Press News Desk";
  document.title = `${s.title || "Story"} | Protoveres Press`;
  showParagraphs(s.content || "");
}

async function loadComments() {
  if (!articleSlug) return;
  const list = $("commentsList");
  list.innerHTML = '<p class="muted">Loading reader discussion…</p>';
  try {
    const snap = await getDocs(query(collection(db,"pressComments"),where("articleSlug","==",articleSlug),where("status","==","approved")));
    if (snap.empty) {
      list.innerHTML = '<p class="muted">No approved comments yet. Be the first to join the discussion.</p>';
      return;
    }
    const comments = snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    list.replaceChildren();
    for (const c of comments) {
      const item = document.createElement("article");
      item.className = "reader-comment";
      const head = document.createElement("div");
      head.className = "comment-head";
      const name = document.createElement("strong");
      name.textContent = c.authorName || "Reader";
      const date = document.createElement("time");
      date.textContent = c.createdAt?.toDate?.().toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}) || "";
      head.append(name,date);
      const text = document.createElement("p");
      text.textContent = c.text || "";
      item.append(head,text);
      list.append(item);
    }
  } catch (error) {
    console.info("Reader comments unavailable",error?.code || error);
    list.innerHTML = '<p class="muted">Reader discussion is being connected. Comments will appear here after the Press Firestore rules are published.</p>';
  }
}

onAuthStateChanged(auth,user=>{
  currentUser = user;
  $("readerIdentity").textContent = user ? `Signed in as ${user.displayName || user.email || "reader"}` : "Sign in to join the discussion.";
  $("readerSignIn").hidden = !!user;
  $("readerSignOut").hidden = !user;
  $("commentSubmit").disabled = !user;
});
$("readerSignIn").addEventListener("click",async()=>{
  try { await signInWithPopup(auth,new GoogleAuthProvider()); }
  catch(error) { $("commentStatus").textContent = error.code === "auth/unauthorized-domain" ? "This website address is not yet authorized in Firebase Authentication." : "Sign-in did not complete. Please try again."; }
});
$("readerSignOut").addEventListener("click",()=>signOut(auth));
$("commentForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const text = $("commentText").value.trim();
  if (!currentUser || !text || !articleSlug) return;
  $("commentSubmit").disabled = true;
  $("commentStatus").textContent = "Submitting for moderation…";
  try {
    await addDoc(collection(db,"pressComments"),{
      articleSlug,articleTitle:$("articleTitle").textContent,
      authorUid:currentUser.uid,authorName:currentUser.displayName || "Protoveres Reader",
      text,status:"pending",createdAt:serverTimestamp()
    });
    $("commentText").value = "";
    $("commentStatus").textContent = "Thank you. Your comment has been sent for review and will appear after approval.";
  } catch(error) {
    console.error("Comment submit",error);
    $("commentStatus").textContent = "Comments are not active yet. The Press database rules may need to be published.";
  } finally { $("commentSubmit").disabled = !currentUser; }
});

if (articleId) loadDynamicArticle().then(loadComments).catch(error=>{
  console.error(error);
  $("articleTitle").textContent = "Story unavailable";
  $("articleBody").innerHTML = "<p>The story could not be loaded. Please return to the Press homepage.</p>";
});
else loadComments();