// Utilitas kecil yang dipakai bersama: pembuat elemen aman dan format waktu.

// Membuat elemen dengan teks aman (textContent). Data dari API tidak pernah masuk innerHTML.
export function el(tag, props, children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null) continue;
      if (key === 'text') node.textContent = value;
      else if (key === 'class') node.className = value;
      else node.setAttribute(key, value);
    }
  }
  for (const child of [].concat(children ?? [])) {
    if (child == null) continue;
    node.append(child instanceof Node ? child : String(child));
  }
  return node;
}

// Deskripsi & rekomendasi MAGMA berupa HTML. Diubah ke teks polos per paragraf
// lewat DOMParser (dokumen inert: skrip tidak dijalankan, gambar tidak dimuat).
export function htmlToParagraphs(html) {
  if (typeof html !== 'string' || !html.trim()) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = doc.body.querySelectorAll('p, li');
  const texts = blocks.length ? [...blocks].map((b) => b.textContent) : [doc.body.textContent];
  return texts.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const dateFmt = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta',
});

export function formatWib(ms) {
  return `${dateFmt.format(new Date(ms))} WIB`;
}

export function timeAgo(ms) {
  const minutes = Math.round((Date.now() - ms) / 60000);
  if (minutes < 1) return 'baru saja';
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return `${Math.round(hours / 24)} hari lalu`;
}

export function cacheTimeText(updatedAt) {
  const ms = Date.parse(updatedAt);
  if (Number.isNaN(ms)) return 'belum pernah berhasil';
  return `${formatWib(ms)} (${timeAgo(ms)})`;
}

// "2026-11-22 14:54:39" + "WIB" -> epoch ms. Zona waktu lain tidak ditebak.
const ZONE_OFFSET = { WIB: '+07:00', WITA: '+08:00', WIT: '+09:00' };

export function quakeTimeMs(quake) {
  const offset = ZONE_OFFSET[String(quake.time_zone || '').toUpperCase()];
  if (!offset || typeof quake.local_datetime !== 'string') return NaN;
  return Date.parse(quake.local_datetime.trim().replace(' ', 'T') + offset);
}

// ---------- Membaca bagian respons /api/disasters ----------

// volcanoes.items: [{ level, status, jumlah, daftar_gunungapi }], diurutkan dari level tertinggi.
export function volcanoGroups(data) {
  const items = data && data.volcanoes && data.volcanoes.items;
  if (!Array.isArray(items)) return [];
  return items
    .map((g) => ({
      level: Number(g.level),
      status: String(g.status || ''),
      jumlah: Number(g.jumlah) || 0,
      names: Array.isArray(g.daftar_gunungapi) ? g.daftar_gunungapi.map(String) : [],
    }))
    .sort((a, b) => b.level - a.level);
}

// earthquakes.items adalah SATU objek kejadian, bukan array.
export function quakeItem(data) {
  const e = data && data.earthquakes;
  const q = e && e.items;
  return q && typeof q === 'object' && !Array.isArray(q) ? q : null;
}
