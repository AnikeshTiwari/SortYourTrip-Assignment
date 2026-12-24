import { MongoServerError, ObjectId } from "mongodb";
import { BookingDoc, getBookingsCollection } from "../db/mongo.js";
import { Supplier, suppliers as defaultSuppliers } from "../suppliers.js";
import { validateStayDates } from "../utils/dates.js";
import { withTimeout } from "../utils/timeout.js";

export interface CreateBookingInput {
  requestId: string;
  supplier: string;
  hotelId: string;
  checkIn: string;
  checkOut: string;
  guestName: string;
  guestEmail: string;
  expectedTotal: number;
}

export type CreateBookingOutcome =
  | { kind: "ok"; httpStatus: number; booking: BookingDoc; message?: string }
  | { kind: "price_changed"; httpStatus: 409; newTotal: number; message: string }
  | { kind: "not_found"; httpStatus: 404; message: string };

function isDuplicateKeyError(err: unknown): boolean {
  return err instanceof MongoServerError && err.code === 11000;
}

/**
 * Creates a booking safely:
 * 1. Returns existing booking immediately if requestId was already processed.
 * 2. Verifies live price with the supplier (returns 409 if price changed).
 * 3. Inserts a pending booking (unique index on requestId prevents concurrent double-booking).
 * 4. Calls supplier.book() with a timeout and updates status to confirmed/failed,
 *    or leaves as pending if the supplier times out.
 */
export async function createBooking(
  input: CreateBookingInput,
  bookTimeoutMs: number,
  supplierList: Supplier[] = defaultSuppliers
): Promise<CreateBookingOutcome> {
  const nights = validateStayDates(input.checkIn, input.checkOut);
  const bookings = getBookingsCollection();

  // Fast-path idempotency check
  const existing = await bookings.findOne({ requestId: input.requestId });
  if (existing) {
    return { kind: "ok", httpStatus: 200, booking: existing };
  }

  const supplier = supplierList.find((s) => s.name === input.supplier);
  if (!supplier) {
    return {
      kind: "not_found",
      httpStatus: 404,
      message: `Unknown supplier: ${input.supplier}`,
    };
  }

  // Step 1: Check live price from the supplier before creating any booking record
  const offer = await withTimeout(
    supplier.checkPrice(input.hotelId, input.checkIn, input.checkOut),
    bookTimeoutMs,
    `${supplier.name}.checkPrice`
  );

  if (!offer || offer.roomsLeft <= 0) {
    return {
      kind: "not_found",
      httpStatus: 404,
      message: `Hotel ${input.hotelId} is not available from supplier ${input.supplier}.`,
    };
  }

  const currentTotal = offer.pricePerNight * nights;
  if (currentTotal !== input.expectedTotal) {
    return {
      kind: "price_changed",
      httpStatus: 409,
      newTotal: currentTotal,
      message: `Price changed from ${input.expectedTotal} to ${currentTotal}.`,
    };
  }

  // Step 2: Persist pending booking; unique index on requestId guards against concurrent duplicates
  const now = new Date();
  const pendingDoc: BookingDoc = {
    requestId: input.requestId,
    supplier: input.supplier,
    hotelId: input.hotelId,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    guestName: input.guestName,
    guestEmail: input.guestEmail,
    expectedTotal: input.expectedTotal,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  let insertedId: ObjectId;
  try {
    const insertResult = await bookings.insertOne(pendingDoc);
    insertedId = insertResult.insertedId;
    pendingDoc._id = insertedId;
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      const winner = await bookings.findOne({ requestId: input.requestId });
      if (winner) {
        return { kind: "ok", httpStatus: 200, booking: winner };
      }
    }
    throw err;
  }

  // Step 3: Ask the supplier to book with a 5-second timeout
  const bookPromise = supplier.book(
    input.hotelId,
    input.checkIn,
    input.checkOut,
    input.requestId
  );

  try {
    const bookResult = await withTimeout(bookPromise, bookTimeoutMs, `${supplier.name}.book`);

    if (bookResult.status === "confirmed") {
      const updated = await bookings.findOneAndUpdate(
        { _id: insertedId },
        {
          $set: {
            status: "confirmed",
            supplierRef: bookResult.supplierRef,
            updatedAt: new Date(),
          },
        },
        { returnDocument: "after" }
      );
      return { kind: "ok", httpStatus: 201, booking: updated! };
    }

    const updated = await bookings.findOneAndUpdate(
      { _id: insertedId },
      {
        $set: {
          status: "failed",
          failureReason: bookResult.reason,
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );
    return { kind: "ok", httpStatus: 200, booking: updated! };
  } catch {
    // Step 4: Supplier did not answer within timeout; keep booking as pending and update if it resolves later
    bookPromise
      .then(async (lateResult) => {
        try {
          if (lateResult.status === "confirmed") {
            await bookings.updateOne(
              { _id: insertedId },
              {
                $set: {
                  status: "confirmed",
                  supplierRef: lateResult.supplierRef,
                  updatedAt: new Date(),
                },
              }
            );
          } else {
            await bookings.updateOne(
              { _id: insertedId },
              {
                $set: {
                  status: "failed",
                  failureReason: lateResult.reason,
                  updatedAt: new Date(),
                },
              }
            );
          }
        } catch {
          // Ignore DB errors if server/DB closed after test or shutdown
        }
      })
      .catch(() => {
        // Ignore late supplier rejection
      });

    return {
      kind: "ok",
      httpStatus: 202,
      booking: pendingDoc,
      message:
        "Supplier did not respond in time. Your booking is pending; check status again shortly.",
    };
  }
}

/**
 * Fetches a booking by its MongoDB ObjectId string.
 */
export async function getBookingById(id: string): Promise<BookingDoc | null> {
  if (!ObjectId.isValid(id)) {
    throw new Error("INVALID_BOOKING_ID");
  }
  return getBookingsCollection().findOne({ _id: new ObjectId(id) });
}
