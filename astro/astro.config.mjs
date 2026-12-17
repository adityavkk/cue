import { defineConfig } from 'astro/config'
import mdx from '@astrojs/mdx'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { cueAssets } from './src/cue-integration.mjs'

export default defineConfig({
  output: 'static',
  // Inline scoped CSS so dist/index.html works cleanly via file:// (Cue.app) AND any https:// subpath.
  build: {
    inlineStylesheets: 'always',
  },
  integrations: [
    cueAssets(),
    mdx({
      remarkPlugins: [remarkMath],
      rehypePlugins: [rehypeKatex],
    }),
  ],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      wrap: false,
    },
  },
})
