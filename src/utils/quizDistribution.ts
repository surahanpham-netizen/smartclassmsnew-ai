import type { LessonTopic, Question } from '../types';
import type {
  QuizCognitiveLevel,
  QuizQuestionType,
  QuizTopicAllocationItem,
} from '../types/quizDomain';
import { QUIZ_COGNITIVE_LEVELS } from '../types/quizDomain';

/**
 * Deterministic PRNG (Mulberry32) so randomized quiz picks can be reproduced and audited.
 */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(items: T[], seed?: number): T[] {
  const arr = [...items];
  const rand = seed !== undefined ? createSeededRandom(seed) : Math.random;
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Hamilton / Largest Remainder Method:
 * Guarantees integer allocations sum STRICTLY to `totalCount`.
 * Example: 10 questions across 4 even topics [25, 25, 25, 25] -> [3, 3, 2, 2].
 * Tie-break is deterministic (earlier index first).
 */
export function allocateByLargestRemainder(
  totalCount: number,
  weights: number[]
): number[] {
  const n = weights.length;
  if (n === 0 || totalCount <= 0) return Array(n).fill(0);

  const safeWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const weightSum = safeWeights.reduce((acc, w) => acc + w, 0);
  const effectiveWeights = weightSum > 0 ? safeWeights : Array(n).fill(1);
  const effectiveSum = effectiveWeights.reduce((acc, w) => acc + w, 0);

  const exactShares = effectiveWeights.map((w) => (totalCount * w) / effectiveSum);
  const baseShares = exactShares.map((s) => Math.floor(s));
  const assigned = baseShares.reduce((acc, v) => acc + v, 0);
  const remaining = totalCount - assigned;

  const remainders = exactShares
    .map((s, idx) => ({ idx, rem: s - baseShares[idx] }))
    .sort((a, b) => {
      if (Math.abs(b.rem - a.rem) > 1e-9) return b.rem - a.rem;
      return a.idx - b.idx; // deterministic tie-breaker
    });

  const result = [...baseShares];
  for (let i = 0; i < remaining; i++) {
    result[remainders[i % n].idx] += 1;
  }
  return result;
}

/**
 * Computes topic percentages and integer question quotas using Largest Remainder Method.
 */
export function computeQuizTopicAllocations(
  topics: Array<{ id: string; title: string }>,
  totalQuestions: number,
  mode: 'even' | 'custom',
  customWeights?: Record<string, number>
): QuizTopicAllocationItem[] {
  if (topics.length === 0) return [];

  const rawWeights =
    mode === 'even'
      ? topics.map(() => 100 / topics.length)
      : topics.map((t) => Math.max(0, Number(customWeights?.[t.id] ?? 0)));

  const weightSum = rawWeights.reduce((a, b) => a + b, 0);
  const normalizedWeights =
    weightSum > 0
      ? rawWeights.map((w) => Number(((w / weightSum) * 100).toFixed(2)))
      : topics.map(() => Number((100 / topics.length).toFixed(2)));

  const allocatedCounts = allocateByLargestRemainder(totalQuestions, normalizedWeights);

  return topics.map((topic, idx) => ({
    topicId: topic.id,
    topicTitle: topic.title,
    weightPercent: normalizedWeights[idx],
    allocatedCount: allocatedCounts[idx],
  }));
}

/**
 * Computes cognitive-level integer quotas strictly summing to `totalQuestions`.
 */
export function computeCognitiveQuotas(
  totalQuestions: number,
  mode: 'count' | 'percent',
  distribution: Record<QuizCognitiveLevel, number>
): Record<QuizCognitiveLevel, number> {
  const weights = QUIZ_COGNITIVE_LEVELS.map((lvl) =>
    Math.max(0, Number(distribution[lvl] ?? 0))
  );

  if (mode === 'count') {
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum === totalQuestions) {
      return QUIZ_COGNITIVE_LEVELS.reduce((acc, lvl, idx) => {
        acc[lvl] = Math.round(weights[idx]);
        return acc;
      }, {} as Record<QuizCognitiveLevel, number>);
    }
    const scaled = allocateByLargestRemainder(totalQuestions, weights);
    return QUIZ_COGNITIVE_LEVELS.reduce((acc, lvl, idx) => {
      acc[lvl] = scaled[idx];
      return acc;
    }, {} as Record<QuizCognitiveLevel, number>);
  }

  const scaled = allocateByLargestRemainder(totalQuestions, weights);
  return QUIZ_COGNITIVE_LEVELS.reduce((acc, lvl, idx) => {
    acc[lvl] = scaled[idx];
    return acc;
  }, {} as Record<QuizCognitiveLevel, number>);
}

export function normalizeQuestionCognitiveLevel(
  q: Pick<Question, 'cognitiveLevel' | 'difficulty'>
): QuizCognitiveLevel {
  const c = q.cognitiveLevel || q.difficulty;
  if (c === 'Nhận biết' || c === 'Dễ') return 'Nhận biết';
  if (c === 'Thông hiểu' || c === 'Trung bình') return 'Thông hiểu';
  if (c === 'Vận dụng cao') return 'Vận dụng cao';
  if (c === 'Vận dụng' || c === 'Khó') return 'Vận dụng';
  return 'Thông hiểu';
}

export function mapBankQuestionTypeToQuizType(type: string): QuizQuestionType {
  if (type === 'single_choice') return 'single_choice';
  if (type === 'multiple_choice') return 'multiple_choice';
  if (type === 'true_false') return 'true_false';
  if (type === 'fill_blank') return 'fill_blank';
  if (type === 'numeric') return 'numeric';
  if (type === 'matching') return 'matching';
  if (type === 'ordering') return 'ordering';
  if (type === 'short_answer') return 'short_answer';
  return 'essay';
}

export interface QuizSelectionCellReport {
  topicId: string;
  topicTitle: string;
  required: number;
  available: number;
  selected: number;
  missing: number;
  sharePercent: number;
}

export interface QuizMissingSlotSpec {
  topicId: string;
  topicTitle: string;
  topicContent?: string;
  type: QuizQuestionType;
  cognitiveLevel: QuizCognitiveLevel;
  count: number;
}

export interface QuizControlledSelectionResult {
  selectedQuestions: Question[];
  topicReports: QuizSelectionCellReport[];
  missingSlots: QuizMissingSlotSpec[];
  totalRequired: number;
  totalSelected: number;
  totalMissing: number;
}

/**
 * Controlled quiz selection across selected topics, question types, and cognitive levels:
 * - Zero duplicate question IDs.
 * - Strictly respects topic boundaries (NEVER silently pulls from another topic when short).
 * - Never exceeds requested counts.
 * - Exact missing-slot report tells Gemini AI Mode 1 strictly what to generate.
 */
export function selectQuizQuestionsControlled(params: {
  bankQuestions: Question[];
  topics: LessonTopic[];
  subject: string;
  topicAllocations: QuizTopicAllocationItem[];
  typeCounts: Partial<Record<QuizQuestionType, number>>;
  cognitiveQuotas: Record<QuizCognitiveLevel, number>;
  seed?: number;
  preferredIds?: Set<string>;
}): QuizControlledSelectionResult {
  const {
    bankQuestions,
    topics,
    subject,
    topicAllocations,
    typeCounts,
    cognitiveQuotas,
    seed,
    preferredIds,
  } = params;

  const totalTypeRequired = Object.values(typeCounts).reduce(
    (s, v) => s + Math.max(0, Math.floor(Number(v) || 0)),
    0
  );
  const totalTopicRequired = topicAllocations.reduce(
    (s, a) => s + Math.max(0, a.allocatedCount),
    0
  );
  const totalRequired = totalTopicRequired || totalTypeRequired;

  // Build eligible pools per topic (strictly matching selected topic)
  const usedIds = new Set<string>();
  const selected: Question[] = [];
  const remainingTypeCounts: Record<string, number> = {};
  for (const [k, v] of Object.entries(typeCounts)) {
    const cnt = Math.max(0, Math.floor(Number(v) || 0));
    if (cnt > 0) remainingTypeCounts[k] = cnt;
  }
  const hasTypeConstraints = Object.keys(remainingTypeCounts).length > 0;

  const remainingCogCounts: Record<QuizCognitiveLevel, number> = { ...cognitiveQuotas };

  const normalizeTopicText = (s: string) => s.trim().toLowerCase();

  const getPoolForTopic = (topicId: string, topicTitle: string): Question[] => {
    const titleNorm = normalizeTopicText(topicTitle);
    const topicObj = topics.find((t) => t.id === topicId);
    const explicitIds = new Set(topicObj?.questionIds || []);
    const matched = bankQuestions.filter((q) => {
      if (!q || !q.id || !q.prompt?.trim()) return false;
      const sameSubject =
        !subject || !q.subject || q.subject.toLowerCase() === subject.toLowerCase();
      if (!sameSubject) return false;
      return (
        q.topicId === topicId ||
        explicitIds.has(q.id) ||
        (titleNorm && normalizeTopicText(q.topic || '') === titleNorm)
      );
    });
    const shuffled = shuffleWithSeed(matched, seed);
    if (!preferredIds || preferredIds.size === 0) return shuffled;
    return [
      ...shuffled.filter((q) => preferredIds.has(q.id)),
      ...shuffled.filter((q) => !preferredIds.has(q.id)),
    ];
  };

  const topicReports: QuizSelectionCellReport[] = [];
  const topicMissingMap = new Map<string, number>();

  for (const alloc of topicAllocations) {
    const pool = getPoolForTopic(alloc.topicId, alloc.topicTitle);
    let pickedForTopic = 0;

    // Pass 1: Strict match on topic + type + cognitive level
    for (const q of pool) {
      if (pickedForTopic >= alloc.allocatedCount) break;
      if (usedIds.has(q.id)) continue;
      const qType = mapBankQuestionTypeToQuizType(q.type);
      const qCog = normalizeQuestionCognitiveLevel(q);
      if (hasTypeConstraints && (remainingTypeCounts[qType] || 0) <= 0) continue;
      if ((remainingCogCounts[qCog] || 0) <= 0) continue;

      usedIds.add(q.id);
      selected.push(q);
      pickedForTopic++;
      if (hasTypeConstraints) remainingTypeCounts[qType] -= 1;
      remainingCogCounts[qCog] -= 1;
    }

    // Pass 2: Same topic + required type (relax cognitive level only)
    for (const q of pool) {
      if (pickedForTopic >= alloc.allocatedCount) break;
      if (usedIds.has(q.id)) continue;
      const qType = mapBankQuestionTypeToQuizType(q.type);
      if (hasTypeConstraints && (remainingTypeCounts[qType] || 0) <= 0) continue;

      usedIds.add(q.id);
      selected.push(q);
      pickedForTopic++;
      if (hasTypeConstraints) remainingTypeCounts[qType] -= 1;
    }

    const missing = Math.max(0, alloc.allocatedCount - pickedForTopic);
    topicMissingMap.set(alloc.topicId, missing);
    topicReports.push({
      topicId: alloc.topicId,
      topicTitle: alloc.topicTitle,
      required: alloc.allocatedCount,
      available: pool.length,
      selected: pickedForTopic,
      missing,
      sharePercent: alloc.weightPercent,
    });
  }

  // Build exact missing slot specifications for Gemini AI Mode 1
  const missingSlots: QuizMissingSlotSpec[] = [];
  const typeQueue: QuizQuestionType[] = [];
  if (hasTypeConstraints) {
    for (const [t, cnt] of Object.entries(remainingTypeCounts)) {
      for (let i = 0; i < cnt; i++) typeQueue.push(t as QuizQuestionType);
    }
  }
  const cogQueue: QuizCognitiveLevel[] = [];
  for (const lvl of QUIZ_COGNITIVE_LEVELS) {
    const cnt = Math.max(0, remainingCogCounts[lvl] || 0);
    for (let i = 0; i < cnt; i++) cogQueue.push(lvl);
  }

  let tCursor = 0;
  let cCursor = 0;
  for (const alloc of topicAllocations) {
    const missCount = topicMissingMap.get(alloc.topicId) || 0;
    if (missCount <= 0) continue;
    const topicObj = topics.find((t) => t.id === alloc.topicId);
    const slotAgg = new Map<string, QuizMissingSlotSpec>();

    for (let i = 0; i < missCount; i++) {
      const nextType: QuizQuestionType =
        typeQueue.length > 0
          ? typeQueue[tCursor++ % typeQueue.length]
          : 'single_choice';
      const nextCog: QuizCognitiveLevel =
        cogQueue.length > 0
          ? cogQueue[cCursor++ % cogQueue.length]
          : 'Thông hiểu';
      const key = `${nextType}::${nextCog}`;
      const existing = slotAgg.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        slotAgg.set(key, {
          topicId: alloc.topicId,
          topicTitle: alloc.topicTitle,
          topicContent: topicObj?.content,
          type: nextType,
          cognitiveLevel: nextCog,
          count: 1,
        });
      }
    }
    missingSlots.push(...slotAgg.values());
  }

  const totalMissing = topicReports.reduce((s, r) => s + r.missing, 0);

  return {
    selectedQuestions: selected,
    topicReports,
    missingSlots,
    totalRequired,
    totalSelected: selected.length,
    totalMissing,
  };
}

/**
 * Evenly distributes `maxScore` across `count` questions rounded to 0.25 step so sum === maxScore.
 */
export function distributeQuizPoints(count: number, maxScore: number): number[] {
  if (count <= 0) return [];
  const totalQuarters = Math.round(maxScore * 4);
  const perQuestion = Math.floor(totalQuarters / count);
  const remainder = totalQuarters - perQuestion * count;
  return Array.from({ length: count }, (_, idx) =>
    Number(((perQuestion + (idx < remainder ? 1 : 0)) / 4).toFixed(2))
  );
}
