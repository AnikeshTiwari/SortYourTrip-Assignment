import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/hotels": "http://localhost:3001",
      "/bookings": "http://localhost:3001",
    },
  },
});
