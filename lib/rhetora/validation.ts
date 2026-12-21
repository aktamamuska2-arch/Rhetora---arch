import type { Passage, Question, ValidationResult } from './types';
import { countWords } from './evaluation';

const VALID_TFNG = new Set(['TRUE', 'FALSE', 'NOT GIVEN']);

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"'’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function validatePassage(passage: Passage): ValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  if (!passage.id.trim()) issues.push('ID passage kosong.');
  if (!passage.title.trim()) issues.push('Judul passage kosong.');
  if (!passage.paragraphs || passage.paragraphs.length < 3) {
    issues.push('Passage harus memiliki minimal 3 paragraf.');
  }

  const labels = new Set<string>();
  let totalWords = 0;
  for (const para of passage.paragraphs) {
    if (!para.label.trim()) issues.push('Ada paragraf tanpa label.');
    if (labels.has(para.label)) issues.push(`Label paragraf duplikat: ${para.label}.`);
    labels.add(para.label);
    const wc = countWords(para.text);
    if (wc < 35) warnings.push(`Paragraf ${para.label} cukup pendek (${wc} kata).`);
    totalWords += wc;
  }

  if (totalWords < 180) {
    issues.push(`Jumlah kata passage terlalu pendek (${totalWords} kata; minimal 180).`);
  }

  return { valid: issues.length === 0, issues, warnings };
}

export function validateQuestion(question: Question, passage: Passage): ValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  if (!question.id.trim()) issues.push('ID soal kosong.');
  if (question.passageId !== passage.id) {
    issues.push(`passageId (${question.passageId}) tidak cocok dengan passage (${passage.id}).`);
  }
  if (!question.skillId.trim()) issues.push('skillId kosong.');
  if (!question.prompt.trim() || question.prompt.trim().length < 10) {
    issues.push('Teks pertanyaan terlalu pendek atau kosong.');
  }
  if (!question.explanationId.trim() || question.explanationId.trim().length < 15) {
    issues.push('Penjelasan jawaban terlalu singkat atau kosong.');
  }

  const targetParagraph = passage.paragraphs.find(
    (p) => p.label.toUpperCase() === question.evidenceParagraph.toUpperCase()
  );
  if (!targetParagraph) {
    issues.push(`Paragraf bukti "${question.evidenceParagraph}" tidak ditemukan pada passage.`);
  } else {
    const quote = normalizeForMatch(question.evidenceQuote);
    const body = normalizeForMatch(targetParagraph.text);
    if (!quote || quote.length < 8) {
      issues.push('Kutipan bukti (evidenceQuote) terlalu pendek atau kosong.');
    } else if (!body.includes(quote)) {
      issues.push(
        `Kutipan bukti tidak ditemukan secara eksak pada Paragraf ${targetParagraph.label}.`
      );
    }
  }

  if (question.type === 'multiple_choice' || question.type === 'vocabulary_in_context') {
    if (!question.options || question.options.length < 4) {
      issues.push('Pilihan ganda harus memiliki minimal 4 opsi.');
    } else {
      const optionIds = new Set<string>();
      const optionTexts = new Set<string>();
      for (const opt of question.options) {
        const oid = opt.id.trim().toUpperCase();
        const txt = normalizeForMatch(opt.text);
        if (!txt) issues.push(`Teks opsi ${oid} kosong.`);
        if (optionIds.has(oid)) issues.push(`ID opsi duplikat: ${oid}.`);
        if (optionTexts.has(txt)) issues.push(`Teks opsi duplikat terdeteksi pada ${oid}.`);
        optionIds.add(oid);
        optionTexts.add(txt);
      }
      if (!optionIds.has(question.correctAnswer.trim().toUpperCase())) {
        issues.push(`Kunci jawaban "${question.correctAnswer}" tidak ada di daftar opsi.`);
      }
    }
  }

  if (question.type === 'true_false_not_given') {
    if (!VALID_TFNG.has(question.correctAnswer)) {
      issues.push(`Kunci jawaban TFNG tidak valid: "${question.correctAnswer}".`);
    }
  }

  if (question.type === 'matching_headings') {
    if (question.headingPool.length < question.targetParagraphs.length) {
      issues.push('Jumlah heading dalam pool harus ≥ jumlah paragraf target.');
    }
    const poolIds = new Set(question.headingPool.map((h) => h.id));
    for (const paraLabel of question.targetParagraphs) {
      if (!passage.paragraphs.some((p) => p.label === paraLabel)) {
        issues.push(`Target paragraf ${paraLabel} tidak ada di passage.`);
      }
      const mapped = question.correctAnswer[paraLabel];
      if (!mapped || !poolIds.has(mapped)) {
        issues.push(`Kunci heading untuk paragraf ${paraLabel} tidak valid.`);
      }
    }
    const assigned = question.targetParagraphs.map((p) => question.correctAnswer[p]);
    if (new Set(assigned).size !== assigned.length) {
      issues.push('Satu heading digunakan lebih dari sekali pada kunci jawaban.');
    }
  }

  if (
    question.type === 'sentence_completion' ||
    question.type === 'summary_completion' ||
    question.type === 'short_answer'
  ) {
    if (question.wordLimit < 1 || question.wordLimit > 6) {
      issues.push(`Batas kata (${question.wordLimit}) harus antara 1 sampai 6.`);
    }
    const answerWords = countWords(question.correctAnswer);
    if (answerWords === 0) {
      issues.push('Kunci jawaban completion kosong.');
    } else if (answerWords > question.wordLimit) {
      issues.push(
        `Kunci jawaban "${question.correctAnswer}" (${answerWords} kata) melebihi wordLimit (${question.wordLimit}).`
      );
    }
    if (
      (question.type === 'sentence_completion' || question.type === 'summary_completion') &&
      (!question.contextText || !question.contextText.includes('____'))
    ) {
      issues.push('Teks konteks completion wajib menyertakan penanda "____".');
    }
    if (question.acceptableAnswers.length === 0) {
      warnings.push('Tidak ada variasi jawaban alternatif (acceptableAnswers).');
    }
  }

  if (question.type === 'evidence_identification') {
    if (!passage.paragraphs.some((p) => p.label === question.correctAnswer)) {
      issues.push(`Kunci paragraf "${question.correctAnswer}" tidak ada di passage.`);
    }
  }

  return { valid: issues.length === 0, issues, warnings };
}

export function validateQuestionBatch(
  passage: Passage,
  questions: Question[]
): {
  passageValidation: ValidationResult;
  approved: Question[];
  rejected: Question[];
} {
  const passageValidation = validatePassage(passage);
  const approved: Question[] = [];
  const rejected: Question[] = [];

  const seenIds = new Set<string>();
  for (const q of questions) {
    const res = validateQuestion(q, passage);
    const issues = [...res.issues];
    if (seenIds.has(q.id)) {
      issues.push(`ID soal duplikat dalam batch: ${q.id}.`);
    }
    seenIds.add(q.id);
    if (!passageValidation.valid) {
      issues.push('Passage induk tidak lulus validasi.');
    }

    if (issues.length === 0) {
      approved.push({
        ...q,
        validationStatus: 'approved',
        validationIssues: [],
      });
    } else {
      rejected.push({
        ...q,
        validationStatus: 'rejected',
        validationIssues: issues,
      });
    }
  }

  return { passageValidation, approved, rejected };
}
