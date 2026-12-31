import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";

import sitemap from "@astrojs/sitemap";

import react from "@astrojs/react";

import tailwindcss from "@tailwindcss/vite";

import icon from "astro-icon";
import { defineConfig } from "astro/config";
import remarkDirective from "remark-directive";
import editor from "./src/editor/integration";
import remarkEmbed from "./src/plugins/remarkEmbed";
import remarkContainerDirectives from "./src/plugins/remarkMessage";

// https://astro.build/config
export default defineConfig({
  site: "https://cryptoboxme.com",
  integrations: [
    // Astro 6.4以降、@astrojs/mdx 5系には既定値が渡らず、明示しないと表や自動リンクが無効になる
    mdx({ gfm: true }),
    sitemap(),
    react(),
    icon(),
    editor(),
  ],
  markdown: {
    remarkPlugins: [remarkDirective, remarkContainerDirectives, remarkEmbed],
  },
  vite: {
    plugins: [tailwindcss()],
  },
  experimental: {
    rustCompiler: true,
  },
});
