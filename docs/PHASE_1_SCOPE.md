# RHETORA — Fase 1 Scope: Foundation & Reading MVP

## Tujuan Fase 1
Menghadirkan lingkungan belajar Reading akademik yang benar-benar berfungsi dari ujung ke ujung (*end-to-end*) untuk **Stage I (Chapter 01–08)**, dilengkapi bank soal tervalidasi, generasi soal berbasis AI (Gemini + adapter multi-provider), pelacakan penguasaan per keterampilan, tinjauan kesalahan, simulasi tes berwaktu, dan penyimpanan persisten lokal.

## Cakupan Implementasi

### 1. Fondasi Produk
- Application shell dengan navigasi responsif (sidebar editorial di desktop, header/drawer ringkas di mobile).
- Bahasa antarmuka default: **Bahasa Indonesia**; teks bacaan & soal akademik: **Bahasa Inggris**.
- Tema Terang & Gelap (*Light / Dark mode*).
- Penyimpanan persisten lokal berbasis **IndexedDB** (`rhetora_db`) dengan fallback aman untuk SSR.
- Indikator jalur **Writing** yang jelas sebagai rencana masa depan (tanpa tombol palsu).

### 2. Kurikulum Stage I (8 Chapter Dapat Dimainkan)
Chapter 01 s.d. 08 lengkap dengan deskripsi, tujuan pembelajaran, ID keterampilan, prasyarat, estimasi kesulitan, kriteria penyelesaian, serta 4 tipe pelajaran:
- `Discover` (materi konsep beranotasi + latihan pengenalan)
- `Guided Practice` (latihan terfokus dengan petunjuk & bukti teks)
- `Mixed Drills` (campuran lintas keterampilan)
- `Mastery Challenge` (latihan menantang dengan petunjuk minimal & batas waktu opsional)

### 3. Exercise Registry (8 Tipe Interaktif)
1. Multiple Choice
2. True / False / Not Given
3. Matching Headings
4. Sentence Completion
5. Summary Completion
6. Short Answer Questions
7. Vocabulary in Context
8. Evidence Identification (terhubung langsung ke paragraf bacaan)

### 4. Bank Soal Awal (Seed Library)
- **16 passage akademik asli** (2 passage per masing-masing dari 8 domain akademik).
- Minimal **10 soal tervalidasi per passage** (total **160+ soal** tervalidasi secara deterministik).
- Setiap soal memiliki: ID unik, ID passage, ID keterampilan, tingkat kesulitan, CEFR target, penjelasan, rujukan paragraf, dan kutipan bukti eksak.

### 5. AI Provider Gateway & Generator
- Provider utama: **Google Gemini** (server-side melalui `process.env.GEMINI_API_KEY` dan `@google/genai` Interactions API).
- Adapter siap pakai untuk **OpenAI**, **Anthropic**, dan **Custom OpenAI-compatible** (HTTPS tervalidasi, kredensial *session-only* di memori klien).
- Routing peran model independen: Question Generator, Question Validator, Writing Examiner (reserved), Learning Assistant (reserved).
- Pipeline generasi: spesifikasi → output JSON terstruktur → validasi deterministik → opsional tinjauan kualitas AI → Quality Gate → simpan ke Bank Soal.

### 6. Adaptasi, Gamifikasi, Tes Waktu & Analitik
- Status penguasaan berbasis aturan: `MASTERED`, `DEVELOPING`, `STRUGGLING`, `FORGOTTEN`.
- Practice Hub dengan rekomendasi adaptif dan antrean **Mistake Review**.
- Reading Test Mode (3 passage IELTS-style, 40 soal / subset tervalidasi, timer 60 menit, navigasi soal, tinjauan hasil dengan penafian eksplisit).
- Analitik progres keseluruhan, penyelesaian chapter, performa per keterampilan, riwayat latihan, dan indikator kemahiran internal.

## Kriteria Penerimaan (Acceptance Criteria)
- [x] `ROADMAP.md`, `PHASE_1_SCOPE.md`, `ARCHITECTURE.md`, dan `DECISIONS.md` tersimpan di repositori.
- [x] Dashboard, Learning Path, 8 Chapter Stage I, dan 4 tipe pelajaran berfungsi.
- [x] 8 tipe latihan interaktif memiliki renderer dan validator terpisah.
- [x] Umpan balik menampilkan penjelasan dan bukti paragraf dari passage.
- [x] Progres, XP, riwayat percobaan, dan bank soal tersimpan di IndexedDB dan bertahan setelah reload.
- [x] Validasi deterministik menolak soal cacat dan meluluskan seluruh seed library.
- [x] Endpoint server `/api/ai/*` menangani Gemini dan provider opsional dengan pesan galat jelas tanpa membocorkan kunci.
- [x] Unit test (`node:test`) untuk evaluasi jawaban, validasi soal, logika adaptif, validasi URL, dan integritas seed library lulus.
- [x] Aplikasi berhasil dikompilasi (`next build`) dan lolos verifikasi UI di browser.

## Di Luar Cakupan Fase 1
- Stage II–IV Reading (Ch 09–32).
- Implementasi penuh Writing (W01–W16), Speaking, dan Listening.
- Autentikasi pengguna & sinkronisasi cloud multi-perangkat.
