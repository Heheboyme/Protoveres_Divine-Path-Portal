# Protoveres Press — deployment notes

The current Press edition is already placed in the Main Web repository.

- Repository: `Heheboyme/Protoveres_Divine-Path-Portal`
- Folder: `press/`
- Public URL: https://heheboyme.github.io/Protoveres_Divine-Path-Portal/press/

The previous instructions that referred to `Protoveres1secon/protover-wiki` are historical and should not be used for new Press updates.

GitHub Pages serves this newspaper as a static site. The static edition, editorial standards and three initial stories are available without a reader account. Dynamic publishing, reader comments and the contact inbox use the existing Firebase project and require the updated root `firestore.rules` to be published in Firebase Console.

For the first editor, sign in at `press/editor.html`, copy the displayed UID, then create `pressEditors/{UID}` in Firestore with a string field `role: "editor"`. Only then will the Newsroom Desk grant publishing and moderation access.

Do not commit drafts, reader messages, passwords, API secrets or private data. When a static story is added, update `articles.json` and `press/sitemap.xml`.
