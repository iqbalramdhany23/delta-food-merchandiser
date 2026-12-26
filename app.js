import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc,
  query, where, orderBy, limit, onSnapshot, serverTimestamp, Timestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";
import { DFD_FIREBASE_CONFIG } from "./firebase-config.js";

const app = initializeApp(DFD_FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

let currentUser = null;
let profile = null;
let activePage = "dashboard";
let unsubscribeVisits = null;
let unsubscribeRequests = null;
let currentVisit = null;
let allOutlets = [];
let allUsers = [];
let searchTerm = "";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const escapeHtml = (v="") => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate = (d) => d ? new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short"}).format(d instanceof Date?d:(d.toDate?d.toDate():new Date(d))) : "—";
const fmtTime = (d) => d ? new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(d instanceof Date?d:(d.toDate?d.toDate():new Date(d))) : "—";
const todayKey = () => new Date().toISOString().slice(0,10);
const minutesSince = (d) => d ? Math.max(0,Math.floor((Date.now()-(d instanceof Date?d.getTime():d.toDate().getTime()))/60000)) : 0;
function toast(msg, kind="info"){const t=$("#toast");t.textContent=msg;t.className="toast show";setTimeout(()=>t.className="toast",2800)}
function setError(msg){$("#loginError").textContent=msg;$("#loginError").classList.toggle("hidden",!msg)}
function iconFor(page){return ({dashboard:"⌂",visits:"◉",outlets:"▣",route:"➤",approvals:"✓",productivity:"◷",stock:"▤",issues:"⚑",kpi:"★",master:"⚙"})[page]||"•"}

window.addEventListener("beforeunload",()=>{ if(unsubscribeVisits) unsubscribeVisits(); if(unsubscribeRequests) unsubscribeRequests(); });

$("#collapseBtn").onclick=()=>$("#sidebar").classList.toggle("collapsed");
$("#mobileMenuBtn").onclick=()=>$("#sidebar").classList.toggle("open");
$("#logoutBtn").onclick=()=>signOut(auth);

function navItems(){
  const manager = ["dashboard","visits","outlets","route","approvals","productivity","issues","kpi","master"];
  const smd = ["dashboard","visits","outlets","route","stock","issues","kpi"];
  return profile?.role==="smd"?smd:manager;
}
function renderNav(){
  $("#navMenu").innerHTML = navItems().map(p=>`<button class="nav-item ${activePage===p?"active":""}" data-page="${p}"><span class="nav-icon">${iconFor(p)}</span><span>${({
    dashboard:"Control Tower",visits:"Visit Execution",outlets:"Outlet Saya",route:"Route Optimizer",
    approvals:"Approval Checkout",productivity:"Productivity",stock:"Stock Audit",issues:"Issue & Action",kpi:"KPI Saya",master:"Master Data"
  })[p]}</span></button>`).join("");
  $$("#navMenu .nav-item").forEach(b=>b.onclick=()=>{activePage=b.dataset.page; if(innerWidth<=720)$("#sidebar").classList.remove("open"); render();});
}
async function loadProfile(user){
  const snap = await getDoc(doc(db,"Users",user.uid));
  if(!snap.exists()) throw new Error("Profil Firebase belum dibuat untuk akun ini. Buat dokumen Users dengan Document ID = UID Authentication.");
  const d=snap.data();
  if(d.status!=="active") throw new Error("Akun Anda tidak aktif.");
  return {uid:user.uid,...d};
}
async function loadOutlets(){
  if(profile.role==="smd"){
    const q=query(collection(db,"Outlets"),where("smdId","==",profile.smdId));
    const snap=await getDocs(q); allOutlets=snap.docs.map(x=>({id:x.id,...x.data()}));
  } else {
    const snap=await getDocs(collection(db,"Outlets")); allOutlets=snap.docs.map(x=>({id:x.id,...x.data()}));
  }
}
async function loadUsers(){
  if(profile.role==="smd") return;
  const snap=await getDocs(collection(db,"Users")); allUsers=snap.docs.map(x=>({id:x.id,...x.data()}));
}
function header(title,sub,actions=""){
  $("#pageSection").textContent=title;$("#pageTitle").textContent=title;
  return `<div class="page-head"><div><h3>${title}</h3><div class="muted">${sub||""}</div></div><div class="actions">${actions}</div></div>`;
}
function statusBadge(status){
  const map={active:["green","Aktif"],completed:["green","Selesai"],checked_in:["blue","Sedang Visit"],pending:["gold","Menunggu Approval"],approved:["green","Disetujui"],rejected:["red","Ditolak"],cancelled:["red","Dibatalkan"]};
  const [c,t]=map[status]||["",""+status]; return `<span class="badge ${c}">${t}</span>`;
}
function distanceKm(a,b){if(!a||!b)return Infinity;const R=6371,rad=x=>x*Math.PI/180;const dLat=rad(b.lat-a.lat),dLon=rad(b.lng-a.lng);const q=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.sqrt(q))}
function getLocation(){
  return new Promise((resolve,reject)=>{
    if(!navigator.geolocation)return reject(new Error("Browser tidak mendukung GPS."));
    navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy}),e=>reject(new Error("GPS gagal: "+e.message)),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  });
}
async function uploadPhoto(file, visitId, label){
  if(!file) return "";
  const ext=(file.name.split(".").pop()||"jpg").toLowerCase();
  const path=`visit-photos/${currentUser.uid}/${visitId}/${label}-${Date.now()}.${ext}`;
  const r=ref(storage,path); await uploadBytes(r,file,{contentType:file.type||"image/jpeg"}); return await getDownloadURL(r);
}

async function getTodayVisits(){
  const q=query(collection(db,"Visits"),where("dateKey","==",todayKey()),limit(100));
  const snap=await getDocs(q); return snap.docs.map(x=>({id:x.id,...x.data()}));
}
function subscribeLive(){
  if(unsubscribeVisits)unsubscribeVisits();
  if(unsubscribeRequests)unsubscribeRequests();
  if(profile.role==="smd") return;
  const q=query(collection(db,"Visits"),where("dateKey","==",todayKey()),limit(100));
  unsubscribeVisits=onSnapshot(q,()=>{if(activePage==="dashboard"||activePage==="visits"||activePage==="productivity")render();});
  const rq=query(collection(db,"CheckoutRequests"),where("status","==","pending"),limit(100));
  unsubscribeRequests=onSnapshot(rq,()=>{if(activePage==="dashboard"||activePage==="approvals")render();});
}

async function render(){
  renderNav();
  $("#sideName").textContent=profile.name||"User";$("#topName").textContent=profile.name||"User";
  $("#sideRole").textContent=profile.role;$("#topRole").textContent=profile.role;
  $("#avatar").textContent=(profile.name||"DF").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
  if(activePage==="dashboard")return renderDashboard();
  if(activePage==="visits")return renderVisits();
  if(activePage==="outlets")return renderOutlets();
  if(activePage==="route")return renderRoute();
  if(activePage==="approvals")return renderApprovals();
  if(activePage==="productivity")return renderProductivity();
  if(activePage==="stock")return renderStock();
  if(activePage==="issues")return renderIssues();
  if(activePage==="kpi")return renderKpi();
  if(activePage==="master")return renderMaster();
}

async function renderDashboard(){
  const visits=await getTodayVisits();
  const active=visits.filter(v=>v.status==="checked_in");
  const done=visits.filter(v=>v.status==="completed");
  const pending=profile.role==="smd"?[]:await getDocs(query(collection(db,"CheckoutRequests"),where("status","==","pending"),limit(100))).then(s=>s.docs);
  if(profile.role==="smd"){
    const activeVisit=visits.find(v=>v.smdUid===currentUser.uid&&v.status==="checked_in");
    currentVisit=activeVisit||null;
    $("#page").innerHTML=header("My Day",`Selamat datang, ${escapeHtml(profile.name)}. Fokus pada eksekusi outlet hari ini.`)+`
      <div class="kpi-grid">
        <div class="kpi accent"><div class="label">Outlet Assigned</div><div class="value">${allOutlets.length}</div><div class="hint">Outlet milik Anda</div></div>
        <div class="kpi"><div class="label">Visit Hari Ini</div><div class="value">${visits.filter(v=>v.smdUid===currentUser.uid).length}</div><div class="hint">Aktivitas tercatat</div></div>
        <div class="kpi"><div class="label">Selesai</div><div class="value">${done.filter(v=>v.smdUid===currentUser.uid).length}</div><div class="hint">Checkout selesai</div></div>
        <div class="kpi"><div class="label">Status</div><div class="value">${activeVisit?"ON":"READY"}</div><div class="hint">${activeVisit?"Sedang visit":"Siap kunjungan"}</div></div>
      </div>
      ${activeVisit?visitExecutionCard(activeVisit):`
      <div class="grid-2">
        <div class="panel"><h4>Outlet berikutnya</h4>${outletListForSmd().slice(0,5).map(outletMini).join("")||`<div class="empty">Belum ada outlet yang di-assign.</div>`}</div>
        <div class="panel"><h4>Checklist hari ini</h4>
          <div class="stat-line"><span>GPS siap</span><b class="badge green">ON</b></div>
          <div class="stat-line"><span>Foto before / after</span><b>Wajib</b></div>
          <div class="stat-line"><span>Minimum visit</span><b>15 menit</b></div>
          <div class="section-note">Checkout sebelum 15 menit akan masuk ke Approval Manager/Admin.</div>
        </div>
      </div>`}`;
    bindVisitActions();
  } else {
    $("#page").innerHTML=header("Control Tower","Realtime monitoring seluruh aktivitas merchandising.",`<button class="btn btn-soft" id="refreshBtn">↻ Refresh</button>`)+`
      <div class="kpi-grid">
        <div class="kpi accent"><div class="label">Outlet</div><div class="value">${allOutlets.length}</div><div class="hint">Master outlet aktif</div></div>
        <div class="kpi"><div class="label">SMD Aktif Visit</div><div class="value">${active.length}</div><div class="hint">Realtime hari ini</div></div>
        <div class="kpi"><div class="label">Visit Selesai</div><div class="value">${done.length}</div><div class="hint">Hari ini</div></div>
        <div class="kpi"><div class="label">Approval Pending</div><div class="value">${pending.length}</div><div class="hint">Butuh tindakan</div></div>
      </div>
      <div class="grid-2">
        <div class="panel"><div class="panel-head"><h4>Live Visit</h4><span class="badge green">Realtime</span></div>
          ${active.length?`<div class="table-wrap"><table class="table"><thead><tr><th>SMD</th><th>Outlet</th><th>Check-in</th><th>Durasi</th><th>Status</th></tr></thead><tbody>${active.map(v=>`<tr><td><b>${escapeHtml(v.smdName||v.smdUid)}</b></td><td>${escapeHtml(v.outletName||v.outletId)}</td><td>${fmtTime(v.checkInAt)}</td><td>${minutesSince(v.checkInAt)} min</td><td>${statusBadge(v.status)}</td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">Belum ada SMD yang sedang visit.</div>`}
        </div>
        <div class="panel"><div class="panel-head"><h4>Quick Actions</h4></div>
          <div class="grid-3" style="grid-template-columns:1fr 1fr">
            <button class="btn btn-soft" data-goto="approvals">Approval</button>
            <button class="btn btn-soft" data-goto="productivity">Productivity</button>
            <button class="btn btn-soft" data-goto="route">Route</button>
            <button class="btn btn-soft" data-goto="master">Master Data</button>
          </div>
        </div>
      </div>`;
    $("#refreshBtn").onclick=render;$$("#page [data-goto]").forEach(b=>b.onclick=()=>{activePage=b.dataset.goto;render()});
  }
}
function outletMini(o){return `<div class="route-item"><div class="route-no">•</div><div class="grow"><b>${escapeHtml(o.name)}</b><small>${escapeHtml(o.address||o.city||"")}</small></div><button class="btn btn-primary" data-start="${o.id}">Visit</button></div>`}
function outletListForSmd(){return allOutlets.filter(o=>o.status!=="inactive")}
function visitExecutionCard(v){
  const mins=minutesSince(v.checkInAt);const pct=Math.min(100,Math.round(mins/15*100));
  return `<div class="visit-card">
    <div class="eyebrow">CURRENT VISIT</div><h3>${escapeHtml(v.outletName)}</h3><div>${escapeHtml(v.address||"")}</div>
    <div class="visit-stat"><div><span>CHECK-IN</span><b>${fmtTime(v.checkInAt)}</b></div><div><span>DURASI</span><b>${mins} min</b></div><div><span>MINIMUM</span><b>${mins>=15?"READY":"15 min"}</b></div></div>
    <div style="margin-top:16px"><div class="progress"><i style="width:${pct}%"></i></div><small style="display:block;margin-top:7px;color:#c9d5e5">${mins<15?`Checkout normal tersedia dalam ${15-mins} menit.`:"Minimum visit tercapai. Anda dapat checkout."}</small></div>
    <div class="actions" style="margin-top:18px">
      <button class="btn btn-gold" data-photo="before">Foto Before</button>
      <button class="btn btn-soft" data-photo="after">Foto After</button>
      <button class="btn btn-danger" id="checkoutBtn">${mins>=15?"Checkout":"Request Early Checkout"}</button>
    </div>
  </div>`;
}
function bindVisitActions(){
  $$("#page [data-start]").forEach(b=>b.onclick=()=>openCheckinModal(b.dataset.start));
  $$("#page [data-photo]").forEach(b=>b.onclick=()=>openPhotoModal(b.dataset.photo));
  const cb=$("#checkoutBtn");if(cb)cb.onclick=()=>openCheckoutModal();
}

async function renderVisits(){
  const visits=await getTodayVisits();
  let mine=profile.role==="smd"?visits.filter(v=>v.smdUid===currentUser.uid):visits;
  $("#page").innerHTML=header("Visit Execution",profile.role==="smd"?"Riwayat dan aktivitas visit Anda.":"Semua visit hari ini.",`<button class="btn btn-soft" id="reloadVisits">↻ Refresh</button>`)+`
    <div class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>Waktu</th><th>SMD</th><th>Outlet</th><th>Check-in</th><th>Checkout</th><th>Durasi</th><th>Status</th></tr></thead><tbody>
    ${mine.sort((a,b)=>(b.checkInAt?.seconds||0)-(a.checkInAt?.seconds||0)).map(v=>`<tr><td>${escapeHtml(v.dateKey||"")}</td><td>${escapeHtml(v.smdName||"")}</td><td><b>${escapeHtml(v.outletName||"")}</b><br><small>${escapeHtml(v.outletId||"")}</small></td><td>${fmtTime(v.checkInAt)}</td><td>${fmtTime(v.checkOutAt)}</td><td>${v.durationMinutes??"—"} min</td><td>${statusBadge(v.status)}</td></tr>`).join("")||`<tr><td colspan="7"><div class="empty">Belum ada visit.</div></td></tr>`}
    </tbody></table></div></div>`;
  $("#reloadVisits").onclick=render;
}

async function renderOutlets(){
  $("#page").innerHTML=header("Outlet Saya",profile.role==="smd"?"Hanya outlet yang di-assign ke SMD ini.":"Master seluruh outlet.",`<button class="btn btn-soft" id="newOutlet">+ Outlet</button>`)+`
    <div class="search-row"><input id="outletSearch" placeholder="Cari outlet, kota, SMD..." value="${escapeHtml(searchTerm)}"></div>
    <div id="outletGrid" class="outlet-grid"></div>`;
  drawOutlets();$("#outletSearch").oninput=e=>{searchTerm=e.target.value;drawOutlets()};$("#newOutlet").onclick=()=>openOutletModal();
}
function drawOutlets(){
  const term=searchTerm.toLowerCase();const arr=allOutlets.filter(o=>`${o.name} ${o.city} ${o.address} ${o.smdId}`.toLowerCase().includes(term));
  $("#outletGrid").innerHTML=arr.map(o=>`<div class="outlet-card"><div style="display:flex;justify-content:space-between;gap:8px"><div><h4>${escapeHtml(o.name)}</h4><div class="outlet-meta">${escapeHtml(o.address||"")}<br>${escapeHtml(o.city||"")}</div></div>${statusBadge(o.status||"active")}</div>
    <div class="outlet-meta" style="margin-top:10px">PIC SMD: <b>${escapeHtml(o.smdId||"—")}</b><br>Koordinat: ${o.latitude??"—"}, ${o.longitude??"—"}</div>
    <div class="row">${profile.role!=="smd"?`<button class="btn btn-soft" data-edit-outlet="${o.id}">Edit</button>`:""}<button class="btn btn-primary" data-start="${o.id}">Visit</button></div></div>`).join("")||`<div class="empty">Outlet tidak ditemukan.</div>`;
  $$("#outletGrid [data-start]").forEach(b=>b.onclick=()=>openCheckinModal(b.dataset.start));
  $$("#outletGrid [data-edit-outlet]").forEach(b=>b.onclick=()=>openOutletModal(b.dataset.editOutlet));
}

async function renderRoute(){
  $("#page").innerHTML=header("Route Optimizer","Susun urutan kunjungan berdasarkan jarak untuk mengurangi travel time.",`<button class="btn btn-gold" id="optimizeBtn">⚡ Optimize Route</button>`)+`
    <div class="grid-2"><div class="panel"><h4>Outlet yang akan dikunjungi</h4><div id="routeCandidates">${outletListForSmd().map((o,i)=>`<label style="display:flex;align-items:center;grid-template-columns:auto 1fr;gap:10px"><input type="checkbox" data-route-check value="${o.id}" ${i<5?"checked":""}><span><b>${escapeHtml(o.name)}</b><small style="display:block;color:var(--muted)">${escapeHtml(o.city||o.address||"")}</small></span></label>`).join("")}</div></div>
    <div class="panel"><h4>Rekomendasi Urutan</h4><div id="routeResult" class="empty">Klik Optimize Route. Browser akan meminta akses GPS.</div></div></div>`;
  $("#optimizeBtn").onclick=optimizeRoute;
}
async function optimizeRoute(){
  const ids=$$("[data-route-check]:checked").map(x=>x.value);const points=allOutlets.filter(o=>ids.includes(o.id)&&o.latitude&&o.longitude);
  if(!points.length){toast("Pilih outlet dengan koordinat GPS.");return}
  try{
    const loc=await getLocation();let cur={lat:loc.lat,lng:loc.lng}, remaining=[...points], ordered=[];
    while(remaining.length){remaining.sort((a,b)=>distanceKm(cur,{lat:+a.latitude,lng:+a.longitude})-distanceKm(cur,{lat:+b.latitude,lng:+b.longitude}));const next=remaining.shift();ordered.push({...next,distance:distanceKm(cur,{lat:+next.latitude,lng:+next.longitude})});cur={lat:+next.latitude,lng:+next.longitude}}
    $("#routeResult").innerHTML=`<div class="route-list">${ordered.map((o,i)=>`<div class="route-item"><div class="route-no">${i+1}</div><div class="grow"><b>${escapeHtml(o.name)}</b><small>${o.distance.toFixed(1)} km dari titik sebelumnya</small></div></div>`).join("")}</div>
      <button class="btn btn-primary" id="saveRoute" style="width:100%;margin-top:12px">Simpan Route Hari Ini</button>`;
    $("#saveRoute").onclick=async()=>{await setDoc(doc(db,"Routes",`${profile.smdId||profile.uid}_${todayKey()}`),{dateKey:todayKey(),smdId:profile.smdId||"",smdUid:currentUser.uid,stops:ordered.map(x=>x.id),createdAt:serverTimestamp(),updatedAt:serverTimestamp()},{merge:true});toast("Route tersimpan di Firebase.")};
  }catch(e){toast(e.message,"error")}
}

async function renderApprovals(){
  const snap=await getDocs(query(collection(db,"CheckoutRequests"),where("status","==","pending"),limit(100)));
  const rows=snap.docs.map(x=>({id:x.id,...x.data()}));
  $("#page").innerHTML=header("Approval Checkout","Manager/Admin menyetujui atau menolak checkout sebelum 15 menit.")+`
    <div class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>SMD</th><th>Outlet</th><th>Check-in</th><th>Durasi</th><th>Alasan</th><th>Aksi</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td><b>${escapeHtml(r.smdName||r.smdId||"")}</b></td><td>${escapeHtml(r.outletName||"")}</td><td>${fmtTime(r.checkInAt)}</td><td>${minutesSince(r.checkInAt)} min</td><td>${escapeHtml(r.reason||"—")}</td><td><div class="actions"><button class="btn btn-success" data-approve="${r.id}">Approve</button><button class="btn btn-danger" data-reject="${r.id}">Reject</button></div></td></tr>`).join("")||`<tr><td colspan="6"><div class="empty">Tidak ada request pending.</div></td></tr>`}
    </tbody></table></div></div>`;
  $$("#page [data-approve]").forEach(b=>b.onclick=()=>processApproval(b.dataset.approve,"approved"));
  $$("#page [data-reject]").forEach(b=>b.onclick=()=>processApproval(b.dataset.reject,"rejected"));
}
async function processApproval(id,status){
  const ref=doc(db,"CheckoutRequests",id);const snap=await getDoc(ref);if(!snap.exists())return;const r=snap.data();
  await updateDoc(ref,{status,approvedBy:currentUser.uid,approvedByName:profile.name,approvedAt:serverTimestamp()});
  if(status==="approved") await updateDoc(doc(db,"Visits",r.visitId),{earlyCheckoutApproved:true,earlyCheckoutStatus:"approved"});
  toast(status==="approved"?"Checkout disetujui.":"Request ditolak.");
  render();
}

async function renderProductivity(){
  const visits=await getTodayVisits();const rows=visits.filter(v=>v.checkInAt);
  const avg=rows.length?Math.round(rows.reduce((s,v)=>s+(v.durationMinutes||minutesSince(v.checkInAt)),0)/rows.length):0;
  $("#page").innerHTML=header("Productivity","Pantau durasi visit dan efektivitas tim hari ini.")+`
    <div class="kpi-grid"><div class="kpi accent"><div class="label">Visit</div><div class="value">${rows.length}</div></div><div class="kpi"><div class="label">Avg Durasi</div><div class="value">${avg}m</div></div><div class="kpi"><div class="label">Completed</div><div class="value">${rows.filter(v=>v.status==="completed").length}</div></div><div class="kpi"><div class="label">Sedang Visit</div><div class="value">${rows.filter(v=>v.status==="checked_in").length}</div></div></div>
    <div class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>SMD</th><th>Outlet</th><th>Check-in</th><th>Check-out</th><th>Durasi</th><th>Produktivitas</th></tr></thead><tbody>${rows.map(v=>{const d=v.durationMinutes??minutesSince(v.checkInAt);const score=d>=15&&d<=45?"Optimal":d<15?"Terlalu Singkat":"Review";return `<tr><td>${escapeHtml(v.smdName||v.smdId||"")}</td><td>${escapeHtml(v.outletName||"")}</td><td>${fmtTime(v.checkInAt)}</td><td>${fmtTime(v.checkOutAt)}</td><td>${d} min</td><td>${score==="Optimal"?'<span class="badge green">Optimal</span>':score==="Review"?'<span class="badge gold">Review</span>':'<span class="badge red">Singkat</span>'}</td></tr>`}).join("")||`<tr><td colspan="6"><div class="empty">Belum ada data.</div></td></tr>`}</tbody></table></div></div>`;
}

async function renderStock(){
  const products=["Delta Food Tuna","Delta Food Tongkol RTE","Etira Tuna","Etira Jamur Utuh","Etira Jamur Iris","Etira Kaldu Jamur","Etira Jamur RTE","Breaded Mushroom"];
  const active=currentVisit;
  $("#page").innerHTML=header("Stock Audit","Input stok display, gudang, total, dan action plan PO.",active?`<span class="badge blue">${escapeHtml(active.outletName)}</span>`:"")+`
    <div class="panel">${active?`<div class="section-note" style="margin-bottom:14px">Visit aktif: <b>${escapeHtml(active.outletName)}</b>. Data stock akan tersimpan ke Visit.</div>`:"<div class='section-note'>Mulai visit dari menu Outlet Saya agar stock audit terkunci ke outlet.</div>"}
    <div class="table-wrap"><table class="table"><thead><tr><th>SKU</th><th>Display</th><th>Gudang</th><th>Total</th><th>Action Plan / PO</th></tr></thead><tbody>${products.map((p,i)=>`<tr><td><b>${p}</b></td><td><input type="number" min="0" data-stock-display="${i}" value="0"></td><td><input type="number" min="0" data-stock-gudang="${i}" value="0"></td><td><b id="total-${i}">0</b></td><td><input data-stock-action="${i}" placeholder="Contoh: Follow up PO"></td></tr>`).join("")}</tbody></table></div>
    <button class="btn btn-primary" id="saveStock" ${active?"":"disabled"} style="margin-top:14px">Simpan Stock Audit</button></div>`;
  $$("[data-stock-display],[data-stock-gudang]").forEach(inp=>inp.oninput=()=>{const i=inp.dataset.stockDisplay??inp.dataset.stockGudang;$("#total-"+i).textContent=(+document.querySelector(`[data-stock-display="${i}"]`).value||0)+(+document.querySelector(`[data-stock-gudang="${i}"]`).value||0)});
  $("#saveStock").onclick=saveStock;
}
async function saveStock(){
  if(!currentVisit)return;
  const products=["Delta Food Tuna","Delta Food Tongkol RTE","Etira Tuna","Etira Jamur Utuh","Etira Jamur Iris","Etira Kaldu Jamur","Etira Jamur RTE","Breaded Mushroom"];
  const rows=products.map((p,i)=>({sku:p,display:+document.querySelector(`[data-stock-display="${i}"]`).value||0,gudang:+document.querySelector(`[data-stock-gudang="${i}"]`).value||0,total:(+document.querySelector(`[data-stock-display="${i}"]`).value||0)+(+document.querySelector(`[data-stock-gudang="${i}"]`).value||0),action:document.querySelector(`[data-stock-action="${i}"]`).value||""}));
  await addDoc(collection(db,"StockAudits"),{visitId:currentVisit.id,outletId:currentVisit.outletId,outletName:currentVisit.outletName,smdUid:currentUser.uid,smdId:profile.smdId||"",dateKey:todayKey(),rows,createdAt:serverTimestamp()});
  toast("Stock audit tersimpan.");activePage="visits";render();
}

async function renderIssues(){
  $("#page").innerHTML=header("Issue & Action","Catat masalah outlet dan tindak lanjut.")+`
    <div class="grid-2"><div class="panel"><h4>Input Issue</h4><form id="issueForm"><label>Outlet<select id="issueOutlet" required><option value="">Pilih outlet</option>${allOutlets.map(o=>`<option value="${o.id}">${escapeHtml(o.name)}</option>`).join("")}</select></label><label>Issue<textarea id="issueText" rows="4" placeholder="Contoh: PO belum terbit, display kurang, competitor promo..." required></textarea></label><label>Action Plan<textarea id="issueAction" rows="3" placeholder="Rencana tindak lanjut"></textarea></label><button class="btn btn-primary" type="submit">Simpan Issue</button></form></div>
    <div class="panel"><h4>Issue Terbaru</h4><div id="issueList">Memuat…</div></div></div>`;
  $("#issueForm").onsubmit=async e=>{e.preventDefault();const oid=$("#issueOutlet").value,o=allOutlets.find(x=>x.id===oid);await addDoc(collection(db,"Issues"),{outletId:oid,outletName:o?.name||"",smdId:profile.smdId||"",smdUid:currentUser.uid,issue:$("#issueText").value,actionPlan:$("#issueAction").value,status:"open",createdAt:serverTimestamp(),dateKey:todayKey()});toast("Issue tersimpan.");e.target.reset();loadIssues()};
  loadIssues();
}
async function loadIssues(){
  const q=profile.role==="smd"?query(collection(db,"Issues"),where("smdUid","==",currentUser.uid),limit(30)):query(collection(db,"Issues"),limit(50));
  const snap=await getDocs(q);const rows=snap.docs.map(x=>({id:x.id,...x.data()}));
  $("#issueList").innerHTML=rows.map(r=>`<div class="stat-line"><div><b>${escapeHtml(r.outletName)}</b><br><small>${escapeHtml(r.issue)}</small><br><span class="badge ${r.status==="open"?"gold":"green"}">${r.status}</span></div><button class="btn btn-soft" data-close-issue="${r.id}">Close</button></div>`).join("")||`<div class="empty">Belum ada issue.</div>`;
  $$("#issueList [data-close-issue]").forEach(b=>b.onclick=async()=>{await updateDoc(doc(db,"Issues",b.dataset.closeIssue),{status:"closed",closedAt:serverTimestamp(),closedBy:currentUser.uid});loadIssues()});
}

async function renderKpi(){
  const visits=await getTodayVisits();const mine=visits.filter(v=>profile.role==="smd"?v.smdUid===currentUser.uid:true);const completed=mine.filter(v=>v.status==="completed");const avg=completed.length?Math.round(completed.reduce((s,v)=>s+(v.durationMinutes||0),0)/completed.length):0;
  $("#page").innerHTML=header(profile.role==="smd"?"KPI Saya":"KPI Merchandising","Scorecard operasional berdasarkan data Firebase.")+`
    <div class="kpi-grid"><div class="kpi accent"><div class="label">Visit Completed</div><div class="value">${completed.length}</div><div class="hint">Hari ini</div></div><div class="kpi"><div class="label">Avg Visit</div><div class="value">${avg}m</div><div class="hint">Target ≥15m</div></div><div class="kpi"><div class="label">Outlet Assigned</div><div class="value">${profile.role==="smd"?allOutlets.length:allOutlets.length}</div></div><div class="kpi"><div class="label">Compliance</div><div class="value">${completed.length?Math.round(completed.filter(v=>v.beforePhotoUrl&&v.afterPhotoUrl).length/completed.length*100):0}%</div><div class="hint">Foto before + after</div></div></div>
    <div class="panel"><h4>Komponen KPI</h4><div class="stat-line"><span>Kehadiran & check-in</span><b>Operational</b></div><div class="stat-line"><span>Kepatuhan SOP visit</span><b>GPS + Foto</b></div><div class="stat-line"><span>Minimum visit</span><b>15 menit</b></div><div class="stat-line"><span>Laporan issue & stock</span><b>Realtime</b></div></div>`;
}

async function renderMaster(){
  if(profile.role==="smd"){activePage="dashboard";return renderDashboard()}
  $("#page").innerHTML=header("Master Data","Kelola outlet dan manpower Firebase.")+`
    <div class="grid-2"><div class="panel"><div class="panel-head"><h4>Manpower</h4><span class="badge blue">${allUsers.length} user</span></div><div class="table-wrap"><table class="table"><thead><tr><th>Nama</th><th>Role</th><th>SMD ID</th><th>Status</th></tr></thead><tbody>${allUsers.map(u=>`<tr><td><b>${escapeHtml(u.name||"—")}</b><br><small>${escapeHtml(u.email||"")}</small></td><td>${escapeHtml(u.role||"")}</td><td>${escapeHtml(u.smdId||"—")}</td><td>${statusBadge(u.status||"")}</td></tr>`).join("")}</tbody></table></div></div>
    <div class="panel"><div class="panel-head"><h4>Outlet Summary</h4><span class="badge gold">${allOutlets.length} outlet</span></div>${Object.entries(allOutlets.reduce((a,o)=>{a[o.smdId||"Unassigned"]=(a[o.smdId||"Unassigned"]||0)+1;return a},{})).map(([k,v])=>`<div class="stat-line"><span>${escapeHtml(k)}</span><b>${v}</b></div>`).join("")||`<div class="empty">Belum ada outlet.</div>`}</div></div>`;
}

function openModal(html){$("#modalRoot").innerHTML=`<div class="modal-backdrop" id="modalBackdrop"><div class="modal">${html}</div></div>`;$("#modalBackdrop").onclick=e=>{if(e.target.id==="modalBackdrop")closeModal()}}
function closeModal(){$("#modalRoot").innerHTML=""}

function openCheckinModal(outletId){
  const o=allOutlets.find(x=>x.id===outletId);if(!o)return;
  if(currentVisit){toast("Masih ada visit aktif. Selesaikan dulu.");return}
  openModal(`<div class="modal-head"><div><h3>Check-in Outlet</h3><div class="muted">${escapeHtml(o.name)}</div></div><button class="close" onclick="closeModal()">×</button></div>
    <div class="section-note" style="margin-top:14px">Check-in akan mengambil GPS perangkat. Pastikan Anda berada di area outlet.</div>
    <label>Foto Before <input id="beforeFile" type="file" accept="image/*" capture="environment"></label>
    <div class="modal-actions"><button class="btn btn-soft" onclick="closeModal()">Batal</button><button class="btn btn-primary" id="confirmCheckin">Check-in + GPS</button></div>`);
  $("#confirmCheckin").onclick=async()=>{
    try{
      const loc=await getLocation();const visitRef=doc(collection(db,"Visits"));const file=$("#beforeFile").files[0];
      const base={dateKey:todayKey(),smdUid:currentUser.uid,smdId:profile.smdId||"",smdName:profile.name||"",outletId:o.id,outletName:o.name,address:o.address||"",status:"checked_in",checkInAt:serverTimestamp(),checkInLat:loc.lat,checkInLng:loc.lng,gpsAccuracy:loc.accuracy,createdAt:serverTimestamp()};
      await setDoc(visitRef,base);let url="";if(file){url=await uploadPhoto(file,visitRef.id,"before");await updateDoc(visitRef,{beforePhotoUrl:url})}
      currentVisit={id:visitRef.id,...base,checkInAt:new Date(),beforePhotoUrl:url};closeModal();toast("Check-in berhasil.");activePage="dashboard";render();
    }catch(e){toast(e.message)}
  };
}

function openPhotoModal(label){
  if(!currentVisit){toast("Belum ada visit aktif.");return}
  openModal(`<div class="modal-head"><div><h3>Foto ${label==="before"?"Before":"After"}</h3><div class="muted">${escapeHtml(currentVisit.outletName)}</div></div><button class="close" onclick="closeModal()">×</button></div>
    <label>Ambil foto <input id="photoFile" type="file" accept="image/*" capture="environment"></label><div class="modal-actions"><button class="btn btn-soft" onclick="closeModal()">Batal</button><button class="btn btn-primary" id="uploadPhotoBtn">Simpan Foto</button></div>`);
  $("#uploadPhotoBtn").onclick=async()=>{
    const f=$("#photoFile").files[0];if(!f){toast("Pilih/ambil foto terlebih dahulu.");return}
    try{const url=await uploadPhoto(f,currentVisit.id,label);await updateDoc(doc(db,"Visits",currentVisit.id),{[label==="before"?"beforePhotoUrl":"afterPhotoUrl"]:url,updatedAt:serverTimestamp()});currentVisit[label==="before"?"beforePhotoUrl":"afterPhotoUrl"]=url;closeModal();toast("Foto tersimpan.");render()}catch(e){toast(e.message)}
  };
}

function openCheckoutModal(){
  if(!currentVisit)return;
  const mins=minutesSince(currentVisit.checkInAt);
  if(mins>=15){completeCheckout(false);return}
  openModal(`<div class="modal-head"><div><h3>Request Early Checkout</h3><div class="muted">Durasi saat ini ${mins} menit</div></div><button class="close" onclick="closeModal()">×</button></div>
    <div class="section-note" style="margin-top:14px">Checkout normal membutuhkan minimum 15 menit. Karena durasi belum 15 menit, request akan dikirim ke Manager/Admin.</div>
    <label>Alasan wajib<textarea id="earlyReason" rows="4" placeholder="Tuliskan alasan yang jelas..." required></textarea></label>
    <div class="modal-actions"><button class="btn btn-soft" onclick="closeModal()">Batal</button><button class="btn btn-gold" id="sendEarly">Kirim Request</button></div>`);
  $("#sendEarly").onclick=async()=>{
    const reason=$("#earlyReason").value.trim();if(reason.length<5){toast("Alasan harus diisi.");return}
    await addDoc(collection(db,"CheckoutRequests"),{visitId:currentVisit.id,smdUid:currentUser.uid,smdId:profile.smdId||"",smdName:profile.name||"",outletId:currentVisit.outletId,outletName:currentVisit.outletName,checkInAt:currentVisit.checkInAt,reason,status:"pending",createdAt:serverTimestamp()});
    await updateDoc(doc(db,"Visits",currentVisit.id),{earlyCheckoutStatus:"pending"});
    closeModal();toast("Request dikirim. Tunggu approval Manager/Admin.");render();
  };
}
async function completeCheckout(approved){
  if(!currentVisit)return;
  const mins=minutesSince(currentVisit.checkInAt);
  if(mins<15&&!approved){openCheckoutModal();return}
  const after=currentVisit.afterPhotoUrl;
  if(!after){toast("Foto After wajib sebelum checkout.");return}
  await updateDoc(doc(db,"Visits",currentVisit.id),{status:"completed",checkOutAt:serverTimestamp(),durationMinutes:mins,updatedAt:serverTimestamp()});
  toast("Checkout berhasil.");currentVisit=null;activePage="dashboard";render();
}

window.closeModal=closeModal;

function openForgotPasswordModal(){
  const currentEmail = $("#emailInput")?.value.trim().toLowerCase() || "";
  openModal(`<div class="modal-head"><div><h3>Lupa Password</h3><div class="muted">Kami akan mengirim link reset password ke email akun Firebase Anda.</div></div><button class="close" onclick="closeModal()">×</button></div>
    <div class="section-note" style="margin-top:14px">Masukkan email yang terdaftar di Authentication. Setelah dikirim, cek Inbox, Spam/Junk, Promotions, dan tab lainnya.</div>
    <label>Email akun <input id="resetEmail" type="email" autocomplete="email" placeholder="nama@deltafood.co.id" value="${escapeHtml(currentEmail)}" required></label>
    <div id="resetStatus" class="error-box hidden"></div>
    <div class="modal-actions"><button class="btn btn-soft" onclick="closeModal()">Batal</button><button class="btn btn-primary" id="sendResetBtn">Kirim Link Reset</button></div>`);
  $("#sendResetBtn").onclick=async()=>{
    const email=$("#resetEmail").value.trim().toLowerCase();
    const status=$("#resetStatus");
    if(!email){status.textContent="Email wajib diisi.";status.classList.remove("hidden");return}
    const btn=$("#sendResetBtn");btn.disabled=true;btn.textContent="Mengirim…";status.classList.add("hidden");
    try{
      auth.languageCode="id";
      await sendPasswordResetEmail(auth,email);
      status.className="success-box";
      status.textContent="Link reset sudah dikirim. Silakan cek Inbox, Spam/Junk, Promotions, dan tab lainnya.";
      status.classList.remove("hidden");
      btn.textContent="Terkirim ✓";
      toast("Link reset password sudah dikirim.");
    }catch(err){
      const messages={
        "auth/user-not-found":"Email tersebut belum terdaftar di Firebase Authentication.",
        "auth/invalid-email":"Format email tidak valid.",
        "auth/too-many-requests":"Terlalu banyak permintaan. Tunggu beberapa menit lalu coba lagi.",
        "auth/network-request-failed":"Koneksi internet bermasalah. Coba lagi.",
        "auth/operation-not-allowed":"Login Email/Password belum diaktifkan di Firebase Authentication."
      };
      status.className="error-box";status.textContent=messages[err.code]||err.message;status.classList.remove("hidden");
      btn.disabled=false;btn.textContent="Kirim Link Reset";
    }
  };
}
window.openForgotPasswordModal=openForgotPasswordModal;

$("#loginForm").onsubmit=async e=>{
  e.preventDefault();setError("");
  try{await signInWithEmailAndPassword(auth,$("#emailInput").value.trim().toLowerCase(),$("#passwordInput").value);$("#passwordInput").value=""}
  catch(err){setError(err.code==="auth/invalid-credential"?"Email atau password salah.":err.message)}
};

$("#firebaseState").textContent="siap";
onAuthStateChanged(auth,async user=>{
  if(!user){currentUser=null;profile=null;$("#loginScreen").classList.remove("hidden");$("#appShell").classList.add("hidden");return}
  try{
    currentUser=user;profile=await loadProfile(user);await loadOutlets();await loadUsers();
    $("#loginScreen").classList.add("hidden");$("#appShell").classList.remove("hidden");activePage="dashboard";subscribeLive();render();
  }catch(e){await signOut(auth);setError(e.message);$("#loginScreen").classList.remove("hidden")}
});
