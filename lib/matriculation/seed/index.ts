import { CLUSTER1_VOCAB_QUESTIONS } from './cluster1-vocab';
import { CLUSTER2_GRAMMAR_QUESTIONS } from './cluster2-grammar';
import { CLUSTER3_PARAPHRASE_QUESTIONS } from './cluster3-paraphrase';
import { CLUSTER4_COHESION_QUESTIONS } from './cluster4-cohesion';
import { CLUSTER5_MAIN_IDEA_QUESTIONS } from './cluster5-main-idea';
import { CLUSTER6_SCANNING_QUESTIONS } from './cluster6-scanning';
import { INFERENCE_CRIT_QUESTIONS } from './cluster7-inference';
import { APPLIED_COMM_QUESTIONS } from './cluster8-applied';
import type { MatQuestionItem } from '../types';

export const MATRICULATION_SEED_QUESTIONS: MatQuestionItem[] = [
  ...CLUSTER1_VOCAB_QUESTIONS,
  ...CLUSTER2_GRAMMAR_QUESTIONS,
  ...CLUSTER3_PARAPHRASE_QUESTIONS,
  ...CLUSTER4_COHESION_QUESTIONS,
  ...CLUSTER5_MAIN_IDEA_QUESTIONS,
  ...CLUSTER6_SCANNING_QUESTIONS,
  ...INFERENCE_CRIT_QUESTIONS,
  ...APPLIED_COMM_QUESTIONS,
];
