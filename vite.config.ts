import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import nodemailer from 'nodemailer';
import fs from 'node:fs';
import path from 'node:path';

const DB_FILE_PATH = path.resolve(__dirname, 'db/appointments.json');

interface ConfirmationEmailPayload {
  to: string;
  subject: string;
  body: string;
}

function isConfirmationEmailPayload(value: unknown): value is ConfirmationEmailPayload {
  if (typeof value !== 'object' || value === null) return false;
  const payload = value as Record<string, unknown>;
  return (
    typeof payload.to === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.to) &&
    typeof payload.subject === 'string' &&
    payload.subject.length > 0 &&
    payload.subject.length <= 200 &&
    typeof payload.body === 'string' &&
    payload.body.length > 0 &&
    payload.body.length <= 10_000
  );
}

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

      server.middlewares.use('/api/send-confirmation', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }

        res.setHeader('Content-Type', 'application/json');
        let body = '';
        let isTooLarge = false;

        req.on('data', (chunk: Buffer) => {
          body += chunk.toString();
          if (body.length > 16_384 && !isTooLarge) {
            isTooLarge = true;
            res.statusCode = 413;
            res.end(JSON.stringify({ error: 'Email payload is too large' }));
          }
        });

        req.on('end', async () => {
          if (isTooLarge) return;

          let payload: unknown;
          try {
            payload = JSON.parse(body);
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
            return;
          }

          if (!isConfirmationEmailPayload(payload)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Invalid confirmation email payload' }));
            return;
          }

          const transporter = nodemailer.createTransport({
            host: process.env.MAILPIT_HOST ?? '127.0.0.1',
            port: Number(process.env.MAILPIT_PORT ?? 1025),
            secure: false,
            ignoreTLS: true,
          });

          try {
            const result = await transporter.sendMail({
              from: 'DentCare <no-reply@dentcare.local>',
              to: payload.to,
              subject: payload.subject,
              text: payload.body,
            });
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true, messageId: result.messageId }));
          } catch (err) {
            const message = err instanceof Error ? err.message : 'Unknown SMTP error';
            res.statusCode = 502;
            res.end(JSON.stringify({ error: `Mailpit delivery failed: ${message}` }));
          } finally {
            transporter.close();
          }
        });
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