App.init({ page: "rooms" });

const roomId = qs("id");
let room = null;

const AMENITIES = {
  STANDARD: [["wifi", "Fast wifi"], ["tv", "Smart TV"], ["coffee", "Tea & coffee tray"], ["bath", "Rain shower"]],
  SUPERIOR: [["wifi", "Fast wifi"], ["tv", "Smart TV"], ["coffee", "Tea & coffee tray"], ["bath", "Rain shower"], ["home", "Private balcony"], ["users", "Lounge corner"]],
  DELUXE: [["wifi", "Fast wifi"], ["tv", "Smart TV"], ["coffee", "Espresso machine"], ["bath", "Soaking tub"], ["home", "Wide balcony"], ["bed", "King bed"]],
};

async function load() {
  if (!roomId) { location.href = "rooms.html"; return; }
  try {
    room = await API("/rooms/" + roomId, { auth: false });
  } catch (e) {
    $("#detail").innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>Room not found</h3><p>${esc(e.message)}</p><a class="btn btn-ghost" href="rooms.html">Back to rooms</a></div>`;
    return;
  }
  document.title = `Room ${room.roomNumber} — StayEase`;
  $("#crumbRoom").textContent = "Room " + room.roomNumber;
  const am = AMENITIES[room.type] || AMENITIES.STANDARD;
  const bookable = room.status === "AVAILABLE";

  $("#detail").innerHTML = `
    <div>
      ${galleryHtml(room)}
      <div style="margin-top:28px">
        <div class="row" style="margin-bottom:12px">${wingTag(room.view)}<span class="pill blue plain">${fmt.title(room.type)}</span><span class="pill plain">${icon("users").replace("<svg",'<svg style="width:14px;height:14px"')}Sleeps ${room.capacity}</span></div>
        <h1 style="font-size:3rem">Room ${esc(room.roomNumber)}</h1>
        <p class="muted" style="font-size:1.08rem;max-width:60ch">${esc(room.description || TYPE_INFO[room.type]?.blurb || "")}</p>
        <ul class="amenities">
          <li>${icon("users")}Sleeps ${room.capacity}</li>
          <li>${icon(room.acType === "AC" ? "snow" : "fan")}${fmt.ac(room.acType)}</li>
          <li>${icon(room.view === "SUNRISE" ? "sunrise" : "sunset")}${room.view === "SUNRISE" ? "Faces east, morning sun" : "Faces west, evening sun"}</li>
          ${am.map(([i, t]) => `<li>${icon(i)}${t}</li>`).join("")}
        </ul>
      </div>
      <div class="panel" style="margin-top:36px">
        <div class="panel-head"><h3 id="revTitle">Guest reviews</h3><span id="revAvg"></span></div>
        <div id="reviews"><div class="skel" style="height:60px"></div></div>
      </div>
    </div>

    <aside class="panel book-box" aria-label="Book this room">
      <div class="bb-head"><span class="price-big">${fmt.money(room.price)}</span> <span>/ night</span>
        <div style="font-size:.88rem;opacity:.9;margin-top:4px">Booking fee only ${fmt.money(room.price * 0.2)} to confirm</div></div>
      <div class="bb-body">
      ${bookable ? `
      <form id="bookForm" class="stack" novalidate>
        <div class="form-grid">
          <div class="field"><label for="bIn">Check in</label><input class="input" type="date" id="bIn" required></div>
          <div class="field"><label for="bOut">Check out</label><input class="input" type="date" id="bOut" required></div>
        </div>
        <div class="avail" id="avail" aria-live="polite"></div>
        <div class="sum" id="sum"></div>
        <button class="btn btn-primary btn-block btn-lg" id="bookBtn" type="submit">Reserve this room</button>
        <p class="faint" style="margin:0;text-align:center">${icon("lock").replace("<svg", '<svg style="width:14px;height:14px;vertical-align:-2px"')} You won't be charged yet</p>
      </form>` : `<p class="form-error">This room isn't taking bookings right now.</p>`}
      </div>
    </aside>`;

  setupGallery();
  if (bookable) setupBooking();
  loadReviews();
}

// main photo + 3 more: two rooms of the same type and a hotel photo
function galleryPhotos(r) {
  const digit = { STANDARD: "0", SUPERIOR: "1", DELUXE: "2" }[r.type] || "0";
  const same = [...ROOM_PHOTOS].filter(n => n[3] === digit && n !== r.roomNumber);
  const start = (r.id || 0) % same.length;
  const picks = [same[start], same[(start + 3) % same.length]].map(n => ({ src: `images/rooms/${n}.jpg`, alt: `Another ${fmt.title(r.type).toLowerCase()} room` }));
  const hotel = r.view === "SUNRISE" ? { src: "images/bg.jpg", alt: "Morning view from the sunrise wing" } : { src: "images/rooms-bg.jpg", alt: "Evening view from the sunset wing" };
  return [{ src: roomImg(r), alt: `Room ${r.roomNumber}` }, ...picks, hotel];
}
function galleryHtml(r) {
  const ph = galleryPhotos(r);
  return `<div class="gallery">
    <div class="main"><img id="galMain" src="${ph[0].src}" alt="${esc(ph[0].alt)}" onerror="this.src='${TYPE_PHOTO[r.type]}'"></div>
    <div class="thumbs" role="group" aria-label="Photos">${ph.map((p, i) => `<button type="button" data-src="${p.src}" data-alt="${esc(p.alt)}" aria-pressed="${i === 0}" aria-label="Show photo ${i + 1}"><img src="${p.src}" alt="" loading="lazy"></button>`).join("")}</div>
  </div>`;
}
function setupGallery() {
  $(".gallery .thumbs").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    $("#galMain").src = b.dataset.src; $("#galMain").alt = b.dataset.alt;
    $$(".gallery .thumbs button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  });
}

function setupBooking() {
  const bIn = $("#bIn"), bOut = $("#bOut");
  bIn.min = today();
  bIn.value = qs("checkIn") && qs("checkIn") >= today() ? qs("checkIn") : addDays(today(), 1);
  bOut.value = qs("checkOut") && qs("checkOut") > bIn.value ? qs("checkOut") : addDays(bIn.value, 2);
  bOut.min = addDays(bIn.value, 1);
  bIn.onchange = () => { bOut.min = addDays(bIn.value, 1); if (bOut.value <= bIn.value) bOut.value = addDays(bIn.value, 1); update(); };
  bOut.onchange = update;
  update();

  $("#bookForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!Auth.loggedIn) { Auth.toLogin(); return; }
    if (Auth.isAdmin) { toast("Admin accounts can't make bookings. Sign in as a guest.", "bad"); return; }
    try {
      const res = await withBusy($("#bookBtn"), () => API("/reservations", {
        method: "POST", body: { roomId: room.id, checkInDate: bIn.value, checkOutDate: bOut.value },
      }));
      toast("Room reserved. Pay the booking fee to confirm it.");
      setTimeout(() => location.href = "payment.html?reservation=" + res.id, 600);
    } catch { /* toast shown */ }
  });
}

let checkSeq = 0;
async function update() {
  const ci = $("#bIn").value, co = $("#bOut").value, av = $("#avail"), btn = $("#bookBtn");
  if (!ci || !co || co <= ci) { av.className = "avail bad"; av.textContent = "Check-out must be after check-in."; btn.disabled = true; $("#sum").innerHTML = ""; return; }
  const n = fmt.nights(ci, co);
  $("#sum").innerHTML = `<div><span>${fmt.money(room.price)} × ${n} night${n > 1 ? "s" : ""}</span><span>${fmt.money(room.price * n)}</span></div>
    <div class="muted"><span>Booking fee due now (20% of one night)</span><span>${fmt.money(room.price * 0.2)}</span></div>
    <div class="total"><span>Total stay</span><span>${fmt.money(room.price * n)}</span></div>`;
  av.className = "avail"; av.textContent = "Checking dates…";
  const my = ++checkSeq;
  try {
    const ok = await API(`/rooms/${room.id}/check?checkIn=${ci}&checkOut=${co}`, { auth: false });
    if (my !== checkSeq) return;
    av.className = "avail " + (ok ? "ok" : "bad");
    av.innerHTML = ok ? icon("check") + " Free for these dates" : icon("x") + " Already booked for these dates";
    av.querySelector("svg").style.cssText = "width:18px;height:18px";
    btn.disabled = !ok;
  } catch (e) { av.className = "avail bad"; av.textContent = e.message; }
}

async function loadReviews() {
  try {
    const list = await API(`/reviews/room/${room.id}`, { auth: false });
    if (!list.length) {
      $("#reviews").innerHTML = `<p class="muted" style="margin:0">No reviews for this room yet. Guests can leave one after a confirmed stay.</p>`;
      return;
    }
    const avg = list.reduce((s, r) => s + r.rating, 0) / list.length;
    $("#revAvg").innerHTML = `${stars(Math.round(avg))} <span class="muted">${avg.toFixed(1)} from ${list.length}</span>`;
    $("#reviews").innerHTML = list.map(r => `<div class="review">
      <div class="who"><strong>${esc(r.userName)}</strong><span class="row" style="gap:8px">${stars(r.rating)}<span class="faint">${fmt.date(r.createdAt)}</span></span></div>
      ${r.comment ? `<p>${esc(r.comment)}</p>` : ""}</div>`).join("");
  } catch (e) { $("#reviews").innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}

load();
