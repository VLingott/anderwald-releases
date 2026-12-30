import { defineConfig } from "astro/config";

export default defineConfig({
  build: { assets: "files", inlineStylesheets: "always" },
  site: "https://some.engineer",
  vite: { build: { assetsInlineLimit: (file) => file.endsWith(".js") } },
  devToolbar: { enabled: false },
});
