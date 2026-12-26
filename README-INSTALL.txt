DELTA FOOD MERCHANDISER V9 FINAL — FIREBASE READY

Project Firebase:
  delta-food-merchandiser

V9 menggunakan Firebase Authentication + Cloud Firestore + Cloud Storage.
Frontend tidak membutuhkan Node/npm. Bisa langsung dibuka via GitHub Pages/Firebase Hosting.

1. FILE
   index.html
   styles.css
   app.js
   firebase-config.js
   firestore.rules
   storage.rules
   manifest.webmanifest

2. FIREBASE AUTHENTICATION
   Pastikan Sign-in method > Email/Password = Enabled.

3. FIRESTORE
   Collection yang digunakan:
   Users
   Outlets
   Visits
   CheckoutRequests
   StockAudits
   Issues
   Routes
   KPI

   IMPORTANT:
   Document ID pada Users harus sama persis dengan UID pada Authentication.

   Contoh Users/{UID}:
   {
     "email": "nama@deltafood.co.id",
     "name": "SMD Test",
     "role": "smd",
     "smdId": "SMD001",
     "status": "active",
     "uid": "{UID}"
   }

   Role yang valid:
   admin
   manager
   smd

4. OUTLETS
   Contoh Outlets/OUT001:
   {
     "outletId": "OUT001",
     "name": "Indomaret Bekasi Test",
     "address": "Bekasi",
     "city": "Bekasi",
     "latitude": -6.25,
     "longitude": 107.00,
     "smdId": "SMD001",
     "status": "active"
   }

5. FIRESTORE RULES
   Copy isi firestore.rules ke Firestore > Rules > Publish.

6. STORAGE
   Firebase Console > Storage > Get started.
   Lalu copy storage.rules ke Storage > Rules > Publish.

7. DEPLOY
   GitHub Pages:
   upload seluruh isi folder ini ke repository.
   Settings > Pages > Deploy from branch > main > /(root).

8. FITUR UTAMA
   SMD:
   - Login Firebase
   - Outlet hanya milik SMD
   - GPS check-in
   - Foto before
   - Stock audit
   - Issue & action
   - Route optimizer
   - Minimum visit 15 menit
   - Early checkout request
   - Foto after wajib
   - Checkout

   Manager/Admin:
   - Control Tower realtime
   - Live visit
   - Approval early checkout
   - Productivity
   - Outlet master
   - Manpower master
   - Route
   - Issue
   - KPI

9. CATATAN KEAMANAN
   firebase-config.js berisi konfigurasi Web App. Jangan pernah menaruh service-account private key di frontend.
   API key Web Firebase sebaiknya dibatasi pada API/domain yang diperlukan di Google Cloud/Firebase setelah aplikasi live.

10. CATATAN FIREBASE QUERY
   Jika Firebase meminta index untuk query tertentu, buka link Create Index yang muncul di console dan buat index tersebut.

11. TEST CEPAT
   Login dengan akun Authentication yang sudah ada.
   Jika muncul "Profil Firebase belum dibuat", buat Users/{UID} menggunakan UID yang tampil di Authentication.

V9.1 PASSWORD RESET
- Login screen now has "Lupa password?".
- The app uses Firebase Authentication sendPasswordResetEmail.
- If the email does not arrive, check Spam/Junk/Promotions and Firebase Authentication > Templates > Password reset.
- Also confirm Authentication > Sign-in method > Email/Password is enabled.
