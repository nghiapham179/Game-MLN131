import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const PORT = Number(process.env.PORT) || 3001;

const app = express();

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// Ảnh đuổi hình bắt chữ. Tên file đánh số nên không lộ đáp án.
app.use('/hinh', express.static(path.join(root, 'hinh'), { maxAge: '1h' }));
app.use('/hinh', (_req, res) => void res.status(404).end());

const dist = path.join(root, 'client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

http.createServer(app).listen(PORT, () => {
  console.log(`[server] http://localhost:${PORT}`);
});
