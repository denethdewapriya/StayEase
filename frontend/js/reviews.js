App.init({ page: "reviews" });

let all = [], mine = [], bookings = [];
const isGuest = Auth.loggedIn && !Auth.isAdmin;

async function load() {
  try {
    all = await API("/reviews", { auth: false });
    if (isGuest) [mine, bookings] = await Promise.all([API("/reviews/my"), API("/reservations/my")]);
  } catch (e) {
    $("#allList").innerHTML = `<p class="muted">${esc(e.message)}</p>`; return;
  }
  renderAll();
  if (isGuest) renderMine();
}

function reviewRow(r, actions = "") {
  return `<div class="review">
    <div class="who"><div><strong>${esc(r.userName)}</strong> <span class="faint">on <a href="room.html?id=${r.roomId}">room ${esc(r.roomNumber)}</a>, ${fmt.title(r.roomType).toLowerCase()}</span></div>
      <span class="row" style="gap:8px">${stars(r.rating)}<span class="faint">${fmt.date(r.createdAt)}</span></span></div>
    ${r.comment ? `<p>${esc(r.comment)}</p>` : ""}${actions}</div>`;
}

function renderAll() {
  const f = +$("#rf").value;
  const list = f ? all.filter(r => r.rating === f) : all;
  if (all.length) {
    const avg = all.reduce((s, r) => s + r.rating, 0) / all.length;
    $("#avgLine").innerHTML = `${stars(Math.round(avg))} ${avg.toFixed(1)} average from ${all.length} review${all.length > 1 ? "s" : ""}`;
  } else $("#avgLine").textContent = "";
  $("#allList").innerHTML = list.length ? list.map(r => reviewRow(r)).join("")
    : `<p class="muted" style="margin:0">${all.length ? "No reviews with this rating." : "No reviews yet. Guests can review a room once their booking is confirmed."}</p>`;
}
$("#rf").onchange = renderAll;

function renderMine() {
  $("#mine").classList.remove("hidden");
  const reviewedRooms = new Set(mine.map(r => r.roomId));
  const seen = new Set();
  const can = bookings.filter(b => b.status === "CONFIRMED" && !reviewedRooms.has(b.roomId) && !seen.has(b.roomId) && seen.add(b.roomId));
  $("#toReview").innerHTML = can.length
    ? can.map(b => `<div class="row-between review"><div class="t-room"><img src="${roomImg(b)}" alt=""><div><strong>Room ${esc(b.roomNumber)}</strong><div class="faint">${fmt.date(b.checkInDate)} to ${fmt.date(b.checkOutDate)}</div></div></div>
        <button class="btn btn-primary btn-sm" data-write="${b.roomId}" data-no="${esc(b.roomNumber)}">Write a review</button></div>`).join("")
    : `<p class="muted" style="margin:0">Nothing to review right now. Rooms appear here once a booking is confirmed.</p>`;
  $("#myList").innerHTML = mine.length
    ? mine.map(r => reviewRow(r, `<div class="row" style="margin-top:10px"><button class="btn btn-ghost btn-sm" data-edit="${r.id}">${icon("edit")}Edit</button><button class="btn btn-danger btn-sm" data-del="${r.id}">${icon("trash")}Delete</button></div>`)).join("")
    : `<p class="muted" style="margin:0">You haven't written any reviews yet.</p>`;
}

document.addEventListener("click", async e => {
  const w = e.target.closest("[data-write]"), ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
  if (w && await reviewDialog({ roomId: +w.dataset.write, roomNumber: w.dataset.no })) load();
  if (ed) { const r = mine.find(x => x.id === +ed.dataset.edit); if (await reviewDialog({ roomId: r.roomId, roomNumber: r.roomNumber, review: r })) load(); }
  if (del) {
    const r = mine.find(x => x.id === +del.dataset.del);
    if (!await confirmBox({ title: "Delete this review?", text: `Your review of room ${r.roomNumber} will be removed.`, ok: "Delete review", danger: true })) return;
    try { await withBusy(del, () => API("/reviews/delete/" + r.id, { method: "DELETE" })); toast("Review deleted."); load(); } catch {}
  }
});

load();
