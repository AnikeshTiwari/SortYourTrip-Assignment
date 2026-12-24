import { Collection, Db, MongoClient, ObjectId } from "mongodb";

export interface HotelDoc {
  hotelId: string;
  name: string;
  city: string;
  rating: number;
}

export type BookingStatus = "pending" | "confirmed" | "failed";

export interface BookingDoc {
  _id?: ObjectId;
  requestId: string;
  supplier: string;
  hotelId: string;
  checkIn: string;
  checkOut: string;
  guestName: string;
  guestEmail: string;
  expectedTotal: number;
  status: BookingStatus;
  supplierRef?: string;
  failureReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

let client: MongoClient | null = null;
let db: Db | null = null;

/**
 * Connects to MongoDB and ensures required indexes exist.
 * Safe to call multiple times; reuses the active connection if already open.
 */
export async function connectToDatabase(uri: string): Promise<Db> {
  if (db) {
    return db;
  }

  client = new MongoClient(uri);
  await client.connect();
  db = client.db();

  // Ensure unique hotelId and unique requestId (prevents duplicate bookings under concurrency)
  await db.collection<HotelDoc>("hotels").createIndex({ hotelId: 1 }, { unique: true });
  await db.collection<BookingDoc>("bookings").createIndex({ requestId: 1 }, { unique: true });

  return db;
}

export function getDb(): Db {
  if (!db) {
    throw new Error("Database is not connected. Call connectToDatabase() first.");
  }
  return db;
}

export function getHotelsCollection(): Collection<HotelDoc> {
  return getDb().collection<HotelDoc>("hotels");
}

export function getBookingsCollection(): Collection<BookingDoc> {
  return getDb().collection<BookingDoc>("bookings");
}

export async function closeDatabase(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
}
