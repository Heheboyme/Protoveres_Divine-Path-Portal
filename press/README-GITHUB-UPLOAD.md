# Protoveres Press — deployment notes

The current Press edition is already placed in the Main Web repository.

- Repository: `Heheboyme/Protoveres_Divine-Path-Portal`
- Folder: `press/`
- Public URL: https://heheboyme.github.io/Protoveres_Divine-Path-Portal/press/

The previous instructions that referred to `Protoveres1secon/protover-wiki` are historical and should not be used for new Press updates.

GitHub Pages serves this project publication as a static site. It is not presented as a licensed press agency. The static edition, editorial standards and three initial stories are available without a reader account. Dynamic publishing, news alerts, private reports and appeals use the existing Firebase project. Public comments and contact submissions are intentionally disabled until adult and qualified privacy/service review is complete. Before publishing root `firestore.rules`, compare it with the active Firebase rules, save a backup and merge only the missing Press rules without overwriting newer Main Web rules. Review this with a responsible adult and qualified reviewer.

For the first editor, sign in at `press/editor.html`, copy the displayed UID, then create `pressEditors/{UID}` in Firestore with a string field `role: "editor"`. Only then will the Newsroom Desk grant publishing and moderation access.

Do not commit drafts, reader messages, passwords, API secrets or private data. When a static story is added, update `articles.json` and `press/sitemap.xml`.
