import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createEventParser } from './server/event-parser.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const parse = createEventParser(env.GEMINI_API_KEY, env.GEMINI_MODEL);
  return {
    server: { port: 3000 },
    plugins: [
      react(),
      {
        name: 'calendar-event-parser',
        configureServer(server) { server.middlewares.use('/api/parse-event', parse); },
        configurePreviewServer(server) { server.middlewares.use('/api/parse-event', parse); },
      },
    ],
  };
});
