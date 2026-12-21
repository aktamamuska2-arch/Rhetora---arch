import type { Passage, Question } from '../types';
import { GROUP_A_PASSAGES, GROUP_A_QUESTIONS } from './group-a';
import { GROUP_B_PASSAGES, GROUP_B_QUESTIONS } from './group-b';
import { GROUP_C_PASSAGES, GROUP_C_QUESTIONS } from './group-c';
import { GROUP_D_PASSAGES, GROUP_D_QUESTIONS } from './group-d';

export const SEED_PASSAGES: Passage[] = [
  ...GROUP_A_PASSAGES,
  ...GROUP_B_PASSAGES,
  ...GROUP_C_PASSAGES,
  ...GROUP_D_PASSAGES,
];

export const SEED_QUESTIONS: Question[] = [
  ...GROUP_A_QUESTIONS,
  ...GROUP_B_QUESTIONS,
  ...GROUP_C_QUESTIONS,
  ...GROUP_D_QUESTIONS,
];
