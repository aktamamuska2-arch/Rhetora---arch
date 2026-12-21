# RHETORA — Governed Competency Graph & Hybrid Intelligence System (V1.3)

> **Status:** Diperkeras dan terintegrasi ke alur latihan Reading Stage I (V1.3) di atas Reading MVP V1.0, Experimental Intelligence Layer V1.1, dan fondasi V1.2.

---

## 1. Filosofi Hybrid Intelligence System

Rhetora menolak dua ekstrem asesmen:
- **Ekstrem A (Terisolasi penuh):** Evaluator hanya menampilkan skor terpisah tanpa memahami hubungan lintas kompetensi maupun akar masalah.
- **Ekstrem B (Menyatu penuh):** Semua kemampuan dilebur menjadi satu angka kemampuan tunggal sehingga kehilangan presisi diagnostik.

Sebagai gantinya, Rhetora memisahkan dua lapisan yang saling melengkapi:
1. **Layer 1 — Specialized Intelligence:** Evaluator spesifik per kompetensi (evaluasi deterministik Reading sebagai jalur utama, serta `gemini-decision-2` dan LLM diagnostik tergrounding secara opsional lewat `/api/diagnostic/analyze`).
2. **Layer 2 — System-Level Intelligence:** Penalaran lintas kompetensi di atas **Governed Competency Graph** untuk memetakan pola kesalahan berulang, merumuskan hipotesis akar masalah kompetitif (dibatasi maks. 4 per kompetensi), mendeteksi konflik antar-sinyal, memilih intervensi, dan melacak evaluasi ulang / transfer belajar.

---

## 2. Tiga Mekanisme Terpisah (Batas Izin Tegas)

| Mekanisme | Sifat Data | Modul | Store IndexedDB v3 | Boleh Diubah Aktivitas Belajar? |
|---|---|---|---|---|
| **Canonical Competency Graph** | Ontologi resmi, berversi (`1.1.0`), *immutable* & *deep-frozen* saat runtime | `lib/graph/canonical.ts` | Bundled read-only (kode terversi) | **TIDAK** |
| **Learner Diagnostic Graph** | State belajar dinamis per pembelajar + snapshot `history`, evidensi terdeduplikasi, hipotesis & intervensi | `lib/graph/learner-diagnostic.ts` | `evidenceRecords`, `learnerCompetencies`, `diagnosticHypotheses`, `interventionHistory` | **YA** (hanya milik pembelajar) |
| **Graph Proposal Registry** | Proposal ekspansi dengan verifikasi bukti nyata & siklus tata kelola | `lib/graph/proposals.ts` | `graphProposals` | Hanya menambah/meninjau proposal; **tidak** mengubah Canonical Graph |

---

## 3. Taksonomi Entitas & Relasi Bertipe (Canonical v1.1.0)

- **Entitas (`GraphEntityType`):** `domain`, `assessment_dimension`, `competency`, `indicator`, `error_pattern`, `intervention`.
  - Dimensi asesmen diberi label tegas (`dimensionKind`):
    - `official_outcome`: `dim:reading_raw_outcome` (skor mentah Reading 0–40 → estimasi band).
    - `internal_diagnostic`: `dim:reading_precision` (konstruk diagnostik internal Rhetora, **bukan** kriteria rubrik resmi IELTS).
    - `official_ielts_rubric`: `dim:writing_task_achievement` (`task_1`), `dim:writing_task_response` (`task_2`), `dim:writing_coherence_cohesion`, `dim:writing_lexical_resource`, `dim:writing_grammar`.
  - `LEGACY_ENTITY_ID_MAP` menjaga kompatibilitas referensi lama dari `v1.0.0`.
  - Kompetensi lintas domain direpresentasikan sebagai satu node bersama (tanpa duplikasi Reading/Writing).
- **Relasi (`RelationshipType`):**
  `measured_by`, `has_indicator`, `has_error_pattern`, `prerequisite_of`, `contributes_to`, `shares_process_with`, `may_explain`, `addressed_by`, `supports_transfer_to`.
  - `may_explain` selalu bermakna hipotesis diagnostik (`isHypothesisOnly: true`), **bukan** kausalitas terbukti.
- **Record Bukti (`EvidenceRecord`):** Disimpan terpisah dan dideduplikasi berdasarkan `id` dan `attemptId`. Bukti dengan `isSynthetic: true` dikecualikan dari status belajar nyata dan tata kelola proposal.

---

## 4. Evidence-Governed Expansion (Siklus Proposal V1.3)

Status yang didukung:
`proposed` → `under_validation` → `provisionally_supported` → `validated` | `rejected` | `inconclusive`.

Delapan pemeriksaan tata kelola (`DEFAULT_GOVERNANCE_CONFIG`) mencakup:
1. Deteksi duplikasi/tumpang tindih terklasifikasi (`exact_duplicate`, `potential_overlap` untuk tinjauan kurator, `related_distinct`, `none`).
2. Kejelasan definisi operasional.
3. Keterukuran / keteramatan (*observability*).
4. **Bukti nyata terverifikasi** dari `EvidenceRecord` tersimpan (non-sintetis, ID ada, relevan dengan kompetensi target), dengan konteks unik diturunkan langsung dari record terverifikasi.
5. Keberadaan catatan kontra-bukti (*counterevidence*).
6. Konsistensi dengan ontologi yang ada.
7. Tujuan pedagogis jelas.
8. **Nilai `confidence` eksplisit** (kosong = `missing` dan **tidak** pernah lolos otomatis) serta kesiapan pemetaan.

Asal proposal (`source`: `user_submission` | `generative_llm` | `system_discovery`) dipisahkan tegas dari `reviewProvenance`. Status `validated` hanya menandai proposal siap diekspor sebagai artefak JSON kandidat integrasi maintainer (`buildCanonicalIntegrationCandidate`) untuk pembaruan kode sumber secara sengaja — **tidak** pernah memutasi `CANONICAL_COMPETENCY_GRAPH` secara otomatis.

---

## 5. Orkestrasi Terbatas, Trigger Selektif & Integrasi Reading

- **`evaluateDiagnosticTrigger()`** memastikan satu kesalahan tunggal tidak memicu panggilan AI mahal maupun label kelemahan permanen.
- **`runDiagnosticCycle()`** menjadi satu orkestrator deterministik bersama untuk mode `live_learner_activity` (dari `PracticeView`) dan `lab_simulation` (di `/lab`), dengan degradasi aman (`degraded_partial`) jika penyedia opsional gagal.
- **`rankInterventionCandidates()`** menggunakan retrieval hybrid Embedding 2 saat indeks kompatibel tersedia dan jatuh kembali secara deterministik ke filter metadata + pencocokan kata kunci lokal; hanya soal `validationStatus === 'approved'` yang pernah direkomendasikan.
- **`rehydrateLearnerDiagnosticGraph()`** menjaga snapshot `history` dan `interventions` tersimpan saat reload IndexedDB sekaligus menghitung ulang estimasi saat ini dari bukti terdeduplikasi.

---

## 6. Klasifikasi Status Kompetensi Pembelajar

State kompetensi membedakan 7 status jujur:
- `insufficient_evidence` — observasi terlalu sedikit (`estimate: null`).
- `weak` — bukti cukup menunjukkan akurasi rendah.
- `inconsistent` — sebaran hasil tinggi atau bertentangan lintas konteks.
- `developing` — bukti awal campuran / sedang berkembang.
- `improving` — tren kenaikan bermakna dibanding jendela sebelumnya.
- `cross_context_consistent` — kinerja kuat (≥ 75%) konsisten di ≥ 2 konteks **tanpa** bukti intervensi.
- `transfer_verified` — hanya diberikan jika terdapat `InterventionRecord` dengan baseline valid, ≥ 2 bukti pasca-intervensi, peningkatan kuat di konteks berbeda (≥ 75%), dan tanpa kegagalan kontradiktif terbaru (< 40%).

