# Protoveres Press

**Public edition:** https://heheboyme.github.io/Protoveres_Divine-Path-Portal/press/  
**Source folder:** `press/` in `Heheboyme/Protoveres_Divine-Path-Portal`

Protoveres Press is an English-first digital newspaper. It is free to read and does not require an account for public articles. Readers may use browser translation.

## Public edition
The homepage reads the committed `articles.json` file and can also display published articles from the existing Firebase Firestore project when the Press rules are enabled. Static article pages live in `articles/`. The public page includes search, section filters, responsive layouts, a saved light/dark preference, editorial standards and a contact form.

The launch edition contains three factual project updates dated December 3, 2026. They distinguish the current GitHub Pages deployments from legacy or Firebase-hosted addresses and avoid claiming that all features are identical.

## Newsroom Desk
Open `editor.html` and sign in with Google. Editorial access is checked against a Firestore document; opening the page does not grant editor privileges.

To register the first editor:
1. Sign in at `editor.html` and copy the UID displayed in the access panel.
2. In Firebase Console, open the existing `protoveres-wiki` project and its Firestore Database.
3. Create a collection named `pressEditors`, using that UID as the document ID.
4. Add a string field `role` with value `editor`.
5. Publish the repository-root `firestore.rules` file in Firebase Console → Firestore Database → Rules.
6. Refresh the Newsroom Desk.

The editor can save private drafts, publish or unpublish stories, review reader comments and process newsroom messages. Draft records remain private under the supplied rules.

## Firebase and security
The Press reuses the existing Firebase project already used by Protoveres Main Web. Firebase web configuration is public client configuration, not an administrator credential. Never add service-account keys, private tokens or passwords to this repository.

GitHub Pages is static hosting. It cannot securely write directly to the GitHub repository. Press publishing and moderation use Firestore after the rules are deployed. Until then, the committed static article edition remains available; live publishing, comments and the contact inbox will show an unavailable state.

Reader comments require Google sign-in and are created with status `pending`. Editors approve them before they become public. Contact submissions are private to editors.

## Article data
Static entries in `articles.json` use `id`, `title`, `excerpt`, `category`, `date`, `readTime`, `author`, `url` and `status`. Only public stories should be placed in the published list. Do not insert drafts or private reader information. Update `sitemap.xml` when adding a static story page.

## Hosting
The Press page is published at `/press/` inside the Main Web GitHub Pages project. The older nested path `/press/press/` redirects to the canonical page. The existing Firebase-hosted O-Ta-Ko and Protoveres services are separate deployments and are not replaced by this Press subfolder.
