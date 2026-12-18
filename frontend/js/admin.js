/* Admin dashboard: one page, six tabs. Every tab reloads its data from the API. */

const D = { rooms: [], reservations: [], payments: [], users: [], reviews: [] };
let tab = location.hash.slice(1) || "overview";
const ui = {}; // per-tab filter state

function start() {
  $$("#side [data-i]").forEach(s => s.outerHTML = icon(s.dataset.i));
  $("#side").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) go(b.dataset.tab); });
  window.addEventListener("hashchange", () => go(location.hash.slice(1) || "overview"));
  go(tab);
}

async function loadAll() {
  const [rooms, reservations, payments, users, reviews] = await Promise.all([
    API("/rooms/all"), API("/reservations"), API("/payments"), API("/users"), API("/reviews"),
  ]);
  Object.assign(D, { rooms, reservations, payments, users, reviews });
  for (const k of Object.keys(D)) $("#c-" + k).textContent = D[k].length;
}

async function go(t) {
  tab = TABS[t] ? t : "overview";
  if (location.hash.slice(1) !== tab) history.replaceState(null, "", "#" + tab);
  $$("#side [data-tab]").forEach(b => b.setAttribute("aria-current", String(b.dataset.tab === tab)));
  try { await loadAll(); } catch (e) { $("#view").innerHTML = `<div class="empty"><h3>Data couldn't load</h3><p>${esc(e.message)}</p></div>`; return; }
  TABS[tab]();
}
const reload = () => go(tab);

const head = (title, sub, right = "") => `<div class="row-between" style="align-items:flex-end;margin-bottom:20px"><div><h1>${title}</h1><p class="muted" style="margin:0">${sub}</p></div><div class="row">${right}</div></div>`;
const search = (id, ph) => `<input class="input" id="${id}" type="search" placeholder="${ph}" style="width:240px;height:38px" value="${esc(ui[id] || "")}">`;
function bindSearch(id, render) { const el = $("#" + id); if (el) el.oninput = () => { ui[id] = el.value; render(); }; }
const match = (q, ...fields) => !q || fields.some(f => String(f ?? "").toLowerCase().includes(q.toLowerCase()));

/* ------------------------------------------------------------- overview */
function overview() {
  const active = D.reservations.filter(r => r.status !== "CANCELLED");
  const revenue = D.payments.filter(p => p.status === "SUCCESS").reduce((s, p) => s + p.amount, 0);
  const outstanding = D.reservations.filter(r => r.status === "CONFIRMED").reduce((s, r) => s + r.balanceDue, 0);
  const t = today();
  const inHouse = D.reservations.filter(r => r.status === "CONFIRMED" && fmt.toISO(r.checkInDate) <= t && fmt.toISO(r.checkOutDate) > t).length;
  const avail = D.rooms.filter(r => r.status === "AVAILABLE");
  const avgRating = D.reviews.length ? (D.reviews.reduce((s, r) => s + r.rating, 0) / D.reviews.length).toFixed(1) : "—";
  const upcoming = D.reservations.filter(r => r.status !== "CANCELLED" && fmt.toISO(r.checkInDate) >= t)
    .sort((a, b) => fmt.toISO(a.checkInDate).localeCompare(fmt.toISO(b.checkInDate))).slice(0, 6);
  const max = Math.max(1, ...["STANDARD", "SUPERIOR", "DELUXE"].map(ty => active.filter(r => r.roomType === ty).length));
  const wingCount = v => active.filter(r => D.rooms.find(x => x.id === r.roomId)?.view === v).length;
  const wmax = Math.max(1, wingCount("SUNRISE"), wingCount("SUNSET"));

  $("#view").innerHTML = head("Overview", `Signed in as ${esc(Auth.name || "admin")}. Today is ${fmt.date(t)}.`, `<button class="btn btn-ghost" onclick="reload()">${icon("refresh")}Refresh</button>`) + `
    <div class="stats">
      <div class="stat hero-stat"><div class="si">${icon("receipt")}</div><span>Revenue received</span><strong>${fmt.money(revenue)}</strong><small>${D.payments.length} payments</small></div>
      <div class="stat"><div class="si amber">${icon("cash")}</div><span>Balance still owed</span><strong>${fmt.money(outstanding)}</strong><small>on confirmed bookings</small></div>
      <div class="stat"><div class="si blue">${icon("calendar")}</div><span>Active bookings</span><strong>${active.length}</strong><small>${D.reservations.filter(r => r.status === "PENDING").length} awaiting fee, ${inHouse} in house today</small></div>
      <div class="stat"><div class="si violet">${icon("bed")}</div><span>Rooms open</span><strong>${avail.length} / ${D.rooms.length}</strong><small>average rating ${avgRating}</small></div>
    </div>
    <div class="two-col">
      <div class="panel"><div class="panel-head"><h3>Next arrivals</h3><a href="#reservations">All reservations</a></div>
        ${upcoming.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Guest</th><th>Room</th><th>Arrives</th><th>Status</th></tr></thead><tbody>
        ${upcoming.map(r => `<tr><td>${esc(r.guestName)}</td><td>${esc(r.roomNumber)}</td><td>${fmt.dateShort(r.checkInDate)}</td><td>${statusPill(r.status)}</td></tr>`).join("")}</tbody></table></div>`
        : `<p class="muted" style="margin:0">No upcoming arrivals.</p>`}</div>
      <div class="panel"><div class="panel-head"><h3>Active bookings by room</h3></div>
        ${["STANDARD", "SUPERIOR", "DELUXE"].map(ty => { const n = active.filter(r => r.roomType === ty).length; return `<div class="bar-row"><span>${fmt.title(ty)}</span><div class="bar"><i style="width:${n / max * 100}%"></i></div><strong class="num">${n}</strong></div>`; }).join("")}
        <h4 style="margin:22px 0 12px">By wing</h4>
        ${["SUNRISE", "SUNSET"].map(v => { const n = wingCount(v); return `<div class="bar-row"><span>${fmt.view(v)}</span><div class="bar ${v.toLowerCase()}"><i style="width:${n / wmax * 100}%"></i></div><strong class="num">${n}</strong></div>`; }).join("")}
      </div>
    </div>`;
}

/* ------------------------------------------------------------- rooms */
function rooms() {
  ui.roomStatus ??= "";
  $("#view").innerHTML = head("Rooms", "Add rooms, change prices, or take a room out of service.",
    `${search("roomQ", "Search room number")}<button class="btn btn-primary" id="addRoom">${icon("plus")}Add room</button>`) +
    `<div class="chips" id="roomChips">${["", "AVAILABLE", "MAINTENANCE", "INACTIVE"].map(s => `<button class="chip" data-s="${s}" aria-pressed="${ui.roomStatus === s}">${s ? fmt.title(s) : "All"}<span class="n">${s ? D.rooms.filter(r => r.status === s).length : D.rooms.length}</span></button>`).join("")}</div>
     <div id="roomTable"></div>`;
  const render = () => {
    const list = D.rooms.filter(r => (!ui.roomStatus || r.status === ui.roomStatus) && match(ui.roomQ, r.roomNumber, r.type, r.description));
    $("#roomTable").innerHTML = list.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Room</th><th>Type</th><th>Wing</th><th>Cooling</th><th class="num">Guests</th><th class="num">Price / night</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map(r => `<tr><td><div class="t-room"><img src="${roomImg(r)}" alt=""><strong>${esc(r.roomNumber)}</strong></div></td><td>${fmt.title(r.type)}</td><td>${wingTag(r.view)}</td><td>${fmt.ac(r.acType)}</td>
        <td class="num">${r.capacity}</td><td class="num">${fmt.money(r.price)}</td><td>${statusPill(r.status)}</td>
        <td class="actions"><button class="btn btn-ghost btn-sm" data-edit="${r.id}">Edit</button>
        ${r.status === "INACTIVE" ? `<button class="btn btn-ghost btn-sm" data-reopen="${r.id}">Reopen</button>` : `<button class="btn btn-danger btn-sm" data-off="${r.id}">Deactivate</button>`}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty"><p>No rooms match.</p></div>`;
  };
  render(); bindSearch("roomQ", render);
  $("#roomChips").onclick = e => { const c = e.target.closest(".chip"); if (!c) return; ui.roomStatus = c.dataset.s; rooms(); };
  $("#addRoom").onclick = () => roomForm();
  $("#roomTable").onclick = async e => {
    const ed = e.target.closest("[data-edit]"), off = e.target.closest("[data-off]"), re = e.target.closest("[data-reopen]");
    if (ed) roomForm(D.rooms.find(r => r.id === +ed.dataset.edit));
    if (off) {
      const r = D.rooms.find(x => x.id === +off.dataset.off);
      if (!await confirmBox({ title: `Deactivate room ${r.roomNumber}?`, text: "Guests won't be able to see or book it. Existing bookings stay as they are. You can reopen it later.", ok: "Deactivate", danger: true })) return;
      try { await withBusy(off, () => API("/rooms/" + r.id, { method: "DELETE" })); toast(`Room ${r.roomNumber} deactivated.`); reload(); } catch {}
    }
    if (re) {
      const r = D.rooms.find(x => x.id === +re.dataset.reopen);
      try { await withBusy(re, () => API("/rooms/" + r.id, { method: "PUT", body: { ...r, status: "AVAILABLE" } })); toast(`Room ${r.roomNumber} reopened.`); reload(); } catch {}
    }
  };
}

function roomForm(room) {
  const r = room || { roomNumber: "", type: "STANDARD", view: "SUNRISE", acType: "AC", price: "", capacity: 2, description: "", status: "AVAILABLE" };
  const opt = (vals, cur, lab = fmt.title) => vals.map(v => `<option value="${v}" ${v === cur ? "selected" : ""}>${lab(v)}</option>`).join("");
  const d = openModal({
    title: room ? `Edit room ${room.roomNumber}` : "Add a room",
    body: `<form id="roomF" class="form-grid" novalidate>
      <div class="field"><label for="rNo">Room number</label><input class="input" id="rNo" name="roomNumber" value="${esc(r.roomNumber)}" placeholder="e.g. A-106" required></div>
      <div class="field"><label for="rType">Type</label><select class="select" id="rType" name="type">${opt(["STANDARD", "SUPERIOR", "DELUXE"], r.type)}</select></div>
      <div class="field"><label for="rView">Wing</label><select class="select" id="rView" name="view">${opt(["SUNRISE", "SUNSET"], r.view, fmt.view)}</select></div>
      <div class="field"><label for="rAc">Cooling</label><select class="select" id="rAc" name="acType">${opt(["AC", "NON_AC"], r.acType, fmt.ac)}</select></div>
      <div class="field"><label for="rPrice">Price per night (LKR)</label><input class="input" id="rPrice" name="price" type="number" min="1" step="100" value="${r.price}" required></div>
      <div class="field"><label for="rCap">Sleeps</label><input class="input" id="rCap" name="capacity" type="number" min="1" max="10" value="${r.capacity}" required></div>
      <div class="field full"><label for="rStatus">Status</label><select class="select" id="rStatus" name="status">${opt(["AVAILABLE", "MAINTENANCE", "INACTIVE"], r.status)}</select></div>
      <div class="field full"><label for="rDesc">Description</label><textarea class="textarea" id="rDesc" name="description" maxlength="200" style="min-height:80px">${esc(r.description || "")}</textarea><span class="hint">Up to 200 characters</span></div>
    </form>`,
    actions: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="rSave">${room ? "Save changes" : "Add room"}</button>`,
  });
  d.querySelector("#rSave").onclick = async () => {
    const f = d.querySelector("#roomF"), body = formData(f);
    body.price = +body.price; body.capacity = +body.capacity;
    if (!body.roomNumber.trim()) return showFormError(f, "Enter a room number.");
    if (!(body.price >= 1)) return showFormError(f, "Price must be at least 1.");
    if (!(body.capacity >= 1)) return showFormError(f, "A room must sleep at least 1 guest.");
    try {
      await withBusy(d.querySelector("#rSave"), () => room ? API("/rooms/" + room.id, { method: "PUT", body }) : API("/rooms", { method: "POST", body }), { silent: true });
      toast(room ? "Room updated." : "Room added."); d.close(); reload();
    } catch (e) { showFormError(f, e.message); }
  };
}

/* ------------------------------------------------------------- reservations */
function reservations() {
  ui.resStatus ??= "";
  $("#view").innerHTML = head("Reservations", "Every booking. Change a booking's status or cancel it for the guest.", search("resQ", "Search guest, room or #")) +
    `<div class="chips" id="resChips">${["", "PENDING", "CONFIRMED", "CANCELLED"].map(s => `<button class="chip" data-s="${s}" aria-pressed="${ui.resStatus === s}">${s ? fmt.title(s) : "All"}<span class="n">${s ? D.reservations.filter(r => r.status === s).length : D.reservations.length}</span></button>`).join("")}</div><div id="resTable"></div>`;
  const render = () => {
    const list = D.reservations.filter(r => (!ui.resStatus || r.status === ui.resStatus) && match(ui.resQ, r.guestName, r.guestEmail, r.roomNumber, "#" + r.id));
    $("#resTable").innerHTML = list.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>Guest</th><th>Room</th><th>Stay</th><th class="num">Total</th><th class="num">Paid</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map(r => `<tr><td>${r.id}</td><td><div class="t-user"><span class="ava">${esc(r.guestName.split(" ").map(x => x[0]).join("").slice(0, 2).toUpperCase())}</span><div><strong>${esc(r.guestName)}</strong><div class="faint">${esc(r.guestEmail)}</div></div></div></td><td><div class="t-room"><img src="${roomImg(r)}" alt=""><div><strong>${esc(r.roomNumber)}</strong><div class="faint">${fmt.title(r.roomType)}</div></div></div></td>
        <td>${fmt.dateShort(r.checkInDate)} to ${fmt.dateShort(r.checkOutDate)}<div class="faint">${r.nights} night${r.nights > 1 ? "s" : ""}</div></td>
        <td class="num">${fmt.money(r.totalPrice)}</td><td class="num">${fmt.money(r.paidAmount)}</td>
        <td><select class="select" data-status="${r.id}" style="height:34px;width:auto" aria-label="Status of reservation ${r.id}">${["PENDING", "CONFIRMED", "CANCELLED"].map(s => `<option value="${s}" ${s === r.status ? "selected" : ""}>${fmt.title(s)}</option>`).join("")}</select></td>
        <td class="actions">${r.status !== "CANCELLED" ? `<button class="btn btn-danger btn-sm" data-cancel="${r.id}">Cancel</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty"><p>No reservations match.</p></div>`;
  };
  render(); bindSearch("resQ", render);
  $("#resChips").onclick = e => { const c = e.target.closest(".chip"); if (!c) return; ui.resStatus = c.dataset.s; reservations(); };
  $("#resTable").onchange = async e => {
    const s = e.target.closest("[data-status]"); if (!s) return;
    const r = D.reservations.find(x => x.id === +s.dataset.status);
    try { await API(`/reservations/${r.id}/status`, { method: "PUT", body: { status: s.value } }); toast(`Reservation #${r.id} is now ${s.value.toLowerCase()}.`); reload(); }
    catch (err) { toast(err.message, "bad"); s.value = r.status; }
  };
  $("#resTable").onclick = async e => {
    const c = e.target.closest("[data-cancel]"); if (!c) return;
    const r = D.reservations.find(x => x.id === +c.dataset.cancel);
    if (!await confirmBox({ title: `Cancel reservation #${r.id}?`, text: `${r.guestName}, room ${r.roomNumber}, ${fmt.date(r.checkInDate)} to ${fmt.date(r.checkOutDate)}. The guest is notified.`, ok: "Cancel reservation", danger: true })) return;
    try { await withBusy(c, () => API(`/reservations/${r.id}/cancel`, { method: "DELETE" })); toast("Reservation cancelled."); reload(); } catch {}
  };
}

/* ------------------------------------------------------------- payments */
function payments() {
  const total = D.payments.reduce((s, p) => s + p.amount, 0);
  $("#view").innerHTML = head("Payments", `${D.payments.length} payments, ${fmt.money(total)} in total.`, search("payQ", "Search guest, room or booking #")) + `<div id="payTable"></div>`;
  const render = () => {
    const list = D.payments.filter(p => match(ui.payQ, p.guestName, p.roomNumber, "#" + p.reservationId, p.paymentMethod));
    $("#payTable").innerHTML = list.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Booking</th><th>Guest</th><th>Room</th><th>For</th><th>Method</th><th>Status</th><th class="num">Amount</th><th></th></tr></thead><tbody>
      ${list.map(p => `<tr><td>${fmt.dateTime(p.paymentDate)}</td><td>#${p.reservationId}</td><td>${esc(p.guestName)}</td><td>${esc(p.roomNumber)}</td>
        <td>${p.type === "BOOKING_FEE" ? "Booking fee" : p.type === "FINAL_PAYMENT" ? "Balance" : "—"}</td><td>${fmt.title(p.paymentMethod)}</td><td>${statusPill(p.status)}</td>
        <td class="num">${fmt.money(p.amount)}</td><td class="actions"><button class="btn btn-danger btn-sm" data-del="${p.id}">Delete</button></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty"><p>No payments yet.</p></div>`;
  };
  render(); bindSearch("payQ", render);
  $("#payTable").onclick = async e => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    const p = D.payments.find(x => x.id === +b.dataset.del);
    const fee = p.type === "BOOKING_FEE";
    if (!await confirmBox({ title: "Delete this payment record?", text: `${fmt.money(p.amount)} from ${p.guestName} for booking #${p.reservationId}.${fee ? " Removing a booking fee moves the booking back to pending." : ""}`, ok: "Delete payment", danger: true })) return;
    try { await withBusy(b, () => API("/payments/" + p.id, { method: "DELETE" })); toast("Payment deleted."); reload(); } catch {}
  };
}

/* ------------------------------------------------------------- users */
function users() {
  $("#view").innerHTML = head("Users", "Edit guest details, or deactivate accounts so they can't sign in.", search("userQ", "Search name, email or NIC")) + `<div id="userTable"></div>`;
  const render = () => {
    const list = D.users.filter(u => match(ui.userQ, u.username, u.email, u.firstName, u.lastName, u.nic, u.phoneNumber));
    $("#userTable").innerHTML = `<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>NIC</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map(u => { const nm = ((u.firstName || "") + " " + (u.lastName || "")).trim() || u.username; return `<tr><td><div class="t-user"><span class="ava">${esc(nm.split(" ").map(x => x[0]).join("").slice(0, 2).toUpperCase())}</span><div><strong>${esc(nm)}</strong><div class="faint">@${esc(u.username)}</div></div></div></td>
        <td>${esc(u.email)}</td><td>${esc(u.phoneNumber)}</td><td>${esc(u.nic)}</td><td>${u.role === "ADMIN" ? '<span class="pill plain">Admin</span>' : "Guest"}</td>
        <td>${u.active ? '<span class="pill ok">Active</span>' : '<span class="pill bad">Deactivated</span>'}</td>
        <td class="actions"><button class="btn btn-ghost btn-sm" data-edit="${u.id}">Edit</button>
        ${u.role === "ADMIN" ? "" : u.active ? `<button class="btn btn-danger btn-sm" data-off="${u.id}">Deactivate</button>` : `<button class="btn btn-ghost btn-sm" data-on="${u.id}">Activate</button>`}</td></tr>`; }).join("")}</tbody></table></div>`;
  };
  render(); bindSearch("userQ", render);
  $("#userTable").onclick = async e => {
    const ed = e.target.closest("[data-edit]"), off = e.target.closest("[data-off]"), on = e.target.closest("[data-on]");
    if (ed) userForm(D.users.find(u => u.id === +ed.dataset.edit));
    if (off) {
      const u = D.users.find(x => x.id === +off.dataset.off);
      if (!await confirmBox({ title: `Deactivate ${u.username}?`, text: "They won't be able to sign in until you activate the account again. Their bookings are kept.", ok: "Deactivate", danger: true })) return;
      try { await withBusy(off, () => API("/users/" + u.id, { method: "DELETE" })); toast("User deactivated."); reload(); } catch {}
    }
    if (on) { try { await withBusy(on, () => API("/users/activate/" + on.dataset.on, { method: "PUT" })); toast("User activated."); reload(); } catch {} }
  };
}

function userForm(u) {
  const f = (k, l, t = "text", full = false) => `<div class="field ${full ? "full" : ""}"><label for="u_${k}">${l}</label><input class="input" id="u_${k}" name="${k}" type="${t}" value="${esc(u[k] || "")}"></div>`;
  const d = openModal({
    title: `Edit ${u.username}`,
    body: `<form id="userF" class="form-grid" novalidate>${f("firstName", "First name")}${f("lastName", "Last name")}${f("username", "Username")}${f("phoneNumber", "Phone", "tel")}${f("email", "Email", "email", true)}${f("nic", "NIC", "text", true)}</form>`,
    actions: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="uSave">Save changes</button>`,
  });
  d.querySelector("#uSave").onclick = async () => {
    const form = d.querySelector("#userF"), body = formData(form);
    if (!body.username.trim() || !body.email.trim() || !body.phoneNumber.trim() || !body.nic.trim()) return showFormError(form, "Username, email, phone and NIC are required.");
    try { await withBusy(d.querySelector("#uSave"), () => API("/users/" + u.id, { method: "PUT", body }), { silent: true }); toast("User updated."); d.close(); reload(); }
    catch (e) { showFormError(form, e.message); }
  };
}

/* ------------------------------------------------------------- reviews */
function reviews() {
  $("#view").innerHTML = head("Reviews", "Remove reviews that break the house rules.", search("revQ", "Search guest, room or text")) + `<div id="revTable"></div>`;
  const render = () => {
    const list = D.reviews.filter(r => match(ui.revQ, r.userName, r.roomNumber, r.comment));
    $("#revTable").innerHTML = list.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Guest</th><th>Room</th><th>Rating</th><th>Comment</th><th></th></tr></thead><tbody>
      ${list.map(r => `<tr><td>${fmt.date(r.createdAt)}</td><td>${esc(r.userName)}</td><td>${esc(r.roomNumber)}</td><td>${stars(r.rating)}</td><td style="max-width:360px">${esc(r.comment || "")}</td>
        <td class="actions"><button class="btn btn-danger btn-sm" data-del="${r.id}">Delete</button></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty"><p>No reviews yet.</p></div>`;
  };
  render(); bindSearch("revQ", render);
  $("#revTable").onclick = async e => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    const r = D.reviews.find(x => x.id === +b.dataset.del);
    if (!await confirmBox({ title: "Delete this review?", text: `${r.userName}'s review of room ${r.roomNumber} will be removed for everyone.`, ok: "Delete review", danger: true })) return;
    try { await withBusy(b, () => API("/reviews/delete/" + r.id, { method: "DELETE" })); toast("Review deleted."); reload(); } catch {}
  };
}

const TABS = { overview, rooms, reservations, payments, users, reviews };

if (App.init({ page: "admin", need: "ADMIN" })) start();
