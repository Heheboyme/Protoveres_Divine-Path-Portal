import { initializeApp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { initializePressShell } from "./site-shell.js";

const $ = (id) => document.getElementById(id);
const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
initializePressShell(db, auth);
const html = document.documentElement;
let allStories = [];
let activeFilter = "All";

const today = new Date();
$("year").textContent = today.getFullYear();
$("editionDate").textContent = today.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"}).toUpperCase();
$("editionStamp").textContent = today.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}).toUpperCase();

const savedTheme = localStorage.getItem("protoveres-press-theme") || "light";
html.dataset.theme = savedTheme;
const themeButton = $("themeToggle");
if (themeButton) {
  themeButton.setAttribute("aria-label", savedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme");
  themeButton.textContent = savedTheme === "dark" ? "☀" : "◐";
  themeButton.addEventListener("click", () => {
    const next = html.dataset.theme === "dark" ? "light" : "dark";
    html.dataset.theme = next;
    localStorage.setItem("protoveres-press-theme", next);
    themeButton.textContent = next === "dark" ? "☀" : "◐";
    themeButton.setAttribute("aria-label", next === "dark" ? "Switch to light theme" : "Switch to dark theme");
  });
}

const navWrap = document.querySelector(".nav-wrap");
$("mobileMenu")?.addEventListener("click", () => {
  const open = navWrap.classList.toggle("open");
  $("mobileMenu").setAttribute("aria-expanded", String(open));
});
document.querySelectorAll(".nav-link[data-filter]").forEach(link => link.addEventListener("click", () => {
  setFilter(link.dataset.filter || "All");
  navWrap.classList.remove("open");
}));

function storyUrl(story) {
  return story.source === "firestore"
    ? `./story.html?id=${encodeURIComponent(story.id)}`
    : (story.url || "#");
}
function meta(story) {
  return `<div class="story-meta"><span>${escapeHTML(story.date || "Latest edition")}</span><span>${escapeHTML(story.readTime || "3 min read")}</span></div>`;
}
function card(story) {
  const url = escapeHTML(storyUrl(story));
  const cover = story.coverImageUrl ? `<img class="story-art-image" src="${escapeHTML(story.coverImageUrl)}" alt="" loading="lazy">` : "";
  return `<article class="story-card"><a class="story-card-link" href="${url}"><div class="story-art ${cover ? "has-cover" : ""}" aria-hidden="true">${cover}<span class="art-tag">${escapeHTML(story.category || "News")}</span></div><div class="story-card-copy"><span class="article-category">${escapeHTML(story.category || "News")}</span><h3>${escapeHTML(story.title || "Untitled story")}</h3><p>${escapeHTML(story.excerpt || "")}</p>${meta(story)}</div></a></article>`;
}
function lead(story) {
  if (!story) {
    $("leadStory").classList.remove("skeleton");
    $("leadStory").innerHTML = '<div class="empty-card">The newsroom is preparing its next edition.</div>';
    return;
  }
  $("leadStory").classList.remove("skeleton");
  const cover = story.coverImageUrl ? `<img class="story-art-image" src="${escapeHTML(story.coverImageUrl)}" alt="" loading="eager">` : "";
  $("leadStory").innerHTML = `<a class="story-card-link" href="${escapeHTML(storyUrl(story))}"><div class="lead-art ${cover ? "has-cover" : ""}">${cover}<span class="art-tag">LEAD STORY · ${escapeHTML(story.category || "News")}</span></div><div class="lead-copy"><span class="article-category">${escapeHTML(story.category || "News")}</span><h2>${escapeHTML(story.title)}</h2><p>${escapeHTML(story.excerpt || "")}</p>${meta(story)}</div></a>`;
}
function renderTop(stories) {
  $("topStories").innerHTML = stories.slice(0,3).map(s => `<article class="top-story"><span class="article-category">${escapeHTML(s.category || "News")}</span><h3><a href="${escapeHTML(storyUrl(s))}">${escapeHTML(s.title)}</a></h3><p>${escapeHTML(s.excerpt || "")}</p>${meta(s)}</article>`).join("") || '<p class="empty-card">More stories are on the way.</p>';
}
function render() {
  const q = $("storySearch").value.trim().toLowerCase();
  const filtered = allStories.filter(s => {
    const categoryOK = activeFilter === "All" || s.category === activeFilter;
    const text = [s.title,s.excerpt,s.category,s.author].join(" ").toLowerCase();
    return categoryOK && text.includes(q);
  });
  $("storyCount").textContent = `${filtered.length} ${filtered.length === 1 ? "story" : "stories"}`;
  $("storyGrid").innerHTML = filtered.length ? filtered.map(card).join("") : '<div class="empty-card">No stories match this view. Try another category or search.</div>';
  const research = allStories.filter(s => /research|discovery/i.test(s.category || ""));
  $("researchGrid").innerHTML = research.length ? research.slice(0,4).map(s => `<article class="research-card"><span class="article-category">${escapeHTML(s.category)}</span><h3><a href="${escapeHTML(storyUrl(s))}">${escapeHTML(s.title)}</a></h3><p>${escapeHTML(s.excerpt || "")}</p>${meta(s)}</article>`).join("") : '<div class="empty-card">Research and discovery stories will appear in a future edition.</div>';
  $("breakingText").textContent = allStories.length ? allStories.slice(0,3).map(s=>s.title).join("   •   ") : "The newsroom is preparing its first edition.";
}
function setFilter(filter) {
  activeFilter = filter || "All";
  document.querySelectorAll(".filter-chip").forEach(b => b.classList.toggle("active", b.dataset.filter === activeFilter));
  document.querySelectorAll(".nav-link[data-filter]").forEach(a => a.classList.toggle("active", a.dataset.filter === activeFilter && activeFilter !== "All"));
  render();
}
document.querySelectorAll(".filter-chip").forEach(button => button.addEventListener("click",()=>setFilter(button.dataset.filter)));
$("storySearch").addEventListener("input",render);

async function loadStories() {
  const response = await fetch("./articles.json",{cache:"no-store"});
  const staticStories = await response.json();
  const published = Array.isArray(staticStories) ? staticStories.filter(s => s.status === "published") : [];
  let remoteStories = [];
  try {
    const snap = await getDocs(query(collection(db,"pressArticles"),where("status","==","published")));
    remoteStories = snap.docs.map(d => {
      const s = d.data();
      return {id:d.id,...s,source:"firestore",date:s.dateLabel || (s.publishedAt?.toDate?.() ? s.publishedAt.toDate().toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"}) : "Latest edition")};
    });
  } catch (error) {
    console.info("Press live articles unavailable; showing the committed edition.", error?.code || error?.message || error);
  }
  const byId = new Map(published.map(s => [s.id,s]));
  for (const item of remoteStories) byId.set(item.slug || item.id,item);
  allStories = [...byId.values()].sort((a,b) => {
    const da = Date.parse(a.publishedAt?.toDate?.() || a.date || "") || 0;
    const db = Date.parse(b.publishedAt?.toDate?.() || b.date || "") || 0;
    return db-da;
  });
  const leadStory = allStories.find(s=>s.featured) || allStories[0];
  lead(leadStory);
  renderTop(allStories.filter(s=>s.id !== leadStory?.id).slice(0,3));
  render();
}
loadStories().catch(error => {
  console.error("Unable to load Press edition",error);
  lead(null);
  $("storyGrid").innerHTML = '<div class="empty-card">The edition could not be loaded. Please refresh the page.</div>';
  $("storyCount").textContent = "Edition unavailable";
});

$("contactForm")?.addEventListener("submit",async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  const status = $("contactStatus");
  const name = $("contactName").value.trim();
  const email = $("contactEmail").value.trim();
  const message = $("contactMessage").value.trim();
  const consent = $("contactConsent")?.checked === true;
  if (!name || !email || !message || !consent) {
    status.textContent = "Please complete the message and confirm the Privacy Notice before sending.";
    return;
  }
  button.disabled = true;
  button.textContent = "Sending…";
  status.textContent = "Sending your message securely to the newsroom…";
  try {
    await addDoc(collection(db,"pressInbox"),{name,email,message,consent:true,status:"new",createdAt:serverTimestamp(),source:"Protoveres Press"});
    event.currentTarget.reset();
    status.textContent = "Your message has been sent to the newsroom. Thank you.";
    status.dataset.state = "success";
  } catch (error) {
    console.error("Press contact form",error);
    status.textContent = "The newsroom inbox is not active yet. Please try again after the Press Firestore rules have been published.";
    status.dataset.state = "error";
  } finally {
    button.disabled = false;
    button.textContent = "Send to the newsroom ↗";
  }
});