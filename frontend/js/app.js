/* =====================================================================
   StayEase shared script — loaded by every page.
   - API(): fetch wrapper that adds the JWT and turns errors into messages
   - Auth:  token / role kept in localStorage
   - UI:    nav, footer, icons, toasts, confirm dialogs, formatters
   ===================================================================== */

// API_BASE comes from js/config.js (loaded before this file)

/* ------------------------------------------------------------- auth */
const Auth = {
  get token() { return localStorage.getItem("se_token"); },
  get role() { return localStorage.getItem("se_role"); },
  get name() { return localStorage.getItem("se_name") || ""; },
  get loggedIn() { return !!this.token; },
  get isAdmin() { return this.role === "ADMIN"; },
  save(token, role) { localStorage.setItem("se_token", token); localStorage.setItem("se_role", role); },
  setName(n) { localStorage.setItem("se_name", n || ""); },
  clear() { ["se_token", "se_role", "se_name"].forEach(k => localStorage.removeItem(k)); },
  logout() { this.clear(); location.href = "index.html"; },
  // send the visitor to login and bring them back afterwards
  toLogin() { location.href = "login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search); },
};

/* ------------------------------------------------------------- api */
class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function API(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth && Auth.token) headers.Authorization = "Bearer " + Auth.token;
  let res;
  try {
    res = await fetch(API_BASE + "/api" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    showOffline();
    throw new ApiError(0, "Can't reach the server. Start the Spring Boot backend, then reload this page.");
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (res.status === 401 && Auth.loggedIn) {
    // token expired (tokens last 1 hour) -> sign in again
    Auth.clear();
    toast("Your session ended. Please sign in again.", "bad");
    setTimeout(() => Auth.toLogin(), 900);
    throw new ApiError(401, "Session ended");
  }
  if (!res.ok) {
    const msg = (data && data.message) || (typeof data === "string" && data) || `Request failed (${res.status})`;
    throw new ApiError(res.status, msg);
  }
  return data;
}

// One clear notice at the top of the page when the backend isn't running
function showOffline() {
  if ($("#offlineBar")) return;
  const bar = document.createElement("div");
  bar.id = "offlineBar";
  bar.setAttribute("role", "alert");
  bar.style.cssText = "background:#fde5e5;color:#9b2c2c;padding:10px 16px;text-align:center;font-size:.93rem;border-bottom:1px solid #f5c2c2";
  bar.innerHTML = `The backend isn't reachable at <strong>${API_BASE}</strong>. Start it with <code>mvn spring-boot:run</code> in the backend folder, then reload.`;
  document.body.prepend(bar);
}

/* ------------------------------------------------------------- formatters */
const fmt = {
  money(v) { return "LKR " + Number(v || 0).toLocaleString("en-LK", { maximumFractionDigits: 2 }); },
  // accepts "2026-10-04" or [2026,10,4]
  toISO(d) {
    if (!d) return "";
    if (Array.isArray(d)) return `${d[0]}-${String(d[1]).padStart(2, "0")}-${String(d[2]).padStart(2, "0")}`;
    return String(d).slice(0, 10);
  },
  date(d) {
    const iso = fmt.toISO(d); if (!iso) return "—";
    const [y, m, day] = iso.split("-").map(Number);
    return new Date(y, m - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  },
  dateShort(d) {
    const iso = fmt.toISO(d); if (!iso) return "—";
    const [y, m, day] = iso.split("-").map(Number);
    return new Date(y, m - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  },
  dateTime(d) {
    if (!d) return "—";
    const dt = Array.isArray(d) ? new Date(d[0], d[1] - 1, d[2], d[3] || 0, d[4] || 0) : new Date(d);
    return dt.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  },
  ago(d) {
    if (!d) return "";
    const dt = Array.isArray(d) ? new Date(d[0], d[1] - 1, d[2], d[3] || 0, d[4] || 0) : new Date(d);
    const s = (Date.now() - dt.getTime()) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 604800) return Math.floor(s / 86400) + " d ago";
    return fmt.date(dt.toISOString());
  },
  nights(a, b) { return Math.round((new Date(fmt.toISO(b)) - new Date(fmt.toISO(a))) / 864e5); },
  title(s) { return s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ") : ""; },
  ac(s) { return s === "AC" ? "Air conditioned" : "Fan cooled"; },
  view(s) { return s === "SUNRISE" ? "Sunrise wing" : "Sunset wing"; },
};

const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const qs = k => new URLSearchParams(location.search).get(k);
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ------------------------------------------------------------- rooms */
const ROOM_PHOTOS = new Set(["A", "B"].flatMap(w => [1, 2, 3, 4, 5].flatMap(i => [`${w}-10${i}`, `${w}-11${i}`, `${w}-12${i}`])));
const TYPE_PHOTO = { STANDARD: "images/rooms/A-101.jpg", SUPERIOR: "images/rooms/A-111.jpg", DELUXE: "images/rooms/A-121.jpg" };
function roomImg(room) {
  const no = room.roomNumber;
  if (no && ROOM_PHOTOS.has(no)) return `images/rooms/${no}.jpg`;
  return TYPE_PHOTO[room.type || room.roomType] || "images/room1.jpg";
}
const TYPE_INFO = {
  STANDARD: { name: "Standard", blurb: "Queen bed, work desk and a rain shower. Good for two." },
  SUPERIOR: { name: "Superior", blurb: "More room to spread out, with a private balcony and lounge corner." },
  DELUXE: { name: "Deluxe", blurb: "King bed, soaking tub and the widest windows in each wing." },
};
function wingTag(view) {
  if (!view) return "";
  const sun = view === "SUNRISE";
  return `<span class="wing wing-${sun ? "sunrise" : "sunset"}">${icon(sun ? "sunrise" : "sunset")}${sun ? "Sunrise wing" : "Sunset wing"}</span>`;
}
function statusPill(s) {
  const map = { CONFIRMED: "ok", PENDING: "warn", CANCELLED: "bad", AVAILABLE: "ok", MAINTENANCE: "warn", INACTIVE: "bad", SUCCESS: "ok", FAILED: "bad" };
  return `<span class="pill ${map[s] || ""}">${fmt.title(s)}</span>`;
}
function stars(n) {
  let h = '<span class="stars" aria-label="' + n + ' out of 5 stars">';
  for (let i = 1; i <= 5; i++) h += `<span class="${i <= n ? "" : "off"}">${icon("star-fill")}</span>`;
  return h + "</span>";
}
function roomCard(r, extraQuery = "") {
  return `<a class="room-card" href="room.html?id=${r.id}${extraQuery}">
    <div class="media"><img src="${roomImg(r)}" alt="Room ${esc(r.roomNumber)}" loading="lazy" onerror="this.src='${TYPE_PHOTO[r.type] || "images/room1.jpg"}'">${wingTag(r.view)}</div>
    <div class="body">
      <div class="title"><h3>Room ${esc(r.roomNumber)}</h3><span class="type">${fmt.title(r.type)}</span></div>
      <div class="meta"><span>${icon("users")}${r.capacity || "—"} guests</span><span>${icon(r.acType === "AC" ? "snow" : "fan")}${r.acType === "AC" ? "AC" : "Fan"}</span><span>${icon("wifi")}Wifi</span></div>
      <div class="cta-row"><div class="from">Per night<strong>${fmt.money(r.price)}</strong></div><span class="view">View room ${icon("arrowRight")}</span></div>
    </div></a>`;
}

/* ------------------------------------------------------------- icons (inline svg) */
const ICONS = {
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  sunrise: '<path d="M12 2v6M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M8 6l4-4 4 4M16 18a4 4 0 0 0-8 0"/>',
  sunset: '<path d="M12 10V2M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M16 6l-4 4-4-4M16 18a4 4 0 0 0-8 0"/>',
  snow: '<path d="M2 12h20M12 2v20M20 16l-4-4 4-4M4 8l4 4-4 4M16 4l-4 4-4-4M8 20l4-4 4 4"/>',
  fan: '<path d="M10.8 3.5c1.6-1 3.7-.4 4.6 1.2.9 1.6.3 3.7-1.3 4.6l-2.1 1.2M13.2 20.5c-1.6 1-3.7.4-4.6-1.2-.9-1.6-.3-3.7 1.3-4.6l2.1-1.2M3.5 13.2c-1-1.6-.4-3.7 1.2-4.6 1.6-.9 3.7-.3 4.6 1.3l1.2 2.1M20.5 10.8c1 1.6.4 3.7-1.2 4.6-1.6.9-3.7.3-4.6-1.3l-1.2-2.1"/><circle cx="12" cy="12" r="1"/>',
  star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
  "star-fill": '<path fill="currentColor" stroke="none" d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8H8M16 12H8M13 16H8"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  wifi: '<path d="M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M2 8.82a15 15 0 0 1 20 0M12 20h.01"/>',
  coffee: '<path d="M17 8h1a4 4 0 1 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  tv: '<rect x="2" y="7" width="20" height="15" rx="2"/><path d="m17 2-5 5-5-5"/>',
  bath: '<path d="M9 6 6.5 3.5a1.5 1.5 0 0 0-1-.5C4.68 3 4 3.68 4 4.5V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5M2 12h20M7 19v2M17 19v2"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 5L2 7"/>',
  arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  arrowRight: '<path d="M5 12h14M13 5l7 7-7 7"/>',
  arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  pool: '<path d="M2 18c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0M2 22c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0M8 15V5a2 2 0 0 1 4 0M16 15V5a2 2 0 0 0-4 0M8 9h8"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  sparkle: '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>',
  instagram: '<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
  facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
};
function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}
const BRAND_MARK = `<svg class="brand-mark" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none">
<path d="M5 23a15 15 0 0 1 30 0Z" fill="#ff6849"/>
<path d="M10 23a10 10 0 0 1 20 0Z" fill="#ffc84d"/>
<path d="M3 26q8-4 17 0t17 0M8 32q5-3 12 0t12 0" stroke="#13b2a1" stroke-width="3.4" stroke-linecap="round"/></svg>`;

/* ------------------------------------------------------------- toast + dialogs */
function toast(msg, kind = "ok") {
  let box = $(".toasts");
  if (!box) { box = document.createElement("div"); box.className = "toasts"; box.setAttribute("role", "status"); document.body.append(box); }
  const t = document.createElement("div");
  t.className = "toast " + kind;
  t.innerHTML = icon(kind === "bad" ? "alert" : "check") + `<span>${esc(msg)}</span>`;
  box.append(t);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => t.remove(), 4200);
}

// Generic modal. content = html string. Returns the dialog element.
function openModal({ title, body, actions = "" }) {
  const d = document.createElement("dialog");
  d.className = "modal";
  d.innerHTML = `<div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close aria-label="Close">${icon("x")}</button></div>
    <div class="modal-body">${body}</div>${actions ? `<div class="modal-foot">${actions}</div>` : ""}`;
  document.body.append(d);
  d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
  d.addEventListener("close", () => d.remove());
  d.showModal();
  return d;
}

function confirmBox({ title, text, ok = "Confirm", danger = false }) {
  return new Promise(resolve => {
    const d = openModal({
      title, body: `<p class="muted" style="margin:0">${esc(text)}</p>`,
      actions: `<button class="btn btn-ghost" data-close>Keep it</button><button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-ok>${esc(ok)}</button>`,
    });
    let answered = false;
    d.querySelector("[data-ok]").addEventListener("click", () => { answered = true; d.close(); });
    d.addEventListener("close", () => resolve(answered));
  });
}

// Run an async action with a loading state on a button and a toast on error
async function withBusy(btn, fn, { silent = false } = {}) {
  if (btn) { btn.classList.add("loading"); btn.disabled = true; }
  try { return await fn(); }
  catch (e) { if (e.status !== 401 && !silent) toast(e.message, "bad"); throw e; }
  finally { if (btn) { btn.classList.remove("loading"); btn.disabled = false; } }
}

function formData(form) { return Object.fromEntries(new FormData(form).entries()); }
function showFormError(form, msg) {
  let el = form.querySelector(".form-error");
  if (!msg) { el?.remove(); return; }
  if (!el) { el = document.createElement("div"); el.className = "form-error"; el.setAttribute("role", "alert"); form.prepend(el); }
  el.textContent = msg;
}

/* ------------------------------------------------------------- layout */
const NAV = [
  { href: "index.html", label: "Home", key: "home" },
  { href: "rooms.html", label: "Rooms", key: "rooms" },
  { href: "bookings.html", label: "My bookings", key: "bookings", role: "USER" },
  { href: "reviews.html", label: "Reviews", key: "reviews" },
  { href: "about.html", label: "About & contact", key: "about" },
  { href: "admin.html", label: "Admin", key: "admin", role: "ADMIN" },
];

function renderNav(active) {
  const el = $("#nav"); if (!el) return;
  const links = NAV.filter(n => !n.role || n.role === Auth.role)
    .map(n => `<li><a href="${n.href}" ${n.key === active ? 'aria-current="page"' : ""}>${n.label}</a></li>`).join("");
  const initials = (Auth.name || "?").split(" ").map(s => s[0]).join("").slice(0, 2).toUpperCase();
  const right = Auth.loggedIn
    ? `<a class="icon-btn" href="notifications.html" aria-label="Notifications">${icon("bell")}<span class="badge-dot hidden" id="bellCount"></span></a>
       <div class="menu">
         <button class="avatar" id="avatarBtn" aria-haspopup="true" aria-expanded="false" aria-label="Account menu">${esc(initials)}</button>
         <div class="menu-pop hidden" id="avatarMenu">
           <div class="who"><strong id="menuName">${esc(Auth.name || "My account")}</strong><span class="pill blue plain" style="margin-top:4px">${Auth.isAdmin ? "Administrator" : "Guest"}</span></div>
           <a href="profile.html">${icon("user")}Profile & password</a>
           ${Auth.isAdmin ? `<a href="admin.html">${icon("grid")}Admin dashboard</a>` : `<a href="bookings.html">${icon("calendar")}My bookings</a><a href="profile.html#payments">${icon("receipt")}Payment history</a>`}
           <a href="notifications.html">${icon("bell")}Notifications</a>
           <button id="logoutBtn">${icon("logout")}Sign out</button>
         </div>
       </div>`
    : `<a class="btn btn-quiet" href="login.html">Sign in</a><a class="btn btn-primary btn-sm" href="register.html">Create account</a>`;

  el.className = "nav";
  el.innerHTML = `<div class="wrap nav-inner">
      <a class="brand" href="index.html">${BRAND_MARK}StayEase</a>
      <ul class="nav-links" id="navLinks">${links}</ul>
      <div class="nav-actions">${right}
        <button class="icon-btn nav-toggle" id="navToggle" aria-label="Open menu" aria-expanded="false">${icon("menu")}</button>
      </div></div>`;

  $("#navToggle").onclick = e => { const open = $("#navLinks").classList.toggle("open"); e.currentTarget.setAttribute("aria-expanded", open); };
  if (Auth.loggedIn) {
    const btn = $("#avatarBtn"), pop = $("#avatarMenu");
    btn.onclick = e => { e.stopPropagation(); pop.classList.toggle("hidden"); btn.setAttribute("aria-expanded", !pop.classList.contains("hidden")); };
    document.addEventListener("click", e => { if (!e.target.closest(".menu")) pop.classList.add("hidden"); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") pop.classList.add("hidden"); });
    $("#logoutBtn").onclick = () => Auth.logout();
    refreshBell();
    if (!Auth.name) loadMe().catch(() => {});
  }
}

async function loadMe() {
  const me = await API("/users/me");
  Auth.setName(((me.firstName || "") + " " + (me.lastName || "")).trim() || me.username);
  const n = $("#menuName"); if (n) n.textContent = Auth.name;
  const a = $("#avatarBtn"); if (a) a.textContent = Auth.name.split(" ").map(s => s[0]).join("").slice(0, 2).toUpperCase();
  return me;
}

async function refreshBell() {
  try {
    const n = await API("/notifications/unread-count");
    const b = $("#bellCount"); if (!b) return;
    b.textContent = n > 9 ? "9+" : n;
    b.classList.toggle("hidden", !n);
  } catch { /* ignore */ }
}

function renderFooter() {
  const el = $("#footer"); if (!el) return;
  el.className = "footer";
  el.innerHTML = `<div class="wrap">
    <div class="footer-grid">
      <div><a class="brand" href="index.html">${BRAND_MARK}StayEase</a>
        <p style="max-width:36ch">Thirty rooms in two wings above Kandy Lake. One wing wakes with the sun, the other watches it set.</p>
        <div class="socials"><a href="#" aria-label="Instagram">${icon("instagram")}</a><a href="#" aria-label="Facebook">${icon("facebook")}</a><a href="mailto:stay@stayease.lk" aria-label="Email">${icon("mail")}</a></div></div>
      <div><h4>Stay</h4><ul><li><a href="rooms.html">All rooms</a></li><li><a href="rooms.html?view=SUNRISE">Sunrise wing</a></li><li><a href="rooms.html?view=SUNSET">Sunset wing</a></li><li><a href="reviews.html">Guest reviews</a></li></ul></div>
      <div><h4>Your account</h4><ul><li><a href="bookings.html">My bookings</a></li><li><a href="notifications.html">Notifications</a></li><li><a href="profile.html">Profile</a></li></ul></div>
      <div><h4>Visit us</h4><ul><li>No. 12, Lake Drive, Kandy 20000</li><li><a href="tel:+94812345678">+94 81 234 5678</a></li><li><a href="mailto:stay@stayease.lk">stay@stayease.lk</a></li><li>Front desk open 24 hours</li></ul></div>
    </div>
    <div class="legal"><span>© ${new Date().getFullYear()} StayEase Hotel, Kandy</span><span>Check-in from 2 pm, check-out by 11 am</span></div></div>`;
}

// <span data-i="calendar"></span> in the HTML becomes that icon
function hydrateIcons(root = document) {
  $$("[data-brand]", root).forEach(el => { el.innerHTML = BRAND_MARK + "StayEase"; });
  $$("[data-i]", root).forEach(el => { if (!el.querySelector("svg")) el.insertAdjacentHTML("afterbegin", icon(el.dataset.i)); });
}

// Fade sections in as they scroll into view (skipped if the user prefers less motion)
function initReveal() {
  const els = $$(".reveal");
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) { els.forEach(e => e.classList.add("in")); return; }
  const io = new IntersectionObserver(entries => entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { threshold: .12 });
  els.forEach(e => io.observe(e));
}

/* Every page calls App.init({ page, need }) — need: "ANY" | "USER" | "ADMIN" | undefined */
const App = {
  init({ page, need } = {}) {
    if (need && !Auth.loggedIn) { Auth.toLogin(); return false; }
    if (need === "ADMIN" && !Auth.isAdmin) { location.href = "index.html"; return false; }
    if (need === "USER" && Auth.isAdmin) { location.href = "admin.html"; return false; }
    renderNav(page);
    renderFooter();
    hydrateIcons();
    initReveal();
    return true;
  },
};

/* ------------------------------------------------------------- shared review dialog */
// Opens "write" (no review) or "edit" (review given). Resolves true when saved.
function reviewDialog({ roomId, roomNumber, review }) {
  return new Promise(resolve => {
    const editing = !!review;
    const starsHtml = [5, 4, 3, 2, 1].map(n => `<input type="radio" name="rating" id="rs${n}" value="${n}" ${review?.rating === n ? "checked" : ""}><label for="rs${n}" title="${n} star${n > 1 ? "s" : ""}">${icon("star-fill")}<span class="sr-only">${n} stars</span></label>`).join("");
    const d = openModal({
      title: editing ? `Edit your review of room ${roomNumber}` : `Review room ${roomNumber}`,
      body: `<form id="revForm" class="stack" novalidate>
        <fieldset style="border:0;padding:0;margin:0"><legend class="label">Your rating</legend><div class="star-input">${starsHtml}</div></fieldset>
        <div class="field"><label for="revText">What was your stay like?</label><textarea class="textarea" id="revText" maxlength="255" placeholder="The view, the bed, the breakfast…">${esc(review?.comment || "")}</textarea><span class="hint"><span id="revCount">0</span>/255</span></div></form>`,
      actions: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="revSave">${editing ? "Save changes" : "Post review"}</button>`,
    });
    let saved = false;
    const ta = d.querySelector("#revText"), cnt = d.querySelector("#revCount");
    const upd = () => cnt.textContent = ta.value.length; upd(); ta.oninput = upd;
    d.querySelector("#revSave").onclick = async () => {
      const form = d.querySelector("#revForm");
      const rating = +(form.rating.value || 0);
      if (!rating) { showFormError(form, "Pick a star rating."); return; }
      try {
        await withBusy(d.querySelector("#revSave"), () => editing
          ? API("/reviews/update/" + review.id, { method: "PUT", body: { roomId, rating, comment: ta.value.trim() } })
          : API("/reviews", { method: "POST", body: { roomId, rating, comment: ta.value.trim() } }), { silent: true });
        saved = true;
        toast(editing ? "Review updated." : "Review posted. Thank you!");
        d.close();
      } catch (e) { showFormError(form, e.message); }
    };
    d.addEventListener("close", () => resolve(saved));
  });
}
