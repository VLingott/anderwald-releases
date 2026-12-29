import { defineConfig } from "astro/config";

export default defineConfig({
  build: { assets: "files" },
  site: "https://some.engineer",
  devToolbar: { enabled: false },
});
