# RHETORA — Evaluasi Semantic Retrieval & Dimensi Vektor

> **Model ID:** `gemini-embedding-2` (`ai.models.embedContent`)
> **Status Model:** General Availability (April 2026)

---

## 1. Korpus Awal yang Diindeks

Dibangun secara terpisah dari data profil pengguna melalui `lib/intelligence/corpus.ts`:
1. **Reading Passages** (16 passage awal + passage hasil AI yang disetujui).
2. **Reading Questions** (160 soal awal + soal hasil AI yang disetujui).
3. **Chapter Descriptions** (8 chapter Stage I).
4. **Learning Objectives** (tujuan belajar per chapter).
5. **Skill Descriptions** (taksonomi keterampilan Stage I).
6. **Exercise Explanations** (penjelasan berbasis bukti paragraf).
7. **Error Category Descriptions** (taksonomi kesalahan adaptif).

Data pribadi pengguna, riwayat XP, maupun catatan percobaan tidak diindeks sembarangan ke ruang vektor konten pendidikan.

## 2. Format Instruksi Tugas (Gemini Embedding 2)

Tidak menggunakan field `task_type` versi lama; instruksi disematkan langsung dalam teks input (`lib/intelligence/task-format.ts`):
- **Query retrieval:** `task: search result | query: <query>`
- **Dokumen korpus:** `title: <title> | text: <content>`
- **Kemiripan kalimat / duplikasi:** `task: sentence similarity | query: <content>`
- **Klasifikasi:** `task: classification | query: <content>`

## 3. Strategi Penyimpanan & Kompatibilitas Indeks

- Penyimpanan lokal: `IndexedDBVectorStore` (`rhetora_db`, object store `vectors` dan `vectorMeta`).
- Metadata wajib pada setiap vektor: `model`, `dimensions`, `taskFormat`, `contentHash`, `embeddingVersion`, `indexedAt`.
- **Aturan Keselamatan Indeks:** Vektor dengan `model` atau `dimensions` berbeda **ditolak saat pencarian** untuk mencegah perbandingan antar-ruang semantik yang tidak kompatibel. Perubahan model atau dimensi mewajibkan `reindex()` eksplisit.
- **Pencarian Hybrid:** Menggabungkan peringkat kosinus semantik dengan tumpang-tindih kata kunci menggunakan *Reciprocal Rank Fusion* (RRF). Skor similaritas adalah sinyal **pemeringkatan**, bukan probabilitas terkalibrasi.

## 4. Perbandingan Dimensi (`768` vs `1536` vs `3072`)

| Dimensi | Ukuran per 1.000 vektor (Float32) | Tujuan Eksperimen |
|---|---|---|
| **768** *(default awal)* | ~3,0 MB | Hemat ruang IndexedDB & cepat untuk korpus lokal 200–2.000 item |
| **1536** | ~6,0 MB | Keseimbangan kualitas vs memori |
| **3072** | ~12,0 MB | Kapasitas penuh model; uji apakah relevan secara nyata untuk korpus akademik kecil |

Dimensi default dipilih `768` untuk efisiensi penyimpanan browser sambil menyediakan pembanding `1536` dan `3072` di **Semantic Lab** dan **Evaluation Workspace**.

## 5. Benchmark Retrieval (30 Query Terlabel)

File: `lib/intelligence/benchmarks.ts` (`SEMANTIC_RETRIEVAL_BENCHMARK`), mencakup query Bahasa Inggris & Indonesia yang sengaja berbeda kata dari dokumen target (menguji pemahaman parafrase dan konsep implisit):
- Keyword search (baseline).
- Metadata filter.
- Semantic retrieval (`gemini-embedding-2`).
- Hybrid retrieval (Semantic + Keyword RRF).

Metrik aktual dihitung di `lib/intelligence/metrics.ts`: `Precision@5`, `Recall@5`, `MRR`, `nDCG@5`, latensi pencarian (ms), dan ukuran indeks (bytes).

## 6. Strategi Reindexing

1. Ubah dimensi pada **Pengaturan** atau **Semantic Lab**.
2. Jalankan tombol **Reindex Korpus** (menghitung ulang hash konten, memanggil `/api/intelligence/embed` secara batch terkendali, dan mengganti snapshot indeks secara bersih).
3. Apabila sebagian embedding gagal, item yang gagal dilaporkan eksplisit tanpa mencampur dimensi lama dengan dimensi baru.

## 7. Hasil Pengujian Aktual (Live API — 21 Desember 2026)

Perbaikan teknis penting yang ditemukan saat uji live: pada **`gemini-embedding-2`**, `embedBatch` wajib mengirim `contents` sebagai array objek `{ role: 'user', parts: [{ text }] }` (bukan `string[]`) agar API mengembalikan satu vektor per dokumen.

Hasil aktual pada **30 query parafrase EN/ID** (`SEMANTIC_RETRIEVAL_BENCHMARK`) terhadap **50 dokumen korpus inti** (`16 passages + 8 chapters + skills + error_categories`, `missingTargets = []`, dimensi `768`, waktu indeks `2.264 ms`, estimasi penyimpanan `~223 KB`):

| Metode | Precision@5 | Recall@5 | MRR | nDCG@5 | Latensi Rata-rata |
|---|---:|---:|---:|---:|---:|
| Keyword Baseline (Lokal) | 0.247 | 0.756 | 0.684 | 0.679 | 4.6 ms |
| **Semantic (`gemini-embedding-2`, 768d)** | **0.353** | **0.978** | **0.983** | **0.970** | 38.6 ms *(batch)* |
| Hybrid RRF (`768d`, `w = 0.72`) | 0.340 | 0.950 | 0.958 | 0.919 | 38.6 ms *(batch)* |

**Catatan Kuota:** Eksekusi sapuan penuh tiga dimensi (`768`/`1536`/`3072`) sekaligus dalam satu menit memicu batas kuota `429` pada kunci server saat ini. Dimensi `768` terverifikasi penuh; perbandingan langsung `1536` dan `3072` tetap tersedia di **Evaluation Workspace** untuk dijalankan dengan jeda atau kuota berbayar.
