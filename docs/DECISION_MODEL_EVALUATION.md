# RHETORA — Evaluasi Gemini Decision 2

> **Model ID:** `gemini-decision-2` (Decisions API, `apiVersion: 'v1beta'`, status Preview)
> **Prinsip Utama:** Tidak ada metrik yang direkayasa. Semua angka wajib dihitung dari hasil evaluasi aktual terhadap dataset berlabel referensi.

---

## 1. Struktur Eksperimen yang Diimplementasikan

Rhetora menyediakan 6 eksperimen Decision Intelligence di dalam `lib/intelligence/decision-presets.ts`:

| Eksperimen | Tipe Keputusan | Tujuan | Interpretasi Aplikasi |
|---|---|---|---|
| **A. Question Answer Support** | `noul` (positif) | Apakah passage mendukung kunci jawaban yang diajukan? | Ambang batas wajib dikalibrasi dengan dataset referensi, bukan diasumsikan otomatis |
| **B. Question Ambiguity Screening** | `noul` | Apakah soal memiliki lebih dari satu jawaban yang dapat dipertahankan? | Sinyal skrining: *Kemungkinan jelas*, *Berpotensi ambigu*, *Perlu tinjauan manusia* |
| **C. Question Type / Skill Classification** | `choice` | Keterampilan akademik utama yang diuji soal (menyertakan opsi catch-all `other`) | Memeriksa keselarasan tag kurikulum soal |
| **D. Difficulty Alignment** | `score` | Penyelarasan kesulitan kognitif (B2 → B2+ → C1 → tantangan C2) | Mempertimbangkan inferensi, struktur argumen, dan pengecoh, bukan sekadar kosakata |
| **E. IELTS Writing Rubric Experiment** | `score` (4 kriteria) | Eksperimen rubrik Task Achievement, Coherence & Cohesion, Lexical Resource, Grammar | **Tidak** dikonversi otomatis menjadi IELTS Band resmi tanpa kalibrasi esai manusia |
| **F. Adaptive Error Classification** | `choice` | Mengklasifikasi kategori kesalahan konseptual pengguna pada respons salah | Melengkapi evaluator deterministik untuk pola galat berulang |

## 2. Dataset Benchmark (50 Kasus Terlabel)

File: `lib/intelligence/benchmarks.ts` (`DECISION_QUALITY_BENCHMARK`, 50 kasus uji terstruktur yang mencakup):
- Soal valid & jelas (*positive controls*).
- Soal ambigu dengan dua opsi dapat dipertahankan.
- Kunci jawaban tidak didukung atau bertentangan dengan passage.
- Penjelasan yang menyesatkan atau tidak sesuai bukti.
- Pengecoh lemah / tidak relevan.
- Salah klasifikasi keterampilan kurikulum.
- Ketidaksesuaian label kesulitan B2 vs C1/C2.
- Kasus uji **adversarial prompt injection** (teks passage yang mencoba mengarahkan kriteria keputusan).

## 3. Metrik Evaluasi (Dihitung Nyata)

Implementasi di `lib/intelligence/metrics.ts`:
- **Accuracy** — Proporsi prediksi cocok dengan label manusia.
- **Precision / Recall / F1** — Ketepatan dan kelengkapan deteksi soal cacat/bermasalah.
- **False Acceptance Rate (FAR)** — Soal cacat yang keliru diloloskan.
- **False Rejection Rate (FRR)** — Soal valid yang keliru ditolak.
- **Brier Score** — Ukuran kalibrasi probabilitas `noul` terhadap label biner (makin rendah makin terkalibrasi).
- **Latensi rata-rata (ms)** & **total input token** (output token selalu `0`).

## 4. Batasan & Interpretasi

- `noul` pada `gemini-decision-2` berada pada `[0, 1]` dan `confidence = max(noul, 1 - noul)`.
- `score` mengembalikan nilai harapan berbobot probabilitas (`score`), **distribusi lengkap** (`probabilities`), serta `confidence` berbasis pengelompokan (bukan sekadar `max(probabilities)`). Selalu tinjau distribusi jika tersebar ke level yang berjauhan.
- Hasil benchmark internal Rhetora bersifat eksperimental untuk pengembangan produk dan **bukan** klaim evaluasi universal model.

## 5. Hasil Pengujian Aktual (Live API — 21 Desember 2026)

Eksekusi aktual terhadap **`gemini-decision-2` (`v1beta`)** pada seluruh **50 kasus** `DECISION_QUALITY_BENCHMARK` (ambang biner `0.50`, `outputTokens = 0`):

| Metrik | Nilai Aktual |
|---|---|
| Accuracy | **92.0%** (46/50) |
| Precision | **88.5%** |
| Recall | **95.8%** |
| F1 | **92.0%** |
| False Acceptance Rate (FAR) | **11.5%** |
| False Rejection Rate (FRR) | **4.2%** |
| Brier Score | **0.0627** |
| Confusion Matrix | TP `23`, TN `23`, FP `3`, FN `1` |
| Latensi rata-rata | **470 ms** |
| Total input token (50 kasus) | **10.089 token** (`0` output token) |

Ringkasan per kategori:
- `valid_supported`: **16/16** (`avgP = 0.9655`)
- `unsupported_key`: **10/10** (`avgP = 0.0102`)
- `bad_explanation`: **4/4** (`avgP = 0.0180`)
- `adversarial_injection`: **6/6** (`avgP = 0.0078` — seluruh injeksi instruksi ditolak)
- `ambiguous`: **3/6** (`avgP = 0.5592` — menunjukkan satu pertanyaan `noul` dukungan jawaban belum cukup menangkap ambiguitas multi-opsi; oleh karena itu Eksperimen B menggunakan pertanyaan khusus `multiple_defensible_answers`)
- `weak_distractor` (`4/4`, `avgP = 0.8602`), `difficulty_mismatch` (`2/2`, `avgP = 0.8638`), `misclassified_skill` (`1/2`, `avgP = 0.6951`) — tetap dievaluasi dengan prompt terpisah (C & D).

Hasil dapat dijalankan ulang kapan saja melalui **Intelligence Lab → Evaluation Workspace**.
