# SortYourTrip — Hotel Search & Booking

Full-stack TypeScript, Node.js, Express, MongoDB, and React application that searches three hotel suppliers in parallel, deduplicates results by cheapest price, and books rooms safely with idempotency and live price verification.

## Prerequisites

- **Node.js** (v20+ recommended) & **npm**
- **MongoDB** running locally on `mongodb://127.0.0.1:27017` (or set `MONGO_URI` in `server/.env`)

## Running on a New Computer

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/AnikeshTiwari/SortYourTrip-Assignment.git
   cd SortYourTrip-Assignment
   cd server && npm install
   cd ../client && npm install
   ```

2. **Configure environment variables (optional):**
   Copy `.env.example` to `server/.env` if you need a custom `PORT` or `MONGO_URI`. Defaults work out of the box with local MongoDB (`mongodb://127.0.0.1:27017/sortyourtrip`).

3. **Seed the hotels collection and start the API:**
   ```bash
   cd server
   npm run seed
   npm run dev
   ```
   The API runs on `http://localhost:3001` (it also seeds automatically on startup).

4. **Start the React frontend:**
   ```bash
   cd client
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

5. **Run automated tests:**
   ```bash
   cd server
   npm test
   ```
   Tests use `mongodb-memory-server`, so they run cleanly without touching your local MongoDB data.

6. **Postman Collection:**
   Import `api collection/SortYourTrip.postman_collection.json` into Postman to test all endpoints and edge cases directly.

---

## Assignment Questions

### 1. A supplier doesn’t answer while you’re booking. What did you do with that booking, and why?
I keep the booking in MongoDB with `status: "pending"` and return HTTP `202 Accepted` with a clear message telling the user to check `GET /bookings/:id` shortly. Marking it `failed` immediately would be dangerous because the supplier may still finish processing the reservation after our 5-second timeout, which could lead to an unrecorded confirmed booking or a duplicate booking if the user retries. Leaving it `pending` preserves truth and lets our background promise handler update the record to `confirmed` or `failed` if the supplier responds late.

### 2. What would you change first if there were millions of hotels and many more suppliers?
First, I would move hotel metadata lookups and supplier aggregation behind proper indexing and caching—specifically indexing `hotels` on `(city, hotelId)` and caching short-lived supplier search results (e.g., in Redis) so repeated searches don't fan out to every supplier. I would also filter suppliers by city/region before fanning out, enforce strict connection pooling and circuit breakers per supplier so slow suppliers don't exhaust server resources, and paginate search results instead of returning all hotels at once.

### 3. What was new to you here, and how did you learn it?
Handling concurrent idempotent booking requests safely at the database level—specifically combining a MongoDB unique index on `requestId` with catching duplicate-key (`11000`) errors during concurrent `insertOne` calls—was a key pattern here. I verified it by writing an automated Vitest + Supertest test that fires two identical `POST /bookings` requests simultaneously with `Promise.all` and asserts that only one booking document is created and `supplier.book()` is logged once.

### 4. Where did you use AI tools, and what did you change in their output?
I used an AI coding assistant to scaffold the Express/TypeScript project structure, Vite React page, Vitest test suite, and Postman collection. I reviewed and adjusted the timeout cleanup logic (`clearTimeout` in `finally`), the `checkPrice` + unique-index ordering so price mismatches return `409` without creating a booking record, and the React `409` updated-price flow so the user can immediately re-submit at the new total.
