import type {
  CompetencyId,
  CompetencyMeta,
  ContextFamily,
  LegacyCompetencyId,
  MatDifficultyLevel,
  MatErrorCategory,
  MatQuestionType,
} from './types';

export const CORE_COMPETENCIES: CompetencyId[] = [
  'VOC_COL',
  'GRAMMAR',
  'PARAPHRASE',
  'COHESION',
  'MAIN_IDEA',
  'SCAN_EVIDENCE',
  'INFERENCE_CRIT',
  'APPLIED_COMM',
];

export const LEGACY_TO_NEW_COMPETENCY: Record<LegacyCompetencyId, CompetencyId> = {
  VOC: 'VOC_COL',
  COL: 'VOC_COL',
  PHR: 'APPLIED_COMM',
  IDM: 'PARAPHRASE',
  CTX: 'INFERENCE_CRIT',
};

export const COMPETENCY_META: Record<CompetencyId, CompetencyMeta> = {
  VOC_COL: {
    id: 'VOC_COL',
    sectionLabel: 'Cluster 1',
    nameEn: 'Vocabulary & Collocations',
    nameId: 'Kosakata & Kolokasi',
    objectiveId:
      'Menguasai kosakata kontekstual, sinonim, kolokasi alami, word family, afiks, serta nuansa makna dan register.',
    targetCount: 50,
  },
  GRAMMAR: {
    id: 'GRAMMAR',
    sectionLabel: 'Cluster 2',
    nameEn: 'Grammar & Sentence Structure',
    nameId: 'Tata Bahasa & Struktur Kalimat',
    objectiveId:
      'Menguasai kesesuaian subjek-verba, tenses, klausa kompleks, pasif, kondisional, dan ketepatan konstruksi kalimat.',
    targetCount: 50,
  },
  PARAPHRASE: {
    id: 'PARAPHRASE',
    sectionLabel: 'Cluster 3',
    nameEn: 'Paraphrasing & Semantic Equivalence',
    nameId: 'Parafrasa & Kesetaraan Makna',
    objectiveId:
      'Mengenali kesetaraan makna lintas struktur aktif-pasif, pergeseran register, substitusi leksikal, dan parafrasa yang keliru.',
    targetCount: 50,
  },
  COHESION: {
    id: 'COHESION',
    sectionLabel: 'Cluster 4',
    nameEn: 'Cohesion, Coherence & Reference',
    nameId: 'Kohesi, Koherensi & Rujukan',
    objectiveId:
      'Melacak rujukan pronomina/demonstrativa, kata transisi, hubungan sebab-akibat, kontras, dan alur logis antarkalimat.',
    targetCount: 50,
  },
  MAIN_IDEA: {
    id: 'MAIN_IDEA',
    sectionLabel: 'Cluster 5',
    nameEn: 'Main Ideas, Purpose & Text Structure',
    nameId: 'Gagasan Utama & Struktur Teks',
    objectiveId:
      'Menentukan kalimat topik, gagasan utama, fungsi paragraf, judul tepat, serta membedakan klaim inti dari detail minor.',
    targetCount: 50,
  },
  SCAN_EVIDENCE: {
    id: 'SCAN_EVIDENCE',
    sectionLabel: 'Cluster 6',
    nameEn: 'Scanning, Specific Information & Evidence',
    nameId: 'Pemindaian, Info Spesifik & Bukti',
    objectiveId:
      'Menemukan detail eksplisit, mencocokkan pernyataan dengan fakta teks pendek, serta memilih kalimat bukti pendukung.',
    targetCount: 50,
  },
  INFERENCE_CRIT: {
    id: 'INFERENCE_CRIT',
    sectionLabel: 'Cluster 7',
    nameEn: 'Inference, Argumentation & Critical Reading',
    nameId: 'Inferensi, Argumen & Membaca Kritis',
    objectiveId:
      'Menangkap makna tersirat, nada penulis, hubungan klaim-bukti, kontradiksi, dan fondasi True / False / Not Given.',
    targetCount: 50,
  },
  APPLIED_COMM: {
    id: 'APPLIED_COMM',
    sectionLabel: 'Cluster 8',
    nameEn: 'Applied Language: Writing & Functional Communication',
    nameId: 'Bahasa Terapan: Menulis & Komunikasi',
    objectiveId:
      'Meningkatkan kejelasan dan keringkasan tulisan sekaligus memilih respons fungsional yang tepat dalam percakapan kerja maupun akademik.',
    targetCount: 50,
  },
};

export const CONTEXT_FAMILY_META: Record<
  ContextFamily,
  { id: ContextFamily; labelId: string; targetShare: number; targetCount: number }
> = {
  natural_sciences: {
    id: 'natural_sciences',
    labelId: 'Ilmu Alam & Hayati',
    targetShare: 0.2,
    targetCount: 80,
  },
  tech_engineering_math: {
    id: 'tech_engineering_math',
    labelId: 'Teknologi, Teknik & Matematika',
    targetShare: 0.15,
    targetCount: 60,
  },
  social_humanities: {
    id: 'social_humanities',
    labelId: 'Ilmu Sosial & Humaniora',
    targetShare: 0.2,
    targetCount: 80,
  },
  law_gov_econ_biz: {
    id: 'law_gov_econ_biz',
    labelId: 'Hukum, Kebijakan, Ekonomi & Bisnis',
    targetShare: 0.15,
    targetCount: 60,
  },
  everyday_work_edu: {
    id: 'everyday_work_edu',
    labelId: 'Kehidupan Sehari-hari, Pendidikan & Kerja',
    targetShare: 0.3,
    targetCount: 120,
  },
};

export const DIFFICULTY_META: Record<
  MatDifficultyLevel,
  { level: MatDifficultyLevel; name: string; descriptionId: string }
> = {
  1: {
    level: 1,
    name: 'Mudah',
    descriptionId: 'Pengenalan dasar: kosakata umum, struktur lugas, dan fakta eksplisit.',
  },
  2: {
    level: 2,
    name: 'Mudah-Menengah',
    descriptionId: 'Aplikasi dasar: konteks kalimat, parafrasa sederhana, dan dialog singkat.',
  },
  3: {
    level: 3,
    name: 'Menengah-Sulit',
    descriptionId: 'Interpretasi kontekstual: klausa kompleks, nuansa, dan hubungan implisit.',
  },
  4: {
    level: 4,
    name: 'Sulit-Lanjut',
    descriptionId: 'Pemahaman analitis: perbedaan makna halus dan banyak petunjuk saling terkait.',
  },
  5: {
    level: 5,
    name: 'Lanjut',
    descriptionId: 'Pemrosesan canggih: presisi akademik, sintaksis kompleks, dan inferensi tajam.',
  },
};

export const QUESTION_TYPE_LABELS: Record<MatQuestionType, { labelEn: string; labelId: string }> = {
  contextual_vocabulary: { labelEn: 'Contextual Vocabulary', labelId: 'Kosakata Kontekstual' },
  expression_recognition: { labelEn: 'Expression Recognition', labelId: 'Pengenalan Ekspresi' },
  collocation_matching: { labelEn: 'Collocation Matching', labelId: 'Kecocokan Kolokasi' },
  sentence_completion: { labelEn: 'Sentence Completion', labelId: 'Lengkapi Kalimat' },
  meaning_in_context: { labelEn: 'Meaning in Context', labelId: 'Makna dalam Konteks' },
  quick_response: { labelEn: 'Quick Response', labelId: 'Respon Cepat' },
  synonym_selection: { labelEn: 'Synonym Selection', labelId: 'Pilihan Sinonim' },
  contextual_interpretation: {
    labelEn: 'Contextual Interpretation',
    labelId: 'Interpretasi Konteks',
  },
  error_identification: { labelEn: 'Error Identification', labelId: 'Identifikasi Kesalahan' },
  paraphrase_selection: { labelEn: 'Paraphrase Selection', labelId: 'Pilihan Parafrasa' },
  reference_tracking: { labelEn: 'Reference Tracking', labelId: 'Pelacakan Rujukan' },
  transition_choice: { labelEn: 'Transition Choice', labelId: 'Pilihan Transisi Logis' },
  main_idea_heading: { labelEn: 'Main Idea & Heading', labelId: 'Gagasan Utama & Judul' },
  evidence_locating: { labelEn: 'Evidence & Detail', labelId: 'Bukti & Detail Teks' },
  best_response: { labelEn: 'Best Functional Response', labelId: 'Respons Situasional Terbaik' },
  sentence_ordering: { labelEn: 'Sentence Ordering & Revision', labelId: 'Urutan & Revisi Kalimat' },
};

export const ERROR_GUIDANCE_ID: Record<MatErrorCategory, string> = {
  literal_misinterpretation:
    'Hati-hati: ekspresi ini bersifat idiomatis/kontekstual, jangan menerjemahkan kata per kata secara harfiah.',
  collocation_mismatch:
    'Pasangan kata tersebut kurang alami dalam bahasa Inggris. Perhatikan kombinasi kata yang lazim dipakai.',
  nuance_confusion:
    'Maknanya hampir dekat, tetapi nuansa formalitas, kepastian, atau intensitasnya berbeda di konteks ini.',
  false_synonym:
    'Kata ini sering dikira sinonim langsung, padahal maknanya meleset dari struktur atau konteks kalimat.',
  context_missed:
    'Perhatikan petunjuk sebab-akibat, kontras, atau batasan di dalam stimulus sebelum memilih jawaban.',
  spelling_or_form:
    'Cek kembali ejaan, kelas kata, atau bentuk kata yang paling tepat untuk mengisi celah kalimat.',
  distractor_trap:
    'Opsi ini sengaja dibuat mirip di permukaan (surface match); uji makna kalimat secara utuh.',
  incomplete_answer: 'Isi atau pilih jawaban terlebih dahulu sebelum mengirim.',
  grammar_agreement:
    'Periksa kesesuaian subjek-verba, tenses, klausa, atau bentuk pasif pada struktur kalimat.',
  reference_ambiguity:
    'Telusuri kembali kata benda atau gagasan sebelumnya yang benar-benar dirujuk oleh pronomina/demonstrativa tersebut.',
  cohesion_mismatch:
    'Pilih kata hubung atau transisi yang benar-benar mencerminkan hubungan logis (kontras, sebab-akibat, atau tambahan).',
  overgeneralization:
    'Hati-hati terhadap klaim yang terlalu mutlak ("always", "all", "never") padahal teks hanya menyebut sebagian atau kecenderungan.',
  register_mismatch:
    'Perhatikan tingkat kesopanan, formalitas, dan tujuan komunikasi antara pembicara atau pembaca.',
};

export interface MatriculationConfig {
  promotionStreakRequired: number;
  probeQuestionCount: number;
  probePassRequired: number;
  provisionalAccuracyThreshold: number;
  provisionalMinValidSamples: number;
  provisionalMinFormats: number;
  provisionalMinContexts: number;
  retentionQuestionCount: number;
  retentionAccuracyThreshold: number;
  retentionDelayMs: number;
  lowWatermarkThreshold: number;
  replenishmentBatchSize: number;
  maxPromptWordsOrdinary: number;
  maxPromptWordsContextual: number;
  maxStimulusWords: number;
  duplicateSimilarityThreshold: number;
  defaultSessionSize: number;
  diagnosticTargetSize: number;
  allocationRatios: {
    targeted: number;
    progression: number;
    retention: number;
  };
}

export const DEFAULT_MATRICULATION_CONFIG: MatriculationConfig = {
  promotionStreakRequired: 5,
  probeQuestionCount: 3,
  probePassRequired: 2,
  provisionalAccuracyThreshold: 85,
  provisionalMinValidSamples: 10,
  provisionalMinFormats: 2,
  provisionalMinContexts: 2,
  retentionQuestionCount: 5,
  retentionAccuracyThreshold: 80,
  retentionDelayMs: 24 * 60 * 60 * 1000,
  lowWatermarkThreshold: 5,
  replenishmentBatchSize: 10,
  maxPromptWordsOrdinary: 28,
  maxPromptWordsContextual: 38,
  maxStimulusWords: 95,
  duplicateSimilarityThreshold: 0.78,
  defaultSessionSize: 12,
  diagnosticTargetSize: 24,
  allocationRatios: {
    targeted: 0.6,
    progression: 0.25,
    retention: 0.15,
  },
};

export const TARGET_DIFFICULTY_DISTRIBUTION_PER_CLUSTER: Record<MatDifficultyLevel, number> = {
  1: 10,
  2: 10,
  3: 10,
  4: 10,
  5: 10,
};
