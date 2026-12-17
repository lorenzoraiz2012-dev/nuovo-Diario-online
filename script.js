// ============================================================
// DIARIO SUPERIORI — v1.0
// ============================================================
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, deleteUser, reauthenticateWithCredential, EmailAuthProvider,
  updatePassword, verifyBeforeUpdateEmail, updateProfile, GoogleAuthProvider, signInWithPopup, reauthenticateWithPopup
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  getDatabase, ref, get, set, push, onValue, update, remove
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js';

// ── CONFIGURAZIONE FIREBASE ──────────────────────────────────
// Puoi riusare lo stesso progetto Firebase della vecchia app: i dati
// vivono in un nodo radice diverso ("studenti") quindi non si mescolano
// con quelli del vecchio Diario ("utenti"). Ricorda di:
//  1. Abilitare "Email/Password" in Authentication > Sign-in method
//  2. Aggiornare le regole del Realtime Database (vedi database.rules.json)
const firebaseConfig = {
  apiKey: 'AIzaSyBMNlet3_yKvVvTyRLY-1Cr7LyVICUwZuo',
  authDomain: 'nuovo-diario-online.firebaseapp.com',
  databaseURL: 'https://nuovo-diario-online-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'nuovo-diario-online',
  storageBucket: 'nuovo-diario-online.firebasestorage.app',
  messagingSenderId: '737251318034',
  appId: '1:737251318034:web:670b4feabfc1ab11fd7bcb'
};
const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getDatabase(fbApp);
const ROOT = 'studenti';

// ── PRESET MATERIE PER INDIRIZZO ─────────────────────────────
const BASE_COMUNI = ['Italiano', 'Storia', 'Lingua e Cultura Inglese', 'Matematica', 'Scienze Motorie e Sportive', 'Educazione Civica', 'Religione / Att. Alternativa'];
const MATERIE_PRESETS = {
  'Liceo Scientifico': [...BASE_COMUNI, 'Latino', 'Fisica', 'Scienze Naturali', 'Disegno e Storia dell\'Arte', 'Filosofia'],
  'Liceo Scientifico (Scienze Applicate)': [...BASE_COMUNI, 'Fisica', 'Scienze Naturali', 'Informatica', 'Disegno e Storia dell\'Arte', 'Filosofia'],
  'Liceo Classico': [...BASE_COMUNI, 'Latino', 'Greco', 'Filosofia', 'Storia dell\'Arte'],
  'Liceo Linguistico': [...BASE_COMUNI, 'Seconda Lingua Straniera', 'Terza Lingua Straniera', 'Filosofia', 'Storia dell\'Arte'],
  'Liceo delle Scienze Umane': [...BASE_COMUNI, 'Scienze Umane', 'Diritto ed Economia', 'Filosofia', 'Storia dell\'Arte'],
  'Liceo Artistico': [...BASE_COMUNI, 'Discipline Pittoriche/Plastiche', 'Storia dell\'Arte', 'Filosofia', 'Chimica'],
  'Liceo Musicale': [...BASE_COMUNI, 'Storia della Musica', 'Teoria Analisi e Composizione', 'Esecuzione e Interpretazione', 'Tecnologie Musicali'],
  'Istituto Tecnico Economico': [...BASE_COMUNI, 'Economia Aziendale', 'Diritto ed Economia', 'Seconda Lingua Straniera', 'Informatica'],
  'Istituto Tecnico Tecnologico': [...BASE_COMUNI, 'Informatica', 'Sistemi e Reti', 'Tecnologie e Progettazione', 'Fisica', 'Chimica'],
  'Istituto Professionale': [...BASE_COMUNI, 'Laboratori Tecnico-Professionali', 'Tecnologie', 'Diritto ed Economia'],
  'Personalizzato': []
};
const INDIRIZZI = Object.keys(MATERIE_PRESETS);

// ── COLORI (dot materie) ─────────────────────────────────────
const DOT_COLORS = ['#1E3A5F', '#8B5E34', '#3F6B4F', '#7C3F61', '#1F6F78', '#6B5B95', '#A15C2E', '#4B5563', '#8A6D3B', '#2E6F6E'];
function hashColor(str) {
  let h = 0;
  for (const c of str) h = (h << 5) - h + c.charCodeAt(0);
  return DOT_COLORS[Math.abs(h) % DOT_COLORS.length];
}

// ── STATO GLOBALE ─────────────────────────────────────────────
let currentUser = null;
let profilo = {};
let materieMap = {};
let diarioData = {};
let votiData = {};
let archivioData = {};
let cartelleEspanse = new Set();
let searchQuery = '';
let activeFilter = 'tutti';
let selectedIndirizzo = null;
let unsubListeners = [];
let notificaTimer = null;
let editingId = null;
let orarioData = {};
let durateData = {};
let pianoVista = 'lista';
let pianoWeek = 0;
let pianoEditId = null;
let pianoEditDay = null;
let pianoSpostate = {};
let pianoEvita = {};
let ultimoPiano = { giorni: [], scoperti: [] };
let ultimoDrag = 0;
let vacanzeMinuti = [60, 60, 60, 60, 60, 60, 60];
let vacanzeModo = 'distribuita';
const APP_VERSION = '2.0';
const PIANO_MODO_DEFAULT = { modo: 'distribuita', giorni: 2, sessione: 45 };
let pianoModo = { ...PIANO_MODO_DEFAULT };
let novitaVista;
let fissiData = {};
let fissoSel = null;
let notifichePianoAttive = false;
let pianoTimer = null;
const DISP_DEFAULT = { pranzoDa: '13:00', pranzoA: '14:00', inizio: '09:00', fine: '21:30', margine: 15 };
let disp = { ...DISP_DEFAULT };
let homeVista = 'lista';
let calMonth = null;
let calSel = null;
const PIANO_DEFAULT = [90, 90, 90, 90, 90, 120, 60];
let pianoMinuti = [...PIANO_DEFAULT];
let pianoFatti = {};

// ── UTILITÀ ────────────────────────────────────────────────────
const MONTHS_IT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
function localISO(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function todayISO() { return localISO(new Date()); }
function tomorrowISO() { const d = new Date(); d.setDate(d.getDate() + 1); return localISO(d); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtDate(dateStr) {
  const [y, m, d] = dateStr.split('-');
  return `${parseInt(d)} ${MONTHS_IT[parseInt(m) - 1]} ${y}`;
}
function getMediaClass(v) {
  if (v >= 8.5) return 'green';
  if (v >= 7) return 'blue';
  if (v >= 6) return 'yellow';
  return 'red';
}
function nomeMateria(id) {
  return (materieMap[id] && materieMap[id].nome) || 'Materia eliminata';
}
function authErrorIt(code) {
  const map = {
    'auth/user-not-found': 'Account non trovato. Controlla l\'email o registrati.',
    'auth/wrong-password': 'Password errata.',
    'auth/invalid-credential': 'Email o password non corrette.',
    'auth/invalid-email': 'Indirizzo email non valido.',
    'auth/email-already-in-use': 'Esiste già un account con questa email.',
    'auth/weak-password': 'La password deve avere almeno 6 caratteri.',
    'auth/too-many-requests': 'Troppi tentativi. Riprova tra qualche minuto.',
    'auth/missing-password': 'Inserisci la password.',
    'auth/requires-recent-login': 'Per sicurezza esci, rientra e riprova.',
    'auth/operation-not-allowed': 'Questo metodo di accesso non è abilitato nel progetto Firebase.',
    'auth/popup-blocked': 'Il browser ha bloccato la finestra di Google. Consenti i popup per questo sito e riprova.',
    'auth/account-exists-with-different-credential': 'Esiste già un account con questa email: accedi con email e password.',
    'auth/admin-restricted-operation': 'La creazione di nuovi account è disattivata nel progetto Firebase.',
    'auth/unauthorized-domain': 'Questo indirizzo non è tra i domini autorizzati di Firebase. Prova con localhost.',
    'auth/network-request-failed': 'Problema di rete. Controlla la connessione.',
  };
  return map[code] || `Si è verificato un errore (${code || 'codice sconosciuto'}). Riprova.`;
}
function showError(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.classList.remove('hidden');
}
function hideError(id) { document.getElementById(id).classList.add('hidden'); }

// ── AUTENTICAZIONE ────────────────────────────────────────────
async function doLogin(email, password) {
  if (!email.trim() || !password) return 'Inserisci email e password.';
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password);
    return null;
  } catch (e) { return authErrorIt(e.code); }
}
async function doGoogle() {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
    return null;
  } catch (e) {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return null; // l'utente ha chiuso la finestra
    return authErrorIt(e.code);
  }
}
const haPassword = () => !!currentUser && currentUser.providerData.some(p => p.providerId === 'password');
async function doRegister(nome, email, password, password2) {
  if (!nome.trim() || !email.trim() || !password) return 'Compila tutti i campi.';
  if (password.length < 6) return 'La password deve avere almeno 6 caratteri.';
  if (password !== password2) return 'Le password non coincidono.';
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await set(ref(db, `${ROOT}/${cred.user.uid}/profilo`), {
      nome: nome.trim(), email: email.trim(), createdAt: Date.now(), onboardingFatto: false
    });
    return null;
  } catch (e) { return authErrorIt(e.code); }
}

// ── OPERAZIONI DATABASE — MATERIE ────────────────────────────
async function addMateria(nome) {
  await push(ref(db, `${ROOT}/${currentUser.uid}/materie`), { nome: nome.trim() });
}
async function renameMateria(id, nome) {
  await update(ref(db, `${ROOT}/${currentUser.uid}/materie/${id}`), { nome: nome.trim() });
}
async function deleteMateria(id) {
  await remove(ref(db, `${ROOT}/${currentUser.uid}/materie/${id}`));
}
async function applyPreset(indirizzo) {
  const preset = MATERIE_PRESETS[indirizzo] || [];
  const esistenti = new Set(Object.values(materieMap).map(m => m.nome.toLowerCase()));
  const updates = {};
  for (const nome of preset) {
    if (!esistenti.has(nome.toLowerCase())) {
      const newRef = push(ref(db, `${ROOT}/${currentUser.uid}/materie`));
      updates[newRef.key] = { nome };
    }
  }
  if (Object.keys(updates).length) {
    await update(ref(db, `${ROOT}/${currentUser.uid}/materie`), updates);
  }
}

// ── OPERAZIONI DATABASE — DIARIO ─────────────────────────────
async function addDiarioItem(data) {
  await push(ref(db, `${ROOT}/${currentUser.uid}/diario`), { ...data, completato: false, preparato: false });
}
async function toggleDiario(id, field) {
  const cur = diarioData[id];
  await update(ref(db, `${ROOT}/${currentUser.uid}/diario/${id}`), { [field]: !cur[field] });
}
async function deleteDiarioItem(id) {
  await remove(ref(db, `${ROOT}/${currentUser.uid}/diario/${id}`));
}

// ── OPERAZIONI DATABASE — VOTI ────────────────────────────────
async function addVoto(materiaId, voto, extra = {}) {
  await push(ref(db, `${ROOT}/${currentUser.uid}/voti`), { materiaId, voto, ...extra });
}
async function deleteVoto(id) {
  await remove(ref(db, `${ROOT}/${currentUser.uid}/voti/${id}`));
}

// ── OPERAZIONI DATABASE — ARCHIVIO ────────────────────────────
async function addCartella(nome) {
  await push(ref(db, `${ROOT}/${currentUser.uid}/archivio`), { nome: nome.trim(), createdAt: Date.now() });
}
async function renameCartella(id, nome) {
  await update(ref(db, `${ROOT}/${currentUser.uid}/archivio/${id}`), { nome: nome.trim() });
}
async function deleteCartella(id) {
  await remove(ref(db, `${ROOT}/${currentUser.uid}/archivio/${id}`));
}
async function salvaVotiInCartella(id) {
  const grouped = {};
  for (const v of Object.values(votiData)) {
    if (!grouped[v.materiaId]) grouped[v.materiaId] = [];
    grouped[v.materiaId].push({ voto: Number(v.voto), peso: Number(v.peso) || 1 });
  }
  const ids = Object.keys(grouped);
  if (!ids.length) { alert('Non hai ancora nessun voto da salvare in questo momento.'); return; }
  if (!confirm('Salvare i voti attuali in questa cartella? Se c\'erano già dei voti salvati qui, verranno sostituiti.')) return;
  const materieSnap = {};
  let sommaMedie = 0;
  for (const mid of ids) {
    const voti = grouped[mid];
    const media = mediaPesata(voti);
    materieSnap[mid] = { nome: nomeMateria(mid), voti: voti.map(x => x.voto), media };
    sommaMedie += media;
  }
  await update(ref(db, `${ROOT}/${currentUser.uid}/archivio/${id}`), {
    materie: materieSnap, mediaGenerale: sommaMedie / ids.length, savedAt: Date.now()
  });
}
async function riavviaDiario() {
  if (!confirm('Questo cancella TUTTI i compiti, le verifiche, le interrogazioni, gli eventi e i voti dell\'anno corrente. Le cartelle archivio non vengono toccate. Continuare?')) return;
  await remove(ref(db, `${ROOT}/${currentUser.uid}/diario`));
  await remove(ref(db, `${ROOT}/${currentUser.uid}/voti`));
  alert('Diario riavviato: buon nuovo anno scolastico!');
}

// ── SINCRONIZZAZIONE ──────────────────────────────────────────
function subscribeAll() {
  unsubListeners.forEach(u => { try { u(); } catch (e) {} });
  unsubListeners = [];
  const uid = currentUser.uid;
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/materie`), snap => {
    materieMap = snap.val() || {};
    renderMaterieSelects();
    renderMaterieList();
    renderHome();
    renderVoti();
    renderPiano();
    renderOrario();
    mostraNovita();
    mostraBannerIcona();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/diario`), snap => {
    diarioData = snap.val() || {};
    renderHome();
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/voti`), snap => {
    votiData = snap.val() || {};
    renderVoti();
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/archivio`), snap => {
    archivioData = snap.val() || {};
    renderArchivio();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/orario`), snap => {
    orarioData = snap.val() || {};
    renderOrario();
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/impostazioni/disponibilita`), snap => {
    disp = { ...DISP_DEFAULT, ...(snap.val() || {}) };
    renderDisp();
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/impostazioni/pianoModo`), snap => {
    const v = snap.val() || {};
    pianoModo = { modo: v.modo === 'compatta' ? 'compatta' : 'distribuita', giorni: Number(v.giorni) === 1 ? 1 : 2, sessione: Number(v.sessione) || PIANO_MODO_DEFAULT.sessione };
    renderModo();
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/impostazioni/novitaVista`), snap => {
    novitaVista = snap.val() === null ? null : snap.val();
    mostraNovita();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/impostazioni/vacanzeMinuti`), snap => {
    const v = snap.val();
    const cl = x => Math.max(0, Math.min(600, Number(x) || 0));
    if (Array.isArray(v) && v.length === 7) vacanzeMinuti = v.map(cl);
    else if (v !== null && !isNaN(Number(v))) vacanzeMinuti = Array(7).fill(cl(v)); // vecchio valore unico
    else vacanzeMinuti = [60, 60, 60, 60, 60, 60, 60];
    renderVacanze();
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/impostazioni/vacanzeModo`), snap => {
    vacanzeModo = (snap.val() === 'compatta' || snap.val() === 'attaccato') ? 'compatta' : 'distribuita';
    renderVacanze();
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/piano/spostate`), snap => {
    pianoSpostate = snap.val() || {};
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/piano/evita`), snap => {
    pianoEvita = snap.val() || {};
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/piano/durate`), snap => {
    durateData = snap.val() || {};
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/impostazioni/pianoMinuti`), snap => {
    const v = snap.val();
    pianoMinuti = Array.isArray(v) && v.length === 7 ? v.map(Number) : [...PIANO_DEFAULT];
    renderPianoMinuti();
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/piano/fatti`), snap => {
    pianoFatti = snap.val() || {};
    renderPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/impostazioni/notificheAttive`), snap => {
    const attivo = snap.val() === true;
    document.getElementById('toggle-notifiche').checked = attivo;
    if (attivo) avviaControlloScadenze(); else fermaControlloScadenze();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/impostazioni/notifichePiano`), snap => {
    notifichePianoAttive = snap.val() === true;
    document.getElementById('toggle-notifiche-piano').checked = notifichePianoAttive;
    if (notifichePianoAttive) avviaPromemoriaPiano(); else fermaPromemoriaPiano();
  }));
  unsubListeners.push(onValue(ref(db, `${ROOT}/${uid}/fissi`), snap => {
    fissiData = snap.val() || {};
    renderFissi();
    renderPiano();
  }));
}
function unsubscribeAll() {
  unsubListeners.forEach(u => u());
  unsubListeners = [];
  fermaControlloScadenze();
  fermaPromemoriaPiano();
  novitaVista = undefined;
  document.getElementById('novita-overlay').classList.add('hidden');
  document.getElementById('icona-banner').classList.add('hidden');
  cartelleEspanse = new Set();
}

// ── RENDER: HOME ──────────────────────────────────────────────
function renderHome() {
  const t = todayISO();
  if (homeVista === 'calendario') renderCalendario();
  const vistaCompletati = activeFilter === 'completati';
  const q = searchQuery.toLowerCase();
  let todo = 0, done = 0;
  const items = [];
  for (const [id, item] of Object.entries(diarioData)) {
    const past = (item.dataFine || item.data) < t;
    const isDone = item.tipo === 'Compito' ? !!item.completato : item.tipo === 'Evento' ? past : (!!item.preparato || past);
    isDone ? done++ : todo++;
    if (vistaCompletati) { if (!isDone) continue; }
    else {
      if (activeFilter !== 'tutti' && item.tipo !== activeFilter) continue;
      if (item.tipo === 'Compito' && item.completato) continue;
      if (item.tipo !== 'Compito' && past) continue;
    }
    if (q && !nomeMateria(item.materiaId).toLowerCase().includes(q) && !(item.note || '').toLowerCase().includes(q)) continue;
    items.push({ id, ...item });
  }
  items.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0) * (vistaCompletati ? -1 : 1));

  document.getElementById('stat-todo').textContent = todo;
  document.getElementById('stat-done').textContent = done;
  document.getElementById('home-title').textContent = vistaCompletati ? 'Impegni completati' : 'I tuoi impegni';

  const list = document.getElementById('diario-list');
  if (items.length === 0) {
    list.innerHTML = vistaCompletati
      ? `<div class="empty-state"><h3>Ancora nulla</h3><p>Gli impegni completati compariranno qui.</p></div>`
      : `<div class="empty-state"><h3>Tutto pronto</h3><p>Nessun impegno in vista per questo filtro.</p></div>`;
    return;
  }
  list.innerHTML = items.map(buildCard).join('');
}

function buildCard(item) {
  const vacanza = item.tipo === 'Vacanze';
  const col = vacanza ? 'var(--green)' : hashColor(nomeMateria(item.materiaId));
  const isC = item.tipo === 'Compito';
  const isPreparabile = item.tipo === 'Verifica' || item.tipo === 'Interrogazione';
  const fatto = isC ? item.completato : (isPreparabile ? item.preparato : false);

  const checkHtml = isC ? `
    <button class="checkbox-btn ${item.completato ? 'checked' : ''}" onclick="handleToggle('${item.id}','completato')" title="Segna come completato">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
    </button>` : isPreparabile ? `
    <button class="checkbox-btn square ${item.preparato ? 'checked' : ''}" onclick="handleToggle('${item.id}','preparato')" title="Segna come preparato">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
    </button>` : `
    <div class="event-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></div>`;

  return `
    <div class="diario-card ${fatto ? 'stato-fatto' : ''}" data-tipo="${item.tipo}">
      <div class="card-action">${checkHtml}</div>
      <div class="card-body">
        <div class="card-meta">
          <span class="materia-dot" style="background:${col}"></span>
          <span class="materia-name">${vacanza ? esc(item.note) : esc(nomeMateria(item.materiaId))}</span>
          <span class="tipo-label">${item.tipo}</span>
        </div>
        <div class="card-desc ${item.completato ? 'completed-text' : ''}">${vacanza ? '' : esc(item.note)}</div>
        <div class="card-footer">
          <div class="card-date tnum">${vacanza ? `${fmtDate(item.data)} → ${fmtDate(item.dataFine || item.data)}` : fmtDate(item.data)}</div>
          <button class="btn-delete btn-edit" onclick="handleEditDiario('${item.id}')" title="Modifica">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
          </button>
          <button class="btn-delete" onclick="handleDeleteDiario('${item.id}')" title="Elimina">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      </div>
    </div>`;
}

// ── RENDER: VOTI ──────────────────────────────────────────────
function mediaPesata(arr) {
  const W = arr.reduce((s, x) => s + x.peso, 0);
  return W ? arr.reduce((s, x) => s + x.voto * x.peso, 0) / W : 0;
}
let _vgCache = { src: null, val: null };
function votiRaggruppati() {
  if (_vgCache.src === votiData) return _vgCache.val;
  const grouped = {};
  for (const [id, v] of Object.entries(votiData)) {
    (grouped[v.materiaId] = grouped[v.materiaId] || []).push({ id, voto: Number(v.voto), peso: Number(v.peso) || 1, data: v.data || '', tipo: v.tipo || '' });
  }
  for (const k of Object.keys(grouped)) grouped[k].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  _vgCache = { src: votiData, val: grouped };
  return grouped;
}
function coloreMedia(m) { return m < 5 ? '#E5594F' : m < 6 ? '#E3A542' : m < 8 ? '#4CC38A' : '#2BB7C4'; }
function giudizioMedia(m) { return m < 5 ? 'Insufficiente' : m < 6 ? 'Quasi sufficiente' : m < 7 ? 'Sufficiente' : m < 8 ? 'Buono' : 'Ottimo'; }
function aggiornaRing(mg) {
  const card = document.querySelector('.media-card'), fg = document.getElementById('ring-fg');
  if (!card || !fg) return;
  if (mg === null) { fg.style.strokeDashoffset = 326.7; card.style.removeProperty('--ring'); document.getElementById('media-giudizio').textContent = ''; return; }
  card.style.setProperty('--ring', coloreMedia(mg));
  fg.style.strokeDashoffset = 326.7 * (1 - Math.max(0, Math.min(10, mg)) / 10);
  document.getElementById('media-giudizio').textContent = giudizioMedia(mg);
}
function renderVoti() {
  const grouped = votiRaggruppati();
  const materiaIds = Object.keys(grouped).sort((a, b) => nomeMateria(a).localeCompare(nomeMateria(b)));
  const mediaEl = document.getElementById('media-generale');
  const mg = materiaIds.length ? materiaIds.reduce((s, mid) => s + mediaPesata(grouped[mid]), 0) / materiaIds.length : null;
  mediaEl.textContent = mg === null ? '—' : mg.toFixed(2);
  aggiornaRing(mg);
  renderTrend();
  const grid = document.getElementById('voti-grid');
  if (materiaIds.length === 0) {
    grid.innerHTML = `<div class="empty-state"><h3>Nessun voto</h3><p>Aggiungi il tuo primo voto qui sopra.</p></div>`;
    return;
  }
  grid.innerHTML = materiaIds.map(mid => {
    const media = mediaPesata(grouped[mid]);
    return `
      <div class="voto-card">
        <div class="voto-card-header">
          <span class="voto-materia-name">${esc(nomeMateria(mid))}</span>
          <span class="voto-media tnum ${getMediaClass(media)}">${media.toFixed(2)}</span>
        </div>
        <div class="voto-bar"><span style="width:${Math.min(100, media * 10)}%;background:${coloreMedia(media)}"></span></div>
        <div class="voti-chips">
          ${grouped[mid].map(e => `<span class="voto-chip tnum" title="${esc([e.tipo, e.data ? fmtDate(e.data) : '', 'peso ' + e.peso].filter(Boolean).join(' · '))}" onclick="handleVotoDettaglio('${e.id}')">${e.voto}${e.peso !== 1 ? `<small>×${e.peso}</small>` : ''}</span>`).join('')}
        </div>
      </div>`;
  }).join('');
}
function renderTrend() {
  const el = document.getElementById('voti-trend');
  const arr = Object.values(votiData).map(v => ({ mid: v.materiaId, voto: Number(v.voto), peso: Number(v.peso) || 1, data: v.data || '' }))
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  if (arr.length < 2) { el.innerHTML = '<p class="panel-hint">Servono almeno 2 voti per vedere l\'andamento.</p>'; return; }
  const per = {};
  const pts = arr.map(v => {
    (per[v.mid] = per[v.mid] || []).push(v);
    const ms = Object.values(per).map(mediaPesata);
    return ms.reduce((a, b) => a + b, 0) / ms.length;
  });
  const W = 300, H = 120, p = 14, lo = Math.floor(Math.min(...pts, 5)), hi = 10;
  const x = i => p + i * (W - 2 * p) / (pts.length - 1);
  const y = m => H - p - (m - lo) / (hi - lo) * (H - 2 * p);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Andamento della media generale">
    <line x1="${p}" x2="${W - p}" y1="${y(6)}" y2="${y(6)}" stroke="#999" stroke-dasharray="3 3" stroke-width="1"/>
    <text x="${p}" y="${y(6) - 3}" font-size="8" fill="#888">6</text>
    <polyline fill="none" style="stroke:var(--ink)" stroke-width="2" points="${pts.map((m, i) => `${x(i)},${y(m)}`).join(' ')}"/>
    ${pts.map((m, i) => `<circle cx="${x(i)}" cy="${y(m)}" r="2.5" fill="#E3A542"/>`).join('')}
  </svg><p class="panel-hint">Media generale dopo ogni voto: ora ${pts[pts.length - 1].toFixed(2)}.</p>`;
}
function simulaVoto() {
  const el = document.getElementById('sim-result');
  const mid = document.getElementById('sim-materia').value;
  const target = parseFloat(document.getElementById('sim-target').value);
  el.classList.remove('hidden', 'notice-error');
  if (!mid || !(target >= 1 && target <= 10)) { el.textContent = 'Scegli una materia e una media tra 1 e 10.'; el.classList.add('notice-error'); return; }
  const arr = (votiRaggruppati()[mid] || []);
  const S = arr.reduce((s, x) => s + x.voto * x.peso, 0), W = arr.reduce((s, x) => s + x.peso, 0);
  const need = n => (target * (W + n) - S) / n;
  const msg = n => { const v = need(n); return v <= 1 ? 'basta qualsiasi voto' : v > 10 ? 'non basterebbe' : `serve almeno ${(Math.ceil(v * 100) / 100).toFixed(2)}`; };
  el.textContent = `Per arrivare a ${target} in ${nomeMateria(mid)}: con 1 voto (peso 1) ${msg(1)}; con 2 voti uguali ${msg(2)}.`;
}

// ── RENDER: ARCHIVIO ──────────────────────────────────────────
function renderArchivio() {
  const ids = Object.keys(archivioData).sort((a, b) => (archivioData[b].createdAt || 0) - (archivioData[a].createdAt || 0));
  const list = document.getElementById('cartelle-list');
  if (ids.length === 0) {
    list.innerHTML = `<div class="empty-state"><h3>Nessuna cartella</h3><p>Crea la tua prima cartella qui sopra per archiviare un anno scolastico.</p></div>`;
    return;
  }
  list.innerHTML = ids.map(buildCartellaCard).join('');
  list.querySelectorAll('.cartella-nome-input').forEach(inp => {
    inp.addEventListener('change', () => {
      const nuovo = inp.value.trim();
      if (nuovo) renameCartella(inp.dataset.id, nuovo);
    });
  });
}

function buildCartellaCard(id) {
  const c = archivioData[id];
  const aperta = cartelleEspanse.has(id);
  const haVoti = c.materie && Object.keys(c.materie).length > 0;
  const mediaHtml = haVoti
    ? `<span class="cartella-media tnum ${getMediaClass(c.mediaGenerale)}">${c.mediaGenerale.toFixed(2)}</span>`
    : `<span class="cartella-media muted">vuota</span>`;
  const dataCreazione = new Date(c.createdAt || Date.now()).toISOString().split('T')[0];
  const dataSalvataggio = c.savedAt ? new Date(c.savedAt).toISOString().split('T')[0] : null;

  let bodyHtml = '';
  if (aperta) {
    let contenuto;
    if (haVoti) {
      const idsM = Object.keys(c.materie).sort((a, b) => c.materie[a].nome.localeCompare(c.materie[b].nome));
      contenuto = `<div class="voti-grid">${idsM.map(mid => {
        const m = c.materie[mid];
        return `<div class="voto-card">
          <div class="voto-card-header">
            <span class="voto-materia-name">${esc(m.nome)}</span>
            <span class="voto-media tnum ${getMediaClass(m.media)}">${m.media.toFixed(2)}</span>
          </div>
          <div class="voti-chips">${m.voti.map(v => `<span class="voto-chip tnum">${v}</span>`).join('')}</div>
        </div>`;
      }).join('')}</div>`;
    } else {
      contenuto = `<p class="panel-hint">Nessun voto salvato in questa cartella per ora.</p>`;
    }
    bodyHtml = `
      <div class="cartella-body">
        ${contenuto}
        <div class="cartella-actions">
          <button class="btn btn-secondary" onclick="handleSalvaVoti('${id}')">Salva voti in questa cartella</button>
          ${haVoti ? `<button class="btn btn-secondary" onclick="handleScaricaCartellaPDF('${id}')">Scarica PDF</button>` : ''}
          <button class="btn btn-danger-outline" onclick="handleRiavviaDiario()">Riavvia diario</button>
          <button class="btn btn-text" onclick="handleDeleteCartella('${id}')">Elimina cartella</button>
        </div>
      </div>`;
  }

  return `
    <div class="cartella-card">
      <div class="cartella-header">
        <input type="text" class="cartella-nome-input" value="${esc(c.nome)}" data-id="${id}" />
        ${mediaHtml}
        <button class="cartella-toggle ${aperta ? 'open' : ''}" onclick="handleToggleCartella('${id}')" title="Espandi">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </button>
      </div>
      <div class="cartella-meta">Creata il ${fmtDate(dataCreazione)}${dataSalvataggio ? ' · voti salvati il ' + fmtDate(dataSalvataggio) : ''}</div>
      ${bodyHtml}
    </div>`;
}

// ── RENDER: MATERIE (select + impostazioni) ──────────────────
function renderMaterieSelects() {
  const ids = Object.keys(materieMap).sort((a, b) => materieMap[a].nome.localeCompare(materieMap[b].nome));
  const html = ids.length
    ? ids.map(id => `<option value="${id}">${esc(materieMap[id].nome)}</option>`).join('')
    : `<option value="">Nessuna materia — aggiungine una in Impostazioni</option>`;
  document.getElementById('form-materia').innerHTML = html;
  document.getElementById('voto-materia').innerHTML = html;
  document.getElementById('orario-materia').innerHTML = html;
  document.getElementById('sim-materia').innerHTML = html;
}
function renderMaterieList() {
  const ids = Object.keys(materieMap).sort((a, b) => materieMap[a].nome.localeCompare(materieMap[b].nome));
  const list = document.getElementById('materie-list');
  if (ids.length === 0) {
    list.innerHTML = `<p class="panel-hint">Non hai ancora nessuna materia.</p>`;
    return;
  }
  list.innerHTML = ids.map(id => `
    <div class="materia-row">
      <input type="text" value="${esc(materieMap[id].nome)}" data-id="${id}" class="materia-input" />
      <button class="btn-delete" onclick="handleDeleteMateria('${id}')" title="Elimina materia">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M9 6V4h6v2"/></svg>
      </button>
    </div>`).join('');
  list.querySelectorAll('.materia-input').forEach(inp => {
    inp.addEventListener('change', () => {
      const nuovo = inp.value.trim();
      if (nuovo) renameMateria(inp.dataset.id, nuovo);
    });
  });
}
function renderIndirizzoSelect() {
  const sel = document.getElementById('reset-indirizzo-select');
  sel.innerHTML = INDIRIZZI.filter(i => i !== 'Personalizzato').map(i => `<option value="${i}">${i}</option>`).join('');
}

// ── NOTIFICHE ─────────────────────────────────────────────────
function avviaControlloScadenze() {
  if (notificaTimer) return;
  controllaScadenze();
  notificaTimer = setInterval(controllaScadenze, 15 * 60 * 1000);
}
function fermaControlloScadenze() {
  if (notificaTimer) { clearInterval(notificaTimer); notificaTimer = null; }
}
function controllaScadenze() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const t = todayISO(), dom = tomorrowISO();
  const chiaveGiorno = `diario_notif_${t}`;
  const gia = new Set(JSON.parse(localStorage.getItem(chiaveGiorno) || '[]'));
  for (const [id, item] of Object.entries(diarioData)) {
    if (item.tipo === 'Evento' || item.tipo === 'Vacanze') continue;
    if (item.tipo === 'Compito' && item.completato) continue;
    if ((item.tipo === 'Verifica' || item.tipo === 'Interrogazione') && item.preparato) continue;
    if ((item.data === t || item.data === dom) && !gia.has(id)) {
      const quando = item.data === t ? 'oggi' : 'domani';
      new Notification(`${item.tipo} di ${nomeMateria(item.materiaId)}`, {
        body: `Scade ${quando}: ${item.note || ''}`
      });
      gia.add(id);
    }
  }
  localStorage.setItem(chiaveGiorno, JSON.stringify([...gia]));
}

// ── EXPORT PDF ────────────────────────────────────────────────
function mediaGeneraleCorrente() {
  const grouped = {};
  for (const v of Object.values(votiData)) {
    if (!grouped[v.materiaId]) grouped[v.materiaId] = [];
    grouped[v.materiaId].push({ voto: Number(v.voto), peso: Number(v.peso) || 1 });
  }
  const ids = Object.keys(grouped);
  if (!ids.length) return null;
  const totale = ids.reduce((sum, mid) => {
    return sum + mediaPesata(grouped[mid]);
  }, 0) / ids.length;
  return { grouped, media: totale };
}

function exportPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const margin = 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(30, 58, 95);
  doc.text('Nuovo Diario Online', margin, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(100, 100, 100);
  doc.text(`${profilo.nome || ''} — esportato il ${fmtDate(todayISO())}`, margin, 25);

  let y = 34;
  const info = mediaGeneraleCorrente();

  // ── Sezione voti ──
  if (info) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(30, 58, 95);
    doc.text('Voti per materia', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(80, 80, 80);
    doc.text(`Media generale: ${info.media.toFixed(2)}`, 196, y, { align: 'right' });
    y += 4;

    const idsVoti = Object.keys(info.grouped).sort((a, b) => nomeMateria(a).localeCompare(nomeMateria(b)));
    const rowsVoti = idsVoti.map(mid => {
      const voti = info.grouped[mid];
      return [nomeMateria(mid), voti.map(x => x.voto).join(' · '), mediaPesata(voti).toFixed(2)];
    });
    doc.autoTable({
      startY: y + 3,
      margin: { left: margin, right: margin },
      head: [['Materia', 'Voti', 'Media']],
      body: rowsVoti,
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95], fontSize: 9.5 },
      bodyStyles: { fontSize: 9 },
      columnStyles: { 2: { halign: 'right', cellWidth: 22 } }
    });
    y = doc.lastAutoTable.finalY + 12;
  }

  // ── Sezione impegni ──
  const items = Object.values(diarioData).sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : 0);
  if (items.length) {
    if (y > 250) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(30, 58, 95);
    doc.text('Impegni', margin, y);
    y += 4;

    const rowsImpegni = items.map(it => {
      const stato = it.tipo === 'Compito' ? (it.completato ? 'Completato' : 'Da fare')
        : it.tipo === 'Evento' ? '—' : (it.preparato ? 'Preparato' : 'Da preparare');
      return [fmtDate(it.data), it.tipo, nomeMateria(it.materiaId), it.note || '', stato];
    });
    doc.autoTable({
      startY: y + 3,
      margin: { left: margin, right: margin },
      head: [['Data', 'Tipo', 'Materia', 'Note', 'Stato']],
      body: rowsImpegni,
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95], fontSize: 9.5 },
      bodyStyles: { fontSize: 8.5 },
      columnStyles: { 3: { cellWidth: 62 } }
    });
  }

  if (!info && !items.length) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(120, 120, 120);
    doc.text('Nessun dato da esportare per ora.', margin, y);
  }

  doc.save(`nuovo-diario-online_${todayISO()}.pdf`);
}

function exportCartellaPDF(id) {
  const c = archivioData[id];
  if (!c) return;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const margin = 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(30, 58, 95);
  doc.text('Nuovo Diario Online', margin, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(80, 80, 80);
  doc.text(`Archivio — ${c.nome}`, margin, 26);
  doc.setFontSize(9.5);
  doc.setTextColor(130, 130, 130);
  doc.text(`${profilo.nome || ''} — esportato il ${fmtDate(todayISO())}`, margin, 32);

  const haVoti = c.materie && Object.keys(c.materie).length > 0;
  let y = 42;
  if (haVoti) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(30, 58, 95);
    doc.text('Voti per materia', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(80, 80, 80);
    doc.text(`Media generale: ${c.mediaGenerale.toFixed(2)}`, 196, y, { align: 'right' });
    y += 4;
    const ids = Object.keys(c.materie).sort((a, b) => c.materie[a].nome.localeCompare(c.materie[b].nome));
    const rows = ids.map(mid => {
      const m = c.materie[mid];
      return [m.nome, m.voti.join(' · '), m.media.toFixed(2)];
    });
    doc.autoTable({
      startY: y + 3,
      margin: { left: margin, right: margin },
      head: [['Materia', 'Voti', 'Media']],
      body: rows,
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95], fontSize: 9.5 },
      bodyStyles: { fontSize: 9 },
      columnStyles: { 2: { halign: 'right', cellWidth: 22 } }
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(120, 120, 120);
    doc.text('Nessun voto salvato in questa cartella.', margin, y);
  }
  doc.save(`archivio_${c.nome.replace(/[^a-z0-9]/gi, '_')}.pdf`);
}

// ── PIANO DI STUDIO ───────────────────────────────────────────
const GIORNI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
function parseISO(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return localISO(d); }
function diffGiorni(a, b) { return Math.round((Date.UTC(...b.split('-').map((v, i) => i === 1 ? v - 1 : +v)) - Date.UTC(...a.split('-').map((v, i) => i === 1 ? v - 1 : +v))) / 864e5); }
function dowIdx(iso) { return (parseISO(iso).getDay() + 6) % 7; }
function arrotonda15(x) { return Math.max(15, Math.round(x / 15) * 15); }
function mediaMateria(mid) { const a = votiRaggruppati()[mid]; return a ? mediaPesata(a) : null; }

// Stima del lavoro: base per tipo, aumentata se nella materia la media è bassa.
function lavoroStimato(item) {
  const m = mediaMateria(item.materiaId);
  const f = m == null ? 1 : Math.min(1.5, Math.max(0.8, 1 + (7 - m) / 10));
  if (item.tipo === 'Verifica') return arrotonda15(180 * f);
  if (item.tipo === 'Interrogazione') return arrotonda15(120 * f);
  return 45;
}

// Algoritmo: scadenza più vicina prima (EDF) + distribuzione omogenea sui giorni disponibili.
// Griglia settimanale: dalle 7:00 alle 22:00, 0,6 px per minuto
const GH0 = 420, GH1 = 1320, GPX = 0.6;
function oraAttuale15() { const n = new Date(); return Math.ceil((n.getHours() * 60 + n.getMinutes()) / 15) * 15; }
function rigaOraHtml() {
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
  return `<div class="cal-now" style="top:${(Math.min(Math.max(m, GH0), GH1) - GH0) * GPX}px"><span>${fmtMin(m)}</span></div>`;
}
// Ogni 30 secondi sposta la riga rossa; ogni quarto d'ora ricalcola il piano (senza disturbare chi sta scrivendo).
let ultimoSlotPiano = '';
function tickOra() {
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
  document.querySelectorAll('.cal-now').forEach(el => {
    el.style.top = (Math.min(Math.max(m, GH0), GH1) - GH0) * GPX + 'px';
    const sp = el.querySelector('span');
    if (sp) sp.textContent = fmtMin(m);
  });
  const slot = todayISO() + '|' + Math.floor(m / 15);
  if (slot === ultimoSlotPiano || !currentUser) return;
  ultimoSlotPiano = slot;
  const attivo = document.activeElement;
  if (!(attivo && attivo.closest && attivo.closest('#piano-edit'))) renderPiano();
}
setInterval(tickOra, 30 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tickOra(); });

// Toglie dalle fasce libere l'intervallo [s, e)
function tagliaFasce(free, s, e) {
  const out = [];
  for (const f of free) {
    if (e <= f.s || s >= f.e) { out.push(f); continue; }
    if (s > f.s) out.push({ s: f.s, e: s });
    if (e < f.e) out.push({ s: e, e: f.e });
  }
  return out.filter(f => f.e - f.s >= 15);
}
function generaPiano(opts = {}) {
  const oggi = todayISO();
  const adesso = opts.ignoraOra ? 0 : oraAttuale15();
  const studiato = {};
  for (const [k, min] of Object.entries(pianoFatti)) {
    const i = k.indexOf('_');
    if (k.slice(0, i) < oggi) studiato[k.slice(i + 1)] = (studiato[k.slice(i + 1)] || 0) + Number(min);
  }
  // Sessioni di oggi già segnate come fatte: restano fisse e non vengono ripianificate.
  const fattiOggi = {};
  if (!opts.ignoraOra) for (const [k, min] of Object.entries(pianoFatti)) { if (k.startsWith(oggi + '_')) fattiOggi[k.slice(oggi.length + 1)] = Number(min); }
  const prio = { Verifica: 0, Interrogazione: 1, Compito: 2 };
  const tasks = [];
  for (const [id, it] of Object.entries(diarioData)) {
    if (it.tipo === 'Evento' || it.tipo === 'Vacanze') continue;
    if (it.tipo === 'Compito' ? it.completato : (it.preparato || it.data < oggi)) continue;
    const prima = addDays(it.data, -1);
    const rem0 = durataTask(id, it) - (studiato[id] || 0);
    const fattoOggi = fattiOggi[id] || 0;
    if (rem0 > 0) tasks.push({ id, it, last: prima < oggi ? oggi : prima, rem: Math.max(0, rem0 - fattoOggi), tot: rem0, fattoOggi, salta: new Set() });
  }
  tasks.sort((a, b) => a.last < b.last ? -1 : a.last > b.last ? 1 : prio[a.it.tipo] - prio[b.it.tipo]);
  const giorni = [];
  if (tasks.length) {
    const fine = tasks.reduce((m, t) => t.last > m ? t.last : m, oggi);
    const n = Math.min(diffGiorni(oggi, fine), 60);
    for (let i = 0; i <= n; i++) {
      const day = addDays(oggi, i), free = liberiGiorno(day);
      const cap = Math.min(inVacanza(day) ? (vacanzeMinuti[dowIdx(day)] || 0) : (pianoMinuti[dowIdx(day)] || 0), free.reduce((s, f) => s + f.e - f.s, 0));
      giorni.push({ day, cap, cap0: cap, vac: inVacanza(day), left: cap, free, sessions: [] });
    }
  }
  // Personalizzazioni dell'utente: giorni da saltare e sessioni spostate a mano
  for (const k of Object.keys(pianoEvita)) { const t = tasks.find(x => x.id === k.slice(11)); if (t) t.salta.add(k.slice(0, 10)); }
  for (const [k, v] of Object.entries(pianoSpostate)) {
    const day = k.slice(0, 10), t = tasks.find(x => x.id === k.slice(11)), g = giorni.find(x => x.day === day);
    if (!t || !g || !v || !(Number(v.min) > 0) || day > t.last || (day === oggi && t.fattoOggi)) continue;
    const s = Number(v.s), m = Number(v.min);
    g.free = tagliaFasce(g.free, s, s + m);
    g.sessions.push({ id: t.id, it: t.it, min: m, blocks: [{ s, e: s + m }], pinned: true });
    g.left = Math.max(0, g.left - m);
    g.cap = Math.min(g.cap, g.left);
    t.rem = Math.max(0, t.rem - m);
    t.salta.add(day);
  }
  const g0 = giorni[0];
  if (g0 && !opts.ignoraOra) {
    // 1) le sessioni già fatte occupano le prime fasce libere di oggi
    for (const t of tasks) {
      if (!t.fattoOggi) continue;
      const blocks = []; let need = t.fattoOggi;
      while (need > 0 && g0.free.length) {
        const f = g0.free[0], use = Math.min(f.e - f.s, need);
        blocks.push({ s: f.s, e: f.s + use });
        f.s += use; need -= use;
        if (f.e - f.s <= 0) g0.free.shift();
      }
      const m = t.fattoOggi - need;
      if (m > 0) { g0.sessions.push({ id: t.id, it: t.it, min: m, blocks, fatta: true }); g0.left = Math.max(0, g0.left - m); }
      t.salta.add(oggi); // una sola sessione al giorno per impegno
    }
    // 2) le ore già passate non si pianificano
    g0.free = g0.free.map(f => ({ s: Math.max(f.s, adesso), e: f.e })).filter(f => f.e - f.s >= 15);
    g0.left = Math.min(g0.left, g0.free.reduce((s, f) => s + f.e - f.s, 0));
    g0.cap = g0.cap0 = g0.left;
  }
  const sess = pianoModo.sessione;
  // Assegna "give" minuti del task al giorno, in blocchi lunghi al massimo "sess" minuti (con 10 min di pausa tra un blocco e l'altro).
  const assegna = (g, t, give) => {
    const blocks = []; let need = give;
    while (need > 0 && g.free.length) {
      const f = g.free[0], use = Math.min(f.e - f.s, need, sess);
      blocks.push({ s: f.s, e: f.s + use });
      f.s += use; need -= use;
      if (need > 0 && use === sess) f.s += 10;
      if (f.e - f.s <= 0) g.free.shift();
    }
    const fatto = give - need;
    if (fatto > 0) {
      const esistente = g.sessions.find(x => x.id === t.id && !x.fatta); // una sola sessione per impegno al giorno: se c'è già, la allunga
      if (esistente) { esistente.min += fatto; esistente.blocks.push(...blocks); }
      else g.sessions.push({ id: t.id, it: t.it, min: fatto, blocks });
      g.left -= fatto; t.rem -= fatto;
    }
    return fatto;
  };
  if (pianoModo.modo === 'compatta') {
    // Concentra ogni impegno negli ultimi 1–2 giorni utili prima della scadenza.
    for (const t of tasks) {
      let usati = 0;
      for (const g of giorni.filter(x => x.day <= t.last).reverse()) {
        if (t.rem <= 0) break;
        if (g.left <= 0 || t.salta.has(g.day)) continue;
        const resto = Math.max(1, pianoModo.giorni - usati);
        const give = Math.min(Math.ceil(t.rem / resto / 15) * 15, g.left, t.rem);
        if (give > 0 && assegna(g, t, give) > 0) usati++;
      }
    }
  } else {
    // Distribuisce in modo uniforme sui giorni disponibili.
    for (const g of giorni) {
      for (const t of tasks) {
        if (t.rem <= 0 || t.last < g.day || g.left <= 0 || t.salta.has(g.day)) continue;
        const disponibili = giorni.filter(x => x.day >= g.day && x.day <= t.last && x.cap > 0 && !t.salta.has(x.day)).length || 1;
        const attaccato = g.vac && vacanzeModo === 'compatta';
        const give = attaccato ? Math.min(g.left, t.rem) : Math.min(Math.ceil(t.rem / disponibili / 15) * 15, g.left, t.rem);
        if (give > 0) assegna(g, t, give);
      }
    }
  }
  // Passata finale: se avanza lavoro e prima della scadenza c'è ancora tempo libero, lo usa.
  for (const t of tasks) {
    for (const g of giorni) {
      if (t.rem <= 0) break;
      if (g.day > t.last || g.left <= 0 || t.salta.has(g.day)) continue;
      assegna(g, t, Math.min(g.left, t.rem));
    }
  }
  for (const t of tasks) {
    const dd = giorni.filter(g => g.day <= t.last);
    t.info = { giorni: dd.length, vacanza: dd.filter(g => g.vac).length, minuti: dd.reduce((s, g) => s + g.cap0, 0) };
  }
  return { giorni: giorni.filter(g => g.sessions.length), scoperti: tasks.filter(t => t.rem > 0) };
}

function labelGiorno(iso) {
  const d = diffGiorni(todayISO(), iso);
  return d === 0 ? 'Oggi' : d === 1 ? 'Domani' : `${GIORNI[dowIdx(iso)]} ${fmtDate(iso)}`;
}
function renderPianoMinuti() {
  const box = document.getElementById('piano-minuti');
  box.innerHTML = GIORNI.map((g, i) => `<label class="piano-giorno"><span>${g}</span><input type="number" min="0" max="600" step="15" value="${pianoMinuti[i]}" data-i="${i}" /></label>`).join('');
  box.querySelectorAll('input').forEach(inp => inp.addEventListener('change', async () => {
    const arr = [...pianoMinuti];
    arr[+inp.dataset.i] = Math.max(0, Math.min(600, parseInt(inp.value, 10) || 0));
    await set(ref(db, `${ROOT}/${currentUser.uid}/impostazioni/pianoMinuti`), arr);
  }));
}
let tabAttiva = 'home', pianoSporco = true, pianoRaf = 0;
function renderPiano() {
  pianoSporco = true;
  if (tabAttiva !== 'piano' || pianoRaf) return; // scheda chiusa: si ridisegna quando la apri; più richieste ravvicinate = un solo disegno
  pianoRaf = requestAnimationFrame(() => { pianoRaf = 0; pianoSporco = false; renderPianoReale(); });
}
function renderPianoReale() {
  const list = document.getElementById('piano-list');
  if (!list) return;
  const { giorni, scoperti } = generaPiano();
  ultimoPiano = { giorni, scoperti };
  list.classList.toggle('hidden', pianoVista !== 'lista');
  document.getElementById('piano-grid-wrap').classList.toggle('hidden', pianoVista !== 'settimana');
  document.querySelectorAll('[data-pview]').forEach(b => b.classList.toggle('active', b.dataset.pview === pianoVista));
  renderPianoEdit();
  if (pianoVista === 'settimana') renderPianoGrid(giorni);
  document.getElementById('piano-avviso').innerHTML = scoperti.length
    ? `<div class="notice notice-error"><strong>Non riesco a pianificare tutto.</strong><br>${scoperti.map(t => `${esc(nomeMateria(t.it.materiaId))} (${t.it.tipo.toLowerCase()} del ${fmtDate(t.it.data)}): mancano ${t.rem} min. Fino al ${fmtDate(t.last)} hai ${t.info.minuti} min liberi in ${t.info.giorni} ${t.info.giorni === 1 ? 'giorno' : 'giorni'}${t.info.vacanza ? `, di cui ${t.info.vacanza} di vacanza` : ''}.`).join('<br>')}<br>Controlla i minuti giornalieri, l'orario scolastico, gli impegni fissi e le vacanze.</div>` : '';
  if (!giorni.length) {
    list.innerHTML = scoperti.length ? '' : `<div class="empty-state"><h3>Niente da pianificare</h3><p>Aggiungi verifiche, interrogazioni o compiti e il piano comparirà qui.</p></div>`;
    return;
  }
  const check = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>';
  list.innerHTML = giorni.map(g => `
    <div class="section-header"><h2>${labelGiorno(g.day)} · ${g.sessions.reduce((s, x) => s + x.min, 0)} min</h2></div>
    <div class="items-list">${g.sessions.map(s => {
      const key = `${g.day}_${s.id}`, fatto = !!pianoFatti[key];
      const verbo = s.it.tipo === 'Compito' ? 'Compito' : s.it.tipo === 'Verifica' ? 'Studio per la verifica' : 'Ripasso per l\'interrogazione';
      return `<div class="diario-card ${fatto ? 'stato-fatto' : ''}" data-tipo="${s.it.tipo}">
        <div class="card-action"><button class="checkbox-btn square ${fatto ? 'checked' : ''}" onclick="handlePianoFatto('${key}',${s.min})" title="Segna come fatto">${check}</button></div>
        <div class="card-body">
          <div class="card-meta"><span class="materia-dot" style="background:${hashColor(nomeMateria(s.it.materiaId))}"></span><span class="materia-name">${esc(nomeMateria(s.it.materiaId))}</span><span class="tipo-label">${verbo}</span></div>
          <div class="card-desc">${esc(s.it.note)}</div>
          <div class="card-footer"><div class="card-date tnum">${s.pinned ? '📌 ' : ''}${s.min} min${s.blocks.length > 1 ? ' in ' + s.blocks.length + ' sessioni' : ''} · scadenza ${fmtDate(s.it.data)}</div>
            <button class="btn-delete btn-edit" onclick="handlePianoEdit('${s.id}','${g.day}')" title="Modifica o sposta questa sessione"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg></button></div>
        </div></div>`;
    }).join('')}</div>`).join('');
}
window.handlePianoFatto = async (key, min) => {
  const r = ref(db, `${ROOT}/${currentUser.uid}/piano/fatti/${key}`);
  if (pianoFatti[key]) await remove(r); else await set(r, min);
};

// ── ORARIO SCOLASTICO ─────────────────────────────────────────
function toMin(s) { const [h, m] = (s || '0:0').split(':').map(Number); return h * 60 + m; }
function lezioniGiorno(i) {
  return Object.entries(orarioData).filter(([, l]) => Number(l.giorno) === i)
    .map(([id, l]) => ({ id, ...l, s: toMin(l.da), e: toMin(l.a) })).sort((a, b) => a.s - b.s);
}
// Fasce libere di un giorno: fascia di studio scelta dall'utente meno lezioni (+ margine) e pausa pranzo.
function pranzoGiorno(i) { const p = (disp.pranzo || {})[i]; return p !== undefined && p !== null ? p : { da: disp.pranzoDa, a: disp.pranzoA }; }
function occorrenzeFissi(day) {
  const dow = dowIdx(day), out = [];
  for (const [id, f] of Object.entries(fissiData)) {
    const giorni = String(f.giorni || '').split(',').filter(x => x !== '').map(Number);
    const ok = f.ric === 'una' ? f.data === day : giorni.includes(dow) && day >= (f.dal || '0000') && (!f.fino || day <= f.fino);
    if (!ok) continue;
    const ex = (f.eccezioni || {})[day] || {};
    if (ex.annullato) continue;
    const da = ex.da || f.da, a = ex.a || f.a;
    out.push({ id, nome: f.nome, da, a, s: toMin(da), e: toMin(a), mod: !!ex.da });
  }
  return out;
}
function liberiGiorno(day) {
  const i = dowIdx(day);
  const busy = (inVacanza(day) ? [] : lezioniGiorno(i)).map(l => [l.s, l.e + disp.margine]);
  occorrenzeFissi(day).forEach(f => busy.push([f.s, f.e]));
  const p = pranzoGiorno(i);
  if (p.da && p.a) busy.push([toMin(p.da), toMin(p.a)]);
  busy.sort((a, b) => a[0] - b[0]);
  const END = toMin(disp.fine), out = [];
  let cur = toMin(disp.inizio);
  for (const [s, e] of busy) { if (s > cur) out.push({ s: cur, e: Math.min(s, END) }); cur = Math.max(cur, e); }
  if (cur < END) out.push({ s: cur, e: END });
  return out.filter(f => f.e - f.s >= 15);
}
function durataTask(id, it) { const v = durateData[id]; return v != null ? Number(v) : lavoroStimato(it); }
function renderDisp() {
  const set_ = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const boxP = document.getElementById('disp-pranzo-giorni');
  if (boxP) boxP.innerHTML = GIORNI.map((g, i) => { const p = pranzoGiorno(i); return `<div class="pranzo-row"><strong>${g}</strong><input type="time" value="${p.da || ''}" /><input type="time" value="${p.a || ''}" /></div>`; }).join('');
  set_('disp-inizio', disp.inizio); set_('disp-fine', disp.fine); set_('disp-margine', disp.margine);
}
function renderOrario() {
  const box = document.getElementById('orario-list');
  if (!box) return;
  const tutte = [0, 1, 2, 3, 4, 5].flatMap(i => lezioniGiorno(i));
  if (!tutte.length) { box.className = ''; box.innerHTML = '<p class="panel-hint">Nessuna lezione inserita: aggiungile qui sotto.</p>'; return; }
  const H0 = Math.min(480, Math.floor(Math.min(...tutte.map(l => l.s)) / 60) * 60);
  const H1 = Math.max(840, Math.ceil(Math.max(...tutte.map(l => l.e)) / 60) * 60);
  const PX = 0.6;
  let cols = `<div class="cal-hours"><div class="cal-head"></div>${Array.from({ length: (H1 - H0) / 60 }, (_, k) => `<div>${H0 / 60 + k}</div>`).join('')}</div>`;
  for (let i = 0; i < 6; i++) {
    cols += `<div class="cal-col"><div class="cal-head">${GIORNI[i]}</div><div class="cal-body" style="height:${(H1 - H0) * PX}px">${lezioniGiorno(i).map(l => `<div class="cal-block cal-lesson-p" style="top:${(l.s - H0) * PX}px;height:${Math.max(16, (l.e - l.s) * PX)}px;border-left-color:${hashColor(nomeMateria(l.materiaId))}" onclick="handleDeleteLezione('${l.id}')" title="Tocca per rimuovere">${esc(nomeMateria(l.materiaId))}<small>${l.da}–${l.a}</small></div>`).join('')}</div></div>`;
  }
  box.className = 'week-grid';
  box.innerHTML = cols;
}
window.handleDeleteLezione = (id) => { if (confirm("Rimuovere questa lezione dall'orario?")) remove(ref(db, `${ROOT}/${currentUser.uid}/orario/${id}`)); };

// ── GRIGLIA SETTIMANALE DEL PIANO ─────────────────────────────
function renderPianoGrid(giorni) {
  const oggi = todayISO(), lun = addDays(oggi, -dowIdx(oggi) + pianoWeek * 7);
  const H0 = GH0, H1 = GH1, PX = GPX;
  const pos = (s, e) => `top:${(Math.max(s, H0) - H0) * PX}px;height:${Math.max(14, (e - s) * PX)}px`;
  const byDay = {};
  giorni.forEach(g => { byDay[g.day] = g; });
  let cols = `<div class="cal-hours"><div class="cal-head"></div>${Array.from({ length: 15 }, (_, i) => `<div>${i + 7}</div>`).join('')}</div>`;
  for (let i = 0; i < 7; i++) {
    const day = addDays(lun, i), blocks = [];
    if (i < 6 && !inVacanza(day)) lezioniGiorno(i).forEach(l => blocks.push(`<div class="cal-block cal-lesson" style="${pos(l.s, l.e)}">${esc(nomeMateria(l.materiaId))}<small>${l.da}–${l.a}</small></div>`));
    const pr = pranzoGiorno(i);
    if (pr.da && pr.a) blocks.push(`<div class="cal-block cal-lesson" style="${pos(toMin(pr.da), toMin(pr.a))}">Pranzo<small>${pr.da}–${pr.a}</small></div>`);
    occorrenzeFissi(day).forEach(f => blocks.push(`<div class="cal-block cal-fisso ${fissoSel && fissoSel.id === f.id && fissoSel.day === day ? 'sel' : ''}" style="${pos(f.s, f.e)}" onclick="handleFissoEdit('${f.id}','${day}')">${esc(f.nome)}<small>${f.da}–${f.a}${f.mod ? ' ✎' : ''}</small></div>`));
    ((byDay[day] || {}).sessions || []).forEach(s => {
      const fatto = !!pianoFatti[`${day}_${s.id}`];
      s.blocks.forEach(b => blocks.push(`<div class="cal-block cal-study ${fatto ? 'fatto' : ''} ${s.pinned ? 'fissata' : ''} ${pianoEditId === s.id && pianoEditDay === day ? 'sel' : ''}" data-tipo="${s.it.tipo}" data-id="${s.id}" data-day="${day}" style="${pos(b.s, b.e)}" onclick="handlePianoEdit('${s.id}','${day}')">${s.pinned ? '📌 ' : ''}${esc(nomeMateria(s.it.materiaId))}<small>${fmtMin(b.s)} · ${b.e - b.s} min</small></div>`));
    });
    if (day === oggi) blocks.push(rigaOraHtml());
    cols += `<div class="cal-col ${day === oggi ? 'oggi' : ''} ${inVacanza(day) ? 'vac' : ''}" data-day="${day}"><div class="cal-head">${GIORNI[i]} ${parseInt(day.slice(8), 10)}</div><div class="cal-body" style="height:${(H1 - H0) * PX}px">${blocks.join('')}</div></div>`;
  }
  document.getElementById('piano-grid').innerHTML = cols;
  document.getElementById('week-label').textContent = `${fmtDate(lun)} – ${fmtDate(addDays(lun, 6))}`;
}
function fmtMin(m) { return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
function renderPianoEdit() {
  if (fissoSel) { renderFissoEdit(); return; }
  const box = document.getElementById('piano-edit');
  const it = pianoEditId && diarioData[pianoEditId];
  if (!it) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  box.classList.remove('hidden');
  const manuale = durateData[pianoEditId] != null;
  box.innerHTML = `<div class="piano-edit-title">${esc(nomeMateria(it.materiaId))} · ${it.tipo} del ${fmtDate(it.data)}</div>
    <p class="panel-hint">${esc(it.note)}<br>Quanti minuti in totale pensi ti serviranno? ${manuale ? 'Stai usando una tua stima.' : 'Ora è una stima automatica.'}</p>
    <div class="field-row field-row-add">
      <input type="number" id="piano-edit-min" min="15" max="1200" step="15" value="${durataTask(pianoEditId, it)}" />
      <button class="btn btn-primary" onclick="handlePianoSalvaDurata()">Salva</button>
    </div>
    ${htmlSessione()}
    <div class="field-row">
      ${manuale ? '<button class="btn btn-text" onclick="handlePianoResetDurata()">Torna alla stima automatica</button>' : ''}
      <button class="btn btn-text" onclick="handlePianoEdit(null)">Chiudi</button>
    </div>`;
}
window.handlePianoEdit = (id, day) => {
  if (Date.now() - ultimoDrag < 400) return; // il rilascio di un trascinamento non deve aprire il pannello
  fissoSel = null;
  if (id === null || (pianoEditId === id && pianoEditDay === (day || null))) { pianoEditId = null; pianoEditDay = null; }
  else { pianoEditId = id; pianoEditDay = day || null; }
  renderPiano();
};
window.handlePianoSalvaDurata = async () => {
  const v = Math.max(15, Math.min(1200, parseInt(document.getElementById('piano-edit-min').value, 10) || 0));
  await set(ref(db, `${ROOT}/${currentUser.uid}/piano/durate/${pianoEditId}`), arrotonda15(v));
};
window.handlePianoResetDurata = () => remove(ref(db, `${ROOT}/${currentUser.uid}/piano/durate/${pianoEditId}`));

// ── CALENDARIO MENSILE (HOME) ─────────────────────────────────
function renderCalendario() {
  const box = document.getElementById('cal-box');
  if (!box) return;
  if (!calMonth) { const n = new Date(); calMonth = new Date(n.getFullYear(), n.getMonth(), 1); }
  if (!calSel) calSel = todayISO();
  const y = calMonth.getFullYear(), m = calMonth.getMonth(), off = (new Date(y, m, 1).getDay() + 6) % 7;
  const byDay = {};
  for (const [id, it] of Object.entries(diarioData)) {
    const fine = it.tipo === 'Vacanze' && it.dataFine ? it.dataFine : it.data;
    for (let d = it.data, n = 0; d <= fine && n < 120; d = addDays(d, 1), n++) (byDay[d] = byDay[d] || []).push({ id, ...it });
  }
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(y, m, 1 - off + i), iso = localISO(d), its = byDay[iso] || [];
    cells += `<button class="cal-day ${d.getMonth() !== m ? 'fuori' : ''} ${iso === todayISO() ? 'oggi' : ''} ${iso === calSel ? 'sel' : ''}" onclick="handleCalDay('${iso}')"><span>${d.getDate()}</span><span class="cal-dots">${its.slice(0, 4).map(x => `<i class="dot-${x.tipo}"></i>`).join('')}</span></button>`;
  }
  const sel = byDay[calSel] || [];
  box.innerHTML = `<div class="cal-nav"><button class="icon-btn" onclick="handleCalNav(-1)" title="Mese precedente">‹</button><strong>${calMonth.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}</strong><button class="icon-btn" onclick="handleCalNav(1)" title="Mese successivo">›</button></div>
    <div class="cal-weekdays">${GIORNI.map(g => `<span>${g}</span>`).join('')}</div><div class="cal-grid">${cells}</div>
    <div class="section-header"><h2>${labelGiorno(calSel)}</h2></div>
    <div class="items-list">${sel.length ? sel.map(buildCard).join('') : '<div class="empty-state"><p>Nessun impegno in questo giorno.</p></div>'}</div>`;
}
window.handleCalDay = (iso) => { calSel = iso; renderCalendario(); };
window.handleCalNav = (n) => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + n, 1); renderCalendario(); };

// ── TEMA ──────────────────────────────────────────────────────
function applicaTema(t) {
  const r = document.documentElement;
  if (t === 'dark' || t === 'light') r.dataset.theme = t; else delete r.dataset.theme;
}

// ── IMPEGNI FISSI ─────────────────────────────────────────────
function descrizioneFisso(f) {
  const quando = f.ric === 'una' ? fmtDate(f.data) : String(f.giorni).split(',').filter(x => x !== '').map(n => GIORNI[+n]).join(' ');
  return `${esc(f.nome)} · ${quando} · ${f.da}–${f.a}`;
}
function renderFissi() {
  const box = document.getElementById('fissi-list');
  if (!box) return;
  const ids = Object.keys(fissiData);
  box.innerHTML = ids.length
    ? ids.map(id => `<div class="orario-day"><span class="orario-chip">${descrizioneFisso(fissiData[id])}<button onclick="handleEliminaFisso('${id}')" title="Elimina">×</button></span></div>`).join('')
    : '<p class="panel-hint">Nessun impegno fisso inserito.</p>';
}
function renderFissoEdit() {
  const box = document.getElementById('piano-edit');
  const f = fissiData[fissoSel.id];
  if (!f) { fissoSel = null; box.classList.add('hidden'); box.innerHTML = ''; return; }
  const ex = (f.eccezioni || {})[fissoSel.day] || {};
  box.classList.remove('hidden');
  box.innerHTML = `<div class="piano-edit-title">${esc(f.nome)} · ${labelGiorno(fissoSel.day)}</div>
    <p class="panel-hint">${f.ric === 'una' ? 'Impegno singolo.' : 'Impegno ricorrente: puoi cambiare solo questo giorno o tutta la serie.'}${ex.annullato ? ' (saltato)' : ''}</p>
    <div class="field-row"><input type="time" id="fisso-da" value="${ex.da || f.da}" /><input type="time" id="fisso-a" value="${ex.a || f.a}" /></div>
    <div class="field-row">
      <button class="btn btn-primary" onclick="handleFissoSalva('giorno')">${f.ric === 'una' ? 'Salva' : 'Solo questo giorno'}</button>
      ${f.ric === 'una' ? '' : '<button class="btn btn-secondary" onclick="handleFissoSalva(\'serie\')">Tutta la serie</button>'}
    </div>
    <div class="field-row">
      ${f.ric === 'una' ? '' : '<button class="btn btn-text" onclick="handleFissoSalta()">Salta questo giorno</button>'}
      ${ex.da || ex.annullato ? '<button class="btn btn-text" onclick="handleFissoRipristina()">Ripristina</button>' : ''}
      <button class="btn btn-text" onclick="handleEliminaFisso(\'' + fissoSel.id + '\')">Elimina</button>
      <button class="btn btn-text" onclick="handleFissoEdit(null)">Chiudi</button>
    </div>`;
}
const fissoRef = (...p) => ref(db, `${ROOT}/${currentUser.uid}/fissi/${p.join('/')}`);
window.handleFissoEdit = (id, day) => {
  const stessa = !id || (fissoSel && fissoSel.id === id && fissoSel.day === day);
  fissoSel = stessa ? null : { id, day };
  pianoEditId = null;
  renderPiano();
};
window.handleFissoSalva = async (modo) => {
  const da = document.getElementById('fisso-da').value, a = document.getElementById('fisso-a').value;
  if (!da || !a || toMin(a) <= toMin(da)) { alert("L'ora di fine deve essere dopo quella di inizio."); return; }
  const f = fissiData[fissoSel.id];
  if (modo === 'serie' || f.ric === 'una') { await update(fissoRef(fissoSel.id), { da, a }); await remove(fissoRef(fissoSel.id, 'eccezioni', fissoSel.day)); }
  else await set(fissoRef(fissoSel.id, 'eccezioni', fissoSel.day), { da, a });
};
window.handleFissoSalta = () => set(fissoRef(fissoSel.id, 'eccezioni', fissoSel.day), { annullato: true });
window.handleFissoRipristina = () => remove(fissoRef(fissoSel.id, 'eccezioni', fissoSel.day));
window.handleEliminaFisso = async (id) => {
  if (!confirm('Eliminare questo impegno (tutta la serie)?')) return;
  if (fissoSel && fissoSel.id === id) fissoSel = null;
  await remove(fissoRef(id));
};

// ── PROMEMORIA SESSIONI DI STUDIO ─────────────────────────────
function avviaPromemoriaPiano() { if (pianoTimer) return; controllaPromemoriaPiano(); pianoTimer = setInterval(controllaPromemoriaPiano, 60 * 1000); }
function fermaPromemoriaPiano() { if (pianoTimer) { clearInterval(pianoTimer); pianoTimer = null; } }
function controllaPromemoriaPiano() {
  if (!notifichePianoAttive || !('Notification' in window) || Notification.permission !== 'granted') return;
  const oggi = todayISO();
  const g = generaPiano({ ignoraOra: true }).giorni.find(x => x.day === oggi); // promemoria: orari del piano originale
  if (!g) return;
  const n = new Date(), adesso = n.getHours() * 60 + n.getMinutes();
  const k = `diario_notif_piano_${oggi}`;
  const gia = new Set(JSON.parse(localStorage.getItem(k) || '[]'));
  for (const s of g.sessions) {
    const b = s.blocks[0];
    if (!b || pianoFatti[`${oggi}_${s.id}`]) continue;
    const key = `${s.id}_${b.s}`;
    if (!gia.has(key) && adesso >= b.s - 5 && adesso < b.e) {
      new Notification(`Studio alle ${fmtMin(b.s)}: ${nomeMateria(s.it.materiaId)}`, { body: `${s.it.tipo} · ${s.min} min${s.it.note ? ' · ' + s.it.note : ''}` });
      gia.add(key);
    }
  }
  localStorage.setItem(k, JSON.stringify([...gia]));
}

// ── STUDIO IN VACANZA ─────────────────────────────────────────
function renderVacanze() {
  const box = document.getElementById('vac-giorni');
  if (!box) return;
  box.innerHTML = GIORNI.map((g, i) => `<label class="piano-giorno"><span>${g}</span><input type="number" min="0" max="600" step="15" value="${vacanzeMinuti[i]}" data-i="${i}" /></label>`).join('');
  box.querySelectorAll('input').forEach(inp => inp.addEventListener('change', async () => {
    const arr = [...vacanzeMinuti];
    arr[+inp.dataset.i] = Math.max(0, Math.min(600, parseInt(inp.value, 10) || 0));
    await set(ref(db, `${ROOT}/${currentUser.uid}/impostazioni/vacanzeMinuti`), arr);
  }));
  document.getElementById('vac-modo').value = vacanzeModo;
}

// ── MODALITÀ DEL PIANO ────────────────────────────────────────
function renderModo() {
  const el = id => document.getElementById(id);
  if (!el('modo-select')) return;
  el('modo-select').value = pianoModo.modo;
  el('modo-giorni').value = String(pianoModo.giorni);
  el('modo-sessione').value = String(pianoModo.sessione);
  el('modo-giorni-wrap').classList.toggle('hidden', pianoModo.modo !== 'compatta');
  el('modo-hint').textContent = pianoModo.modo === 'compatta'
    ? `Ogni impegno viene studiato in ${pianoModo.giorni === 1 ? 'un solo giorno' : 'due giorni'}, gli ultimi utili prima della scadenza, in sessioni da ${pianoModo.sessione} minuti.`
    : `Lo studio è diviso su più giorni, a sessioni da ${pianoModo.sessione} minuti, per arrivare alla scadenza senza accumulare.`;
}
async function salvaModo() {
  const el = id => document.getElementById(id);
  await set(ref(db, `${ROOT}/${currentUser.uid}/impostazioni/pianoModo`), { modo: el('modo-select').value, giorni: Number(el('modo-giorni').value), sessione: Number(el('modo-sessione').value) });
}

// ── BANNER NOVITÀ ─────────────────────────────────────────────
const NOVITA = [
  'Calendario mensile degli impegni (Home → Calendario) e tab Completati.',
  'Piano di studio automatico, anche in vista settimanale, con tempi modificabili.',
  'Modalità del piano: compatta (1–2 giorni) oppure distribuita, con sessioni di durata a scelta.',
  'Orario scolastico, impegni fissi e pausa pranzo diversa per ogni giorno.',
  'Nuova tipologia Vacanze, con periodo dal–al.',
  'Voti: media generale a cerchio colorato, pesi, andamento e simulatore.',
  'Modifica degli impegni, tema scuro e sfondi che cambiano con le festività.',
  "Puoi installare l'app sul telefono (Installa app / Aggiungi a Home)."
];
function mostraNovita() {
  const ov = document.getElementById('novita-overlay');
  if (!ov || novitaVista === undefined || novitaVista === APP_VERSION) return;
  if (Object.keys(materieMap).length === 0) return; // account nuovo: niente banner
  document.getElementById('novita-list').innerHTML = NOVITA.map(t => `<li>${esc(t)}</li>`).join('');
  ov.classList.remove('hidden');
}

// ── SPOSTARE LE SESSIONI DEL PIANO ────────────────────────────
function mostraToast(msg) {
  const el = document.getElementById('piano-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(mostraToast.t);
  mostraToast.t = setTimeout(() => el.classList.add('hidden'), 3500);
}
function ultimoGiornoStudio(it) { const p = addDays(it.data, -1), oggi = todayISO(); return p < oggi ? oggi : p; }
function sessioneNelPiano(id, day) { const g = ultimoPiano.giorni.find(x => x.day === day); return g ? g.sessions.find(x => x.id === id) : undefined; }
const pianoRef = () => ref(db, `${ROOT}/${currentUser.uid}/piano`);

// Sposta la sessione di un impegno; restituisce un messaggio d'errore oppure null se è andato tutto bene.
async function spostaSessione(id, dayDa, dayA, start) {
  const it = diarioData[id], oggi = todayISO();
  const ses = sessioneNelPiano(id, dayDa);
  if (!it || !ses || ses.fatta) return 'Questa sessione non si può spostare.';
  if (dayA < oggi) return 'Non puoi spostare una sessione nel passato.';
  if (dayA > ultimoGiornoStudio(it)) return `Oltre la scadenza (${fmtDate(it.data)}) non ha senso studiare: scegli un giorno prima.`;
  let min = ses.min;
  const esistente = sessioneNelPiano(id, dayA);
  if (dayA !== dayDa && esistente) { if (esistente.fatta) return 'Quel giorno questa sessione è già stata fatta.'; min += esistente.min; }
  start = Math.round(Math.max(GH0, Math.min(start, GH1 - min)) / 15) * 15;
  if (dayA === oggi) { const n = new Date(); if (start < n.getHours() * 60 + n.getMinutes()) return "Quell'orario è già passato."; }
  const fine = start + min;
  const occupato = (inVacanza(dayA) ? [] : lezioniGiorno(dowIdx(dayA))).map(l => [l.s, l.e, 'una lezione'])
    .concat(occorrenzeFissi(dayA).map(f => [f.s, f.e, `l'impegno "${f.nome}"`]));
  const pg = ultimoPiano.giorni.find(x => x.day === dayA);
  if (pg) pg.sessions.forEach(x => { if ((x.fatta || x.pinned) && x.id !== id) x.blocks.forEach(b => occupato.push([b.s, b.e, "un'altra sessione fissata"])); });
  const conflitto = occupato.find(([s, e]) => start < e && fine > s);
  if (conflitto) return `In quell'orario c'è già ${conflitto[2]}.`;
  const ups = {};
  ups[`spostate/${dayA}_${id}`] = { s: start, min };
  if (dayA !== dayDa) { ups[`spostate/${dayDa}_${id}`] = null; ups[`evita/${dayDa}_${id}`] = true; }
  ups[`evita/${dayA}_${id}`] = null;
  await update(pianoRef(), ups);
  return null;
}

// Trascinamento con il mouse nella griglia settimanale
function iniziaDrag(e) {
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  const b = e.target.closest('.cal-study');
  if (!b || b.classList.contains('fatto') || !b.dataset.id) return;
  const st = { id: b.dataset.id, day: b.dataset.day, x0: e.clientX, y0: e.clientY, offY: e.clientY - b.getBoundingClientRect().top, moved: false };
  const move = (ev) => {
    if (!st.moved && Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) < 6) return;
    st.moved = true;
    b.classList.add('trascinando');
    b.style.transform = `translate(${ev.clientX - st.x0}px, ${ev.clientY - st.y0}px)`;
  };
  const up = async (ev) => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    if (!st.moved) return; // un semplice clic apre il pannello
    ultimoDrag = Date.now();
    b.classList.remove('trascinando');
    b.style.transform = '';
    const col = [...document.querySelectorAll('#piano-grid .cal-col[data-day]')].find(c => { const r = c.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right; });
    if (!col) return;
    const rb = col.querySelector('.cal-body').getBoundingClientRect();
    const start = GH0 + (ev.clientY - st.offY - rb.top) / GPX;
    try {
      const err = await spostaSessione(st.id, st.day, col.dataset.day, start);
      mostraToast(err || 'Sessione spostata.');
    } catch (er) { mostraToast('Non sono riuscito a spostarla. Riprova.'); }
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
}

// Sezione del pannello di modifica: sposta, salta o ripristina
function htmlSessione() {
  const id = pianoEditId, day = pianoEditDay, it = diarioData[id];
  if (!it) return '';
  let h = '';
  const ses = day ? sessioneNelPiano(id, day) : undefined;
  if (ses) {
    h += `<h3 class="panel-subtitle">Questa sessione · ${labelGiorno(day)}${ses.pinned ? ' (spostata da te)' : ''}</h3>
      <p class="panel-hint">${ses.fatta ? 'Sessione già fatta.' : 'Trascinala nella griglia (vista Settimana, con il mouse) oppure spostala da qui.'}</p>`;
    if (!ses.fatta) h += `<div class="field-row"><input type="date" id="sp-data" min="${todayISO()}" max="${ultimoGiornoStudio(it)}" value="${day}" /><input type="time" id="sp-ora" step="900" value="${fmtMin(ses.blocks[0] ? ses.blocks[0].s : 540)}" /></div>
      <div class="field-row"><button class="btn btn-primary" onclick="handleSpostaDaForm()">Sposta</button><button class="btn btn-secondary" onclick="handleSaltaGiorno()">Non studiare in questo giorno</button></div>
      ${ses.pinned ? '<button class="btn btn-text" onclick="handleRipristinaSessione()">Torna alla posizione automatica</button>' : ''}`;
  }
  const saltati = Object.keys(pianoEvita).filter(k => k.slice(11) === id && k.slice(0, 10) >= todayISO()).sort();
  if (saltati.length) h += `<h3 class="panel-subtitle">Giorni saltati</h3><div class="orario-day">${saltati.map(k => `<span class="orario-chip">${labelGiorno(k.slice(0, 10))}<button onclick="handleRipristinaEvita('${k}')" title="Ripristina questo giorno">↺</button></span>`).join('')}</div>`;
  return h;
}
window.handleSpostaDaForm = async () => {
  const day = document.getElementById('sp-data').value, ora = document.getElementById('sp-ora').value;
  if (!day || !ora) { mostraToast('Scegli il giorno e l\'ora.'); return; }
  const err = await spostaSessione(pianoEditId, pianoEditDay, day, toMin(ora));
  if (err) { mostraToast(err); return; }
  pianoEditDay = day;
  mostraToast('Sessione spostata.');
  renderPiano();
};
window.handleSaltaGiorno = async () => {
  const k = `${pianoEditDay}_${pianoEditId}`;
  await update(pianoRef(), { [`evita/${k}`]: true, [`spostate/${k}`]: null });
  pianoEditId = null; pianoEditDay = null;
  mostraToast('Va bene: in quel giorno non si studia. Il piano si riorganizza.');
};
window.handleRipristinaSessione = () => update(pianoRef(), { [`spostate/${pianoEditDay}_${pianoEditId}`]: null });
window.handleRipristinaEvita = (k) => update(pianoRef(), { [`evita/${k}`]: null });

// ── MODIFICA IMPEGNO ──────────────────────────────────────────
function fineModifica() {
  editingId = null;
  document.getElementById('add-title').textContent = 'Nuovo impegno';
  document.getElementById('add-submit').textContent = 'Aggiungi impegno';
  document.getElementById('btn-annulla-modifica').classList.add('hidden');
  document.getElementById('form-note').value = '';
}
function aggiornaFormTipo() {
  const vac = document.getElementById('form-tipo').value === 'Vacanze';
  const on = (el, f) => { if (el) f(el); };
  on(document.getElementById('form-materia').closest('.field'), el => el.classList.toggle('hidden', vac));
  on(document.getElementById('field-data-fine'), el => el.classList.toggle('hidden', !vac));
  on(document.getElementById('date-shortcuts'), el => el.classList.toggle('hidden', vac));
  document.querySelector('label[for="form-data"]').textContent = vac ? 'Dal' : 'Data';
  document.getElementById('form-note').required = !vac;
  document.getElementById('form-note').placeholder = vac ? 'Es. Vacanze di Natale (facoltativo)' : "Cosa c'è da fare?";
  const fine = document.getElementById('form-data-fine'), ini = document.getElementById('form-data').value;
  if (fine && vac && ini && (!fine.value || fine.value < ini)) fine.value = ini;
}
function inVacanza(day) { return Object.values(diarioData).some(x => x.tipo === 'Vacanze' && day >= x.data && day <= (x.dataFine || x.data)); }
window.handleEditDiario = (id) => {
  try {
    const it = diarioData[id];
    if (!it) return;
    const val = (el, v) => { const x = document.getElementById(el); if (x) x.value = v; };
    const txt = (el, v) => { const x = document.getElementById(el); if (x) x.textContent = v; };
    editingId = id;
    if (it.materiaId) val('form-materia', it.materiaId);
    val('form-tipo', it.tipo);
    val('form-data', it.data);
    val('form-data-fine', it.dataFine || '');
    aggiornaFormTipo();
    val('form-note', it.note || '');
    txt('add-title', 'Modifica impegno');
    txt('add-submit', 'Salva modifiche');
    const ann = document.getElementById('btn-annulla-modifica'); if (ann) ann.classList.remove('hidden');
    const err = document.getElementById('add-error'); if (err) err.classList.add('hidden');
    showTab('add');
  } catch (e) {
    console.error(e);
    alert('Impossibile aprire la modifica: ' + e.message);
  }
};

// ── DETTAGLIO VOTO ────────────────────────────────────────────
window.handleVotoDettaglio = (id) => {
  const v = votiData[id];
  if (!v) return;
  document.getElementById('voto-dettaglio').innerHTML = `
    <span class="novita-badge">Voto</span>
    <div class="voto-grande tnum">${esc(v.voto)}</div>
    <h2>${esc(nomeMateria(v.materiaId))}</h2>
    <ul class="voto-dettagli">
      <li><strong>Data:</strong> ${v.data ? fmtDate(v.data) : 'non indicata'}</li>
      <li><strong>Tipo:</strong> ${esc(v.tipo || 'non indicato')}</li>
      <li><strong>Peso:</strong> ${esc(Number(v.peso) || 1)}</li>
    </ul>
    <div class="field-row">
      <button class="btn btn-text" onclick="chiudiVotoDettaglio()">Chiudi</button>
      <button class="btn btn-secondary" onclick="eliminaVotoDettaglio('${id}')">Elimina voto</button>
    </div>`;
  document.getElementById('voto-overlay').classList.remove('hidden');
};
window.chiudiVotoDettaglio = () => document.getElementById('voto-overlay').classList.add('hidden');
window.eliminaVotoDettaglio = (id) => {
  const v = votiData[id];
  chiudiVotoDettaglio();
  if (v) handleDeleteVoto(id, v.voto);
};

// ── MAIUSCOLA AUTOMATICA ──────────────────────────────────────
function capitalizzaFrasi(s) { return s.replace(/(^\s*|[.!?…]\s+|\n\s*)(\p{Ll})/gu, (m, p, c) => p + c.toUpperCase()); }

// ── HANDLERS GLOBALI ──────────────────────────────────────────
window.handleToggle = (id, field) => toggleDiario(id, field);
window.handleDeleteDiario = (id) => { if (confirm('Eliminare questo impegno?')) deleteDiarioItem(id); };
window.handleDeleteVoto = (id, voto) => { if (confirm(`Eliminare il voto ${voto}?`)) deleteVoto(id); };
window.handleDeleteMateria = (id) => { if (confirm('Eliminare questa materia? I voti e gli impegni collegati resteranno ma senza nome materia.')) deleteMateria(id); };
window.handleToggleCartella = (id) => { cartelleEspanse.has(id) ? cartelleEspanse.delete(id) : cartelleEspanse.add(id); renderArchivio(); };
window.handleDeleteCartella = (id) => { if (confirm('Eliminare questa cartella e tutti i voti salvati al suo interno? Non è recuperabile.')) deleteCartella(id); };
window.handleSalvaVoti = (id) => salvaVotiInCartella(id);
window.handleRiavviaDiario = () => riavviaDiario();
window.handleScaricaCartellaPDF = (id) => exportCartellaPDF(id);

// ── NAVIGAZIONE ───────────────────────────────────────────────
function showTab(tab) {
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
  document.getElementById(`tab-${tab}`).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelector('.tab-content').scrollTo?.(0, 0);
  window.scrollTo(0, 0);
  tabAttiva = tab;
  if (tab === 'piano' && pianoSporco) { pianoSporco = false; renderPianoReale(); }
}
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  document.getElementById(id).classList.remove('hidden');
}

// ── SCHERMATE ─────────────────────────────────────────────────
function renderOnboardingGrid() {
  const grid = document.getElementById('onboarding-grid');
  grid.innerHTML = INDIRIZZI.map(i => `<button type="button" class="indirizzo-card" data-indirizzo="${i}">${i}</button>`).join('');
  grid.querySelectorAll('.indirizzo-card').forEach(btn => {
    btn.onclick = () => {
      selectedIndirizzo = btn.dataset.indirizzo;
      grid.querySelectorAll('.indirizzo-card').forEach(b => b.classList.toggle('selected', b === btn));
      document.getElementById('btn-onboarding-conferma').disabled = false;
    };
  });
}
async function showOnboarding() {
  selectedIndirizzo = null;
  renderOnboardingGrid();
  document.getElementById('btn-onboarding-conferma').disabled = true;
  showScreen('onboarding-screen');
}
async function showApp() {
  document.getElementById('user-badge').textContent = profilo.nome || '';
  document.getElementById('account-nome').textContent = profilo.nome || '';
  document.getElementById('account-email').textContent = currentUser.email || profilo.email;
  const conPw = haPassword();
  document.getElementById('email-form')?.closest('.panel')?.classList.toggle('hidden', !conPw);
  document.getElementById('password-form')?.closest('.panel')?.classList.toggle('hidden', !conPw);
  document.getElementById('google-panel')?.classList.toggle('hidden', conPw);
  document.getElementById('elimina-password')?.closest('.field')?.classList.toggle('hidden', !conPw);
  renderIndirizzoSelect();
  document.getElementById('form-data').value = todayISO();
  document.getElementById('voto-data').value = todayISO();
  showTab('home');
  showScreen('app-screen');
  subscribeAll();
}
function showAuth() {
  unsubscribeAll();
  showScreen('auth-screen');
}

// ── CICLO DI VITA AUTENTICAZIONE ─────────────────────────────
onAuthStateChanged(auth, async (user) => {
  if (!user) { currentUser = null; showAuth(); return; }
  currentUser = user;
  const snap = await get(ref(db, `${ROOT}/${user.uid}/profilo`));
  profilo = snap.val() || { nome: user.displayName || user.email.split('@')[0], email: user.email, onboardingFatto: false };
  if (!snap.val() && user.providerData.some(p => p.providerId === 'google.com')) {
    profilo.createdAt = Date.now();
    await set(ref(db, `${ROOT}/${user.uid}/profilo`), profilo);
  }
  if (snap.val() && user.email && profilo.email !== user.email) {
    profilo.email = user.email;
    update(ref(db, `${ROOT}/${user.uid}/profilo`), { email: user.email }).catch(() => {});
  }
  // Il nome nell'account Firebase serve per le email automatiche (saluto "Buongiorno Nome")
  if (snap.val() && profilo.nome && user.displayName !== profilo.nome) updateProfile(user, { displayName: profilo.nome }).catch(() => {});
  if (!profilo.onboardingFatto) {
    await showOnboarding();
  } else {
    await showApp();
  }
});

// ── EVENTI UI ─────────────────────────────────────────────────
function initEvents() {
  // Switch login/registrazione
  document.getElementById('btn-to-register').onclick = () => {
    document.getElementById('login-section').classList.add('hidden');
    document.getElementById('register-section').classList.remove('hidden');
  };
  document.getElementById('btn-to-login').onclick = () => {
    document.getElementById('register-section').classList.add('hidden');
    document.getElementById('login-section').classList.remove('hidden');
  };

  // Login
  document.getElementById('btn-accedi').onclick = async () => {
    hideError('login-error');
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const err = await doLogin(email, password);
    if (err) showError('login-error', err);
  };
  document.getElementById('btn-reset-password').onclick = async () => {
    const email = document.getElementById('login-email').value.trim();
    if (!email) { showError('login-error', 'Inserisci prima la tua email qui sopra.'); return; }
    try {
      await sendPasswordResetEmail(auth, email);
      hideError('login-error');
      alert('Ti abbiamo inviato una email per reimpostare la password.');
    } catch (e) { showError('login-error', authErrorIt(e.code)); }
  };

  // Registrazione
  document.getElementById('btn-crea').onclick = async () => {
    hideError('register-error');
    const nome = document.getElementById('reg-nome').value;
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;
    const password2 = document.getElementById('reg-password2').value;
    const err = await doRegister(nome, email, password, password2);
    if (err) showError('register-error', err);
  };

  // Onboarding
  document.getElementById('btn-onboarding-conferma').onclick = async () => {
    if (!selectedIndirizzo) return;
    const btn = document.getElementById('btn-onboarding-conferma');
    btn.disabled = true; btn.textContent = 'Preparazione…';
    try {
      await update(ref(db, `${ROOT}/${currentUser.uid}/profilo`), { indirizzo: selectedIndirizzo, onboardingFatto: true });
      if (selectedIndirizzo !== 'Personalizzato') {
        materieMap = {};
        await applyPreset(selectedIndirizzo);
      }
      profilo.onboardingFatto = true;
      profilo.indirizzo = selectedIndirizzo;
      await showApp();
    } catch (e) {
      console.error('Errore di configurazione:', e);
      showError('onboarding-error', `Errore durante la configurazione (${e.code || e.message || 'sconosciuto'}). Riprova.`);
      btn.disabled = false; btn.textContent = 'Continua';
    }
  };

  // Logout
  document.getElementById('btn-logout').onclick = () => { if (confirm('Vuoi uscire?')) signOut(auth); };

  // Export
  document.getElementById('btn-export').onclick = exportPDF;
  document.getElementById('btn-simula').onclick = simulaVoto;
  document.getElementById('btn-annulla-modifica').onclick = () => { fineModifica(); showTab('home'); };

  // Home: lista / calendario
  const impostaVistaHome = (v) => {
    homeVista = v === 'calendario' ? 'calendario' : 'lista';
    try { localStorage.setItem('diario_vista_home', homeVista); } catch (e) {}
    document.querySelectorAll('[data-hview]').forEach(x => x.classList.toggle('active', x.dataset.hview === homeVista));
    document.getElementById('home-lista').classList.toggle('hidden', homeVista !== 'lista');
    document.getElementById('home-calendario').classList.toggle('hidden', homeVista !== 'calendario');
    if (homeVista === 'calendario') renderCalendario();
  };
  document.querySelectorAll('[data-hview]').forEach(b => b.onclick = () => impostaVistaHome(b.dataset.hview));
  let vistaSalvata = 'lista';
  try { vistaSalvata = localStorage.getItem('diario_vista_home') || 'lista'; } catch (e) {}
  impostaVistaHome(vistaSalvata); // ripristina l'ultima vista scelta
  // Piano: lista / settimana
  try { pianoVista = localStorage.getItem('diario_vista_piano') === 'settimana' ? 'settimana' : 'lista'; } catch (e) {}
  document.querySelectorAll('[data-pview]').forEach(b => b.onclick = () => {
    pianoVista = b.dataset.pview;
    try { localStorage.setItem('diario_vista_piano', pianoVista); } catch (e) {}
    renderPiano();
  });
  document.getElementById('btn-week-prev').onclick = () => { pianoWeek--; renderPiano(); };
  document.getElementById('btn-week-next').onclick = () => { pianoWeek++; renderPiano(); };
  // Orario scolastico
  document.getElementById('btn-aggiungi-lezione').onclick = async () => {
    hideError('orario-error');
    const materiaId = document.getElementById('orario-materia').value;
    const da = document.getElementById('orario-da').value, a = document.getElementById('orario-a').value;
    if (!materiaId) { showError('orario-error', 'Aggiungi prima una materia.'); return; }
    if (!da || !a || toMin(a) <= toMin(da)) { showError('orario-error', "L'ora di fine deve essere dopo quella di inizio."); return; }
    await push(ref(db, `${ROOT}/${currentUser.uid}/orario`), { giorno: Number(document.getElementById('orario-giorno').value), da, a, materiaId });
  };
  document.getElementById('form-tipo').onchange = aggiornaFormTipo;
  document.getElementById('form-data').addEventListener('change', aggiornaFormTipo);
  ['modo-select', 'modo-giorni', 'modo-sessione'].forEach(id => { document.getElementById(id).onchange = salvaModo; });
  document.getElementById('btn-novita-ok').onclick = async () => {
    document.getElementById('novita-overlay').classList.add('hidden');
    novitaVista = APP_VERSION;
    await update(ref(db, `${ROOT}/${currentUser.uid}/impostazioni`), { novitaVista: APP_VERSION });
  };
  // Maiuscola automatica a inizio frase (note, materie, impegni fissi)
  ['form-note', 'nuova-materia-input', 'nf-nome'].forEach(id => document.getElementById(id).setAttribute('autocapitalize', 'sentences'));
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (e.isComposing || !el.matches || !el.matches('#form-note, #nuova-materia-input, #nf-nome, .materia-input')) return;
    const nuovo = capitalizzaFrasi(el.value);
    if (nuovo === el.value) return;
    const p = el.selectionStart, q = el.selectionEnd;
    el.value = nuovo;
    try { el.setSelectionRange(p, q); } catch (err) {}
  });
  document.getElementById('voto-overlay').addEventListener('click', (e) => { if (e.target.id === 'voto-overlay') chiudiVotoDettaglio(); });
  // Cambio email
  document.getElementById('email-form').onsubmit = async (e) => {
    e.preventDefault();
    hideError('em-error');
    const ok = document.getElementById('em-success'); ok.classList.add('hidden');
    const pw = document.getElementById('em-password').value;
    const nuova = document.getElementById('em-nuova').value.trim();
    if (!pw || !nuova) { showError('em-error', 'Compila tutti i campi.'); return; }
    if (nuova.toLowerCase() === (currentUser.email || '').toLowerCase()) { showError('em-error', 'Questa è già la tua email.'); return; }
    try {
      await reauthenticateWithCredential(currentUser, EmailAuthProvider.credential(currentUser.email, pw));
      await verifyBeforeUpdateEmail(currentUser, nuova);
      document.getElementById('em-password').value = '';
      ok.textContent = `Ti abbiamo inviato un link di conferma a ${nuova}. Aprilo per completare il cambio (controlla anche lo spam).`;
      ok.classList.remove('hidden');
    } catch (err) { showError('em-error', authErrorIt(err.code)); }
  };
  document.getElementById('vac-modo').onchange = (e) => set(ref(db, `${ROOT}/${currentUser.uid}/impostazioni/vacanzeModo`), e.target.value);
  document.getElementById('disp-section').addEventListener('change', () => document.getElementById('btn-salva-disp').click());
  const btnGoogle = document.getElementById('btn-google');
  if (btnGoogle) btnGoogle.onclick = async () => {
    hideError('google-error');
    const err = await doGoogle();
    if (err) showError('google-error', err);
  };
  document.getElementById('piano-grid').addEventListener('pointerdown', iniziaDrag);
  // Impegni fissi
  const nfRic = document.getElementById('nf-ric');
  nfRic.onchange = () => {
    document.getElementById('nf-giorni').classList.toggle('hidden', nfRic.value === 'una');
    document.getElementById('nf-data-row').classList.toggle('hidden', nfRic.value !== 'una');
  };
  document.getElementById('btn-aggiungi-fisso').onclick = async () => {
    hideError('fissi-error');
    const nome = document.getElementById('nf-nome').value.trim(), ric = nfRic.value;
    const da = document.getElementById('nf-da').value, a = document.getElementById('nf-a').value;
    const giorni = [...document.querySelectorAll('#nf-giorni input:checked')].map(x => x.value).join(',');
    const data = document.getElementById('nf-data').value;
    if (!nome) { showError('fissi-error', 'Dai un nome all\'impegno.'); return; }
    if (!da || !a || toMin(a) <= toMin(da)) { showError('fissi-error', "L'ora di fine deve essere dopo quella di inizio."); return; }
    if (ric === 'sett' && !giorni) { showError('fissi-error', 'Scegli almeno un giorno della settimana.'); return; }
    if (ric === 'una' && !data) { showError('fissi-error', 'Scegli la data.'); return; }
    await push(ref(db, `${ROOT}/${currentUser.uid}/fissi`), ric === 'una' ? { nome, ric, data, da, a } : { nome, ric, giorni, da, a, dal: todayISO() });
    document.getElementById('nf-nome').value = '';
    document.querySelectorAll('#nf-giorni input').forEach(x => { x.checked = false; });
  };
  // Promemoria sessioni di studio
  document.getElementById('toggle-notifiche-piano').addEventListener('change', async (e) => {
    const statusEl = document.getElementById('notifiche-status');
    statusEl.classList.add('hidden');
    if (e.target.checked) {
      const perm = ('Notification' in window) ? await Notification.requestPermission() : 'denied';
      if (perm !== 'granted') {
        e.target.checked = false;
        statusEl.textContent = 'Permesso negato o non supportato. Puoi attivarlo dalle impostazioni del browser.';
        statusEl.classList.remove('hidden'); statusEl.classList.add('notice-error');
        return;
      }
    }
    await update(ref(db, `${ROOT}/${currentUser.uid}/impostazioni`), { notifichePiano: e.target.checked });
  });
  // Disponibilità
  document.getElementById('btn-salva-disp').onclick = async () => {
    hideError('disp-error');
    const v = id => document.getElementById(id).value;
    const pranzo = {}; let pranzoOk = true, incompleta = false;
    document.querySelectorAll('#disp-pranzo-giorni .pranzo-row').forEach((row, i) => {
      const [da, a] = [...row.querySelectorAll('input')].map(x => x.value);
      if ((da && !a) || (!da && a)) incompleta = true;
      else if (da && toMin(a) <= toMin(da)) pranzoOk = false;
      pranzo[i] = { da, a };
    });
    if (incompleta) return; // riga a metà: aspetta che l'utente la completi
    if (!pranzoOk) { showError('disp-error', 'Pausa pranzo: indica inizio e fine (la fine dopo l\'inizio) oppure lascia entrambi vuoti.'); return; }
    const nuovo = { pranzo, inizio: v('disp-inizio'), fine: v('disp-fine'), margine: Math.max(0, Math.min(120, parseInt(v('disp-margine'), 10) || 0)) };
    if (!nuovo.inizio || !nuovo.fine) { showError('disp-error', 'Compila tutti gli orari.'); return; }
    if (toMin(nuovo.fine) - toMin(nuovo.inizio) < 60) { showError('disp-error', 'Controlla gli orari: la fine deve venire dopo l\'inizio.'); return; }
    await set(ref(db, `${ROOT}/${currentUser.uid}/impostazioni/disponibilita`), nuovo);
  };
  // Tema
  const temaSel = document.getElementById('tema-select');
  try { temaSel.value = localStorage.getItem('diario_tema') || 'auto'; } catch (e) {}
  temaSel.onchange = () => {
    try { localStorage.setItem('diario_tema', temaSel.value); } catch (e) {}
    applicaTema(temaSel.value);
  };

  // Navigazione tab (side-nav + bottom-nav condividono data-tab)
  document.querySelectorAll('.nav-btn').forEach(btn => { btn.onclick = () => showTab(btn.dataset.tab); });

  // Ricerca e filtri home
  document.getElementById('search-input').oninput = (e) => { searchQuery = e.target.value; renderHome(); };
  document.querySelectorAll('.chip').forEach(chip => {
    chip.onclick = () => {
      activeFilter = chip.dataset.filter;
      document.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === chip));
      renderHome();
    };
  });

  // Aggiungi impegno
  document.getElementById('add-form').onsubmit = async (e) => {
    e.preventDefault();
    hideError('add-error');
    const tipo = document.getElementById('form-tipo').value;
    const vac = tipo === 'Vacanze';
    const materiaId = vac ? '' : document.getElementById('form-materia').value;
    if (!vac && !materiaId) { showError('add-error', 'Aggiungi prima una materia in Impostazioni.'); return; }
    const data = document.getElementById('form-data').value;
    const note = document.getElementById('form-note').value.trim() || (vac ? 'Vacanze' : '');
    const dataFine = vac ? document.getElementById('form-data-fine').value : '';
    if (!data || !note) { showError('add-error', 'Compila data e note.'); return; }
    if (vac && (!dataFine || dataFine < data)) { showError('add-error', 'Indica il periodo: la data finale deve essere uguale o dopo quella iniziale.'); return; }
    if (editingId) {
      await update(ref(db, `${ROOT}/${currentUser.uid}/diario/${editingId}`), { materiaId, tipo, data, note, dataFine: vac ? dataFine : null });
      fineModifica();
    } else {
      await addDiarioItem({ materiaId, tipo, data, note, dataFine: vac ? dataFine : null });
      document.getElementById('form-note').value = '';
    }
    showTab('home');
  };

  // Aggiungi voto
  document.getElementById('voto-form').onsubmit = async (e) => {
    e.preventDefault();
    hideError('voto-error');
    const materiaId = document.getElementById('voto-materia').value;
    if (!materiaId) { showError('voto-error', 'Aggiungi prima una materia in Impostazioni.'); return; }
    const voto = parseFloat(document.getElementById('voto-value').value);
    if (!(voto >= 1 && voto <= 10)) { showError('voto-error', 'Inserisci un voto tra 1 e 10.'); return; }
    const peso = parseFloat(document.getElementById('voto-peso').value) || 1;
    if (peso < 0.5 || peso > 3) { showError('voto-error', 'Il peso deve essere tra 0.5 e 3.'); return; }
    await addVoto(materiaId, voto, {
      data: document.getElementById('voto-data').value || todayISO(),
      tipo: document.getElementById('voto-tipo').value,
      peso
    });
    document.getElementById('voto-value').value = '';
  };

  // Archivio — nuova cartella
  document.getElementById('btn-aggiungi-cartella').onclick = () => {
    const inp = document.getElementById('nuova-cartella-input');
    const nome = inp.value.trim();
    if (!nome) return;
    addCartella(nome);
    inp.value = '';
  };
  document.getElementById('nuova-cartella-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); document.getElementById('btn-aggiungi-cartella').click(); }
  });

  // Inserisci — scorciatoie data
  document.querySelectorAll('#date-shortcuts .chip-sm').forEach(btn => {
    btn.onclick = () => {
      const giorni = parseInt(btn.dataset.shortcut, 10);
      const d = new Date();
      d.setDate(d.getDate() + giorni);
      document.getElementById('form-data').value = localISO(d);
      document.querySelectorAll('#date-shortcuts .chip-sm').forEach(b => b.classList.toggle('active', b === btn));
    };
  });

  // Impostazioni — materie
  document.getElementById('btn-aggiungi-materia').onclick = () => {
    const inp = document.getElementById('nuova-materia-input');
    const nome = inp.value.trim();
    if (!nome) return;
    addMateria(nome);
    inp.value = '';
  };
  document.getElementById('nuova-materia-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); document.getElementById('btn-aggiungi-materia').click(); }
  });
  document.getElementById('btn-applica-preset').onclick = () => {
    const indirizzo = document.getElementById('reset-indirizzo-select').value;
    applyPreset(indirizzo);
  };

  // Impostazioni — notifiche
  document.getElementById('toggle-notifiche').addEventListener('change', async (e) => {
    const attivare = e.target.checked;
    const statusEl = document.getElementById('notifiche-status');
    statusEl.classList.add('hidden');
    if (!attivare) {
      await update(ref(db, `${ROOT}/${currentUser.uid}/impostazioni`), { notificheAttive: false });
      return;
    }
    if (!('Notification' in window)) {
      e.target.checked = false;
      statusEl.textContent = 'Il tuo browser non supporta le notifiche.';
      statusEl.classList.remove('hidden', 'notice-error'); statusEl.classList.add('notice-error');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      e.target.checked = false;
      statusEl.textContent = 'Permesso negato. Puoi attivarlo dalle impostazioni del browser.';
      statusEl.classList.remove('hidden'); statusEl.classList.add('notice-error');
      return;
    }
    await update(ref(db, `${ROOT}/${currentUser.uid}/impostazioni`), { notificheAttive: true });
  });

  // Impostazioni — cambia password
  document.getElementById('password-form').onsubmit = async (e) => {
    e.preventDefault();
    hideError('pw-error');
    document.getElementById('pw-success').classList.add('hidden');
    const attuale = document.getElementById('pw-attuale').value;
    const nuova = document.getElementById('pw-nuova').value;
    const nuova2 = document.getElementById('pw-nuova2').value;
    if (!attuale || !nuova) { showError('pw-error', 'Compila tutti i campi.'); return; }
    if (nuova.length < 6) { showError('pw-error', 'La nuova password deve avere almeno 6 caratteri.'); return; }
    if (nuova !== nuova2) { showError('pw-error', 'Le password non coincidono.'); return; }
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, attuale);
      await reauthenticateWithCredential(currentUser, cred);
      await updatePassword(currentUser, nuova);
      document.getElementById('password-form').reset();
      const successEl = document.getElementById('pw-success');
      successEl.textContent = 'Password aggiornata con successo.';
      successEl.classList.remove('hidden');
    } catch (e) { showError('pw-error', authErrorIt(e.code)); }
  };

  // Impostazioni — elimina account
  document.getElementById('btn-mostra-elimina').onclick = () => {
    document.getElementById('elimina-panel').classList.remove('hidden');
  };
  document.getElementById('btn-annulla-elimina').onclick = () => {
    document.getElementById('elimina-panel').classList.add('hidden');
    document.getElementById('elimina-password').value = '';
    hideError('elimina-error');
  };
  document.getElementById('btn-conferma-elimina').onclick = async () => {
    hideError('elimina-error');
    const password = document.getElementById('elimina-password').value;
    if (haPassword() && !password) { showError('elimina-error', 'Inserisci la password per confermare.'); return; }
    if (!confirm('Questa azione è definitiva e cancellerà tutti i tuoi dati. Continuare?')) return;
    try {
      if (haPassword()) await reauthenticateWithCredential(currentUser, EmailAuthProvider.credential(currentUser.email, password));
      else await reauthenticateWithPopup(currentUser, new GoogleAuthProvider());
      await remove(ref(db, `${ROOT}/${currentUser.uid}`));
      await deleteUser(currentUser);
    } catch (e) { showError('elimina-error', authErrorIt(e.code)); }
  };
}

// ── AVVIO ─────────────────────────────────────────────────────
initEvents();

// ── PWA ───────────────────────────────────────────────────────
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// ── SFONDI DELLE FESTIVITÀ ────────────────────────────────────
function pasqua(anno) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(anno, Math.floor(n / 31) - 1, (n % 31) + 1);
}
function festaCorrente(d = new Date()) {
  const g = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const P = pasqua(g.getFullYear()), da = n => new Date(P.getFullYear(), P.getMonth(), P.getDate() + n);
  if (g >= da(-52) && g <= da(-47)) return 'carnevale';   // da giovedì a martedì grasso
  if (g >= da(-7) && g <= da(1)) return 'pasqua';          // da Domenica delle Palme a Pasquetta
  const m = g.getMonth(), day = g.getDate();
  if ((m === 9 && day >= 24) || (m === 10 && day === 1)) return 'halloween';
  if (m === 11 && day <= 26) return 'natale';
  if ((m === 11 && day >= 27) || (m === 0 && day <= 2)) return 'capodanno';
  if (m === 0 && day >= 3 && day <= 6) return 'epifania';
  if (m === 1 && day >= 10 && day <= 14) return 'sanvalentino';
  return '';
}
function applicaSfondo() {
  let scelta = 'auto';
  try { scelta = localStorage.getItem('diario_sfondo') || 'auto'; } catch (e) {}
  const forzata = new URLSearchParams(location.search).get('festa'); // anteprima: aggiungi ?festa=pasqua all'indirizzo
  const valide = ['natale', 'capodanno', 'epifania', 'halloween', 'carnevale', 'sanvalentino', 'pasqua'];
  const festa = valide.includes(forzata) ? forzata : (scelta === 'nessuno' ? '' : festaCorrente());
  if (festa) document.documentElement.dataset.festa = festa; else delete document.documentElement.dataset.festa;
  let eff = 'completi';
  try { eff = localStorage.getItem('diario_effetti') || 'completi'; } catch (e) {}
  const r = document.documentElement;
  if (scelta === 'statico' || eff === 'leggeri') r.dataset.anim = 'off'; else delete r.dataset.anim;
  if (eff === 'leggeri') r.dataset.leggero = '1'; else delete r.dataset.leggero;
}
applicaSfondo();
setInterval(applicaSfondo, 60 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) applicaSfondo(); });
(() => {
  const sel = document.getElementById('sfondo-select');
  if (!sel) return;
  try { const v = localStorage.getItem('diario_sfondo'); sel.value = (v === 'nessuno' || v === 'statico') ? v : 'auto'; } catch (e) {}
  sel.onchange = () => { try { localStorage.setItem('diario_sfondo', sel.value); } catch (e) {} applicaSfondo(); };
  const eff = document.getElementById('effetti-select');
  if (eff) {
    try { eff.value = localStorage.getItem('diario_effetti') === 'leggeri' ? 'leggeri' : 'completi'; } catch (e) {}
    eff.onchange = () => { try { localStorage.setItem('diario_effetti', eff.value); } catch (e) {} applicaSfondo(); };
  }
})();

// ── BANNER "NUOVA ICONA" ──────────────────────────────────────
let promptInstallazione = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  promptInstallazione = e;
  const b = document.getElementById('btn-installa');
  if (b) b.classList.remove('hidden');
});
function mostraBannerIcona() {
  const el = document.getElementById('icona-banner');
  if (!el) return;
  const installata = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let visto = false;
  try { visto = localStorage.getItem('diario_banner_icona') === '1'; } catch (e) {}
  if (installata || visto || Object.keys(materieMap).length === 0) return; // account nuovo o app già installata: niente banner
  el.classList.remove('hidden');
  if (promptInstallazione) document.getElementById('btn-installa').classList.remove('hidden');
}
document.getElementById('btn-icona-ok').onclick = () => {
  document.getElementById('icona-banner').classList.add('hidden');
  try { localStorage.setItem('diario_banner_icona', '1'); } catch (e) {}
};
document.getElementById('btn-installa').onclick = async () => {
  if (!promptInstallazione) return;
  promptInstallazione.prompt();
  await promptInstallazione.userChoice;
  promptInstallazione = null;
  document.getElementById('btn-installa').classList.add('hidden');
};
