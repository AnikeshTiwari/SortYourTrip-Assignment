// Supplier sandbox. Copy this file as it is and please don't change it.

export type Offer = { hotelId: string; pricePerNight: number; roomsLeft: number };

export type BookResult =
  | { status: "confirmed"; supplierRef: string }
  | { status: "rejected"; reason: string };

export interface Supplier {
  name: string;
  search(city: string, checkIn: string, checkOut: string): Promise<Offer[]>;
  checkPrice(hotelId: string, checkIn: string, checkOut: string): Promise<Offer | null>;
  book(hotelId: string, checkIn: string, checkOut: string, reference: string): Promise<BookResult>;
}

type Setup = {
  name: string;
  delayMs: number;
  offers: Record<string, Offer[]>;
  downIn?: string[];
  rejects?: string[];
  slowToBook?: string[];
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function createSupplier(setup: Setup): Supplier {
  const { name, delayMs, offers, downIn = [], rejects = [], slowToBook = [] } = setup;

  return {
    name,
    async search(city) {
      await wait(delayMs);
      if (downIn.includes(city)) throw new Error(`${name} is down`);
      return offers[city] ?? [];
    },
    async checkPrice(hotelId) {
      await wait(delayMs);
      return Object.values(offers).flat().find((o) => o.hotelId === hotelId) ?? null;
    },
    async book(hotelId, _checkIn, _checkOut, reference) {
      console.log(`[${name}] asked to book ${hotelId}, reference ${reference}`);
      await wait(slowToBook.includes(hotelId) ? 10_000 : delayMs);
      if (rejects.includes(hotelId)) return { status: "rejected", reason: "No rooms left" };
      return { status: "confirmed", supplierRef: `${name}-${reference}` };
    },
  };
}

export const suppliers: Supplier[] = [
  createSupplier({
    name: "alpha",
    delayMs: 300,
    offers: {
      Goa: [
        { hotelId: "H1", pricePerNight: 5200, roomsLeft: 3 },
        { hotelId: "H2", pricePerNight: 3100, roomsLeft: 1 },
      ],
      Udaipur: [{ hotelId: "H4", pricePerNight: 6400, roomsLeft: 2 }],
    },
    rejects: ["H2"],
    slowToBook: ["H4"],
  }),
  createSupplier({
    name: "bravo",
    delayMs: 800,
    offers: {
      Goa: [
        { hotelId: "H1", pricePerNight: 4900, roomsLeft: 2 },
        { hotelId: "H3", pricePerNight: 2700, roomsLeft: 4 },
      ],
    },
    downIn: ["Udaipur"],
  }),
  createSupplier({
    name: "charlie",
    delayMs: 10_000,
    offers: { Goa: [{ hotelId: "H2", pricePerNight: 2900, roomsLeft: 5 }] },
  }),
];
