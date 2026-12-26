import {
  areRationalsEqual,
  evaluateRationalExpression,
  normalizeMathExpression,
} from '../src/utils/mathVerification';
import type {
  QuizAnswerPayload,
  QuizCognitiveBreakdown,
  QuizCognitiveLevel,
  QuizQuestionGradingResult,
  QuizQuestionSnapshot,
  QuizResultRecord,
  QuizTopicBreakdown,
} from '../src/types/quizDomain';
import { QUIZ_COGNITIVE_LEVELS } from '../src/types/quizDomain';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function normalizeShortText(raw: string, caseSensitive?: boolean): string {
  const cleaned = String(raw || '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ');
  return caseSensitive ? cleaned : cleaned.toLowerCase();
}

function isAnswerBlank(q: QuizQuestionSnapshot, ans: QuizAnswerPayload): boolean {
  if (!ans) return true;
  switch (q.type) {
    case 'single_choice':
    case 'multiple_choice':
      return !ans.selectedOptionIds || ans.selectedOptionIds.length === 0;
    case 'true_false':
      return !ans.booleanMap || Object.keys(ans.booleanMap).length === 0;
    case 'fill_blank':
    case 'short_answer':
    case 'numeric':
    case 'essay':
      return !ans.textValue || !ans.textValue.trim();
    case 'matching':
      return !ans.matchingMap || Object.keys(ans.matchingMap).length === 0;
    case 'ordering':
      return !ans.orderIds || ans.orderIds.length === 0;
    default:
      return true;
  }
}

function normalizeMixedNumberText(raw: string): string {
  const s = String(raw || '').trim();
  const mixed = s.match(/^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const [, sign, wholeStr, numStr, denStr] = mixed;
    const den = BigInt(denStr);
    if (den !== 0n) {
      const whole = BigInt(wholeStr);
      const num = BigInt(numStr);
      return `${sign}(${whole}+${num}/${den})`;
    }
  }
  return s;
}

function parseNumericToFloat(raw: string): number | null {
  const prepped = normalizeMixedNumberText(raw);
  const rat = evaluateRationalExpression(prepped);
  if (rat && rat.den !== 0n) {
    // Safe float conversion for tolerance comparison
    const scale = 1_000_000n;
    const scaled = (rat.num * scale) / rat.den;
    return Number(scaled) / 1_000_000;
  }
  const normalized = normalizeMathExpression(prepped)
    .replace(/\s+/g, '')
    .replace(',', '.');
  if (!normalized || !/^-?\d+(?:\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Compares numeric student input against expected numeric answer.
 * Exact rational equality handles 1/2 === 2/4 === 0.5 === 0,5 === 2 1/3 === 2\frac{1}{3} === 7/3.
 * Tolerance fallback allows teacher-defined rounding error (e.g. ±0.01).
 */
export function evaluateNumericMatch(
  studentRaw: string,
  expectedRaw: string,
  tolerance = 0
): { matched: boolean; exact: boolean; studentVal?: number; expectedVal?: number } {
  const sRat = evaluateRationalExpression(normalizeMixedNumberText(studentRaw));
  const eRat = evaluateRationalExpression(normalizeMixedNumberText(expectedRaw));
  if (sRat && eRat && areRationalsEqual(sRat, eRat)) {
    return { matched: true, exact: true };
  }

  const sFloat = parseNumericToFloat(studentRaw);
  const eFloat = parseNumericToFloat(expectedRaw);
  if (sFloat !== null && eFloat !== null) {
    const tol = Math.max(0, Number.isFinite(tolerance) ? tolerance : 0);
    const diff = Math.abs(sFloat - eFloat);
    if (diff <= tol + 1e-9) {
      return { matched: true, exact: diff <= 1e-9, studentVal: sFloat, expectedVal: eFloat };
    }
    return { matched: false, exact: false, studentVal: sFloat, expectedVal: eFloat };
  }
  return { matched: false, exact: false };
}

/**
 * Grades a single QuizQuestionSnapshot strictly by stable option/item/pair IDs (never display index).
 */
export function gradeSingleQuestion(
  q: QuizQuestionSnapshot,
  rawAnswer: QuizAnswerPayload | undefined,
  defaultMultiChoiceMode: 'all_or_nothing' | 'partial' = 'all_or_nothing',
  defaultNumericTolerance = 0
): QuizQuestionGradingResult {
  const ans: QuizAnswerPayload = rawAnswer || {};
  const maxPoints = Math.max(0, Number(q.points) || 0);

  if (isAnswerBlank(q, ans)) {
    return {
      questionId: q.id,
      orderIndex: q.orderIndex,
      type: q.type,
      topic: q.topic,
      cognitiveLevel: q.cognitiveLevel,
      maxPoints,
      earnedPoints: 0,
      status: q.type === 'essay' ? 'blank' : 'blank',
      studentAnswer: ans,
      autoFeedback: 'Chưa trả lời',
    };
  }

  switch (q.type) {
    case 'single_choice': {
      const correctId = q.correctOptionIds?.[0];
      const chosenId = ans.selectedOptionIds?.[0];
      const isCorrect = Boolean(correctId && chosenId && chosenId === correctId);
      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        type: q.type,
        topic: q.topic,
        cognitiveLevel: q.cognitiveLevel,
        maxPoints,
        earnedPoints: isCorrect ? maxPoints : 0,
        status: isCorrect ? 'correct' : 'wrong',
        studentAnswer: { selectedOptionIds: chosenId ? [chosenId] : [] },
        autoFeedback: isCorrect ? 'Chính xác' : 'Chưa chính xác',
      };
    }

    case 'multiple_choice': {
      const correctSet = new Set(q.correctOptionIds || []);
      const validIds = new Set((q.options || []).map((o) => o.id));
      const chosenSet = new Set(
        (ans.selectedOptionIds || []).filter((id) => validIds.has(id))
      );

      if (correctSet.size === 0) {
        return {
          questionId: q.id,
          orderIndex: q.orderIndex,
          type: q.type,
          topic: q.topic,
          cognitiveLevel: q.cognitiveLevel,
          maxPoints,
          earnedPoints: 0,
          status: 'wrong',
          studentAnswer: { selectedOptionIds: Array.from(chosenSet) },
          autoFeedback: 'Câu hỏi chưa có đáp án chuẩn.',
        };
      }

      let hits = 0;
      let falsePositives = 0;
      for (const id of chosenSet) {
        if (correctSet.has(id)) hits++;
        else falsePositives++;
      }

      const exact = hits === correctSet.size && falsePositives === 0;
      const mode = q.multiChoiceGrading || defaultMultiChoiceMode;

      if (exact) {
        return {
          questionId: q.id,
          orderIndex: q.orderIndex,
          type: q.type,
          topic: q.topic,
          cognitiveLevel: q.cognitiveLevel,
          maxPoints,
          earnedPoints: maxPoints,
          status: 'correct',
          studentAnswer: { selectedOptionIds: Array.from(chosenSet) },
          autoFeedback: 'Chọn đúng toàn bộ phương án.',
        };
      }

      if (mode === 'partial' && hits > 0) {
        // Penalize wrong selections so selecting every option yields 0
        const ratio = clamp((hits - falsePositives) / correctSet.size, 0, 1);
        const earned = round2(maxPoints * ratio);
        return {
          questionId: q.id,
          orderIndex: q.orderIndex,
          type: q.type,
          topic: q.topic,
          cognitiveLevel: q.cognitiveLevel,
          maxPoints,
          earnedPoints: earned,
          status: earned > 0 ? 'partial' : 'wrong',
          studentAnswer: { selectedOptionIds: Array.from(chosenSet) },
          autoFeedback: `Đúng ${hits}/${correctSet.size} ý, chọn thừa ${falsePositives} ý.`,
        };
      }

      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        type: q.type,
        topic: q.topic,
        cognitiveLevel: q.cognitiveLevel,
        maxPoints,
        earnedPoints: 0,
        status: 'wrong',
        studentAnswer: { selectedOptionIds: Array.from(chosenSet) },
        autoFeedback: `Chọn đúng ${hits}/${correctSet.size} phương án (chưa đạt yêu cầu toàn phần).`,
      };
    }

    case 'true_false': {
      const statements = q.statements || [];
      const bMap = ans.booleanMap || {};
      if (statements.length === 0) {
        return {
          questionId: q.id,
          orderIndex: q.orderIndex,
          type: q.type,
          topic: q.topic,
          cognitiveLevel: q.cognitiveLevel,
          maxPoints,
          earnedPoints: 0,
          status: 'wrong',
          studentAnswer: { booleanMap: bMap },
        };
      }

      let correctStatements = 0;
      for (const st of statements) {
        if (typeof bMap[st.id] === 'boolean' && bMap[st.id] === Boolean(st.isTrue)) {
          correctStatements++;
        }
      }
      const earned = round2((correctStatements / statements.length) * maxPoints);
      const status =
        correctStatements === statements.length
          ? 'correct'
          : correctStatements > 0
          ? 'partial'
          : 'wrong';
      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        type: q.type,
        topic: q.topic,
        cognitiveLevel: q.cognitiveLevel,
        maxPoints,
        earnedPoints: earned,
        status,
        studentAnswer: { booleanMap: bMap },
        autoFeedback: `Đúng ${correctStatements}/${statements.length} mệnh đề.`,
      };
    }

    case 'numeric': {
      const expected = String(q.numericAnswer || q.acceptedAnswers?.[0] || '');
      const tol =
        q.numericTolerance !== undefined ? q.numericTolerance : defaultNumericTolerance;
      const result = evaluateNumericMatch(ans.textValue || '', expected, tol);
      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        type: q.type,
        topic: q.topic,
        cognitiveLevel: q.cognitiveLevel,
        maxPoints,
        earnedPoints: result.matched ? maxPoints : 0,
        status: result.matched ? 'correct' : 'wrong',
        studentAnswer: { textValue: String(ans.textValue || '').trim() },
        autoFeedback: result.matched
          ? result.exact
            ? 'Kết quả số chính xác.'
            : `Đúng trong phạm vi sai số cho phép (±${tol}).`
          : 'Kết quả số chưa khớp.',
      };
    }

    case 'fill_blank':
    case 'short_answer': {
      const studentText = String(ans.textValue || '').trim();
      const accepted = q.acceptedAnswers || [];
      const normStudent = normalizeShortText(studentText, q.caseSensitive);
      const textMatched = accepted.some(
        (acc) => normalizeShortText(acc, q.caseSensitive) === normStudent
      );
      const mathMatched =
        !textMatched &&
        accepted.some((acc) => evaluateNumericMatch(studentText, acc, 0).matched);
      const matched = textMatched || mathMatched;
      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        type: q.type,
        topic: q.topic,
        cognitiveLevel: q.cognitiveLevel,
        maxPoints,
        earnedPoints: matched ? maxPoints : 0,
        status: matched ? 'correct' : 'wrong',
        studentAnswer: { textValue: studentText },
        autoFeedback: matched ? 'Đáp án chính xác.' : 'Đáp án chưa khớp với đáp án chuẩn.',
      };
    }

    case 'matching': {
      const pairs = q.matchingPairs || [];
      const map = ans.matchingMap || {};
      if (pairs.length === 0) {
        return {
          questionId: q.id,
          orderIndex: q.orderIndex,
          type: q.type,
          topic: q.topic,
          cognitiveLevel: q.cognitiveLevel,
          maxPoints,
          earnedPoints: 0,
          status: 'wrong',
          studentAnswer: { matchingMap: map },
        };
      }
      let matchedCount = 0;
      for (const pair of pairs) {
        if (map[pair.id] === pair.id) matchedCount++;
      }
      const earned = round2((matchedCount / pairs.length) * maxPoints);
      const status =
        matchedCount === pairs.length ? 'correct' : matchedCount > 0 ? 'partial' : 'wrong';
      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        type: q.type,
        topic: q.topic,
        cognitiveLevel: q.cognitiveLevel,
        maxPoints,
        earnedPoints: earned,
        status,
        studentAnswer: { matchingMap: map },
        autoFeedback: `Nối đúng ${matchedCount}/${pairs.length} cặp.`,
      };
    }

    case 'ordering': {
      const expectedIds = q.correctOrderIds || [];
      const givenIds = ans.orderIds || [];
      if (expectedIds.length === 0) {
        return {
          questionId: q.id,
          orderIndex: q.orderIndex,
          type: q.type,
          topic: q.topic,
          cognitiveLevel: q.cognitiveLevel,
          maxPoints,
          earnedPoints: 0,
          status: 'wrong',
          studentAnswer: { orderIds: givenIds },
        };
      }
      let inPlace = 0;
      for (let i = 0; i < expectedIds.length; i++) {
        if (givenIds[i] === expectedIds[i]) inPlace++;
      }
      const exact =
        givenIds.length === expectedIds.length && inPlace === expectedIds.length;
      const earned = exact ? maxPoints : 0;
      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        type: q.type,
        topic: q.topic,
        cognitiveLevel: q.cognitiveLevel,
        maxPoints,
        earnedPoints: earned,
        status: exact ? 'correct' : 'wrong',
        studentAnswer: { orderIds: givenIds },
        autoFeedback: exact
          ? 'Thứ tự hoàn toàn chính xác.'
          : `Đúng vị trí ${inPlace}/${expectedIds.length} mục.`,
      };
    }

    case 'essay': {
      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        type: q.type,
        topic: q.topic,
        cognitiveLevel: q.cognitiveLevel,
        maxPoints,
        earnedPoints: 0,
        status: 'pending_manual',
        studentAnswer: { textValue: String(ans.textValue || '') },
        autoFeedback: 'Chờ giáo viên chấm tự luận (có thể dùng AI gợi ý rubric).',
      };
    }

    default:
      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        type: q.type,
        topic: q.topic,
        cognitiveLevel: q.cognitiveLevel,
        maxPoints,
        earnedPoints: 0,
        status: 'wrong',
        studentAnswer: ans,
      };
  }
}

export function buildBreakdownsFromQuestionResults(
  questionResults: QuizQuestionGradingResult[],
  maxScore: number
): {
  totalScore: number;
  correctCount: number;
  partialCount: number;
  wrongCount: number;
  blankCount: number;
  pendingManualCount: number;
  accuracyPercent: number;
  topicBreakdown: QuizTopicBreakdown[];
  cognitiveBreakdown: QuizCognitiveBreakdown[];
  weakTopics: string[];
} {
  let rawTotal = 0;
  let correctCount = 0;
  let partialCount = 0;
  let wrongCount = 0;
  let blankCount = 0;
  let pendingManualCount = 0;

  const topicMap = new Map<string, QuizTopicBreakdown>();
  const cogMap = new Map<QuizCognitiveLevel, QuizCognitiveBreakdown>();

  for (const lvl of QUIZ_COGNITIVE_LEVELS) {
    cogMap.set(lvl, {
      level: lvl,
      totalQuestions: 0,
      correctCount: 0,
      earnedPoints: 0,
      maxPoints: 0,
      accuracyPercent: 0,
    });
  }

  for (const qr of questionResults) {
    rawTotal += Math.max(0, Number(qr.earnedPoints) || 0);
    if (qr.status === 'correct') correctCount++;
    else if (qr.status === 'partial') partialCount++;
    else if (qr.status === 'wrong') wrongCount++;
    else if (qr.status === 'blank') blankCount++;
    else if (qr.status === 'pending_manual') pendingManualCount++;

    const topicKey = qr.topic || 'Tổng hợp';
    const tb = topicMap.get(topicKey) || {
      topic: topicKey,
      totalQuestions: 0,
      correctCount: 0,
      blankCount: 0,
      earnedPoints: 0,
      maxPoints: 0,
      accuracyPercent: 0,
    };
    tb.totalQuestions++;
    if (qr.status === 'correct') tb.correctCount++;
    if (qr.status === 'blank') tb.blankCount++;
    tb.earnedPoints = round2(tb.earnedPoints + qr.earnedPoints);
    tb.maxPoints = round2(tb.maxPoints + qr.maxPoints);
    topicMap.set(topicKey, tb);

    const cb = cogMap.get(qr.cognitiveLevel) || {
      level: qr.cognitiveLevel,
      totalQuestions: 0,
      correctCount: 0,
      earnedPoints: 0,
      maxPoints: 0,
      accuracyPercent: 0,
    };
    cb.totalQuestions++;
    if (qr.status === 'correct') cb.correctCount++;
    cb.earnedPoints = round2(cb.earnedPoints + qr.earnedPoints);
    cb.maxPoints = round2(cb.maxPoints + qr.maxPoints);
    cogMap.set(qr.cognitiveLevel, cb);
  }

  const totalScore = round2(clamp(rawTotal, 0, Math.max(0, maxScore)));
  const topicBreakdown = Array.from(topicMap.values()).map((tb) => ({
    ...tb,
    accuracyPercent:
      tb.maxPoints > 0 ? Math.round((tb.earnedPoints / tb.maxPoints) * 100) : 0,
  }));
  const cognitiveBreakdown = Array.from(cogMap.values())
    .filter((cb) => cb.totalQuestions > 0)
    .map((cb) => ({
      ...cb,
      accuracyPercent:
        cb.maxPoints > 0 ? Math.round((cb.earnedPoints / cb.maxPoints) * 100) : 0,
    }));

  const gradedCount = questionResults.length - pendingManualCount;
  const accuracyPercent =
    gradedCount > 0 ? Math.round((correctCount / gradedCount) * 100) : 0;

  const weakTopics = topicBreakdown
    .filter((t) => t.accuracyPercent < 60 && t.totalQuestions > 0)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent)
    .map((t) => t.topic);

  return {
    totalScore,
    correctCount,
    partialCount,
    wrongCount,
    blankCount,
    pendingManualCount,
    accuracyPercent,
    topicBreakdown,
    cognitiveBreakdown,
    weakTopics,
  };
}

export function gradeQuizAttempt(params: {
  resultId: string;
  quizId: string;
  quizVersion: number;
  maxScore: number;
  attemptId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  classId: string;
  className: string;
  attemptNumber: number;
  elapsedSeconds: number;
  submittedAt: string;
  timedOut: boolean;
  questions: QuizQuestionSnapshot[];
  answersByQuestionId: Record<string, QuizAnswerPayload>;
  defaultMultiChoiceMode: 'all_or_nothing' | 'partial';
  defaultNumericTolerance: number;
}): QuizResultRecord {
  const orderedQuestions = [...params.questions].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );
  const questionResults = orderedQuestions.map((q) =>
    gradeSingleQuestion(
      q,
      params.answersByQuestionId[q.id],
      params.defaultMultiChoiceMode,
      params.defaultNumericTolerance
    )
  );

  // Normalize maxPoints check: if sum of question maxPoints differs slightly from quiz.maxScore, clamp total strictly
  const summary = buildBreakdownsFromQuestionResults(questionResults, params.maxScore);

  return {
    id: params.resultId,
    quizId: params.quizId,
    quizVersion: params.quizVersion,
    attemptId: params.attemptId,
    studentId: params.studentId,
    studentCode: params.studentCode,
    studentName: params.studentName,
    classId: params.classId,
    className: params.className,
    attemptNumber: params.attemptNumber,
    totalScore: summary.totalScore,
    maxScore: params.maxScore,
    correctCount: summary.correctCount,
    partialCount: summary.partialCount,
    wrongCount: summary.wrongCount,
    blankCount: summary.blankCount,
    pendingManualCount: summary.pendingManualCount,
    accuracyPercent: summary.accuracyPercent,
    elapsedSeconds: Math.max(0, Math.round(params.elapsedSeconds)),
    submittedAt: params.submittedAt,
    timedOut: params.timedOut,
    questionResults,
    topicBreakdown: summary.topicBreakdown,
    cognitiveBreakdown: summary.cognitiveBreakdown,
    weakTopics: summary.weakTopics,
    needsTeacherReview: summary.pendingManualCount > 0,
  };
}
