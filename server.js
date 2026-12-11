// Server perantara (proxy) MAGMA API.
// Kredensial hanya dibaca dari .env dan tidak pernah dikirim ke browser.

const fs = require('fs');
const path = require('path');
const express = require('express');
require('dotenv').config({ quiet: true });

// ---------- Konfigurasi ----------

const PORT = Number(process.env.PORT) || 3000;
const BASE_URL = (process.env.MAGMA_API_BASE_URL || 'https://vsi.esdm.go.id/data/api/v2').replace(/\/+$/, '');
const APP_ID = process.env.MAGMA_APP_ID || '';
const SECRET_KEY = process.env.MAGMA_SECRET_KEY || '';

// Endpoint sesuai docs/api-magma.md (MAGMA Open API v2).
const LOGIN_URL = 'https://vsi.esdm.go.id/data/api/login/stakeholder';
const VOLCANO_PATH = '/volcano/list/status';
const EARTHQUAKE_PATH = '/earthquake-tsunami/latest';

const MIN_REFRESH_MS = 3000; // batas minimal aturan hackathon
const REFRESH_MS = Math.max(MIN_REFRESH_MS, Number(process.env.CACHE_REFRESH_MS) || 2 * 60 * 1000);
const LOGIN_MIN_GAP_MS = 60 * 60 * 1000; // login maksimal 1x per jam
const REQUEST_TIMEOUT_MS = 15000;

const TOKEN_CACHE_FILE = path.join(__dirname, '.token-cache.json');

const SOURCE = 'MAGMA Indonesia, PVMBG';
const DISCLAIMER = 'Aplikasi ini bukan kanal peringatan resmi PVMBG.';

if (!APP_ID || !SECRET_KEY) {
  console.warn('[config] MAGMA_APP_ID atau MAGMA_SECRET_KEY belum diisi di .env. Data MAGMA tidak bisa diambil.');
}

// ---------- Token (disimpan ke file agar bertahan saat restart) ----------

// { token, expiresAt, lastLoginAt } — waktu dalam milidetik epoch.
let tokenState = readTokenCache();

function readTokenCache() {
  try {
    const parsed = JSON.parse(fs.readFileSync(TOKEN_CACHE_FILE, 'utf8'));
    return {
      token: typeof parsed.token === 'string' ? parsed.token : null,
      expiresAt: Number(parsed.expiresAt) || 0,
      lastLoginAt: Number(parsed.lastLoginAt) || 0,
    };
  } catch {
    return { token: null, expiresAt: 0, lastLoginAt: 0 };
  }
}

function writeTokenCache() {
  try {
    fs.writeFileSync(TOKEN_CACHE_FILE, JSON.stringify(tokenState, null, 2), { mode: 0o600 });
  } catch (err) {
    console.error('[token] Gagal menyimpan .token-cache.json:', err.message);
  }
}

// Token kedaluwarsa pada expired_at (00:00 UTC hari berikutnya menurut dokumentasi).
// Jika expired_at tidak menyebut zona waktu, dianggap UTC. Jika tidak terbaca, pakai 00:00 UTC berikutnya.
function parseExpiredAt(value, now) {
  if (typeof value === 'string' && value.trim()) {
    let text = value.trim().replace(' ', 'T');
    if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(text)) text += 'Z';
    const at = Date.parse(text);
    if (!Number.isNaN(at) && at > now) return at;
  }
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return next.getTime();
}

async function login() {
  const now = Date.now();
  const waitMs = tokenState.lastLoginAt + LOGIN_MIN_GAP_MS - now;
  if (waitMs > 0) {
    throw new Error(`Login ke MAGMA dibatasi 1x per jam. Coba lagi dalam ${Math.ceil(waitMs / 60000)} menit.`);
  }
  if (!APP_ID || !SECRET_KEY) {
    throw new Error('Kredensial MAGMA belum diatur di server.');
  }

  // Catat percobaan sebelum request, supaya login gagal pun tetap terhitung dalam batas 1x/jam.
  tokenState.lastLoginAt = now;
  writeTokenCache();

  // Kredensial dikirim sebagai query parameter sesuai dokumentasi. URL ini tidak pernah dicatat ke log.
  const url = `${LOGIN_URL}?${new URLSearchParams({ app_id: APP_ID, secret_key: SECRET_KEY })}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (res.status === 429) throw new Error('Login MAGMA ditolak karena melebihi batas 1x per jam (HTTP 429).');
  if (!res.ok) throw new Error(`Login MAGMA gagal (HTTP ${res.status}).`);

  const body = await res.json();
  if (typeof body.token !== 'string' || !body.token) throw new Error('Respons login MAGMA tidak berisi token.');

  tokenState = { token: body.token, expiresAt: parseExpiredAt(body.expired_at, now), lastLoginAt: now };
  writeTokenCache();
  console.log('[token] Login berhasil, token berlaku sampai', new Date(tokenState.expiresAt).toISOString());
  return tokenState.token;
}

let loginInFlight = null;

async function getToken() {
  // Token dari .token-cache.json dipakai terus sampai expired_at (dikurangi 1 menit sebagai jeda aman).
  if (tokenState.token && tokenState.expiresAt - 60000 > Date.now()) return tokenState.token;
  if (!loginInFlight) loginInFlight = login().finally(() => { loginInFlight = null; });
  return loginInFlight;
}

// ---------- Pengambilan data MAGMA ----------

async function magmaGet(apiPath) {
  const token = await getToken();
  const res = await fetch(BASE_URL + apiPath, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (res.status === 401) {
    // Token ditolak: buang token. Login ulang tetap tunduk pada batas 1x/jam.
    tokenState.token = null;
    tokenState.expiresAt = 0;
    writeTokenCache();
    throw new Error('Token MAGMA ditolak (HTTP 401).');
  }
  if (!res.ok) throw new Error(`MAGMA merespons HTTP ${res.status} untuk ${apiPath}.`);
  return res.json();
}

// ---------- In-memory cache ----------

const cache = {
  volcanoes: { items: null, updatedAt: null, error: null },
  earthquakes: { items: null, updatedAt: null, error: null },
  lastAttemptAt: 0,
};
let refreshInFlight = null;

// Ambil bagian data dari respons MAGMA tanpa mengubah isinya.
// Gunung api: { url, latest: [{ level, status, jumlah, daftar_gunungapi }] }
// Gempa: { data: { id, judul, magnitude, kedalaman, ... } }
function pickVolcano(body) {
  if (!body || !Array.isArray(body.latest)) throw new Error('Format respons status gunung api tidak dikenali.');
  return body.latest;
}

function pickEarthquake(body) {
  if (!body || !body.data || typeof body.data !== 'object') throw new Error('Format respons gempa tidak dikenali.');
  return body.data;
}

async function refreshCache() {
  cache.lastAttemptAt = Date.now();
  const [volc, quake] = await Promise.allSettled([
    magmaGet(VOLCANO_PATH).then(pickVolcano),
    magmaGet(EARTHQUAKE_PATH).then(pickEarthquake),
  ]);
  const now = new Date().toISOString();

  // Data lama tetap disimpan jika pembaruan gagal; error dicatat terpisah.
  for (const [key, result] of [['volcanoes', volc], ['earthquakes', quake]]) {
    if (result.status === 'fulfilled') {
      cache[key] = { items: result.value, updatedAt: now, error: null };
    } else {
      cache[key].error = result.reason.message;
      console.error(`[cache] Gagal memperbarui ${key}:`, result.reason.message);
    }
  }
}

function ensureFresh() {
  const stale = Date.now() - cache.lastAttemptAt >= REFRESH_MS;
  if (stale && !refreshInFlight) {
    refreshInFlight = refreshCache().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

// ---------- Express ----------

const app = express();
app.disable('x-powered-by');

const VALID_TYPES = ['all', 'volcano', 'earthquake'];

app.get('/api/disasters', async (req, res) => {
  const type = req.query.type === undefined ? 'all' : req.query.type;
  if (typeof type !== 'string' || !VALID_TYPES.includes(type)) {
    return res.status(400).json({ error: `Parameter type harus salah satu dari: ${VALID_TYPES.join(', ')}.` });
  }

  const pending = ensureFresh();
  // Saat cache masih kosong (awal server jalan), tunggu pengambilan pertama selesai.
  if (pending && !cache.volcanoes.items && !cache.earthquakes.items) await pending;

  const body = {
    source: SOURCE,
    disclaimer: DISCLAIMER,
    refreshIntervalSeconds: REFRESH_MS / 1000,
  };
  if (type !== 'earthquake') body.volcanoes = cache.volcanoes;
  if (type !== 'volcano') body.earthquakes = cache.earthquakes;

  const hasData = (body.volcanoes && body.volcanoes.items) || (body.earthquakes && body.earthquakes.items);
  if (!hasData) {
    body.error = 'Data MAGMA belum tersedia. Server sedang mencoba mengambil ulang.';
    return res.status(503).json(body);
  }
  res.json(body);
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));

app.use('/three', express.static(path.join(__dirname, 'node_modules', 'three', 'build')));
app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  console.error('[server]', err);
  res.status(500).json({ error: 'Terjadi kesalahan di server.' });
});

app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT} (refresh cache tiap ${REFRESH_MS / 1000} detik)`);
});
