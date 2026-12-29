import { defineConfig } from "astro/config";

export default defineConfig({
  build: { assets: "files", inlineStylesheets: "always" },
  site: "https://some.engineer",
  devToolbar: { enabled: false },
});
