
let all = [], myReviews = [], filter = "ALL";

async function load() {
  try {
    [all, myReviews] = await Promise.all([API("/reservations/my"), API("/reviews/my")]);
    render();
  } catch (e) {
    $("#list").innerHTML = `<div class="empty"><h3>Bookings couldn't load</h3><p>${esc(e.message)}</p></div>`;
  }
}

function isUpcoming(r) { return fmt.toISO(r.checkOutDate) >= today(); }

function render() {
  const groups = [
    ["ALL", "All", all],
    ["PENDING", "Awaiting booking fee", all.filter(r => r.status === "PENDING")],
    ["CONFIRMED", "Confirmed", all.filter(r => r.status === "CONFIRMED")],
    ["CANCELLED", "Cancelled", all.filter(r => r.status === "CANCELLED")],
  ];
  $("#chips").innerHTML = groups.map(([k, l, a]) => `<button class="chip" data-k="${k}" aria-pressed="${k === filter}">${l}<span class="n">${a.length}</span></button>`).join("");
  $$("#chips .chip").forEach(c => c.onclick = () => { filter = c.dataset.k; render(); });

  const list = groups.find(g => g[0] === filter)[2];
  if (!all.length) {
    $("#list").innerHTML = `<div class="empty"><h3>No bookings yet</h3><p>Choose a room and your dates to make your first booking.</p><a class="btn btn-primary" href="rooms.html">Browse rooms</a></div>`;
    return;
  }
  if (!list.length) { $("#list").innerHTML = `<div class="empty"><p>Nothing here.</p></div>`; return; }

  $("#list").innerHTML = list.map(r => {
    const reviewed = myReviews.find(v => v.roomId === r.roomId);
    const acts = [];
    if (r.status === "PENDING") acts.push(`<a class="btn btn-primary btn-sm" href="payment.html?reservation=${r.id}">Pay booking fee</a>`);
    if (r.status === "CONFIRMED" && r.balanceDue > 0) acts.push(`<a class="btn btn-primary btn-sm" href="payment.html?reservation=${r.id}">Pay balance</a>`);
    if (r.status === "CONFIRMED" && r.balanceDue <= 0) acts.push(`<a class="btn btn-ghost btn-sm" href="payment.html?reservation=${r.id}">View payments</a>`);
    if (r.status === "PENDING" && isUpcoming(r)) acts.push(`<button class="btn btn-ghost btn-sm" data-act="dates" data-id="${r.id}">Change dates</button>`);
    if (r.status === "CONFIRMED") acts.push(`<button class="btn btn-ghost btn-sm" data-act="review" data-id="${r.id}">${reviewed ? "Edit review" : "Write a review"}</button>`);
    if (r.status !== "CANCELLED" && isUpcoming(r)) acts.push(`<button class="btn btn-danger btn-sm" data-act="cancel" data-id="${r.id}">Cancel booking</button>`);
    return `<article class="booking">
      <a href="room.html?id=${r.roomId}"><img src="${roomImg(r)}" alt="Room ${esc(r.roomNumber)}"></a>
      <div>
        <div class="row" style="gap:10px;margin-bottom:4px"><h3>Room ${esc(r.roomNumber)}</h3>${statusPill(r.status)}</div>
        <div class="dates">${fmt.date(r.checkInDate)} to ${fmt.date(r.checkOutDate)}, ${r.nights} night${r.nights > 1 ? "s" : ""} in a ${fmt.title(r.roomType).toLowerCase()} room</div>
        <div class="money"><span>Total <strong>${fmt.money(r.totalPrice)}</strong></span><span>Paid <strong>${fmt.money(r.paidAmount)}</strong></span>
          ${r.status !== "CANCELLED" ? `<span>Balance <strong>${fmt.money(r.balanceDue)}</strong></span>` : ""}<span class="faint">Booking #${r.id}</span></div>
      </div>
      <div class="actions">${acts.join("")}</div></article>`;
  }).join("");
}

$("#list").addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const r = all.find(x => x.id === +b.dataset.id);
  if (b.dataset.act === "cancel") {
    const ok = await confirmBox({ title: "Cancel this booking?", text: `Room ${r.roomNumber}, ${fmt.date(r.checkInDate)} to ${fmt.date(r.checkOutDate)}. The room will be released for other guests.`, ok: "Cancel booking", danger: true });
    if (!ok) return;
    try { await withBusy(b, () => API(`/reservations/${r.id}/cancel`, { method: "DELETE" })); toast("Booking cancelled."); refreshBell(); load(); } catch {}
  }
  if (b.dataset.act === "dates") changeDates(r);
  if (b.dataset.act === "review") {
    const existing = myReviews.find(v => v.roomId === r.roomId);
    if (await reviewDialog({ roomId: r.roomId, roomNumber: r.roomNumber, review: existing })) load();
  }
});

function changeDates(r) {
  const d = openModal({
    title: `Change dates for room ${r.roomNumber}`,
    body: `<form id="dForm" class="stack" novalidate><div class="form-grid">
      <div class="field"><label for="dIn">Check in</label><input class="input" type="date" id="dIn" min="${today()}" value="${fmt.toISO(r.checkInDate)}"></div>
      <div class="field"><label for="dOut">Check out</label><input class="input" type="date" id="dOut" value="${fmt.toISO(r.checkOutDate)}"></div></div>
      <p class="muted" id="dSum" style="margin:0"></p></form>`,
    actions: `<button class="btn btn-ghost" data-close>Keep current dates</button><button class="btn btn-primary" id="dSave">Save new dates</button>`,
  });
  const dIn = d.querySelector("#dIn"), dOut = d.querySelector("#dOut"), sum = d.querySelector("#dSum");
  const upd = () => {
    dOut.min = addDays(dIn.value || today(), 1);
    const n = dIn.value && dOut.value ? fmt.nights(dIn.value, dOut.value) : 0;
    sum.textContent = n > 0 ? `${n} night${n > 1 ? "s" : ""}, new total ${fmt.money(n * r.pricePerNight)}` : "Check-out must be after check-in.";
  };
  dIn.onchange = dOut.onchange = upd; upd();
  d.querySelector("#dSave").onclick = async () => {
    try {
      await withBusy(d.querySelector("#dSave"), () => API("/reservations/" + r.id, { method: "PUT", body: { checkInDate: dIn.value, checkOutDate: dOut.value } }), { silent: true });
      toast("Dates updated."); d.close(); load();
    } catch (e) { showFormError(d.querySelector("#dForm"), e.message); }
  };
}

if (App.init({ page: "bookings", need: "USER" })) load();
