
const resId = qs("reservation");

async function load() {
  if (!resId) { location.href = "bookings.html"; return; }
  let r, payments;
  try {
    [r, payments] = await Promise.all([API("/reservations/" + resId), API("/payments/reservation/" + resId)]);
  } catch (e) {
    $("#payLead").textContent = "";
    $("#payGrid").innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>We couldn't open this reservation</h3><p>${esc(e.message)}</p><a class="btn btn-ghost" href="bookings.html">Go to my bookings</a></div>`;
    return;
  }
  const feePaid = payments.some(p => p.type === "BOOKING_FEE");
  const finalPaid = payments.some(p => p.type === "FINAL_PAYMENT");
  const stage = r.status === "CANCELLED" ? "cancelled" : !feePaid ? "fee" : !finalPaid ? "final" : "done";
  const fee = Math.round(r.pricePerNight * 0.2 * 100) / 100;
  const amount = stage === "fee" ? fee : stage === "final" ? r.balanceDue : 0;

  $("#payTitle").textContent = { fee: "Confirm your booking", final: "Pay the balance", done: "All paid", cancelled: "Reservation cancelled" }[stage];
  $("#payLead").textContent = {
    fee: "Pay the booking fee now to confirm the room. The rest can be paid any time before you arrive.",
    final: "Your room is confirmed. Settle the remaining balance whenever it suits you.",
    done: "This stay is fully paid. Here's your record.",
    cancelled: "This reservation was cancelled, so it can't be paid.",
  }[stage];

  const summary = `<aside class="panel sum-card">
    <img src="${roomImg(r)}" alt="">
    <div class="sc-body">
    <div class="row-between"><h3 style="margin:0">Room ${esc(r.roomNumber)}</h3>${statusPill(r.status)}</div>
    <p class="muted" style="margin:4px 0 0">${fmt.title(r.roomType)} room · Reservation #${r.id}</p>
    <div class="sum">
      <div><span>Check in</span><strong>${fmt.date(r.checkInDate)}</strong></div>
      <div><span>Check out</span><strong>${fmt.date(r.checkOutDate)}</strong></div>
      <div><span>${fmt.money(r.pricePerNight)} × ${r.nights} night${r.nights > 1 ? "s" : ""}</span><span>${fmt.money(r.totalPrice)}</span></div>
      <div><span>Paid so far</span><span>${fmt.money(r.paidAmount)}</span></div>
      <div class="total"><span>Balance due</span><span>${fmt.money(r.status === "CANCELLED" ? 0 : r.balanceDue)}</span></div>
    </div>
    ${payments.length ? `<h4 style="margin:20px 0 8px">Payments</h4>${payments.map(p => `<div class="row-between faint" style="padding:6px 0;border-top:1px solid var(--line-soft)"><span>${p.type === "BOOKING_FEE" ? "Booking fee" : "Balance"}, ${fmt.title(p.paymentMethod)}<br>${fmt.dateTime(p.paymentDate)}</span><strong style="color:var(--ink)">${fmt.money(p.amount)}</strong></div>`).join("")}` : ""}
    </div>
  </aside>`;

  const steps = `<ol class="steps" aria-label="Progress">
    <li class="done">Reserved</li>
    <li class="${stage === "fee" ? "now" : "done"}">Booking fee</li>
    <li class="${stage === "final" ? "now" : stage === "done" ? "done" : ""}">Balance</li></ol>`;

  let left;
  if (stage === "done" || stage === "cancelled") {
    left = `<div class="panel receipt">
      <div class="tick" style="${stage === "cancelled" ? "background:var(--bad-soft);color:var(--bad)" : ""}">${icon(stage === "done" ? "check" : "x")}</div>
      <h2>${stage === "done" ? "Nothing left to pay" : "No payment needed"}</h2>
      <p class="muted">${stage === "done" ? "See you on " + fmt.date(r.checkInDate) + ". Check-in opens at 2 pm." : "You can book the room again from the rooms page."}</p>
      <div class="row" style="justify-content:center"><a class="btn btn-primary" href="bookings.html">My bookings</a><a class="btn btn-ghost" href="rooms.html">Browse rooms</a></div></div>`;
  } else {
    left = `<form class="panel" id="payForm" novalidate>
      ${steps}
      <div class="row-between" style="align-items:baseline;margin-bottom:18px">
        <h2 style="margin:0">${stage === "fee" ? "Booking fee" : "Remaining balance"}</h2>
        <span class="serif" style="font-size:2rem">${fmt.money(amount)}</span></div>
      <fieldset style="border:0;padding:0;margin:0"><legend class="label" style="margin-bottom:8px">How would you like to pay?</legend>
      <div class="method-list">
        <label class="method"><input type="radio" name="method" value="CARD" checked>${icon("card")}<div><strong>Card</strong><span>Visa or Mastercard</span></div></label>
        <label class="method"><input type="radio" name="method" value="ONLINE">${icon("globe")}<div><strong>Online transfer</strong><span>Bank transfer or wallet</span></div></label>
        <label class="method"><input type="radio" name="method" value="CASH">${icon("cash")}<div><strong>Cash</strong><span>Paid at the front desk</span></div></label>
      </div></fieldset>
      <div id="cardFields" class="form-grid" style="margin-top:18px">
        <div class="field full"><label for="cName">Name on card</label><input class="input" id="cName" autocomplete="cc-name"></div>
        <div class="field full"><label for="cNum">Card number</label><input class="input" id="cNum" inputmode="numeric" autocomplete="cc-number" placeholder="1234 5678 9012 3456" maxlength="19"></div>
        <div class="field"><label for="cExp">Expiry</label><input class="input" id="cExp" placeholder="MM/YY" autocomplete="cc-exp" maxlength="5"></div>
        <div class="field"><label for="cCvc">CVC</label><input class="input" id="cCvc" inputmode="numeric" autocomplete="cc-csc" maxlength="4"></div>
      </div>
      <button class="btn btn-primary btn-block btn-lg" id="payBtn" style="margin-top:24px">Pay ${fmt.money(amount)}</button>
      <p class="faint" style="margin:12px 0 0;text-align:center">${icon("shield").replace("<svg", '<svg style="width:14px;height:14px;vertical-align:-2px"')} Student project: card details are checked in the browser only and never sent or stored.</p>
    </form>`;
  }
  $("#payGrid").innerHTML = left + summary;

  const form = $("#payForm"); if (!form) return;
  const cardFields = $("#cardFields");
  form.addEventListener("change", e => { if (e.target.name === "method") cardFields.classList.toggle("hidden", e.target.value !== "CARD"); });
  $("#cNum").addEventListener("input", e => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 "); });
  $("#cExp").addEventListener("input", e => { let v = e.target.value.replace(/\D/g, "").slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + "/" + v.slice(2); e.target.value = v; });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const method = form.method.value;
    if (method === "CARD") {
      const num = $("#cNum").value.replace(/\s/g, ""), exp = $("#cExp").value, cvc = $("#cCvc").value;
      const [mm, yy] = exp.split("/").map(Number);
      const now = new Date(), expOk = mm >= 1 && mm <= 12 && (2000 + yy > now.getFullYear() || (2000 + yy === now.getFullYear() && mm >= now.getMonth() + 1));
      const err = !$("#cName").value.trim() ? "Enter the name on the card." : num.length !== 16 ? "Card number must be 16 digits." : !expOk ? "Enter a valid expiry date (MM/YY)." : !/^\d{3,4}$/.test(cvc) ? "CVC must be 3 or 4 digits." : null;
      if (err) { showFormError(form, err); return; }
    }
    showFormError(form, null);
    try {
      await withBusy($("#payBtn"), () => API("/payments", { method: "POST", body: { reservationId: r.id, method, type: stage === "fee" ? "BOOKING_FEE" : "FINAL_PAYMENT" } }));
      toast(stage === "fee" ? "Booking fee paid. Your room is confirmed." : "Balance paid. You're all set.");
      refreshBell();
      load();
      window.scrollTo({ top: 0 });
    } catch { /* toast shown */ }
  });
}

if (App.init({ page: "bookings", need: "USER" })) load();
