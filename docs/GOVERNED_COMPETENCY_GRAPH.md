# RHETORA — Governed Competency Graph & Hybrid Intelligence System (V1.2)

> **Status:** Fondasi arsitektur V1.2 aktif & terintegrasi secara inkremental di atas Reading MVP V1.0 dan Experimental Intelligence Layer V1.1.

---

## 1. Filosofi Hybrid Intelligence System

Rhetora menolak dua ekstrem asesmen:
- **Ekstrem A (Terisolasi penuh):** Evaluator hanya menampilkan skor terpisah tanpa memahami hubungan lintas kompetensi maupun akar masalah.
- **Ekstrem B (Menyatu penuh):** Semua kemampuan dilebur menjadi satu angka kemampuan tunggal sehingga kehilangan presisi diagnostik.

Sebagai gantinya, Rhetora memisahkan dua lapisan yang saling melengkapi:
1. **Layer 1 — Specialized Intelligence:** Evaluator spesifik per kompetensi (evaluasi deterministik Reading, `gemini-decision-2` untuk sinyal terstruktur `noul`/`choice`/`score`, serta LLM diagnostik berbasis bukti untuk analisis tekstual).
2. **Layer 2 — System-Level Intelligence:** Penalaran lintas kompetensi di atas **Governed Competency Graph** untuk memetakan pola kesalahan berulang, merumuskan hipotesis akar masalah yang *bersaing* (bukan kesimpulan tunggal paksa), mendeteksi konflik antar-sinyal, memilih intervensi, dan melacak transfer belajar lintas domain.

---

## 2. Tiga Mekanisme Terpisah (Batas Izin Tegas)

| Mekanisme | Sifat Data | Modul | Store IndexedDB v3 | Boleh Diubah Aktivitas Belajar? |
|---|---|---|---|---|
| **Canonical Competency Graph** | Ontologi resmi, berversi (`1.0.0`), *immutable* saat runtime | `lib/graph/canonical.ts` | Bundled read-only (kode terversi) | **TIDAK** |
| **Learner Diagnostic Graph** | State belajar dinamis per pembelajar + riwayat evidensi & hipotesis | `lib/graph/learner-diagnostic.ts` | `evidenceRecords`, `learnerCompetencies`, `diagnosticHypotheses`, `interventionHistory` | **YA** (hanya milik pembelajar) |
| **Graph Proposal Registry** | Proposal ekspansi AI (node/relasi/indikator/pola galat baru) dengan siklus tata kelola | `lib/graph/proposals.ts` | `graphProposals` | Hanya menambah/meninjau proposal; **tidak** mengubah Canonical Graph |

---

## 3. Taksonomi Entitas & Relasi Bertipe

- **Entitas (`GraphEntityType`):** `domain`, `assessment_dimension`, `competency`, `indicator`, `error_pattern`, `intervention`.
  - Dimensi asesmen resmi IELTS (mis. `writing.lexical_resource`) **dipisahkan tegas** dari kompetensi (`vocab.collocation`, `vocab.context`, `vocab.lexical_precision`), indikator yang dapat diamati, dan pola kesalahan.
  - Kompetensi lintas domain (seperti kosakata kontekstual, pengenalan parafrase, kontrol klausa kompleks, dan pengembangan argumen) **tidak diduplikasi** per domain; satu node terhubung ke Reading maupun Writing.
- **Relasi (`RelationshipType`):**
  `measured_by`, `has_indicator`, `has_error_pattern`, `prerequisite_of`, `contributes_to`, `shares_process_with`, `may_explain`, `addressed_by`, `supports_transfer_to`.
  - `may_explain` selalu bermakna hipotesis diagnostik, **bukan** kausalitas terbukti.
  - `prerequisite_of` menyatakan dependensi pedagogis terencana, **bukan** sekadar korelasi skor.
- **Record Bukti (Evidence):** Disimpan terpisah dalam `EvidenceRecord` dan direferensikan lewat ID (`evidenceRefs[]`) — bukan dijadikan node permanen graph.

---

## 4. Evidence-Governed Expansion (Siklus Proposal)

Status yang didukung `GraphProposalRegistry`:
`proposed` → `under_validation` → `provisionally_supported` → `validated` | `rejected` | `inconclusive`.

Sebelum sebuah proposal memenuhi syarat `validated` (layak ditinjau untuk promosi versi Canonical Graph berikutnya), sistem menjalankan 8 pemeriksaan tata kelola dengan ambang batas terkonfigurasi (`DEFAULT_GOVERNANCE_CONFIG`):
1. Deteksi tumpang tindih / duplikasi terhadap entitas atau relasi kanonikal.
2. Kejelasan definisi operasional.
3. Keterukuran / keteramatan (*observability*).
4. Bukti berasal dari konteks belajar yang cukup beragam (minimal `minDistinctContexts`).
5. Keberadaan analisis kontra-bukti (*counterevidence*).
6. Konsistensi dengan ontologi yang ada (tipe valid, endpoint ada untuk relasi).
7. Tujuan pedagogis jelas.
8. Pemetaan ke asesmen, sumber belajar, atau intervensi.

---

## 5. Rekonsiliasi Bukti & Orkestrasi Terbatas

- **`lib/graph/reconciliation.ts`** merekonsiliasi sinyal deterministik, distribusi probabilitas Decision 2 (menyimpan distribusi penuh + penanda `uncertaintySource: 'model_provided' | 'heuristic_app' | 'deterministic'`), bukti LLM diagnostik, dan riwayat pembelajar. Ketidaksepakatan bermakna ditandai `uncertain` / `requires_followup` — tidak pernah menutupi konflik dengan satu angka palsu.
- **`lib/graph/orchestrator.ts`** mengoordinasikan siklus belajar 12 langkah lewat *state machine* deterministik yang terbatas (tanpa loop agen bebas antar-LLM). Kegagalan model ditangani secara anggun tanpa merusak state pembelajar.
- **Integrasi Embedding 2:** `buildCompetencyRetrievalFilter()` menerjemahkan konteks kompetensi & relasi graph menjadi metadata filter untuk `IndexedDBVectorStore` — menjaga prinsip bahwa kesamaan semantik hanyalah sinyal pemeringkatan, bukan kebenaran ontologis.

---

## 6. Klasifikasi Status Kompetensi Pembelajar

State kompetensi membedakan lima kondisi berbeda (data hilang **tidak** pernah dianggap kelemahan):
- `insufficient_evidence` — observasi terlalu sedikit untuk menyimpulkan.
- `weak` — bukti cukup menunjukkan akurasi rendah.
- `inconsistent` — hasil terbaru berbeda jauh atau bertentangan antar-konteks/evaluator.
- `developing` — bukti awal campuran / sedang berkembang.
- `improving` — tren kenaikan bermakna dibanding jendela sebelumnya.
- `transfer_verified` — kinerja kuat bertahan di ≥ 2 domain akademik berbeda (bukan hanya satu latihan).
