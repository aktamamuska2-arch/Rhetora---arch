import { COL_QUESTIONS } from './col';
import { CTX_QUESTIONS } from './ctx';
import { IDM_QUESTIONS } from './idm';
import { PHR_QUESTIONS } from './phr';
import { VOC_QUESTIONS } from './voc';
import type { MatQuestionItem } from '../types';

export const MATRICULATION_SEED_QUESTIONS: MatQuestionItem[] = [
  ...VOC_QUESTIONS,
  ...PHR_QUESTIONS,
  ...IDM_QUESTIONS,
  ...COL_QUESTIONS,
  ...CTX_QUESTIONS,
];
