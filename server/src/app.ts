import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import { bookingsRouter } from "./routes/bookings.js";
import { hotelsRouter } from "./routes/hotels.js";

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
  });

  app.use("/hotels", hotelsRouter);
  app.use("/bookings", bookingsRouter);

  // Centralized fallback error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error("Unhandled error:", err);
    res.status(500).json({ error: "Internal server error." });
  });

  return app;
}
