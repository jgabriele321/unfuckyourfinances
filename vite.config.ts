import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          charts: ["echarts", "echarts-for-react"],
          data: ["dexie", "papaparse", "ajv"],
          virtualized: ["react-window", "react-virtualized-auto-sizer"],
        },
      },
    },
  },
});
