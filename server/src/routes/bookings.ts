import { NextFunction, Request, Response, Router } from "express";
import { config } from "../config/env.js";
import { createBooking, getBookingById } from "../services/bookingService.js";

export const bookingsRouter = Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

bookingsRouter.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body ?? {};
    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const supplier = typeof body.supplier === "string" ? body.supplier.trim() : "";
    const hotelId = typeof body.hotelId === "string" ? body.hotelId.trim() : "";
    const checkIn = typeof body.checkIn === "string" ? body.checkIn.trim() : "";
    const checkOut = typeof body.checkOut === "string" ? body.checkOut.trim() : "";
    const guestName = typeof body.guestName === "string" ? body.guestName.trim() : "";
    const guestEmail = typeof body.guestEmail === "string" ? body.guestEmail.trim() : "";
    const expectedTotal = Number(body.expectedTotal);

    if (!requestId || !supplier || !hotelId || !checkIn || !checkOut || !guestName || !guestEmail) {
      res.status(400).json({
        error:
          "Fields requestId, supplier, hotelId, checkIn, checkOut, guestName, and guestEmail are required.",
      });
      return;
    }

    if (!EMAIL_REGEX.test(guestEmail)) {
      res.status(400).json({ error: "Invalid guestEmail format." });
      return;
    }

    if (!Number.isFinite(expectedTotal) || expectedTotal <= 0) {
      res.status(400).json({ error: "expectedTotal must be a positive number." });
      return;
    }

    const outcome = await createBooking(
      {
        requestId,
        supplier,
        hotelId,
        checkIn,
        checkOut,
        guestName,
        guestEmail,
        expectedTotal,
      },
      config.bookTimeoutMs
    );

    if (outcome.kind === "price_changed") {
      res.status(409).json({
        error: outcome.message,
        newTotal: outcome.newTotal,
      });
      return;
    }

    if (outcome.kind === "not_found") {
      res.status(404).json({ error: outcome.message });
      return;
    }

    res.status(outcome.httpStatus).json({
      booking: outcome.booking,
      ...(outcome.message ? { message: outcome.message } : {}),
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes("date") || err.message.includes("YYYY-MM-DD"))) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

bookingsRouter.get("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const booking = await getBookingById(id);

    if (!booking) {
      res.status(404).json({ error: "Booking not found." });
      return;
    }

    res.json({ booking });
  } catch (err) {
    if (err instanceof Error && err.message === "INVALID_BOOKING_ID") {
      res.status(400).json({ error: "Invalid booking ID format." });
      return;
    }
    next(err);
  }
});
