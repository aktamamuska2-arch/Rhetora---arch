import type {
  CefrTarget,
  DifficultyLevel,
  DomainId,
  Paragraph,
  Passage,
  Question,
} from '../types';
import { countWords } from '../evaluation';

export function makePassage(input: {
  id: string;
  title: string;
  subtitle: string;
  domainId: DomainId;
  subtopic: string;
  cefrTarget: CefrTarget;
  difficulty: DifficultyLevel;
  paragraphs: Paragraph[];
}): Passage {
  const wordCount = input.paragraphs.reduce((sum, p) => sum + countWords(p.text), 0);
  return {
    ...input,
    wordCount,
    estimatedMinutes: Math.max(4, Math.ceil(wordCount / 110)),
    sourceType: 'seed_original',
    createdAt: '2026-01-15T00:00:00.000Z',
    validationStatus: 'approved',
  };
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type SeedQuestionInput = DistributiveOmit<
  Question,
  'sourceType' | 'validationStatus' | 'validationIssues'
>;

export function makeSeedQuestions(items: SeedQuestionInput[]): Question[] {
  return items.map((item) => ({
    ...item,
    sourceType: 'seed_original',
    validationStatus: 'approved',
    validationIssues: [],
  })) as Question[];
}
