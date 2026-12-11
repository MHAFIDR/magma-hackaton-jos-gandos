// Siaga Warga: status resmi ringkas + simulasi latihan 3 tahap dengan animasi.
// Semua data berasal dari proxy /api/disasters (server.js). Klien tidak pernah
// menghubungi API MAGMA langsung dan tidak menyimpan kredensial apa pun.

import {
  el, htmlToParagraphs, formatWib, cacheTimeText, quakeTimeMs, volcanoGroups, quakeItem,
} from './util.js';
import {
  LEVEL_GUIDE, magnitudeMeaning, depthMeaning, tsunamiMeaning, buildScenario,
} from './content.js';

const API_URL = '/api/disasters?type=all';
const MIN_POLL_SECONDS = 60;
const MAX_SCORE = 6;

const $ = (id) => document.getElementById(id);
const ui = {
  chips: $('status-chips'),
  openData: $('open-data'),
  select: $('scenario-select'),
  stepLabel: $('step-label'),
  progress: $('progress'),
  viewQuestion: $('view-question'),
  ref: $('scenario-ref'),
  note: $('scenario-note'),
  situation: $('situation'),
  question: $('question'),
  canvasWrap: $('canvas-wrap'),
  stage: $('stage'),
  feedback: $('feedback'),
  verdict: $('verdict'),
  feedbackText: $('feedback-text'),
  nextBtn: $('next-btn'),
  viewFinal: $('view-final'),
  finalScore: $('final-score'),
  finalNote: $('final-note'),
  recap: $('recap'),
  restartBtn: $('restart-btn'),
  choices: $('choices'),
  answersTitle: $('answers-title'),
  answersSub: $('answers-sub'),
  cacheTime: $('cache-time'),
  dialog: $('data-dialog'),
  levelTabs: $('level-tabs'),
  volcanoList: $('volcano-list'),
  quakeOfficial: $('quake-official'),
  levelMeaning: $('level-meaning'),
  quakeMeaning: $('quake-meaning'),
  dialogCache: $('dialog-cache'),
};

const state = {
  data: null,
  error: null,
  options: [],        // [{ value, label, option }]
  selected: null,     // value opsi skenario aktif
  scenario: null,
  nodeId: null,
  answers: [],        // [{ step, choice }]
  level: null,        // filter level di dialog
};

const VERDICT = {
  2: { cls: 'ok', label: 'Tepat' },
  1: { cls: 'mid', label: 'Kurang tepat' },
  0: { cls: 'bad', label: 'Berbahaya' },
};

// ---------- Ringkasan status di bilah atas ----------

// Ringkasan maksimal 3 baris; teks panjang dipotong dengan elipsis (judul berisi teks penuh).
const MAX_STATUS_LINES = 3;

function chip(dotClass, text, extraClass) {
  return el('li', { class: `line ${extraClass || ''}`.trim(), title: text }, [
    dotClass ? el('span', { class: `dot ${dotClass}`, 'aria-hidden': 'true' }) : null,
    el('span', { class: 'line-text', text }),
  ]);
}

function renderStatus() {
  const items = [];
  const data = state.data;

  if (!data) {
    items.push(chip(null, state.error || 'Memuat status…', state.error ? 'line-error' : 'line-muted'));
    ui.chips.replaceChildren(...items);
    return;
  }

  const groups = volcanoGroups(data);
  if (data.volcanoes && data.volcanoes.error && !groups.length) {
    items.push(chip(null, `Gunung api: ${data.volcanoes.error}`, 'line-error'));
  }
  // Level IV dan III ditampilkan dengan nama gunung; Level II cukup jumlahnya.
  for (const g of groups) {
    if (g.level >= 3 && g.jumlah > 0) {
      items.push(chip(`lvl-${g.level}`, `${g.status}: ${g.names.join(', ')}`));
    } else if (g.level === 2 && g.jumlah > 0) {
      items.push(chip('lvl-2', `${g.status}: ${g.jumlah} gunung`));
    }
  }

  const q = quakeItem(data);
  if (q) {
    const ms = quakeTimeMs(q);
    const parts = [
      Number.isFinite(Number(q.magnitude)) ? `Gempa M${q.magnitude}` : 'Gempa terbaru',
      q.kota_terdekat || q.lokasi,
      Number.isNaN(ms) ? `${q.local_datetime || ''} ${q.time_zone || ''}`.trim() : formatWib(ms),
    ].filter(Boolean);
    items.push(chip('quake', parts.join(' · ')));
  } else if (data.earthquakes && data.earthquakes.error) {
    items.push(chip(null, `Gempa: ${data.earthquakes.error}`, 'line-error'));
  }

  if (!items.length) items.push(chip(null, 'Data status belum tersedia.', 'line-muted'));
  ui.chips.replaceChildren(...items.slice(0, MAX_STATUS_LINES));
}

function renderCacheTime() {
  const data = state.data;
  let text;
  if (!data) {
    text = state.error ? 'Pembaruan cache: gagal dimuat' : 'Pembaruan cache: memuat…';
  } else {
    text = `Pembaruan cache: gunung api ${cacheTimeText(data.volcanoes && data.volcanoes.updatedAt)}`
      + ` · gempa ${cacheTimeText(data.earthquakes && data.earthquakes.updatedAt)}`;
  }
  ui.cacheTime.textContent = text;
  ui.dialogCache.textContent = text;
}

// ---------- Pilihan skenario ----------

function buildOptions() {
  const opts = [];
  const data = state.data;
  if (data) {
    for (const g of volcanoGroups(data)) {
      if (g.level < 3) continue;
      for (const name of g.names) {
        opts.push({
          value: `v:${name}`,
          label: `${name} (${g.status})`,
          option: { type: 'volcano', name, status: g.status },
        });
      }
    }
    const q = quakeItem(data);
    if (q) {
      const m = Number.isFinite(Number(q.magnitude)) ? `M${q.magnitude} ` : '';
      opts.push({
        value: `q:${q.id || q.local_datetime || 'terbaru'}`,
        label: `Gempa ${m}${q.lokasi || ''}`.trim(),
        option: { type: 'earthquake', quake: q },
      });
    }
  }
  if (!opts.some((o) => o.option.type === 'volcano')) {
    // Tidak ada gunung Level III/IV, atau data gagal dimuat: latihan umum tanpa nama gunung.
    opts.unshift({
      value: 'v:umum',
      label: 'Gunung api (latihan umum)',
      option: {
        type: 'volcano',
        name: 'gunung api di dekat rumah Anda',
        status: data ? 'lihat panel Data Resmi' : 'tidak tersedia karena data MAGMA gagal dimuat',
      },
    });
  }
  return opts;
}

function renderOptions() {
  const opts = buildOptions();
  const same = opts.length === state.options.length
    && opts.every((o, i) => o.value === state.options[i].value && o.label === state.options[i].label);
  if (same) return;

  state.options = opts;
  ui.select.replaceChildren(...opts.map((o) => el('option', { value: o.value, text: o.label })));
  ui.select.disabled = false;

  const keep = opts.find((o) => o.value === state.selected);
  if (keep) {
    ui.select.value = keep.value;
    return; // Latihan yang sedang berjalan tidak direset oleh polling.
  }
  ui.select.value = opts[0].value;
  startScenario(opts[0].value);
}

// ---------- Simulasi ----------

function startScenario(value) {
  const entry = state.options.find((o) => o.value === value) || state.options[0];
  if (!entry) return;
  state.selected = entry.value;
  state.scenario = buildScenario(entry.option);
  state.nodeId = state.scenario.start;
  state.answers = [];
  showQuestion();
}

// Stepper alur per soal: 1 Kenali situasi -> 2 Ambil tindakan -> 3 Evaluasi.
// phase 1..3 = langkah aktif, 4 = semua selesai.
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SITUATION_SECONDS = 1.7;
let phaseTimer = 0;
let feedbackTimer = 0;
const MOBILE = window.matchMedia('(max-width: 860px)');

function setPhase(phase) {
  clearTimeout(phaseTimer);
  [...ui.progress.children].forEach((li, i) => {
    const n = i + 1;
    li.className = n < phase ? 'done' : n === phase ? 'now' : '';
    if (n === phase) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
}

function showView(name) {
  clearTimeout(feedbackTimer);
  ui.feedback.hidden = true;
  ui.viewQuestion.classList.remove('out');
  ui.viewQuestion.hidden = name !== 'question';
  ui.viewFinal.hidden = name !== 'final';
}

// Panel soal menutup sebagian kanvas (kanan di desktop, bawah di ponsel).
// Kamera digeser agar tokoh tetap terlihat di area yang terbuka.
function framePanel() {
  if (!stage) return;
  const panel = ui.viewQuestion;
  if (panel.hidden || panel.classList.contains('out')) {
    stage.frame(0, 0);
    return;
  }
  const box = ui.stage.getBoundingClientRect();
  if (!box.width || !box.height) return;
  if (MOBILE.matches) stage.frame(0, (panel.offsetHeight + 8) / box.height);
  else stage.frame((panel.offsetWidth + 12) / box.width, 0);
}

function showQuestion() {
  const node = state.scenario.nodes[state.nodeId];
  showView('question');
  ui.ref.textContent = state.scenario.ref;
  ui.note.textContent = state.scenario.note;
  ui.stepLabel.textContent = `Soal ${node.step} dari 3 · ${state.scenario.title}`;
  ui.situation.textContent = node.situation;
  ui.question.textContent = node.question;
  ui.answersTitle.textContent = 'Pilihan jawaban';
  ui.answersSub.textContent = 'Pilih satu tindakan yang paling tepat.';
  ui.viewQuestion.scrollTop = 0;

  const keys = ['A', 'B', 'C', 'D'];
  ui.choices.replaceChildren(...node.choices.map((choice, i) => {
    const btn = el('button', {
      type: 'button', class: 'choice', role: 'radio', 'aria-checked': 'false',
    }, [
      el('span', { class: 'radio', 'aria-hidden': 'true' }),
      el('span', { class: 'key', 'aria-hidden': 'true', text: keys[i] }),
      el('span', { class: 'choice-text', text: choice.text }),
      el('span', { class: 'choice-note' }),
    ]);
    btn.addEventListener('click', () => answer(i));
    return btn;
  }));

  // Tahap 1 selama animasi pembuka, lalu tahap 2 saat warga diminta bertindak.
  setPhase(1);
  if (REDUCED_MOTION) setPhase(2);
  else phaseTimer = setTimeout(() => setPhase(2), SITUATION_SECONDS * 1000);

  if (stage) {
    framePanel();
    stage.situation(node.scene);
  }
}

// Kalimat umpan balik di content.js diawali label vonis; label itu sudah tampil terpisah.
function stripVerdict(text) {
  return String(text).replace(/^(Tepat|Kurang tepat|Berbahaya)\.\s*/, '');
}

let stage = null;     // null = belum siap atau WebGL tidak tersedia

// Kanvas dibuat sekali saat halaman dimuat agar animasi situasi langsung tampil.
function initStage() {
  import('./scene.js')
    .then((m) => m.createStage(ui.canvasWrap))
    .catch(() => null)
    .then((s) => {
      stage = s;
      if (!s) {
        ui.canvasWrap.replaceChildren(el('p', {
          class: 'no-webgl',
          text: 'Animasi tidak bisa ditampilkan di perangkat ini. Soal dan umpan balik tetap tersedia.',
        }));
        return;
      }
      // Putar ulang keadaan saat ini bila soal sudah tampil sebelum kanvas siap.
      const node = state.scenario && state.nodeId && state.scenario.nodes[state.nodeId];
      const last = state.answers[state.answers.length - 1];
      if (!node || !ui.viewFinal.hidden) return;
      if (last && last.step === node.step) {
        s.outcome(last.choice.anim, last.choice.score);
      } else {
        framePanel();
        s.situation(node.scene);
      }
    });
}

function answer(index) {
  const node = state.scenario.nodes[state.nodeId];
  const choice = node.choices[index];
  if (!choice || ui.choices.children[index].disabled) return;
  state.answers.push({ step: node.step, choice });

  const best = Math.max(...node.choices.map((c) => c.score));
  const v = VERDICT[choice.score] || VERDICT[1];
  [...ui.choices.children].forEach((btn, i) => {
    btn.disabled = true;
    const c = node.choices[i];
    const note = btn.querySelector('.choice-note');
    btn.setAttribute('aria-checked', String(i === index));
    if (i === index) {
      btn.classList.add('picked', v.cls);
      note.textContent = `Pilihan Anda · ${v.label}`;
    } else if (c.score === best) {
      btn.classList.add('best');
      note.textContent = 'Pilihan terbaik';
    } else {
      btn.classList.add('dim');
    }
  });

  ui.answersTitle.textContent = 'Jawaban Anda';
  ui.answersSub.textContent = 'Perhatikan animasi lanjutan, lalu baca umpan baliknya.';
  setPhase(3);
  ui.feedback.className = `feedback ${v.cls}`;
  ui.verdict.textContent = `${v.label} · +${choice.score} poin`;
  ui.feedbackText.textContent = stripVerdict(choice.feedback);
  ui.nextBtn.textContent = choice.next ? `Lanjut Tahap ${node.step + 1}` : 'Lihat Skor Akhir';

  // Panel soal keluar ke kanan; adegan hasil berjalan di seluruh lebar kanvas.
  ui.viewQuestion.classList.add('out');
  const seconds = stage ? stage.outcome(choice.anim, choice.score) : 0;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(showFeedback, seconds * 1000);
}

// Bilah umpan balik muncul setelah adegan hasil selesai.
function showFeedback() {
  ui.feedback.hidden = false;
  ui.nextBtn.focus({ preventScroll: true });
}

function next() {
  const last = state.answers[state.answers.length - 1];
  if (!last) return;
  if (last.choice.next) {
    state.nodeId = last.choice.next;
    showQuestion();
  } else {
    showFinal();
  }
}

function showFinal() {
  const total = state.answers.reduce((sum, a) => sum + a.choice.score, 0);
  showView('final');
  setPhase(4);
  ui.finalScore.textContent = String(total);
  ui.finalNote.textContent = total === MAX_SCORE
    ? 'Semua keputusan Anda tepat. Bagikan latihan ini ke keluarga di rumah.'
    : total >= 4
      ? 'Sebagian besar keputusan Anda sudah aman. Ulangi untuk mencoba jalur lain.'
      : 'Beberapa keputusan masih berisiko. Ulangi latihan dan baca umpan balik tiap tahap.';
  ui.recap.replaceChildren(...state.answers.map((a) => {
    const v = VERDICT[a.choice.score] || VERDICT[1];
    return el('li', null, [
      el('span', { class: `pts ${v.cls}`, text: `${a.choice.score}/2` }),
      el('span', { text: `Tahap ${a.step}: ${a.choice.text}` }),
    ]);
  }));
  ui.answersTitle.textContent = 'Pilihan jawaban';
  ui.answersSub.textContent = 'Latihan selesai.';
  if (stage) stage.frame(0, 0);
  ui.choices.replaceChildren(el('p', {
    class: 'choices-empty',
    text: 'Latihan selesai. Pilih skenario lain di bilah atas atau ulangi latihan.',
  }));
  ui.restartBtn.focus({ preventScroll: true });
}

// ---------- Dialog: data resmi vs arti bahasa awam ----------

function renderDialog() {
  const data = state.data;
  const groups = volcanoGroups(data);

  if (!groups.length) {
    ui.levelTabs.replaceChildren();
    const msg = (data && data.volcanoes && data.volcanoes.error) || state.error || 'Data gunung api belum tersedia.';
    ui.volcanoList.replaceChildren(el('li', { class: 'empty error-text', text: msg }));
    ui.levelMeaning.replaceChildren();
  } else {
    if (!groups.some((g) => g.level === state.level)) {
      state.level = (groups.find((g) => g.jumlah > 0 && g.level >= 3) || groups[0]).level;
    }
    ui.levelTabs.replaceChildren(...groups.map((g) => {
      const tab = el('button', {
        type: 'button',
        class: 'level-tab',
        role: 'tab',
        'aria-selected': String(g.level === state.level),
      }, [
        el('span', { class: `dot lvl-${g.level}`, 'aria-hidden': 'true' }),
        `${g.status} (${g.jumlah})`,
      ]);
      tab.addEventListener('click', () => { state.level = g.level; renderDialog(); });
      return tab;
    }));

    const g = groups.find((x) => x.level === state.level);
    ui.volcanoList.replaceChildren(...(g.names.length
      ? g.names.map((n) => el('li', { text: n }))
      : [el('li', { class: 'empty', text: 'Tidak ada gunung api pada level ini.' })]));

    const guide = LEVEL_GUIDE[g.level];
    ui.levelMeaning.replaceChildren(...(guide ? [
      el('p', { class: 'block-title', text: `${g.status}: artinya bagi warga` }),
      el('p', { class: 'meaning', text: guide.meaning }),
      el('ul', { class: 'actions' }, guide.actions.map((a) => el('li', { text: a }))),
    ] : []));
  }

  const q = quakeItem(data);
  if (!q) {
    const msg = (data && data.earthquakes && data.earthquakes.error) || 'Data gempa belum tersedia.';
    ui.quakeOfficial.replaceChildren(el('p', { class: 'block-title', text: 'Gempa terbaru' }), el('p', { class: 'error-text', text: msg }));
    ui.quakeMeaning.replaceChildren();
    return;
  }

  const ms = quakeTimeMs(q);
  const rows = [
    ['Waktu', Number.isNaN(ms) ? `${q.local_datetime || '-'} ${q.time_zone || ''}`.trim() : formatWib(ms)],
    ['Magnitudo', q.magnitude],
    ['Kedalaman', q.kedalaman != null ? `${q.kedalaman} km` : null],
    ['Lokasi', q.lokasi],
    ['Kota terdekat', q.kota_terdekat],
    ['Berpotensi tsunami', q.berpotensi_tsunami === true ? 'Ya' : q.berpotensi_tsunami === false ? 'Tidak' : null],
  ].filter(([, v]) => v != null && v !== '');
  const recs = htmlToParagraphs(q.rekomendasi);

  ui.quakeOfficial.replaceChildren(
    el('p', { class: 'block-title', text: q.judul || 'Gempa terbaru' }),
    el('dl', { class: 'kv' }, rows.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: String(v) })])),
    recs.length ? el('p', { class: 'block-title', text: 'Rekomendasi resmi' }) : null,
    recs.length ? el('ul', { class: 'official-text' }, recs.map((t) => el('li', { text: t }))) : null,
  );

  ui.quakeMeaning.replaceChildren(
    el('p', { class: 'block-title', text: 'Gempa terbaru: artinya bagi warga' }),
    el('ul', { class: 'actions' }, [
      magnitudeMeaning(Number(q.magnitude)),
      depthMeaning(Number(q.kedalaman)),
      tsunamiMeaning(q.berpotensi_tsunami),
    ].map((t) => el('li', { text: t }))),
  );
}

// ---------- Pengambilan data ----------

let pollTimer = 0;

async function load() {
  clearTimeout(pollTimer);
  let nextSeconds = MIN_POLL_SECONDS;
  try {
    const res = await fetch(API_URL, { headers: { Accept: 'application/json' } });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || body.error) {
      throw new Error((body && body.error) || `Server membalas status ${res.status}.`);
    }
    state.data = body;
    state.error = null;
    nextSeconds = Math.max(MIN_POLL_SECONDS, Number(body.refreshIntervalSeconds) || 0);
  } catch (err) {
    // Data lama tetap ditampilkan bila ada; pesan galat hanya muncul bila belum pernah berhasil.
    state.error = err instanceof TypeError
      ? 'Server aplikasi tidak bisa dihubungi. Coba muat ulang halaman.'
      : `Data MAGMA belum tersedia: ${err.message}`;
  }
  renderStatus();
  renderCacheTime();
  renderOptions();
  if (ui.dialog.open) renderDialog();
  pollTimer = setTimeout(load, nextSeconds * 1000);
}

// ---------- Event ----------

ui.select.addEventListener('change', () => startScenario(ui.select.value));
ui.nextBtn.addEventListener('click', next);
ui.restartBtn.addEventListener('click', () => startScenario(state.selected));
ui.openData.addEventListener('click', () => {
  renderDialog();
  ui.dialog.showModal();
});
ui.dialog.addEventListener('click', (e) => {
  if (e.target === ui.dialog || e.target.closest('[data-close]')) ui.dialog.close();
});
document.addEventListener('keydown', (e) => {
  if (ui.dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target instanceof HTMLSelectElement) return;
  const i = ['a', 'b', 'c'].indexOf(e.key.toLowerCase());
  if (i < 0 || ui.viewQuestion.hidden || ui.viewQuestion.classList.contains('out')) return;
  const btn = ui.choices.children[i];
  if (btn && !btn.disabled) btn.click();
});

// Teks "x menit lalu" di footer tetap segar tanpa memanggil server.
setInterval(renderCacheTime, 30000);

// Ukuran panel berubah saat jendela diubah atau teks soal berganti.
new ResizeObserver(framePanel).observe(ui.viewQuestion);
new ResizeObserver(framePanel).observe(ui.stage);

initStage();
load();
