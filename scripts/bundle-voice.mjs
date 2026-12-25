import { build } from "esbuild";
// The SDK logs signed WebSocket URLs by default. Bundle only the browser entry
// and remove its console calls before the module can reach a participant.
await build({
  stdin: {
    contents: 'export * from "@sarvam/voice-agents-sdk/browser";',
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "browser",
  format: "esm",
  minify: true,
  drop: ["console"],
  outfile: "app/generated/voice.js",
});
