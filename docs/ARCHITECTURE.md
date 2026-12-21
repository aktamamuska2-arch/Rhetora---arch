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
Canonical Competency Graph **tidak** disimpan di store mutabel klien melainkan sebagai modul terversi read-only (`CANONICAL_GRAPH_VERSION = '1.1.0'`).

---

## Ekspansi V1.3 — Reliability Hardening & Integrated Adaptive Reading Intelligence

Pembaruan inkremental V1.3 menuntaskan keandalan fondasi V1.2 dan menghubungkan *Governed Competency Graph* langsung ke alur belajar Reading Stage I tanpa memutus arsitektur lokal-pertama:

```text
/app/api/diagnostic/analyze/route.ts   # Proxy server-side terbatas: Decision 2 opsional + LLM diagnostik tergrounding
/lib/graph/
  canonical.ts                         # v1.1.0: pisah dim:reading_raw_outcome vs dim:reading_precision (internal),
                                       #         Task Achievement (Task 1) vs Task Response (Task 2), LEGACY_ENTITY_ID_MAP
  proposals.ts                         # Verifikasi bukti nyata tersimpan (non-sintetis), blokir missing confidence,
                                       # klasifikasi exact_duplicate vs potential_overlap vs related_distinct,
                                       # pisah proposal.source vs reviewProvenance, ekspor JSON kandidat maintainer
  learner-diagnostic.ts                # deduplicateEvidenceRecords(), pisah cross_context_consistent vs transfer_verified,
                                       # rehydrateLearnerDiagnosticGraph() menjaga snapshot history & intervensi
  orchestrator.ts                      # evaluateDiagnosticTrigger() (1 salah tidak eskalasi), rankInterventionCandidates()
                                       # (Embedding 2 hybrid + fallback metadata/keyword), evaluateInterventionEffectiveness()
/components/views/PracticeView.tsx     # Tombol "Diagnosis Mendalam" selektif, kartu diagnosis tergrounding,
                                       # "Mulai Latihan Terarah", dan strip pelacakan intervensi/evaluasi ulang
/components/lab/CompetencyGraphTab.tsx # Label dimensionKind/Task 1–2, pemisahan live_learner_activity vs lab_simulation,
                                       # pemilih EvidenceRecord nyata (tanpa ev-sample-*), & unduh kandidat JSON
```

### Status Implementasi Jujur
- **Diimplementasikan & terintegrasi:** Ontologi v1.1.0, tata kelola proposal berbasis bukti nyata, deduplikasi & rehidrasi snapshot riwayat, `evaluateDiagnosticTrigger()`, `rankInterventionCandidates()` dengan fallback, alur `PracticeView` → `startTargetedIntervention()` → evaluasi ulang di `recordAttempt()`, dan pemisahan live vs simulasi di `/lab`.
- **Eksperimental / opsional:** Analisis jarak jauh via `/api/diagnostic/analyze` (`gemini-decision-2` + `gemini-helium`) dan retrieval semantik `gemini-embedding-2`; keduanya terdegradasi aman jika nonaktif atau tidak tersedia.
- **Direncanakan / belum diimplementasikan:** Penilaian penuh Writing Task 1/2, Speaking/Listening, sinkronisasi akun lintas perangkat, dan alur PR otomatis untuk promosi Canonical Graph.

---

## Ekspansi V1.4 — Stage I Hybrid Learning Architecture & Pedagogical Update

Pembaruan V1.4 menata ulang Stage I agar menjadi sistem **Hybrid Learning** yang memadukan **Academic Reading Environment** dan **Adaptive Learning System** di atas satu fondasi modular yang dapat dipakai ulang oleh Stage II–IV di masa depan (konten Stage II–IV dan Writing tetap belum diimplementasikan).

### 1. Modul Baru (`/lib/learning/`) & Endpoint Rekonstruksi
```text
/lib/learning/
  types.ts             # Kontrak Stage-agnostic: QuestionGroupDefinition, LearnerGroupState,
                       # RetentionScheduleItem, MasteryEvidenceAssessment, ReconstructionRubricResult,
                       # HybridLearningOverview, StageCurriculumContract
  question-groups.ts   # STAGE_1_QUESTION_GROUPS deterministik (Stage -> Chapter -> Competency ->
                       # Question Group -> Ordered Questions), deriveLearnerGroupState() per learnerId
  retention.ts         # Spaced Long-Term Retention scheduler (interval [1, 3, 7, 14, 30] hari),
                       # adaptasi naik saat recall mandiri, turun saat struggle, & backfill legacy
  mastery.ts           # Evaluasi penguasaan berbasis bukti multi-observasi, lintas teks, & kemandirian
  engines.ts           # 7 Pedagogical Engines modular: Intensive Reading, Extensive Reading,
                       # Guided Practice, Comprehension Reconstruction, Assessment,
                       # Adaptive Remediation, dan Transfer Assessment (teks baru terlebih dahulu)
  orchestrator.ts      # Hybrid Learning Orchestrator (3 intensi: Read & Explore, Build a Skill,
                       # IELTS Practice) + kontrak kompatibilitas Stage II–IV
  index.ts             # Barrel export
/app/api/learning/reconstruct/route.ts
                       # Proxy server-side opsional untuk evaluasi semantik Comprehension Reconstruction
                       # (otomatis jatuh aman ke evaluator deterministik tergrounding bila offline)
```

### 2. Aturan Hirarki & Pengurutan Question Group
- Setiap sesi Stage I tersusun deterministik: `Stage → Chapter → Competency → Question Group → Ordered Questions`.
- **Tanpa pengacakan:** Question Group maupun soal di dalamnya tidak diacak; tipe soal berbeda tidak pernah dicampur sembarangan dalam satu grup (`mixed_drills` dan `TimedTestView` mengeksekusi grup secara berurutan dengan transisi dan header grup yang jelas).
- **Pemisahan Konten vs Status Pembelajar:** Definisi grup (`QuestionGroupDefinition`) bersifat statis/kanonikal, sedangkan status belajar (`focus | consolidation | retention`) disimpan terpisah per `(learnerId, groupId)`.

### 3. Persistensi IndexedDB (`rhetora_db`, v4)
Seluruh store v1–v3 dipertahankan utuh beserta migrasi backfill otomatis dari `attempts` lama ke `retentionSchedule`:
- `retentionSchedule` (`keyPath: 'id'`)
- `reconstructions` (`keyPath: 'id'`)
- `learnerGroupStates` (`keyPath: 'key'`)
- `kv.activeLearnerId` (profil pembelajar aktif lokal, default `default_learner`)

### 4. Status Jujur Tahap Masa Depan (Stage II–IV)
- **Siap dipakai ulang:** Seluruh engine di `/lib/learning/` tidak meng-hardcode Stage I dan menerima `StageCurriculumContract`.
- **Belum diimplementasikan:** Bab, bacaan, dan bank soal Stage II (Ch 09–16), Stage III (Ch 17–24), Stage IV (Ch 25–32), serta jalur Writing (W01–W16).
