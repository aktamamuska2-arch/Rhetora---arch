# RHETORA — Log Keputusan Arsitektur & Produk

## D01 — Persistensi Lokal-Pertama Menggunakan IndexedDB
- **Keputusan:** Fase 1 menggunakan IndexedDB (`rhetora_db`) di browser dengan lapisan abstraksi `storage.ts`.
- **Alasan:** Workspace awal adalah Next.js tanpa database backend terkonfigurasi. Arahan proyek mengizinkan persistensi lokal terstruktur untuk MVP agar seluruh progres, riwayat percobaan, dan bank soal langsung bertahan setelah reload tanpa infrastruktur tambahan. Abstraksi repository memudahkan migrasi ke database cloud/Firestore pada Fase 6.

## D02 — Evaluasi Jawaban Deterministik Tanpa Panggilan AI per Soal
- **Keputusan:** Semua 8 tipe latihan Fase 1 dievaluasi secara deterministik melalui `lib/rhetora/evaluation.ts`.
- **Alasan:** Sesi latihan harus responsif, dapat diandalkan tanpa ketergantungan jaringan, dan hemat kuota AI. Evaluasi semantik berbasis AI dicadangkan untuk tipe soal *open-ended explanation* dan kurikulum *Writing* di fase berikutnya.

## D03 — Gateway AI Multi-Provider Server-Side dengan Kredensial Session-Only
- **Keputusan:** Semua pemanggilan LLM berjalan lewat Next.js Route Handlers (`/api/ai/*`). `GEMINI_API_KEY` dikelola di server melalui environment variable; kredensial provider tambahan (OpenAI, Anthropic, Custom OpenAI-compatible) bersifat *session-only* di memori React.
- **Alasan:** Melarang penyimpanan API key plaintext di `localStorage`, `IndexedDB`, atau bundle klien sekaligus tetap mendukung adapter native Anthropic (format `/v1/messages`) dan OpenAI-compatible tanpa mencampuradukkan kontrak protokol.

## D04 — Gemini Menggunakan Interactions API (`@google/genai`)
- **Keputusan:** Adapter Gemini menggunakan `ai.interactions.create` dengan model default `gemini-helium`, `store: false`, dan `response_format` ber-skema JSON.
- **Alasan:** Mengikuti pola modern SDK `@google/genai` dan menjamin privasi permintaan stateless tanpa retensi server-side.

## D05 — Validasi Deterministik Sebagai Gate Utama, AI Review Sebagai Lapisan Tambahan
- **Keputusan:** Setiap soal (baik seed library maupun hasil generator) wajib melewati `validateQuestion()` sebelum diizinkan masuk bank soal aktif. Tinjauan AI independen bersifat opsional sebagai lapisan kedua.
- **Alasan:** Menjamin keandalan struktural (bukti paragraf benar-benar ada di teks, TFNG memiliki aturan pendukung yang jelas, opsi MCQ tidak duplikat, batas kata completion valid) sebelum mengonsumsi biaya token tambahan.

## D06 — Bahasa Indonesia untuk Antarmuka, Bahasa Inggris untuk Konten Akademik
- **Keputusan:** Navigasi, instruksi, penjelasan jawaban, dan label status ditulis dalam Bahasa Indonesia; passage, pertanyaan, opsi, dan bukti kutipan tetap dalam Bahasa Inggris.
- **Alasan:** Mengikuti spesifikasi UX Rhetora bagi pembelajar Indonesia menuju target B2+ → C1, sambil menjaga autentisitas paparan teks akademik bahasa Inggris. Pengaturan preferensi bahasa disiapkan di `UserPreferences`.

## D07 — Gamifikasi Tanpa Sistem "Hearts" & Tanpa Hukuman
- **Keputusan:** Jawaban salah tidak memotong poin maupun mengunci akses belajar. XP dihitung berdasarkan kesulitan dan konteks baru, dengan bonus ringan untuk ketepatan tanpa petunjuk.
- **Alasan:** Mengurangi kecemasan belajar akademik dan mencegah pembelajar menghindari soal sulit demi menjaga skor atau nyawa.

## D08 — Identitas Visual Editorial Akademik (Tanpa Meniru Duolingo)
- **Keputusan:** Menggunakan palet bersih abu-batu terang (`#F6F7F9` / `#0B111A`) dengan aksen hijau-hutan teal (`#0F6B5C`) untuk Reading dan nila (`#3730A3`) untuk penanda Writing masa depan; tipografi `Fraunces` (judul & teks bacaan akademik), `Plus Jakarta Sans` (UI), dan `IBM Plex Mono` (`tabular-nums`).
- **Alasan:** Memberi nuansa akademik modern yang serius namun ramah, menghindari estetika klise kuis/kartu ber-badge berlebihan, dan memaksimalkan kenyamanan membaca passage panjang.

## D09 — Pemisahan Independen Generative, Decision, dan Semantic Providers (V1.1)
- **Keputusan:** `gemini-decision-2` dan `gemini-embedding-2` tidak dipaksakan ke dalam `AIProviderAdapter` generatif, melainkan memiliki antarmuka tersendiri (`DecisionProvider`, `EmbeddingProvider`).
- **Alasan:** Ketiga layanan memiliki kontrak protokol, token billing, dan karakteristik kegagalan yang berbeda (`ai.interactions.create`, `ai.decisions.create` dengan 0 output tokens, dan `ai.models.embedContent` yang mengembalikan vektor). Pemisahan mencegah ketergantungan rapuh dan memudahkan penggantian model di masa depan.

## D10 — Local-First `IndexedDBVectorStore` dengan Validasi Kompatibilitas Ketat (V1.1)
- **Keputusan:** Vektor disimpan di IndexedDB (`rhetora_db`, v2) dengan pencarian kesamaan kosinus eksak dan fusi peringkat *Reciprocal Rank Fusion* (RRF) untuk mode hybrid, alih-alih menambah klaster basis data vektor eksternal.
- **Alasan:** Untuk korpus awal ~200–1.000 dokumen akademik, pencarian eksak lokal cepat, hemat biaya, dan tetap kompatibel dengan arsitektur local-first Rhetora. Metadata `model`, `dimensions`, `contentHash`, dan `embeddingVersion` disimpan untuk menolak perbandingan vektor lintas ruang semantik yang tidak kompatibel.

## D11 — Upgrade `@google/genai@3.12.0` & Client `v1beta` Khusus untuk Decisions API (V1.1)
- **Keputusan:** Meningkatkan SDK dari `2.32.0` ke `3.12.0` dan mengonfigurasi `apiVersion: 'v1beta'` secara eksplisit pada client server-side.
- **Alasan:** `ai.decisions.create` membutuhkan `@google/genai >= 3.2.0` dan hanya tersedia pada `v1beta` (di `3.x`, default client berubah ke `v1`). Kegagalan API dipropagasi secara jujur tanpa pernah mensimulasikan nilai probabilitas.

## D12 — Integrasi Non-Blocking & Feature-Disable Independen (V1.1)
- **Keputusan:** Seluruh fitur V1.1 berada di belakang toggle `decisionEnabled` dan `embeddingEnabled` serta ditandai jelas sebagai *Eksperimental*.
- **Alasan:** `gemini-decision-2` berstatus Preview. Alur belajar inti Reading MVP, evaluasi deterministik, dan generator soal generatif tidak boleh bergantung pada ketersediaan layanan eksperimental.

## D13 — Filosofi Hybrid Intelligence System (V1.2)
- **Keputusan:** Rhetora memisahkan **Layer 1: Specialized Intelligence** (evaluasi per kompetensi dengan metode yang paling sesuai) dan **Layer 2: System-Level Intelligence** (penalaran lintas kompetensi, hipotesis akar masalah bersaing, pemilihan intervensi, dan pelacakan transfer).
- **Alasan:** Menghindari ekstrem isolasi penuh (kehilangan hubungan antar-kelemahan) maupun ekstrem peleburan tunggal (kehilangan presisi diagnostik).

## D14 — Governed Competency Graph: Pemisahan 3 Mekanisme & Imutabilitas Kanonikal (V1.2)
- **Keputusan:** Memisahkan secara tegas **Canonical Competency Graph** (read-only & *deep-frozen* saat runtime, berversi `1.0.0`), **Learner Diagnostic Graph** (dinamis per pembelajar di IndexedDB v3), dan **Graph Proposal Registry** (antrean proposal AI bertata kelola 8 pemeriksaan).
- **Alasan:** Mencegah pola sesaat dari satu esai atau satu pembelajar mengontaminasi ontologi global Rhetora, sekaligus tetap memungkinkan AI mengusulkan ekspansi berbasis bukti yang terukur.

## D15 — Pemodelan Graf Bertipe Tanpa Basis Data Graf Eksternal (V1.2)
- **Keputusan:** Mengimplementasikan model graf bertipe (`domain`, `assessment_dimension`, `competency`, `indicator`, `error_pattern`, `intervention` dan 9 tipe relasi ber-provenance) di TypeScript murni + IndexedDB v3 (`rhetora_db`). Kompetensi lintas domain direpresentasikan sebagai satu node bersama (tanpa duplikasi Reading/Writing).
- **Alasan:** Menjaga arsitektur *local-first* yang ringan tanpa menambah infrastruktur graf eksternal yang belum diperlukan pada skala korpus saat ini.

## D16 — Pemisahan Ketat Dimensi IELTS, Rekonsiliasi Bukti & Ketidakpastian Jujur (V1.2)
- **Keputusan:** Dimensi asesmen resmi IELTS (`assessment_dimension`) dipisahkan dari kompetensi diagnostik internal. Modul `reconciliation.ts` membedakan sinyal ketidakpastian asli dari model (`model_provided`), hasil deterministik (`deterministic`), dan estimasi heuristik aplikasi (`heuristic_app`). Konflik sinyal ditandai `uncertain`.
- **Alasan:** Mencegah skor AI diperlakukan sebagai sertifikasi IELTS resmi atau menyembunyikan ketidaksepakatan evaluator di balik satu angka tunggal.

## D17 — Orkestrasi Deterministik Terbatas (Tanpa Agent-to-Agent Bebas) (V1.2)
- **Keputusan:** Alur evaluasi → rekonsiliasi → pembaruan diagnostic graph → hipotesis akar masalah → intervensi adaptif → evaluasi ulang dikoordinasikan oleh `lib/graph/orchestrator.ts` dengan status alur eksplisit dan batas langkah deterministik.
- **Alasan:** Lebih mudah diuji, diamati, diprediksi, dan tahan terhadap kegagalan penyedia AI dibanding rantai agen otonom yang tidak terbatas.

## D18 — Pembaruan Ontologi Kanonikal v1.1.0 Sesuai IELTS Resmi (V1.3)
- **Keputusan:** Memisahkan `dim:reading_raw_outcome` (`official_outcome`, skor mentah 0–40 → estimasi band) dari `dim:reading_precision` (`internal_diagnostic`, bukan rubrik resmi IELTS), serta memisahkan `dim:writing_task_achievement` (`task_1`) dari `dim:writing_task_response` (`task_2`) dengan `LEGACY_ENTITY_ID_MAP` untuk kompatibilitas bukti lama.
- **Alasan:** Mencegah klaim tak akurat bahwa Reading memiliki kriteria rubrik analitik resmi seperti Writing atau mencampur Task Achievement dan Task Response.

## D19 — Integritas Bukti Proposal, Confidence Eksplisit & Batas Promosi Maintainer (V1.3)
- **Keputusan:** Seluruh `supportingEvidenceIds` wajib diverifikasi terhadap `EvidenceRecord` nyata (bukan sintetis dan relevan dengan kompetensi target), konteks unik diturunkan dari record terverifikasi, `confidence` kosong ditolak (`missing`), asal usulan (`source`) dipisah dari `reviewProvenance`, dan `validated` hanya menghasilkan artefak JSON kandidat integrasi maintainer (`buildCanonicalIntegrationCandidate`).
- **Alasan:** Menghilangkan celah placeholder sintetis dan memastikan tidak ada mutasi otonom pada ontologi kanonikal saat runtime.

## D20 — Pemisahan `cross_context_consistent` vs `transfer_verified` & Rehidrasi Aman (V1.3)
- **Keputusan:** Performa kuat lintas ≥2 konteks tanpa intervensi diklasifikasikan sebagai `cross_context_consistent`; status `transfer_verified` dicadangkan khusus untuk intervensi dengan baseline valid, ≥2 bukti pasca-intervensi, skor kuat pada konteks baru (≥0.75), dan tanpa kegagalan kontradiktif terbaru. Saat rehidrasi IndexedDB, `history` historis dan `interventions` dipertahankan sementara estimasi saat ini dihitung ulang dari bukti terdeduplikasi.
- **Alasan:** Mencegah klaim transfer belajar prematur dan menjaga integritas riwayat dari duplikasi maupun cache usang.

## D21 — Eskalasi Diagnostik Selektif & Integrasi Reading Satu Orkestrator (V1.3)
- **Keputusan:** Evaluasi deterministik tetap berjalan lokal setelah setiap jawaban tanpa memanggil AI otomatis. Eskalasi ke `/api/diagnostic/analyze` hanya terjadi lewat permintaan eksplisit atau saat `evaluateDiagnosticTrigger()` mendeteksi pola kesalahan berulang/konflik sinyal, melalui orkestrator yang sama (`runDiagnosticCycle`) untuk `live_learner_activity` dan `lab_simulation`.
- **Alasan:** Menjaga kecepatan, menekan biaya panggilan model, menghindari label kelemahan permanen dari satu kesalahan tunggal, dan menjamin degradasi anggun saat model opsional tidak tersedia.
