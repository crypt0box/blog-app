import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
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
    mdx(),
    sitemap(),
    react(),
    icon(),
    editor(),
  ],
  // 既定の"jsx"はインライン要素の間の空白を消すため、従来の挙動を保つ
  compressHTML: true,
  markdown: {
    processor: unified({
      remarkPlugins: [remarkDirective, remarkContainerDirectives, remarkEmbed],
    }),
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
