import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// GEMINI_API_KEY is embedded in the browser bundle ONLY in `vite dev`, or when
// EMBED_GEMINI_KEY=true is set for a private build. Public deployments should
// use the bundled server (npm start), which keeps the key server-side.
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const embed = command === "serve" || env.EMBED_GEMINI_KEY === "true";
  return {
    base: env.BASE_PATH || "/",
    plugins: [react()],
    define: {
      __GEMINI_KEY__: JSON.stringify(embed ? env.GEMINI_API_KEY || env.API_KEY || "" : ""),
      __GEMINI_MODEL__: JSON.stringify(env.GEMINI_MODEL || "gemini-flash-latest"),
    },
    server: {
      port: 3000,
      host: "0.0.0.0",
      proxy: env.AI_SERVER_URL ? { "/api": env.AI_SERVER_URL } : undefined,
    },
    build: { chunkSizeWarningLimit: 20000, sourcemap: false },
  };
});
