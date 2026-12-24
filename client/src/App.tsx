import { FormEvent, useState } from "react";

interface HotelResult {
  hotelId: string;
  name: string;
  rating: number;
  supplier: string;
  pricePerNight: number;
  total: number;
  roomsLeft: number;
}

interface BookingRecord {
  _id: string;
  requestId: string;
  supplier: string;
  hotelId: string;
  checkIn: string;
  checkOut: string;
  guestName: string;
  guestEmail: string;
  expectedTotal: number;
  status: "pending" | "confirmed" | "failed";
  supplierRef?: string;
  failureReason?: string;
}

interface PriceChangeState {
  hotel: HotelResult;
  newTotal: number;
  message: string;
}

export default function App() {
  const [city, setCity] = useState("Goa");
  const [checkIn, setCheckIn] = useState("2027-03-10");
  const [checkOut, setCheckOut] = useState("2027-03-12");

  const [guestName, setGuestName] = useState("Asha Rao");
  const [guestEmail, setGuestEmail] = useState("asha@example.com");

  const [hotels, setHotels] = useState<HotelResult[]>([]);
  const [failedSuppliers, setFailedSuppliers] = useState<string[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  const [loadingMessage, setLoadingMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [bookingResult, setBookingResult] = useState<BookingRecord | null>(null);
  const [bookingNotice, setBookingNotice] = useState<string | null>(null);
  const [priceChange, setPriceChange] = useState<PriceChangeState | null>(null);

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    setLoadingMessage("Searching hotels across suppliers...");
    setErrorMessage(null);
    setBookingResult(null);
    setBookingNotice(null);
    setPriceChange(null);

    try {
      const params = new URLSearchParams({ city, checkIn, checkOut });
      const response = await fetch(`/hotels/search?${params.toString()}`);
      const data = await response.json();

      if (!response.ok) {
        setHotels([]);
        setFailedSuppliers([]);
        setErrorMessage(data.error || "Failed to search hotels.");
        return;
      }

      setHotels(data.hotels ?? []);
      setFailedSuppliers(data.failedSuppliers ?? []);
      setHasSearched(true);
    } catch {
      setErrorMessage("Network error while searching hotels. Please try again.");
    } finally {
      setLoadingMessage(null);
    }
  }

  async function submitBooking(hotel: HotelResult, expectedTotal: number) {
    if (!guestName.trim() || !guestEmail.trim()) {
      setErrorMessage("Please enter guest name and email before booking.");
      return;
    }

    setLoadingMessage(`Booking ${hotel.name} via ${hotel.supplier}...`);
    setErrorMessage(null);
    setBookingResult(null);
    setBookingNotice(null);
    setPriceChange(null);

    const requestId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const response = await fetch("/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          supplier: hotel.supplier,
          hotelId: hotel.hotelId,
          checkIn,
          checkOut,
          guestName: guestName.trim(),
          guestEmail: guestEmail.trim(),
          expectedTotal,
        }),
      });

      const data = await response.json();

      if (response.status === 409) {
        setPriceChange({
          hotel,
          newTotal: data.newTotal,
          message: data.error || `Price changed to ₹${data.newTotal}.`,
        });
        return;
      }

      if (!response.ok) {
        setErrorMessage(data.error || "Booking failed.");
        return;
      }

      setBookingResult(data.booking);
      if (data.message) {
        setBookingNotice(data.message);
      }
    } catch {
      setErrorMessage("Network error while creating booking.");
    } finally {
      setLoadingMessage(null);
    }
  }

  async function refreshBookingStatus(bookingId: string) {
    setLoadingMessage("Checking latest booking status...");
    setErrorMessage(null);
    try {
      const response = await fetch(`/bookings/${bookingId}`);
      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data.error || "Could not refresh booking status.");
        return;
      }
      setBookingResult(data.booking);
      setBookingNotice(null);
    } catch {
      setErrorMessage("Network error while checking booking status.");
    } finally {
      setLoadingMessage(null);
    }
  }

  return (
    <div className="container">
      <h1>SortYourTrip — Hotel Search &amp; Booking</h1>

      <form className="card" onSubmit={handleSearch}>
        <div className="form-row">
          <div className="field">
            <label htmlFor="city">City</label>
            <input
              id="city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Goa"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="checkIn">Check-in</label>
            <input
              id="checkIn"
              type="date"
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="checkOut">Check-out</label>
            <input
              id="checkOut"
              type="date"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              required
            />
          </div>
          <button type="submit" disabled={Boolean(loadingMessage)}>
            Search
          </button>
        </div>
      </form>

      <div className="card">
        <div className="form-row">
          <div className="field">
            <label htmlFor="guestName">Guest Name</label>
            <input
              id="guestName"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Full name"
            />
          </div>
          <div className="field">
            <label htmlFor="guestEmail">Guest Email</label>
            <input
              id="guestEmail"
              type="email"
              value={guestEmail}
              onChange={(e) => setGuestEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
        </div>
      </div>

      {loadingMessage && <div className="status-info">{loadingMessage}</div>}
      {errorMessage && <div className="status-error">{errorMessage}</div>}

      {priceChange && (
        <div className="status-warn">
          <strong>Price Updated:</strong> {priceChange.message} New total is ₹
          {priceChange.newTotal.toLocaleString("en-IN")}.{" "}
          <button
            type="button"
            onClick={() => submitBooking(priceChange.hotel, priceChange.newTotal)}
            disabled={Boolean(loadingMessage)}
          >
            Book at ₹{priceChange.newTotal.toLocaleString("en-IN")}
          </button>
        </div>
      )}

      {bookingResult && (
        <div className="card">
          <h2>Booking Result</h2>
          <p>
            <strong>Status:</strong> {bookingResult.status.toUpperCase()}
          </p>
          <p>
            <strong>Booking ID:</strong> {bookingResult._id}
          </p>
          <p>
            <strong>Hotel:</strong> {bookingResult.hotelId} ({bookingResult.supplier}) — ₹
            {bookingResult.expectedTotal.toLocaleString("en-IN")}
          </p>
          {bookingResult.supplierRef && (
            <p>
              <strong>Supplier Reference:</strong> {bookingResult.supplierRef}
            </p>
          )}
          {bookingResult.failureReason && (
            <p>
              <strong>Reason:</strong> {bookingResult.failureReason}
            </p>
          )}
          {bookingNotice && <p className="status-info">{bookingNotice}</p>}
          {bookingResult.status === "pending" && (
            <button
              type="button"
              onClick={() => refreshBookingStatus(bookingResult._id)}
              disabled={Boolean(loadingMessage)}
            >
              Refresh Booking Status
            </button>
          )}
        </div>
      )}

      {failedSuppliers.length > 0 && (
        <div className="status-warn">
          Some suppliers did not respond in time or failed: {failedSuppliers.join(", ")}
        </div>
      )}

      {hasSearched && hotels.length === 0 && !loadingMessage && !errorMessage && (
        <div className="card">No hotels found for {city} on those dates.</div>
      )}

      {hotels.length > 0 && (
        <div className="hotel-list">
          {hotels.map((hotel) => (
            <div key={hotel.hotelId} className="hotel-item">
              <div>
                <strong>{hotel.name}</strong> ({hotel.hotelId})
                <div className="hotel-meta">
                  Rating: {hotel.rating} ★ · Supplier: {hotel.supplier} · Rooms left:{" "}
                  {hotel.roomsLeft} · ₹{hotel.pricePerNight.toLocaleString("en-IN")}/night
                </div>
              </div>
              <div className="hotel-price">
                <div className="total">₹{hotel.total.toLocaleString("en-IN")}</div>
                <button
                  type="button"
                  onClick={() => submitBooking(hotel, hotel.total)}
                  disabled={Boolean(loadingMessage)}
                >
                  Book
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
