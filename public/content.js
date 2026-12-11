// Teks buatan tim: penerjemah bahasa awam dan skenario simulasi latihan.
// Tidak ada isi di file ini yang merupakan data resmi MAGMA/PVMBG.

// ---------- Penerjemah bahasa awam ----------
// Penjelasan umum tiap level. Tidak menggantikan rekomendasi resmi PVMBG untuk gunung tertentu.

export const LEVEL_GUIDE = {
  1: {
    meaning: 'Aktivitas gunung berada di tingkat dasarnya. Tidak ada tanda peningkatan yang berarti.',
    actions: [
      'Beraktivitas seperti biasa.',
      'Gas beracun tetap bisa muncul di sekitar kawah. Ikuti rambu pengelola sebelum mendaki.',
      'Kenali jalur evakuasi desa Anda selagi situasi tenang.',
    ],
  },
  2: {
    meaning: 'Aktivitas di atas normal, misalnya gempa vulkanik atau hembusan gas bertambah. Erupsi kecil bisa terjadi.',
    actions: [
      'Jangan masuk zona larangan di sekitar kawah. Jaraknya berbeda tiap gunung dan diumumkan PVMBG.',
      'Warga di luar zona larangan tetap bisa beraktivitas normal.',
      'Siapkan tas siaga: masker, senter, obat rutin, dokumen penting, air minum.',
    ],
  },
  3: {
    meaning: 'Aktivitas meningkat tajam dan erupsi bisa terjadi. Zona bahaya biasanya diperluas.',
    actions: [
      'Patuhi radius dan sektor bahaya yang diumumkan PVMBG dan BPBD untuk gunung ini.',
      'Jika rumah dekat zona bahaya: isi bensin kendaraan, taruh tas siaga di dekat pintu.',
      'Jauhi sungai yang berhulu di puncak. Lahar bisa datang saat hujan di puncak, walau desa Anda cerah.',
      'Siapkan masker dan kacamata untuk hujan abu.',
    ],
  },
  4: {
    meaning: 'Erupsi sedang berlangsung atau segera terjadi dan dapat membahayakan permukiman.',
    actions: [
      'Warga di zona bahaya wajib mengungsi sesuai perintah BPBD. Jangan menunggu melihat erupsi.',
      'Jangan kembali mengambil barang atau ternak sebelum diizinkan petugas.',
      'Di luar zona bahaya: pakai masker saat hujan abu, tutup tandon air, bersihkan abu dari atap.',
    ],
  },
};

export function magnitudeMeaning(m) {
  if (!Number.isFinite(m)) return 'Magnitudo belum tersedia.';
  if (m < 3) return 'Gempa kecil. Umumnya tidak terasa, atau hanya terasa samar di dekat pusat gempa.';
  if (m < 4) return 'Gempa ringan. Di dekat pusat gempa terasa seperti truk besar lewat. Kerusakan jarang terjadi.';
  if (m < 5) return 'Gempa sedang. Di sekitar pusat gempa jendela bergetar dan benda gantung bergoyang. Bangunan rapuh bisa retak ringan.';
  if (m < 6) return 'Gempa cukup kuat. Di dekat pusat gempa bisa merusak bangunan yang tidak tahan gempa: dinding retak, plester runtuh.';
  if (m < 7) return 'Gempa kuat. Dapat merusak bangunan hingga puluhan kilometer dari pusat gempa, terutama bila dangkal.';
  return 'Gempa besar. Dapat merusak hingga ratusan kilometer dan diikuti banyak gempa susulan.';
}

export function depthMeaning(km) {
  if (!Number.isFinite(km)) return 'Kedalaman belum tersedia.';
  if (km < 70) return `Gempa dangkal (${km} km, kurang dari 70 km). Guncangan di permukaan dekat pusat gempa lebih kuat dibanding gempa dalam dengan magnitudo sama.`;
  if (km <= 300) return `Gempa menengah (${km} km). Guncangan menyebar lebih luas tetapi lebih lemah di permukaan dibanding gempa dangkal.`;
  return `Gempa dalam (${km} km, lebih dari 300 km). Guncangan di permukaan umumnya lemah walau magnitudonya besar.`;
}

export function tsunamiMeaning(value) {
  if (value === true) return 'Data resmi menyebut kejadian ini berpotensi tsunami. Warga pesisir ikuti arahan BMKG dan BPBD, naik ke tempat tinggi.';
  if (value === false) return 'Data resmi menyebut kejadian ini tidak berpotensi tsunami. Tetap waspada gempa susulan.';
  return 'Informasi potensi tsunami tidak tercantum. Untuk peringatan tsunami, rujukan resminya BMKG.';
}

// ---------- Skenario simulasi latihan ----------
// Struktur: { title, ref, note, start, nodes: { id: { step, scene, situation, question, choices[] } } }
// ref = acuan data resmi MAGMA (tidak diubah), note = penanda bahwa situasi adalah rekaan latihan.
// scene = nama latar animasi awal di scene.js; anim pada pilihan = kelanjutan di latar yang sama.
// choice: { text, score (0-2), anim (nama animasi di scene.js), feedback, next }

export function buildScenario(option) {
  return option.type === 'earthquake' ? quakeScenario(option.quake) : volcanoScenario(option);
}

function volcanoScenario({ name, status }) {
  return {
    title: `Latihan: tinggal di lereng ${name}`,
    ref: `Status resmi ${name} saat ini: ${status}.`,
    note: 'Situasi di bawah ini rekaan untuk latihan. Angka jarak di skenario ini fiktif; radius bahaya sebenarnya hanya ditetapkan PVMBG.',
    start: 's1',
    nodes: {
      s1: {
        scene: 'lahar-rain',
        step: 1,
        situation: `Pukul 21.00. Hujan deras mengguyur puncak ${name} sejak sore. Rumah Anda 8 km dari puncak, 50 meter dari sungai yang berhulu di puncak. Kentongan desa mulai dipukul.`,
        question: 'Apa yang Anda lakukan pertama kali?',
        choices: [
          {
            text: 'Pergi ke jembatan untuk melihat seberapa tinggi air sungai.',
            score: 0, anim: 'lahar-bridge', next: 's2b',
            feedback: 'Berbahaya. Lahar adalah campuran lumpur dan batu yang bisa melaju lebih dari 30 km/jam di alur sungai. Jembatan termasuk titik paling rawan tersapu.',
          },
          {
            text: 'Bawa keluarga dan tas siaga menjauhi sungai, ke titik kumpul di tempat tinggi.',
            score: 2, anim: 'lahar-evac', next: 's2a',
            feedback: 'Tepat. Hujan di puncak bisa memicu lahar walau desa Anda tidak hujan. Menjauh dari bantaran sungai sebelum lahar datang adalah langkah utama.',
          },
          {
            text: 'Tetap di rumah, menunggu kabar dari grup WhatsApp desa.',
            score: 1, anim: 'lahar-stay', next: 's2b',
            feedback: 'Kurang tepat. Rumah 50 meter dari sungai masih bisa terkena luapan lahar. Kentongan sudah jadi tanda untuk bergerak, bukan menunggu.',
          },
        ],
      },
      s2a: {
        scene: 'ash',
        step: 2,
        situation: 'Anda sudah di titik kumpul. Abu tipis mulai turun dan bau belerang tercium. Anak Anda batuk dan matanya perih.',
        question: 'Apa yang Anda lakukan?',
        choices: [
          {
            text: 'Tutup hidung anak dengan kain basah, lalu tetap menunggu di luar tenda.',
            score: 1, anim: 'ash-cloth', next: 's3',
            feedback: 'Kurang tepat. Kain basah hanya menyaring sebagian abu. Partikel halus tetap terhirup selama anak berada di udara terbuka.',
          },
          {
            text: 'Pakaikan masker N95 atau masker medis, kacamata, lalu ajak masuk ke tenda.',
            score: 2, anim: 'ash-mask', next: 's3',
            feedback: 'Tepat. Abu vulkanik berisi serpihan batu dan kaca halus. Masker, kacamata, dan berada di ruang tertutup mengurangi paparan. Jangan kucek mata, bilas dengan air bersih.',
          },
          {
            text: 'Biarkan anak bermain di luar. Abu setipis ini tidak berbahaya.',
            score: 0, anim: 'ash-open', next: 's3',
            feedback: 'Berbahaya. Abu tipis pun bisa melukai saluran napas dan mata, terutama pada anak dan penderita asma.',
          },
        ],
      },
      s2b: {
        scene: 'lahar-flood',
        step: 2,
        situation: 'Air sungai berubah cokelat pekat dan bergemuruh. Anda masih di dekat bantaran. Jalan tercepat ke titik kumpul melewati jembatan.',
        question: 'Bagaimana Anda menuju titik kumpul?',
        choices: [
          {
            text: 'Naik ke lantai dua rumah dan menunggu di sana.',
            score: 1, anim: 'lahar-stay', next: 's3',
            feedback: 'Kurang tepat. Lahar bisa menggerus fondasi rumah di bantaran. Lantai dua hanya pilihan terakhir jika semua jalan sudah tertutup.',
          },
          {
            text: 'Ngebut naik motor menyeberangi jembatan sebelum lahar datang.',
            score: 0, anim: 'lahar-bridge', next: 's3',
            feedback: 'Berbahaya. Gemuruh dan air cokelat pekat berarti lahar sudah dekat. Jangan pernah menyeberangi sungai atau jembatan saat itu.',
          },
          {
            text: 'Lewat jalan desa yang menanjak dan menjauhi sungai, walau lebih jauh.',
            score: 2, anim: 'lahar-evac', next: 's3',
            feedback: 'Tepat. Jalur yang menjauhi dan lebih tinggi dari alur sungai lebih aman, meski memutar. Hafalkan jalur ini sejak sekarang.',
          },
        ],
      },
      s3: {
        scene: 'radius',
        step: 3,
        situation: `Esok siang ${name} tampak tenang. Dalam latihan ini, BPBD menetapkan zona bahaya 5 km dari puncak. Tetangga mengajak pulang sebentar ke kandang yang berjarak 4 km dari puncak untuk memberi makan ternak.`,
        question: 'Bagaimana Anda menanggapi ajakan itu?',
        choices: [
          {
            text: 'Tetap di pengungsian dan laporkan ternak ke petugas BPBD agar didata.',
            score: 2, anim: 'radius-camp', next: null,
            feedback: 'Tepat. Gunung yang tampak tenang tetap bisa erupsi tiba-tiba. Banyak korban erupsi adalah warga yang kembali ke zona bahaya sebelum diizinkan.',
          },
          {
            text: 'Menunggu di tepi zona 5 km sambil memantau puncak dengan mata.',
            score: 1, anim: 'radius-edge', next: null,
            feedback: 'Kurang tepat. Awan panas bisa meluncur lebih cepat dari kendaraan. Mata tidak cukup untuk memantau bahaya; tunggu di pengungsian.',
          },
          {
            text: 'Ikut pulang sebentar, mumpung gunung terlihat tenang.',
            score: 0, anim: 'radius-enter', next: null,
            feedback: 'Berbahaya. Kandang 4 km dari puncak berada di dalam zona bahaya. Kembali hanya setelah petugas menyatakan aman.',
          },
        ],
      },
    },
  };
}

function quakeScenario(q) {
  const m = Number(q.magnitude);
  const depth = Number(q.kedalaman);
  const ref = [
    Number.isFinite(m) ? `M${m}` : null,
    Number.isFinite(depth) ? `kedalaman ${depth} km` : null,
    q.kota_terdekat || q.lokasi || null,
  ].filter(Boolean).join(', ');

  return {
    title: 'Latihan: guncangan gempa di dalam bangunan',
    ref: `Gempa ${ref}.`,
    note: 'Situasi di bawah ini rekaan untuk latihan dan tidak menggambarkan dampak kejadian tersebut.',
    start: 's1',
    nodes: {
      s1: {
        scene: 'quake',
        step: 1,
        situation: 'Anda di ruang kelas lantai 2. Tiba-tiba lantai berguncang keras, lampu gantung berayun, buku berjatuhan dari rak.',
        question: 'Apa yang Anda lakukan saat guncangan masih berlangsung?',
        choices: [
          {
            text: 'Berdiri di bawah kusen pintu kelas.',
            score: 1, anim: 'quake-door', next: 's2b',
            feedback: 'Kurang tepat. Di bangunan modern kusen pintu tidak lebih kuat dari bagian lain, dan pintu bisa membanting. Meja kokoh lebih aman.',
          },
          {
            text: 'Lari ke tangga untuk segera keluar gedung.',
            score: 0, anim: 'quake-run', next: 's2b',
            feedback: 'Berbahaya. Kebanyakan cedera gempa terjadi saat orang berlari: tersandung, tertimpa plafon, atau berdesakan di tangga.',
          },
          {
            text: 'Drop, Cover, and Hold On: berlutut, berlindung di bawah meja kokoh, pegang kaki meja.',
            score: 2, anim: 'quake-cover', next: 's2a',
            feedback: 'Tepat. Merunduk mencegah Anda terjatuh, meja melindungi dari benda jatuh, berpegangan menjaga meja tetap di atas Anda.',
          },
        ],
      },
      s2a: {
        scene: 'evac',
        step: 2,
        situation: 'Guncangan berhenti. Dinding kelas retak dan debu plafon turun. Guru meminta semua siswa keluar.',
        question: 'Ke mana Anda menuju?',
        choices: [
          {
            text: 'Lewat tangga dengan tertib, lindungi kepala dengan tas, ke lapangan terbuka jauh dari gedung dan tiang listrik.',
            score: 2, anim: 'evac-field', next: 's3',
            feedback: 'Tepat. Gempa susulan sering terjadi. Lapangan terbuka minimal sejauh tinggi gedung terdekat membuat Anda aman dari reruntuhan.',
          },
          {
            text: 'Berkumpul di halaman, tepat di samping dinding gedung.',
            score: 0, anim: 'evac-wall', next: 's3',
            feedback: 'Berbahaya. Saat gempa susulan, bata, kaca, dan ornamen dinding paling sering jatuh tepat di samping gedung.',
          },
          {
            text: 'Tetap di kelas sambil menunggu keadaan tenang.',
            score: 1, anim: 'evac-inside', next: 's3',
            feedback: 'Kurang tepat. Gedung yang sudah retak bisa rusak lebih parah saat gempa susulan. Keluar setelah guncangan berhenti.',
          },
        ],
      },
      s2b: {
        scene: 'evac',
        step: 2,
        situation: 'Guncangan berhenti. Lutut Anda lecet karena tersandung. Sebagian plafon di lorong runtuh dan kaca jendela pecah.',
        question: 'Apa yang Anda lakukan sekarang?',
        choices: [
          {
            text: 'Kembali ke kelas mengambil tas dan ponsel.',
            score: 0, anim: 'evac-inside', next: 's3',
            feedback: 'Berbahaya. Barang bisa diganti. Masuk lagi ke gedung rusak berisiko tertimpa saat gempa susulan.',
          },
          {
            text: 'Duduk beristirahat di teras, di bawah atap gedung.',
            score: 1, anim: 'evac-wall', next: 's3',
            feedback: 'Kurang tepat. Atap teras dan dinding di dekatnya rawan runtuh saat gempa susulan. Istirahatlah di lapangan terbuka.',
          },
          {
            text: 'Menjauhi kaca dan plafon retak, keluar pelan ke lapangan terbuka, obati luka di sana.',
            score: 2, anim: 'evac-field', next: 's3',
            feedback: 'Tepat. Luka ringan bisa ditangani di tempat aman. Perhatikan pecahan kaca dan pakai alas kaki.',
          },
        ],
      },
      s3: {
        scene: 'info',
        step: 3,
        situation: 'Di lapangan, sebuah pesan berantai masuk ke grup WhatsApp: "Gempa lebih besar dan tsunami datang 1 jam lagi! Sebarkan!"',
        question: 'Apa yang Anda lakukan dengan pesan itu?',
        choices: [
          {
            text: 'Langsung teruskan ke semua grup supaya orang lain waspada.',
            score: 0, anim: 'info-spread', next: null,
            feedback: 'Berbahaya. Gempa tidak bisa diprediksi waktunya. Pesan palsu memicu kepanikan dan membuat orang mengabaikan peringatan asli.',
          },
          {
            text: 'Cek kanal resmi: BMKG untuk peringatan tsunami, BPBD setempat untuk arahan evakuasi.',
            score: 2, anim: 'info-check', next: null,
            feedback: 'Tepat. Peringatan tsunami resmi berasal dari BMKG. Jika Anda di pantai dan merasakan guncangan kuat atau lama, langsung naik ke tempat tinggi tanpa menunggu pesan.',
          },
          {
            text: 'Abaikan semua kabar dan pulang ke rumah.',
            score: 1, anim: 'info-ignore', next: null,
            feedback: 'Kurang tepat. Pesan berantai memang sebaiknya tidak dipercaya, tetapi tetap pantau kanal resmi dan periksa kondisi rumah sebelum masuk.',
          },
        ],
      },
    },
  };
}
