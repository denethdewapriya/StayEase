App.init({ page: "home" });
if (Auth.loggedIn) { const c = $("#ctaRegister"); if (c) { c.textContent = "My bookings"; c.href = Auth.isAdmin ? "admin.html" : "bookings.html"; } }

// ---------- search: default dates tomorrow -> +3 nights
const sIn = $("#sIn"), sOut = $("#sOut");
sIn.min = today(); sIn.value = addDays(today(), 1);
sOut.min = addDays(sIn.value, 1); sOut.value = addDays(sIn.value, 3);
sIn.addEventListener("change", () => {
  sOut.min = addDays(sIn.value, 1);
  if (sOut.value <= sIn.value) sOut.value = addDays(sIn.value, 1);
});
$("#searchForm").addEventListener("submit", e => {
  e.preventDefault();
  location.href = "rooms.html?" + new URLSearchParams({ checkIn: sIn.value, checkOut: sOut.value, guests: $("#sGuests").value });
});

// ---------- rooms: type cards, wing counts, featured carousel, hero stats
(async function loadRooms() {
  try {
    const rooms = await API("/rooms", { auth: false });
    const by = t => rooms.filter(r => r.type === t);
    $("#factRooms").textContent = rooms.length;
    const sr = rooms.filter(r => r.view === "SUNRISE").length, ss = rooms.filter(r => r.view === "SUNSET").length;
    $("#countSunrise").textContent = `See ${sr} sunrise room${sr === 1 ? "" : "s"}`;
    $("#countSunset").textContent = `See ${ss} sunset room${ss === 1 ? "" : "s"}`;

    $("#types").innerHTML = ["STANDARD", "SUPERIOR", "DELUXE"].map(t => {
      const list = by(t);
      const from = list.length ? Math.min(...list.map(r => r.price)) : null;
      return `<a class="type-card" href="rooms.html?type=${t}">
        <img src="${TYPE_PHOTO[t]}" alt="${TYPE_INFO[t].name} room" loading="lazy">
        <span class="tc-price glass">${from ? "From " + fmt.money(from) : "Fully booked"}</span>
        <div class="tc-body">
          <h3>${TYPE_INFO[t].name}</h3>
          <p>${TYPE_INFO[t].blurb}</p>
          <div class="tc-foot"><span>${list.length} room${list.length === 1 ? "" : "s"} available</span><span class="tc-go">${icon("arrowUpRight")}</span></div>
        </div></a>`;
    }).join("");

    // a mix of types for the carousel
    const pick = [];
    for (let i = 0; pick.length < Math.min(8, rooms.length); i++) {
      const t = ["DELUXE", "SUPERIOR", "STANDARD"][i % 3], list = by(t), r = list[Math.floor(i / 3) * 2 % Math.max(list.length, 1)];
      if (r && !pick.includes(r)) pick.push(r); else if (i > 40) break;
    }
    $("#featured").innerHTML = pick.map(r => roomCard(r)).join("") || `<div class="empty">No rooms are open right now.</div>`;
  } catch (e) {
    $("#types").innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>Rooms couldn't load</h3><p>${esc(e.message)}</p></div>`;
    $("#featured").innerHTML = "";
  }
})();

const car = $("#featured");
$("#carPrev").onclick = () => car.scrollBy({ left: -car.clientWidth * .8, behavior: "smooth" });
$("#carNext").onclick = () => car.scrollBy({ left: car.clientWidth * .8, behavior: "smooth" });

// ---------- reviews
(async function loadQuotes() {
  const box = $("#quotes");
  try {
    const all = await API("/reviews", { auth: false });
    if (all.length) {
      const avg = all.reduce((s, r) => s + r.rating, 0) / all.length;
      $("#avgStars").innerHTML = stars(Math.round(avg));
      $("#avgText").textContent = `${avg.toFixed(1)} from ${all.length} review${all.length > 1 ? "s" : ""}`;
    } else {
      $("#avgStars").innerHTML = icon("sparkle"); $("#avgStars").firstElementChild.style.cssText = "width:18px;height:18px";
      $("#avgText").textContent = "Newly opened";
    }
    const reviews = all.filter(r => r.comment).slice(0, 3);
    if (!reviews.length) {
      box.innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>No reviews yet</h3><p>Guests can review a room after their booking is confirmed.</p><a class="btn btn-primary" href="rooms.html">Book the first stay</a></div>`;
      return;
    }
    box.innerHTML = reviews.map(r => `<figure class="quote" style="margin:0">
      ${stars(r.rating)}<blockquote>${esc(r.comment)}</blockquote>
      <footer><span class="ava">${esc((r.userName || "?").slice(0, 1).toUpperCase())}</span><div><strong>${esc(r.userName)}</strong>${fmt.title(r.roomType)} room ${esc(r.roomNumber)}</div></footer></figure>`).join("");
  } catch { box.innerHTML = ""; }
})();

// Manual gallery keeps the booking form still while visitors browse.
const photos = [
  ["bg", "Sunlit loungers beside the infinity pool"],
  ["bg-img1", "Pool terrace at golden hour"],
  ["hotel-bg", "Guest room with panoramic windows"],
  ["rooms-bg", "Palm trees by the pool at sunset"]
];
let photoIndex = 0;
$$(".gallery button").forEach(button => button.addEventListener("click", () => {
  photoIndex = (photoIndex + Number(button.dataset.step) + photos.length) % photos.length;
  const [file, description] = photos[photoIndex];
  $(".hero-img").src = "images/" + file + ".jpg";
  $(".hero-img").alt = description;
  $("#frame").textContent = String(photoIndex + 1).padStart(2, "0") + " / 04";
}));
