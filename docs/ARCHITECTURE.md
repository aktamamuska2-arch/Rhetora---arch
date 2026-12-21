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

---

## Ekspansi V1.1 — Experimental Intelligence Layer

```text
/app
  /lab/page.tsx                  # Rhetora Intelligence Lab (Decision Lab, Semantic Lab, Evaluation Workspace)
  /api/intelligence/
    status/route.ts              # Status env & versi SDK untuk Decision 2 & Embedding 2
    decision/route.ts            # Proxy server-side Decisions API (gemini-decision-2, v1beta)
    embed/route.ts               # Proxy server-side embedContent (gemini-embedding-2)

/lib/intelligence/
  types.ts                       # Kontrak DecisionProvider, EmbeddingProvider, VectorStore, ExperimentRecord
  task-format.ts                 # Instruksi tugas Gemini Embedding 2, hash konten, guard token
  decision-provider.ts           # Adapter GeminiDecision2Provider (timeout, retry, error mapping ketat)
  decision-presets.ts            # 6 preset eksperimen (termasuk Writing Rubric & adversarial test)
  embedding-provider.ts          # Adapter GeminiEmbedding2Provider (validasi dimensi 768/1536/3072)
  vector-store.ts                # Matematika kosinus/RRF + IndexedDBVectorStore & InMemoryVectorStore
  corpus.ts                      # Pembangun korpus terindeks (terpisah dari data profil pengguna)
  metrics.ts                     # Kalkulator metrik nyata (Accuracy/P/R/F1/FAR/FRR/Brier & P@K/R@K/MRR/nDCG)
  benchmarks.ts                  # Dataset berlabel (50 kasus Decision + 30 query Retrieval + stub Writing)
```

### Pembaruan Persistensi Lokal (`rhetora_db`, v2)
- Object store baru (seluruh store v1 dipertahankan utuh):
  - `vectors` (`keyPath: 'id'`)
  - `vectorMeta` (`keyPath: 'key'`)
  - `experiments` (`keyPath: 'id'`)
- Preferensi baru pada `kv`: `intelligenceConfig` (toggle independen `decisionEnabled`, `embeddingEnabled`, dimensi default `768`, bobot hybrid).

### SDK & Versi API
- `@google/genai@3.12.0` (upgrade dari `2.32.0` untuk mendukung `ai.decisions.create`).
- Seluruh instance `GoogleGenAI` di server menetapkan `apiVersion: 'v1beta'` secara eksplisit.

---

## Ekspansi V1.2 — Hybrid Intelligence System & Governed Competency Graph

```text
/lib/graph/
  types.ts                       # Kontrak bertipe: GraphEntity, Relationship, Evidence, Proposal, Reconciliation, Orchestrator
  canonical.ts                   # Ontologi kanonikal v1.0.0 (immutable, deep-frozen, lintas domain Reading/Writing)
  proposals.ts                   # Graph Proposal Registry + 8 pemeriksaan tata kelola & siklus status
  learner-diagnostic.ts          # Learner Diagnostic Graph, status bukti-sadar & hipotesis akar masalah bersaing
  reconciliation.ts              # Rekonsiliasi sinyal deterministik / Decision 2 / LLM / riwayat pembelajar
  orchestrator.ts                # State machine orkestrasi terbatas + filter retrieval semantik & efektivitas intervensi
  index.ts                       # Barrel export

/components/lab/
  CompetencyGraphTab.tsx         # Eksplorasi read-only Canonical Graph, Learner Diagnostic & Proposal Registry di /lab
```

### Pembaruan Persistensi Lokal (`rhetora_db`, v3)
Seluruh store v1 & v2 dipertahankan utuh. Store baru khusus V1.2 (terpisah secara logis):
- `evidenceRecords` (`keyPath: 'id'`)
- `learnerCompetencies` (`keyPath: 'competencyId'`)
- `diagnosticHypotheses` (`keyPath: 'id'`)
- `interventionHistory` (`keyPath: 'id'`)
- `graphProposals` (`keyPath: 'id'`)
Canonical Competency Graph **tidak** disimpan di store mutabel klien melainkan sebagai modul terversi read-only (`CANONICAL_GRAPH_VERSION = '1.0.0'`).


