# RHETORA — Intelligence Lab

> **Rute:** `/lab` (terpisah dari jalur belajar utama, ditandai jelas sebagai *Eksperimental*)

---

## 1. Peran & Cakupan

Intelligence Lab adalah lingkungan eksperimen teknis bagi pengembang untuk menguji, mengamati, dan mengukur **Gemini Decision 2** dan **Gemini Embedding 2** secara langsung menggunakan data nyata Rhetora tanpa mengganggu pengalaman belajar Reading Stage I.

## 2. Tiga Ruang Kerja

### A. Decision Lab
- Input teks bersama (*shared input*) yang dapat diedit bebas atau diisi preset.
- Pembuat pertanyaan terstruktur (`noul`, `choice`, `score`) dengan validasi ID `[A-Za-z0-9_-]{1,64}`.
- 6 preset eksperimen (Answer Support, Ambiguity Screening, Skill Classification, Difficulty Alignment, IELTS Writing Rubric 4 kriteria, Error Classification) + kasus uji *adversarial prompt injection*.
- Visualisasi distribusi probabilitas lengkap, nilai harapan `score`, `confidence`, latensi (ms), dan penggunaan token input (output selalu `0`).
- Perbandingan opsional terhadap label referensi manual serta tombol simpan/ekspor hasil eksperimen (JSON).

### B. Semantic Lab
- Panel pengindeksan korpus Rhetora ke `IndexedDBVectorStore` dengan pilihan dimensi (`768`, `1536`, `3072`), indikator progres, ukuran penyimpanan, dan aksi **Reindex**.
- 4 preset pencarian (Exercise Discovery, Error-to-Exercise Retrieval, Semantic Duplicate Screening, Curriculum Knowledge Retrieval).
- Perbandingan langsung **Keyword**, **Semantic**, dan **Hybrid (RRF)** beserta metadata dokumen dan peringkat similaritas.

### C. Evaluation Workspace
- Menjalankan dataset benchmark nyata:
  - **Decision Quality Benchmark** (50 kasus uji terstruktur, bisa dijalankan sampel cepat 10 kasus atau penuh).
  - **Semantic Retrieval Benchmark** (30 query terlabel membandingkan Keyword vs Semantic vs Hybrid).
- Menampilkan metrik yang dihitung dari hasil aktual (`Accuracy`, `Precision`, `Recall`, `F1`, `FAR`, `FRR`, `Brier`, `P@5`, `R@5`, `MRR`, `nDCG@5`, latensi, dan token). Jika eksperimen belum dijalankan, metrik ditampilkan sebagai **Belum tersedia**—tanpa angka palsu.

## 3. Keamanan & Kontrol

- Tidak ada field input Gemini API key di Lab; seluruh panggilan melewati `/api/intelligence/decision` dan `/api/intelligence/embed` di sisi server.
- Kedua kapabilitas dapat dimatikan secara independen di menu **Pengaturan**.
