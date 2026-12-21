# RHETORA — Experimental Intelligence Layer (V1.1)

> **Status:** Aktif sebagai subsistem eksperimental & terpisah dari jalur belajar utama (*non-blocking*).
> **Versi Platform:** Rhetora V1.1

---

## 1. Tujuan Arsitektural

Experimental Intelligence Layer memperluas Rhetora dengan memisahkan tiga kapabilitas kecerdasan buatan yang saling melengkapi—tanpa mengganti arsitektur kurikulum, mesin latihan deterministik, maupun `AIModelGateway` yang sudah berjalan pada Fase 1:

| Kapabilitas | Model Awal | Peran Utama | Status API |
|---|---|---|---|
| **1. Generative Intelligence** | Gemini (`gemini-helium`), OpenAI, Anthropic, Custom OpenAI-compatible | Membuat passage akademik, soal latihan, penjelasan, umpan balik instruksional, serta rencana evaluasi esai Writing | Produksi / Terintegrasi (V1.0) |
| **2. Decision Intelligence** | `gemini-decision-2` (Decisions API, `v1beta`) | Klasifikasi keterampilan terstruktur, evaluasi dukungan jawaban (`noul`), skrining ambiguitas, keselarasan kesulitan (`score`), eksperimen rubrik Writing, klasifikasi pola kesalahan | Preview / Eksperimental (V1.1) |
| **3. Semantic Intelligence** | `gemini-embedding-2` (`embedContent`) | Pencarian semantik bank soal, pemetaan kesalahan → latihan, skrining duplikasi passage, *lightweight RAG* konteks kurikulum | General Availability / Eksperimental (V1.1) |

## 2. Prinsip Desain & Pemisahan Tanggung Jawab

1. **Independensi Antar-Lapisan:** Ketiga layanan memiliki antarmuka berbeda (`AIProviderAdapter`, `DecisionProvider`, `EmbeddingProvider`). Jika `gemini-decision-2` atau `gemini-embedding-2` tidak tersedia, dibatasi kuota, atau dimatikan lewat pengaturan, seluruh alur Reading MVP (pembelajaran Stage I, evaluasi deterministik, generator soal generatif) tetap berjalan normal.
2. **Evaluasi Deterministik Tetap Sumber Kebenaran:** Keputusan benar/salah pada 8 tipe soal Fase 1, aturan validasi kutipan bukti eksak (`evidenceQuote`), dan progresi kurikulum (`MASTERED` / `DEVELOPING` / `STRUGGLING` / `FORGOTTEN`) tetap dikendalikan oleh logika deterministik Rhetora.
3. **Tanpa Probabilitas Rekayasa:** Jika panggilan API Decision 2 atau Embedding 2 gagal, server mengembalikan status kesalahan HTTP terstruktur (`MISSING_KEY`, `PREVIEW_UNAVAILABLE`, `AUTH_ERROR`, `RATE_LIMITED`, `TIMEOUT`, `SAFETY_BLOCKED`)—tidak pernah mensimulasikan nilai probabilitas palsu.
4. **Input Tidak Tepercaya:** Passage maupun teks input pengguna diperlakukan sebagai data tidak tepercaya (*untrusted input*). Kriteria pertanyaan Decision 2 ditulis eksplisit dan dilengkapi kasus uji adversarial.

## 3. Autentikasi & Akses API

Rhetora V1.1 menggunakan `@google/genai@3.12.0` (upgrade dari `2.32.0` agar `ai.decisions.create` tersedia):

- **Gemini Decisions API (`gemini-decision-2`):**
  - Endpoint: `v1beta` (`new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, apiVersion: 'v1beta' })`).
  - Membutuhkan `model: 'gemini-decision-2'` (tanpa awalan `models/`).
  - Dipanggil murni dari route server `/api/intelligence/decision`.
  - *Catatan Dokumentasi Cloud:* Untuk penerapan enterprise di luar Google AI Studio / Developer API, Vertex AI Decisions API memerlukan Google Cloud Project ID, service identity, dan izin IAM tersendiri. Integrasi saat ini menggunakan jalur Developer API (`GEMINI_API_KEY` server-side).
- **Gemini Embedding 2 (`gemini-embedding-2`):**
  - Method: `ai.models.embedContent`.
  - Format tugas tertanam di teks input (bukan field `task_type` lama):
    - Query: `task: search result | query: ...`
    - Dokumen: `title: ... | text: ...`
    - Similaritas: `task: sentence similarity | query: ...`
    - Klasifikasi: `task: classification | query: ...`
  - Dipanggil murni dari route server `/api/intelligence/embed`.

## 4. Batasan & Pertimbangan Biaya

- **Decision 2:** 1–1.000 pertanyaan bernama per permintaan (`[A-Za-z0-9_-]{1,64}`), maksimal 262.144 token input gabungan, **0 token output**, tanpa komitmen residensi data selama fase Preview, tidak mendukung streaming, function calling, atau penjelasan teks bebas.
- **Embedding 2:** Batas input 8.192 token (teks lebih panjang berisiko terpotong diam-diam, sehingga dijaga oleh estimator & penanda peringatan sebelum embedding). Dimensi keluaran yang dapat dikonfigurasi: `768`, `1536`, `3072`.
- **Penyimpanan Vektor Lokal-Pertama:** Menggunakan `IndexedDBVectorStore` (`rhetora_db`, v2) dengan pencarian kesamaan kosinus eksak dan pemeriksaan kompatibilitas dimensi/model ketat.

## 5. Non-Goals V1.1

- Tidak mengganti Gemini generatif sebagai penghasil konten utama.
- Tidak membangun klaster basis data vektor terdistribusi.
- Tidak menggunakan Decision 2 sebagai penentu skor IELTS resmi.
- Tidak mengintegrasikan ingestion multimodal (PDF/gambar/audio/video) ke alur utama pengguna saat ini (dicadangkan untuk ekspansi mendatang).
