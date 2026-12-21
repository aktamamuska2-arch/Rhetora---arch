import type {
  ErrorCategory,
  EvaluationResult,
  Question,
  UserResponse,
} from './types';

export function normalizeTextAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[“”"'.,;:!?()[\]{}]/g, '')
    .replace(/\s+/g, ' ');
}

export function countWords(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function classifyTfngError(expected: string, given: string): ErrorCategory {
  if (expected === 'FALSE' && given === 'NOT GIVEN') return 'tfng_false_vs_not_given';
  if (expected === 'NOT GIVEN' && given === 'FALSE') return 'tfng_false_vs_not_given';
  if (expected === 'TRUE' && given === 'NOT GIVEN') return 'tfng_true_vs_not_given';
  if (expected === 'NOT GIVEN' && given === 'TRUE') return 'tfng_true_vs_not_given';
  return 'tfng_polarity';
}

export function evaluateAnswer(question: Question, response: UserResponse): EvaluationResult {
  if (question.type === 'multiple_choice' || question.type === 'vocabulary_in_context') {
    const given = typeof response === 'string' ? response.trim().toUpperCase() : '';
    const expected = question.correctAnswer.trim().toUpperCase();
    const correct = given === expected;
    const expectedOption = question.options.find((o) => o.id.toUpperCase() === expected);
    const distractorNote =
      !correct && given && question.distractorRationale?.[given]
        ? ` Mengapa opsi ${given} kurang tepat: ${question.distractorRationale[given]}`
        : '';

    return {
      correct,
      score: correct ? 1 : 0,
      expectedDisplay: expectedOption ? `${expected}. ${expectedOption.text}` : expected,
      errorCategory: correct
        ? undefined
        : question.type === 'vocabulary_in_context'
          ? 'vocabulary_nuance'
          : 'distractor_trap',
      feedbackTitleId: correct ? 'Tepat.' : 'Belum tepat.',
      feedbackDetailId: correct
        ? question.explanationId
        : `${question.explanationId}${distractorNote}`,
    };
  }

  if (question.type === 'true_false_not_given') {
    const given = typeof response === 'string' ? response.trim().toUpperCase() : '';
    const expected = question.correctAnswer;
    const correct = given === expected;
    const hintNote =
      !correct && (given === 'FALSE' || expected === 'FALSE') && (given === 'NOT GIVEN' || expected === 'NOT GIVEN')
        ? ' Ingat: FALSE memerlukan pernyataan yang bertentangan secara eksplisit di teks, sedangkan NOT GIVEN berarti teks tidak memberi bukti yang cukup untuk menilai benar atau salah.'
        : '';

    return {
      correct,
      score: correct ? 1 : 0,
      expectedDisplay: expected,
      errorCategory: correct ? undefined : classifyTfngError(expected, given),
      feedbackTitleId: correct ? 'Verifikasi akurat.' : `Kurang tepat — jawaban seharusnya ${expected}.`,
      feedbackDetailId: `${question.explanationId}${hintNote}`,
    };
  }

  if (question.type === 'matching_headings') {
    const givenMap =
      typeof response === 'object' && response !== null ? response : {};
    const keys = question.targetParagraphs;
    let matched = 0;

    for (const para of keys) {
      const exp = (question.correctAnswer[para] ?? '').trim().toLowerCase();
      const got = (givenMap[para] ?? '').trim().toLowerCase();
      if (exp && got === exp) matched += 1;
    }

    const score = keys.length > 0 ? matched / keys.length : 0;
    const correct = matched === keys.length && keys.length > 0;
    const expectedDisplay = keys
      .map((para) => `Paragraf ${para} → ${question.correctAnswer[para]}`)
      .join(' · ');

    return {
      correct,
      score,
      expectedDisplay,
      errorCategory: correct ? undefined : 'heading_main_vs_detail',
      feedbackTitleId: correct
        ? 'Semua heading cocok.'
        : `${matched} dari ${keys.length} paragraf cocok.`,
      feedbackDetailId: question.explanationId,
    };
  }

  if (question.type === 'evidence_identification') {
    const given = typeof response === 'string' ? response.trim().toUpperCase() : '';
    const expected = question.correctAnswer.trim().toUpperCase();
    const correct = given === expected;

    return {
      correct,
      score: correct ? 1 : 0,
      expectedDisplay: `Paragraf ${expected}`,
      errorCategory: correct ? undefined : 'evidence_mismatch',
      feedbackTitleId: correct
        ? 'Lokasi bukti tepat.'
        : `Bukti utama berada di Paragraf ${expected}.`,
      feedbackDetailId: question.explanationId,
    };
  }

  if (
    question.type === 'sentence_completion' ||
    question.type === 'summary_completion' ||
    question.type === 'short_answer'
  ) {
    const raw = typeof response === 'string' ? response : '';
    const words = countWords(raw);
    const normalized = normalizeTextAnswer(raw);

    if (!normalized) {
      return {
        correct: false,
        score: 0,
        expectedDisplay: question.correctAnswer,
        errorCategory: 'incomplete_answer',
        feedbackTitleId: 'Jawaban masih kosong.',
        feedbackDetailId: question.explanationId,
      };
    }

    if (words > question.wordLimit) {
      return {
        correct: false,
        score: 0,
        expectedDisplay: `${question.correctAnswer} (maks. ${question.wordLimit} kata)`,
        errorCategory: 'word_limit_exceeded',
        feedbackTitleId: `Melebihi batas ${question.wordLimit} kata (${words} kata).`,
        feedbackDetailId: `Periksa instruksi batas kata. Jawaban yang diterima: "${question.correctAnswer}". ${question.explanationId}`,
      };
    }

    const candidates = new Set([
      normalizeTextAnswer(question.correctAnswer),
      ...question.acceptableAnswers.map(normalizeTextAnswer),
    ]);
    const correct = candidates.has(normalized);

    return {
      correct,
      score: correct ? 1 : 0,
      expectedDisplay: question.correctAnswer,
      errorCategory: correct ? undefined : 'paraphrase_gap',
      feedbackTitleId: correct ? 'Tepat.' : 'Belum sesuai kunci jawaban.',
      feedbackDetailId: question.explanationId,
    };
  }

  return {
    correct: false,
    score: 0,
    expectedDisplay: '',
    errorCategory: 'incomplete_answer',
    feedbackTitleId: 'Tipe soal tidak dikenali.',
    feedbackDetailId: question.explanationId,
  };
}
