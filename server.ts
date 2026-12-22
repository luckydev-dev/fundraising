import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, type FirebaseOptions } from 'firebase/app';
import { doc, getDoc, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Audio TTS requires v1beta (@google/genai 3.0+ defaults to v1).
const audioAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ALLOWED_VOICES = new Set(['Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr']);
const MAX_CACHE_ENTRIES = 40;
const ttsCache = new Map<string, { data: string; mimeType: string }>();

function sanitizeLine(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cacheSet(key: string, value: { data: string; mimeType: string }): void {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  }
  ttsCache.set(key, value);
  if (ttsCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
}

// --- Server-side Admin Auth (PBKDF2-SHA256 + Firestore /admin_auth/config + optional env override) ---
const ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_TOKEN_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours
const ADMIN_MAX_FAILS = 5;
const ADMIN_LOCKOUT_MS = 30_000;
const PBKDF2_ITERATIONS = 100_000;

interface AdminAuthDoc {
  passwordHash: string;
  salt: string;
  iterations: number;
  algorithm: string;
}

const loginAttempts = new Map<string, { count: number; lockUntil: number }>();

function getServerFirestore() {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseOptions & {
    firestoreDatabaseId: string;
  };
  const fbApp = getApps().length > 0 ? getApps()[0] : initializeApp(raw);
  return getFirestore(fbApp, raw.firestoreDatabaseId);
}

function hashPasswordPbkdf2(password: string, saltHex: string, iterations = PBKDF2_ITERATIONS): string {
  return crypto
    .pbkdf2Sync(password, Buffer.from(saltHex, 'hex'), iterations, 32, 'sha256')
    .toString('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function timingSafeUtf8Equal(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + ADMIN_TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(JSON.stringify({ exp: expiresAt, nonce, scope: 'admin' })).toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminToken(authHeader: string | undefined): { valid: boolean; expiresAt?: number } {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return { valid: false };
  const token = authHeader.slice(7).trim();
  const dot = token.indexOf('.');
  if (dot <= 0) return { valid: false };
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expectedSig = crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payload).digest('base64url');
  if (!timingSafeUtf8Equal(sig, expectedSig)) return { valid: false };
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: number;
      scope?: string;
    };
    if (parsed.scope !== 'admin' || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return { valid: false };
    }
    return { valid: true, expiresAt: parsed.exp };
  } catch {
    return { valid: false };
  }
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const entry = loginAttempts.get(ip);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (entry.lockUntil > Date.now()) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.lockUntil - Date.now()) / 1000) };
  }
  if (entry.lockUntil > 0 && entry.lockUntil <= Date.now()) {
    loginAttempts.delete(ip);
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordLoginFailure(ip: string): number {
  const entry = loginAttempts.get(ip) || { count: 0, lockUntil: 0 };
  entry.count += 1;
  if (entry.count >= ADMIN_MAX_FAILS) {
    entry.lockUntil = Date.now() + ADMIN_LOCKOUT_MS;
    entry.count = 0;
  }
  loginAttempts.set(ip, entry);
  return entry.lockUntil > Date.now() ? Math.ceil((entry.lockUntil - Date.now()) / 1000) : 0;
}

async function fetchStoredAdminAuth(): Promise<AdminAuthDoc | null> {
  const db = getServerFirestore();
  const snap = await getDoc(doc(db, 'admin_auth', 'config'));
  if (!snap.exists()) return null;
  const data = snap.data() as Partial<AdminAuthDoc>;
  if (
    typeof data.passwordHash === 'string' &&
    typeof data.salt === 'string' &&
    typeof data.iterations === 'number' &&
    data.algorithm === 'pbkdf2-sha256'
  ) {
    return {
      passwordHash: data.passwordHash,
      salt: data.salt,
      iterations: data.iterations,
      algorithm: data.algorithm,
    };
  }
  return null;
}

async function verifyAdminPassword(candidate: string): Promise<{ ok: boolean; mode: 'env' | 'db' | 'unconfigured' }> {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass.length > 0) {
    return { ok: timingSafeUtf8Equal(candidate, envPass), mode: 'env' };
  }
  const stored = await fetchStoredAdminAuth();
  if (!stored) {
    return { ok: false, mode: 'unconfigured' };
  }
  const derived = hashPasswordPbkdf2(candidate, stored.salt, stored.iterations);
  return { ok: timingSafeHexEqual(derived, stored.passwordHash), mode: 'db' };
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/tts/status', (_req, res) => {
    res.json({ available: Boolean(audioAi) });
  });

  app.get('/api/admin/status', async (_req, res) => {
    const envConfigured = Boolean((process.env.ADMIN_PASSCODE || '').trim());
    if (envConfigured) {
      res.json({ configured: true, mode: 'env' });
      return;
    }
    try {
      const stored = await fetchStoredAdminAuth();
      res.json({ configured: Boolean(stored), mode: stored ? 'db' : 'unconfigured' });
    } catch (err) {
      console.error('[Admin status error]:', err);
      res.status(503).json({ error: 'Database status check fail ho gaya.' });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Bahut galat attempts ho gaye. ${rate.retryAfterSec}s baad dubara try karo.`,
        retryAfterSec: rate.retryAfterSec,
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password) {
      res.status(400).json({ error: 'Admin password enter karo.' });
      return;
    }

    try {
      const result = await verifyAdminPassword(password);
      if (result.mode === 'unconfigured') {
        res.status(409).json({
          error: 'Abhi admin password set nahi hai. Pehle setup complete karo.',
          needsSetup: true,
        });
        return;
      }
      if (!result.ok) {
        const lockSec = recordLoginFailure(ip);
        res.status(401).json({
          error:
            lockSec > 0
              ? `Galat password. Security ke liye ${lockSec}s lock kar diya gaya hai.`
              : 'Galat password. Dobara try karo.',
          retryAfterSec: lockSec,
        });
        return;
      }

      loginAttempts.delete(ip);
      const { token, expiresAt } = signAdminToken();
      res.json({ ok: true, token, expiresAt, mode: result.mode });
    } catch (err) {
      console.error('[Admin login error]:', err);
      res.status(502).json({ error: 'Password verify nahi ho paaya. Dubara try karo.' });
    }
  });

  app.post('/api/admin/setup', async (req, res) => {
    const envConfigured = Boolean((process.env.ADMIN_PASSCODE || '').trim());
    if (envConfigured) {
      res.status(403).json({ error: 'Admin passcode server secrets se managed hai.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 4 || password.length > 64) {
      res.status(400).json({ error: 'Password 4 se 64 characters ke beech hona chahiye.' });
      return;
    }

    try {
      const existing = await fetchStoredAdminAuth();
      if (existing) {
        res.status(409).json({ error: 'Admin password pehle se set ho chuka hai.' });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPasswordPbkdf2(password, salt, PBKDF2_ITERATIONS);
      const db = getServerFirestore();
      await setDoc(doc(db, 'admin_auth', 'config'), {
        passwordHash,
        salt,
        iterations: PBKDF2_ITERATIONS,
        algorithm: 'pbkdf2-sha256',
        updatedAt: serverTimestamp(),
      });
      const { token, expiresAt } = signAdminToken();
      res.status(201).json({ ok: true, token, expiresAt, mode: 'db' });
    } catch (err) {
      console.error('[Admin setup error]:', err);
      res.status(502).json({ error: 'Password save nahi ho paaya.' });
    }
  });

  app.post('/api/admin/verify', (req, res) => {
    const check = verifyAdminToken(req.headers.authorization);
    if (!check.valid) {
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true, expiresAt: check.expiresAt });
  });

  app.post('/api/admin/password', async (req, res) => {
    const check = verifyAdminToken(req.headers.authorization);
    if (!check.valid) {
      res.status(401).json({ error: 'Session expire ho gaya. Dubara password daalo.' });
      return;
    }

    if ((process.env.ADMIN_PASSCODE || '').trim()) {
      res.status(403).json({
        error: 'ADMIN_PASSCODE secret environment variable se set hai — wahan se update karo.',
      });
      return;
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
    if (!currentPassword || newPassword.length < 4 || newPassword.length > 64) {
      res.status(400).json({ error: 'Valid current aur naya password (4–64 chars) enter karo.' });
      return;
    }

    try {
      const verify = await verifyAdminPassword(currentPassword);
      if (!verify.ok) {
        res.status(401).json({ error: 'Current password galat hai.' });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPasswordPbkdf2(newPassword, salt, PBKDF2_ITERATIONS);
      const db = getServerFirestore();
      await setDoc(doc(db, 'admin_auth', 'config'), {
        passwordHash,
        salt,
        iterations: PBKDF2_ITERATIONS,
        algorithm: 'pbkdf2-sha256',
        updatedAt: serverTimestamp(),
      });
      const { token, expiresAt } = signAdminToken();
      res.json({ ok: true, token, expiresAt });
    } catch (err) {
      console.error('[Admin password change error]:', err);
      res.status(502).json({ error: 'Naya password save nahi ho paaya.' });
    }
  });

  app.post('/api/tts', async (req, res) => {
    if (!audioAi) {
      res.status(503).json({
        error: 'Voice service abhi configured nahi hai (GEMINI_API_KEY missing).',
      });
      return;
    }

    const text = sanitizeLine(req.body?.text, 900);
    const style =
      sanitizeLine(req.body?.style, 180) ||
      'Warm, heartfelt Indian storyteller speaking natural Hinglish, studio condenser clarity, calm emotional tone, steady natural pace';
    const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Charon';
    const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Charon';

    if (!text || text.length < 2) {
      res.status(400).json({ error: 'Speak karne ke liye valid text zaroori hai.' });
      return;
    }

    const cacheKey = crypto.createHash('sha256').update(`${voice}|${style}|${text}`).digest('hex');
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      // Refresh LRU ordering
      cacheSet(cacheKey, cached);
      res.json({ audioBase64: cached.data, mimeType: cached.mimeType, cached: true });
      return;
    }

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ voice }],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'Voice audio generate nahi ho paaya. Dubara try karo.' });
        return;
      }

      const entry = {
        data: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      };
      cacheSet(cacheKey, entry);

      res.json({ audioBase64: entry.data, mimeType: entry.mimeType, cached: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TTS generation failed';
      console.error('[TTS error]:', msg);
      const status = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
        ? 429
        : msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')
          ? 403
          : 502;
      res.status(status).json({
        error:
          status === 429
            ? 'Voice quota abhi busy hai — thodi der mein dubara try karo.'
            : 'Professional voice abhi load nahi ho paayi. Please thodi der mein try karo.',
      });
    }
  });

  if (!isProd) {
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
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
