# Protoveres Press — project publication

**Public edition:** https://heheboyme.github.io/Protoveres_Divine-Path-Portal/press/  
**Newsroom Desk:** https://heheboyme.github.io/Protoveres_Divine-Path-Portal/press/editor.html  
**Source folder:** `press/` in `Heheboyme/Protoveres_Divine-Path-Portal`

Protoveres Press is an English-first, free-to-read project publication for first-party Protoveres announcements, explainers, research notes and selected project updates. It does not claim to be a licensed press agency or a general news aggregator. Readers may use built-in browser translation.

## Public features
The site includes responsive layouts, light/dark mode, story search, section filters, a shared Top Trends ribbon, new-story alerts, a project overview, a FAQ, editorial standards, community guidelines and a privacy notice. The alerts mark locally read items in the visitor's browser. Live article trends and notifications use the existing Firebase project after the Firestore rules are deployed.

The initial edition contains three factual project updates dated December 3, 2026. Static article pages have canonical URLs and Article structured data. The sitemap lists the public pages. Search engines choose independently whether to crawl, index or display any page; inclusion in Google results or AI answers cannot be guaranteed.

## Reader submissions and safety
New public comment submission is currently paused. The UI hides the comment form and the repository-root Firestore rules set public comment creation to `false`. Do not enable it until a responsible adult and qualified local reviewer have checked the service classification, age-safety and privacy requirements that apply.

The public contact form and new public comments are currently paused. The Firestore rules deny new contact submissions. Do not collect reader names, email addresses or messages until a responsible adult has reviewed the privacy obligations and operating process. The Press does not need a reader's phone number, school, identity number, exact home address, password or verification code.

The moderation design provides private reports, warning records, 24-hour and 7-day Press participation suspensions, permanent Press participation restrictions and an appeal queue. Automated language checks are only triage signals. Editors must assess the full context; political disagreement or criticism is not a violation by itself. A Press restriction does not delete the Firebase identity or restrict Protoveres Main Web access.

## Newsroom Desk
Open `editor.html` and sign in with Google. Editorial access is checked against `pressEditors/{UID}`; opening the page alone grants no privileges.

To register the first editor, a responsible project owner should:
1. Sign in at `editor.html` and copy the UID displayed in the access panel.
2. In Firebase Console, open the existing `protoveres-wiki` project and Firestore Database.
3. Create collection `pressEditors`, using the UID as the document ID.
4. Add a string field `role` with value `editor`.

## Firebase and security
The Press reuses the Firebase project used by Protoveres Main Web. Firebase web configuration is public client configuration, not an administrator credential. Never add service-account keys, private tokens or passwords to this repository.

GitHub Pages is static hosting. It cannot securely write directly to the GitHub repository. CMS drafts, publishing, alerts, reports, moderation and the inbox depend on Firestore rules in the shared project.

**Rules deployment caution:** the repository-root `firestore.rules` is a reference copy. Before publishing, compare it against the live Firebase Console rules, save a backup and merge Press blocks without overwriting any Main Web rules that changed after the repo copy. Review the final rules with a responsible adult and qualified reviewer. The file `firestore-rules-extension.txt` is only a note and is not a rules file to paste.

The repository currently disables creation of public comments. Keep that setting until the relevant service, child-safety and privacy requirements are reviewed. Do not say the rules are active until an authorized owner has actually published them in Firebase Console.

## Article data
Static stories are listed in `articles.json` using `id`, `title`, `excerpt`, `category`, `date`, `readTime`, `author`, `url` and `status`. Editors can mark selected Firestore stories for Top Trends. Only public stories belong in the published list. Update `press/sitemap.xml` and root `sitemap.xml` when adding static pages.

## Hosting
The Press is published at `/press/` inside the Main Web GitHub Pages project. The older nested `/press/press/` path redirects to the canonical address. The Firebase-hosted O-Ta-Ko and Protoveres services are separate deployments and are not replaced by this Press subfolder.
