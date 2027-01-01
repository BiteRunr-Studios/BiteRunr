import { defineConfig } from "vite-plus";

// Expo and the independently deployed sites keep their own bundlers.
export default defineConfig({
  run: {
    cache: { scripts: false },
  },
});
