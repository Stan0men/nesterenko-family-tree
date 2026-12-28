import { defineConfig } from "vite";

export default defineConfig({
  base: "/nesterenko-family-tree/",
  publicDir: "public",
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
  },
});
