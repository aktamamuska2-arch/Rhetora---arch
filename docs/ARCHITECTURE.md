# RHETORA — Arsitektur Teknis (Fase 1)

## Ringkasan Teknologi
- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript (strict)
- **Styling:** Tailwind CSS v4 (`@custom-variant dark` untuk tema terang/gelap)
- **Animasi:** `motion` (`motion/react`)
- **Ikon:** `lucide-react`
- **AI SDK:** `@google/genai` (server-side only via Next.js Route Handlers)
- **Persistensi Lokal:** IndexedDB (`rhetora_db`, v1) dengan lapisan repository & fallback memori saat SSR
- **Pengujian Logika:** `node:test` + `node:assert/strict` dijalankan via `npx tsx --test`

## Pemisahan Modul

```text
/app
  layout.tsx                     # Font (Fraunces, Plus Jakarta Sans, IBM Plex Mono), metadata, AppProvider
  globals.css                    # Tailwind v4 + token warna + @custom-variant dark
  page.tsx                       # Beranda / Dashboard
  /path/page.tsx                 # Jalur Belajar (Stage I aktif, II–IV & Writing terjadwal)
  /lesson/[chapterId]/[lessonType]/page.tsx  # Pemutar pelajaran 2-kolom
  /practice/page.tsx             # Practice Hub, Mistake Review & Bank Soal
  /test/page.tsx                 # Simulasi Reading berwaktu (IELTS-style)
  /generator/page.tsx            # AI Question Generator & Quality Gate inspector
  /analytics/page.tsx            # Analitik kemahiran & riwayat sesi
  /settings/page.tsx             # Routing AI Provider, uji koneksi, tema & bahasa
  /api/ai/
    status/route.ts              # Status ketersediaan GEMINI_API_KEY server-side (tanpa nilai key)
    test/route.ts                # Uji koneksi provider (Gemini / OpenAI / Anthropic / Custom)
    generate/route.ts            # Generasi -> Validasi Deterministik -> Tinjauan AI opsional

/lib
  /rhetora/
    types.ts                     # Model domain kanonikal
    curriculum.ts                # 8 domain, 8 chapter Stage I + metadata Stage II–IV & Writing
    evaluation.ts                # Evaluator deterministik untuk 8 tipe soal & klasifikasi galat
    validation.ts                # Quality Gate deterministik untuk passage & soal
    adaptive.ts                  # Mesin mastery (MASTERED/DEVELOPING/STRUGGLING/FORGOTTEN), XP & rekomendasi
    url-safety.ts                # Validasi URL HTTPS & blokir alamat privat/loopback/metadata
    lesson-builder.ts            # Pembangun sesi pelajaran 6–10 interaksi & simulasi tes 3 passage
    storage.ts                   # Repository IndexedDB + seeding otomatis & CRUD aman
    /seed/
      domains-1-4.ts             # 8 passage asli + ~80 soal (Domain 01–04)
      domains-5-8.ts             # 8 passage asli + ~80 soal (Domain 05–08)
      index.ts                   # Agregasi & metadata seed library
  /ai/
    types.ts                     # Antarmuka AIProviderAdapter, model role & error terstandar
    schemas.ts                   # JSON Schema untuk output terstruktur Gemini/OpenAI
    gateway.ts                   # Adapter Gemini, OpenAI-compatible, Anthropic + routing & timeout

/components
  AppContext.tsx                 # State klien, sinkronisasi IndexedDB, kredensial pihak ketiga session-only
  AppShell.tsx                   # Sidebar editorial responsif + mode fokus pelajaran
  PassagePane.tsx                # Pembaca teks akademik serif dengan sorotan bukti & seleksi paragraf
  /exercises/                    # Registry & 7 komponen interaksi khusus untuk 8 tipe soal
  /views/                        # Komponen halaman modular
```

## Aliran Data Kunci

### 1. Evaluasi Jawaban & Penguatan Adaptif
`Submission → evaluateAnswer() → AttemptRecord + ErrorClassification → updateSkillMastery() → addXP() → IndexedDB`
Seluruh evaluasi untuk 8 tipe soal Fase 1 berjalan **deterministik di klien** tanpa membutuhkan panggilan AI untuk setiap jawaban, sehingga sesi latihan cepat, konsisten, dan hemat biaya.

### 2. Generasi Soal & Quality Gate
`Generator Form → POST /api/ai/generate → AI Model Gateway (Gemini / adapter terpilih) → JSON terstruktur → validateGeneratedBatch() (deterministik) → Opsional AI Quality Review → Pisahkan Lolos vs Ditolak → Simpan yang lolos ke IndexedDB`

### 3. Keamanan & Privasi Kredensial
- `GEMINI_API_KEY` hanya dibaca di server (`process.env.GEMINI_API_KEY`), tidak pernah dikirim ke klien.
- Kredensial provider tambahan (OpenAI, Anthropic, Custom OpenAI-compatible) hanya disimpan di **memori sesi React** (tidak pernah ke `localStorage` atau `IndexedDB`), dan diteruskan per permintaan ke route handler server.
- Endpoint kustom wajib memakai `https://` untuk host jarak jauh; alamat loopback, link-local metadata, dan jaringan privat ditolak oleh `validateExternalEndpointUrl()`.
