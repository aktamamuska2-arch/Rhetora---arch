import type {
  AISettingsPersisted,
  AttemptRecord,
  LessonProgressRecord,
  Passage,
  Question,
  SessionSummary,
  SkillMasteryRecord,
  TestSessionRecord,
  UserPreferences,
} from './types';
import type { ExperimentRecord, IntelligenceConfig } from '@/lib/intelligence/types';
import type {
  DiagnosticHypothesis,
  EvidenceRecord,
  GraphProposal,
  InterventionRecord,
  LearnerCompetencyState,
  LearnerDiagnosticGraph,
} from '@/lib/graph/types';
import type {
  LearnerGroupState,
  ReconstructionSubmission,
  RetentionScheduleItem,
} from '@/lib/learning/types';
import { backfillRetentionFromAttempts } from '@/lib/learning/retention';
import { SEED_PASSAGES, SEED_QUESTIONS } from './seed';

const DB_NAME = 'rhetora_db';
const DB_VERSION = 5;

export interface RhetoraSnapshot {
  passages: Passage[];
  questions: Question[];
  attempts: AttemptRecord[];
  skills: SkillMasteryRecord[];
  lessonProgress: LessonProgressRecord[];
  testSessions: TestSessionRecord[];
  summary: SessionSummary;
  preferences: UserPreferences;
  aiSettings: AISettingsPersisted;
  intelligenceConfig: IntelligenceConfig;
  experiments: ExperimentRecord[];
  evidenceRecords: EvidenceRecord[];
  learnerCompetencies: LearnerCompetencyState[];
  diagnosticHypotheses: DiagnosticHypothesis[];
  interventionHistory: InterventionRecord[];
  graphProposals: GraphProposal[];
  retentionSchedule: RetentionScheduleItem[];
  reconstructions: ReconstructionSubmission[];
  learnerGroupStates: LearnerGroupState[];
  activeLearnerId: string;
}

export const DEFAULT_INTELLIGENCE_CONFIG: IntelligenceConfig = {
  decisionEnabled: true,
  embeddingEnabled: true,
  embeddingDimension: 768,
  hybridWeight: 0.72,
  duplicateWarningSimilarity: 0.86,
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  uiLanguage: 'id',
  passageFontSize: 'md',
  streakEnabled: true,
};

export const DEFAULT_SUMMARY: SessionSummary = {
  totalXp: 0,
  streakEnabled: true,
  streakDays: 0,
  lastActiveDate: null,
  sessionsCompleted: 0,
};

export const DEFAULT_AI_SETTINGS: AISettingsPersisted = {
  defaultProvider: 'custom_openai',
  enabledProviders: {
    custom_openai: true,
    anthropic: false,
    gemini: true,
    openai: false,
  },
  customBaseUrl: '',
  clientApiKeys: {},
  rememberApiKeys: true,
  failoverModels: {
    custom_openai: [],
    anthropic: ['claude-sonnet-4-20250514', 'claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'],
    gemini: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'],
    openai: ['gpt-4o-mini'],
  },
  routing: {
    question_generator: { provider: 'custom_openai', model: 'auto' },
    question_validator: { provider: 'custom_openai', model: 'auto' },
    writing_examiner: { provider: 'custom_openai', model: 'auto' },
    learning_assistant: { provider: 'custom_openai', model: 'auto' },
  },
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB tidak tersedia pada lingkungan ini.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('passages')) {
        db.createObjectStore('passages', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('questions')) {
        db.createObjectStore('questions', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('attempts')) {
        db.createObjectStore('attempts', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('skills')) {
        db.createObjectStore('skills', { keyPath: 'skillId' });
      }
      if (!db.objectStoreNames.contains('lessonProgress')) {
        db.createObjectStore('lessonProgress', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('testSessions')) {
        db.createObjectStore('testSessions', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('vectors')) {
        db.createObjectStore('vectors', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('vectorMeta')) {
        db.createObjectStore('vectorMeta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('experiments')) {
        db.createObjectStore('experiments', { keyPath: 'id' });
      }
      // V1.2 isolated diagnostic & proposal registry stores (never mutate canonical graph)
      if (!db.objectStoreNames.contains('evidenceRecords')) {
        db.createObjectStore('evidenceRecords', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('learnerCompetencies')) {
        db.createObjectStore('learnerCompetencies', { keyPath: 'competencyId' });
      }
      if (!db.objectStoreNames.contains('diagnosticHypotheses')) {
        db.createObjectStore('diagnosticHypotheses', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('interventionHistory')) {
        db.createObjectStore('interventionHistory', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('graphProposals')) {
        db.createObjectStore('graphProposals', { keyPath: 'id' });
      }
      // Stage I Hybrid Learning stores (v4)
      if (!db.objectStoreNames.contains('retentionSchedule')) {
        db.createObjectStore('retentionSchedule', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('reconstructions')) {
        db.createObjectStore('reconstructions', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('learnerGroupStates')) {
        db.createObjectStore('learnerGroupStates', { keyPath: 'key' });
      }
      // Adaptive Matriculation System stores (v5)
      if (!db.objectStoreNames.contains('matQuestions')) {
        db.createObjectStore('matQuestions', { keyPath: 'questionId' });
      }
      if (!db.objectStoreNames.contains('matAttempts')) {
        db.createObjectStore('matAttempts', { keyPath: 'attemptId' });
      }
      if (!db.objectStoreNames.contains('matCompetencies')) {
        db.createObjectStore('matCompetencies', { keyPath: 'competencyId' });
      }
      if (!db.objectStoreNames.contains('matCycles')) {
        db.createObjectStore('matCycles', { keyPath: 'cycleId' });
      }
      if (!db.objectStoreNames.contains('matActiveSession')) {
        db.createObjectStore('matActiveSession', { keyPath: 'userId' });
      }
      if (!db.objectStoreNames.contains('matGenerationRecords')) {
        db.createObjectStore('matGenerationRecords', { keyPath: 'generationId' });
      }
      if (!db.objectStoreNames.contains('matLearnerMemory')) {
        db.createObjectStore('matLearnerMemory', { keyPath: 'userId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka IndexedDB.'));
  });
}

function getAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function getKv<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readonly');
    const req = tx.objectStore('kv').get(key);
    req.onsuccess = () => resolve(req.result?.value as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function putItem<T>(db: IDBDatabase, storeName: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function putMany<T>(db: IDBDatabase, storeName: string, items: T[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function putKv<T>(db: IDBDatabase, key: string, value: T): Promise<void> {
  return putItem(db, 'kv', { key, value });
}

export async function loadInitialSnapshot(): Promise<RhetoraSnapshot> {
  try {
    const db = await openDb();
    let [passages, questions] = await Promise.all([
      getAll<Passage>(db, 'passages'),
      getAll<Question>(db, 'questions'),
    ]);

    // Seed original validated content on first run (preserving user-generated items).
    if (passages.length === 0) {
      await putMany(db, 'passages', SEED_PASSAGES);
      passages = SEED_PASSAGES;
    }
    if (questions.length === 0) {
      await putMany(db, 'questions', SEED_QUESTIONS);
      questions = SEED_QUESTIONS;
    }

    const [
      attempts,
      skills,
      lessonProgress,
      testSessions,
      summary,
      preferences,
      aiSettings,
      intelligenceConfig,
      experiments,
      evidenceRecords,
      learnerCompetencies,
      diagnosticHypotheses,
      interventionHistory,
      graphProposals,
      retentionScheduleRaw,
      reconstructions,
      learnerGroupStates,
      activeLearnerIdRaw,
    ] = await Promise.all([
      getAll<AttemptRecord>(db, 'attempts'),
      getAll<SkillMasteryRecord>(db, 'skills'),
      getAll<LessonProgressRecord>(db, 'lessonProgress'),
      getAll<TestSessionRecord>(db, 'testSessions'),
      getKv<SessionSummary>(db, 'summary'),
      getKv<UserPreferences>(db, 'preferences'),
      getKv<AISettingsPersisted>(db, 'aiSettings'),
      getKv<IntelligenceConfig>(db, 'intelligenceConfig'),
      getAll<ExperimentRecord>(db, 'experiments'),
      getAll<EvidenceRecord>(db, 'evidenceRecords'),
      getAll<LearnerCompetencyState>(db, 'learnerCompetencies'),
      getAll<DiagnosticHypothesis>(db, 'diagnosticHypotheses'),
      getAll<InterventionRecord>(db, 'interventionHistory'),
      getAll<GraphProposal>(db, 'graphProposals'),
      getAll<RetentionScheduleItem>(db, 'retentionSchedule'),
      getAll<ReconstructionSubmission>(db, 'reconstructions'),
      getAll<LearnerGroupState>(db, 'learnerGroupStates'),
      getKv<string>(db, 'activeLearnerId'),
    ]);

    const activeLearnerId = activeLearnerIdRaw || 'default_learner';
    const sortedAttempts = attempts.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const retentionSchedule = backfillRetentionFromAttempts(
      retentionScheduleRaw,
      sortedAttempts,
      activeLearnerId
    );
    if (retentionSchedule.length > retentionScheduleRaw.length) {
      await putMany(db, 'retentionSchedule', retentionSchedule);
    }

    db.close();

    return {
      passages,
      questions,
      attempts: sortedAttempts,
      skills,
      lessonProgress,
      testSessions: testSessions.sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
      summary: summary ?? DEFAULT_SUMMARY,
      preferences: preferences ?? DEFAULT_PREFERENCES,
      aiSettings: aiSettings ?? DEFAULT_AI_SETTINGS,
      intelligenceConfig: intelligenceConfig ?? DEFAULT_INTELLIGENCE_CONFIG,
      experiments: experiments.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      evidenceRecords: evidenceRecords.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)),
      learnerCompetencies,
      diagnosticHypotheses,
      interventionHistory: interventionHistory.sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
      graphProposals: graphProposals.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      retentionSchedule,
      reconstructions: reconstructions.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      learnerGroupStates,
      activeLearnerId,
    };
  } catch {
    return {
      passages: SEED_PASSAGES,
      questions: SEED_QUESTIONS,
      attempts: [],
      skills: [],
      lessonProgress: [],
      testSessions: [],
      summary: DEFAULT_SUMMARY,
      preferences: DEFAULT_PREFERENCES,
      aiSettings: DEFAULT_AI_SETTINGS,
      intelligenceConfig: DEFAULT_INTELLIGENCE_CONFIG,
      experiments: [],
      evidenceRecords: [],
      learnerCompetencies: [],
      diagnosticHypotheses: [],
      interventionHistory: [],
      graphProposals: [],
      retentionSchedule: [],
      reconstructions: [],
      learnerGroupStates: [],
      activeLearnerId: 'default_learner',
    };
  }
}

export async function persistGeneratedContent(
  passage: Passage,
  approvedQuestions: Question[]
): Promise<void> {
  const db = await openDb();
  await putItem(db, 'passages', passage);
  if (approvedQuestions.length > 0) {
    await putMany(db, 'questions', approvedQuestions);
  }
  db.close();
}

export async function persistAttemptAndSkill(
  attempt: AttemptRecord,
  skill: SkillMasteryRecord,
  summary: SessionSummary
): Promise<void> {
  const db = await openDb();
  await Promise.all([
    putItem(db, 'attempts', attempt),
    putItem(db, 'skills', skill),
    putKv(db, 'summary', summary),
  ]);
  db.close();
}

export async function persistLessonProgress(
  record: LessonProgressRecord,
  summary: SessionSummary
): Promise<void> {
  const db = await openDb();
  await Promise.all([
    putItem(db, 'lessonProgress', record),
    putKv(db, 'summary', summary),
  ]);
  db.close();
}

export async function persistTestSession(
  record: TestSessionRecord,
  summary: SessionSummary
): Promise<void> {
  const db = await openDb();
  await Promise.all([
    putItem(db, 'testSessions', record),
    putKv(db, 'summary', summary),
  ]);
  db.close();
}

export async function persistPreferences(prefs: UserPreferences): Promise<void> {
  const db = await openDb();
  await putKv(db, 'preferences', prefs);
  db.close();
}

export async function persistAISettings(settings: AISettingsPersisted): Promise<void> {
  const db = await openDb();
  await putKv(db, 'aiSettings', settings);
  db.close();
}

export async function persistIntelligenceConfig(config: IntelligenceConfig): Promise<void> {
  const db = await openDb();
  await putKv(db, 'intelligenceConfig', config);
  db.close();
}

export async function persistExperimentRecord(record: ExperimentRecord): Promise<void> {
  const db = await openDb();
  await putItem(db, 'experiments', record);
  db.close();
}

export async function deleteExperimentRecord(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('experiments', 'readwrite');
    tx.objectStore('experiments').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function persistEvidenceAndDiagnostic(
  evidence: EvidenceRecord | null,
  graph: LearnerDiagnosticGraph
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      ['evidenceRecords', 'learnerCompetencies', 'diagnosticHypotheses', 'interventionHistory'],
      'readwrite'
    );
    if (evidence) {
      tx.objectStore('evidenceRecords').put(evidence);
    }
    const compStore = tx.objectStore('learnerCompetencies');
    for (const state of Object.values(graph.competencyStates)) {
      compStore.put(state);
    }
    const hypStore = tx.objectStore('diagnosticHypotheses');
    hypStore.clear();
    for (const h of graph.hypotheses) {
      hypStore.put(h);
    }
    const intStore = tx.objectStore('interventionHistory');
    for (const item of graph.interventions) {
      intStore.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function persistGraphProposal(proposal: GraphProposal): Promise<void> {
  const db = await openDb();
  await putItem(db, 'graphProposals', proposal);
  db.close();
}

export async function deleteGraphProposal(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('graphProposals', 'readwrite');
    tx.objectStore('graphProposals').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function persistRetentionAndGroupState(
  retentionItem: RetentionScheduleItem,
  groupState?: LearnerGroupState
): Promise<void> {
  const db = await openDb();
  const tasks: Promise<void>[] = [putItem(db, 'retentionSchedule', retentionItem)];
  if (groupState) {
    tasks.push(putItem(db, 'learnerGroupStates', groupState));
  }
  await Promise.all(tasks);
  db.close();
}

export async function persistReconstructionSubmission(
  submission: ReconstructionSubmission
): Promise<void> {
  const db = await openDb();
  await putItem(db, 'reconstructions', submission);
  db.close();
}

export async function persistActiveLearnerId(learnerId: string): Promise<void> {
  const db = await openDb();
  await putKv(db, 'activeLearnerId', learnerId);
  db.close();
}

export async function resetUserProgress(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [
        'attempts',
        'skills',
        'lessonProgress',
        'testSessions',
        'kv',
        'evidenceRecords',
        'learnerCompetencies',
        'diagnosticHypotheses',
        'interventionHistory',
        'retentionSchedule',
        'reconstructions',
        'learnerGroupStates',
      ],
      'readwrite'
    );
    tx.objectStore('attempts').clear();
    tx.objectStore('skills').clear();
    tx.objectStore('lessonProgress').clear();
    tx.objectStore('testSessions').clear();
    tx.objectStore('evidenceRecords').clear();
    tx.objectStore('learnerCompetencies').clear();
    tx.objectStore('diagnosticHypotheses').clear();
    tx.objectStore('interventionHistory').clear();
    tx.objectStore('retentionSchedule').clear();
    tx.objectStore('reconstructions').clear();
    tx.objectStore('learnerGroupStates').clear();
    tx.objectStore('kv').delete('summary');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
