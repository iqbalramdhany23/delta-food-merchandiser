
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, collection, query, where, getDocs,
  addDoc, serverTimestamp, orderBy, limit, onSnapshot
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let profile = null;
let outlets = [];
let activeVisit = null;
let unsubscribeVisits = null;

const $ = (id) => document.getElementById(id);
const toast = (msg, error=false) => {
  const el = $("toast");
  el.textContent = msg;
  el.className = "toast show" + (error ? " error" : "");
  clearTimeout(window.__toast);
  window.__toast = setTimeout(() => el.className = "toast", 3000);
};

function initials(name="User"){
  return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
}

function setUserUI(){
  const name = profile?.name || currentUser?.email || "User";
  $("sideName").textContent = name;
  $("sideRole").textContent = `${profile?.role || "-"} ${profile?.smdId ? "• "+profile.smdId : ""}`;
  $("avatar").textContent = initials(name);
  $("topAvatar").textContent = initials(name);
}

async function loadProfile(user){
  const ref = doc(db, "Users", user.uid);
  const snap = await getDoc(ref);
  if(!snap.exists()) throw new Error("Akun login ada di Authentication, tetapi data Users/{UID} belum ditemukan.");
  profile = { id:snap.id, ...snap.data() };
  if(profile.status && profile.status !== "active") throw new Error("Status user tidak aktif.");
  setUserUI();
}

async function loadOutlets(){
  if(profile.role === "admin" || profile.role === "manager"){
    const snap = await getDocs(query(collection(db,"Outlets"), limit(500)));
    outlets = snap.docs.map(d=>({id:d.id,...d.data()}));
  }else{
    if(!profile.smdId) throw new Error("User SMD belum memiliki smdId.");
    const q = query(collection(db,"Outlets"), where("smdId","==",profile.smdId));
    const snap = await getDocs(q);
    outlets = snap.docs.map(d=>({id:d.id,...d.data()}));
  }
}

function renderHome(){
  const active = activeVisit;
  const today = new Date().toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  $("pageTitle").textContent = "My Day";
  $("content").innerHTML = `
    <section class="hero">
      <div>
        <div class="eyebrow" style="color:#8dd8ff">GOOD DAY</div>
        <h1>${profile?.name || "User"} 👋</h1>
        <p>${today} • ${profile?.smdId || "Management"}</p>
      </div>
      <div class="hero-badge"><span class="muted" style="color:#c8d7e8">Assigned Outlet</span><strong>${outlets.length}</strong></div>
    </section>

    <div class="grid">
      <div class="card"><h3>Outlet Assigned</h3><div class="metric">${outlets.length}</div><div class="muted">Outlet sesuai assignment Anda</div></div>
      <div class="card"><h3>Status Visit</h3><div class="metric">${active ? "AKTIF" : "READY"}</div><div class="muted">${active ? active.outletName : "Belum check-in"}</div></div>
      <div class="card"><h3>Role</h3><div class="metric" style="font-size:22px;text-transform:uppercase">${profile?.role || "-"}</div><div class="muted">${profile?.smdId || "Control Tower"}</div></div>
    </div>

    <div class="section-title"><h3>Outlet Saya</h3><button class="action-btn secondary" data-page-link="outlets">Lihat semua</button></div>
    <div id="homeOutlets"></div>
  `;
  renderOutletCards($("homeOutlets"), outlets.slice(0,4));
  document.querySelectorAll("[data-page-link]").forEach(b=>b.onclick=()=>showPage(b.dataset.pageLink));
}

function renderOutletCards(container, list){
  if(!list.length){ container.innerHTML=`<div class="empty">Belum ada outlet yang ter-assign ke akun ini.</div>`; return; }
  container.innerHTML = `<div class="outlet-grid">${list.map(o=>`
    <article class="outlet-card">
      <div>
        <h4>${escapeHtml(o.name || o.outletName || o.outletId || o.id)}</h4>
        <div class="muted">${escapeHtml(o.address || o.city || "-")}</div>
        <div class="muted" style="margin-top:6px">${escapeHtml(o.outletId || o.id)} • ${escapeHtml(o.smdId || "-")}</div>
      </div>
      <div>
        <span class="status">${escapeHtml(o.status || "active")}</span>
        <div style="margin-top:14px"><button class="action-btn" data-checkin="${escapeHtml(o.id)}">${activeVisit ? "Visit aktif" : "Check-in"}</button></div>
      </div>
    </article>
  `).join("")}</div>`;
  container.querySelectorAll("[data-checkin]").forEach(btn=>btn.onclick=()=>startCheckIn(btn.dataset.checkin));
}

function renderOutlets(){
  $("pageTitle").textContent="My Outlet";
  $("content").innerHTML=`
    <div class="section-title"><div><h3>Outlet Saya</h3><div class="muted">${outlets.length} outlet ter-assign</div></div></div>
    <div id="outletList"></div>`;
  renderOutletCards($("outletList"), outlets);
}

async function renderVisits(){
  $("pageTitle").textContent="Visit History";
  $("content").innerHTML=`<div class="card"><h3>Riwayat Visit</h3><div id="visitList" class="empty">Memuat...</div></div>`;
  try{
    const q = query(collection(db,"Visits"), where("smdId","==",profile.smdId), orderBy("checkInAt","desc"), limit(30));
    const snap = await getDocs(q);
    const list=snap.docs.map(d=>({id:d.id,...d.data()}));
    if(!list.length){$("visitList").innerHTML=`<div class="empty">Belum ada riwayat visit.</div>`;return;}
    $("visitList").innerHTML=list.map(v=>`
      <div class="detail-row"><span><b>${escapeHtml(v.outletName||v.outletId)}</b><br><span class="muted">${formatTs(v.checkInAt)}</span></span><span>${escapeHtml(v.visitStatus||v.status||"-")}</span></div>
    `).join("");
  }catch(e){
    $("visitList").innerHTML=`<div class="empty">Riwayat belum dapat ditampilkan: ${escapeHtml(e.message)}</div>`;
  }
}

function renderProfile(){
  $("pageTitle").textContent="Profile";
  $("content").innerHTML=`
    <div class="card">
      <h3>Data Akun</h3>
      <div class="detail-row"><span>Nama</span><b>${escapeHtml(profile.name||"-")}</b></div>
      <div class="detail-row"><span>Email</span><b>${escapeHtml(profile.email||currentUser.email||"-")}</b></div>
      <div class="detail-row"><span>Role</span><b>${escapeHtml(profile.role||"-")}</b></div>
      <div class="detail-row"><span>SMD ID</span><b>${escapeHtml(profile.smdId||"-")}</b></div>
      <div class="detail-row"><span>Status</span><b>${escapeHtml(profile.status||"-")}</b></div>
      <div class="detail-row"><span>UID</span><b style="font-size:11px">${escapeHtml(profile.uid||profile.id||"-")}</b></div>
    </div>`;
}

async function startCheckIn(outletDocId){
  if(activeVisit){ toast("Masih ada visit aktif. Selesaikan visit terlebih dahulu.", true); return; }
  const outlet=outlets.find(o=>o.id===outletDocId);
  if(!outlet){toast("Outlet tidak ditemukan.",true);return;}
  if(!navigator.geolocation){toast("Browser tidak mendukung GPS.",true);return;}
  toast("Meminta lokasi GPS...");
  navigator.geolocation.getCurrentPosition(async pos=>{
    try{
      const lat=pos.coords.latitude, lng=pos.coords.longitude;
      const ref=await addDoc(collection(db,"Visits"),{
        outletId: outlet.outletId || outlet.id,
        outletName: outlet.name || outlet.outletName || outlet.outletId || outlet.id,
        smdId: profile.smdId || "",
        smdName: profile.name || "",
        status:"active",
        visitStatus:"active",
        checkoutType:null,
        checkInAt:serverTimestamp(),
        checkInLatitude:lat,
        checkInLongitude:lng,
        checkoutAt:null,
        durationMinutes:0,
        createdBy:currentUser.uid
      });
      activeVisit={id:ref.id,outletName:outlet.name||outlet.outletName||outlet.outletId};
      toast("Check-in berhasil. Data masuk ke Firestore.");
      renderHome();
      listenActiveVisit();
    }catch(e){toast("Gagal check-in: "+e.message,true);}
  }, err=>toast("GPS tidak tersedia/izin ditolak: "+err.message,true), {enableHighAccuracy:true,timeout:15000,maximumAge:0});
}

function listenActiveVisit(){
  if(unsubscribeVisits) unsubscribeVisits();
  if(!profile?.smdId) return;
  const q=query(collection(db,"Visits"),where("smdId","==",profile.smdId),where("visitStatus","==","active"),limit(1));
  unsubscribeVisits=onSnapshot(q,snap=>{
    activeVisit=snap.empty?null:{id:snap.docs[0].id,...snap.docs[0].data()};
    if(document.querySelector(".app-shell:not(.hidden)") && $("pageTitle").textContent==="My Day") renderHome();
  });
}

async function checkout(){
  if(!activeVisit){toast("Tidak ada visit aktif.",true);return;}
  toast("Fitur checkout normal akan diaktifkan pada tahap berikutnya.");
}

function showPage(page){
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
  if(page==="home") renderHome();
  if(page==="outlets") renderOutlets();
  if(page==="visits") renderVisits();
  if(page==="profile") renderProfile();
}

function formatTs(ts){
  if(!ts) return "-";
  const d=ts.toDate?ts.toDate():new Date(ts);
  return d.toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"});
}
function escapeHtml(s){
  return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
}

$("loginForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const btn=$("loginBtn"); btn.disabled=true; btn.textContent="Memproses...";
  try{
    const email=$("emailInput").value.trim().toLowerCase();
    const password=$("passwordInput").value;
    await signInWithEmailAndPassword(auth,email,password);
    toast("Login berhasil.");
  }catch(e){
    toast(e.code==="auth/invalid-credential"?"Email atau password salah.":e.message,true);
  }finally{btn.disabled=false;btn.textContent="Masuk ke aplikasi";}
});

$("logoutBtn").onclick=()=>signOut(auth);
document.querySelectorAll(".nav-item").forEach(b=>b.onclick=()=>showPage(b.dataset.page));

setInterval(()=>{$("liveClock").textContent=new Date().toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",second:"2-digit"});},1000);

onAuthStateChanged(auth,async user=>{
  if(!user){
    currentUser=null;profile=null;
    $("loginView").classList.remove("hidden");
    $("appView").classList.add("hidden");
    return;
  }
  try{
    currentUser=user;
    await loadProfile(user);
    await loadOutlets();
    $("loginView").classList.add("hidden");
    $("appView").classList.remove("hidden");
    showPage("home");
    listenActiveVisit();
  }catch(e){
    console.error(e);
    await signOut(auth);
    toast(e.message,true);
  }
});
