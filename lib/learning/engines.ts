import type {
  AttemptRecord,
  ErrorCategory,
  EvaluationResult,
  Passage,
  Question,
  UserResponse,
} from '@/lib/rhetora/types';
import { evaluateAnswer } from '@/lib/rhetora/evaluation';
import { SKILL_LABELS } from '@/lib/rhetora/curriculum';
import {
  getCanonicalEntity,
  getPrerequisitesFor,
} from '@/lib/graph';
import { resolveCanonicalCompetencyIdForSkill } from './question-groups';
import type {
  ExtensiveReadingPack,
  IntensiveAnnotationGuide,
  OrderedQuestionGroup,
  QuestionGroupDefinition,
  ReconstructionAspect,
  ReconstructionPrompt,
  ReconstructionRubricResult,
  RemediationRecommendation,
  StructuredAssessmentCriteria,
  TransferCheckPack,
} from './types';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'that', 'this',
  'these', 'those', 'it', 'its', 'they', 'their', 'which', 'who', 'whom', 'can', 'could',
  'may', 'might', 'will', 'would', 'should', 'have', 'has', 'had', 'not', 'no', 'more',
  'most', 'some', 'such', 'than', 'into', 'over', 'also', 'only', 'while', 'when',
  'dan', 'yang', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'dalam', 'adalah',
  'bahwa', 'atau', 'ini', 'itu', 'tidak', 'lebih', 'juga', 'karena', 'sebagai', 'oleh',
]);

const DISCOURSE_SIGNALS = [
  'however',
  'nevertheless',
  'nonetheless',
  'although',
  'whereas',
  'despite',
  'therefore',
  'consequently',
  'thereby',
  'for instance',
  'in contrast',
  'by contrast',
  'critics',
  'moreover',
  'furthermore',
];

const SYNONYM_EQUIVALENCE_GROUPS: string[][] = [
  ['reduce', 'cut', 'decrease', 'lower', 'decline', 'drop', 'limit', 'mengurangi', 'menurun', 'menurunkan', 'membatasi'],
  ['increase', 'grow', 'rise', 'expand', 'intensify', 'accelerate', 'meningkat', 'tumbuh', 'mempercepat'],
  ['cause', 'trigger', 'lead', 'result', 'produce', 'memicu', 'menyebabkan', 'menghasilkan'],
  ['evidence', 'data', 'study', 'research', 'finding', 'measurement', 'bukti', 'data', 'penelitian', 'temuan'],
  ['city', 'urban', 'municipal', 'metropolitan', 'kota', 'perkotaan'],
  ['policy', 'regulation', 'reform', 'governance', 'kebijakan', 'regulasi', 'reformasi'],
  ['cost', 'economic', 'financial', 'revenue', 'funding', 'biaya', 'ekonomi', 'pendapatan', 'dana'],
  ['risk', 'threat', 'vulnerability', 'hazard', 'risiko', 'ancaman', 'kerentanan'],
  ['memory', 'recall', 'cognition', 'learning', 'retention', 'memori', 'ingatan', 'belajar', 'retensi'],
  ['climate', 'environment', 'ecological', 'emission', 'sustainability', 'iklim', 'lingkungan', 'emisi'],
];

const RELATIONSHIP_MARKERS = [
  'because', 'since', 'therefore', 'thus', 'consequently', 'so that', 'leads to', 'causes',
  'however', 'although', 'despite', 'while', 'whereas', 'in contrast', 'rather than',
  'depends on', 'supports', 'contradicts', 'illustrates', 'for example',
  'karena', 'sebab', 'sehingga', 'akibatnya', 'oleh karena itu', 'namun', 'tetapi',
  'meskipun', 'walaupun', 'sedangkan', 'berbeda dengan', 'dibandingkan', 'mendukung', 'menunjukkan',
];

function tokenizeMeaningful(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4 && !STOPWORDS.has(t));
}

function expandConceptTokens(token: string): string[] {
  const norm = token.toLowerCase();
  const stem = norm.replace(/(ing|ed|es|s|ment|tion|ity)$/, '');
  const group = SYNONYM_EQUIVALENCE_GROUPS.find(
    (g) => g.includes(norm) || (stem.length >= 4 && g.some((w) => w.startsWith(stem)))
  );
  if (group) return [norm, ...(stem.length >= 4 ? [stem] : []), ...group];
  return stem.length >= 4 ? [norm, stem] : [norm];
}

// ---------------------------------------------------------------------------
// 1. Intensive Reading Engine
// ---------------------------------------------------------------------------

export function buildIntensiveAnnotationGuide(passage: Passage): IntensiveAnnotationGuide {
  return {
    passageId: passage.id,
    paragraphRoles: passage.paragraphs.map((para, idx) => {
      const sentences = para.text
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const topicSentence = sentences[0] ?? para.text;
      const lower = para.text.toLowerCase();
      const signals = DISCOURSE_SIGNALS.filter((sig) => lower.includes(sig));

      let roleSummary = 'Mengembangkan mekanisme, argumen, atau bukti pendukung utama.';
      if (idx === 0) {
        roleSummary = 'Memperkenalkan fenomena, konteks akademik, dan tesis awal bacaan.';
      } else if (signals.some((s) => ['however', 'nevertheless', 'despite', 'critics', 'in contrast'].includes(s))) {
        roleSummary = 'Menyajikan batasan, sudut pandang tandingan, atau kontras terhadap klaim sebelumnya.';
      } else if (idx === passage.paragraphs.length - 1) {
        roleSummary = 'Merangkum implikasi, sintesis kesimpulan, atau arah kebijakan/riset lanjutan.';
      }

      const cautionNote =
        signals.length > 0
          ? `Perhatikan penanda "${signals[0]}" karena sering membalik atau membatasi cakupan klaim.`
          : 'Pisahkan klaim kalimat topik dari angka atau contoh ilustratif di kalimat berikutnya.';

      return {
        label: para.label,
        roleSummary,
        topicSentence,
        discourseSignals: signals,
        cautionNote,
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// 2. Extensive Reading Engine
// ---------------------------------------------------------------------------

export function buildExtensiveReadingPack(
  passage: Passage,
  questions: Question[],
  preferredChapterId = 'ch02',
  aspect: ReconstructionAspect = 'main_argument'
): ExtensiveReadingPack {
  const passageQuestions = questions.filter(
    (q) => q.validationStatus === 'approved' && q.passageId === passage.id
  );
  // Global comprehension questions prioritized without fragmenting reading mid-passage
  const globalOrder = ['matching_headings', 'multiple_choice', 'summary_completion', 'true_false_not_given'];
  const globalCheckQuestions = [...passageQuestions]
    .sort((a, b) => {
      const ia = globalOrder.indexOf(a.type);
      const ib = globalOrder.indexOf(b.type);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .slice(0, 3);

  const chapterId = passageQuestions[0]?.chapterId ?? preferredChapterId;

  return {
    passage,
    chapterId,
    readingPurpose:
      'Baca seluruh teks secara utuh dari Paragraf A hingga akhir tanpa interupsi soal, tangkap alur argumen penulis, lalu uji pemahaman lewat cek global & rekonstruksi.',
    globalCheckQuestions,
    reflectionPrompts: [
      'Masalah atau pertanyaan akademik apa yang sedang dijawab penulis dalam teks ini?',
      'Bagaimana paragraf-paragraf tengah memperkuat, menguji, atau membatasi tesis awal?',
      'Bukti paling kuat apa yang tersisa di ingatan Anda sebelum melihat kembali teks?',
    ],
    reconstructionPrompt: buildReconstructionPrompt(passage, passageQuestions, aspect),
  };
}

// ---------------------------------------------------------------------------
// 3. Guided Practice Engine
// ---------------------------------------------------------------------------

export function describeGuidedPracticeStep(
  group: OrderedQuestionGroup,
  question: Question
): {
  strategyCue: string;
  allowHint: boolean;
} {
  const allowHint = group.learnerState !== 'retention';
  const strategyCue =
    group.learnerState === 'focus'
      ? `Fokus Awal (${group.definition.skillLabel}): gunakan petunjuk paragraf dan pastikan bukti tertulis persis di teks.`
      : group.learnerState === 'consolidation'
        ? `Konsolidasi (${group.definition.skillLabel}): coba jawab tanpa petunjuk terlebih dahulu lalu verifikasi alasan.`
        : `Penguatan Retensi: panggil kembali strategi inti tanpa bantuan sebelum mengecek bukti.`;
  if (!question.hintId) {
    return { strategyCue, allowHint: false };
  }
  return { strategyCue, allowHint };
}

// ---------------------------------------------------------------------------
// 4. Comprehension Reconstruction Engine
// ---------------------------------------------------------------------------

const ASPECT_LABELS: Record<ReconstructionAspect, { title: string; instruction: string }> = {
  main_argument: {
    title: 'Rekonstruksi Argumen Utama',
    instruction:
      'Jelaskan dengan kata-kata Anda sendiri argumen utama bacaan ini, mekanisme atau bukti kuncinya, dan bagaimana bagian teks saling terhubung.',
  },
  main_idea: {
    title: 'Rekonstruksi Gagasan Utama',
    instruction:
      'Rangkum gagasan inti teks tanpa menyalin detail sempit atau satu contoh saja.',
  },
  supporting_claims: {
    title: 'Rekonstruksi Klaim Pendukung',
    instruction:
      'Uraikan klaim-klaim pendukung penting yang membangun argumen penulis beserta buktinya.',
  },
  evidence_relationships: {
    title: 'Rekonstruksi Hubungan Bukti',
    instruction:
      'Jelaskan bagaimana data, studi, atau contoh dalam bacaan mendukung atau membatasi kesimpulan penulis.',
  },
  paragraph_functions: {
    title: 'Rekonstruksi Fungsi Paragraf',
    instruction:
      'Jelaskan peran masing-masing bagian paragraf dari pengantar hingga kesimpulan atau sanggahan.',
  },
  concept_relationships: {
    title: 'Rekonstruksi Hubungan Konsep',
    instruction:
      'Jelaskan relasi sebab-akibat, kontras, atau ketergantungan antarkonsep kunci di dalam teks.',
  },
  author_conclusions: {
    title: 'Rekonstruksi Kesimpulan Penulis',
    instruction:
      'Jelaskan kesimpulan atau implikasi utama yang diambil penulis beserta batasannya.',
  },
};

export function buildReconstructionPrompt(
  passage: Passage,
  questionsForPassage: Question[],
  aspect: ReconstructionAspect = 'main_argument'
): ReconstructionPrompt {
  const firstSentences = passage.paragraphs.map((p) => {
    const first = p.text.split(/(?<=[.!?])\s+/)[0] ?? p.text;
    return first.trim();
  });
  const quoteAnchors = questionsForPassage
    .filter((q) => q.evidenceQuote)
    .slice(0, 4)
    .map((q) => q.evidenceQuote.trim());

  const combined = [...firstSentences, ...quoteAnchors];
  // Extract representative non-empty concept anchor phrases (short phrases 4..9 words)
  const anchors = combined
    .map((s) => s.split(/\s+/).slice(0, 10).join(' '))
    .filter(Boolean)
    .slice(0, 5);

  const meta = ASPECT_LABELS[aspect];

  return {
    id: `recon-${passage.id}-${aspect}`,
    passageId: passage.id,
    passageTitle: passage.title,
    chapterId: questionsForPassage[0]?.chapterId ?? 'ch02',
    aspect,
    title: meta.title,
    instruction: `${meta.instruction} (Gunakan parafrase Anda sendiri dalam Bahasa Inggris atau Indonesia — fokus pada ketepatan makna & hubungan konsep, bukan hafalan kata persis.)`,
    expectedAnchors: anchors,
    keyParagraphLabels: passage.paragraphs.map((p) => p.label),
  };
}

export function evaluateReconstructionDeterministic(
  prompt: ReconstructionPrompt,
  passage: Passage,
  responseText: string
): ReconstructionRubricResult {
  const trimmed = responseText.trim();
  const words = trimmed ? trimmed.split(/\s+/) : [];
  const lower = trimmed.toLowerCase();
  const userTokens = new Set(tokenizeMeaningful(trimmed));

  // Build paragraph concept token sets grounded strictly in passage text
  const paragraphHits: string[] = [];
  let totalPassageKeyCoverage = 0;

  for (const para of passage.paragraphs) {
    const firstSentence = para.text.split(/(?<=[.!?])\s+/)[0] ?? para.text;
    const keyTokens = [...new Set(tokenizeMeaningful(firstSentence))].slice(0, 8);
    if (keyTokens.length === 0) continue;

    let matchedForPara = 0;
    for (const kt of keyTokens) {
      const variants = expandConceptTokens(kt);
      const hit = variants.some(
        (v) => userTokens.has(v) || (v.length >= 4 && lower.includes(v))
      );
      if (hit) matchedForPara += 1;
    }

    const ratio = matchedForPara / Math.min(4, keyTokens.length);
    if (ratio >= 0.3) {
      paragraphHits.push(para.label);
    }
    totalPassageKeyCoverage += Math.min(1, ratio);
  }

  const matchedAnchors: string[] = [];
  const missedAnchors: string[] = [];
  for (const anchor of prompt.expectedAnchors) {
    const anchorTokens = [...new Set(tokenizeMeaningful(anchor))];
    const hits = anchorTokens.filter((t) =>
      expandConceptTokens(t).some((v) => userTokens.has(v) || (v.length >= 4 && lower.includes(v)))
    ).length;
    const ratio = anchorTokens.length > 0 ? hits / anchorTokens.length : 0;
    if (ratio >= 0.25) {
      matchedAnchors.push(anchor);
    } else {
      missedAnchors.push(anchor);
    }
  }

  // Detect anti-copying: if user pasted >= 75% verbatim substring of passage, still note it as copy
  const normalizedPassage = passage.paragraphs.map((p) => p.text.toLowerCase()).join(' ');
  const isPureVerbatimCopy =
    words.length >= 12 &&
    normalizedPassage.includes(lower.replace(/\s+/g, ' ').slice(0, Math.min(lower.length, 90)));

  const relCount = RELATIONSHIP_MARKERS.filter((m) => lower.includes(m)).length;
  const anchorRatio =
    prompt.expectedAnchors.length > 0
      ? matchedAnchors.length / prompt.expectedAnchors.length
      : 0;
  const paraBreadth =
    passage.paragraphs.length > 0 ? paragraphHits.length / passage.paragraphs.length : 0;
  const lengthAdequacy = Math.min(1, words.length / 24);

  const mainPointAccuracy =
    words.length < 6
      ? 0.1
      : Number(
          Math.min(
            1,
            anchorRatio * 0.65 + (totalPassageKeyCoverage / Math.max(1, passage.paragraphs.length)) * 0.35
          ).toFixed(2)
        );

  const evidenceAlignment =
    words.length < 6
      ? 0.1
      : Number(Math.min(1, paraBreadth * 0.75 + anchorRatio * 0.25).toFixed(2));

  const relationshipClarity =
    words.length < 6
      ? 0.1
      : Number(Math.min(1, (relCount >= 2 ? 0.75 : relCount === 1 ? 0.5 : 0.25) + lengthAdequacy * 0.25).toFixed(2));

  const completeness =
    words.length < 6
      ? 0.1
      : Number(Math.min(1, lengthAdequacy * 0.5 + paraBreadth * 0.5).toFixed(2));

  const rawOverall =
    mainPointAccuracy * 0.35 +
    evidenceAlignment * 0.25 +
    relationshipClarity * 0.2 +
    completeness * 0.2;

  const overallScore = Number(
    (isPureVerbatimCopy ? Math.min(rawOverall, 0.58) : rawOverall).toFixed(2)
  );
  const passed = overallScore >= 0.6 && !isPureVerbatimCopy;

  const strengths: string[] = [];
  const gaps: string[] = [];

  if (mainPointAccuracy >= 0.6) {
    strengths.push('Menangkap konsep inti teks tanpa harus meniru kata-kata persis.');
  } else {
    gaps.push('Gagasan sentral teks belum tercakup jelas—kaitkan ulang dengan argumen pembuka dan kesimpulan.');
  }

  if (paragraphHits.length >= Math.max(2, Math.floor(passage.paragraphs.length / 2))) {
    strengths.push(`Mencakup progresi lintas paragraf (${paragraphHits.join(', ')}).`);
  } else {
    gaps.push('Cakupan masih terpusat pada satu bagian; jelaskan bagaimana paragraf lain mendukung atau membatasi klaim.');
  }

  if (relCount >= 1) {
    strengths.push('Sudah menandai relasi logis antar gagasan (sebab-akibat, kontras, atau batasan).');
  } else {
    gaps.push('Tambahkan penghubung relasi makna (misalnya karena, namun, meskipun, atau dampaknya).');
  }

  if (isPureVerbatimCopy) {
    gaps.push('Penjelasan tampak menyalin langsung kalimat bacaan; latih parafrase dengan struktur kalimat sendiri.');
  }

  const suggestedCitations = passage.paragraphs
    .filter((p) => !paragraphHits.includes(p.label))
    .slice(0, 2)
    .map((p) => `Paragraf ${p.label}: ${(p.text.split(/(?<=[.!?])\s+/)[0] ?? '').trim()}`);

  const feedbackSummary = passed
    ? `Rekonstruksi kuat (${Math.round(overallScore * 100)}%). Pemahaman Anda mencakup ${paragraphHits.length}/${passage.paragraphs.length} paragraf utama secara bermakna.`
    : `Pemahaman awal (${Math.round(overallScore * 100)}%). Perkuat poin yang terlewat di ${suggestedCitations.length > 0 ? suggestedCitations.map((s) => s.split(':')[0]).join(' & ') : 'paragraf pendukung'} dengan kalimat Anda sendiri.`;

  return {
    mainPointAccuracy,
    evidenceAlignment,
    relationshipClarity,
    completeness,
    overallScore,
    passed,
    mode: 'deterministic_passage_grounded',
    strengths,
    gaps,
    matchedAnchors,
    missedAnchors,
    suggestedCitations,
    feedbackSummary,
  };
}

// ---------------------------------------------------------------------------
// 5. Assessment Engine (Objective + Structured Criteria)
// ---------------------------------------------------------------------------

export function evaluateStructuredAttempt(
  question: Question,
  response: UserResponse,
  usedHint: boolean,
  scaffolded = false
): {
  evaluation: EvaluationResult;
  criteria: StructuredAssessmentCriteria;
} {
  const evaluation = evaluateAnswer(question, response);
  const assistanceUsage: StructuredAssessmentCriteria['assistanceUsage'] = usedHint
    ? 'hint_used'
    : scaffolded
      ? 'scaffolded'
      : 'none';

  const reasoningQuality = evaluation.correct
    ? usedHint
      ? 0.78
      : 1
    : evaluation.score > 0
      ? Number((0.45 + evaluation.score * 0.35).toFixed(2))
      : 0.2;

  const evidenceUsage =
    question.type === 'evidence_identification'
      ? evaluation.score
      : evaluation.correct
        ? 1
        : evaluation.errorCategory === 'evidence_mismatch'
          ? 0.15
          : 0.45;

  const completeness =
    evaluation.errorCategory === 'incomplete_answer'
      ? 0
      : evaluation.errorCategory === 'word_limit_exceeded'
        ? 0.5
        : evaluation.score > 0
          ? 1
          : 0.8;

  return {
    evaluation,
    criteria: {
      correctness: evaluation.score,
      reasoningQuality,
      evidenceUsage,
      completeness,
      independentPerformance: evaluation.correct && !usedHint && !scaffolded,
      assistanceUsage,
    },
  };
}

// ---------------------------------------------------------------------------
// 6. Adaptive Remediation Engine
// ---------------------------------------------------------------------------

export function buildAdaptiveRemediation(
  targetSkillId: string,
  allGroups: QuestionGroupDefinition[],
  attempts: AttemptRecord[],
  learnerId = 'default_learner'
): RemediationRecommendation {
  const canonicalId = resolveCanonicalCompetencyIdForSkill(targetSkillId);
  const prerequisites = getPrerequisitesFor(canonicalId);
  const targetLabel = SKILL_LABELS[targetSkillId] ?? targetSkillId;

  const learnerAttempts = attempts.filter(
    (a) => (a.learnerId ?? 'default_learner') === learnerId && a.skillId === targetSkillId
  );
  const lastError = [...learnerAttempts]
    .reverse()
    .find((a) => !a.correct && a.errorCategory)?.errorCategory;

  const prereqSkillIds = prerequisites
    .map((e) => e.curriculumSkillId)
    .filter((id): id is string => Boolean(id));
  const prereqCanonicalIds = new Set(prerequisites.map((e) => e.id));

  // Match prerequisite Question Groups via skillId, canonical competencyId, or evidence alignment
  const prerequisiteGroups = allGroups.filter(
    (g) =>
      prereqSkillIds.includes(g.skillId) ||
      prereqCanonicalIds.has(g.competencyId) ||
      (prereqSkillIds.includes('evidence.selection') &&
        g.exerciseType === 'evidence_identification') ||
      (prereqSkillIds.length === 0 && g.competencyId === canonicalId && g.skillId !== targetSkillId)
  );

  const entity = getCanonicalEntity(canonicalId);
  const rationale =
    prereqSkillIds.length > 0
      ? `Kesulitan berulang pada ${targetLabel} sering berakar pada prasyarat ${prerequisites.map((p) => p.labelId).join(' & ')}. Latih Question Group prasyarat terlebih dahulu.`
      : `Perkuat ${entity?.labelId ?? targetLabel} lewat latihan terstruktur sebelum kembali ke soal target.`;

  return {
    targetSkillId,
    targetSkillLabel: targetLabel,
    canonicalCompetencyId: canonicalId,
    errorPatternId: lastError,
    prerequisiteSkillIds: prereqSkillIds,
    prerequisiteGroups,
    rationale,
  };
}

// ---------------------------------------------------------------------------
// 7. Transfer Assessment Engine
// ---------------------------------------------------------------------------

export function buildTransferCheckPack(
  skillId: string,
  passages: Passage[],
  questions: Question[],
  attempts: AttemptRecord[],
  learnerId = 'default_learner',
  limit = 4
): TransferCheckPack {
  const approvedPassages = passages.filter((p) => p.validationStatus === 'approved');
  const approvedPassageMap = new Map(approvedPassages.map((p) => [p.id, p]));
  const seenPassageIds = [
    ...new Set(
      attempts
        .filter((a) => (a.learnerId ?? 'default_learner') === learnerId)
        .map((a) => a.passageId)
    ),
  ];
  const seenSet = new Set(seenPassageIds);

  const skillQuestions = questions.filter(
    (q) =>
      q.validationStatus === 'approved' &&
      q.skillId === skillId &&
      approvedPassageMap.has(q.passageId)
  );

  const unseenQuestions = skillQuestions
    .filter((q) => !seenSet.has(q.passageId))
    .sort((a, b) => a.passageId.localeCompare(b.passageId) || a.id.localeCompare(b.id));

  // Fallback only to same-chapter / different-passage questions if learner already answered every passage for that skill
  const transferQuestions =
    unseenQuestions.length > 0
      ? unseenQuestions.slice(0, limit)
      : skillQuestions
          .slice()
          .sort((a, b) => a.passageId.localeCompare(b.passageId) || a.id.localeCompare(b.id))
          .slice(0, limit);

  const unseenPassages = [...new Set(transferQuestions.map((q) => q.passageId))]
    .map((id) => approvedPassageMap.get(id))
    .filter((p): p is Passage => Boolean(p));

  const isGenuineUnseenTransfer = unseenQuestions.length > 0;
  const skillLabel = SKILL_LABELS[skillId] ?? skillId;

  return {
    skillId,
    skillLabel,
    seenPassageIds,
    unseenPassages,
    transferQuestions,
    isGenuineUnseenTransfer,
    explanation: isGenuineUnseenTransfer
      ? `Menguji transfer nyata untuk ${skillLabel} pada ${unseenPassages.length} teks baru yang belum pernah Anda kerjakan.`
      : `Seluruh teks untuk ${skillLabel} sudah pernah Anda latih — menampilkan ulang konteks paling berjarak (buat passage baru via Generator AI untuk transfer segar).`,
  };
}
