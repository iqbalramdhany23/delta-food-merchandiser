# Delta Food Merchandiser V9.1 FIX — Firebase Ready

Versi ini memperbaiki:
- Login Email/Password Firebase.
- Tombol **Lupa password?** dan pengiriman email reset.
- Pesan error Firebase yang lebih jelas, termasuk `auth/api-key-not-valid`.
- Logo **Delta Food Distribusi** ditampilkan kembali di login + sidebar.
- Role Admin / Manager / SMD.
- SMD hanya melihat outlet sesuai `smdId`.
- Check-in GPS.
- Minimum checkout 15 menit.
- Early checkout: SMD kirim alasan → Manager/Admin approve/reject.
- Visit, Productivity, Master Outlet, Master Manpower, Route Optimizer, Reports, Stock Audit, Issue & Action, My KPI.
- Security rules untuk Firestore dan Storage.

## 1. Upload ke GitHub Pages

Upload SEMUA file dalam folder ini ke root repository `delta-food-merchandiser`:
- index.html
- app.js
- styles.css
- firebase-config.js
- delta-food-logo.svg
- firestore.rules
- storage.rules
- firebase.json
- README-INSTALL.txt

Jangan membuat folder tambahan seperti `V9.1/` jika ingin URL GitHub Pages tetap:
`https://iqbalramdhany23.github.io/delta-food-merchandiser/`

## 2. Jika muncul "auth/api-key-not-valid"

Ini biasanya bukan masalah password. Periksa config Firebase:

Firebase Console → Project settings → General → Your apps → Web app → SDK setup and configuration → Config.

Pastikan `firebase-config.js` berisi config terbaru dari project yang sama.

Kemudian periksa:
Firebase Console → Authentication → Settings → Authorized domains

Tambahkan:
- `iqbalramdhany23.github.io`
- `localhost` (jika testing lokal)

Jika API Key memiliki pembatasan:
Google Cloud Console → APIs & Services → Credentials → API key yang digunakan Firebase

Untuk sementara saat setup, gunakan:
- Application restrictions: None
- API restrictions: Don't restrict key

Setelah aplikasi sudah berhasil login, restriction dapat diketatkan. Jika menggunakan HTTP referrers, masukkan:
- `https://iqbalramdhany23.github.io/*`

Jangan menghapus API key Firebase tanpa membuat config baru.

## 3. Authentication

Firebase Console → Authentication → Sign-in method:
- Enable Email/Password.

Password reset:
Authentication → Templates → Password reset.

Jika email reset belum masuk:
1. Cek Spam / Promotions / Social.
2. Pastikan email user memang ada di Authentication → Users.
3. Pastikan Authorized domains sudah berisi `iqbalramdhany23.github.io`.
4. Pastikan template Password reset aktif.
5. Jika menggunakan email perusahaan, minta IT memastikan email Firebase/Google tidak diblokir.

## 4. Firestore

Firebase Console → Firestore Database.

Collection yang dipakai:
- Users
- Outlets
- Visits
- CheckoutRequests
- StockAudits
- Issues
- Routes
- KPI

Struktur Users:
Document ID HARUS sama dengan Firebase Authentication UID.

Contoh:
{
  "email": "nama@deltafood.co.id",
  "name": "Nama SMD",
  "role": "smd",
  "smdId": "SMD001",
  "status": "active",
  "uid": "UID_FIREBASE"
}

Role yang didukung:
- admin
- manager
- smd

## 5. Data outlet

Contoh document `Outlets`:
{
  "name": "Indomaret Contoh",
  "address": "Jakarta",
  "smdId": "SMD001",
  "smdName": "Nama SMD",
  "lat": -6.2,
  "lng": 106.8,
  "frequency": "weekly",
  "status": "active"
}

## 6. Security

Gunakan `firestore.rules` dan `storage.rules` dari paket ini.

Jangan mengaktifkan Firestore "allow read/write for everyone" untuk aplikasi production.

## 7. Logo

`delta-food-logo.svg` adalah versi vector yang disiapkan untuk header/login dan dapat diganti dengan file logo resmi perusahaan kapan saja tanpa mengubah fungsi aplikasi.

Referensi perusahaan:
https://www.deltafood.co.id/

## 8. Catatan penting tentang Firebase API key

Firebase Web API key memang berada di sisi browser. Yang harus dijaga adalah:
- jangan memasukkan service account private key;
- jangan memasukkan private key JSON;
- gunakan Firestore/Storage Security Rules;
- gunakan API key restrictions setelah setup selesai.

## 9. Alur aplikasi

SMD:
Login → My Day → My Outlet → Visit Execution → Check-in GPS → Foto Before/After → Checkout.

Jika checkout < 15 menit:
Checkout → alasan → Request Approval → Manager/Admin → Approve/Reject.

Manager/Admin:
Login → Control Tower → realtime visit → Productivity → Approval Checkout → Master Outlet → Master Manpower → Route Optimizer → Reports.

## 10. Deploy ulang setelah perubahan

GitHub repository:
1. Buka `delta-food-merchandiser`.
2. Upload/replace semua file.
3. Commit changes.
4. Tunggu GitHub Pages 1–3 menit.
5. Hard refresh browser: Ctrl + F5.

Jika browser masih membaca versi lama:
Chrome → Settings → Privacy → Clear browsing data / atau gunakan Incognito untuk pengujian.



V9.1 FIX-2: logo PT Delta Food Distribusi dipertahankan sebagai asset SVG lokal dan cache-busting CSS ditambahkan. Tombol Lupa Password diperbaiki styling-nya.
