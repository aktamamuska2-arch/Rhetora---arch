import type {
  CompetencyId,
  CompetencyMeta,
  MatDifficultyLevel,
  MatErrorCategory,
  MatQuestionType,
} from './types';

export const CORE_COMPETENCIES: CompetencyId[] = ['VOC', 'PHR', 'IDM', 'COL', 'CTX'];

export const COMPETENCY_META: Record<CompetencyId, CompetencyMeta> = {
  VOC: {
    id: 'VOC',
    sectionLabel: 'Section A',
    nameEn: 'Core Vocabulary',
    nameId: 'Kosakata Inti',
    objectiveId: 'Memahami makna, sinonim, nuansa, dan penggunaan kosakata dalam konteks nyata.',
  },
  PHR: {
    id: 'PHR',
    sectionLabel: 'Section B',
    nameEn: 'Phrasal Verbs',
    nameId: 'Verba Frasal',
    objectiveId: 'Memahami makna non-harfiah verba frasal lintas konteks kalimat.',
  },
  IDM: {
    id: 'IDM',
    sectionLabel: 'Section C',
    nameEn: 'Idioms & Expressions',
    nameId: 'Idiom & Ekspresi',
    objectiveId: 'Menangkap makna ekspresi tetap dan ungkapan idiomatik secara langsung.',
  },
  COL: {
    id: 'COL',
    sectionLabel: 'Section D',
    nameEn: 'Collocations',
    nameId: 'Kolokasi Alami',
    objectiveId: 'Mengenali pasangan kata bahasa Inggris yang natural dan akurat.',
  },
  CTX: {
    id: 'CTX',
    sectionLabel: 'Section E',
    nameEn: 'Contextual Inference',
    nameId: 'Inferensi Konteks',
    objectiveId: 'Menyimpulkan maksud implisit kata atau frasa langsung dari petunjuk kalimat.',
  },
};

export const DIFFICULTY_META: Record<
  MatDifficultyLevel,
  { level: MatDifficultyLevel; name: string; descriptionId: string }
> = {
  1: {
    level: 1,
    name: 'Mudah',
    descriptionId: 'Kosakata umum dan makna langsung dalam kalimat sederhana.',
  },
  2: {
    level: 2,
    name: 'Mudah-Menengah',
    descriptionId: 'Ekspresi umum dan pemahaman konteks dasar sehari-hari.',
  },
  3: {
    level: 3,
    name: 'Menengah-Sulit',
    descriptionId: 'Nuansa makna, kolokasi alami, dan konteks akademik ringan.',
  },
  4: {
    level: 4,
    name: 'Sulit-Lanjut',
    descriptionId: 'Idiom, makna implisit, serta kosakata abstrak.',
  },
  5: {
    level: 5,
    name: 'Lanjut',
    descriptionId: 'Ekspresi kompleks, penggunaan presisi, dan inferensi tajam.',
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
};

export const ERROR_GUIDANCE_ID: Record<MatErrorCategory, string> = {
  literal_misinterpretation:
    'Hati-hati: ekspresi ini bersifat idiomatis, jangan menerjemahkan kata per kata secara harfiah.',
  collocation_mismatch:
    'Pasangan kata tersebut kurang alami dalam bahasa Inggris. Perhatikan kombinasi kata yang lazim dipakai penutur asli.',
  nuance_confusion:
    'Maknanya hampir dekat, tetapi nuansa formalitas atau intensitasnya berbeda di konteks ini.',
  false_synonym:
    'Kata ini sering dikira sinonim langsung, padahal artinya tidak cocok pada konteks kalimat ini.',
  context_missed:
    'Perhatikan petunjuk sebab-akibat atau kontras di dalam kalimat sebelum memilih arti.',
  spelling_or_form:
    'Cek kembali ejaan atau bentuk kata yang paling tepat untuk mengisi celah kalimat.',
  distractor_trap:
    'Opsi ini sengaja dibuat mirip secara permukaan; fokus pada fungsi utama ekspresi dalam kalimat.',
  incomplete_answer: 'Isi jawaban singkat terlebih dahulu sebelum mengirim.',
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
  // 24 hours delayed retention check (tests can inject custom `nowMs`).
  retentionDelayMs: 24 * 60 * 60 * 1000,
  lowWatermarkThreshold: 5,
  replenishmentBatchSize: 10,
  maxPromptWordsOrdinary: 18,
  maxPromptWordsContextual: 26,
  duplicateSimilarityThreshold: 0.78,
  defaultSessionSize: 10,
  diagnosticTargetSize: 20,
  allocationRatios: {
    targeted: 0.6,
    progression: 0.25,
    retention: 0.15,
  },
};

export const INITIAL_DIFFICULTY_DISTRIBUTION: Record<MatDifficultyLevel, number> = {
  1: 15,
  2: 20,
  3: 25,
  4: 20,
  5: 20,
};
