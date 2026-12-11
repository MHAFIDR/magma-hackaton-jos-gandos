---
name: magma-antislop
description: Panduan wajib arsitektur, keamanan API MAGMA, batasan kebencanaan PVMBG, ruang lingkup MVP, serta standar UI/copywriting/kode anti-slop untuk MAGMA API Hackathon 2026. Gunakan skill ini setiap kali merancang, menulis, atau mengubah kode frontend maupun backend proyek.
---

# Panduan Terpadu: MAGMA API Hackathon 2026 & Anti-Slop

## 1. Arsitektur & Keamanan API MAGMA (Wajib Patuh — Risiko Diskualifikasi)
1. **Arsitektur Wajib:**
   - **Frontend (`public/`):** HTML, CSS, Vanilla JavaScript tanpa *framework* berat.
   - **Backend (`server.js`):** Node.js + Express sebagai server perantara (*proxy*).
   - **Lisensi:** Seluruh *library*, *framework*, dan aset pihak ketiga wajib berbasis *open source* dengan lisensi yang jelas (MIT, Apache 2.0, BSD).
2. **Isolasi Kredensial:**
   - Sisi *client* (`public/`) **DILARANG KERAS** menyimpan `App ID`, `Secret Key`, atau `Bearer Token`, dan dilarang menghubungi API MAGMA secara langsung.
   - Seluruh autentikasi dan pengambilan data API MAGMA wajib dilakukan melalui `server.js` dengan kredensial yang disimpan di file `.env` (terdaftar di `.gitignore`).
   - Selalu perbarui `.env.example` dengan variabel kunci kosong setiap kali menambah variabel lingkungan baru.
3. **Batas Penggunaan & Caching:**
   - Terapkan *in-memory cache* di `server.js`.
   - Permintaan autentikasi (*login* untuk mendapatkan *bearer token*) dibatasi **maksimal 1 kali per jam**.
   - Interval *polling* atau pembaruan data ke API MAGMA **minimal 3 detik** (disarankan 1–5 menit untuk data ringkasan).
4. **Validasi & Keamanan Dasar:**
   - Validasi seluruh parameter/input pengguna di `server.js`.
   - Jangan menyediakan fitur unggah berkas atau panel admin tanpa autentikasi.

## 2. Akurasi Data & Atribusi Kebencanaan PVMBG
1. **Elemen Wajib di Setiap Tampilan Data:**
   - Sumber data: `"MAGMA Indonesia, PVMBG"`
   - Waktu data diterbitkan atau terakhir diperbarui (*timestamp* pembaruan *cache*).
   - *Disclaimer* tegas: `"Aplikasi ini bukan kanal peringatan resmi PVMBG."`
2. **Integritas Status Resmi:**
   - Dilarang mengubah, menafsirkan ulang, atau memprediksi status dan tingkat aktivitas gunung api maupun parameter gempa resmi dari API.
   - Pisahkan secara visual dan tekstual antara **Data Resmi MAGMA** dengan **Penerjemah Bahasa Awam** serta **Skenario Simulasi Latihan**.
   - Dilarang menggunakan logo resmi PVMBG, Badan Geologi, atau Kementerian ESDM agar tidak menyerupai kanal resmi pemerintah.

## 3. Ruang Lingkup Fitur MVP (Kunci Scope)
Jaga agar sistem tetap ringan, fokus, dan dapat diselesaikan oleh tim beranggotakan 2 orang:
1. **Kartu Pantauan Real-Time:** Grid kartu ringkas gunung api aktif dan gempa bumi terkini dari backend proxy (dengan indikator level bahaya standar dan filter kategori).
2. **Penerjemah Bahasa Awam:** Kotak penjelasan praktis *"Apa Artinya Bagi Warga?"* yang menjelaskan angka teknis (magnitudo, kedalaman, radius bahaya) secara terpisah dari kotak data resmi.
3. **Simulasi Keputusan Mitigasi 3 Tahap:** Skenario pilihan ganda bercabang berbasis bencana aktif yang dipilih pengguna, dilengkapi skor kesiapsiagaan dan umpan balik mitigasi instan di setiap langkah.
4. **Panel Transparansi:** Footer permanen yang menampilkan atribusi wajib PVMBG, waktu pembaruan *cache* terakhir, dan *disclaimer* non-resmi.

## 4. Standar UI, Copywriting & Kode (Anti-Slop Rules)
*Catatan: Terapkan standar kreatif ini hanya pada desain antarmuka, kode, dan narasi skenario edukasi. **Jangan** memparafrasekan teks status resmi MAGMA maupun kalimat atribusi wajib PVMBG.*

### A. Antarmuka & Desain Visual (UI Anti-Slop)
- **Hindari Estetika Generik AI:** Jangan gunakan gradasi ungu-biru neon (*AI purple gradient*), *glassmorphism* berlebihan, bayangan berlapis yang berat, atau animasi memantul (*bounce*) yang mengganggu keterbacaan informasi darurat.
- **Hierarki Informasi Tegas:** Gunakan kontras warna tinggi, tipografi bersih (`Inter` atau font sistem), jarak antar elemen yang lapang, dan kode warna status kebencanaan yang konsisten (Merah untuk Awas/Level IV, Oranye untuk Siaga/Level III, Kuning untuk Waspada/Level II, Hijau untuk Normal/Level I).
- **Mobile-First & Responsif:** Pastikan seluruh kartu, tombol pilihan simulasi (minimal tinggi area sentuh `44px`), dan footer atribusi terbaca utuh di layar ponsel tanpa *horizontal scroll*.

### B. Penulisan Teks & Skenario (Copywriting Anti-Slop)
- **Langsung & Konkret:** Hindari pembukaan klise AI (*"Selamat datang di era baru..."*, *"Di dunia yang penuh tantangan..."*, *"Mari kita jelajahi..."*). Langsung sajikan fakta situasi lapangan secara ringkas.
- **Bahasa Manusiawi & Praktis:** Tulis situasi skenario dan umpan balik mitigasi dengan kalimat aktif, jelas, dan spesifik (sebutkan jarak kilometer, arah sektor, atau langkah tindakan nyata seperti *Drop, Cover, and Hold On*), bukan nasihat normatif yang kabur.

### C. Kualitas Kode (Code Anti-Slop)
- **Sederhana & Modular:** Tulis JavaScript murni yang mudah dibaca dan dijelaskan saat presentasi final oleh seluruh anggota tim. Hindari abstraksi berlebihan, pola *over-engineering*, atau dependensi tambahan yang tidak mendesak.
- **Penanganan Error Jelas:** Pastikan jika API MAGMA sedang tidak merespons atau *cache* belum siap, `server.js` dan `public/index.html` menampilkan pesan status yang informatif tanpa membuat halaman *crash*.

## 5. Kepatuhan Administrasi & Pengumpulan
- Catat setiap dependensi yang terpasang di `package.json` (nama, versi, sumber, dan jenis lisensi *open source*) ke dalam `README.md`.
- Cantumkan penggunaan asisten AI (Claude Code) beserta bagian kode/kegunaannya di `README.md`.
- Pastikan proyek bebas dari *Secret Key* di seluruh riwayat Git dan lolos pemeriksaan `npm audit` sebelum dikumpulkan.
```