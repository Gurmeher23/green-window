/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Served from https://gurmeher23.github.io/green-window/
export default defineConfig({
  plugins: [vue()],
  base: "/green-window/",
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
