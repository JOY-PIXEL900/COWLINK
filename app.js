/* =========================================================
   CowLink — Application Logic
   Manage · Monitor · Grow
   ========================================================= */

const API_BASE = 'api/endpoints/';

// ---------------------------------------------------------
// Global state
// ---------------------------------------------------------
const state = {
  user: null,            // {id, full_name, farm_name, email, phone}
  animals: [],           // cached herd list
  herdFilter: 'All',
  milkDate: todayStr(),
  financeMonth: todayStr().slice(0, 7),
  reportPeriod: 'daily',
  currentAnimalId: null,
  settings: null,
};

function todayStr() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------
// API helper
// ---------------------------------------------------------
async function api(endpoint, { method = 'GET', body = null, query = null } = {}) {
  let url = API_BASE + endpoint;
  if (query) {
    const qs = new URLSearchParams(query).toString();
    url += '?' + qs;
  }
  const opts = {
    method,
    credentials: 'include',
    headers: {},
  };
  if (body !== null) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }

  let res, json;
  try {
    res = await fetch(url, opts);
    json = await res.json();
  } catch (err) {
    showToast('Network error. Check your connection to the server.', 'error');
    throw err;
  }

  if (!json.success) {
    showToast(json.message || 'Something went wrong.', 'error');
    const err = new Error(json.message || 'Request failed');
    err.payload = json;
    throw err;
  }
  return json.data;
}

// ---------------------------------------------------------
// Toasts
// ---------------------------------------------------------
function showToast(message, type = 'info') {
  const host = document.getElementById('toastHost');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }, 3200);
}

// ---------------------------------------------------------
// Auth
// ---------------------------------------------------------
function switchAuthTab(tab) {
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
  document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
  document.getElementById('authError').style.display = 'none';
}

function showAuthError(msg) {
  const el = document.getElementById('authError');
  el.textContent = msg;
  el.style.display = 'block';
}

async function handleLogin(e) {
  e.preventDefault();
  const identifier = document.getElementById('loginIdentifier').value.trim();
  const pin = document.getElementById('loginPin').value.trim();
  const btn = document.getElementById('loginSubmitBtn');

  btn.disabled = true;
  btn.textContent = 'Logging in...';
  try {
    const data = await api('login.php', { method: 'POST', body: { identifier, pin } });
    onAuthSuccess(data);
  } catch (err) {
    showAuthError(err.payload?.message || 'Login failed.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Log In';
  }
  return false;
}

async function handleRegister(e) {
  e.preventDefault();
  const payload = {
    full_name: document.getElementById('regFullName').value.trim(),
    farm_name: document.getElementById('regFarmName').value.trim(),
    email: document.getElementById('regEmail').value.trim(),
    phone: document.getElementById('regPhone').value.trim(),
    pin: document.getElementById('regPin').value.trim(),
  };
  const btn = document.getElementById('registerSubmitBtn');

  btn.disabled = true;
  btn.textContent = 'Creating account...';
  try {
    const data = await api('register.php', { method: 'POST', body: payload });
    onAuthSuccess(data);
    showToast('Welcome to CowLink!', 'success');
  } catch (err) {
    showAuthError(err.payload?.message || 'Registration failed.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create Account';
  }
  return false;
}

function onAuthSuccess(user) {
  state.user = user;
  document.getElementById('screen-auth').classList.remove('active');
  document.getElementById('mainApp').classList.remove('hidden');
  document.getElementById('hdrFarmName').textContent = user.farm_name;
  initAppData();
  navigateTo('dashboard');
}

async function handleLogout() {
  try {
    await api('logout.php');
  } catch (e) { /* ignore */ }
  state.user = null;
  document.getElementById('mainApp').classList.add('hidden');
  document.getElementById('screen-auth').classList.add('active');
  document.getElementById('loginForm').reset();
  showToast('Logged out.', 'success');
}

// ---------------------------------------------------------
// Navigation
// ---------------------------------------------------------
const SCREENS = ['dashboard', 'herd', 'profile', 'milk', 'health', 'breeding', 'finance', 'tasks', 'reports', 'settings'];

function navigateTo(screenName) {
  SCREENS.forEach(s => {
    document.getElementById('screen-' + s).classList.toggle('active', s === screenName);
  });
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.screen === screenName);
  });

  // Lazy-load screen data
  if (screenName === 'dashboard') loadDashboard();
  if (screenName === 'herd') renderHerdList();
  if (screenName === 'milk') loadMilkScreen();
  if (screenName === 'health') loadHealthScreen();
  if (screenName === 'breeding') loadBreedingScreen();
  if (screenName === 'finance') loadFinanceScreen();
  if (screenName === 'tasks') loadTasksScreen();
  if (screenName === 'reports') loadReportsScreen();
  if (screenName === 'settings') loadSettingsScreen();

  window.scrollTo(0, 0);
}

function openMoreMenu() { openSheet('sheetMore'); }

// ---------------------------------------------------------
// Sheet (modal) helpers
// ---------------------------------------------------------
function openSheet(id) {
  document.getElementById(id).classList.add('active');
}
function closeSheet(id) {
  document.getElementById(id).classList.remove('active');
}
function closeSheetOnOverlay(e, id) {
  if (e.target.id === id) closeSheet(id);
}

// ---------------------------------------------------------
// Init
// ---------------------------------------------------------
async function initAppData() {
  try {
    await refreshAnimals();
  } catch (e) { /* handled by api() toast */ }
}

async function refreshAnimals() {
  state.animals = await api('animals.php');
  return state.animals;
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function fmtDate(d) {
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('en-KE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function fmtMoney(n) {
  return 'KES ' + Number(n).toLocaleString('en-KE', { maximumFractionDigits: 2 });
}

// On load, check for an existing PHP session by trying the dashboard endpoint
window.addEventListener('DOMContentLoaded', async () => {
  try {
    const dash = await api('dashboard.php');
    state.user = {
      farm_name: dash.farm_name,
      full_name: dash.full_name,
    };
    document.getElementById('screen-auth').classList.remove('active');
    document.getElementById('mainApp').classList.remove('hidden');
    document.getElementById('hdrFarmName').textContent = dash.farm_name;
    await initAppData();
    navigateTo('dashboard');
  } catch (e) {
    // No active session — stay on auth screen
  }
});

/* =========================================================
   DASHBOARD
   ========================================================= */
async function loadDashboard() {
  document.getElementById('greetingText').textContent = `${getGreeting()}, ${state.user?.full_name?.split(' ')[0] || 'Farmer'}`;
  document.getElementById('dashDate').textContent = fmtDate(todayStr());

  let dash;
  try {
    dash = await api('dashboard.php');
  } catch (e) { return; }

  document.getElementById('hdrFarmName').textContent = dash.farm_name;
  document.getElementById('kpiCows').textContent = dash.total_cows;
  document.getElementById('kpiCalves').textContent = dash.total_calves;
  document.getElementById('kpiMilk').textContent = `${dash.today_milk_liters} L`;
  document.getElementById('kpiRevenue').textContent = fmtMoney(dash.today_revenue);

  renderSessionDial(dash.sessions);
  renderAlerts(dash.alerts);
}

function renderSessionDial(sessions) {
  const svg = document.getElementById('sessionDial');
  const cx = 46, cy = 46, r = 38;
  const colors = ['#4a85c0', '#1e3a5f', '#16a34a', '#b45309'];
  const n = sessions.length;
  const gap = 6; // degrees gap between segments
  const segAngle = (360 / n) - gap;

  let svgParts = [`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e8f1f9" stroke-width="10"/>`];
  let legendParts = [];

  sessions.forEach((s, i) => {
    const startAngle = -90 + i * (360 / n) + gap / 2;
    const color = s.done ? colors[i % colors.length] : '#e2e8f0';
    const arc = describeArc(cx, cy, r, startAngle, startAngle + segAngle);
    svgParts.push(`<path d="${arc}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round"/>`);

    legendParts.push(`
      <div class="session-legend-item">
        <span><span class="session-dot" style="background:${s.done ? colors[i % colors.length] : '#cbd5e1'}"></span>${s.label}</span>
        <strong>${s.done ? s.liters.toFixed(1) + ' L' : '—'}</strong>
      </div>
    `);
  });

  const doneCount = sessions.filter(s => s.done).length;
  svgParts.push(`<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="17" font-weight="800" fill="#1e3a5f">${doneCount}/${n}</text>`);
  svgParts.push(`<text x="${cx}" y="${cy + 13}" text-anchor="middle" font-size="8" fill="#64748b">DONE</text>`);

  svg.innerHTML = svgParts.join('');
  document.getElementById('sessionLegend').innerHTML = legendParts.join('');
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}
function polarToCartesian(cx, cy, r, angleDeg) {
  const a = (angleDeg - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function renderAlerts(alerts) {
  const block = document.getElementById('alertsBlock');
  const list = document.getElementById('alertsList');

  if (!alerts || alerts.length === 0) {
    block.classList.add('hidden');
    return;
  }
  block.classList.remove('hidden');

  const icons = { sick: '🩺', overdue_task: '⏰', upcoming_calving: '🐮', low_production: '🥛' };
  list.innerHTML = alerts.map(a => `
    <div class="alert-card sev-${a.severity}">
      <span>${icons[a.type] || '⚠️'}</span>
      <span>${escapeHtml(a.message)}</span>
    </div>
  `).join('');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

/* =========================================================
   HERD MANAGEMENT
   ========================================================= */
function setHerdFilter(filter) {
  state.herdFilter = filter;
  document.querySelectorAll('#herdFilterChips .filter-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.filter === filter);
  });
  renderHerdList();
}

function statusBadgeClass(status) {
  const map = {
    Lactating: 'badge-lactating', Pregnant: 'badge-pregnant', Dry: 'badge-dry',
    Sick: 'badge-sick', Calf: 'badge-calf', Heifer: 'badge-heifer', Sold: 'badge-sold',
  };
  return map[status] || 'badge-dry';
}

async function renderHerdList() {
  const listEl = document.getElementById('herdList');
  const search = (document.getElementById('herdSearch')?.value || '').toLowerCase().trim();
  const filter = state.herdFilter;

  let animals = state.animals || [];

  if (filter !== 'All') {
    animals = animals.filter(a => (a.statuses || []).includes(filter) || a.status === filter);
  }
  if (search) {
    animals = animals.filter(a =>
      a.name.toLowerCase().includes(search) || a.tag.toLowerCase().includes(search)
    );
  }

  if (animals.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🐄</div>
        No animals found. Tap the + button to register your first animal.
      </div>`;
    return;
  }

  listEl.innerHTML = animals.map(a => `
    <div class="list-card" onclick="openAnimalProfile('${a.id}')">
      <div class="list-card-row">
        <div style="display:flex;align-items:center;gap:12px;">
          <div class="avatar-circle">${escapeHtml(a.name.charAt(0).toUpperCase())}</div>
          <div>
            <div class="list-card-title">${escapeHtml(a.name)}</div>
            <div class="list-card-sub">Tag #${escapeHtml(a.tag)} ${a.breed ? '· ' + escapeHtml(a.breed) : ''}</div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
          ${(a.statuses && a.statuses.length ? a.statuses : [a.status]).slice(0,2).map(s =>
            `<span class="badge ${statusBadgeClass(s)}">${escapeHtml(s)}</span>`
          ).join('')}
        </div>
      </div>
    </div>
  `).join('');
}

function resetAnimalForm() {
  document.getElementById('animalForm').reset();
  document.getElementById('animalEditId').value = '';
  document.getElementById('animalSheetTitle').textContent = 'Register Animal';
  document.querySelectorAll('#statusCheckboxes input').forEach(cb => cb.checked = false);
}

function openAnimalSheet() {
  resetAnimalForm();
  openSheet('sheetAnimal');
}

function openEditAnimalSheet(id) {
  const a = state.animals.find(x => x.id === id);
  if (!a) return;
  resetAnimalForm();
  document.getElementById('animalSheetTitle').textContent = 'Edit Animal';
  document.getElementById('animalEditId').value = a.id;
  document.getElementById('aName').value = a.name;
  document.getElementById('aTag').value = a.tag;
  document.getElementById('aType').value = a.type;
  document.getElementById('aGender').value = a.gender;
  document.getElementById('aBreed').value = a.breed || '';
  document.getElementById('aDob').value = a.dob || '';
  document.getElementById('aPen').value = a.pen || '';
  document.getElementById('aLactation').value = a.lactation || 0;
  document.getElementById('aRfid').value = a.rfid || '';
  document.getElementById('aDamTag').value = a.dam_tag || '';
  document.getElementById('aSireName').value = a.sire_name || '';
  (a.statuses || []).forEach(s => {
    const cb = document.querySelector(`#statusCheckboxes input[value="${s}"]`);
    if (cb) cb.checked = true;
  });
  openSheet('sheetAnimal');
}

async function handleAnimalSubmit(e) {
  e.preventDefault();
  const editId = document.getElementById('animalEditId').value;
  const statuses = Array.from(document.querySelectorAll('#statusCheckboxes input:checked')).map(cb => cb.value);

  const payload = {
    name: document.getElementById('aName').value.trim(),
    tag: document.getElementById('aTag').value.trim(),
    type: document.getElementById('aType').value,
    gender: document.getElementById('aGender').value,
    breed: document.getElementById('aBreed').value.trim(),
    dob: document.getElementById('aDob').value,
    pen: document.getElementById('aPen').value.trim(),
    lactation: parseInt(document.getElementById('aLactation').value || '0', 10),
    rfid: document.getElementById('aRfid').value.trim(),
    dam_tag: document.getElementById('aDamTag').value.trim(),
    sire_name: document.getElementById('aSireName').value.trim(),
    statuses,
  };

  try {
    if (editId) {
      await api('animals.php', { method: 'PUT', query: { id: editId }, body: payload });
      showToast('Animal updated.', 'success');
    } else {
      await api('animals.php', { method: 'POST', body: payload });
      showToast('Animal registered.', 'success');
    }
    closeSheet('sheetAnimal');
    await refreshAnimals();
    renderHerdList();
    if (document.getElementById('screen-dashboard').classList.contains('active')) loadDashboard();
  } catch (err) { /* toast already shown */ }
  return false;
}

async function deleteAnimal(id) {
  if (!confirm('Delete this animal? This cannot be undone.')) return;
  try {
    await api('animals.php', { method: 'DELETE', query: { id } });
    showToast('Animal deleted.', 'success');
    await refreshAnimals();
    navigateTo('herd');
  } catch (err) { /* toast shown */ }
}

/* ---------- Animal profile ---------- */
let currentAnimalId = null;
let profileActiveTab = 'overview';

async function openAnimalProfile(id) {
  currentAnimalId = id;
  state.currentAnimalId = id;
  profileActiveTab = 'overview';
  navigateTo('profile');
  await renderAnimalProfile();
}

async function renderAnimalProfile() {
  const container = document.getElementById('profileContent');
  container.innerHTML = `<div class="spinner-row"><div class="loading-spinner dark"></div></div>`;

  let a;
  try {
    a = await api('animals.php', { query: { id: currentAnimalId } });
  } catch (e) { return; }

  const statuses = (a.statuses && a.statuses.length) ? a.statuses : [a.status];

  container.innerHTML = `
    <div class="profile-hero">
      <div class="profile-hero-top">
        <div class="avatar-circle">${escapeHtml(a.name.charAt(0).toUpperCase())}</div>
        <div>
          <h2>${escapeHtml(a.name)}</h2>
          <div class="ph-tag">Tag #${escapeHtml(a.tag)} ${a.breed ? '· ' + escapeHtml(a.breed) : ''}</div>
        </div>
      </div>
      <div class="profile-badges">
        ${statuses.map(s => `<span class="badge ${statusBadgeClass(s)}" style="background:rgba(255,255,255,0.22);color:#fff;">${escapeHtml(s)}</span>`).join('')}
      </div>
    </div>
    <div class="tab-strip">
      <button class="${profileActiveTab==='overview'?'active':''}" onclick="setProfileTab('overview')">Overview</button>
      <button class="${profileActiveTab==='milk'?'active':''}" onclick="setProfileTab('milk')">Milk Yield</button>
      <button class="${profileActiveTab==='breeding'?'active':''}" onclick="setProfileTab('breeding')">Breeding</button>
      <button class="${profileActiveTab==='health'?'active':''}" onclick="setProfileTab('health')">Health</button>
    </div>
    <div class="page-content" id="profileTabContent"></div>
    <div class="page-content" style="padding-top:0;display:flex;gap:10px;">
      <button class="btn btn-secondary" onclick="openEditAnimalSheet('${a.id}')">✎ Edit</button>
      <button class="btn btn-danger" onclick="deleteAnimal('${a.id}')">🗑 Delete</button>
    </div>
  `;

  window._profileAnimal = a;
  renderProfileTabContent();
}

function setProfileTab(tab) {
  profileActiveTab = tab;
  document.querySelectorAll('.tab-strip button').forEach((btn, i) => {
    btn.classList.toggle('active', ['overview','milk','breeding','health'][i] === tab);
  });
  renderProfileTabContent();
}

function renderProfileTabContent() {
  const a = window._profileAnimal;
  const el = document.getElementById('profileTabContent');
  if (!a) return;

  if (profileActiveTab === 'overview') {
    el.innerHTML = `
      <div class="info-grid">
        <div class="info-item"><div class="ii-label">Date of Birth</div><div class="ii-value">${a.dob || '—'}</div></div>
        <div class="info-item"><div class="ii-label">Pen / Location</div><div class="ii-value">${escapeHtml(a.pen || '—')}</div></div>
        <div class="info-item"><div class="ii-label">Gender</div><div class="ii-value">${a.gender === 'male' ? 'Male' : 'Female'}</div></div>
        <div class="info-item"><div class="ii-label">Lactation #</div><div class="ii-value">${a.lactation}</div></div>
        <div class="info-item"><div class="ii-label">Dam Tag</div><div class="ii-value">${escapeHtml(a.dam_tag || '—')}</div></div>
        <div class="info-item"><div class="ii-label">Sire / Bull</div><div class="ii-value">${escapeHtml(a.sire_name || '—')}</div></div>
        <div class="info-item"><div class="ii-label">RFID</div><div class="ii-value">${escapeHtml(a.rfid || '—')}</div></div>
        <div class="info-item"><div class="ii-label">Registered</div><div class="ii-value">${(a.created_at||'').slice(0,10) || '—'}</div></div>
      </div>
    `;
  } else if (profileActiveTab === 'milk') {
    const records = a.recent_milk || [];
    if (records.length === 0) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">🥛</div>No milk records yet for the last 7 days.</div>`;
    } else {
      el.innerHTML = `<div class="card-list">` + records.map(r => `
        <div class="list-card">
          <div class="list-card-row">
            <div class="list-card-title">${r.record_date}</div>
            <div class="list-card-title" style="color:var(--dark-blue);">${parseFloat(r.total).toFixed(1)} L</div>
          </div>
          <div class="list-card-sub">4AM ${r.session_4am}L · 10AM ${r.session_10am}L · 4PM ${r.session_4pm}L · 9PM ${r.session_9pm}L</div>
        </div>
      `).join('') + `</div>`;
    }
  } else if (profileActiveTab === 'breeding') {
    const records = a.breeding_history || [];
    if (records.length === 0) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">🐮</div>No breeding history recorded.</div>`;
    } else {
      el.innerHTML = `<div class="card-list">` + records.map(r => `
        <div class="list-card">
          <div class="list-card-row">
            <div class="list-card-title">${escapeHtml(r.event)}</div>
            <div class="list-card-meta">${r.event_date}</div>
          </div>
          <div class="list-card-sub">${r.sire ? 'Sire: ' + escapeHtml(r.sire) + ' · ' : ''}Result: ${escapeHtml(r.result || 'Pending')}</div>
          ${r.due_date ? `
            <div class="gestation-bar-wrap">
              <div class="list-card-sub" style="margin-bottom:4px;">Expected calving: ${r.due_date}</div>
              <div class="gestation-bar-track"><div class="gestation-bar-fill" style="width:${gestationPct(r.event_date, r.due_date)}%;"></div></div>
            </div>` : ''}
        </div>
      `).join('') + `</div>`;
    }
  } else if (profileActiveTab === 'health') {
    const records = a.health_history || [];
    if (records.length === 0) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">🩺</div>No health events recorded.</div>`;
    } else {
      el.innerHTML = `<div class="card-list">` + records.map(r => `
        <div class="list-card">
          <div class="list-card-row">
            <div class="list-card-title">${escapeHtml(r.type)}</div>
            <div class="list-card-meta">${r.record_date}</div>
          </div>
          <div class="list-card-sub">${escapeHtml(r.diagnosis || '')} ${r.drug ? '· ' + escapeHtml(r.drug) : ''} ${r.vet ? '· Vet: ' + escapeHtml(r.vet) : ''}</div>
        </div>
      `).join('') + `</div>`;
    }
  }
}

function gestationPct(start, due) {
  const s = new Date(start).getTime();
  const d = new Date(due).getTime();
  const now = Date.now();
  const span = Math.max(1, d - s);
  const elapsed = Math.min(Math.max(0, now - s), span);
  return Math.round((elapsed / span) * 100);
}

/* =========================================================
   MILK RECORDS
   ========================================================= */
function shiftMilkDate(days) {
  const d = new Date(state.milkDate + 'T00:00:00');
  d.setDate(d.getDate() + days);
  state.milkDate = d.toISOString().slice(0, 10);
  loadMilkScreen();
}

async function loadMilkScreen() {
  const isToday = state.milkDate === todayStr();
  document.getElementById('milkDateLabel').textContent = isToday ? 'Today' : fmtDate(state.milkDate);

  let data;
  try {
    data = await api('milk.php', { query: { date: state.milkDate } });
  } catch (e) { return; }
  // Include cows marked Lactating OR "Being Milked"; exclude Dry/Sold
  data.animals = data.animals.filter(a => {
    const statuses = Array.isArray(a.statuses)
      ? a.statuses
      : (a.statuses ? (() => { try { return JSON.parse(a.statuses); } catch(e) { return []; } })() : []);
    const milkable = statuses.includes('Lactating') || statuses.includes('Being Milked');
    const excluded = statuses.includes('Dry') || statuses.includes('Sold');
    return milkable && !excluded;
  });

  const holder = document.getElementById('milkRowsHolder');
  if (data.animals.length === 0) {
    holder.innerHTML = `<div class="empty-state"><div class="empty-icon">🐄</div>No active milking cows found. Mark a cow as <strong>Lactating</strong> or <strong>Being Milked</strong> in the herd to show her here.</div>`;
  } else {
    holder.innerHTML = data.animals.map(a => {
      // Support both animal_id (from milk endpoint join) and id (direct)
      const aid = a.animal_id || a.id;
      return `
      <div class="list-card milk-row" data-animal-id="${aid}">
        <div>
          <div class="mr-name">${escapeHtml(a.name)}</div>
          <div class="mr-tag">#${escapeHtml(a.tag)}</div>
        </div>
        <input type="number" min="0" step="0.1" class="m-input" data-session="session_4am" placeholder="0" value="${a.session_4am > 0 ? a.session_4am : ''}" oninput="updateMilkRowTotal(this)">
        <input type="number" min="0" step="0.1" class="m-input" data-session="session_10am" placeholder="0" value="${a.session_10am > 0 ? a.session_10am : ''}" oninput="updateMilkRowTotal(this)">
        <input type="number" min="0" step="0.1" class="m-input" data-session="session_4pm" placeholder="0" value="${a.session_4pm > 0 ? a.session_4pm : ''}" oninput="updateMilkRowTotal(this)">
        <input type="number" min="0" step="0.1" class="m-input" data-session="session_9pm" placeholder="0" value="${a.session_9pm > 0 ? a.session_9pm : ''}" oninput="updateMilkRowTotal(this)">
      </div>`;
    }).join('');
  }

  renderMilkTotals(data.session_totals, data.daily_total);
}
function openMilkDatePicker() {
  const picker = document.getElementById('milkDatePicker');
  picker.max = todayStr();
  picker.value = state.milkDate;
  picker.style.pointerEvents = 'auto';
  picker.showPicker ? picker.showPicker() : picker.click();
  picker.addEventListener('blur', () => { picker.style.pointerEvents = 'none'; }, { once: true });
}

function setMilkDateFromPicker(val) {
  if (!val) return;
  if (val > todayStr()) return;
  state.milkDate = val;
  document.getElementById('milkDatePicker').style.pointerEvents = 'none';
  loadMilkScreen();
}

function renderMilkTotals(sessionTotals, dailyTotal) {
  const row = document.getElementById('sessionTotalsRow');
  const labels = { session_4am: '4 AM', session_10am: '10 AM', session_4pm: '4 PM', session_9pm: '9 PM' };
  row.innerHTML = Object.entries(sessionTotals).map(([key, val]) => `
    <div class="session-total-card">
      <div class="stc-label">${labels[key]}</div>
      <div class="stc-value">${parseFloat(val).toFixed(1)}</div>
    </div>
  `).join('');
  document.getElementById('milkDailyTotal').textContent = `${parseFloat(dailyTotal).toFixed(1)} L`;
}

function updateMilkRowTotal(inputEl) {
  // Live-update the totals bar as the user types, before saving
  const rows = document.querySelectorAll('.milk-row');
  const totals = { session_4am: 0, session_10am: 0, session_4pm: 0, session_9pm: 0 };
  rows.forEach(row => {
    row.querySelectorAll('.m-input').forEach(inp => {
      const key = inp.dataset.session;
      totals[key] += parseFloat(inp.value) || 0;
    });
  });
  const dailyTotal = Object.values(totals).reduce((a, b) => a + b, 0);
  renderMilkTotals(totals, dailyTotal);
}

async function saveAllMilkRows() {
  const rows = document.querySelectorAll('.milk-row');
  if (rows.length === 0) return;

  const promises = [];
  rows.forEach(row => {
    const animalId = row.dataset.animalId;
    const payload = { animal_id: animalId, record_date: state.milkDate, recorded_by: state.user?.full_name || '' };
    row.querySelectorAll('.m-input').forEach(inp => {
      payload[inp.dataset.session] = parseFloat(inp.value) || 0;
    });
    promises.push(api('milk.php', { method: 'POST', body: payload }));
  });

  try {
    await Promise.all(promises);
    showToast('Milk records saved.', 'success');
    loadMilkScreen();
  } catch (e) { /* toast already shown for first failure */ }
}

/* =========================================================
   HEALTH RECORDS
   ========================================================= */
async function loadHealthScreen() {
  let records;
  try {
    records = await api('health.php');
  } catch (e) { return; }

  const listEl = document.getElementById('healthList');
  if (records.length === 0) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">🩺</div>No health records yet. Tap + to log a vet visit, vaccination, or treatment.</div>`;
    return;
  }

  // Group by animal
  const grouped = {};
  records.forEach(r => {
    const key = r.animal_name + ' #' + r.animal_tag;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(r);
  });

  listEl.innerHTML = Object.entries(grouped).map(([animalLabel, recs]) => `
    <div class="section-title-row" style="margin-top:6px;"><h3 style="font-size:13px;color:var(--gray-500);">${escapeHtml(animalLabel)}</h3></div>
    ${recs.map(r => `
      <div class="list-card">
        <div class="list-card-row">
          <div class="list-card-title">${escapeHtml(r.type)}</div>
          <div class="list-card-meta">${r.record_date}</div>
        </div>
        <div class="list-card-sub">${escapeHtml(r.diagnosis || '—')} ${r.drug ? '· ' + escapeHtml(r.drug) + (r.dosage ? ' (' + escapeHtml(r.dosage) + ')' : '') : ''}</div>
        ${r.vet ? `<div class="list-card-sub">Vet: ${escapeHtml(r.vet)}</div>` : ''}
        ${r.notes ? `<div class="list-card-sub">${escapeHtml(r.notes)}</div>` : ''}
      </div>
    `).join('')}
  `).join('');
}

function openHealthSheet() {
  const select = document.getElementById('hAnimal');
  select.innerHTML = state.animals.map(a => `<option value="${a.id}">${escapeHtml(a.name)} (#${escapeHtml(a.tag)})</option>`).join('');
  document.getElementById('healthForm').reset();
  document.getElementById('hDate').value = todayStr();
  openSheet('sheetHealth');
}

async function handleHealthSubmit(e) {
  e.preventDefault();
  const payload = {
    animal_id: document.getElementById('hAnimal').value,
    type: document.getElementById('hType').value,
    diagnosis: document.getElementById('hDiagnosis').value.trim(),
    drug: document.getElementById('hDrug').value.trim(),
    dosage: document.getElementById('hDosage').value.trim(),
    route: document.getElementById('hRoute').value,
    record_date: document.getElementById('hDate').value || todayStr(),
    vet: document.getElementById('hVet').value.trim(),
    withdrawal_days: parseInt(document.getElementById('hWithdrawal').value || '0', 10),
    notes: document.getElementById('hNotes').value.trim(),
  };
  try {
    await api('health.php', { method: 'POST', body: payload });
    showToast('Health record saved.', 'success');
    closeSheet('sheetHealth');
    await refreshAnimals();
    loadHealthScreen();
  } catch (err) { /* toast shown */ }
  return false;
}

/* =========================================================
   BREEDING & REPRODUCTION
   ========================================================= */
async function loadBreedingScreen() {
  let records;
  try {
    records = await api('breeding.php');
  } catch (e) { return; }

  const listEl = document.getElementById('breedingList');
  if (records.length === 0) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">🐮</div>No breeding events yet. Tap + to log heat detection, insemination, or a pregnancy check.</div>`;
    return;
  }

  listEl.innerHTML = records.map(r => `
    <div class="list-card">
      <div class="list-card-row">
        <div class="list-card-title">${escapeHtml(r.animal_name)} #${escapeHtml(r.animal_tag)}</div>
        <div class="list-card-meta">${r.event_date}</div>
      </div>
      <div class="list-card-sub">${escapeHtml(r.event)} ${r.sire ? '· Sire: ' + escapeHtml(r.sire) : ''} · Result: ${escapeHtml(r.result || 'Pending')}</div>
      ${r.due_date ? `
        <div class="gestation-bar-wrap">
          <div class="list-card-sub" style="margin-bottom:4px;">Expected calving: ${r.due_date} ${r.days_to_due !== null ? '(' + r.days_to_due + ' days)' : ''}</div>
          <div class="gestation-bar-track"><div class="gestation-bar-fill" style="width:${r.gestation_progress_pct || 0}%;"></div></div>
        </div>` : ''}
    </div>
  `).join('');
}

function openBreedingSheet() {
  const select = document.getElementById('bAnimal');
  const cows = state.animals.filter(a => a.type === 'cow');
  select.innerHTML = cows.map(a => `<option value="${a.id}">${escapeHtml(a.name)} (#${escapeHtml(a.tag)})</option>`).join('');
  document.getElementById('breedingForm').reset();
  document.getElementById('bDate').value = todayStr();
  openSheet('sheetBreeding');
}

async function handleBreedingSubmit(e) {
  e.preventDefault();
  const payload = {
    animal_id: document.getElementById('bAnimal').value,
    event: document.getElementById('bEvent').value,
    sire: document.getElementById('bSire').value.trim(),
    event_date: document.getElementById('bDate').value || todayStr(),
    result: document.getElementById('bResult').value,
    technician: document.getElementById('bTechnician').value.trim(),
    signs: document.getElementById('bSigns').value.trim(),
  };
  try {
    await api('breeding.php', { method: 'POST', body: payload });
    showToast('Breeding record saved.', 'success');
    closeSheet('sheetBreeding');
    await refreshAnimals();
    loadBreedingScreen();
  } catch (err) { /* toast shown */ }
  return false;
}

/* =========================================================
   FINANCE
   ========================================================= */
function shiftFinanceMonth(delta) {
  const [y, m] = state.financeMonth.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  state.financeMonth = d.toISOString().slice(0, 7);
  loadFinanceScreen();
}

async function loadFinanceScreen() {
  const [y, m] = state.financeMonth.split('-').map(Number);
  const label = new Date(y, m - 1, 1).toLocaleDateString('en-KE', { month: 'long', year: 'numeric' });
  document.getElementById('financeMonthLabel').textContent = label;

  let data;
  try {
    data = await api('transactions.php', { query: { month: state.financeMonth } });
  } catch (e) { return; }

  document.getElementById('finIncome').textContent = fmtMoney(data.summary.total_income);
  document.getElementById('finExpense').textContent = fmtMoney(data.summary.total_expense);
  document.getElementById('finNet').textContent = fmtMoney(data.summary.net_profit);

  const listEl = document.getElementById('financeList');
  if (data.transactions.length === 0) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">💰</div>No transactions recorded for this month.</div>`;
    return;
  }

  listEl.innerHTML = data.transactions.map(t => `
    <div class="list-card">
      <div class="list-card-row">
        <div>
          <div class="list-card-title">${escapeHtml(t.category)}</div>
          <div class="list-card-sub">${escapeHtml(t.description || '')}</div>
        </div>
        <div style="text-align:right;">
          <div class="list-card-title" style="color:${t.type === 'income' ? 'var(--green)' : 'var(--red)'};">
            ${t.type === 'income' ? '+' : '−'}${fmtMoney(t.amount)}
          </div>
          <div class="list-card-meta">${t.transaction_date}</div>
        </div>
      </div>
    </div>
  `).join('');
}

function openTransactionSheet() {
  document.getElementById('transactionForm').reset();
  document.getElementById('tDate').value = todayStr();
  openSheet('sheetTransaction');
}

async function handleTransactionSubmit(e) {
  e.preventDefault();
  const payload = {
    type: document.getElementById('tType').value,
    category: document.getElementById('tCategory').value.trim(),
    description: document.getElementById('tDescription').value.trim(),
    amount: parseFloat(document.getElementById('tAmount').value),
    date: document.getElementById('tDate').value || todayStr(),
    reference_number: document.getElementById('tReference').value.trim(),
  };
  try {
    await api('transactions.php', { method: 'POST', body: payload });
    showToast('Transaction recorded.', 'success');
    closeSheet('sheetTransaction');
    loadFinanceScreen();
  } catch (err) { /* toast shown */ }
  return false;
}

/* =========================================================
   TASKS
   ========================================================= */
async function loadTasksScreen() {
  let tasks;
  try {
    tasks = await api('tasks.php');
  } catch (e) { return; }

  const pending = tasks.filter(t => !t.is_completed);
  const completed = tasks.filter(t => t.is_completed);

  document.getElementById('taskPendingList').innerHTML = pending.length === 0
    ? `<div class="empty-state">No pending tasks. 🎉</div>`
    : pending.map(t => taskCardHtml(t)).join('');

  document.getElementById('taskCompletedList').innerHTML = completed.length === 0
    ? `<div class="empty-state">No completed tasks yet.</div>`
    : completed.map(t => taskCardHtml(t)).join('');
}

function taskCardHtml(t) {
  return `
    <div class="list-card">
      <div class="list-card-row">
        <label style="display:flex;align-items:flex-start;gap:10px;flex:1;cursor:pointer;">
          <input type="checkbox" ${t.is_completed ? 'checked' : ''} style="margin-top:3px;accent-color:var(--dark-blue);" onchange="toggleTaskComplete('${t.id}', this.checked)">
          <span>
            <span class="list-card-title" style="${t.is_completed ? 'text-decoration:line-through;color:var(--gray-500);' : ''}">${escapeHtml(t.description)}</span><br>
            <span class="list-card-sub">${t.assigned_to ? 'Assigned: ' + escapeHtml(t.assigned_to) + ' · ' : ''}${t.due_date ? 'Due ' + t.due_date : 'No due date'}${t.is_overdue ? ' · <strong style="color:var(--red);">Overdue</strong>' : ''}</span>
          </span>
        </label>
        <span class="badge badge-${t.priority}">${t.priority}</span>
      </div>
    </div>
  `;
}

async function toggleTaskComplete(id, isCompleted) {
  try {
    await api('tasks.php', { method: 'PUT', query: { id }, body: { is_completed: isCompleted } });
    loadTasksScreen();
  } catch (err) { /* toast shown */ }
}

function openTaskSheet() {
  document.getElementById('taskForm').reset();
  openSheet('sheetTask');
}

async function handleTaskSubmit(e) {
  e.preventDefault();
  const payload = {
    description: document.getElementById('tkDescription').value.trim(),
    assigned_to: document.getElementById('tkAssignedTo').value.trim(),
    due_date: document.getElementById('tkDueDate').value,
    priority: document.getElementById('tkPriority').value,
  };
  try {
    await api('tasks.php', { method: 'POST', body: payload });
    showToast('Task created.', 'success');
    closeSheet('sheetTask');
    loadTasksScreen();
  } catch (err) { /* toast shown */ }
  return false;
}

/* =========================================================
   REPORTS
   ========================================================= */
function setReportPeriod(period) {
  state.reportPeriod = period;
  document.querySelectorAll('.period-tabs button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.period === period);
  });
  loadReportsScreen();
}

async function loadReportsScreen() {
  const content = document.getElementById('reportContent');
  content.innerHTML = `<div class="spinner-row"><div class="loading-spinner dark"></div></div>`;

  let r;
  try {
    r = await api('reports.php', { query: { period: state.reportPeriod, date: todayStr() } });
  } catch (e) { return; }

  const statusLabel = (b) => b.map(x => `${escapeHtml(x.status || x.type)}: <strong>${x.cnt}</strong>`).join(' &nbsp;·&nbsp; ');

  content.innerHTML = `
    <div class="report-section">
      <h4>📅 Period</h4>
      <div class="report-row"><span>Range</span><span class="rr-val">${r.range.start} → ${r.range.end}</span></div>
    </div>

    <div class="report-section">
      <h4>🐄 Herd Overview</h4>
      <div class="report-row"><span>Total Animals</span><span class="rr-val">${r.herd.total_animals}</span></div>
      ${r.herd.breakdown.map(b => `<div class="report-row"><span>${escapeHtml(b.type)} — ${escapeHtml(b.status||'')}</span><span class="rr-val">${b.cnt}</span></div>`).join('')}
    </div>

    <div class="report-section">
      <h4>🥛 Milk Production</h4>
      <div class="report-row"><span>Total Litres</span><span class="rr-val">${r.milk.total_liters} L</span></div>
      <div class="report-row"><span>Avg. Daily Litres</span><span class="rr-val">${r.milk.avg_daily_liters} L</span></div>
    </div>

    <div class="report-section">
      <h4>💰 Financial Summary</h4>
      <div class="report-row"><span>Income</span><span class="rr-val" style="color:var(--green);">${fmtMoney(r.finance.total_income)}</span></div>
      <div class="report-row"><span>Expense</span><span class="rr-val" style="color:var(--red);">${fmtMoney(r.finance.total_expense)}</span></div>
      <div class="report-row"><span>Net Profit</span><span class="rr-val">${fmtMoney(r.finance.net_profit)}</span></div>
    </div>

    <div class="report-section">
      <h4>🩺 Health Statistics</h4>
      ${r.health.breakdown.length === 0 ? '<div class="muted" style="font-size:13px;">No health events in this period.</div>' :
        r.health.breakdown.map(b => `<div class="report-row"><span>${escapeHtml(b.type)}</span><span class="rr-val">${b.cnt}</span></div>`).join('')}
    </div>

    <div class="report-section">
      <h4>🐮 Breeding Statistics</h4>
      ${r.breeding.breakdown.length === 0 ? '<div class="muted" style="font-size:13px;">No breeding events in this period.</div>' :
        r.breeding.breakdown.map(b => `<div class="report-row"><span>${escapeHtml(b.event)} (${escapeHtml(b.result||'—')})</span><span class="rr-val">${b.cnt}</span></div>`).join('')}
    </div>

    <div class="report-section">
      <h4>✅ Task Completion</h4>
      <div class="report-row"><span>Completed</span><span class="rr-val">${r.tasks.completed}</span></div>
      <div class="report-row"><span>Pending</span><span class="rr-val">${r.tasks.pending}</span></div>
      <div class="report-row"><span>Completion Rate</span><span class="rr-val">${r.tasks.completion_rate_pct}%</span></div>
    </div>
  `;
}

/* =========================================================
   SETTINGS
   ========================================================= */
async function loadSettingsScreen() {
  document.getElementById('settingsFarmName').textContent = state.user?.farm_name || '—';
  document.getElementById('settingsOwnerName').textContent = state.user?.full_name || '—';

  try {
    state.settings = await api('settings.php');
  } catch (e) { return; }

  document.getElementById('milkPriceInput').value = state.settings.milk_price_per_liter;
  document.getElementById('notifToggle').classList.toggle('on', state.settings.notification_enabled);
}

async function saveMilkPrice() {
  const price = parseFloat(document.getElementById('milkPriceInput').value);
  if (isNaN(price) || price < 0) {
    showToast('Enter a valid price.', 'error');
    return;
  }
  try {
    await api('settings.php', { method: 'POST', body: { milk_price_per_liter: price } });
    showToast('Milk price updated.', 'success');
  } catch (e) { /* toast shown */ }
}

async function toggleNotifications() {
  const btn = document.getElementById('notifToggle');
  const newVal = !btn.classList.contains('on');
  btn.classList.toggle('on', newVal);
  try {
    await api('settings.php', { method: 'POST', body: { notification_enabled: newVal } });
  } catch (e) { btn.classList.toggle('on', !newVal); }
}

/* =========================================================
   RESET ALL DATA
   ========================================================= */
async function confirmResetAllData() {
  const first = confirm(
    '⚠️ WARNING: This will permanently delete ALL your farm data:\n\n' +
    '• All animals & herd records\n' +
    '• All milk records\n' +
    '• All health records\n' +
    '• All breeding records\n' +
    '• All transactions\n' +
    '• All tasks\n\n' +
    'This action CANNOT be undone.\n\nAre you absolutely sure?'
  );
  if (!first) return;

  const second = confirm(
    'FINAL CONFIRMATION\n\nType OK to confirm you want to wipe ALL data for farm: ' +
    (state.user?.farm_name || 'your farm') + '.\n\nPress OK to delete everything, or Cancel to go back.'
  );
  if (!second) return;

  try {
    await api('reset.php', { method: 'POST' });
    showToast('All farm data has been reset.', 'success');
    // Refresh state
    state.animals = [];
    await initAppData();
    navigateTo('dashboard');
  } catch (e) {
    showToast('Reset failed. Check server connection.', 'error');
  }
}

/* =========================================================
   QR CODE
   ========================================================= */
function openQrModal(animalId) {
  if (!animalId) return;
  const a = state.animals.find(x => x.id === animalId) || window._profileAnimal;
  if (!a) return;

  const holder = document.getElementById('qrCanvasHolder');
  holder.innerHTML = '';

  const payload = JSON.stringify({
    farm: state.user?.farm_name || '',
    animal: a.name,
    tag: a.tag,
    id: a.id,
  });

  new QRCode(holder, {
    text: payload,
    width: 180,
    height: 180,
    colorDark: '#1e3a5f',
    colorLight: '#ffffff',
  });

  document.getElementById('qrCaption').innerHTML = `<strong>${escapeHtml(a.name)}</strong><br>Tag #${escapeHtml(a.tag)} · ${escapeHtml(state.user?.farm_name || '')}`;
  openSheet('sheetQr');
}

function printQr() {
  const holder = document.getElementById('qrCanvasHolder');
  const a = window._profileAnimal || (state.animals || []).find(x => x.id === currentAnimalId);
  if (!a) return;

  const farmName = escapeHtml(state.user?.farm_name || '');
  const animalName = escapeHtml(a.name);
  const tagNo = escapeHtml(a.tag);
  const breed = a.breed ? escapeHtml(a.breed) : '';
  const gender = a.gender ? (a.gender.charAt(0).toUpperCase() + a.gender.slice(1)) : '';
  const dob = a.dob ? fmtDate(a.dob) : '';

  const canvas = holder.querySelector('canvas');
  const img = holder.querySelector('img');
  let qrSrc = '';
  if (canvas) {
    qrSrc = canvas.toDataURL('image/png');
  } else if (img) {
    qrSrc = img.src;
  }

  const win = window.open('', '_blank');
  win.document.write(`<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>Ear Tag – ${animalName}</title>
<style>
  @page { size: 90mm 55mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Segoe UI', Arial, sans-serif;
    background: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
  }
  .label {
    width: 90mm;
    height: 55mm;
    border: 2.5px solid #1e3a5f;
    border-radius: 7px;
    display: flex;
    overflow: hidden;
    background: #fff;
  }
  .qr-side {
    width: 55mm;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 4mm;
    background: #f0f6ff;
    border-right: 1.5px solid #1e3a5f;
    gap: 3mm;
  }
  .qr-side img {
    width: 42mm;
    height: 42mm;
    display: block;
  }
  .farm-name {
    font-size: 7pt;
    font-weight: 700;
    color: #1e3a5f;
    text-align: center;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }
  .info-side {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 4mm 4mm 3mm;
  }
  .tag-badge {
    background: #1e3a5f;
    color: #fff;
    font-size: 8pt;
    font-weight: 800;
    padding: 2mm 3mm;
    border-radius: 4px;
    letter-spacing: 0.5px;
    text-align: center;
    align-self: flex-start;
  }
  .animal-name {
    font-size: 13pt;
    font-weight: 800;
    color: #1e3a5f;
    line-height: 1.1;
    margin-top: 2mm;
  }
  .detail-rows {
    display: flex;
    flex-direction: column;
    gap: 1.5mm;
    margin-top: auto;
  }
  .detail-row {
    display: flex;
    align-items: baseline;
    gap: 2mm;
  }
  .dl { font-size: 6.5pt; color: #6b7280; text-transform: uppercase; letter-spacing: 0.4px; min-width: 10mm; }
  .dv { font-size: 8pt; font-weight: 600; color: #1e3a5f; }
  .cowlink-footer {
    font-size: 5.5pt;
    color: #9ca3af;
    text-align: right;
    margin-top: 2mm;
    letter-spacing: 0.3px;
  }
</style>
</head><body>
<div class="label">
  <div class="qr-side">
    <img src="${qrSrc}" alt="QR">
    <div class="farm-name">${farmName}</div>
  </div>
  <div class="info-side">
    <div>
      <div class="tag-badge">TAG #${tagNo}</div>
      <div class="animal-name">${animalName}</div>
    </div>
    <div class="detail-rows">
      ${breed ? `<div class="detail-row"><span class="dl">Breed</span><span class="dv">${breed}</span></div>` : ''}
      ${gender ? `<div class="detail-row"><span class="dl">Sex</span><span class="dv">${gender}</span></div>` : ''}
      ${dob ? `<div class="detail-row"><span class="dl">DOB</span><span class="dv">${dob}</span></div>` : ''}
    </div>
    <div class="cowlink-footer">CowLink • ${farmName}</div>
  </div>
</div>
<script>window.onload = () => { window.print(); }<\/script>
</body></html>`);
  win.document.close();
}
/* =========================================================
   EXCEL EXPORT / IMPORT (backup & restore)
   ========================================================= */
async function exportToExcel() {
  showToast('Preparing export...', 'info');
  try {
    const [animals, health, breeding, finance, tasks] = await Promise.all([
      api('animals.php'),
      api('health.php'),
      api('breeding.php'),
      api('transactions.php', { query: { month: state.financeMonth } }),
      api('tasks.php'),
    ]);

    const wb = XLSX.utils.book_new();

    const animalsSheet = XLSX.utils.json_to_sheet(animals.map(a => ({
      ID: a.id, Name: a.name, Tag: a.tag, Type: a.type, Gender: a.gender,
      Breed: a.breed, DOB: a.dob, Pen: a.pen, Lactation: a.lactation,
      RFID: a.rfid, DamTag: a.dam_tag, SireName: a.sire_name,
      Status: a.status, Statuses: (a.statuses || []).join(', '),
    })));
    XLSX.utils.book_append_sheet(wb, animalsSheet, 'Animals');

    const healthSheet = XLSX.utils.json_to_sheet(health.map(h => ({
      AnimalName: h.animal_name, AnimalTag: h.animal_tag, Type: h.type,
      Diagnosis: h.diagnosis, Drug: h.drug, Dosage: h.dosage, Route: h.route,
      Date: h.record_date, Vet: h.vet, WithdrawalDays: h.withdrawal_days, Notes: h.notes,
    })));
    XLSX.utils.book_append_sheet(wb, healthSheet, 'Health');

    const breedingSheet = XLSX.utils.json_to_sheet(breeding.map(b => ({
      AnimalName: b.animal_name, AnimalTag: b.animal_tag, Event: b.event,
      Sire: b.sire, Date: b.event_date, Result: b.result, DueDate: b.due_date,
      Technician: b.technician, Signs: b.signs,
    })));
    XLSX.utils.book_append_sheet(wb, breedingSheet, 'Breeding');

    const financeSheet = XLSX.utils.json_to_sheet(finance.transactions.map(t => ({
      Type: t.type, Category: t.category, Description: t.description,
      Amount: t.amount, Date: t.transaction_date, Reference: t.reference_number,
    })));
    XLSX.utils.book_append_sheet(wb, financeSheet, 'Finance');

    const tasksSheet = XLSX.utils.json_to_sheet(tasks.map(t => ({
      Description: t.description, AssignedTo: t.assigned_to, Priority: t.priority,
      DueDate: t.due_date, Completed: t.is_completed ? 'Yes' : 'No',
    })));
    XLSX.utils.book_append_sheet(wb, tasksSheet, 'Tasks');

    const filename = `CowLink_Backup_${(state.user?.farm_name||'Farm').replace(/\s+/g,'_')}_${todayStr()}.xlsx`;
    XLSX.writeFile(wb, filename);
    showToast('Export complete.', 'success');
  } catch (e) {
    showToast('Export failed.', 'error');
  }
}

async function importFromExcel(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (!confirm('Importing will add records from this file to your farm data. Continue?')) {
    event.target.value = '';
    return;
  }

  try {
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data, { type: 'array' });

    let importedCount = 0;

    if (wb.SheetNames.includes('Animals')) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets['Animals']);
      for (const row of rows) {
        if (!row.Name || !row.Tag) continue;
        try {
          await api('animals.php', {
            method: 'POST',
            body: {
              name: String(row.Name), tag: String(row.Tag),
              type: (row.Type || 'cow').toLowerCase(), gender: (row.Gender || 'female').toLowerCase(),
              breed: row.Breed || '', dob: row.DOB || '', pen: row.Pen || '',
              lactation: parseInt(row.Lactation || 0, 10), rfid: row.RFID || '',
              dam_tag: row.DamTag || '', sire_name: row.SireName || '',
              statuses: row.Statuses ? String(row.Statuses).split(',').map(s => s.trim()).filter(Boolean) : [],
            },
          });
          importedCount++;
        } catch (e) { /* skip duplicates/errors, continue importing */ }
      }
    }

    if (wb.SheetNames.includes('Finance')) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets['Finance']);
      for (const row of rows) {
        if (!row.Category || !row.Amount) continue;
        try {
          await api('transactions.php', {
            method: 'POST',
            body: {
              type: (row.Type || 'expense').toLowerCase(), category: String(row.Category),
              description: row.Description || '', amount: parseFloat(row.Amount),
              date: row.Date || todayStr(), reference_number: row.Reference || '',
            },
          });
          importedCount++;
        } catch (e) { /* skip */ }
      }
    }

    if (wb.SheetNames.includes('Tasks')) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets['Tasks']);
      for (const row of rows) {
        if (!row.Description) continue;
        try {
          await api('tasks.php', {
            method: 'POST',
            body: {
              description: String(row.Description), assigned_to: row.AssignedTo || '',
              priority: (row.Priority || 'med').toLowerCase(), due_date: row.DueDate || '',
            },
          });
          importedCount++;
        } catch (e) { /* skip */ }
      }
    }

    showToast(`Import complete. ${importedCount} records added.`, 'success');
    await refreshAnimals();
    navigateTo('herd');
  } catch (e) {
    showToast('Import failed. Check the file format.', 'error');
  } finally {
    event.target.value = '';
  }
}

/* =========================================================
   OFFLINE BACKUP (localStorage)
   ========================================================= */
async function backupToLocalStorage() {
  try {
    const [animals, health, breeding, tasks, dashboard] = await Promise.all([
      api('animals.php'),
      api('health.php'),
      api('breeding.php'),
      api('tasks.php'),
      api('dashboard.php'),
    ]);
    const backup = {
      savedAt: new Date().toISOString(),
      farm_name: state.user?.farm_name,
      animals, health, breeding, tasks, dashboard,
    };
    localStorage.setItem('cowlink_backup', JSON.stringify(backup));
    showToast('Backup saved to this device.', 'success');
  } catch (e) {
    showToast('Backup failed.', 'error');
  }
}

function restoreFromLocalStorage() {
  const raw = localStorage.getItem('cowlink_backup');
  if (!raw) {
    showToast('No backup found on this device.', 'error');
    return;
  }
  try {
    const backup = JSON.parse(raw);
    const savedDate = new Date(backup.savedAt).toLocaleString();
    alert(
      `Backup found from ${savedDate}\n\n` +
      `Farm: ${backup.farm_name}\n` +
      `Animals: ${backup.animals?.length || 0}\n` +
      `Health records: ${backup.health?.length || 0}\n` +
      `Breeding records: ${backup.breeding?.length || 0}\n` +
      `Tasks: ${backup.tasks?.length || 0}\n\n` +
      `This is a read-only local snapshot. To restore it into your live ` +
      `database, use "Export to Excel" on a working device, then "Import from Excel" here.`
    );
  } catch (e) {
    showToast('Backup file is corrupted.', 'error');
  }
}
