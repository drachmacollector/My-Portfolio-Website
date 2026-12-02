import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    // Warn when a chunk exceeds 600KB
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          // Vendor animation libs — loaded async, not on initial paint
          "vendor-gsap": ["gsap", "@gsap/react"],
          "vendor-lenis": ["lenis"],
          "vendor-three": ["three"],
          // Radix UI primitives
          "vendor-radix": ["@radix-ui/react-dialog"],
        },
      },
    },
  },
}));
