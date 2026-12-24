import { fileURLToPath } from "node:url";
import { config } from "../config/env.js";
import { closeDatabase, connectToDatabase, getHotelsCollection, HotelDoc } from "./mongo.js";

export const STARTER_HOTELS: HotelDoc[] = [
  { hotelId: "H1", name: "Sea View Resort", city: "Goa", rating: 4.5 },
  { hotelId: "H2", name: "Palm Grove Inn", city: "Goa", rating: 4.1 },
  { hotelId: "H3", name: "Old Town Suites", city: "Goa", rating: 3.8 },
  { hotelId: "H4", name: "Hilltop Stay", city: "Udaipur", rating: 4.7 },
];

/**
 * Upserts the starter hotels into the hotels collection so the script is safe
 * to re-run without creating duplicates.
 */
export async function seedHotels(): Promise<void> {
  const hotelsCollection = getHotelsCollection();

  for (const hotel of STARTER_HOTELS) {
    await hotelsCollection.updateOne(
      { hotelId: hotel.hotelId },
      { $set: hotel },
      { upsert: true }
    );
  }
}

// Run directly via `npm run seed`
const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);

if (isDirectRun) {
  connectToDatabase(config.mongoUri)
    .then(async () => {
      await seedHotels();
      console.log(`Seeded ${STARTER_HOTELS.length} hotels into MongoDB.`);
    })
    .catch((err) => {
      console.error("Failed to seed hotels:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDatabase();
    });
}
