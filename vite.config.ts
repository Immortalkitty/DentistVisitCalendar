import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const DB_FILE_PATH = path.resolve(__dirname, 'db/appointments.json');

function ensureDbFile() {
  const dir = path.dirname(DB_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE_PATH)) {
    fs.writeFileSync(DB_FILE_PATH, '[]', 'utf-8');
  }
}

function jsonFileDatabasePlugin(): Plugin {
  return {
    name: 'json-file-database',
    configureServer(server) {
      server.middlewares.use('/api/appointments', (req, res) => {
        ensureDbFile();
        res.setHeader('Content-Type', 'application/json');

        if (req.method === 'GET') {
          const content = fs.readFileSync(DB_FILE_PATH, 'utf-8');
          res.statusCode = 200;
          res.end(content);
          return;
        }

        if (req.method === 'PUT') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body);
              if (!Array.isArray(parsed)) {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Expected an array of appointments' }));
                return;
              }
              fs.writeFileSync(DB_FILE_PATH, JSON.stringify(parsed, null, 2), 'utf-8');
              res.statusCode = 200;
              res.end(JSON.stringify({ ok: true }));
            } catch {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
            }
          });
          return;
        }

        res.statusCode = 405;
        res.end(JSON.stringify({ error: 'Method Not Allowed' }));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), jsonFileDatabasePlugin()],
  server: {
    watch: {
      // Prevent full-page reloads whenever db/appointments.json is written
      ignored: ['**/db/**'],
    },
  },
});