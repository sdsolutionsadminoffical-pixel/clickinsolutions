import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const UPLOAD_DIR = path.join('/tmp', 'clickphoto_uploads');
const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/;

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function normalizeRoute(req: Request): string {
  const url = new URL(req.url);
  return url.pathname.replace(/^\/(\.netlify\/functions\/api|api)/, '') || '/';
}

export default async (req: Request): Promise<Response> => {
  const route = normalizeRoute(req);
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (method === 'GET' && route === '/health') {
    return jsonResponse({ status: 'ok', platform: 'netlify' });
  }

  if (method === 'POST' && route === '/public-inquiries') {
    try {
      const body = (await req.json()) as Record<string, unknown>;
      const { fullName, email, companyName, storeCount, primaryGoal, notes } = body;

      if (
        typeof fullName !== 'string' ||
        fullName.trim().length < 2 ||
        fullName.trim().length > 80 ||
        typeof email !== 'string' ||
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) ||
        typeof companyName !== 'string' ||
        companyName.trim().length < 2 ||
        companyName.trim().length > 80
      ) {
        return jsonResponse(
          { error: 'Please provide a valid name, email, and company name.' },
          400
        );
      }

      const record = {
        id: `inq_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        fullName: fullName.trim(),
        email: email.trim(),
        companyName: companyName.trim(),
        storeCount: typeof storeCount === 'string' ? storeCount.trim().slice(0, 20) : '1-5',
        primaryGoal:
          typeof primaryGoal === 'string'
            ? primaryGoal.trim().slice(0, 60)
            : 'Refurbished Mobiles & Laptops',
        notes: typeof notes === 'string' ? notes.trim().slice(0, 400) : '',
        createdAt: new Date().toISOString(),
      };

      const webhookUrl = process.env.INQUIRY_WEBHOOK_URL;
      if (webhookUrl) {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        }).catch(() => undefined);
      }

      return jsonResponse({ inquiry: record }, 201);
    } catch {
      return jsonResponse({ error: 'Unable to submit inquiry.' }, 500);
    }
  }

  if (method === 'GET' && route === '/public-inquiries') {
    return jsonResponse({ count: 0 });
  }

  if (method === 'POST' && route === '/photos') {
    try {
      const body = (await req.json()) as { dataUrl?: unknown };
      if (typeof body?.dataUrl !== 'string') {
        return jsonResponse({ error: 'Missing image dataUrl.' }, 400);
      }

      const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
        body.dataUrl
      );
      if (!match) {
        return jsonResponse(
          { error: 'Unsupported image format. Use JPEG, PNG, or WebP.' },
          400
        );
      }

      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 6 * 1024 * 1024) {
        return jsonResponse({ error: 'Image file size must be under 6 MB.' }, 400);
      }

      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const fileName = `clickphoto_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, fileName), buffer);

      return jsonResponse({ url: `/api/photos/${fileName}` }, 201);
    } catch {
      return jsonResponse({ error: 'Failed to store photo.' }, 500);
    }
  }

  if (method === 'GET' && route.startsWith('/photos/')) {
    const filename = route.slice('/photos/'.length);
    if (!SAFE_FILENAME_RE.test(filename)) {
      return jsonResponse({ error: 'Invalid photo filename.' }, 400);
    }

    const filePath = path.join(UPLOAD_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return jsonResponse({ error: 'Photo not found.' }, 404);
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    return new Response(fs.readFileSync(filePath), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }

  return jsonResponse({ error: 'API route not found.' }, 404);
};
