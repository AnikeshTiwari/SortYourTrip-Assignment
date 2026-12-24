import { getHotelsCollection } from "../db/mongo.js";
import { Offer, Supplier, suppliers as defaultSuppliers } from "../suppliers.js";
import { validateStayDates } from "../utils/dates.js";
import { withTimeout } from "../utils/timeout.js";

export interface SearchHotelResult {
  hotelId: string;
  name: string;
  rating: number;
  supplier: string;
  pricePerNight: number;
  total: number;
  roomsLeft: number;
}

export interface SearchResponse {
  hotels: SearchHotelResult[];
  failedSuppliers: string[];
}

/**
 * Queries all suppliers in parallel with a per-supplier timeout, deduplicates
 * hotels by keeping the cheapest offer, enriches metadata from MongoDB, and
 * sorts results by total stay price ascending.
 */
export async function searchHotels(
  city: string,
  checkIn: string,
  checkOut: string,
  timeoutMs: number,
  supplierList: Supplier[] = defaultSuppliers
): Promise<SearchResponse> {
  const nights = validateStayDates(checkIn, checkOut);
  const trimmedCity = city.trim();

  // Query all suppliers concurrently; a slow or failing supplier must not block others
  const settled = await Promise.allSettled(
    supplierList.map(async (supplier) => {
      const offers = await withTimeout(
        supplier.search(trimmedCity, checkIn, checkOut),
        timeoutMs,
        supplier.name
      );
      return { supplierName: supplier.name, offers };
    })
  );

  const failedSuppliers: string[] = [];
  const cheapestByHotel = new Map<string, { supplier: string; offer: Offer }>();

  settled.forEach((result, index) => {
    const supplierName = supplierList[index].name;

    if (result.status === "rejected") {
      failedSuppliers.push(supplierName);
      return;
    }

    for (const offer of result.value.offers) {
      if (offer.roomsLeft <= 0) {
        continue;
      }

      const existing = cheapestByHotel.get(offer.hotelId);
      if (!existing || offer.pricePerNight < existing.offer.pricePerNight) {
        cheapestByHotel.set(offer.hotelId, { supplier: supplierName, offer });
      }
    }
  });

  if (cheapestByHotel.size === 0) {
    return { hotels: [], failedSuppliers };
  }

  // Enrich supplier offers with hotel name and rating from MongoDB
  const hotelIds = Array.from(cheapestByHotel.keys());
  const hotelDocs = await getHotelsCollection()
    .find({ hotelId: { $in: hotelIds } })
    .toArray();
  const hotelMap = new Map(hotelDocs.map((doc) => [doc.hotelId, doc]));

  const hotels: SearchHotelResult[] = [];
  for (const [hotelId, { supplier, offer }] of cheapestByHotel.entries()) {
    const hotelMeta = hotelMap.get(hotelId);
    if (!hotelMeta) {
      continue;
    }

    hotels.push({
      hotelId,
      name: hotelMeta.name,
      rating: hotelMeta.rating,
      supplier,
      pricePerNight: offer.pricePerNight,
      total: offer.pricePerNight * nights,
      roomsLeft: offer.roomsLeft,
    });
  }

  hotels.sort((a, b) => a.total - b.total);

  return { hotels, failedSuppliers };
}
