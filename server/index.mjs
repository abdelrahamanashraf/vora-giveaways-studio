import express from 'express';
import cors from 'cors';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { put, del, list } from '@vercel/blob';
import { metric } from '@vercel/functions';
import { defaultBrand, defaultProducts } from './seed.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const IS_VERCEL = Boolean(process.env.VERCEL);
const IS_PROD = process.env.NODE_ENV === 'production' || IS_VERCEL;
const HAS_BLOB = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

// On Vercel without Blob, /var/task is read-only; fall back safely to /tmp
const DATA_DIR = IS_VERCEL ? '/tmp/vora-data' : path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const UPLOADS_DIR = IS_VERCEL ? '/tmp/vora-uploads' : path.join(__dirname, 'uploads');
const PRODUCT_UPLOADS = path.join(UPLOADS_DIR, 'products');
const BRAND_UPLOADS = path.join(UPLOADS_DIR, 'brand');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const BLOB_DB_KEY = 'vora-state/db.enc';
const MAX_QUOTES_STORED = 2000;
const MAX_QTY = 1_000_000;
const VALID_FINISHES = new Set([
  'auto', 'original', 'white', 'silver', 'gold', 'embroidery', 'deboss', 'dark',
]);
const VALID_CATEGORIES = new Set([
  'gift_sets', 'tech', 'drinkware', 'office', 'apparel', 'accessories',
]);
const VALID_SURFACES = new Set([
  'dark_matte', 'light_matte', 'metallic', 'fabric_dark', 'fabric_light', 'clear_pvc',
]);

if (!HAS_BLOB) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(PRODUCT_UPLOADS, { recursive: true });
    fs.mkdirSync(BRAND_UPLOADS, { recursive: true });
  } catch {
    // ignore read-only fs errors
  }
}

// ---------- Password, encryption & token helpers ----------
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = (stored || '').split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  return derived.length === keyBuf.length && crypto.timingSafeEqual(derived, keyBuf);
}

function getEncryptionKey() {
  const secret = process.env.VORA_DB_KEY || process.env.BLOB_READ_WRITE_TOKEN || 'vora-local-dev-key';
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptJson(obj) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]);
}

function decryptJson(buf) {
  const key = getEncryptionKey();
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(data), decipher.final()]);
  return JSON.parse(dec.toString('utf8'));
}

function buildInitialDb() {
  const initialUsername = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  const initialPassword = process.env.ADMIN_PASSWORD || 'Vora@2026';
  const deterministicSeed = process.env.VORA_DB_KEY
    ? crypto.createHmac('sha256', process.env.VORA_DB_KEY).update('vora-jwt-seed').digest('hex')
    : crypto.randomBytes(32).toString('hex');

  return {
    auth: {
      username: initialUsername,
      passwordHash: hashPassword(initialPassword),
      tokenSecret: deterministicSeed,
    },
    brand: defaultBrand,
    products: defaultProducts,
    quotes: [],
  };
}

let dbCache = null;
let dbLoadedAt = 0;

async function saveDb(data) {
  dbCache = data;
  dbLoadedAt = Date.now();
  if (HAS_BLOB) {
    const payload = encryptJson(data);
    await put(BLOB_DB_KEY, payload, {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/octet-stream',
      cacheControlMaxAge: 0,
    });
    return;
  }
  const tmp = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

async function getDb() {
  // Refresh from Blob every 4s in serverless so edits propagate across instances quickly
  if (dbCache && (!HAS_BLOB || Date.now() - dbLoadedAt < 4000)) {
    return dbCache;
  }

  if (HAS_BLOB) {
    try {
      const { blobs } = await list({ prefix: BLOB_DB_KEY, limit: 5 });
      const exact = blobs.find((b) => b.pathname === BLOB_DB_KEY);
      if (exact) {
        const res = await fetch(`${exact.url}?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const arrBuf = await res.arrayBuffer();
          const parsed = decryptJson(Buffer.from(arrBuf));
          if (!parsed.auth.username) {
            parsed.auth.username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
          }
          dbCache = parsed;
          dbLoadedAt = Date.now();
          return dbCache;
        }
      }
    } catch (err) {
      console.error('[blob db read fallback]', err?.message || err);
    }
    const initial = buildInitialDb();
    await saveDb(initial);
    return initial;
  }

  if (fs.existsSync(DB_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    if (!parsed.auth.username) {
      parsed.auth.username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
      await saveDb(parsed);
    }
    dbCache = parsed;
    dbLoadedAt = Date.now();
    return dbCache;
  }

  const initial = buildInitialDb();
  await saveDb(initial);
  return initial;
}

function signToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== 'string' || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (data.exp && Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      try {
        out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        // ignore malformed cookie
      }
    }
  }
  return out;
}

function getAuthToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return parseCookies(req).vora_admin_token || null;
}

function isHttps(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setAuthCookie(req, res, token) {
  const secure = isHttps(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `vora_admin_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}${secure}`
  );
}

function issueAdminToken(db) {
  return signToken(
    {
      role: 'admin',
      username: db.auth.username || 'admin',
      iat: Date.now(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    },
    db.auth.tokenSecret
  );
}

async function requireAdmin(req, res, next) {
  try {
    const db = await getDb();
    const payload = verifyToken(getAuthToken(req), db.auth.tokenSecret);
    if (!payload || payload.role !== 'admin') {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    req.admin = payload;
    req.db = db;
    next();
  } catch (err) {
    next(err);
  }
}

// ---------- Simple in-memory rate limiter ----------
function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (now > entry.resetAt) hits.delete(key);
    }
  }, windowMs).unref();

  return (req, res, next) => {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const key = xff || req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count++;
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: message });
    }
    next();
  };
}

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Please try again in 15 minutes.',
});
const quoteLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: 'Too many quote requests. Please try again shortly.',
});

// ---------- Validation & upload helpers ----------
const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));

function sanitizeZones(rawZones) {
  if (!Array.isArray(rawZones) || rawZones.length === 0) {
    throw new Error('At least one print zone is required');
  }
  if (rawZones.length > 12) throw new Error('Maximum 12 print zones per product');
  return rawZones.map((z, i) => {
    if (!z || !Array.isArray(z.corners) || z.corners.length !== 4) {
      throw new Error(`Zone ${i + 1} must have exactly 4 corners`);
    }
    return {
      id: String(z.id || `zone-${Date.now()}-${i}`).slice(0, 64),
      label: String(z.label || `Print Area ${i + 1}`).slice(0, 60),
      corners: z.corners.map((c) => ({ x: clamp01(c?.x), y: clamp01(c?.y) })),
      surface: VALID_SURFACES.has(z.surface) ? z.surface : 'dark_matte',
      defaultFinish:
        VALID_FINISHES.has(z.defaultFinish) && z.defaultFinish !== 'auto'
          ? z.defaultFinish
          : 'white',
      opacity: Math.max(0.2, Math.min(1, Number(z.opacity) || 0.9)),
      clipShape: z.clipShape === 'ellipse' ? 'ellipse' : 'rect',
      shadingStrength: Math.max(0, Math.min(1, Number(z.shadingStrength ?? 0.35))),
    };
  });
}

function parseZonesField(value) {
  return sanitizeZones(typeof value === 'string' ? JSON.parse(value) : value);
}

function toBool(v, fallback) {
  if (v === undefined) return fallback;
  return v === true || v === 'true';
}

const ALLOWED_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.svg'];
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.has(file.mimetype)) cb(null, true);
    else cb(new Error('Only PNG, JPG, WebP or SVG images are allowed'));
  },
});

async function storeUploadedImage(file, folder) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const safeExt = ALLOWED_EXT.includes(ext) ? ext : '.png';
  const filename = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`;

  if (HAS_BLOB) {
    const blob = await put(`vora/${folder}/${filename}`, file.buffer, {
      access: 'public',
      contentType: file.mimetype,
      addRandomSuffix: false,
    });
    return blob.url;
  }

  const destDir = folder === 'brand' ? BRAND_UPLOADS : PRODUCT_UPLOADS;
  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(path.join(destDir, filename), file.buffer);
  return `/uploads/${folder}/${filename}`;
}

async function removeOrphanUpload(db, url) {
  if (!url) return;
  const stillUsed = db.products.some((p) => p.imageUrl === url) || db.brand.logoUrl === url;
  if (stillUsed) return;

  if (HAS_BLOB && url.includes('.blob.vercel-storage.com/')) {
    await del(url).catch(() => {});
    return;
  }

  if (!url.startsWith('/uploads/')) return;
  if (/\/uploads\/products\/\d{2}-[a-z0-9-]+\.jpg$/.test(url) || url.endsWith('/vora-logo.png')) {
    return;
  }
  const filePath = path.join(UPLOADS_DIR, url.replace(/^\/uploads\//, ''));
  if (!filePath.startsWith(UPLOADS_DIR + path.sep)) return;
  await fs.promises.unlink(filePath).catch(() => {});
}

// ---------- App ----------
const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY || IS_VERCEL) app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

const corsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
if (corsOrigins.length > 0) {
  app.use('/api', cors({ origin: corsOrigins, credentials: true }));
}

app.use(express.json({ limit: '1mb' }));

if (!IS_VERCEL) {
  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox"
      );
      next();
    },
    express.static(UPLOADS_DIR, { dotfiles: 'deny', index: false }),
    express.static(path.join(ROOT_DIR, 'public/uploads'), { dotfiles: 'deny', index: false })
  );
}

// ---------- Public API ----------
app.get('/api/health', async (_req, res, next) => {
  try {
    const db = await getDb();
    res.json({ ok: true, products: db.products.length, storage: HAS_BLOB ? 'vercel-blob' : 'disk' });
  } catch (err) {
    next(err);
  }
});

app.get('/api/catalog', async (_req, res, next) => {
  try {
    const db = await getDb();
    const activeProducts = [...db.products]
      .filter((p) => p.active)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
    res.json({ brand: db.brand, products: activeProducts });
  } catch (err) {
    next(err);
  }
});

app.post('/api/quotes', quoteLimiter, async (req, res, next) => {
  try {
    const db = await getDb();
    const { clientName, companyName, phone, channel, items, notes, lang } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'At least one item is required' });
    }

    const productMap = new Map(db.products.map((p) => [p.id, p]));
    const cleanItems = items
      .slice(0, 50)
      .map((it) => {
        const product = productMap.get(String(it?.productId || ''));
        if (!product) return null;
        const qty = Math.floor(Number(it.quantity));
        return {
          productId: product.id,
          nameEn: product.nameEn,
          nameAr: product.nameAr,
          quantity: Number.isFinite(qty) ? Math.max(1, Math.min(MAX_QTY, qty)) : 50,
          finish: VALID_FINISHES.has(it.finish) ? it.finish : 'auto',
        };
      })
      .filter(Boolean);

    if (cleanItems.length === 0) {
      return res.status(400).json({ error: 'No valid products in request' });
    }

    const cleanChannel = channel === 'instagram' ? 'instagram' : 'whatsapp';
    const quote = {
      id: `q-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      clientName: String(clientName || '').trim().slice(0, 120),
      companyName: String(companyName || '').trim().slice(0, 120),
      phone: String(phone || '').replace(/[^\d+\s()-]/g, '').trim().slice(0, 30),
      channel: cleanChannel,
      lang: lang === 'ar' ? 'ar' : 'en',
      notes: String(notes || '').trim().slice(0, 800),
      items: cleanItems,
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    db.quotes.unshift(quote);
    if (db.quotes.length > MAX_QUOTES_STORED) db.quotes.length = MAX_QUOTES_STORED;
    await saveDb(db);
    metric('quotes.submitted', 1, { channel: cleanChannel, outcome: 'success' });
    res.status(201).json({ quote: { id: quote.id } });
  } catch (err) {
    metric('quotes.submitted', 1, { outcome: 'error' });
    next(err);
  }
});

// ---------- Admin Auth ----------
app.post('/api/admin/login', loginLimiter, async (req, res, next) => {
  try {
    const db = await getDb();
    const { username, password } = req.body || {};
    const expectedUser = (db.auth.username || 'admin').trim().toLowerCase();
    const providedUser =
      username !== undefined && String(username).trim() !== ''
        ? String(username).trim().toLowerCase()
        : expectedUser;

    if (
      providedUser !== expectedUser ||
      typeof password !== 'string' ||
      !password ||
      password.length > 200 ||
      !verifyPassword(password, db.auth.passwordHash)
    ) {
      metric('admin.login', 1, { outcome: 'invalid' });
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    const token = issueAdminToken(db);
    setAuthCookie(req, res, token);
    metric('admin.login', 1, { outcome: 'success' });
    res.json({ ok: true, token, username: expectedUser });
  } catch (err) {
    next(err);
  }
});

app.post('/api/admin/logout', (_req, res) => {
  res.setHeader('Set-Cookie', 'vora_admin_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/admin/me', async (req, res, next) => {
  try {
    const db = await getDb();
    const payload = verifyToken(getAuthToken(req), db.auth.tokenSecret);
    const authenticated = Boolean(payload && payload.role === 'admin');
    res.json({
      authenticated,
      username: authenticated ? db.auth.username || 'admin' : undefined,
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/admin/password', requireAdmin, loginLimiter, async (req, res, next) => {
  try {
    const db = req.db;
    const { currentPassword, newPassword, newUsername } = req.body || {};
    if (!verifyPassword(String(currentPassword || ''), db.auth.passwordHash)) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    if (newUsername !== undefined && String(newUsername).trim()) {
      const cleanUser = String(newUsername).trim().toLowerCase();
      if (cleanUser.length < 3 || cleanUser.length > 40) {
        return res.status(400).json({ error: 'Username must be 3–40 characters' });
      }
      db.auth.username = cleanUser;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 200) {
      return res.status(400).json({ error: 'New password must be 8–200 characters' });
    }
    db.auth.passwordHash = hashPassword(newPassword);
    db.auth.tokenSecret = crypto.randomBytes(32).toString('hex');
    await saveDb(db);
    const token = issueAdminToken(db);
    setAuthCookie(req, res, token);
    res.json({ ok: true, token, username: db.auth.username });
  } catch (err) {
    next(err);
  }
});

// ---------- Admin Catalog ----------
app.get('/api/admin/catalog', requireAdmin, (req, res) => {
  const products = [...req.db.products].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  res.json({ brand: req.db.brand, products });
});

app.post('/api/admin/products', requireAdmin, uploadMemory.single('image'), async (req, res, next) => {
  try {
    const db = req.db;
    const body = req.body || {};
    if (!req.file) {
      return res.status(400).json({ error: 'Product image is required' });
    }
    const nameEn = String(body.nameEn || '').trim().slice(0, 120);
    if (!nameEn) {
      return res.status(400).json({ error: 'English product name is required' });
    }

    let zones;
    try {
      zones = body.zones ? parseZonesField(body.zones) : null;
    } catch (e) {
      return res.status(400).json({ error: e.message || 'Invalid zones' });
    }
    if (!zones) {
      zones = sanitizeZones([
        {
          label: 'Primary Print Area',
          corners: [
            { x: 0.34, y: 0.38 },
            { x: 0.66, y: 0.38 },
            { x: 0.66, y: 0.62 },
            { x: 0.34, y: 0.62 },
          ],
          surface: 'dark_matte',
          defaultFinish: 'white',
        },
      ]);
    }

    const imageUrl = await storeUploadedImage(req.file, 'products');
    const maxOrder = db.products.reduce((m, p) => Math.max(m, p.sortOrder || 0), 0);
    const product = {
      id: `prod-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      nameEn,
      nameAr: String(body.nameAr || nameEn).trim().slice(0, 120),
      subtitleEn: String(body.subtitleEn || '').trim().slice(0, 200),
      subtitleAr: String(body.subtitleAr || '').trim().slice(0, 200),
      category: VALID_CATEGORIES.has(body.category) ? body.category : 'accessories',
      imageUrl,
      featured: toBool(body.featured, false),
      active: toBool(body.active, true),
      sortOrder: maxOrder + 1,
      zones,
    };
    db.products.push(product);
    await saveDb(db);
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

app.put('/api/admin/products/:id', requireAdmin, uploadMemory.single('image'), async (req, res, next) => {
  try {
    const db = req.db;
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Product not found' });
    }
    const prev = db.products[idx];
    const body = req.body || {};

    let zones = prev.zones;
    if (body.zones !== undefined) {
      try {
        zones = parseZonesField(body.zones);
      } catch (e) {
        return res.status(400).json({ error: e.message || 'Invalid zones' });
      }
    }

    const imageUrl = req.file ? await storeUploadedImage(req.file, 'products') : prev.imageUrl;
    const str = (v, fallback, max) =>
      v !== undefined ? String(v).trim().slice(0, max) : fallback;

    const updated = {
      ...prev,
      nameEn: str(body.nameEn, prev.nameEn, 120) || prev.nameEn,
      nameAr: str(body.nameAr, prev.nameAr, 120),
      subtitleEn: str(body.subtitleEn, prev.subtitleEn, 200),
      subtitleAr: str(body.subtitleAr, prev.subtitleAr, 200),
      category:
        body.category !== undefined && VALID_CATEGORIES.has(body.category)
          ? body.category
          : prev.category,
      featured: toBool(body.featured, prev.featured),
      active: toBool(body.active, prev.active),
      sortOrder:
        body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
          ? Number(body.sortOrder)
          : prev.sortOrder,
      imageUrl,
      zones,
    };
    db.products[idx] = updated;
    await saveDb(db);
    if (req.file && prev.imageUrl !== updated.imageUrl) {
      await removeOrphanUpload(db, prev.imageUrl);
    }
    res.json({ product: updated });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/admin/products/:id', requireAdmin, async (req, res, next) => {
  try {
    const db = req.db;
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Product not found' });
    const [removed] = db.products.splice(idx, 1);
    await saveDb(db);
    await removeOrphanUpload(db, removed.imageUrl);
    res.json({ ok: true, removedId: removed.id });
  } catch (err) {
    next(err);
  }
});

app.post('/api/admin/products/reorder', requireAdmin, async (req, res, next) => {
  try {
    const db = req.db;
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ error: 'orderedIds array required' });
    }
    const orderMap = new Map(orderedIds.map((id, i) => [String(id), i + 1]));
    db.products.forEach((p) => {
      if (orderMap.has(p.id)) p.sortOrder = orderMap.get(p.id);
    });
    await saveDb(db);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Admin Brand Settings ----------
app.put('/api/admin/brand', requireAdmin, uploadMemory.single('logo'), async (req, res, next) => {
  try {
    const db = req.db;
    const body = req.body || {};
    const textKeys = [
      'name', 'headlineEn', 'headlineAr', 'mottoEn', 'mottoAr', 'bioEn', 'bioAr',
      'instagramHandle', 'whatsappDisplay',
    ];
    const nextBrand = { ...db.brand };
    for (const key of textKeys) {
      if (body[key] !== undefined) nextBrand[key] = String(body[key]).trim().slice(0, 240);
    }
    if (body.instagramHandle !== undefined) {
      nextBrand.instagramHandle = String(body.instagramHandle).replace(/^@/, '').trim().slice(0, 60);
    }
    if (body.whatsappNumber !== undefined) {
      const digits = String(body.whatsappNumber).replace(/\D/g, '');
      if (digits.length < 8 || digits.length > 15) {
        return res
          .status(400)
          .json({ error: 'WhatsApp number must be 8–15 digits including country code (e.g. 201115385058)' });
      }
      nextBrand.whatsappNumber = digits;
    }
    if (body.instagramUrl !== undefined) {
      const url = String(body.instagramUrl).trim();
      if (url && !/^https:\/\/(www\.)?instagram\.com\//i.test(url)) {
        return res.status(400).json({ error: 'Instagram URL must start with https://instagram.com/' });
      }
      nextBrand.instagramUrl = url;
    }
    for (const key of ['primaryColor', 'accentColor']) {
      if (body[key] !== undefined && /^#[0-9a-f]{6}$/i.test(String(body[key]))) {
        nextBrand[key] = String(body[key]);
      }
    }
    const prevLogo = db.brand.logoUrl;
    if (req.file) {
      nextBrand.logoUrl = await storeUploadedImage(req.file, 'brand');
    }
    db.brand = nextBrand;
    await saveDb(db);
    if (req.file) await removeOrphanUpload(db, prevLogo);
    res.json({ brand: db.brand });
  } catch (err) {
    next(err);
  }
});

// ---------- Admin Quotes Log ----------
app.get('/api/admin/quotes', requireAdmin, (req, res) => {
  res.json({ quotes: req.db.quotes });
});

app.patch('/api/admin/quotes/:id', requireAdmin, async (req, res, next) => {
  try {
    const db = req.db;
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!quote) return res.status(404).json({ error: 'Quote not found' });
    const { status, adminNote } = req.body || {};
    if (['new', 'contacted', 'quoted', 'closed'].includes(status)) quote.status = status;
    if (adminNote !== undefined) quote.adminNote = String(adminNote).slice(0, 500);
    await saveDb(db);
    res.json({ quote });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/admin/quotes/:id', requireAdmin, async (req, res, next) => {
  try {
    const db = req.db;
    const idx = db.quotes.findIndex((q) => q.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Quote not found' });
    db.quotes.splice(idx, 1);
    await saveDb(db);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// ---------- Serve production Vite build locally ----------
if (!IS_VERCEL && fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR, { index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// ---------- JSON error handler ----------
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be under 12 MB' : err.message;
    return res.status(400).json({ error: msg });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large' });
  }
  console.error('[server error]', err);
  res.status(err?.status || 500).json({ error: err?.message || 'Unexpected server error' });
});

if (!IS_VERCEL) {
  const PORT = Number(process.env.PORT) || 3001;
  app.listen(PORT, () => {
    console.log(`VORA Studio API listening on http://localhost:${PORT}${IS_PROD ? ' (production)' : ''}`);
  });
}

export default app;
