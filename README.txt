# Delta Food Merchandiser V9 — Firebase Ready

This build is the first live Firebase integration test.

Included:
- Firebase Authentication email/password
- Firestore Users profile lookup
- Role + SMD assignment
- Outlet filtering by smdId
- SMD mobile-first dashboard
- GPS check-in
- Visit written to Firestore in real time
- Visit history
- Compact/expandable sidebar
- Delta Food branding

Firebase project:
delta-food-merchandiser

Expected first test:
Authentication user Andi -> Users/{UID} -> role=smd, smdId=SMD001 -> Outlets assigned to SMD001 -> OUT001 visible.

Important:
- firebase-config.js contains the browser Firebase config from the registered web app. This config is intended for client apps, but production security still depends on Firestore Security Rules.
- Do not put a Firebase service-account private key in this website.
- Firestore rules are provided in firestore.rules. Deploy/review them before production use.
