// ============================================================================
//  StayEase API smoke test - checks every CRUD operation end-to-end.
//
//  1. Start the backend:   mvn spring-boot:run
//  2. In another terminal: java api-test/ApiSmokeTest.java
//     (optional base URL:  java api-test/ApiSmokeTest.java http://localhost:8080)
//
//  Needs only Java 21 - no libraries. It creates a fresh test user and room
//  each run (random suffix), so it is safe to run many times.
// ============================================================================

import java.net.URI;
import java.net.http.*;
import java.time.LocalDate;
import java.util.*;

public class ApiSmokeTest {

    static String BASE = "http://localhost:8080";
    static final HttpClient http = HttpClient.newHttpClient();
    static int passed = 0, failed = 0;

    record Res(int status, Object json, String raw) {
        Object get(String path) { return ApiSmokeTest.get(json, path); }
        String str(String path) { Object v = get(path); return v == null ? null : String.valueOf(v); }
        long id() { return ((Number) get("id")).longValue(); }
        List<?> list() { return json instanceof List<?> l ? l : List.of(); }
    }

    public static void main(String[] args) throws Exception {
        if (args.length > 0) BASE = args[0].replaceAll("/$", "");
        System.out.println("Testing " + BASE + "\n");

        String sfx = String.valueOf(System.currentTimeMillis() % 1_000_000);
        String email = "guest" + sfx + "@test.com";
        LocalDate in = LocalDate.now().plusDays(30), out = in.plusDays(3);

        // ---------------- AUTH / USERS ----------------
        section("Users");
        String adminEmail = System.getenv("STAYEASE_ADMIN_EMAIL");
        String adminPassword = System.getenv("STAYEASE_ADMIN_PASSWORD");
        if (adminEmail == null || adminPassword == null) {
            throw new IllegalStateException("Set STAYEASE_ADMIN_EMAIL and STAYEASE_ADMIN_PASSWORD for the test database");
        }
        Res admin = call("POST", "/api/users/login", null, Map.of("email", adminEmail, "password", adminPassword));
        check("admin can log in", admin.status() == 200 && "ADMIN".equals(admin.str("role")), admin);
        String at = admin.str("token");

        Res reg = call("POST", "/api/users/register", null, Map.of("username", "guest" + sfx, "email", email,
                "password", "secret1", "phoneNumber", "0771234567", "nic", "NIC" + sfx, "firstName", "Test", "lastName", "Guest"));
        check("register user (CREATE)", reg.status() == 200 && reg.get("id") != null, reg);
        long userId = reg.id();

        Res dup = call("POST", "/api/users/register", null, Map.of("username", "x" + sfx, "email", email,
                "password", "secret1", "phoneNumber", "0771234567", "nic", "N2" + sfx));
        check("duplicate email rejected", dup.status() == 400, dup);

        Res weak = call("POST", "/api/users/register", null, Map.of("username", "y" + sfx, "email", "y" + email,
                "password", "123", "phoneNumber", "077", "nic", "N3" + sfx));
        check("short password rejected (validation)", weak.status() == 400, weak);

        Res login = call("POST", "/api/users/login", null, Map.of("email", email, "password", "secret1"));
        check("new user can log in (was broken: users saved inactive)", login.status() == 200 && login.str("token") != null, login);
        String ut = login.str("token");

        Res wrong = call("POST", "/api/users/login", null, Map.of("email", email, "password", "nope123"));
        check("wrong password rejected", wrong.status() == 400, wrong);

        Res me = call("GET", "/api/users/me", ut, null);
        check("get my profile (READ)", me.status() == 200 && email.equals(me.str("email")), me);

        Res upd = call("PUT", "/api/users/" + userId, ut, Map.of("username", "guest" + sfx, "email", email,
                "phoneNumber", "0779999999", "nic", "NIC" + sfx, "firstName", "Updated", "lastName", "Guest"));
        check("update my profile (UPDATE)", upd.status() == 200 && "Updated".equals(upd.str("firstName")), upd);

        Res other = call("PUT", "/api/users/1", ut, Map.of("username", "hack", "email", "h@h.com",
                "phoneNumber", "1", "nic", "1"));
        check("cannot update another user", other.status() == 403 || other.status() == 400, other);

        Res pw = call("PUT", "/api/users/change-password", ut, Map.of("currentPassword", "secret1", "newPassword", "secret2"));
        check("change password", pw.status() == 200, pw);
        Res relog = call("POST", "/api/users/login", null, Map.of("email", email, "password", "secret2"));
        check("log in with new password", relog.status() == 200, relog);
        ut = relog.str("token");

        Res users = call("GET", "/api/users", at, null);
        check("admin lists users", users.status() == 200 && users.list().size() >= 2, users);
        Res usersAsUser = call("GET", "/api/users", ut, null);
        check("normal user cannot list users", usersAsUser.status() == 403, usersAsUser);
        Res noToken = call("GET", "/api/users/me", null, null);
        check("no token -> 401", noToken.status() == 401 || noToken.status() == 403, noToken);

        // ---------------- ROOMS ----------------
        section("Rooms");
        Res rooms = call("GET", "/api/rooms", null, null);
        check("public room list", rooms.status() == 200, rooms);

        String roomNo = "T-" + sfx;
        Map<String, Object> room = new LinkedHashMap<>(Map.of("roomNumber", roomNo, "type", "DELUXE", "price", 20000,
                "capacity", 2, "description", "Smoke test room", "view", "SUNRISE", "acType", "AC"));
        Res created = call("POST", "/api/rooms", at, room);
        check("admin creates room (CREATE)", created.status() == 200 && "AVAILABLE".equals(created.str("status")), created);
        long roomId = created.id();

        check("duplicate room number rejected", call("POST", "/api/rooms", at, room).status() == 400, null);
        check("user cannot create room", call("POST", "/api/rooms", ut, room).status() == 403, null);

        Res one = call("GET", "/api/rooms/" + roomId, null, null);
        check("get one room (READ)", one.status() == 200 && roomNo.equals(one.str("roomNumber")), one);

        room.put("price", 21000); room.put("description", "Updated room");
        Res rupd = call("PUT", "/api/rooms/" + roomId, at, room);
        check("admin updates room (UPDATE) and status is kept", rupd.status() == 200
                && ((Number) rupd.get("price")).doubleValue() == 21000 && "AVAILABLE".equals(rupd.str("status")), rupd);

        Res filt = call("GET", "/api/rooms/filter?type=DELUXE&view=SUNRISE&acType=AC", null, null);
        boolean allMatch = filt.list().stream().allMatch(r -> "DELUXE".equals(get(r, "type")) && "SUNRISE".equals(get(r, "view")));
        check("filter uses type + view + AC together", filt.status() == 200 && allMatch && !filt.list().isEmpty(), filt);

        Res avail = call("GET", "/api/rooms/available?checkIn=" + in + "&checkOut=" + out, null, null);
        check("available rooms for dates", avail.status() == 200 && containsId(avail, roomId), avail);

        // ---------------- RESERVATIONS ----------------
        section("Reservations");
        Res book = call("POST", "/api/reservations", ut, Map.of("roomId", roomId, "checkInDate", in.toString(), "checkOutDate", out.toString()));
        check("book room (CREATE)", book.status() == 200 && "PENDING".equals(book.str("status"))
                && ((Number) book.get("totalPrice")).doubleValue() == 63000, book);
        long resId = book.id();

        Res clash = call("POST", "/api/reservations", ut, Map.of("roomId", roomId, "checkInDate", in.plusDays(1).toString(), "checkOutDate", out.plusDays(1).toString()));
        check("overlapping booking rejected", clash.status() == 400, clash);

        Res past = call("POST", "/api/reservations", ut, Map.of("roomId", roomId, "checkInDate", LocalDate.now().minusDays(5).toString(), "checkOutDate", LocalDate.now().minusDays(2).toString()));
        check("past dates rejected", past.status() == 400, past);

        Res check1 = call("GET", "/api/rooms/" + roomId + "/check?checkIn=" + in + "&checkOut=" + out, null, null);
        check("room shows as unavailable for booked dates", check1.status() == 200 && Boolean.FALSE.equals(check1.json()), check1);

        Res mine = call("GET", "/api/reservations/my", ut, null);
        check("my reservations (READ)", mine.status() == 200 && containsId(mine, resId), mine);

        Res byId = call("GET", "/api/reservations/" + resId, ut, null);
        check("get reservation by id", byId.status() == 200 && roomNo.equals(byId.str("roomNumber")), byId);

        LocalDate in2 = in.plusDays(1), out2 = in.plusDays(5);
        Res rchg = call("PUT", "/api/reservations/" + resId, ut, Map.of("checkInDate", in2.toString(), "checkOutDate", out2.toString()));
        check("change pending reservation dates (UPDATE)", rchg.status() == 200
                && ((Number) rchg.get("totalPrice")).doubleValue() == 84000, rchg);

        Res allRes = call("GET", "/api/reservations", at, null);
        check("admin lists all reservations", allRes.status() == 200 && containsId(allRes, resId), allRes);

        // ---------------- PAYMENTS ----------------
        section("Payments");
        Res finalFirst = call("POST", "/api/payments", ut, Map.of("reservationId", resId, "method", "CARD", "type", "FINAL_PAYMENT"));
        check("final payment before booking fee rejected", finalFirst.status() == 400, finalFirst);

        Res fee = call("POST", "/api/payments", ut, Map.of("reservationId", resId, "method", "CARD", "type", "BOOKING_FEE"));
        check("pay booking fee (CREATE)", fee.status() == 200 && ((Number) fee.get("amount")).doubleValue() == 4200, fee);
        long feeId = fee.id();

        check("reservation is now CONFIRMED", "CONFIRMED".equals(call("GET", "/api/reservations/" + resId, ut, null).str("status")), null);
        check("booking fee cannot be paid twice",
                call("POST", "/api/payments", ut, Map.of("reservationId", resId, "method", "CARD", "type", "BOOKING_FEE")).status() == 400, null);
        check("pending dates cannot be changed after confirming",
                call("PUT", "/api/reservations/" + resId, ut, Map.of("checkInDate", in.toString(), "checkOutDate", out.toString())).status() == 400, null);

        Res fin = call("POST", "/api/payments", ut, Map.of("reservationId", resId, "method", "ONLINE", "type", "FINAL_PAYMENT"));
        check("pay the balance", fin.status() == 200 && ((Number) fin.get("amount")).doubleValue() == 79800, fin);
        long finId = fin.id();
        check("final payment cannot be paid twice",
                call("POST", "/api/payments", ut, Map.of("reservationId", resId, "method", "CARD", "type", "FINAL_PAYMENT")).status() == 400, null);

        Res pr = call("GET", "/api/payments/reservation/" + resId, ut, null);
        check("payments of a reservation (READ)", pr.status() == 200 && pr.list().size() == 2, pr);
        Res pm = call("GET", "/api/payments/my", ut, null);
        check("my payments", pm.status() == 200 && pm.list().size() == 2, pm);
        Res pa = call("GET", "/api/payments", at, null);
        check("admin lists payments", pa.status() == 200 && containsId(pa, feeId), pa);
        Res paid = call("GET", "/api/reservations/" + resId, ut, null);
        check("balance due is 0 after paying", ((Number) paid.get("balanceDue")).doubleValue() == 0, paid);

        // ---------------- REVIEWS ----------------
        section("Reviews");
        Res rv = call("POST", "/api/reviews", ut, Map.of("roomId", roomId, "rating", 5, "comment", "Lovely stay"));
        check("add review for booked room (CREATE)", rv.status() == 200 && ((Number) rv.get("rating")).intValue() == 5, rv);
        long reviewId = rv.id();
        check("second review for same room rejected",
                call("POST", "/api/reviews", ut, Map.of("roomId", roomId, "rating", 4, "comment", "again")).status() == 400, null);
        check("invalid rating rejected",
                call("PUT", "/api/reviews/update/" + reviewId, ut, Map.of("roomId", roomId, "rating", 9, "comment", "x")).status() == 400, null);

        Res rr = call("GET", "/api/reviews/room/" + roomId, null, null);
        check("room reviews (READ, public)", rr.status() == 200 && containsId(rr, reviewId), rr);
        check("all reviews (public)", containsId(call("GET", "/api/reviews", null, null), reviewId), null);
        check("my reviews", containsId(call("GET", "/api/reviews/my", ut, null), reviewId), null);

        Res rvu = call("PUT", "/api/reviews/update/" + reviewId, ut, Map.of("roomId", roomId, "rating", 4, "comment", "Great, small fix"));
        check("update review (UPDATE)", rvu.status() == 200 && ((Number) rvu.get("rating")).intValue() == 4, rvu);

        // ---------------- NOTIFICATIONS ----------------
        section("Notifications");
        Res nl = call("GET", "/api/notifications", ut, null);
        check("my notifications (READ)", nl.status() == 200 && nl.list().size() >= 3, nl);
        Res cnt = call("GET", "/api/notifications/unread-count", ut, null);
        check("unread count", cnt.status() == 200 && ((Number) cnt.json()).longValue() > 0, cnt);
        long nid = ((Number) get(nl.list().get(0), "id")).longValue();
        check("mark one read (UPDATE)", call("PUT", "/api/notifications/" + nid + "/read", ut, null).status() == 200, null);
        check("admin cannot touch user's notification", call("DELETE", "/api/notifications/" + nid, at, null).status() == 403, null);
        check("delete notification (DELETE)", call("DELETE", "/api/notifications/" + nid, ut, null).status() == 200, null);
        check("mark all read", call("PUT", "/api/notifications/read-all", ut, null).status() == 200, null);
        Res cnt0 = call("GET", "/api/notifications/unread-count", ut, null);
        check("unread count is 0", ((Number) cnt0.json()).longValue() == 0, cnt0);

        // ---------------- DELETES / ADMIN ----------------
        section("Deletes and admin actions");
        check("delete booking fee blocked while final payment exists", call("DELETE", "/api/payments/" + feeId, at, null).status() == 400, null);
        check("admin deletes final payment (DELETE)", call("DELETE", "/api/payments/" + finId, at, null).status() == 200, null);
        check("admin deletes booking fee", call("DELETE", "/api/payments/" + feeId, at, null).status() == 200, null);
        check("reservation back to PENDING", "PENDING".equals(call("GET", "/api/reservations/" + resId, at, null).str("status")), null);

        Res st = call("PUT", "/api/reservations/" + resId + "/status", at, Map.of("status", "CONFIRMED"));
        check("admin changes reservation status", st.status() == 200 && "CONFIRMED".equals(st.str("status")), st);

        check("user deletes own review (DELETE)", call("DELETE", "/api/reviews/delete/" + reviewId, ut, null).status() == 200, null);

        check("user cancels reservation (DELETE)", call("DELETE", "/api/reservations/" + resId + "/cancel", ut, null).status() == 200, null);
        check("cancelled twice rejected", call("DELETE", "/api/reservations/" + resId + "/cancel", ut, null).status() == 400, null);
        Res free = call("GET", "/api/rooms/" + roomId + "/check?checkIn=" + in + "&checkOut=" + out, null, null);
        check("cancelled booking frees the room", Boolean.TRUE.equals(free.json()), free);
        check("cannot pay a cancelled reservation",
                call("POST", "/api/payments", ut, Map.of("reservationId", resId, "method", "CARD", "type", "BOOKING_FEE")).status() == 400, null);

        check("admin deactivates room (DELETE)", call("DELETE", "/api/rooms/" + roomId, at, null).status() == 200, null);
        check("inactive room hidden from public list", !containsId(call("GET", "/api/rooms", null, null), roomId), null);
        check("inactive room cannot be booked", call("POST", "/api/reservations", ut,
                Map.of("roomId", roomId, "checkInDate", in.toString(), "checkOutDate", out.toString())).status() == 400, null);

        check("admin deactivates user (DELETE)", call("DELETE", "/api/users/" + userId, at, null).status() == 200, null);
        check("deactivated user cannot log in", call("POST", "/api/users/login", null, Map.of("email", email, "password", "secret2")).status() == 400, null);
        check("admin re-activates user", call("PUT", "/api/users/activate/" + userId, at, null).status() == 200, null);
        check("re-activated user can log in", call("POST", "/api/users/login", null, Map.of("email", email, "password", "secret2")).status() == 200, null);

        System.out.printf("%n==========================================%n  %d passed, %d failed%n==========================================%n", passed, failed);
        System.exit(failed == 0 ? 0 : 1);
    }

    // ---------------------------------------------------------------- helpers
    static void section(String name) { System.out.println("\n-- " + name + " --"); }

    static void check(String name, boolean ok, Res r) {
        if (ok) { passed++; System.out.println("  PASS  " + name); }
        else {
            failed++;
            System.out.println("  FAIL  " + name + (r == null ? "" : "   -> HTTP " + r.status() + " " + abbreviate(r.raw())));
        }
    }

    static String abbreviate(String s) { return s == null ? "" : s.length() > 200 ? s.substring(0, 200) + "..." : s; }

    static boolean containsId(Res r, long id) {
        return r.list().stream().anyMatch(o -> get(o, "id") instanceof Number n && n.longValue() == id);
    }

    static Res call(String method, String path, String token, Object body) {
        try {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(BASE + path)).header("Content-Type", "application/json");
            if (token != null) b.header("Authorization", "Bearer " + token);
            b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(toJson(body)));
            HttpResponse<String> res = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            Object json = null;
            try { json = res.body().isBlank() ? null : new Json(res.body()).value(); } catch (Exception ignored) { }
            return new Res(res.statusCode(), json, res.body());
        } catch (java.net.ConnectException e) {
            System.out.println("\nCannot reach " + BASE + " - is the backend running? (mvn spring-boot:run)");
            System.exit(2); return null;
        } catch (Exception e) { throw new RuntimeException(e); }
    }

    static Object get(Object json, String key) { return json instanceof Map<?, ?> m ? m.get(key) : null; }

    static String toJson(Object o) {
        if (o == null) return "null";
        if (o instanceof String s) return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
        if (o instanceof Number || o instanceof Boolean) return o.toString();
        if (o instanceof Map<?, ?> m) {
            StringJoiner j = new StringJoiner(",", "{", "}");
            m.forEach((k, v) -> j.add(toJson(String.valueOf(k)) + ":" + toJson(v)));
            return j.toString();
        }
        throw new IllegalArgumentException("unsupported " + o);
    }

    // Tiny JSON parser (objects, arrays, strings, numbers, booleans, null)
    static class Json {
        final String s; int i = 0;
        Json(String s) { this.s = s; }
        Object value() {
            ws(); char c = s.charAt(i);
            if (c == '{') { i++; Map<String, Object> m = new LinkedHashMap<>(); ws();
                if (s.charAt(i) == '}') { i++; return m; }
                while (true) { ws(); String k = str(); ws(); i++; m.put(k, value()); ws();
                    if (s.charAt(i++) == '}') return m; } }
            if (c == '[') { i++; List<Object> l = new ArrayList<>(); ws();
                if (s.charAt(i) == ']') { i++; return l; }
                while (true) { l.add(value()); ws(); if (s.charAt(i++) == ']') return l; } }
            if (c == '"') return str();
            if (s.startsWith("true", i)) { i += 4; return true; }
            if (s.startsWith("false", i)) { i += 5; return false; }
            if (s.startsWith("null", i)) { i += 4; return null; }
            int st = i; while (i < s.length() && "+-0123456789.eE".indexOf(s.charAt(i)) >= 0) i++;
            return Double.parseDouble(s.substring(st, i));
        }
        String str() {
            StringBuilder b = new StringBuilder(); i++;
            while (s.charAt(i) != '"') {
                char c = s.charAt(i++);
                if (c == '\\') { char e = s.charAt(i++);
                    switch (e) { case 'n' -> b.append('\n'); case 't' -> b.append('\t');
                        case 'u' -> { b.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; }
                        default -> b.append(e); } }
                else b.append(c);
            }
            i++; return b.toString();
        }
        void ws() { while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++; }
    }
}
