/* Delta Food Merchandiser V9.1 FIX
   - Firebase Auth email/password
   - Forgot password + resend
   - Firestore role/user/outlet/visit/check-out approval
   - Mobile SMD + desktop Manager/Admin control tower
*/
let app, auth, db, storage, currentUser=null, profile=null, currentPage='dashboard', clockTimer=null;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
const fmtDate = d => d ? new Date(d).toLocaleString('id-ID',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '-';
const todayISO = () => new Date().toISOString().slice(0,10);
const roleLabel = r => ({admin:'Admin',manager:'Manager',smd:'SMD'}[r] || r || 'User');

function toast(msg, type='info'){
  const t=$('toast'); t.textContent=msg; t.className='toast show '+type;
  clearTimeout(window.__toast); window.__toast=setTimeout(()=>t.className='toast',3200);
}
function setAuthError(msg){ $('authError').textContent=msg; $('authError').classList.toggle('hidden',!msg); }
function setAuthStatus(text, ok=true){ $('authStatus').innerHTML=`<span class="dot"></span><span>${esc(text)}</span>`; $('authStatus').style.color=ok?'var(--green)':'var(--red)'; }

function friendlyFirebaseError(e){
  const code=e?.code||'';
  const map={
    'auth/invalid-credential':'Email atau password salah.',
    'auth/invalid-login-credentials':'Email atau password salah.',
    'auth/user-not-found':'Email belum terdaftar di Firebase Authentication.',
    'auth/wrong-password':'Password salah.',
    'auth/too-many-requests':'Terlalu banyak percobaan. Tunggu beberapa saat.',
    'auth/invalid-api-key':'API Key Firebase tidak valid. Buka Firebase Console → Project settings → Your apps → Web app, lalu salin config terbaru ke firebase-config.js.',
    'auth/api-key-not-valid':'API Key Firebase tidak valid. Periksa firebase-config.js dan pembatasan API key.',
    'auth/network-request-failed':'Koneksi internet gagal. Coba refresh dan pastikan Firebase dapat diakses.',
    'auth/operation-not-allowed':'Email/Password belum diaktifkan di Firebase Authentication.',
    'auth/missing-email':'Email wajib diisi.',
    'auth/user-disabled':'Akun ini dinonaktifkan.',
    'auth/unauthorized-continue-uri':'Domain GitHub Pages belum ditambahkan ke Authorized domains Firebase.'
  };
  return map[code] || (e?.message || 'Terjadi kesalahan. Silakan coba lagi.');
}

function initFirebase(){
  try{
    if(!window.DFD_FIREBASE_CONFIG) throw new Error('firebase-config.js belum ditemukan.');
    app=firebase.initializeApp(window.DFD_FIREBASE_CONFIG);
    auth=firebase.auth();
    db=firebase.firestore();
    try{storage=firebase.storage();}catch{}
    setAuthStatus('Firebase connected',true);
    $('connectionBadge').textContent='Firebase: connected';
    auth.onAuthStateChanged(async user=>{
      currentUser=user;
      if(user){ await loadProfile(user); }
      else { showLogin(); }
    });
  }catch(e){
    setAuthStatus('Firebase config error',false);
    setAuthError(friendlyFirebaseError(e));
  }
}

async function loadProfile(user){
  try{
    const snap=await db.collection('Users').doc(user.uid).get();
    if(!snap.exists){
      profile={uid:user.uid,email:user.email,name:user.email?.split('@')[0]||'User',role:'smd',status:'active',smdId:''};
      toast('Login berhasil, tetapi profil Users belum ditemukan. Tambahkan dokumen Users dengan ID UID ini.','warn');
    }else profile={uid:user.uid,...snap.data()};
    if(profile.status && profile.status!=='active') throw new Error('Akun Anda tidak aktif. Hubungi Admin.');
    showApp();
  }catch(e){
    setAuthError(e.message||friendlyFirebaseError(e));
    await auth.signOut();
  }
}

function showLogin(){
  $('loginScreen').classList.remove('hidden'); $('appScreen').classList.add('hidden');
  if(clockTimer) clearInterval(clockTimer);
}
function showApp(){
  $('loginScreen').classList.add('hidden'); $('appScreen').classList.remove('hidden');
  $('userName').textContent=profile.name||profile.email;
  $('userRole').textContent=roleLabel(profile.role);
  $('avatar').textContent=(profile.name||'DF').split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase();
  buildNav(); renderPage(); updateClock();
  clockTimer=setInterval(updateClock,1000);
}
function updateClock(){
  $('todayClock').textContent=new Date().toLocaleString('id-ID',{weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'});
}

function buildNav(){
  const isManager=['admin','manager'].includes(profile.role);
  const items=isManager?[
    ['dashboard','⌂','Control Tower'],['productivity','◷','Productivity'],['approvals','✓','Approval Checkout'],['outlets','▦','Master Outlet'],['manpower','♟','Master Manpower'],['routes','➤','Route Optimizer'],['reports','▤','Reports']
  ]:[
    ['dashboard','⌂','My Day'],['outlets','▦','My Outlet'],['visit','◎','Visit Execution'],['stock','▣','Stock Audit'],['issues','⚠','Issue & Action'],['mykpi','★','My KPI']
  ];
  $('navMenu').innerHTML=items.map(x=>`<button class="nav-item ${currentPage===x[0]?'active':''}" data-page="${x[0]}"><span class="nav-icon">${x[1]}</span><span class="nav-label">${x[2]}</span></button>`).join('');
  document.querySelectorAll('.nav-item').forEach(b=>b.onclick=()=>{currentPage=b.dataset.page; if(innerWidth<701)$('sidebar').classList.remove('open'); buildNav(); renderPage();});
}

async function renderPage(){
  const titles={dashboard:['Control Tower','Pantau eksekusi lapangan secara realtime.'],productivity:['Productivity','Durasi, travel time, idle dan efektivitas kunjungan.'],approvals:['Approval Checkout','Permintaan checkout sebelum minimum 15 menit.'],outlets:[profile.role==='smd'?'My Outlet':'Master Outlet','Outlet terdaftar dan PIC/SMD.'],manpower:['Master Manpower','Manpower dan assignment outlet.'],routes:['Route Optimizer','Susun urutan kunjungan paling efektif.'],reports:['Reports','Ringkasan eksekusi merchandising.'],visit:['Visit Execution','Check-in, GPS, foto dan checkout.'],stock:['Stock Audit','Audit stok SKU di outlet.'],issues:['Issue & Action','Catat masalah lapangan dan action plan.'],mykpi:['My KPI','Kinerja pribadi berdasarkan kunjungan.']};
  $('pageTitle').textContent=titles[currentPage]?.[0]||'Dashboard';
  $('page').innerHTML=`<div class="empty">Memuat data…</div>`;
  try{
    const fn={dashboard:pageDashboard,productivity:pageProductivity,approvals:pageApprovals,outlets:pageOutlets,manpower:pageManpower,routes:pageRoutes,reports:pageReports,visit:pageVisit,stock:pageStock,issues:pageIssues,mykpi:pageMyKPI}[currentPage];
    await fn();
  }catch(e){$('page').innerHTML=`<div class="alert danger"><b>Gagal memuat halaman</b><br>${esc(friendlyFirebaseError(e))}</div>`;}
}

async function getDocs(col, limit=100){
  const s=await db.collection(col).limit(limit).get();
  return s.docs.map(d=>({id:d.id,...d.data()}));
}
async function getOutlets(){
  let q=db.collection('Outlets');
  if(profile.role==='smd') q=q.where('smdId','==',profile.smdId||'');
  const s=await q.get(); return s.docs.map(d=>({id:d.id,...d.data()}));
}
async function getVisits(limit=200){
  let q=db.collection('Visits').limit(limit);
  if(profile.role==='smd') q=q.where('smdId','==',profile.smdId||'');
  const s=await q.get();
  return s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>{
    const da=a.checkInAt?.toDate?a.checkInAt.toDate():new Date(a.checkInAt||0);
    const dbb=b.checkInAt?.toDate?b.checkInAt.toDate():new Date(b.checkInAt||0);
    return dbb-da;
  });
}
const countBy=(arr,key,val)=>arr.filter(x=>x[key]===val).length;

async function pageDashboard(){
  const [outs,visits]=await Promise.all([getOutlets(),getVisits(100)]);
  const today=visits.filter(v=>String(v.visitDate||v.checkInAt?.toDate?.()||'').slice(0,10)===todayISO());
  const active=today.filter(v=>v.status==='active')[0];
  const approvals=profile.role==='smd'?[]:(await getDocs('CheckoutRequests',100)).filter(x=>x.status==='pending');
  if(profile.role==='smd'){
    $('page').innerHTML=`
      <div class="hero"><div><div class="eyebrow" style="color:#8bd1f2">MY DAY</div><h2>Selamat datang, <span class="gold">${esc(profile.name||'SMD')}</span></h2><p>Fokus hari ini: kunjungan tepat waktu, display rapi, dan data realtime.</p></div><div class="hero-stat"><b>${today.length}</b><span>Kunjungan hari ini</span></div></div>
      <div class="grid"><div class="card"><div class="metric-label">OUTLET ASSIGNED</div><div class="metric-value">${outs.length}</div><div class="metric-note">Outlet dalam tanggung jawab</div></div><div class="card"><div class="metric-label">SELESAI HARI INI</div><div class="metric-value">${countBy(today,'status','completed')}</div><div class="metric-note">Visit completed</div></div><div class="card"><div class="metric-label">AKTIF</div><div class="metric-value">${active?'1':'0'}</div><div class="metric-note">${active?'Sedang visit':'Tidak ada visit aktif'}</div></div><div class="card"><div class="metric-label">PENDING CHECKOUT</div><div class="metric-value">${countBy(today,'checkoutRequestStatus','pending')}</div><div class="metric-note">Menunggu approval</div></div></div>
      <div class="section-head"><h3>Rute hari ini</h3><button class="btn primary" onclick="currentPage='visit';buildNav();renderPage()">Mulai Visit</button></div>
      ${renderRoute(outs.slice(0,8))}
    `;
  }else{
    const smds=await getDocs('Users',100);
    $('page').innerHTML=`
      <div class="hero"><div><div class="eyebrow" style="color:#8bd1f2">CONTROL TOWER</div><h2>Delta Food <span class="gold">Field Execution</span></h2><p>Monitoring realtime outlet, kunjungan, approval dan produktivitas.</p></div><div class="hero-stat"><b>${approvals.length}</b><span>Approval pending</span></div></div>
      <div class="grid"><div class="card"><div class="metric-label">TOTAL OUTLET</div><div class="metric-value">${outs.length}</div><div class="metric-note">Terdaftar di master</div></div><div class="card"><div class="metric-label">VISIT HARI INI</div><div class="metric-value">${today.length}</div><div class="metric-note">Aktivitas realtime</div></div><div class="card"><div class="metric-label">ACTIVE VISIT</div><div class="metric-value">${countBy(today,'status','active')}</div><div class="metric-note">Sedang di outlet</div></div><div class="card"><div class="metric-label">MANPOWER</div><div class="metric-value">${smds.filter(x=>x.role==='smd').length}</div><div class="metric-note">SMD aktif</div></div></div>
      <div class="section-head"><h3>Realtime activity</h3><button class="btn" onclick="renderPage()">Refresh</button></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Waktu</th><th>Outlet</th><th>SMD</th><th>Status</th><th>Durasi</th></tr></thead><tbody>${today.length?today.slice(0,12).map(v=>`<tr><td>${fmtDate(v.checkInAt?.toDate?.()||v.checkInAt)}</td><td>${esc(v.outletName)}</td><td>${esc(v.smdName||v.smdId)}</td><td>${statusBadge(v.status)}</td><td>${durationText(v)}</td></tr>`).join(''):`<tr><td colspan="5" class="empty">Belum ada visit hari ini.</td></tr>`}</tbody></table></div>
    `;
  }
}

function statusBadge(s){let c=s==='completed'?'green':s==='active'?'blue':s==='pending'?'yellow':'red';return `<span class="badge ${c}">${esc(s||'-')}</span>`}
function durationText(v){
  const a=v.checkInAt?.toDate?v.checkInAt.toDate():new Date(v.checkInAt);
  const b=v.checkOutAt?.toDate?v.checkOutAt.toDate():(v.status==='active'?new Date():null);
  if(!a||!b||isNaN(a)) return '-'; const m=Math.max(0,Math.floor((b-a)/60000)); return `${Math.floor(m/60)}j ${m%60}m`;
}
function renderRoute(outs){
  return `<div class="card"><div class="route-list">${outs.map((o,i)=>`<div class="route-row"><div class="route-no">${i+1}</div><div><b>${esc(o.name||o.outletName||o.namaOutlet||o.id)}</b><small>${esc(o.address||o.alamat||'Alamat belum diisi')}</small></div><div class="route-time">${o.frequency||'Visit'}</div></div>`).join('')||'<div class="empty">Belum ada outlet assignment.</div>'}</div></div>`;
}

async function pageProductivity(){
  const visits=await getVisits(300);
  $('page').innerHTML=`<div class="grid"><div class="card"><div class="metric-label">VISIT</div><div class="metric-value">${visits.length}</div></div><div class="card"><div class="metric-label">COMPLETED</div><div class="metric-value">${countBy(visits,'status','completed')}</div></div><div class="card"><div class="metric-label">ACTIVE</div><div class="metric-value">${countBy(visits,'status','active')}</div></div><div class="card"><div class="metric-label">AVG DURASI</div><div class="metric-value">${avgDuration(visits)}m</div></div></div>
  <div class="section-head"><h3>Productivity log</h3><button class="btn" onclick="renderPage()">Refresh</button></div>
  <div class="table-wrap"><table class="table"><thead><tr><th>Outlet</th><th>SMD</th><th>Check-in</th><th>Check-out</th><th>Durasi</th><th>Status</th></tr></thead><tbody>${visits.map(v=>`<tr><td>${esc(v.outletName)}</td><td>${esc(v.smdName||v.smdId)}</td><td>${fmtDate(v.checkInAt?.toDate?.()||v.checkInAt)}</td><td>${fmtDate(v.checkOutAt?.toDate?.()||v.checkOutAt)}</td><td>${durationText(v)}</td><td>${statusBadge(v.status)}</td></tr>`).join('')||'<tr><td colspan="6" class="empty">Belum ada data.</td></tr>'}</tbody></table></div>`;
}
function avgDuration(vs){const vals=vs.map(v=>{const a=v.checkInAt?.toDate?v.checkInAt.toDate():new Date(v.checkInAt),b=v.checkOutAt?.toDate?v.checkOutAt.toDate():null;return a&&b?(b-a)/60000:null}).filter(x=>x!=null);return vals.length?Math.round(vals.reduce((a,b)=>a+b,0)/vals.length):0}

async function pageApprovals(){
  const reqs=(await getDocs('CheckoutRequests',200)).filter(x=>x.status==='pending');
  $('page').innerHTML=`<div class="alert info">Aturan standar: SMD hanya dapat checkout setelah <b>15 menit</b>. Sebelum 15 menit, SMD wajib mengirim alasan dan menunggu approval Manager/Admin.</div>
  <div class="table-wrap"><table class="table"><thead><tr><th>Waktu request</th><th>SMD</th><th>Outlet</th><th>Durasi</th><th>Alasan</th><th>Aksi</th></tr></thead><tbody>${reqs.map(r=>`<tr><td>${fmtDate(r.requestedAt?.toDate?.()||r.requestedAt)}</td><td>${esc(r.smdName||r.smdId)}</td><td>${esc(r.outletName)}</td><td>${esc(r.elapsedMinutes||'-')}m</td><td>${esc(r.reason)}</td><td><button class="btn primary" onclick="approveCheckout('${r.id}',true)">Approve</button> <button class="btn danger" onclick="approveCheckout('${r.id}',false)">Reject</button></td></tr>`).join('')||'<tr><td colspan="6" class="empty">Tidak ada request pending.</td></tr>'}</tbody></table></div>`;
}
window.approveCheckout=async(id,approved)=>{
  try{
    await db.collection('CheckoutRequests').doc(id).update({status:approved?'approved':'rejected',approvedBy:currentUser.uid,approvedByName:profile.name||profile.email,approvedAt:firebase.firestore.FieldValue.serverTimestamp()});
    const req=(await db.collection('CheckoutRequests').doc(id).get()).data();
    if(req?.visitId) await db.collection('Visits').doc(req.visitId).update({checkoutRequestStatus:approved?'approved':'rejected',checkoutApproved:approved});
    toast(approved?'Checkout disetujui.':'Request checkout ditolak.',approved?'success':'warn'); renderPage();
  }catch(e){toast(friendlyFirebaseError(e),'error')}
};

async function pageOutlets(){
  const outs=await getOutlets();
  $('page').innerHTML=`<div class="section-head"><h3>${profile.role==='smd'?'Outlet Saya':'Master Outlet'}</h3><div class="toolbar"><input class="search" id="outletSearch" placeholder="Cari outlet…"></div></div>
  <div class="table-wrap"><table class="table"><thead><tr><th>Outlet</th><th>Alamat</th><th>SMD</th><th>Frequency</th><th>Status</th></tr></thead><tbody id="outletBody">${outletRows(outs)}</tbody></table></div>`;
  $('outletSearch').oninput=e=>{const q=e.target.value.toLowerCase();$('outletBody').innerHTML=outletRows(outs.filter(o=>JSON.stringify(o).toLowerCase().includes(q)))};
}
function outletRows(outs){return outs.map(o=>`<tr><td><b>${esc(o.name||o.outletName||o.namaOutlet||o.id)}</b></td><td>${esc(o.address||o.alamat||'-')}</td><td>${esc(o.smdName||o.smdId||'-')}</td><td>${esc(o.frequency||'-')}</td><td>${statusBadge(o.status||'active')}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">Belum ada outlet.</td></tr>'}

async function pageManpower(){
  const users=(await getDocs('Users',200)).filter(x=>x.role==='smd');
  $('page').innerHTML=`<div class="section-head"><h3>Master Manpower</h3></div><div class="table-wrap"><table class="table"><thead><tr><th>Nama</th><th>Email</th><th>SMD ID</th><th>Status</th><th>UID</th></tr></thead><tbody>${users.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.smdId||'-')}</td><td>${statusBadge(u.status||'active')}</td><td><small>${esc(u.id)}</small></td></tr>`).join('')||'<tr><td colspan="5" class="empty">Belum ada manpower.</td></tr>'}</tbody></table></div>`;
}

async function pageRoutes(){
  const outs=await getOutlets();
  $('page').innerHTML=`<div class="two-col"><div class="card"><div class="section-head"><h3>Route Optimizer</h3><button class="btn gold" onclick="optimizeRoute()">Optimalkan</button></div><div id="routeOptimizer">${renderRoute(outs.slice(0,10))}</div></div><div class="card"><h3 style="margin-top:0">Prinsip rute</h3><p class="notice">Urutan awal menggunakan outlet assignment. V9.1 menyiapkan struktur untuk optimasi berbasis koordinat: mulai dari titik terdekat, kelompokkan area, dan kurangi backtracking.</p><div class="alert info">Untuk optimasi GPS yang benar-benar dinamis, data latitude/longitude outlet harus terisi di Master Outlet.</div></div></div>`;
}
window.optimizeRoute=async()=>{
  const outs=await getOutlets();
  const sorted=[...outs].sort((a,b)=>String(a.address||a.name).localeCompare(String(b.address||b.name)));
  $('routeOptimizer').innerHTML=renderRoute(sorted.slice(0,10)); toast('Rute disusun berdasarkan cluster/alamat.','success');
};

async function pageReports(){
  const vs=await getVisits(500);
  const completed=vs.filter(v=>v.status==='completed');
  $('page').innerHTML=`<div class="grid"><div class="card"><div class="metric-label">TOTAL VISIT</div><div class="metric-value">${vs.length}</div></div><div class="card"><div class="metric-label">COMPLETION RATE</div><div class="metric-value">${vs.length?Math.round(completed.length/vs.length*100):0}%</div></div><div class="card"><div class="metric-label">AVG DURASI</div><div class="metric-value">${avgDuration(vs)}m</div></div><div class="card"><div class="metric-label">EARLY CHECKOUT</div><div class="metric-value">${vs.filter(v=>v.checkoutApproved).length}</div></div></div><div class="section-head"><h3>Export</h3></div><div class="card"><p class="notice">Gunakan menu ini sebagai dasar laporan. Integrasi Google Sheets dapat diaktifkan melalui <code>DFD_SHEETS_URL</code> setelah Apps Script dideploy.</p><button class="btn primary" onclick="downloadVisitsCSV()">Download CSV Visit</button></div>`;
}
window.downloadVisitsCSV=async()=>{
 const vs=await getVisits(1000); const head=['Outlet','SMD','Check In','Check Out','Status','Durasi']; const rows=vs.map(v=>[v.outletName,v.smdName||v.smdId,fmtDate(v.checkInAt?.toDate?.()||v.checkInAt),fmtDate(v.checkOutAt?.toDate?.()||v.checkOutAt),v.status,durationText(v)]); const csv=[head,...rows].map(r=>r.map(x=>`"${String(x??'').replaceAll('"','""')}"`).join(',')).join('\n'); const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`delta-food-visits-${todayISO()}.csv`;a.click();URL.revokeObjectURL(a.href);
};

async function pageVisit(){
  const outs=await getOutlets(); const visits=await getVisits(50); const active=visits.find(v=>v.status==='active');
  $('page').innerHTML=`<div class="two-col"><div class="card">${active?activeVisitHtml(active):visitStartHtml(outs)}</div><div class="card"><h3 style="margin-top:0">Aturan Visit</h3><div class="alert info">• Check-in mencatat waktu + GPS.<br>• Foto before/after dapat ditambahkan.<br>• Minimum checkout normal: 15 menit.<br>• Checkout < 15 menit wajib alasan + approval.</div><div class="section-head"><h3>Riwayat terbaru</h3></div>${visits.slice(0,6).map(v=>`<div class="visit-card" style="margin-bottom:8px"><div><b>${esc(v.outletName)}</b><small>${fmtDate(v.checkInAt?.toDate?.()||v.checkInAt)}</small></div>${statusBadge(v.status)}</div>`).join('')}</div></div>`;
}
function visitStartHtml(outs){return `<div class="checkin-box"><div class="eyebrow">CHECK-IN OUTLET</div><h2>Mulai kunjungan</h2><p class="notice">Pilih outlet yang akan dikunjungi. Sistem akan meminta izin lokasi.</p><select id="visitOutlet" class="form-control">${outs.map(o=>`<option value="${esc(o.id)}">${esc(o.name||o.outletName||o.id)}</option>`).join('')}</select><button class="btn primary" style="margin-top:14px;width:100%" onclick="startVisit()">Check-in sekarang</button></div>`}
function activeVisitHtml(v){return `<div class="checkin-box"><div class="eyebrow">VISIT AKTIF</div><h2>${esc(v.outletName)}</h2><div class="big-timer" id="visitTimer">--:--</div><p class="notice">Check-in: ${fmtDate(v.checkInAt?.toDate?.()||v.checkInAt)}<br>GPS: ${v.lat&&v.lng?`${Number(v.lat).toFixed(5)}, ${Number(v.lng).toFixed(5)}`:'tersimpan'}</p><div class="form-grid"><div class="full"><label>Foto before display</label><input id="beforePhoto" class="form-control" type="file" accept="image/*" capture="environment"></div><div class="full"><label>Foto after display</label><input id="afterPhoto" class="form-control" type="file" accept="image/*" capture="environment"></div></div><div class="toolbar" style="margin-top:14px"><button class="btn gold" onclick="saveVisitPhotos('${v.id}')">Simpan Foto</button><button class="btn primary" id="checkoutBtn" onclick="requestCheckout('${v.id}')">Checkout</button></div><p id="checkoutHint" class="notice" style="margin-top:12px"></p></div>`}
async function startVisit(){
 const oid=$('visitOutlet')?.value; if(!oid)return;
 const out=(await db.collection('Outlets').doc(oid).get()).data(); if(!out)return;
 if(!navigator.geolocation){toast('Browser tidak mendukung GPS.','error');return}
 navigator.geolocation.getCurrentPosition(async pos=>{
   try{
    const data={outletId:oid,outletName:out.name||out.outletName||oid,smdId:profile.smdId||'',smdName:profile.name||profile.email,visitDate:todayISO(),status:'active',checkInAt:firebase.firestore.FieldValue.serverTimestamp(),lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy};
    const ref=await db.collection('Visits').add(data); toast('Check-in berhasil. GPS tersimpan.','success'); renderPage();
   }catch(e){toast(friendlyFirebaseError(e),'error')}
 },e=>toast('GPS tidak bisa diambil: '+e.message,'error'),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
}
window.startVisit=startVisit;
async function requestCheckout(visitId){
 const snap=await db.collection('Visits').doc(visitId).get(); const v=snap.data(); const a=v.checkInAt?.toDate?v.checkInAt.toDate():new Date(v.checkInAt); const minutes=Math.floor((Date.now()-a.getTime())/60000);
 if(minutes>=15){await completeVisit(visitId,false);return}
 openModal(`<h3>Checkout sebelum 15 menit</h3><p class="notice">Durasi saat ini <b>${minutes} menit</b>. Jelaskan alasan checkout lebih awal.</p><label>Alasan</label><textarea id="earlyReason" class="form-control" rows="4" placeholder="Contoh: outlet meminta selesai lebih cepat / kondisi operasional..."></textarea><button class="btn primary" style="margin-top:14px;width:100%" onclick="sendEarlyRequest('${visitId}',${minutes})">Kirim Request Approval</button>`);
}
window.requestCheckout=requestCheckout;
window.sendEarlyRequest=async(visitId,minutes)=>{
 const reason=$('earlyReason')?.value.trim(); if(!reason){toast('Alasan wajib diisi.','warn');return}
 await db.collection('CheckoutRequests').add({visitId,smdId:profile.smdId||'',smdName:profile.name||profile.email,outletName:(await db.collection('Visits').doc(visitId).get()).data().outletName,reason,elapsedMinutes:minutes,status:'pending',requestedAt:firebase.firestore.FieldValue.serverTimestamp()});
 await db.collection('Visits').doc(visitId).update({checkoutRequestStatus:'pending'});
 closeModal(); toast('Request checkout dikirim ke Manager/Admin.','success'); renderPage();
};
async function completeVisit(visitId,approved){
 await db.collection('Visits').doc(visitId).update({status:'completed',checkOutAt:firebase.firestore.FieldValue.serverTimestamp(),checkoutApproved:approved||false});
 toast('Checkout berhasil.','success'); renderPage();
}
window.completeVisit=completeVisit;

async function saveVisitPhotos(id){
 const files=[['before',$('beforePhoto')?.files?.[0]],['after',$('afterPhoto')?.files?.[0]]].filter(x=>x[1]);
 if(!files.length){toast('Pilih minimal satu foto.','warn');return}
 try{
  const updates={};
  for(const [type,file] of files){
   if(!storage)continue;
   const ref=storage.ref(`visits/${id}/${type}_${Date.now()}_${file.name}`);
   await ref.put(file); updates[type+'PhotoUrl']=await ref.getDownloadURL();
  }
  if(Object.keys(updates).length) await db.collection('Visits').doc(id).update(updates);
  toast('Foto tersimpan.','success'); renderPage();
 }catch(e){toast(friendlyFirebaseError(e),'error')}
}

async function pageStock(){
 const outs=await getOutlets();
 $('page').innerHTML=`<div class="card"><div class="section-head"><h3>Stock Audit</h3></div><p class="notice">Audit 8 SKU dapat dikembangkan di sini. V9.1 menyimpan struktur visit/outlet terlebih dahulu.</p><div class="grid grid-3">${outs.slice(0,6).map(o=>`<div class="card" style="box-shadow:none"><b>${esc(o.name||o.outletName)}</b><small style="display:block;color:var(--muted);margin:5px 0 12px">${esc(o.address||'-')}</small><button class="btn primary" onclick="openStock('${o.id}')">Input Stock</button></div>`).join('')||'<div class="empty">Belum ada outlet.</div>'}</div></div>`;
}
window.openStock=(id)=>openModal(`<h3>Stock Audit</h3><p class="notice">Outlet: <b>${esc(id)}</b></p><div class="form-grid">${['Delta Food Tuna','Delta Food Tongkol','Delta Food Kaleng','Etira Mushroom','Etira Sliced Mushroom','Etira Kaldu Jamur','Etira Jamur RTE','Breaded Mushroom'].map((s,i)=>`<div><label>${s}</label><input class="form-control stock-input" data-sku="${i}" type="number" min="0" placeholder="Qty"></div>`).join('')}</div><button class="btn primary" style="margin-top:15px;width:100%" onclick="saveStock('${id}')">Simpan Audit</button>`);
window.saveStock=async(outletId)=>{
 const rows=[...document.querySelectorAll('.stock-input')].map(x=>({sku:x.dataset.sku,qty:Number(x.value||0)}));
 await db.collection('StockAudits').add({outletId,smdId:profile.smdId||'',smdName:profile.name||profile.email,date:todayISO(),items:rows,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
 closeModal();toast('Stock audit tersimpan.','success');
};

async function pageIssues(){
 const issues=(await getDocs('Issues',200)).filter(x=>profile.role==='smd'?x.smdId===profile.smdId:true);
 $('page').innerHTML=`<div class="section-head"><h3>Issue & Action</h3><button class="btn primary" onclick="openIssue()">+ Catat Issue</button></div><div class="table-wrap"><table class="table"><thead><tr><th>Tanggal</th><th>Outlet</th><th>Issue</th><th>Priority</th><th>Status</th></tr></thead><tbody>${issues.map(x=>`<tr><td>${fmtDate(x.createdAt?.toDate?.()||x.createdAt)}</td><td>${esc(x.outletName||x.outletId)}</td><td>${esc(x.issue)}</td><td>${statusBadge(x.priority||'normal')}</td><td>${statusBadge(x.status||'open')}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">Belum ada issue.</td></tr>'}</tbody></table></div>`;
}
window.openIssue=()=>openModal(`<h3>Catat Issue Lapangan</h3><label>Outlet</label><input id="issueOutlet" class="form-control" placeholder="Nama outlet"><label>Issue</label><textarea id="issueText" class="form-control" rows="4" placeholder="Jelaskan masalah…"></textarea><label>Priority</label><select id="issuePriority" class="form-control"><option>normal</option><option>high</option><option>critical</option></select><button class="btn primary" style="margin-top:15px;width:100%" onclick="saveIssue()">Simpan</button>`);
window.saveIssue=async()=>{const outlet=$('issueOutlet').value.trim(),issue=$('issueText').value.trim(),priority=$('issuePriority').value;if(!outlet||!issue)return toast('Outlet dan issue wajib diisi.','warn');await db.collection('Issues').add({outletName:outlet,issue,priority,status:'open',smdId:profile.smdId||'',smdName:profile.name||profile.email,createdAt:firebase.firestore.FieldValue.serverTimestamp()});closeModal();toast('Issue tersimpan.','success');renderPage()};

async function pageMyKPI(){
 const vs=await getVisits(500); const completed=countBy(vs,'status','completed'); const rate=vs.length?Math.round(completed/vs.length*100):0;
 $('page').innerHTML=`<div class="grid"><div class="card"><div class="metric-label">VISIT</div><div class="metric-value">${vs.length}</div></div><div class="card"><div class="metric-label">COMPLETION</div><div class="metric-value">${rate}%</div><div class="kpi-bar" style="margin-top:10px"><span style="width:${rate}%"></span></div></div><div class="card"><div class="metric-label">AVG DURASI</div><div class="metric-value">${avgDuration(vs)}m</div></div><div class="card"><div class="metric-label">CHECKOUT EARLY</div><div class="metric-value">${vs.filter(v=>v.checkoutApproved).length}</div></div></div><div class="section-head"><h3>Catatan KPI</h3></div><div class="card"><p class="notice">Gunakan completion rate, kepatuhan minimum 15 menit, kualitas foto before/after, stock audit dan issue closure sebagai dasar KPI merchandising.</p></div>`;
}

function openModal(html){$('modalBody').innerHTML=html;$('modal').classList.remove('hidden')}
function closeModal(){$('modal').classList.add('hidden');$('modalBody').innerHTML=''}
$('closeModal').onclick=closeModal;$('modal').onclick=e=>{if(e.target.id==='modal')closeModal()};

$('loginForm').onsubmit=async e=>{
 e.preventDefault();setAuthError('');
 const email=$('loginEmail').value.trim().toLowerCase(),pass=$('loginPassword').value;
 if(!auth)return setAuthError('Firebase belum siap. Periksa firebase-config.js.');
 try{await auth.signInWithEmailAndPassword(email,pass)}
 catch(err){setAuthError(friendlyFirebaseError(err))}
};
$('forgotBtn').onclick=async()=>{
 const email=$('loginEmail').value.trim().toLowerCase();
 if(!email)return setAuthError('Isi email terlebih dahulu, lalu klik Lupa password.');
 try{
  await auth.sendPasswordResetEmail(email,{url:location.href,handleCodeInApp:false});
  setAuthError('Email reset password sudah diminta. Cek Inbox, Spam, Promotions, dan Social. Jika tetap tidak masuk, cek Firebase Authentication → Templates → Password reset dan Authorized domains.');
  toast('Permintaan reset password dikirim.','success');
 }catch(e){setAuthError(friendlyFirebaseError(e))}
};
$('togglePassword').onclick=()=>{$('loginPassword').type=$('loginPassword').type==='password'?'text':'password';$('togglePassword').textContent=$('loginPassword').type==='password'?'Lihat':'Sembunyikan'};
$('logoutBtn').onclick=()=>auth.signOut();
$('menuBtn').onclick=()=>{ $('sidebar').classList.toggle('open'); };

initFirebase();
