import { createApp } from "./app.js";
import { config } from "./config/env.js";
import { closeDatabase, connectToDatabase } from "./db/mongo.js";
import { seedHotels } from "./db/seed.js";

async function start() {
  await connectToDatabase(config.mongoUri);
  await seedHotels();

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`SortYourTrip API listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
