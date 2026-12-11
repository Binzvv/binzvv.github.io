import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { exportMiddleware } from './server/exportService.js';

// The MP4 export API runs inside the dev server, so `npm run dev` is all you need.
const exportApi = () => ({
  name: 'tm-export-api',
  configureServer(server) { server.middlewares.use(exportMiddleware()); },
  configurePreviewServer(server) { server.middlewares.use(exportMiddleware()); },
});

export default defineConfig({
  base: './',
  plugins: [react(), exportApi()],
  server: { port: 5173, host: '127.0.0.1' },
});
