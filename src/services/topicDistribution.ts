import { LessonTopic, Question } from '../types';
import {
  StorageService,
  isObjectiveQuestion,
  isEssayQuestion,
  isQuestionEligible,
} from './storage';

export interface TopicQuotaAllocation {
  topic: LessonTopic;
  sharePercent: number;
  objectiveQuota: number;
  essayQuota: number;
  availableObjective: number;
  availableEssay: number;
  missingObjective: number;
  missingEssay: number;
}

export interface ProportionalPickResult {
  selectedQuestions: Question[];
  allocations: TopicQuotaAllocation[];
  shortages: {
    totalMissingObjective: number;
    totalMissingEssay: number;
    hasAnyShortage: boolean;
  };
}

/**
 * Splits `totalCount` evenly across `count` buckets (100% / count each, remainder distributed +1 to first buckets).
 */
export function splitEvenly(totalCount: number, bucketCount: number): number[] {
  if (bucketCount <= 0 || totalCount <= 0) return Array(Math.max(bucketCount, 0)).fill(0);
  const base = Math.floor(totalCount / bucketCount);
  const rem = totalCount % bucketCount;
  return Array.from({ length: bucketCount }, (_, idx) => base + (idx < rem ? 1 : 0));
}

export function matchesDifficultyFilter(
  q: Question,
  difficultyFilter: 'all' | 'Dễ' | 'Trung bình' | 'Khó'
): boolean {
  if (difficultyFilter === 'all') return true;
  const level = q.cognitiveLevel || q.difficulty;
  if (difficultyFilter === 'Dễ') {
    return q.difficulty === 'Dễ' || level === 'Nhận biết';
  }
  if (difficultyFilter === 'Trung bình') {
    return q.difficulty === 'Trung bình' || level === 'Thông hiểu';
  }
  if (difficultyFilter === 'Khó') {
    return q.difficulty === 'Khó' || level === 'Vận dụng' || level === 'Vận dụng cao';
  }
  return q.difficulty === difficultyFilter;
}

/**
 * Computes exact per-topic quotas (1 topic = 100%, 2 topics = 50% each, 4 topics = 25% each, N topics = 100/N% each)
 * along with per-topic bank availability and shortfalls.
 */
export function computeProportionalAllocations(
  topics: LessonTopic[],
  requiredObjective: number,
  requiredEssay: number,
  subject: string,
  difficultyFilter: 'all' | 'Dễ' | 'Trung bình' | 'Khó' = 'all'
): TopicQuotaAllocation[] {
  if (topics.length === 0) return [];

  const sharePercent = Number((100 / topics.length).toFixed(1));
  const objQuotas = splitEvenly(requiredObjective, topics.length);
  const essQuotas = splitEvenly(requiredEssay, topics.length);

  return topics.map((topic, idx) => {
    const raw = StorageService.getQuestionsForTopic(topic.id, subject).filter(isQuestionEligible);
    const filtered = raw.filter((q) => matchesDifficultyFilter(q, difficultyFilter));

    const availableObjective = filtered.filter((q) => isObjectiveQuestion(q.type)).length;
    const availableEssay = filtered.filter((q) => isEssayQuestion(q.type)).length;

    const objectiveQuota = objQuotas[idx] || 0;
    const essayQuota = essQuotas[idx] || 0;

    return {
      topic,
      sharePercent,
      objectiveQuota,
      essayQuota,
      availableObjective,
      availableEssay,
      missingObjective: Math.max(0, objectiveQuota - availableObjective),
      missingEssay: Math.max(0, essayQuota - availableEssay),
    };
  });
}

/**
 * Proportionally selects objective and essay questions across all ticked topics.
 * Guarantees each selected topic contributes its 100/N% quota first before any overflow fallback.
 * If preferredQuestionIds is passed (e.g. newly generated Gemini AI batch), those are picked first.
 */
export function selectQuestionsProportionally(
  topics: LessonTopic[],
  requiredObjective: number,
  requiredEssay: number,
  subject: string,
  difficultyFilter: 'all' | 'Dễ' | 'Trung bình' | 'Khó' = 'all',
  preferredQuestionIds?: Set<string>
): ProportionalPickResult {
  const allocations = computeProportionalAllocations(
    topics,
    requiredObjective,
    requiredEssay,
    subject,
    difficultyFilter
  );

  const pickedIds = new Set<string>();
  const pickedObjective: Question[] = [];
  const pickedEssay: Question[] = [];

  const sortPreferredThenShuffle = (items: Question[]): Question[] => {
    const shuffled = [...items].sort(() => 0.5 - Math.random());
    if (!preferredQuestionIds || preferredQuestionIds.size === 0) return shuffled;
    const preferred = shuffled.filter((q) => preferredQuestionIds.has(q.id));
    const others = shuffled.filter((q) => !preferredQuestionIds.has(q.id));
    return [...preferred, ...others];
  };

  // Build candidate lists per topic
  const topicPools = allocations.map((alloc) => {
    const raw = StorageService.getQuestionsForTopic(alloc.topic.id, subject).filter(
      isQuestionEligible
    );
    const filtered = raw.filter((q) => matchesDifficultyFilter(q, difficultyFilter));

    const objList = sortPreferredThenShuffle(filtered.filter((q) => isObjectiveQuestion(q.type)));
    const essList = sortPreferredThenShuffle(filtered.filter((q) => isEssayQuestion(q.type)));

    return { alloc, objList, essList };
  });

  // Pass 1: Strict proportional pick per topic for Objective questions
  for (const pool of topicPools) {
    let takenForTopic = 0;
    for (const q of pool.objList) {
      if (takenForTopic >= pool.alloc.objectiveQuota) break;
      if (!pickedIds.has(q.id)) {
        pickedIds.add(q.id);
        pickedObjective.push(q);
        takenForTopic++;
      }
    }
  }

  // Pass 1b: If any topic lacked enough objective questions for its quota, fill remainder from other selected topics
  if (pickedObjective.length < requiredObjective) {
    for (const pool of topicPools) {
      for (const q of pool.objList) {
        if (pickedObjective.length >= requiredObjective) break;
        if (!pickedIds.has(q.id)) {
          pickedIds.add(q.id);
          pickedObjective.push(q);
        }
      }
    }
  }

  // Pass 2: Strict proportional pick per topic for Essay questions
  for (const pool of topicPools) {
    let takenForTopic = 0;
    for (const q of pool.essList) {
      if (takenForTopic >= pool.alloc.essayQuota) break;
      if (!pickedIds.has(q.id)) {
        pickedIds.add(q.id);
        pickedEssay.push(q);
        takenForTopic++;
      }
    }
  }

  // Pass 2b: Overflow fill for Essay if any topic lacked enough
  if (pickedEssay.length < requiredEssay) {
    for (const pool of topicPools) {
      for (const q of pool.essList) {
        if (pickedEssay.length >= requiredEssay) break;
        if (!pickedIds.has(q.id)) {
          pickedIds.add(q.id);
          pickedEssay.push(q);
        }
      }
    }
  }

  const totalMissingObjective = allocations.reduce((s, a) => s + a.missingObjective, 0);
  const totalMissingEssay = allocations.reduce((s, a) => s + a.missingEssay, 0);

  return {
    selectedQuestions: [...pickedObjective, ...pickedEssay],
    allocations,
    shortages: {
      totalMissingObjective,
      totalMissingEssay,
      hasAnyShortage: totalMissingObjective > 0 || totalMissingEssay > 0,
    },
  };
}

export interface MissingTopicRequest {
  id: string;
  title: string;
  content?: string;
  subject?: string;
  objectiveCount: number;
  essayCount: number;
}

/**
 * Computes exact missing-question requests for "Bổ sung câu thiếu".
 * Strictly caps generated counts at the net bank deficit across selected topics:
 * e.g., bank has 17 MCQ & 4 essay, teacher requests 5 MCQ & 10 essay -> returns 0 MCQ & 6 essay.
 */
export function computeMissingQuestionRequests(
  topics: LessonTopic[],
  requiredObjective: number,
  requiredEssay: number,
  subject: string,
  difficultyFilter: 'all' | 'Dễ' | 'Trung bình' | 'Khó' = 'all'
): MissingTopicRequest[] {
  if (topics.length === 0) return [];

  const allocations = computeProportionalAllocations(
    topics,
    requiredObjective,
    requiredEssay,
    subject,
    difficultyFilter
  );

  // Deduplicate actual eligible question pool across all selected topics
  const uniqueObjIds = new Set<string>();
  const uniqueEssIds = new Set<string>();
  topics.forEach((t) => {
    const raw = StorageService.getQuestionsForTopic(t.id, subject).filter(isQuestionEligible);
    raw
      .filter((q) => matchesDifficultyFilter(q, difficultyFilter))
      .forEach((q) => {
        if (isObjectiveQuestion(q.type)) uniqueObjIds.add(q.id);
        else if (isEssayQuestion(q.type)) uniqueEssIds.add(q.id);
      });
  });

  let remainingObjDeficit = Math.max(0, requiredObjective - uniqueObjIds.size);
  let remainingEssDeficit = Math.max(0, requiredEssay - uniqueEssIds.size);

  if (remainingObjDeficit === 0 && remainingEssDeficit === 0) {
    return [];
  }

  const distributeDeficit = (
    deficit: number,
    pickMissing: (a: TopicQuotaAllocation) => number,
    pickAvailable: (a: TopicQuotaAllocation) => number
  ): number[] => {
    const result = allocations.map(() => 0);
    if (deficit <= 0) return result;

    // First fill topics that are below their proportional quota (in order of largest shortage)
    const shortageOrder = allocations
      .map((a, idx) => ({ idx, shortage: pickMissing(a), available: pickAvailable(a) }))
      .sort((x, y) => y.shortage - x.shortage || x.available - y.available);

    let left = deficit;
    for (const entry of shortageOrder) {
      if (left <= 0) break;
      if (entry.shortage > 0) {
        const take = Math.min(entry.shortage, left);
        result[entry.idx] += take;
        left -= take;
      }
    }

    // Spread any remainder round-robin starting with topics that have the fewest questions
    let cursor = 0;
    while (left > 0 && shortageOrder.length > 0) {
      const entry = shortageOrder[cursor % shortageOrder.length];
      result[entry.idx] += 1;
      left -= 1;
      cursor += 1;
    }

    return result;
  };

  const objAssign = distributeDeficit(
    remainingObjDeficit,
    (a) => a.missingObjective,
    (a) => a.availableObjective
  );
  const essAssign = distributeDeficit(
    remainingEssDeficit,
    (a) => a.missingEssay,
    (a) => a.availableEssay
  );

  return allocations
    .map((a, idx) => ({
      id: a.topic.id,
      title: a.topic.title,
      content: a.topic.content,
      subject: a.topic.subject || subject,
      objectiveCount: objAssign[idx] || 0,
      essayCount: essAssign[idx] || 0,
    }))
    .filter((req) => req.objectiveCount > 0 || req.essayCount > 0);
}

