import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" lets the same build run from GitHub Pages, a sub-folder, or a local preview.
// The dev server port can be set per branch (the team workspace runs one server per branch):
//   PORT=5174 npm run dev
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    port: Number(process.env.PORT) || 5173,
    strictPort: Boolean(process.env.PORT),
    host: "127.0.0.1",
  },
});
