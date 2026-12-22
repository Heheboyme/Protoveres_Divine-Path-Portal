import { initializeApp,getApps } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getFirestore,doc,getDoc,collection,addDoc,getDocs,query,where,serverTimestamp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { initializePressShell } from "./site-shell.js";

const PUBLIC_COMMENTS_ENABLED = false;
const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
initializePressShell(db,auth);
const $ = id => document.getElementById(id);
const safeText = value => String(value ?? "");
let currentUser = null;
let articleSlug = document.body.dataset.storySlug || "";
const articleId = new URLSearchParams(location.search).get("id");
let pressStatus = null;

function normalizeForReview(value) {
  return safeText(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/gi,"d").toLowerCase()
    .replace(/[0@]/g,"o").replace(/[1!|]/g,"i").replace(/\s+/g," ")
    .replace(/(.)\1{2,}/g,"$1$1");
}
function inspectComment(value) {
  const text = normalizeForReview(value);
  const flags = [];
  const checks = [
    ["possible profanity / disguised wording",/\b(d[i1]t|djt|fuck|shit|bitch)\b/.test(text)],
    ["possible targeted insult",/\b(occho|idiot|moron|loser)\b/.test(text)],
    ["possible sexual / age-inappropriate content",/\b(porn|xxx|sex|18\+)\b/.test(text)],
    ["possible account abuse / phishing",/(hack.{0,20}(tai khoan|account)|lay.{0,15}(mat khau|password)|steal.{0,15}(account|password)|phishing|ma xac minh)/.test(text)],
    ["possible threat",/(tao se giet|toi se giet|kill you|hurt you|threaten you)/.test(text)]
  ];
  for (const [label,matched] of checks) if (matched) flags.push(label);
  return flags;
}
function isRestrictionActive(status) {
  if (!status) return false;
  if (status.status === "banned") return true;
  if (status.status !== "suspended") return false;
  const until = status.until?.toDate?.() || (status.until ? new Date(status.until) : null);
  return !until || until.getTime() > Date.now();
}
function showAccountStatus() {
  const el = $("commentStatus");
  if (!PUBLIC_COMMENTS_ENABLED) {
    $("commentSubmit").disabled = true;
    el.textContent = "New public comments are paused pending service and privacy review.";
    return;
  }
  if (!currentUser) {
    $("commentSubmit").disabled = true;
    el.textContent = "Sign in to submit a comment. All comments are reviewed before publication.";
    return;
  }
  if (isRestrictionActive(pressStatus)) {
    $("commentSubmit").disabled = true;
    const until = pressStatus.status === "suspended" ? (pressStatus.until?.toDate?.().toLocaleString() || "until reviewed") : "permanently";
    el.textContent = "Press participation is currently restricted ("+until+"). You can still read articles and submit an appeal.";
    return;
  }
  $("commentSubmit").disabled = !PUBLIC_COMMENTS_ENABLED;
  if (pressStatus?.status === "warning") {
    el.textContent = "Community reminder: a previous conduct warning is recorded. Please review the Community Guidelines before posting.";
  } else {
    el.textContent = "Comments are sent for editorial review before appearing publicly.";
  }
}
function renderReportForm(comment) {
  return `<details class="report-widget"><summary>Report this comment</summary>
    <form class="report-form" data-report-comment="${comment.id}">
      <select name="reason" required aria-label="Report reason">
        <option value="">Choose a reason</option>
        <option value="abusive-language">Abusive or disguised language</option>
        <option value="harassment">Insult, harassment or bullying</option>
        <option value="sexual-content">Sexual or age-inappropriate content</option>
        <option value="privacy">Private information or account details</option>
        <option value="cyber-abuse">Phishing or account compromise</option>
        <option value="threats">Threats or incitement</option>
        <option value="spam">Spam or scam</option>
        <option value="other">Other concern</option>
      </select>
      <textarea name="details" maxlength="500" placeholder="Optional context (max 500 characters)"></textarea>
      <label><input name="privacyConsent" type="checkbox" required> I have read the <a href="./privacy.html">Privacy Notice</a>.</label><label><input name="guardianAck" type="checkbox" required> If I am under 16, a parent or legal guardian is helping me submit this report.</label><button type="submit">Send private report</button>
      <small class="report-status" role="status"></small>
    </form>
  </details>`;
}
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
    $("articleBody").innerHTML = "<p>This story is unavailable or has not been published.</p>";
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
  const hero=$("articleCover");
  hero.replaceChildren();hero.classList.remove("has-cover");
  if(typeof s.coverImageUrl==="string" && /^https:\/\//i.test(s.coverImageUrl)){
    const cover=document.createElement("img");
    cover.src=s.coverImageUrl;cover.alt=(s.title||"Story")+" cover image";cover.loading="eager";
    hero.append(cover);hero.classList.add("has-cover");
  }
  document.title = (s.title || "Story") + " | Protoveres Press";
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = s.excerpt || s.title || "A Protoveres project update.";
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.href = location.href.split("?")[0] + "?id=" + encodeURIComponent(articleId);
  let structured = document.getElementById("dynamicArticleStructuredData");
  if (!structured) { structured = document.createElement("script"); structured.type = "application/ld+json"; structured.id = "dynamicArticleStructuredData"; document.head.append(structured); }
  structured.textContent = JSON.stringify({
    "@context":"https://schema.org","@type":"Article",
    headline:s.title || "Protoveres Press story",
    description:s.excerpt || "",
    datePublished:s.publishedAt?.toDate?.().toISOString() || undefined,
    dateModified:s.updatedAt?.toDate?.().toISOString() || undefined,
    author:{"@type":"Organization","name":"Protoveres Project Desk"},
    publisher:{"@type":"Organization","name":"Protoveres Press","url":"https://heheboyme.github.io/Protoveres_Divine-Path-Portal/press/"},
    mainEntityOfPage:location.href
  });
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
      const report = document.createElement("div");
      report.innerHTML = renderReportForm(c);
      item.append(report.firstElementChild);
      list.append(item);
    }
    list.querySelectorAll("form[data-report-comment]").forEach(form=>form.addEventListener("submit",async event=>{
      event.preventDefault();
      const statusEl=form.querySelector(".report-status");
      if(!currentUser){statusEl.textContent="Sign in before submitting a report.";return}
      if(isRestrictionActive(pressStatus)){statusEl.textContent="Your Press participation is restricted. Use the appeal page for a restriction review.";return}
      if(!form.querySelector("[name=privacyConsent]").checked||!form.querySelector("[name=guardianAck]").checked){statusEl.textContent="Please confirm the Privacy Notice and parent/guardian statement.";return} const comment=comments.find(x=>x.id===form.dataset.reportComment);
      if(!comment)return;
      statusEl.textContent="Sending…";
      try{
        await addDoc(collection(db,"pressReports"),{
          reporterUid:currentUser.uid,targetUid:comment.authorUid||null,targetId:comment.id,
          targetType:"comment",articleSlug,reason:form.reason.value,details:form.details.value.trim(),privacyConsent:true,guardianAck:true,
          excerpt:safeText(comment.text).slice(0,500),status:"open",createdAt:serverTimestamp()
        });
        statusEl.textContent="Report sent privately to the newsroom.";
        form.querySelector("button").disabled=true;
      }catch(error){console.error(error);statusEl.textContent="Report inbox is not active yet. Please try again later."}
    }));
  } catch (error) {
    console.info("Reader comments unavailable",error?.code || error);
    list.innerHTML = '<p class="muted">Reader discussion is being connected. Comments will appear here after the Press Firestore rules are published.</p>';
  }
}

onAuthStateChanged(auth,async user=>{
  currentUser = user;
  pressStatus = null;
  $("readerIdentity").textContent = user ? "Signed in as "+(user.displayName || user.email || "reader")+" · reports only" : "Sign in with Google to submit a private report.";
  $("readerSignIn").hidden = !!user;
  $("readerSignOut").hidden = !user;
  $("commentForm").hidden = true;
  $("commentsPauseNotice").hidden = false;
  if(user){
    try{const statusSnap=await getDoc(doc(db,"pressUserStatus",user.uid));pressStatus=statusSnap.exists()?statusSnap.data():null;}
    catch(error){console.info("Press member status is unavailable",error?.code||error);}
  }
  const accountPanel=$("readerAccountStatus");
  if(accountPanel){
    if(!user || !pressStatus || !pressStatus.status || pressStatus.status==="active"){
      accountPanel.hidden=true;accountPanel.textContent="";
    }else{
      accountPanel.hidden=false;
      const until=pressStatus.until?.toDate?.();
      const expired=pressStatus.status==="suspended"&&until&&until.getTime()<=Date.now();
      const timeLabel=until ? " until "+until.toLocaleString() : "";
      const message=pressStatus.status==="warning"
        ? "Community warning: "+(pressStatus.reason||"Please review the Community Guidelines.")
        : pressStatus.status==="suspended"&&expired
          ? "Your previous Press suspension ended on "+until.toLocaleString()+"."
          : pressStatus.status==="suspended"
            ? "Press participation is temporarily restricted"+timeLabel+". "+(pressStatus.reason||"")
            : pressStatus.status==="banned"
              ? "Press participation is permanently restricted. "+(pressStatus.reason||"")
              : "";
      accountPanel.textContent=message;
      const appeal=document.createElement("a");appeal.href="./appeal.html";appeal.textContent=" Appeal this decision";
      if(pressStatus.status==="suspended"||pressStatus.status==="banned")accountPanel.append(appeal);
    }
  }
  showAccountStatus();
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
  if(isRestrictionActive(pressStatus)){showAccountStatus();return}
  const riskFlags=inspectComment(text);
  $("commentSubmit").disabled = true;
  $("commentStatus").textContent = riskFlags.length
    ? "Your comment has possible language or safety flags. It will remain private until an editor reviews it."
    : "Submitting for editorial review…";
  try {
    await addDoc(collection(db,"pressComments"),{
      articleSlug,articleTitle:$("articleTitle").textContent,
      authorUid:currentUser.uid,authorName:currentUser.displayName || "Protoveres Reader",
      text,status:"pending",riskFlags,createdAt:serverTimestamp()
    });
    $("commentText").value = "";
    $("commentStatus").textContent = riskFlags.length
      ? "Submitted privately for review. A possible issue was flagged for an editor; this is not an automatic finding of a violation."
      : "Thank you. Your comment has been sent for review and will appear after approval.";
  } catch(error) {
    console.error("Comment submit",error);
    $("commentStatus").textContent = "Comments are not active yet. The Press Firestore rules may need to be published.";
  } finally { showAccountStatusIfNoMessage(); }
});
function showAccountStatusIfNoMessage(){
  if(!currentUser || isRestrictionActive(pressStatus) || pressStatus?.status==="warning") { showAccountStatus(); return; }
  $("commentSubmit").disabled=false;
}

if (articleId) loadDynamicArticle().then(loadComments).catch(error=>{
  console.error(error);
  $("articleTitle").textContent = "Story unavailable";
  $("articleBody").innerHTML = "<p>The story could not be loaded. Please return to the Press homepage.</p>";
});
else loadComments();