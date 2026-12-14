import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOAD_DIR = path.resolve(__dirname, '.uploads');
const DATA_DIR = path.resolve(__dirname, '.data');
const INQUIRIES_FILE = path.join(DATA_DIR, 'public_inquiries.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/;

interface PublicInquiry {
  id: string;
  fullName: string;
  email: string;
  companyName: string;
  storeCount: string;
  primaryGoal: string;
  notes: string;
  createdAt: string;
}

function readInquiries(): PublicInquiry[] {
  try {
    if (!fs.existsSync(INQUIRIES_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(INQUIRIES_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/photos', (req, res) => {
    try {
      const body = req.body as { dataUrl?: unknown };
      if (typeof body?.dataUrl !== 'string') {
        res.status(400).json({ error: 'Missing image dataUrl.' });
        return;
      }

      const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(body.dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Unsupported image format. Use JPEG, PNG, or WebP.' });
        return;
      }

      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 6 * 1024 * 1024) {
        res.status(400).json({ error: 'Image file size must be under 6 MB.' });
        return;
      }

      const fileName = `clickphoto_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const targetPath = path.join(UPLOAD_DIR, fileName);
      fs.writeFileSync(targetPath, buffer);

      res.status(201).json({ url: `/api/photos/${fileName}` });
    } catch {
      res.status(500).json({ error: 'Failed to store photo.' });
    }
  });

  app.get('/api/photos/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!SAFE_FILENAME_RE.test(filename)) {
      res.status(400).json({ error: 'Invalid photo filename.' });
      return;
    }
    const filePath = path.join(UPLOAD_DIR, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.post('/api/public-inquiries', (req, res) => {
    try {
      const { fullName, email, companyName, storeCount, primaryGoal, notes } = req.body as Record<string, unknown>;
      if (
        typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 80 ||
        typeof email !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) ||
        typeof companyName !== 'string' || companyName.trim().length < 2 || companyName.trim().length > 80
      ) {
        res.status(400).json({ error: 'Please provide a valid name, email, and company name.' });
        return;
      }

      const record: PublicInquiry = {
        id: `inq_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        fullName: fullName.trim(),
        email: email.trim(),
        companyName: companyName.trim(),
        storeCount: typeof storeCount === 'string' ? storeCount.trim().slice(0, 20) : '1-5',
        primaryGoal: typeof primaryGoal === 'string' ? primaryGoal.trim().slice(0, 60) : 'Lead Generation',
        notes: typeof notes === 'string' ? notes.trim().slice(0, 400) : '',
        createdAt: new Date().toISOString(),
      };

      const existing = readInquiries();
      const updated = [record, ...existing].slice(0, 100);
      fs.writeFileSync(INQUIRIES_FILE, JSON.stringify(updated, null, 2));

      res.status(201).json({ inquiry: record });
    } catch {
      res.status(500).json({ error: 'Unable to submit inquiry.' });
    }
  });

  app.get('/api/public-inquiries', (_req, res) => {
    res.json({ count: readInquiries().length });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Click In Solutions portal server running on port ${port}`);
  });
}

void startServer();
