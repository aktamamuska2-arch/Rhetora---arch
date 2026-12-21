import type {
  ChapterDefinition,
  DomainInfo,
  FutureStageSummary,
  LessonType,
  WritingChapterSummary,
} from './types';

export const ACADEMIC_DOMAINS: DomainInfo[] = [
  {
    id: 'natural_sciences',
    code: '01',
    nameEn: 'Natural Sciences & Research',
    nameId: 'Sains Alam & Riset',
    subtopics: ['Biology', 'Neuroscience', 'Astronomy', 'Physics', 'Scientific discoveries', 'Research methodology'],
  },
  {
    id: 'technology_digital',
    code: '02',
    nameEn: 'Technology & Digital Society',
    nameId: 'Teknologi & Masyarakat Digital',
    subtopics: ['Artificial intelligence', 'Automation', 'Cybersecurity', 'Digital communication', 'Technological innovation'],
  },
  {
    id: 'environment',
    code: '03',
    nameEn: 'Environment & Sustainability',
    nameId: 'Lingkungan & Keberlanjutan',
    subtopics: ['Climate change', 'Biodiversity', 'Conservation', 'Natural resources', 'Environmental policy'],
  },
  {
    id: 'economics_work',
    code: '04',
    nameEn: 'Economics, Industry & Work',
    nameId: 'Ekonomi, Industri & Kerja',
    subtopics: ['Globalisation', 'Manufacturing', 'Labour markets', 'Productivity', 'Trade', 'Economic development'],
  },
  {
    id: 'psychology_education',
    code: '05',
    nameEn: 'Psychology & Education',
    nameId: 'Psikologi & Pendidikan',
    subtopics: ['Cognition', 'Memory', 'Human behaviour', 'Learning sciences', 'Human development', 'Educational systems'],
  },
  {
    id: 'history_culture',
    code: '06',
    nameEn: 'History, Culture & Language',
    nameId: 'Sejarah, Budaya & Bahasa',
    subtopics: ['Anthropology', 'Cultural evolution', 'Linguistics', 'Historical interpretation', 'Social traditions'],
  },
  {
    id: 'cities_engineering',
    code: '07',
    nameEn: 'Cities & Engineering',
    nameId: 'Kota & Rekayasa',
    subtopics: ['Urban planning', 'Transport systems', 'Architecture', 'Infrastructure', 'Industrial design'],
  },
  {
    id: 'society_media',
    code: '08',
    nameEn: 'Society, Media & Institutions',
    nameId: 'Masyarakat, Media & Institusi',
    subtopics: ['Public policy', 'Journalism', 'Governance', 'Arts', 'Social change', 'Communication'],
  },
];

export const LESSON_META: Record<
  LessonType,
  { order: number; title: string; subtitleId: string; targetItems: number; allowHints: boolean; xpBonus: number }
> = {
  discover: {
    order: 1,
    title: 'Discover',
    subtitleId: 'Pahami konsep inti & contoh beranotasi',
    targetItems: 6,
    allowHints: true,
    xpBonus: 20,
  },
  guided_practice: {
    order: 2,
    title: 'Guided Practice',
    subtitleId: 'Latihan terfokus dengan petunjuk & bukti teks',
    targetItems: 7,
    allowHints: true,
    xpBonus: 30,
  },
  mixed_drills: {
    order: 3,
    title: 'Mixed Drills',
    subtitleId: 'Kombinasi keterampilan agar tak menghafal pola',
    targetItems: 8,
    allowHints: true,
    xpBonus: 40,
  },
  mastery_challenge: {
    order: 4,
    title: 'Mastery Challenge',
    subtitleId: 'Konteks baru, minim petunjuk, tingkat lanjut',
    targetItems: 8,
    allowHints: false,
    xpBonus: 60,
  },
};

export const STAGE_1_CHAPTERS: ChapterDefinition[] = [
  {
    id: 'ch01',
    number: 1,
    stage: 1,
    title: 'Anatomy of Academic Texts',
    subtitleId: 'Struktur paragraf & organisasi argumen',
    descriptionId:
      'Pelajari bagaimana penulis akademik menyusun paragraf melalui kalimat topik, pengembangan bukti, dan fungsi struktural setiap bagian teks.',
    targetCefr: 'B2+',
    estimatedDifficulty: 2,
    prerequisiteChapterId: null,
    skillIds: ['structure.anatomy', 'structure.topic_sentence'],
    objectives: [
      'Membedakan kalimat topik dari kalimat elaborasi atau contoh.',
      'Mengenali fungsi paragraf: pengantar, mekanisme, sanggahan, dan kesimpulan.',
      'Mencocokkan heading berdasarkan tujuan keseluruhan paragraf, bukan satu kata kunci.',
    ],
    completionCriteria: 'Selesaikan minimal 3 dari 4 tipe pelajaran dengan akurasi ≥ 70%.',
    preferredTypes: ['matching_headings', 'evidence_identification', 'multiple_choice'],
    domainAffinity: ['natural_sciences', 'cities_engineering'],
    playable: true,
    discoverCards: [
      {
        title: 'Kalimat Topik vs Kalimat Pendukung',
        summary:
          'Dalam prosa akademik, kalimat pertama atau kedua biasanya menyatakan klaim utama paragraf. Kalimat berikutnya mempersempit cakupan lewat data, mekanisme, atau contoh.',
        exampleText:
          'Urban heat islands intensify when impermeable surfaces absorb solar radiation. Dark asphalt roofs, for instance, can remain 15°C warmer than shaded soil.',
        annotation: 'Kalimat pertama = klaim struktural. Kalimat kedua = bukti kuantitatif spesifik.',
        tip: 'Jika sebuah opsi hanya menyebut angka dari contoh kedua, opsi itu terlalu sempit untuk menjadi heading paragraf.',
      },
      {
        title: 'Arsitektur Fungsi Paragraf',
        summary:
          'Setiap paragraf menjalankan peran: mendefinisikan fenomena, menjelaskan penyebab, membandingkan perspektif, atau mengusulkan implikasi kebijakan.',
        exampleText:
          'Critics, however, contend that tree-planting initiatives alone cannot offset rapid vertical density without parallel reforms in building reflectance.',
        annotation: 'Penanda "however" menggeser fungsi paragraf menjadi batasan atau sudut pandang tandingan.',
        tip: 'Perhatikan kata transisi di awal paragraf untuk memetakan alur argumen dengan cepat.',
      },
    ],
  },
  {
    id: 'ch02',
    number: 2,
    stage: 1,
    title: 'Main Ideas & Supporting Details',
    subtitleId: 'Gagasan sentral vs detail pendukung',
    descriptionId:
      'Latih ketajaman memisahkan inti argumen penulis dari ilustrasi sekunder, angka latar belakang, dan detail yang tidak relevan.',
    targetCefr: 'B2+',
    estimatedDifficulty: 2,
    prerequisiteChapterId: 'ch01',
    skillIds: ['comprehension.main_idea', 'comprehension.supporting_detail'],
    objectives: [
      'Menemukan gagasan sentral teks tanpa terjebak pada pengecualian kecil.',
      'Menilai apakah suatu fakta mendukung klaim utama atau sekadar konteks.',
      'Menyusun ringkasan ide pokok secara presisi.',
    ],
    completionCriteria: 'Capai akurasi ≥ 70% pada Guided Practice atau Mastery Challenge.',
    preferredTypes: ['multiple_choice', 'matching_headings', 'summary_completion'],
    domainAffinity: ['environment', 'psychology_education'],
    playable: true,
    discoverCards: [
      {
        title: 'Jebakan "Detail Nyata tapi Bukan Utama"',
        summary:
          'Opsi pengecoh pada soal main idea hampir selalu menyebut informasi yang memang benar ada di teks, tetapi hanya mewakili satu kalimat.',
        exampleText:
          'Although early memory models compared the brain to a filing cabinet, modern neuroscience emphasises dynamic reconsolidation every time a recollection is retrieved.',
        annotation: 'Inti argumen ada di "dynamic reconsolidation", bukan analogi "filing cabinet".',
        tip: 'Uji setiap opsi dengan pertanyaan: apakah sisa paragraf bekerja untuk menjelaskan opsi ini?',
      },
      {
        title: 'Posisi Klaim Sentral pada Teks Kontras',
        summary:
          'Saat penulis memakai struktur "Although X, Y", gagasan yang paling penting hampir selalu berada pada klausa Y.',
        exampleText:
          'While automated scheduling reduces administrative bottlenecks, long-term productivity depends primarily on cross-team coordination.',
        annotation: 'Penulis mengakui X ("reduces bottlenecks") untuk menonjolkan Y ("coordination").',
        tip: 'Berhati-hatilah terhadap klausa konsesi yang sering dijadikan pengecoh pilihan ganda.',
      },
    ],
  },
  {
    id: 'ch03',
    number: 3,
    stage: 1,
    title: 'Strategic Reading',
    subtitleId: 'Skimming, scanning & efisiensi lokasi bukti',
    descriptionId:
      'Kuasai teknik menemukan lokasi bukti spesifik, nama peneliti, rentang waktu, dan mekanisme teknis secara efisien tanpa membaca ulang kata demi kata.',
    targetCefr: 'B2+',
    estimatedDifficulty: 2,
    prerequisiteChapterId: 'ch02',
    skillIds: ['strategy.skimming', 'strategy.scanning'],
    objectives: [
      'Menentukan paragraf target secara cepat menggunakan petunjuk semantik.',
      'Mengekstrak frasa jawaban singkat sesuai batas kata.',
      'Mengatur fokus antara pemindaian detail dan pemahaman konteks lokal.',
    ],
    completionCriteria: 'Selesaikan latihan penyelesaian kalimat dan jawaban singkat dengan akurasi ≥ 70%.',
    preferredTypes: ['short_answer', 'sentence_completion', 'evidence_identification'],
    domainAffinity: ['economics_work', 'cities_engineering'],
    playable: true,
    discoverCards: [
      {
        title: 'Scanning Berbasis Sinonim, Bukan Kata Kembar',
        summary:
          'Dalam ujian akademik, kata di pertanyaan jarang muncul persis sama di teks. Pindai padanan konsep, istilah angka, atau nama kategori.',
        exampleText:
          'Pertanyaan: What reduced shipping delays in coastal hubs?\nTeks: Automated berth allocation cut vessel waiting times by nearly a third across major ports.',
        annotation: '"shipping delays" → "vessel waiting times"; "coastal hubs" → "major ports".',
        tip: 'Sebelum memindai, garis bawahi satu jangkar konkret dan satu kata konsep yang mungkin diparafrase.',
      },
      {
        title: 'Disiplin Batas Kata (Word Limit)',
        summary:
          'Pada soal Short Answer dan Completion, melebihi batas kata membuat jawaban otomatis salah meskipun maknanya benar.',
        exampleText:
          'Batas: NO MORE THAN TWO WORDS.\n"vessel waiting times" (3 kata — SALAH) → "waiting times" (2 kata — BENAR jika sesuai kalimat).',
        annotation: 'Ambil kata langsung dari teks tanpa menambah artikel atau kata sifat yang tidak diminta.',
        tip: 'Selalu hitung ulang jumlah kata setelah mengetik sebelum menekan kirim.',
      },
    ],
  },
  {
    id: 'ch04',
    number: 4,
    stage: 1,
    title: 'Cohesion & Reference',
    subtitleId: 'Kata rujukan, pronomina & transisi logis',
    descriptionId:
      'Lacak bagaimana gagasan dirangkai antarkalimat melalui pronomina, kata penunjuk (this, such, those), substitusi, dan rantai leksikal.',
    targetCefr: 'B2+',
    estimatedDifficulty: 3,
    prerequisiteChapterId: 'ch03',
    skillIds: ['cohesion.reference', 'cohesion.transitions'],
    objectives: [
      'Menentukan entitas atau proses yang dirujuk oleh kata seperti "this shift" atau "such measures".',
      'Mengikuti hubungan sebab–akibat dan kontras lintas kalimat.',
      'Menghindari salah atribusi temuan saat teks menyebut beberapa aktor atau teori.',
    ],
    completionCriteria: 'Selesaikan Mixed Drills dan Guided Practice dengan akurasi ≥ 70%.',
    preferredTypes: ['evidence_identification', 'summary_completion', 'multiple_choice'],
    domainAffinity: ['history_culture', 'society_media'],
    playable: true,
    discoverCards: [
      {
        title: 'Referensi Anaforis ("This + Kata Benda Abstrak")',
        summary:
          'Penulis akademik sering merangkum satu kalimat penuh menjadi frasa singkat di kalimat berikutnya seperti "this pattern" atau "such volatility".',
        exampleText:
          'Smaller regional dialects lose fluent speakers as schooling centralises around national languages. This attrition accelerates across urban generations.',
        annotation: '"This attrition" merangkum seluruh proses hilangnya penutur dialek daerah.',
        tip: 'Saat menemui "this/these/such", selalu baca ulang kalimat sebelumnya untuk memastikan makna penuhnya.',
      },
      {
        title: 'Transisi Kontras vs Konsesi',
        summary:
          'Kata "nevertheless" dan "nonetheless" mengakui kebenaran fakta sebelumnya lalu menegaskan hasil yang berlawanan.',
        exampleText:
          'Print circulation declined steadily over two decades; nevertheless, investigative subscriptions stabilized revenues for several broadsheets.',
        annotation: 'Dua fakta sama-sama benar: sirkulasi cetak turun, tetapi pendapatan langganan bertahan.',
        tip: 'Jangan mengira kata setelah "nevertheless" menghapus fakta sebelumnya.',
      },
    ],
  },
  {
    id: 'ch05',
    number: 5,
    stage: 1,
    title: 'Academic Vocabulary',
    subtitleId: 'Makna kontekstual, kolokasi & polisemi',
    descriptionId:
      'Tafsirkan kosakata akademik tingkat lanjut berdasarkan konteks kalimat, nuansa register, serta kata yang memiliki lebih dari satu arti.',
    targetCefr: 'B2+',
    estimatedDifficulty: 3,
    prerequisiteChapterId: 'ch04',
    skillIds: ['vocab.context', 'vocab.collocation'],
    objectives: [
      'Menebak makna kata jarang lewat petunjuk definisi, kontras, atau contoh di sekitarnya.',
      'Membedakan makna akademik dari makna sehari-hari pada kata polisemis (mis. "reserve", "channel", "moderate").',
      'Menggunakan kolokasi yang tepat saat melengkapi kalimat atau ringkasan.',
    ],
    completionCriteria: 'Capai akurasi ≥ 70% pada latihan kosakata kontekstual.',
    preferredTypes: ['vocabulary_in_context', 'sentence_completion', 'summary_completion'],
    domainAffinity: ['natural_sciences', 'technology_digital'],
    playable: true,
    discoverCards: [
      {
        title: 'Polisemi dalam Bahasa Akademik',
        summary:
          'Banyak kata umum berubah fungsi saat masuk ke wacana ilmiah. Misalnya "compromise" berarti melemahkan sistem, bukan sekadar berdamai.',
        exampleText:
          'Prolonged drought can compromise the structural stability of clay foundations.',
        annotation: 'Di sini "compromise" bermakna "weaken / undermine", bukan "reach agreement".',
        tip: 'Uji makna kandidat dengan menggantinya langsung di dalam kalimat asli.',
      },
      {
        title: 'Arah Sentimen Konteks',
        summary:
          'Sebelum memilih arti kata, tentukan apakah kalimat sedang menyatakan efek positif, negatif, netral, atau pembatasan.',
        exampleText:
          'Rather than being an insurmountable barrier, sparse training data became a catalyst for leaner architectures.',
        annotation: '"Rather than" menciptakan kontras kuat: "barrier" (negatif) vs "catalyst" (pendorong positif).',
        tip: 'Struktur "not X, but Y" dan "rather than X" sangat membantu memecahkan kosakata asing.',
      },
    ],
  },
  {
    id: 'ch06',
    number: 6,
    stage: 1,
    title: 'Paraphrasing Intelligence',
    subtitleId: 'Kesetaraan makna & substitusi leksikal',
    descriptionId:
      'Kenali ketika dua kalimat berbeda struktur dan kosakata tetap menyampaikan makna yang persis sama—serta deteksi pergeseran kecil yang mengubah kebenaran.',
    targetCefr: 'B2+',
    estimatedDifficulty: 3,
    prerequisiteChapterId: 'ch05',
    skillIds: ['paraphrase.recognition', 'paraphrase.equivalence'],
    objectives: [
      'Memetakan padanan aktif–pasif, nominalisasi, dan sinonim kontekstual.',
      'Mendeteksi perubahan cakupan (mis. "some" menjadi "all", atau "may" menjadi "will").',
      'Menyelesaikan soal ringkasan dan pilihan ganda tanpa terjebak pada kesamaan kata permukaan.',
    ],
    completionCriteria: 'Selesaikan 3 dari 4 pelajaran dengan akurasi ≥ 70%.',
    preferredTypes: ['multiple_choice', 'sentence_completion', 'summary_completion'],
    domainAffinity: ['technology_digital', 'psychology_education'],
    playable: true,
    discoverCards: [
      {
        title: 'Pergeseran Kuantifier & Modalitas',
        summary:
          'Parafrase yang gagal sering menyisipkan kata ekstrem seperti "always", "never", "solely", atau mengganti "tends to" menjadi "proves".',
        exampleText:
          'Teks: Spaced retrieval appears to enhance long-term recall in most adult learners.\nParafrase Salah: Spaced retrieval guarantees perfect memory for all adults.',
        annotation: '"appears to" ≠ "guarantees"; "most" ≠ "all".',
        tip: 'Bandingkan tingkat kepastian dan cakupan subjek antara teks asli dan pernyataan soal.',
      },
      {
        title: 'Nominalisasi sebagai Parafrase',
        summary:
          'Frasa kerja sering diubah menjadi frasa benda abstrak: "cities expanded rapidly" → "rapid urban expansion".',
        exampleText:
          'Teks: When regulators relaxed tariff barriers, cross-border shipments grew swiftly.\nParafrase: The easing of tariff restrictions coincided with faster international trade.',
        annotation: '"relaxed barriers" → "easing of restrictions"; "cross-border shipments" → "international trade".',
        tip: 'Fokus pada relasi logis (siapa melakukan apa terhadap siapa), bukan urutan kata.',
      },
    ],
  },
  {
    id: 'ch07',
    number: 7,
    stage: 1,
    title: 'Complex Sentence Decoding',
    subtitleId: 'Klausa bertingkat & sintaksis padat',
    descriptionId:
      'Urai kalimat panjang penuh klausa relatif, subordinasi, dan sisipan agar subjek, kata kerja utama, serta kualifikasinya tetap jernih.',
    targetCefr: 'B2+',
    estimatedDifficulty: 3,
    prerequisiteChapterId: 'ch06',
    skillIds: ['syntax.clauses', 'syntax.nominalisation'],
    objectives: [
      'Menemukan inti subjek–predikat dalam kalimat akademik multi-klausa.',
      'Memahami peran klausa pembatas vs klausa non-pembatas.',
      'Menghindari salah tafsir sebab–akibat akibat sisipan panjang di tengah kalimat.',
    ],
    completionCriteria: 'Capai akurasi ≥ 70% pada Guided Practice atau Mastery Challenge.',
    preferredTypes: ['sentence_completion', 'short_answer', 'multiple_choice'],
    domainAffinity: ['economics_work', 'history_culture'],
    playable: true,
    discoverCards: [
      {
        title: 'Memisahkan Klausa Sisipan',
        summary:
          'Jika sebuah kalimat diapit dua tanda koma atau tanda pisah (em-dash), bagian di dalamnya adalah keterangan tambahan—bukan inti predikat.',
        exampleText:
          'The coastal rail corridor, despite facing three funding freezes during the late 1990s, eventually cut commuter travel times by 40 per cent.',
        annotation: 'Inti kalimat: "The coastal rail corridor eventually cut commuter travel times by 40 per cent."',
        tip: 'Saat bingung dengan kalimat 40 kata, tutup bagian di antara koma dan baca subjek + kata kerja utamanya dulu.',
      },
      {
        title: 'Arah Kausal pada Klausa Partisip',
        summary:
          'Bentuk "-ing" di akhir atau awal kalimat sering menyatakan hasil langsung atau kondisi penyerta.',
        exampleText:
          'Coastal municipalities reinforced seawalls, thereby limiting tidal damage to low-lying warehouses.',
        annotation: 'Tindakan: memperkuat tanggul laut → Hasil: membatasi kerusakan pasang.',
        tip: 'Identifikasi kata penanda seperti "thereby", "resulting in", atau "rendering" untuk mengunci arah sebab–akibat.',
      },
    ],
  },
  {
    id: 'ch08',
    number: 8,
    stage: 1,
    title: 'Facts, Claims & Evidence',
    subtitleId: 'Verifikasi informasi & pembedaan True / False / Not Given',
    descriptionId:
      'Tutup Stage I dengan ketajaman verifikasi: bedakan fakta eksplisit, kontradiksi nyata, dan klaim yang tidak memiliki bukti memadai di dalam teks.',
    targetCefr: 'B2+',
    estimatedDifficulty: 3,
    prerequisiteChapterId: 'ch07',
    skillIds: ['verification.fact_vs_claim', 'evidence.selection'],
    objectives: [
      'Membedakan dengan disiplin antara FALSE (bertentangan) dan NOT GIVEN (tidak dibahas/tidak cukup bukti).',
      'Menunjukkan paragraf eksak yang mendukung atau membantah suatu klaim.',
      'Menghindari pengisian celah informasi menggunakan pengetahuan umum di luar teks.',
    ],
    completionCriteria: 'Selesaikan Mastery Challenge Stage I dengan akurasi ≥ 70%.',
    preferredTypes: ['true_false_not_given', 'evidence_identification', 'multiple_choice'],
    domainAffinity: ['environment', 'society_media'],
    playable: true,
    discoverCards: [
      {
        title: 'Aturan Emas True / False / Not Given',
        summary:
          'TRUE = teks secara eksplisit menyatakan makna yang sama. FALSE = teks secara eksplisit menyatakan hal yang berlawanan. NOT GIVEN = teks tidak cukup untuk memutuskan benar atau salah.',
        exampleText:
          'Teks: The survey included 420 urban households across two districts.\nKlaim A: Fewer than 500 households participated. (TRUE)\nKlaim B: More than half of participants were homeowners. (NOT GIVEN)',
        annotation: 'Status kepemilikan rumah tidak disebut sama sekali, sehingga Klaim B adalah NOT GIVEN—bukan FALSE.',
        tip: 'Untuk menjawab FALSE, Anda harus bisa menulis kalimat sanggahan tepat yang ada di dalam teks.',
      },
      {
        title: 'Fakta Terverifikasi vs Klaim Interpretatif',
        summary:
          'Perhatikan kata kerja pelaporan: "recorded" dan "measured" menunjukkan fakta data, sedangkan "suggests", "argues", dan "may indicate" menandakan klaim atau interpretasi.',
        exampleText:
          'While sensor logs recorded a 12% drop in emissions, analysts caution that seasonal weather shifts may explain part of the decline.',
        annotation: 'Penurunan 12% adalah fakta pengukuran; penyebabnya masih berupa hipotesis hati-hati.',
        tip: 'Jangan memperlakukan hipotesis penulis sebagai fakta absolut ketika menilai soal TFNG.',
      },
    ],
  },
];

export const FUTURE_READING_STAGES: FutureStageSummary[] = [
  {
    stage: 2,
    title: 'Stage II — Interpretation & Argument',
    targetCefr: 'B2+ → C1',
    objective: 'Memahami makna tersirat, sikap penulis, arsitektur argumen, serta integrasi bukti lintas paragraf.',
    chapters: [
      { number: 9, title: 'Inference & Implication', focus: 'Inferensi logis & makna tersirat' },
      { number: 10, title: "Author's Purpose", focus: 'Intensi retoris & jenis tulisan' },
      { number: 11, title: 'Tone, Attitude & Stance', focus: 'Hedging, modalitas & evaluasi' },
      { number: 12, title: 'Argument Architecture', focus: 'Klaim, premis & kesimpulan' },
      { number: 13, title: 'Logical Relationships', focus: 'Sebab–akibat, kontras & konsesi' },
      { number: 14, title: 'Paragraph Functions', focus: 'Matching headings tingkat lanjut' },
      { number: 15, title: 'Information Verification', focus: 'TFNG & Yes/No/Not Given mendalam' },
      { number: 16, title: 'Information Integration', focus: 'Koneksi bukti lintas paragraf' },
    ],
  },
  {
    stage: 3,
    title: 'Stage III — Critical Academic Literacy',
    targetCefr: 'C1',
    objective: 'Membaca kritis bukti riset, bias, asumsi tersembunyi, serta penalaran kuantitatif & statistik.',
    chapters: [
      { number: 17, title: 'Evaluating Evidence', focus: 'Reliabilitas & keterbatasan sumber' },
      { number: 18, title: 'Hidden Assumptions', focus: 'Premis implisit & presuposisi' },
      { number: 19, title: 'Bias & Framing', focus: 'Bahasa bermuatan & seleksi data' },
      { number: 20, title: 'Counterarguments', focus: 'Sanggahan & batasan argumen' },
      { number: 21, title: 'Abstract & Dense Prose', focus: 'Konsep abstrak & nominalisasi tinggi' },
      { number: 22, title: 'Research Literacy', focus: 'Metodologi, variabel & temuan' },
      { number: 23, title: 'Quantitative Reading', focus: 'Grafik, tabel & perbandingan data' },
      { number: 24, title: 'Statistical Reasoning', focus: 'Korelasi vs kausalitas & risiko' },
    ],
  },
  {
    stage: 4,
    title: 'Stage IV — Synthesis & Mastery',
    targetCefr: 'C1 / C2 Challenge',
    objective: 'Menyatukan perspektif lintas disiplin, presisi semantik, dan kesiapan penuh simulasi IELTS.',
    chapters: [
      { number: 25, title: 'Synthesising Perspectives', focus: 'Rekonsiliasi argumen berbeda' },
      { number: 26, title: 'Comparative Reading', focus: 'Perbandingan sumber & sudut pandang' },
      { number: 27, title: 'Semantic Precision', focus: 'Nuansa, konotasi & register' },
      { number: 28, title: 'Interdisciplinary Reading', focus: 'Transfer strategi lintas bidang' },
      { number: 29, title: 'Rhetorical Complexity', focus: 'Ambiguitas, ironi & argumen berlapis' },
      { number: 30, title: 'Integrated IELTS Challenges', focus: 'Asesmen gabungan tipe resmi' },
      { number: 31, title: 'Timed Academic Reading', focus: 'Prioritas teks & daya tahan ujian' },
      { number: 32, title: 'Reading Mastery Assessment', focus: 'Diagnosis kompetensi & remediasi' },
    ],
  },
];

export const FUTURE_WRITING_CHAPTERS: WritingChapterSummary[] = [
  { code: 'W01', task: 1, title: 'Understanding Visual Data', focus: 'Membaca grafik & sumbu' },
  { code: 'W02', task: 1, title: 'Selecting Key Features', focus: 'Memilih tren utama' },
  { code: 'W03', task: 1, title: 'Trends and Comparisons', focus: 'Komparasi kuantitatif' },
  { code: 'W04', task: 1, title: 'Processes and Diagrams', focus: 'Urutan tahapan' },
  { code: 'W05', task: 1, title: 'Maps and Spatial Changes', focus: 'Perubahan spasial' },
  { code: 'W06', task: 1, title: 'Grouping and Paragraphing', focus: 'Struktur laporan' },
  { code: 'W07', task: 1, title: 'Data Language and Grammar', focus: 'Presisi kalimat angka' },
  { code: 'W08', task: 1, title: 'Timed Task 1 Practice', focus: 'Simulasi 20 menit' },
  { code: 'W09', task: 2, title: 'Understanding Essay Prompts', focus: 'Dekonstruksi prompt' },
  { code: 'W10', task: 2, title: 'Thesis and Position', focus: 'Posisi argumen jelas' },
  { code: 'W11', task: 2, title: 'Paragraph Development', focus: 'Pengembangan ide' },
  { code: 'W12', task: 2, title: 'Argument and Evidence', focus: 'Dukungan logis' },
  { code: 'W13', task: 2, title: 'Counterarguments and Nuance', focus: 'Keseimbangan kritis' },
  { code: 'W14', task: 2, title: 'Coherence and Cohesion', focus: 'Alur antarkalimat' },
  { code: 'W15', task: 2, title: 'Lexical Resource and Grammar', focus: 'Variasi register' },
  { code: 'W16', task: 2, title: 'Timed Essay and Revision', focus: 'Simulasi 40 menit' },
];

export const SKILL_LABELS: Record<string, string> = {
  'structure.anatomy': 'Anatomi Teks',
  'structure.topic_sentence': 'Kalimat Topik',
  'comprehension.main_idea': 'Gagasan Utama',
  'comprehension.supporting_detail': 'Detail Pendukung',
  'strategy.skimming': 'Skimming',
  'strategy.scanning': 'Scanning',
  'cohesion.reference': 'Referensi & Pronomina',
  'cohesion.transitions': 'Transisi Logis',
  'vocab.context': 'Kosakata Kontekstual',
  'vocab.collocation': 'Kolokasi Akademik',
  'paraphrase.recognition': 'Pengenalan Parafrase',
  'paraphrase.equivalence': 'Kesetaraan Makna',
  'syntax.clauses': 'Klausa Kompleks',
  'syntax.nominalisation': 'Nominalisasi',
  'verification.fact_vs_claim': 'Fakta vs Klaim (TFNG)',
  'evidence.selection': 'Pemilihan Bukti',
};

export const EXERCISE_TYPE_LABELS: Record<string, string> = {
  multiple_choice: 'Multiple Choice',
  true_false_not_given: 'True / False / Not Given',
  matching_headings: 'Matching Headings',
  sentence_completion: 'Sentence Completion',
  summary_completion: 'Summary Completion',
  short_answer: 'Short Answer',
  vocabulary_in_context: 'Vocabulary in Context',
  evidence_identification: 'Evidence Identification',
};

export function getDomainById(id: string): DomainInfo {
  return ACADEMIC_DOMAINS.find((d) => d.id === id) ?? ACADEMIC_DOMAINS[0];
}

export function getChapterById(id: string): ChapterDefinition | undefined {
  return STAGE_1_CHAPTERS.find((c) => c.id === id);
}
