import fs from 'node:fs'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const backend = `http://127.0.0.1:${process.env.API_PORT || 3001}`
const imageProxy = {
  target: backend,
  changeOrigin: false,
}

export default defineConfig({
  plugins: [react(), {
    name: 'offhour-dev-head',
    apply: 'serve',
    transformIndexHtml(html, ctx) {
      const home = !/[?&](page|product)=/.test(ctx.originalUrl || ctx.path)
      return html.replace('<!--HEAD_TAGS-->', '<title>Men’s streetwear, shirts and denim | OFFHOUR</title><meta name="description" content="Discover OFFHOUR menswear from Chennai, India. Explore shirts, denim and complete outfits by style, fit and budget.">' +
        (home ? '<link rel="preload" as="image" href="/products/cards/fit-first.webp" media="(min-width: 761px)" fetchpriority="high"><link rel="preload" as="image" href="/products/cards/fit-mobile.webp" media="(max-width: 760px)" fetchpriority="high">' : ''))
    }
  }, {
    name: 'compress-store-assets',
    apply: 'build',
    writeBundle({dir}, bundle) {
      fs.copyFileSync('src/components/fit-check.html', dir + '/fit-check.html')
      for (const file of Object.keys(bundle)) {
        if (!/\.(js|css)$/.test(file)) continue
        const target = dir + '/' + file
        fs.writeFileSync(target + '.gz', gzipSync(fs.readFileSync(target), {level:9}))
      }
    }
  }],
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    copyPublicDir: true,
  },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.VITE_PORT || 5175),
    strictPort: true,
    proxy: {
      '/api': imageProxy,
      '/robots.txt': imageProxy,
      '/llms.txt': imageProxy,
      '/shopping/SKILL.md': imageProxy,
      '/.well-known/ard.json': imageProxy,
      '/sitemap.xml': imageProxy,
      '^/(crew|wall|trio|chrome|clock|runway[1-4]|fits|stickers|off|first|second|moods|four|pieces|street|editorial|set[1-6]|street-royalty|too-much|own-time|off-duty|moss-shirt-(front|back|detail|model)|ash-hoodie-(front|back|detail|model)|palm-shirt-(front|back|detail|model)|rust-polo-(front|back|detail|model)|custom-OH-\\d+(-[a-z0-9]+)?)\\.(webp|png|jpg)(\\?.*)?$': imageProxy,
    },
  },
})
