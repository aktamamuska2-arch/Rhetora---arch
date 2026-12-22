import {
  buildLongitudinalMemory,
  createAllInitialCompetencies,
  createInitialCycle,
  MATRICULATION_SEED_QUESTIONS,
} from './index';
import type {
  CompetencyId,
  LongitudinalLearnerMemory,
  MatActiveSession,
  MatAttemptRecord,
  MatCompetencyProfile,
  MatCycleRecord,
  MatGenerationRecord,
  MatQuestionItem,
  MatriculationSnapshot,
} from './types';

const DB_NAME = 'rhetora_db';
const DB_VERSION = 5;

function openMatDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB tidak tersedia.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const stores: Array<[string, string]> = [
        ['passages', 'id'],
        ['questions', 'id'],
        ['attempts', 'id'],
        ['skills', 'skillId'],
        ['lessonProgress', 'key'],
        ['testSessions', 'id'],
        ['kv', 'key'],
        ['vectors', 'id'],
        ['vectorMeta', 'key'],
        ['experiments', 'id'],
        ['evidenceRecords', 'id'],
        ['learnerCompetencies', 'competencyId'],
        ['diagnosticHypotheses', 'id'],
        ['interventionHistory', 'id'],
        ['graphProposals', 'id'],
        ['retentionSchedule', 'id'],
        ['reconstructions', 'id'],
        ['learnerGroupStates', 'key'],
        ['matQuestions', 'questionId'],
        ['matAttempts', 'attemptId'],
        ['matCompetencies', 'competencyId'],
        ['matCycles', 'cycleId'],
        ['matActiveSession', 'userId'],
        ['matGenerationRecords', 'generationId'],
        ['matLearnerMemory', 'userId'],
      ];
      for (const [name, keyPath] of stores) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Gagal membuka IndexedDB matrikulasi.'));
  });
}

function getAll<T>(db: IDBDatabase, store: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function getOne<T>(db: IDBDatabase, store: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function putOne<T>(db: IDBDatabase, store: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function putMany<T>(db: IDBDatabase, store: string, values: T[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    for (const v of values) os.put(v);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function buildEmptyMatriculationSnapshot(userId: string): MatriculationSnapshot {
  const cycle = createInitialCycle(userId, 1);
  return {
    questions: MATRICULATION_SEED_QUESTIONS,
    attempts: [],
    competencies: createAllInitialCompetencies(),
    cycles: [cycle],
    activeCycle: cycle,
    activeSession: null,
    generationRecords: [],
    learnerMemory: buildLongitudinalMemory({ userId, attempts: [], cycles: [cycle] }),
  };
}

export async function loadMatriculationSnapshot(userId: string): Promise<MatriculationSnapshot> {
  try {
    const db = await openMatDb();
    let questions = await getAll<MatQuestionItem>(db, 'matQuestions');
    if (questions.length === 0) {
      await putMany(db, 'matQuestions', MATRICULATION_SEED_QUESTIONS);
      questions = MATRICULATION_SEED_QUESTIONS;
    } else {
      // Top up any newly introduced curated seed IDs without overwriting user/AI items
      const existingIds = new Set(questions.map((q) => q.questionId));
      const missingSeeds = MATRICULATION_SEED_QUESTIONS.filter((q) => !existingIds.has(q.questionId));
      if (missingSeeds.length > 0) {
        await putMany(db, 'matQuestions', missingSeeds);
        questions = [...questions, ...missingSeeds];
      }
    }

    const [attemptsAll, compRows, cyclesAll, activeSession, genRecords, storedMemory] =
      await Promise.all([
        getAll<MatAttemptRecord>(db, 'matAttempts'),
        getAll<MatCompetencyProfile>(db, 'matCompetencies'),
        getAll<MatCycleRecord>(db, 'matCycles'),
        getOne<MatActiveSession>(db, 'matActiveSession', userId),
        getAll<MatGenerationRecord>(db, 'matGenerationRecords'),
        getOne<LongitudinalLearnerMemory>(db, 'matLearnerMemory', userId),
      ]);

    const attempts = attemptsAll
      .filter((a) => a.userId === userId)
      .sort((a, b) => a.attemptedAt.localeCompare(b.attemptedAt));

    const competencies = createAllInitialCompetencies();
    for (const row of compRows) {
      competencies[row.competencyId as CompetencyId] = row;
    }

    let cycles = cyclesAll
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.cycleNumber - a.cycleNumber);
    let activeCycle = cycles.find((c) => c.cycleStatus !== 'completed') ?? cycles[0];
    if (!activeCycle) {
      activeCycle = createInitialCycle(userId, 1);
      await putOne(db, 'matCycles', activeCycle);
      cycles = [activeCycle];
    }

    const learnerMemory =
      storedMemory ?? buildLongitudinalMemory({ userId, attempts, cycles });

    db.close();
    return {
      questions,
      attempts,
      competencies,
      cycles,
      activeCycle,
      activeSession: activeSession?.status === 'in_progress' ? activeSession : null,
      generationRecords: genRecords.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      learnerMemory,
    };
  } catch {
    return buildEmptyMatriculationSnapshot(userId);
  }
}

export async function persistMatAttemptBundle(input: {
  attempt: MatAttemptRecord;
  competency: MatCompetencyProfile;
  cycle: MatCycleRecord;
  session: MatActiveSession;
  memory: LongitudinalLearnerMemory;
  deliveredQuestion?: MatQuestionItem;
}): Promise<void> {
  const db = await openMatDb();
  const tasks: Promise<void>[] = [
    putOne(db, 'matAttempts', input.attempt),
    putOne(db, 'matCompetencies', input.competency),
    putOne(db, 'matCycles', input.cycle),
    putOne(db, 'matActiveSession', input.session),
    putOne(db, 'matLearnerMemory', input.memory),
  ];
  if (input.deliveredQuestion) {
    tasks.push(putOne(db, 'matQuestions', input.deliveredQuestion));
  }
  await Promise.all(tasks);
  db.close();
}

export async function persistMatActiveSession(session: MatActiveSession): Promise<void> {
  const db = await openMatDb();
  await putOne(db, 'matActiveSession', session);
  db.close();
}

export async function persistMatCycle(cycle: MatCycleRecord): Promise<void> {
  const db = await openMatDb();
  await putOne(db, 'matCycles', cycle);
  db.close();
}

export async function persistMatGeneratedBatch(
  approved: MatQuestionItem[],
  record: MatGenerationRecord
): Promise<void> {
  const db = await openMatDb();
  const tasks: Promise<void>[] = [putOne(db, 'matGenerationRecords', record)];
  if (approved.length > 0) {
    tasks.push(putMany(db, 'matQuestions', approved));
  }
  await Promise.all(tasks);
  db.close();
}

export async function persistMatQuestionStatus(question: MatQuestionItem): Promise<void> {
  const db = await openMatDb();
  await putOne(db, 'matQuestions', question);
  db.close();
}

export async function clearMatActiveSession(userId: string): Promise<void> {
  const db = await openMatDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('matActiveSession', 'readwrite');
    tx.objectStore('matActiveSession').delete(userId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function startNextMatCycleStorage(input: {
  newCycle: MatCycleRecord;
  resetCompetencies: Record<CompetencyId, MatCompetencyProfile>;
  userId: string;
}): Promise<void> {
  const db = await openMatDb();
  await Promise.all([
    putOne(db, 'matCycles', input.newCycle),
    putMany(db, 'matCompetencies', Object.values(input.resetCompetencies)),
  ]);
  db.close();
  await clearMatActiveSession(input.userId);
}
