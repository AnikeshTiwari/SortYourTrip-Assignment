import { NextFunction, Request, Response, Router } from "express";
import { config } from "../config/env.js";
import { searchHotels } from "../services/searchService.js";

export const hotelsRouter = Router();

hotelsRouter.get("/search", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
    const checkIn = typeof req.query.checkIn === "string" ? req.query.checkIn.trim() : "";
    const checkOut = typeof req.query.checkOut === "string" ? req.query.checkOut.trim() : "";

    if (!city) {
      res.status(400).json({ error: "Query parameter 'city' is required." });
      return;
    }

    if (!checkIn || !checkOut) {
      res.status(400).json({ error: "Query parameters 'checkIn' and 'checkOut' are required." });
      return;
    }

    const result = await searchHotels(city, checkIn, checkOut, config.searchTimeoutMs);
    res.json(result);
  } catch (err) {
    if (err instanceof Error && (err.message.includes("date") || err.message.includes("YYYY-MM-DD"))) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});
