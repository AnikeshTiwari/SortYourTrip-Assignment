import dotenv from "dotenv";

// Load environment variables from .env if present (safe no-op if missing)
dotenv.config();

export const config = {
  port: Number(process.env.PORT) || 3001,
  mongoUri: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/sortyourtrip",
  searchTimeoutMs: Number(process.env.SEARCH_TIMEOUT_MS) || 2000,
  bookTimeoutMs: Number(process.env.BOOK_TIMEOUT_MS) || 5000,
};
