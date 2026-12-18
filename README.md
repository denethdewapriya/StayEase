# StayEase

**A full-stack hotel reservation system for a lakeside hotel in Kandy, Sri Lanka.**

Guests can compare 30 rooms across the Sunrise and Sunset wings, check availability and reserve a stay. Hotel staff use a separate dashboard to track arrivals, review outstanding balances and manage rooms.

[Mobile preview](docs/mobile.jpg) · [Booking walkthrough](#booking-walkthrough) · [Run locally](#run-locally) · [REST API](#rest-api) · [Testing](#testing)

![StayEase desktop homepage with a lakeside pool, date picker and guest selector](docs/homepage.jpg)

## Booking walkthrough

1. **Find a room.** Choose check-in and check-out dates and a guest count. Narrow the results by wing, room type or cooling option.
2. **Reserve the dates.** Sign in and select an available room. A pending reservation blocks those dates. Guests can still change the dates while the reservation is pending.
3. **Confirm the stay.** Pay a simulated booking fee equal to **20% of one night's rate**. The system confirms the reservation and deducts the fee from the total.
4. **Manage the booking.** Guests can pay the remaining balance, check notifications and review a room once they have a confirmed booking. Cancelling a reservation releases its dates.

For example, three nights at LKR 12,000 per night cost **LKR 36,000**. The booking fee is **LKR 2,400**, leaving **LKR 33,600** to pay.

> **Demo payments only.** StayEase records simulated payments without charging a card. Use fictional details when trying the checkout.

## Inside the project

| Layer | Technology | Responsibilities |
| --- | --- | --- |
| [Frontend](frontend/) | HTML, CSS, JavaScript | Responsive guest pages, admin dashboard and shared [API client](frontend/js/app.js) |
| [Backend](backend/src/main/java/com/hotel/RuSiri/) | Java 21, Spring Boot 4, Spring Security, JWT | REST endpoints, authentication, role checks and booking rules |
| [Persistence](backend/src/main/java/com/hotel/RuSiri/Repository/) | Spring Data JPA, MySQL | Users, rooms, reservations, payments, reviews and notifications |
| [API tests](api-test/ApiSmokeTest.java) | Java HTTP client | End-to-end requests against a running local server |

The [reservation service](backend/src/main/java/com/hotel/RuSiri/Service/Reservation/ReservationService.java) checks date conflicts. A guest can check in on the day another guest checks out. The [payment service](backend/src/main/java/com/hotel/RuSiri/Service/Payment/PaymentService.java) calculates the fee and balance on the server and rejects duplicate payments of the same type.

## Run locally

You'll need JDK 21, MySQL and a static file server such as Python 3 or VS Code Live Server. The backend includes the Maven Wrapper.

### 1. Clone the repository

```sh
git clone https://github.com/denethdewapriya/StayEase.git
cd StayEase
```

### 2. Configure the backend

Start MySQL and create a local database named `RuSiri_db`, or use a MySQL account with permission to create it. The application uses port 3306 and updates the schema on startup.

Set the following environment variables in your terminal or in a private IntelliJ run configuration for `RuSiriApplication`. Keep the values out of Git.

| Variable | When needed | Value |
| --- | --- | --- |
| `MYSQL_USER` | Every start | MySQL username with access to the database |
| `MYSQL_PASSWORD` | Every start | Password for that MySQL account |
| `MYSQL_HOST` | Optional | Defaults to `localhost` |
| `STAYEASE_JWT_SECRET` | Every start | Base64-encoded signing key. Generate once with `openssl rand -base64 32` and reuse across restarts |
| `STAYEASE_ADMIN_EMAIL` | First admin setup | Email for the administrator account |
| `STAYEASE_ADMIN_PASSWORD` | First admin setup | Unique password of at least 16 characters and at most 72 bytes. Generate one with `openssl rand -hex 24` |

### 3. Start the API

From the repository root, run the following in the configured shell. In IntelliJ, run `RuSiriApplication` instead if you set the variables there.

```sh
cd backend
./mvnw spring-boot:run
```

On Windows, use `mvnw.cmd spring-boot:run`. Open [the rooms endpoint](http://localhost:8080/api/rooms) to check the server. The [startup seeder](backend/src/main/java/com/hotel/RuSiri/Config/DataSeeder.java) adds 30 sample rooms when the rooms table is empty.

After verifying the first admin login, remove both admin variables from the server configuration and restart. The administrator account persists in MySQL.

<details>
<summary>Reset an existing administrator password</summary>

Set the existing administrator's email, a new password and `STAYEASE_RESET_ADMIN=true` for one startup. Verify the new login, then remove the reset flag and both admin variables and restart. Changing the JWT signing key also invalidates tokens signed with the old key.

</details>

### 4. Open the frontend

In a second terminal, run this from the repository root.

```sh
python3 -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

Open [StayEase](http://127.0.0.1:5500/). Alternatively, open [index.html](frontend/index.html) with VS Code Live Server. If you change the API address, update [config.js](frontend/js/config.js).

## REST API

The default API base URL is `http://localhost:8080/api`. For protected routes, include the login token in the `Authorization: Bearer <token>` header.

| Operation | Method and path |
| --- | --- |
| Create an account | `POST /users/register` |
| Sign in | `POST /users/login` |
| Find available rooms | `GET /rooms/available?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD` |
| Reserve a room | `POST /reservations` |
| View my bookings | `GET /reservations/my` |
| Cancel a booking | `DELETE /reservations/{id}/cancel` |
| Record a simulated payment | `POST /payments` |
| View all reservations as an administrator | `GET /reservations` |

<details>
<summary>Full endpoint reference</summary>

| Area | Endpoints |
|---|---|
| Users | `POST /api/users/register`, `POST /api/users/login`, `GET /api/users/me`, `PUT /api/users/change-password`, `GET /api/users` (admin), `GET/PUT /api/users/{id}`, `DELETE /api/users/{id}` (deactivate), `PUT /api/users/activate/{id}` |
| Rooms | `GET /api/rooms`, `GET /api/rooms/{id}`, `GET /api/rooms/filter`, `GET /api/rooms/available?checkIn&checkOut`, `GET /api/rooms/{id}/check`, `GET /api/rooms/all` (admin), `POST /api/rooms`, `PUT /api/rooms/{id}`, `DELETE /api/rooms/{id}` (deactivate) |
| Reservations | `POST /api/reservations`, `GET /api/reservations/my`, `GET /api/reservations/{id}`, `PUT /api/reservations/{id}` (change dates), `PUT /api/reservations/{id}/status` (admin), `DELETE /api/reservations/{id}/cancel`, `GET /api/reservations` (admin) |
| Payments | `POST /api/payments`, `GET /api/payments/reservation/{id}`, `GET /api/payments/my`, `GET /api/payments` (admin), `DELETE /api/payments/{id}` (admin) |
| Reviews | `POST /api/reviews`, `GET /api/reviews`, `GET /api/reviews/my`, `GET /api/reviews/room/{roomId}`, `PUT /api/reviews/update/{id}`, `DELETE /api/reviews/delete/{id}` |
| Notifications | `GET /api/notifications`, `GET /api/notifications/unread-count`, `PUT /api/notifications/{id}/read`, `PUT /api/notifications/read-all`, `DELETE /api/notifications/{id}` |

</details>

## Testing

Use a dedicated local test database. The [smoke test](api-test/ApiSmokeTest.java) creates and modifies records, including users, rooms and reservations. With the API running, set `STAYEASE_ADMIN_EMAIL` and `STAYEASE_ADMIN_PASSWORD` in the test shell for that database. Run this from the repository root.

```sh
java api-test/ApiSmokeTest.java
```

The checks cover guest and administrator permissions, conflicting reservations, cancellation, payment order, reviews and notifications.

## About the project

I built StayEase as my first full-stack project. The application tracks reservations and payments separately. That lets a guest hold dates before paying, confirm the stay with a deposit and see exactly what remains due.

**Original developer** · [@denethdewapriya](https://github.com/denethdewapriya)
