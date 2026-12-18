App.init({ page: "rooms" });

const state = {
  checkIn: qs("checkIn") || "", checkOut: qs("checkOut") || "",
  view: qs("view") || "", type: qs("type") || "", ac: qs("acType") || "", guests: qs("guests") || "",
  sort: "num", rooms: [],
};

const fIn = $("#fIn"), fOut = $("#fOut");
fIn.min = today();
fIn.value = state.checkIn; fOut.value = state.checkOut;
fOut.min = state.checkIn ? addDays(state.checkIn, 1) : addDays(today(), 1);
$("#fType").value = state.type; $("#fAc").value = state.ac; $("#fGuests").value = state.guests;
setView(state.view);

function setView(v) {
  state.view = v;
  $$("#viewSeg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
}

$("#viewSeg").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; setView(b.dataset.v); render(); syncUrl(); });
$("#fType").onchange = e => { state.type = e.target.value; render(); syncUrl(); };
$("#fAc").onchange = e => { state.ac = e.target.value; render(); syncUrl(); };
$("#fGuests").onchange = e => { state.guests = e.target.value; render(); syncUrl(); };
$("#sort").onchange = e => { state.sort = e.target.value; render(); };
fIn.onchange = () => {
  state.checkIn = fIn.value;
  fOut.min = addDays(fIn.value || today(), 1);
  if (fIn.value && (!fOut.value || fOut.value <= fIn.value)) fOut.value = addDays(fIn.value, 1);
  state.checkOut = fOut.value; load();
};
fOut.onchange = () => { state.checkOut = fOut.value; load(); };
$("#clearBtn").onclick = () => {
  Object.assign(state, { checkIn: "", checkOut: "", view: "", type: "", ac: "", guests: "" });
  fIn.value = fOut.value = ""; $("#fType").value = $("#fAc").value = $("#fGuests").value = "";
  setView(""); load();
};

function syncUrl() {
  const p = new URLSearchParams();
  if (state.checkIn && state.checkOut) { p.set("checkIn", state.checkIn); p.set("checkOut", state.checkOut); }
  if (state.view) p.set("view", state.view);
  if (state.type) p.set("type", state.type);
  if (state.ac) p.set("acType", state.ac);
  if (state.guests) p.set("guests", state.guests);
  history.replaceState(null, "", "rooms.html" + (p.toString() ? "?" + p : ""));
}

function datesSet() { return state.checkIn && state.checkOut && state.checkOut > state.checkIn; }

async function load() {
  syncUrl();
  $("#grid").innerHTML = Array.from({ length: 6 }, () => `<div><div class="skel" style="aspect-ratio:4/3"></div><div class="skel" style="height:18px;margin-top:12px;width:60%"></div></div>`).join("");
  try {
    state.rooms = datesSet()
      ? await API(`/rooms/available?checkIn=${state.checkIn}&checkOut=${state.checkOut}`, { auth: false })
      : await API("/rooms", { auth: false });
    $("#subtitle").textContent = datesSet()
      ? `Rooms free from ${fmt.date(state.checkIn)} to ${fmt.date(state.checkOut)} (${fmt.nights(state.checkIn, state.checkOut)} nights).`
      : "Every room we can offer right now. Add your dates to see only rooms free for your stay.";
    render();
  } catch (e) {
    $("#grid").innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>Rooms couldn't load</h3><p>${esc(e.message)}</p></div>`;
    $("#resultCount").textContent = "";
  }
}

function render() {
  let list = state.rooms.filter(r =>
    (!state.view || r.view === state.view) &&
    (!state.type || r.type === state.type) &&
    (!state.ac || r.acType === state.ac) &&
    (!state.guests || r.capacity >= +state.guests));
  if (state.sort === "low") list.sort((a, b) => a.price - b.price);
  if (state.sort === "high") list.sort((a, b) => b.price - a.price);
  $("#resultCount").textContent = `${list.length} room${list.length === 1 ? "" : "s"}`;
  const extra = datesSet() ? `&checkIn=${state.checkIn}&checkOut=${state.checkOut}` : "";
  $("#grid").innerHTML = list.length
    ? list.map(r => roomCard(r, extra)).join("")
    : `<div class="empty" style="grid-column:1/-1"><h3>No rooms match</h3><p>Try other dates, or clear a filter.</p><button class="btn btn-ghost" onclick="document.getElementById('clearBtn').click()">Clear filters</button></div>`;
}

load();
