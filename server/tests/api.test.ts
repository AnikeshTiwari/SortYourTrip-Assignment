import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { closeDatabase, connectToDatabase, getBookingsCollection } from "../src/db/mongo.js";
import { seedHotels } from "../src/db/seed.js";

let mongoServer: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectToDatabase(mongoServer.getUri());
  await seedHotels();
}, 60_000);

beforeEach(async () => {
  await getBookingsCollection().deleteMany({});
});

afterAll(async () => {
  await closeDatabase();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe("GET /hotels/search", () => {
  it("returns sorted cheapest hotels and lists slow supplier in failedSuppliers", async () => {
    const res = await request(app)
      .get("/hotels/search")
      .query({ city: "Goa", checkIn: "2027-03-10", checkOut: "2027-03-12" });

    expect(res.status).toBe(200);
    expect(res.body.failedSuppliers).toEqual(["charlie"]);
    expect(res.body.hotels).toEqual([
      {
        hotelId: "H3",
        name: "Old Town Suites",
        rating: 3.8,
        supplier: "bravo",
        pricePerNight: 2700,
        total: 5400,
        roomsLeft: 4,
      },
      {
        hotelId: "H2",
        name: "Palm Grove Inn",
        rating: 4.1,
        supplier: "alpha",
        pricePerNight: 3100,
        total: 6200,
        roomsLeft: 1,
      },
      {
        hotelId: "H1",
        name: "Sea View Resort",
        rating: 4.5,
        supplier: "bravo",
        pricePerNight: 4900,
        total: 9800,
        roomsLeft: 2,
      },
    ]);
  });

  it("handles failing and slow suppliers together for Udaipur", async () => {
    const res = await request(app)
      .get("/hotels/search")
      .query({ city: "Udaipur", checkIn: "2027-03-10", checkOut: "2027-03-12" });

    expect(res.status).toBe(200);
    expect(res.body.failedSuppliers).toEqual(["bravo", "charlie"]);
    expect(res.body.hotels).toHaveLength(1);
    expect(res.body.hotels[0].hotelId).toBe("H4");
    expect(res.body.hotels[0].total).toBe(12800);
  });

  it("returns 400 when checkOut is before or equal to checkIn", async () => {
    const res = await request(app)
      .get("/hotels/search")
      .query({ city: "Goa", checkIn: "2027-03-12", checkOut: "2027-03-10" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });
});

describe("POST /bookings & GET /bookings/:id", () => {
  it("creates only one booking when two identical requests arrive concurrently", async () => {
    const logSpy = vi.spyOn(console, "log");

    const payload = {
      requestId: "dup-req-001",
      supplier: "bravo",
      hotelId: "H1",
      checkIn: "2027-03-10",
      checkOut: "2027-03-12",
      guestName: "Asha Rao",
      guestEmail: "asha@example.com",
      expectedTotal: 9800,
    };

    const [first, second] = await Promise.all([
      request(app).post("/bookings").send(payload),
      request(app).post("/bookings").send(payload),
    ]);

    expect([200, 201]).toContain(first.status);
    expect([200, 201]).toContain(second.status);
    expect(first.body.booking._id).toBe(second.body.booking._id);

    const countInDb = await getBookingsCollection().countDocuments({
      requestId: "dup-req-001",
    });
    expect(countInDb).toBe(1);

    const supplierBookLogs = logSpy.mock.calls.filter((args) =>
      String(args[0]).includes("asked to book H1, reference dup-req-001")
    );
    expect(supplierBookLogs).toHaveLength(1);

    logSpy.mockRestore();
  });

  it("returns 409 with newTotal and does not book when expectedTotal does not match", async () => {
    const res = await request(app).post("/bookings").send({
      requestId: "price-mismatch-001",
      supplier: "bravo",
      hotelId: "H1",
      checkIn: "2027-03-10",
      checkOut: "2027-03-12",
      guestName: "Asha Rao",
      guestEmail: "asha@example.com",
      expectedTotal: 9000,
    });

    expect(res.status).toBe(409);
    expect(res.body.newTotal).toBe(9800);

    const countInDb = await getBookingsCollection().countDocuments({
      requestId: "price-mismatch-001",
    });
    expect(countInDb).toBe(0);
  });

  it("marks booking as failed when supplier rejects it", async () => {
    const res = await request(app).post("/bookings").send({
      requestId: "reject-req-001",
      supplier: "alpha",
      hotelId: "H2",
      checkIn: "2027-03-10",
      checkOut: "2027-03-12",
      guestName: "Asha Rao",
      guestEmail: "asha@example.com",
      expectedTotal: 6200,
    });

    expect(res.status).toBe(200);
    expect(res.body.booking.status).toBe("failed");
    expect(res.body.booking.failureReason).toBe("No rooms left");

    const fetchRes = await request(app).get(`/bookings/${res.body.booking._id}`);
    expect(fetchRes.status).toBe(200);
    expect(fetchRes.body.booking.status).toBe("failed");
  });

  it("returns 202 pending when supplier takes longer than 5 seconds to book", async () => {
    const res = await request(app).post("/bookings").send({
      requestId: "slow-book-001",
      supplier: "alpha",
      hotelId: "H4",
      checkIn: "2027-03-10",
      checkOut: "2027-03-12",
      guestName: "Asha Rao",
      guestEmail: "asha@example.com",
      expectedTotal: 12800,
    });

    expect(res.status).toBe(202);
    expect(res.body.booking.status).toBe("pending");
    expect(res.body.message).toBeDefined();
  }, 10_000);

  it("returns 400 for invalid booking ID and 404 for unknown booking ID", async () => {
    const badIdRes = await request(app).get("/bookings/not-an-object-id");
    expect(badIdRes.status).toBe(400);

    const missingRes = await request(app).get("/bookings/507f1f77bcf86cd799439011");
    expect(missingRes.status).toBe(404);
  });
});
