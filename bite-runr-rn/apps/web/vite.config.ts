import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, loadEnv } from "vite-plus";

export default defineConfig(({ mode }) => {
  const local = loadEnv(mode, ".", "VITE_CONVEX_URL");
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const mobile = loadEnv(mode, root, "EXPO_PUBLIC_CONVEX_URL");
  // Read only the public deployment URL. No Stripe, auth or deploy keys in the guest app.
  const url = local.VITE_CONVEX_URL || mobile.EXPO_PUBLIC_CONVEX_URL;
  return {
    plugins: [svelte()],
    define: { "import.meta.env.VITE_CONVEX_URL": JSON.stringify(url || "") },
    server: { host: "127.0.0.1" },
  };
});
