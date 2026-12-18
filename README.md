# StayEase — Hotel Room Reservation System

A room booking system for a hotel in Kandy, split into two projects:

```
StayEase/
├── backend/      Spring Boot 4 REST API (Java 21, MySQL, JWT)   → http://localhost:8080
├── frontend/     HTML, CSS, JavaScript (no frameworks)          → http://127.0.0.1:5500
├── api-test/     ApiSmokeTest.java – tests every CRUD operation
└── StayEase.code-workspace   open this in VS Code
```

## 1. Run the backend

Start MySQL. In IntelliJ, open Run → Edit Configurations → RuSiriApplication and set these environment variables in a private run configuration. Keep them outside Git.

- `MYSQL_USER` and `MYSQL_PASSWORD` for a MySQL user with access to `RuSiri_db`.
- `STAYEASE_JWT_SECRET` from `openssl rand -base64 32`. Store this value privately and reuse it across restarts. A fresh key invalidates previously issued tokens.
- On a new database, set `STAYEASE_ADMIN_EMAIL` and `STAYEASE_ADMIN_PASSWORD` to create the first administrator. Generate a unique password with `openssl rand -hex 24` and save it in a password manager.
- **Upgrading an existing database** — Before allowing access, use the existing admin email and a new password, and set `STAYEASE_RESET_ADMIN=true` for one startup. This only resets a matching administrator. Repeat for any other affected accounts.

Run RuSiriApplication or use `mvn spring-boot:run` in backend with the same environment. Verify sign-in at the frontend, then remove the reset flag and both admin variables from the server configuration and restart. The API listens on port 8080. An empty rooms table gets 30 sample rooms.

## 2. Run the frontend in VS Code

1. Open `StayEase.code-workspace` (or just the `frontend` folder) in VS Code.
2. Install the **Live Server** extension (VS Code will suggest it).
3. Right-click `frontend/index.html` → **Open with Live Server**.
4. The site opens at **http://127.0.0.1:5500**.

The frontend calls the API address in `frontend/js/config.js`
(`http://localhost:8080`). Change it there if the backend runs somewhere else.
If the backend isn't running, every page shows a red notice at the top.

## 3. Test every CRUD operation

With the backend running, from the `StayEase` folder:

```
# Set STAYEASE_ADMIN_EMAIL and STAYEASE_ADMIN_PASSWORD in this test shell first.
java api-test/ApiSmokeTest.java
```

72 checks: create / read / update / delete for users, rooms, reservations,
payments, reviews and notifications, plus permissions and business rules.

## Demo walkthrough (for presenting)

| As a guest | As the admin |
|---|---|
| Create an account | **Overview**: revenue, balance owed, next arrivals |
| Search dates on the home page, filter rooms by wing / type / cooling | **Rooms**: add, edit, deactivate, reopen |
| Open a room, check availability, reserve | **Reservations**: change status, cancel |
| Pay the booking fee, then the balance | **Payments**: view all, delete a record |
| My bookings: change dates, cancel, write a review | **Users**: edit, deactivate, activate |
| Edit / delete your review, read notifications | **Reviews**: remove a review |
| Profile: edit details, change password, payment history | |

## Frontend pages

| File | Who | What |
|---|---|---|
| `index.html` | everyone | Home: date search, the two wings, room types, hotel gallery, reviews |
| `rooms.html` | everyone | All rooms with filters and sorting |
| `room.html?id=` | everyone | Photo gallery, amenities, live availability, reviews, reserve |
| `login.html`, `register.html` | everyone | Sign in / create account (with validation) |
| `bookings.html` | guest | Pay, change dates, cancel, review |
| `payment.html?reservation=` | guest | Booking fee → balance, payment record |
| `reviews.html` | everyone / guest | All reviews; write, edit, delete your own |
| `notifications.html` | signed in | Read, mark read, mark all read, delete |
| `profile.html` | signed in | Edit details, change password, payment history |
| `about.html` | everyone | About, how booking works, contact form |
| `admin.html` | admin | Dashboard + management of all data |

Shared code: `css/app.css` (one stylesheet for every page) and `js/app.js`
(API calls, login session, navigation, dialogs, formatting).

## Design

| | |
|---|---|
| Fonts | **Bricolage Grotesque** (headings) and **Plus Jakarta Sans** (text). Both are bundled in `frontend/fonts`, so they work without internet. Open Font License. |
| Colours | Light blue theme: royal-to-sky gradient (`#2563eb` → `#38bdf8`) for main buttons, pale blue backgrounds, navy text and footer. Amber and violet only mark sunrise / sunset rooms. |
| Buttons | Pill-shaped: gradient primary with a soft glow, white outline, soft blue, frosted glass (over photos), and red for delete actions. |
| Layout | Rounded photo frames, frosted-glass panels, room cards that lift on hover, sections that fade in on scroll (turned off for people who prefer reduced motion), and layouts for phones, tablets and desktops. |
| Photos | All in `frontend/images` (hotel photos) and `frontend/images/rooms` (one per room, named by room number, e.g. `A-101.jpg`). Drop in a photo with a room's number to give that room its own picture. |

## API

| Area | Endpoints |
|---|---|
| Users | `POST /api/users/register`, `POST /api/users/login`, `GET /api/users/me`, `PUT /api/users/change-password`, `GET /api/users` (admin), `GET/PUT /api/users/{id}`, `DELETE /api/users/{id}` (deactivate), `PUT /api/users/activate/{id}` |
| Rooms | `GET /api/rooms`, `GET /api/rooms/{id}`, `GET /api/rooms/filter`, `GET /api/rooms/available?checkIn&checkOut`, `GET /api/rooms/{id}/check`, `GET /api/rooms/all` (admin), `POST /api/rooms`, `PUT /api/rooms/{id}`, `DELETE /api/rooms/{id}` (deactivate) |
| Reservations | `POST /api/reservations`, `GET /api/reservations/my`, `GET /api/reservations/{id}`, `PUT /api/reservations/{id}` (change dates), `PUT /api/reservations/{id}/status` (admin), `DELETE /api/reservations/{id}/cancel`, `GET /api/reservations` (admin) |
| Payments | `POST /api/payments`, `GET /api/payments/reservation/{id}`, `GET /api/payments/my`, `GET /api/payments` (admin), `DELETE /api/payments/{id}` (admin) |
| Reviews | `POST /api/reviews`, `GET /api/reviews`, `GET /api/reviews/my`, `GET /api/reviews/room/{roomId}`, `PUT /api/reviews/update/{id}`, `DELETE /api/reviews/delete/{id}` |
| Notifications | `GET /api/notifications`, `GET /api/notifications/unread-count`, `PUT /api/notifications/{id}/read`, `PUT /api/notifications/read-all`, `DELETE /api/notifications/{id}` |

Errors come back as `{"message": "..."}` with status 400 (rule broken), 401 (not signed in),
403 (not allowed) or 404 (not found).

## Business rules

- Booking fee = 20% of one night; paying it confirms the booking. The balance can be paid any time after.
- Pending and confirmed bookings block a room's dates; cancelled ones free them.
- Only pending bookings can change dates. No past dates.
- A guest can review a room once, and only after a confirmed booking of it.
- Rooms and users are never hard-deleted: they are deactivated, and can be reopened / re-activated.
