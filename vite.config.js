import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Dev only: serve api/*.js (Vercel-style GET/POST handlers) from the Vite server, so `npm run dev` runs the Keeper and guestbook.
function devApi() {
  return {
    name: 'dev-api',
    configureServer(server) {
      Object.assign(process.env, loadEnv('development', process.cwd(), ''));
      server.middlewares.use(async (req, res, next) => {
        const m = req.url.match(/^\/api\/([a-z-]+)(?:[/?]|$)/);
        if (!m) return next();
        try {
          const handler = (await server.ssrLoadModule(`/api/${m[1]}.js`))[req.method];
          if (!handler) { res.statusCode = 405; return res.end(); }
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const request = new Request(`http://${req.headers.host}${req.url}`, {
            method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined,
          });
          const response = await handler(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) { next(e); }
      });
    },
  };
}

// Dev only: /nfs without the trailing slash, as the hosts serve it in production.
const nfsSlash = () => ({
  name: 'nfs-slash',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => { req.url = req.url.replace(/^\/nfs(?=\?|$)/, '/nfs/'); next(); });
  },
});

// Build only: /nfs asks for its 3D code along with the page, not after the menus have started.
const nfsPreload = () => ({
  name: 'nfs-preload',
  transformIndexHtml: {
    order: 'post',
    handler(html, { path: page, bundle }) {
      if (!bundle || !page.includes('nfs')) return;
      const game = Object.values(bundle).find((c) => c.type === 'chunk' && c.name === 'Game');
      return [game.fileName, ...game.imports].filter((f) => !html.includes(f)).map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `../${f}` }, injectTo: 'head' }));
    },
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  base: './', // Use relative paths for deployment
  plugins: [react(), devApi(), nfsSlash(), nfsPreload()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      input: { main: path.resolve(__dirname, 'index.html'), nfs: path.resolve(__dirname, 'nfs/index.html') },
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          animations: ['framer-motion'],
        },
      },
    },
  },
})
