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
