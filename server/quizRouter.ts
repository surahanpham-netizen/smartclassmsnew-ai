import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import type { Role } from '../src/types';
import type {
  QuizAnswerPayload,
  QuizAttemptRecord,
  QuizCognitiveLevel,
  QuizDefinition,
  QuizQuestionSnapshot,
  QuizQuestionType,
  QuizReportDTO,
  QuizResultRecord,
  QuizSessionRecord,
  StudentQuizQuestionDTO,
} from '../src/types/quizDomain';
import {
  loadAssignmentsDb,
  verifySessionToken,
  ServerUserRecord,
} from './assignmentsDb';
import {
  generateQuizCode,
  generateSessionCode,
  hashPasscode,
  loadQuizDb,
  saveQuizDb,
  verifyPasscode,
} from './quizDb';
import {
  buildBreakdownsFromQuestionResults,
  gradeQuizAttempt,
} from './quizGradingService';
import {
  classifyGeminiError,
  redactSecrets,
} from './geminiService';
import {
  generateQuizStudentFeedbackText,
  handleQuizAiGenerate,
  handleQuizAiGradeEssay,
} from './geminiHandlers';
import { shuffleWithSeed } from '../src/utils/quizDistribution';
import { SEED_CLASSES, SEED_STUDENTS } from '../src/data/seedData';

interface AuthedRequest extends Request {
  authUser?: ServerUserRecord;
}

const TIMER_GRACE_MS = 8_000;

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để sử dụng phân hệ Quiz.' });
    return;
  }
  const users = loadAssignmentsDb().users;
  const user = verifySessionToken(token, users);
  if (!user) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireRole(roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
      return;
    }
    next();
  };
}

function sanitizeQuizForClient(q: QuizDefinition): QuizDefinition {
  const { joinPasscode, ...restSettings } = q.settings;
  return {
    ...q,
    settings: {
      ...restSettings,
      hasPasscode: Boolean(joinPasscode || restSettings.hasPasscode),
    },
  };
}

function sanitizeQuestionForStudent(
  q: QuizQuestionSnapshot,
  revealAnswers: boolean,
  revealExplanations: boolean,
  optionOrder?: string[]
): StudentQuizQuestionDTO {
  const orderedOptions = q.options
    ? optionOrder && optionOrder.length === q.options.length
      ? optionOrder
          .map((id) => q.options!.find((o) => o.id === id))
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
      : q.options
    : undefined;

  const base: StudentQuizQuestionDTO = {
    id: q.id,
    sourceQuestionId: q.sourceQuestionId,
    quizId: q.quizId,
    version: q.version,
    orderIndex: q.orderIndex,
    type: q.type,
    topicId: q.topicId,
    topic: q.topic,
    cognitiveLevel: q.cognitiveLevel,
    prompt: q.prompt,
    points: q.points,
    options: orderedOptions,
    multiChoiceGrading: q.multiChoiceGrading,
    statements: q.statements?.map((st) => ({ id: st.id, text: st.text })),
    caseSensitive: q.caseSensitive,
    numericTolerance: q.numericTolerance,
    matchingLeftItems: q.matchingPairs?.map((p) => ({ id: p.id, text: p.left })),
    matchingRightChoices: q.matchingPairs
      ? shuffleWithSeed(
          q.matchingPairs.map((p) => ({ id: p.id, text: p.right })),
          q.id.split('').reduce((s, c) => s + c.charCodeAt(0), 0)
        )
      : undefined,
    orderingItems: q.orderingItems
      ? shuffleWithSeed(
          q.orderingItems,
          q.id.split('').reduce((s, c) => s + c.charCodeAt(0), 7)
        )
      : undefined,
    rubric: q.rubric,
    mathWarning: q.mathWarning,
    aiGenerated: q.aiGenerated,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
  };

  if (revealAnswers) {
    base.correctOptionIds = q.correctOptionIds;
    base.acceptedAnswers = q.acceptedAnswers;
    base.numericAnswer = q.numericAnswer;
    base.correctOrderIds = q.correctOrderIds;
    base.sampleAnswer = q.sampleAnswer;
    if (q.matchingPairs) {
      base.correctPairs = q.matchingPairs.map((p) => ({ leftId: p.id, rightId: p.id }));
    }
    if (q.statements) {
      const bm: Record<string, boolean> = {};
      q.statements.forEach((st) => {
        bm[st.id] = Boolean(st.isTrue);
      });
      base.correctBooleanMap = bm;
    }
  }
  if (revealExplanations) {
    base.explanation = q.explanation;
  }
  return base;
}

function getEffectiveStatus(q: QuizDefinition, nowMs = Date.now()): QuizDefinition['status'] {
  if (q.status === 'archived' || q.status === 'draft' || q.status === 'ended') {
    return q.status;
  }
  const startMs = new Date(q.startAt).getTime();
  const endMs = new Date(q.endAt).getTime();
  if (!Number.isNaN(endMs) && nowMs > endMs && q.status === 'live') {
    return 'ended';
  }
  if (q.status === 'scheduled' && !Number.isNaN(startMs) && nowMs >= startMs) {
    return !Number.isNaN(endMs) && nowMs > endMs ? 'ended' : 'live';
  }
  return q.status;
}

function normalizePromptKey(prompt: string): string {
  return String(prompt || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

function neutralizeSpreadsheetCell(value: unknown): string | number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) return `'${s}`;
  return s;
}

function getStudentIdentity(user: ServerUserRecord): {
  studentId: string;
  studentCode: string;
  studentName: string;
  classId: string;
  className: string;
} {
  const stu = user.studentId ? SEED_STUDENTS.find((s) => s.id === user.studentId) : undefined;
  const classId = stu?.classId || user.assignedClassIds[0] || 'class-6a1';
  const cls = SEED_CLASSES.find((c) => c.id === classId);
  return {
    studentId: stu?.id || user.studentId || user.id,
    studentCode: stu?.studentCode || `HS-${user.id.slice(-4).toUpperCase()}`,
    studentName: stu?.name || user.name,
    classId,
    className: stu?.className || cls?.name.split(' - ')[0] || '6A1',
  };
}

function getQuizVersionQuestions(
  db: ReturnType<typeof loadQuizDb>,
  quizId: string,
  version: number
): QuizQuestionSnapshot[] {
  return db.quizQuestions
    .filter((qq) => qq.quizId === quizId && qq.version === version)
    .sort((a, b) => a.orderIndex - b.orderIndex);
}

function normalizeIncomingQuestions(
  rawList: unknown[],
  quizId: string,
  version: number
): QuizQuestionSnapshot[] {
  const now = new Date().toISOString();
  const allowedTypes: QuizQuestionType[] = [
    'single_choice',
    'multiple_choice',
    'true_false',
    'fill_blank',
    'numeric',
    'matching',
    'ordering',
    'short_answer',
    'essay',
  ];

  return rawList.map((rawItem, idx) => {
    const item = (rawItem && typeof rawItem === 'object' ? rawItem : {}) as Record<string, unknown>;
    const qType = allowedTypes.includes(item.type as QuizQuestionType)
      ? (item.type as QuizQuestionType)
      : 'single_choice';

    const cogRaw = String(item.cognitiveLevel || 'Thông hiểu');
    const cognitiveLevel: QuizCognitiveLevel = (
      ['Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao'].includes(cogRaw)
        ? cogRaw
        : cogRaw === 'Dễ'
        ? 'Nhận biết'
        : cogRaw === 'Khó'
        ? 'Vận dụng'
        : 'Thông hiểu'
    ) as QuizCognitiveLevel;

    const id = String(item.id || `qq-${quizId}-v${version}-${idx + 1}-${crypto.randomBytes(3).toString('hex')}`);

    const snap: QuizQuestionSnapshot = {
      id,
      sourceQuestionId: item.sourceQuestionId ? String(item.sourceQuestionId) : undefined,
      quizId,
      version,
      orderIndex: idx + 1,
      type: qType,
      topicId: item.topicId ? String(item.topicId) : undefined,
      topic: String(item.topic || 'Tổng hợp').trim(),
      cognitiveLevel,
      prompt: String(item.prompt || '').trim(),
      points: Math.max(0.25, Math.min(100, Number(item.points) || 1)),
      explanation: item.explanation ? String(item.explanation) : '',
      rubric: item.rubric ? String(item.rubric) : undefined,
      sampleAnswer: item.sampleAnswer ? String(item.sampleAnswer) : undefined,
      aiGenerated: Boolean(item.aiGenerated),
      mathWarning: item.mathWarning ? String(item.mathWarning) : undefined,
      createdAt: String(item.createdAt || now),
      updatedAt: now,
    };

    if (qType === 'single_choice' || qType === 'multiple_choice') {
      const rawOpts = Array.isArray(item.options) ? item.options : [];
      snap.options = rawOpts.map((o, oIdx) => {
        if (o && typeof o === 'object') {
          const rec = o as { id?: string; text?: string };
          return {
            id: String(rec.id || `opt-${oIdx + 1}-${crypto.randomBytes(2).toString('hex')}`),
            text: String(rec.text || ''),
          };
        }
        return {
          id: `opt-${oIdx + 1}-${crypto.randomBytes(2).toString('hex')}`,
          text: String(o || ''),
        };
      });
      const validIds = new Set(snap.options.map((o) => o.id));
      const rawCorrectIds = Array.isArray(item.correctOptionIds)
        ? item.correctOptionIds.map(String).filter((cid) => validIds.has(cid))
        : [];
      snap.correctOptionIds =
        rawCorrectIds.length > 0
          ? Array.from(new Set(rawCorrectIds))
          : snap.options[0]
          ? [snap.options[0].id]
          : [];
      if (qType === 'single_choice' && snap.correctOptionIds.length > 1) {
        snap.correctOptionIds = [snap.correctOptionIds[0]];
      }
      snap.multiChoiceGrading =
        item.multiChoiceGrading === 'partial' ? 'partial' : 'all_or_nothing';
    } else if (qType === 'true_false') {
      const rawSt = Array.isArray(item.statements) ? item.statements : [];
      snap.statements = rawSt.map((st, sIdx) => {
        const rec = (st && typeof st === 'object' ? st : {}) as {
          id?: string;
          text?: string;
          isTrue?: boolean;
        };
        return {
          id: String(rec.id || `tf-${sIdx + 1}-${crypto.randomBytes(2).toString('hex')}`),
          text: String(rec.text || ''),
          isTrue: Boolean(rec.isTrue),
        };
      });
    } else if (qType === 'matching') {
      const rawPairs = Array.isArray(item.matchingPairs) ? item.matchingPairs : [];
      snap.matchingPairs = rawPairs.map((p, pIdx) => {
        const rec = (p && typeof p === 'object' ? p : {}) as {
          id?: string;
          left?: string;
          right?: string;
        };
        return {
          id: String(rec.id || `mp-${pIdx + 1}-${crypto.randomBytes(2).toString('hex')}`),
          left: String(rec.left || ''),
          right: String(rec.right || ''),
        };
      });
    } else if (qType === 'ordering') {
      const rawItems = Array.isArray(item.orderingItems) ? item.orderingItems : [];
      snap.orderingItems = rawItems.map((oi, oIdx) => {
        if (oi && typeof oi === 'object') {
          const rec = oi as { id?: string; text?: string };
          return {
            id: String(rec.id || `ord-${oIdx + 1}-${crypto.randomBytes(2).toString('hex')}`),
            text: String(rec.text || ''),
          };
        }
        return {
          id: `ord-${oIdx + 1}-${crypto.randomBytes(2).toString('hex')}`,
          text: String(oi || ''),
        };
      });
      const validIds = new Set(snap.orderingItems.map((i) => i.id));
      const givenOrder = Array.isArray(item.correctOrderIds)
        ? item.correctOrderIds.map(String).filter((cid) => validIds.has(cid))
        : [];
      snap.correctOrderIds =
        givenOrder.length === snap.orderingItems.length
          ? givenOrder
          : snap.orderingItems.map((i) => i.id);
    } else if (qType === 'numeric') {
      snap.numericAnswer = String(item.numericAnswer ?? '').trim();
      snap.numericTolerance = Math.max(0, Number(item.numericTolerance) || 0);
    } else if (qType === 'fill_blank' || qType === 'short_answer') {
      snap.acceptedAnswers = Array.isArray(item.acceptedAnswers)
        ? item.acceptedAnswers.map((a) => String(a).trim()).filter(Boolean)
        : [String(item.acceptedAnswers || '').trim()].filter(Boolean);
      snap.caseSensitive = Boolean(item.caseSensitive);
    }

    return snap;
  });
}

function finalizeAndStoreAttemptResult(
  db: ReturnType<typeof loadQuizDb>,
  quiz: QuizDefinition,
  attempt: QuizAttemptRecord,
  timedOut: boolean
): QuizResultRecord {
  // Check if result already exists (atomic idempotency guard)
  const existing = db.quizResults.find((r) => r.attemptId === attempt.id);
  if (existing) return existing;

  const submittedAt = new Date().toISOString();
  const startedMs = new Date(attempt.startedAt).getTime();
  const expiresMs = new Date(attempt.expiresAt).getTime();
  const cappedNowMs = Math.min(Date.now(), expiresMs);
  const elapsedSeconds = Math.max(0, Math.round((cappedNowMs - startedMs) / 1000));

  const questions = getQuizVersionQuestions(db, quiz.id, attempt.quizVersion);
  const answersByQuestionId: Record<string, QuizAnswerPayload> = {};
  for (const ans of db.quizAnswers) {
    if (ans.attemptId === attempt.id) {
      answersByQuestionId[ans.questionId] = ans.answer;
    }
  }

  const result = gradeQuizAttempt({
    resultId: `qres-${attempt.id}`,
    quizId: quiz.id,
    quizVersion: attempt.quizVersion,
    maxScore: quiz.maxScore,
    attemptId: attempt.id,
    studentId: attempt.studentId,
    studentCode: attempt.studentCode,
    studentName: attempt.studentName,
    classId: attempt.classId,
    className: attempt.className,
    attemptNumber: attempt.attemptNumber,
    elapsedSeconds,
    submittedAt,
    timedOut,
    questions,
    answersByQuestionId,
    defaultMultiChoiceMode: quiz.settings.multiChoiceGrading,
    defaultNumericTolerance: quiz.settings.numericToleranceDefault,
  });

  attempt.status = result.needsTeacherReview
    ? timedOut
      ? 'timed_out'
      : 'submitted'
    : 'graded';
  attempt.submittedAt = submittedAt;
  attempt.elapsedSeconds = elapsedSeconds;

  db.quizResults.unshift(result);

  // Sync live session participant progress if part of a Live room
  if (attempt.sessionCode) {
    const sess = db.quizSessions.find((s) => s.sessionCode === attempt.sessionCode);
    if (sess) {
      const part = sess.participants.find((p) => p.studentId === attempt.studentId);
      if (part) {
        part.status = 'submitted';
        part.score = result.totalScore;
        part.elapsedSeconds = result.elapsedSeconds;
        part.answeredCount = questions.length - result.blankCount;
      }
    }
  }

  saveQuizDb(db);
  return result;
}

function buildQuizReport(db: ReturnType<typeof loadQuizDb>, quiz: QuizDefinition): QuizReportDTO {
  const version = quiz.publishedVersion ?? quiz.version;
  const questions = getQuizVersionQuestions(db, quiz.id, version);
  const allResults = db.quizResults.filter((r) => r.quizId === quiz.id);

  // Keep highest/latest best result per student (latest attempt for completion reporting)
  const latestByStudent = new Map<string, QuizResultRecord>();
  for (const r of allResults) {
    const prev = latestByStudent.get(r.studentId);
    if (!prev || new Date(r.submittedAt).getTime() >= new Date(prev.submittedAt).getTime()) {
      latestByStudent.set(r.studentId, r);
    }
  }
  const uniqueResults = Array.from(latestByStudent.values());

  const enrolledStudents = SEED_STUDENTS.filter(
    (s) => s.status === 'studying' && quiz.classIds.includes(s.classId)
  );
  const assignedStudents = Math.max(enrolledStudents.length, uniqueResults.length);
  const completedStudents = uniqueResults.length;
  const pendingStudents = Math.max(0, assignedStudents - completedStudents);
  const completionRate =
    assignedStudents > 0 ? Math.round((completedStudents / assignedStudents) * 100) : 0;

  const scores = uniqueResults.map((r) => r.totalScore);
  const avgScore =
    scores.length > 0
      ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100
      : 0;
  const highestScore = scores.length > 0 ? Math.max(...scores) : 0;
  const lowestScore = scores.length > 0 ? Math.min(...scores) : 0;
  const avgElapsedSeconds =
    uniqueResults.length > 0
      ? Math.round(
          uniqueResults.reduce((a, r) => a + r.elapsedSeconds, 0) / uniqueResults.length
        )
      : 0;
  const pendingEssayReviews = uniqueResults.filter((r) => r.needsTeacherReview).length;

  // Score distribution relative to maxScore
  const bins = [
    { label: '0 – 4', min: 0, max: 0.4 },
    { label: '4 – 5', min: 0.4, max: 0.5 },
    { label: '5 – 6.5', min: 0.5, max: 0.65 },
    { label: '6.5 – 8', min: 0.65, max: 0.8 },
    { label: '8 – 9', min: 0.8, max: 0.9 },
    { label: '9 – 10', min: 0.9, max: 1.01 },
  ];
  const scoreDistribution = bins.map((b) => ({
    range: b.label,
    count: uniqueResults.filter((r) => {
      const ratio = quiz.maxScore > 0 ? r.totalScore / quiz.maxScore : 0;
      return ratio >= b.min && ratio < b.max;
    }).length,
  }));

  // Question stats
  const questionStats = questions.map((q) => {
    let correctCount = 0;
    let partialCount = 0;
    let wrongCount = 0;
    let blankCount = 0;
    for (const r of uniqueResults) {
      const qr = r.questionResults.find((x) => x.questionId === q.id);
      if (!qr) continue;
      if (qr.status === 'correct') correctCount++;
      else if (qr.status === 'partial') partialCount++;
      else if (qr.status === 'wrong') wrongCount++;
      else if (qr.status === 'blank') blankCount++;
    }
    const total = uniqueResults.length;
    const wrongRatePercent =
      total > 0 ? Math.round(((wrongCount + blankCount) / total) * 100) : 0;
    return {
      questionId: q.id,
      orderIndex: q.orderIndex,
      prompt: q.prompt,
      type: q.type,
      topic: q.topic,
      cognitiveLevel: q.cognitiveLevel,
      correctCount,
      partialCount,
      wrongCount,
      blankCount,
      wrongRatePercent,
      flaggedHighError: total >= 2 && wrongRatePercent >= 50,
    };
  });

  // Aggregate topic stats
  const topicAgg = new Map<
    string,
    { topic: string; totalQuestions: number; correctCount: number; blankCount: number; earnedPoints: number; maxPoints: number }
  >();
  const cogAgg = new Map<
    QuizCognitiveLevel,
    { level: QuizCognitiveLevel; totalQuestions: number; correctCount: number; earnedPoints: number; maxPoints: number }
  >();

  for (const r of uniqueResults) {
    for (const tb of r.topicBreakdown) {
      const cur = topicAgg.get(tb.topic) || {
        topic: tb.topic,
        totalQuestions: 0,
        correctCount: 0,
        blankCount: 0,
        earnedPoints: 0,
        maxPoints: 0,
      };
      cur.totalQuestions += tb.totalQuestions;
      cur.correctCount += tb.correctCount;
      cur.blankCount += tb.blankCount;
      cur.earnedPoints += tb.earnedPoints;
      cur.maxPoints += tb.maxPoints;
      topicAgg.set(tb.topic, cur);
    }
    for (const cb of r.cognitiveBreakdown) {
      const cur = cogAgg.get(cb.level) || {
        level: cb.level,
        totalQuestions: 0,
        correctCount: 0,
        earnedPoints: 0,
        maxPoints: 0,
      };
      cur.totalQuestions += cb.totalQuestions;
      cur.correctCount += cb.correctCount;
      cur.earnedPoints += cb.earnedPoints;
      cur.maxPoints += cb.maxPoints;
      cogAgg.set(cb.level, cur);
    }
  }

  const topicStats = Array.from(topicAgg.values()).map((t) => ({
    ...t,
    earnedPoints: Math.round(t.earnedPoints * 100) / 100,
    maxPoints: Math.round(t.maxPoints * 100) / 100,
    accuracyPercent: t.maxPoints > 0 ? Math.round((t.earnedPoints / t.maxPoints) * 100) : 0,
  }));

  const cognitiveStats = Array.from(cogAgg.values()).map((c) => ({
    ...c,
    earnedPoints: Math.round(c.earnedPoints * 100) / 100,
    maxPoints: Math.round(c.maxPoints * 100) / 100,
    accuracyPercent: c.maxPoints > 0 ? Math.round((c.earnedPoints / c.maxPoints) * 100) : 0,
  }));

  const classComparison = quiz.classIds.map((cId, idx) => {
    const className = quiz.classNames[idx] || cId;
    const assignedCount = SEED_STUDENTS.filter(
      (s) => s.status === 'studying' && s.classId === cId
    ).length;
    const classResults = uniqueResults.filter((r) => r.classId === cId);
    const cAvg =
      classResults.length > 0
        ? Math.round(
            (classResults.reduce((s, r) => s + r.totalScore, 0) / classResults.length) * 100
          ) / 100
        : 0;
    return {
      classId: cId,
      className,
      assignedCount,
      completedCount: classResults.length,
      avgScore: cAvg,
    };
  });

  return {
    quizId: quiz.id,
    quizTitle: quiz.title,
    subject: quiz.subject,
    maxScore: quiz.maxScore,
    generatedAt: new Date().toISOString(),
    kpis: {
      assignedStudents,
      completedStudents,
      pendingStudents,
      completionRate,
      avgScore,
      highestScore,
      lowestScore,
      avgElapsedSeconds,
      pendingEssayReviews,
    },
    scoreDistribution,
    questionStats,
    topicStats,
    cognitiveStats,
    classComparison,
    studentResults: allResults.sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    ),
  };
}

export function createQuizRouter(): express.Router {
  const router = express.Router();

  // Require auth on all Quiz endpoints
  router.use(requireAuth);

  // ==================== LIST QUIZZES ====================
  router.get('/', (req: AuthedRequest, res: Response) => {
    const db = loadQuizDb();
    const user = req.authUser!;
    const {
      search = '',
      classId = '',
      subject = '',
      status = '',
      dateFrom = '',
      dateTo = '',
    } = req.query as Record<string, string>;

    const nowMs = Date.now();
    let list = db.quizzes.map((q) => {
      const effectiveStatus = getEffectiveStatus(q, nowMs);
      const results = db.quizResults.filter((r) => r.quizId === q.id);
      const uniqueStudents = new Map<string, QuizResultRecord>();
      results.forEach((r) => {
        const prev = uniqueStudents.get(r.studentId);
        if (!prev || new Date(r.submittedAt) >= new Date(prev.submittedAt)) {
          uniqueStudents.set(r.studentId, r);
        }
      });
      const vals = Array.from(uniqueStudents.values());
      const avg =
        vals.length > 0
          ? Math.round((vals.reduce((s, r) => s + r.totalScore, 0) / vals.length) * 100) / 100
          : 0;
      const version = q.publishedVersion ?? q.version;
      const qCount = db.quizQuestions.filter(
        (qq) => qq.quizId === q.id && qq.version === version
      ).length;

      return {
        ...sanitizeQuizForClient(q),
        status: effectiveStatus,
        questionCount: qCount || q.questionCount,
        submissionsCount: vals.length,
        avgScore: avg,
      };
    });

    if (user.role === 'STUDENT') {
      const stu = getStudentIdentity(user);
      list = list.filter(
        (q) =>
          (q.status === 'live' || q.status === 'ended' || q.status === 'scheduled') &&
          (q.classIds.includes(stu.classId) || q.joinMode === 'live')
      );
    }

    if (search.trim()) {
      const kw = search.trim().toLowerCase();
      list = list.filter(
        (q) =>
          q.title.toLowerCase().includes(kw) ||
          q.code.toLowerCase().includes(kw) ||
          q.subject.toLowerCase().includes(kw)
      );
    }
    if (classId && classId !== 'all') {
      list = list.filter((q) => q.classIds.includes(classId));
    }
    if (subject && subject !== 'all') {
      list = list.filter((q) => q.subject.toLowerCase() === subject.toLowerCase());
    }
    if (status && status !== 'all') {
      list = list.filter((q) => q.status === status);
    }
    if (dateFrom) {
      const fromMs = new Date(dateFrom).getTime();
      if (!Number.isNaN(fromMs)) {
        list = list.filter((q) => new Date(q.createdAt).getTime() >= fromMs);
      }
    }
    if (dateTo) {
      const toMs = new Date(dateTo).getTime() + 86400000;
      if (!Number.isNaN(toMs)) {
        list = list.filter((q) => new Date(q.createdAt).getTime() <= toMs);
      }
    }

    list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    // For students, also return their attempt counts per quiz
    const myAttemptsSummary: Record<string, { attemptsUsed: number; bestScore: number | null; activeAttemptId: string | null }> = {};
    if (user.role === 'STUDENT') {
      const stu = getStudentIdentity(user);
      for (const q of list) {
        const atts = db.quizAttempts.filter(
          (a) => a.quizId === q.id && a.studentId === stu.studentId
        );
        const ress = db.quizResults.filter(
          (r) => r.quizId === q.id && r.studentId === stu.studentId
        );
        const active = atts.find((a) => a.status === 'in_progress' && new Date(a.expiresAt).getTime() > nowMs);
        myAttemptsSummary[q.id] = {
          attemptsUsed: atts.filter((a) => a.status !== 'in_progress').length,
          bestScore:
            ress.length > 0 ? Math.max(...ress.map((r) => r.totalScore)) : null,
          activeAttemptId: active ? active.id : null,
        };
      }
    }

    res.json({ items: list, myAttemptsSummary });
  });

  // ==================== AI 3-MODE QUESTION GENERATOR ====================
  router.post(
    '/ai/generate',
    requireRole(['TEACHER', 'ADMIN']),
    async (req: AuthedRequest, res: Response) => {
      const result = await handleQuizAiGenerate(req.body);
      res.status(result.status).json(result.body);
    }
  );

  // ==================== AI ESSAY RUBRIC GRADING SUGGESTION ====================
  router.post(
    '/ai/grade-essay',
    requireRole(['TEACHER', 'ADMIN']),
    async (req: AuthedRequest, res: Response) => {
      const result = await handleQuizAiGradeEssay(req.body);
      res.status(result.status).json(result.body);
    }
  );

  // ==================== AI PERSONALIZED STUDENT FEEDBACK ====================
  router.post('/ai/student-feedback', async (req: AuthedRequest, res: Response) => {
    try {
      const { resultId } = (req.body || {}) as { resultId?: string };
      const db = loadQuizDb();
      const user = req.authUser!;
      const result = db.quizResults.find((r) => r.id === resultId);
      if (!result) {
        res.status(404).json({ error: 'Không tìm thấy kết quả bài làm.' });
        return;
      }
      if (user.role === 'STUDENT') {
        const stu = getStudentIdentity(user);
        if (result.studentId !== stu.studentId) {
          res.status(403).json({ error: 'Bạn chỉ có thể xem nhận xét cho bài làm của chính mình.' });
          return;
        }
      }
      if (result.aiReviewFeedback) {
        res.json({ feedback: result.aiReviewFeedback });
        return;
      }

      const quiz = db.quizzes.find((q) => q.id === result.quizId);
      const questions = quiz ? getQuizVersionQuestions(db, quiz.id, result.quizVersion) : [];
      const wrongSummary = result.questionResults
        .filter((qr) => qr.status === 'wrong' || qr.status === 'blank')
        .slice(0, 6)
        .map((qr) => {
          const q = questions.find((x) => x.id === qr.questionId);
          return `- [${qr.topic} / ${qr.cognitiveLevel}] ${q?.prompt?.slice(0, 120) || 'Câu hỏi'}`;
        })
        .join('\n');

      const { feedback, model } = await generateQuizStudentFeedbackText({
        studentName: result.studentName,
        quizTitle: quiz?.title || 'Quiz',
        totalScore: result.totalScore,
        maxScore: result.maxScore,
        correctCount: result.correctCount,
        wrongCount: result.wrongCount,
        blankCount: result.blankCount,
        weakTopics: result.weakTopics,
        wrongSummary,
      });

      result.aiReviewFeedback = feedback;
      saveQuizDb(db);
      res.json({ feedback: result.aiReviewFeedback, model });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({
        error: redactSecrets(classified.message),
        code: classified.code,
        model: classified.model,
      });
    }
  });

  // ==================== LIVE QUIZ JOIN BY CODE (STUDENT) ====================
  router.post('/sessions/join', (req: AuthedRequest, res: Response) => {
    const db = loadQuizDb();
    const user = req.authUser!;
    const { code } = (req.body || {}) as { code?: string };
    const cleanCode = String(code || '').trim().toUpperCase();
    const sess = db.quizSessions.find((s) => s.sessionCode === cleanCode);
    if (!sess) {
      res.status(404).json({ error: 'Không tìm thấy phòng Quiz với mã tham gia này.' });
      return;
    }
    if (sess.status === 'ended') {
      res.status(400).json({ error: 'Phiên Quiz trực tiếp này đã kết thúc.' });
      return;
    }
    const quiz = db.quizzes.find((q) => q.id === sess.quizId);
    if (!quiz) {
      res.status(404).json({ error: 'Bài kiểm tra của phòng này không còn tồn tại.' });
      return;
    }

    if (user.role === 'STUDENT') {
      const stu = getStudentIdentity(user);
      const existing = sess.participants.find((p) => p.studentId === stu.studentId);
      if (!existing) {
        sess.participants.push({
          studentId: stu.studentId,
          studentName: stu.studentName,
          studentCode: stu.studentCode,
          className: stu.className,
          joinedAt: new Date().toISOString(),
          answeredCount: 0,
          totalQuestions: quiz.questionCount,
          status: sess.status === 'active' ? 'in_progress' : 'waiting',
        });
        saveQuizDb(db);
      }
    }

    res.json({
      session: sess,
      quiz: sanitizeQuizForClient(quiz),
    });
  });

  router.get('/sessions/:code', (req: AuthedRequest, res: Response) => {
    const db = loadQuizDb();
    const cleanCode = String(req.params.code || '').trim().toUpperCase();
    const sess = db.quizSessions.find((s) => s.sessionCode === cleanCode);
    if (!sess) {
      res.status(404).json({ error: 'Không tìm thấy phiên Quiz.' });
      return;
    }
    const isTeacher = req.authUser!.role === 'TEACHER' || req.authUser!.role === 'ADMIN';
    const leaderboard =
      sess.showLeaderboard || isTeacher
        ? [...sess.participants]
            .sort((a, b) => {
              const sDiff = (b.score ?? -1) - (a.score ?? -1);
              if (sDiff !== 0) return sDiff;
              return (a.elapsedSeconds ?? 999999) - (b.elapsedSeconds ?? 999999);
            })
            .slice(0, 20)
        : [];

    res.json({
      session: {
        ...sess,
        participants: isTeacher ? sess.participants : sess.participants.map((p) => ({
          ...p,
          score: sess.showLeaderboard ? p.score : undefined,
        })),
      },
      leaderboard,
    });
  });

  router.post(
    '/sessions/:code/control',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const cleanCode = String(req.params.code || '').trim().toUpperCase();
      const sess = db.quizSessions.find((s) => s.sessionCode === cleanCode);
      if (!sess) {
        res.status(404).json({ error: 'Không tìm thấy phiên Quiz.' });
        return;
      }
      const { action, showLeaderboard } = (req.body || {}) as {
        action?: 'start' | 'end' | 'toggle_leaderboard';
        showLeaderboard?: boolean;
      };
      if (action === 'start') {
        sess.status = 'active';
        sess.startedAt = new Date().toISOString();
      } else if (action === 'end') {
        sess.status = 'ended';
        sess.endedAt = new Date().toISOString();
      } else if (action === 'toggle_leaderboard' && typeof showLeaderboard === 'boolean') {
        sess.showLeaderboard = showLeaderboard;
      }
      saveQuizDb(db);
      res.json({ session: sess });
    }
  );

  // ==================== ATTEMPT RESTORE / AUTOSAVE / SUBMIT ====================
  router.get('/attempts/:attemptId', (req: AuthedRequest, res: Response) => {
    const db = loadQuizDb();
    const user = req.authUser!;
    const attempt = db.quizAttempts.find((a) => a.id === req.params.attemptId);
    if (!attempt) {
      res.status(404).json({ error: 'Không tìm thấy lượt làm bài.' });
      return;
    }
    const stu = getStudentIdentity(user);
    if (user.role === 'STUDENT' && attempt.studentId !== stu.studentId) {
      res.status(403).json({ error: 'Không có quyền truy cập bài làm của học sinh khác.' });
      return;
    }
    const quiz = db.quizzes.find((q) => q.id === attempt.quizId);
    if (!quiz) {
      res.status(404).json({ error: 'Bài kiểm tra không tồn tại.' });
      return;
    }

    // Auto-finalize if server clock already expired
    const nowMs = Date.now();
    const expiresMs = new Date(attempt.expiresAt).getTime();
    if (attempt.status === 'in_progress' && nowMs > expiresMs + TIMER_GRACE_MS) {
      const result = finalizeAndStoreAttemptResult(db, quiz, attempt, true);
      res.json({
        attempt,
        quiz: sanitizeQuizForClient(quiz),
        remainingSeconds: 0,
        answers: {},
        flaggedIds: [],
        questions: [],
        result: quiz.settings.showScoreAfterSubmit ? result : null,
      });
      return;
    }

    const versionQuestions = getQuizVersionQuestions(db, quiz.id, attempt.quizVersion);
    const orderedQuestions =
      attempt.questionOrder.length > 0
        ? attempt.questionOrder
            .map((qid) => versionQuestions.find((q) => q.id === qid))
            .filter((x): x is NonNullable<typeof x> => Boolean(x))
        : versionQuestions;

    const isDone = attempt.status !== 'in_progress';
    const revealAns = isDone && quiz.settings.showCorrectAnswers;
    const revealExp = isDone && quiz.settings.showExplanations;

    const answers: Record<string, QuizAnswerPayload> = {};
    const flaggedIds: string[] = [];
    for (const ans of db.quizAnswers) {
      if (ans.attemptId === attempt.id) {
        answers[ans.questionId] = ans.answer;
        if (ans.flaggedForReview) flaggedIds.push(ans.questionId);
      }
    }

    const result = isDone ? db.quizResults.find((r) => r.attemptId === attempt.id) || null : null;

    res.json({
      attempt,
      quiz: sanitizeQuizForClient(quiz),
      remainingSeconds: Math.max(0, Math.floor((expiresMs - nowMs) / 1000)),
      questions: orderedQuestions.map((q) =>
        sanitizeQuestionForStudent(
          q,
          revealAns,
          revealExp,
          attempt.optionOrdersByQuestion[q.id]
        )
      ),
      answers,
      flaggedIds,
      result: result
        ? quiz.settings.showScoreAfterSubmit || user.role !== 'STUDENT'
          ? result
          : null
        : null,
    });
  });

  router.put('/attempts/:attemptId/answer', (req: AuthedRequest, res: Response) => {
    const db = loadQuizDb();
    const user = req.authUser!;
    const attempt = db.quizAttempts.find((a) => a.id === req.params.attemptId);
    if (!attempt) {
      res.status(404).json({ error: 'Không tìm thấy lượt làm bài.' });
      return;
    }
    if (user.role === 'STUDENT' && attempt.studentId !== getStudentIdentity(user).studentId) {
      res.status(403).json({ error: 'Không có quyền sửa bài làm này.' });
      return;
    }
    if (attempt.status !== 'in_progress') {
      res.status(409).json({ error: 'Bài kiểm tra đã được nộp hoặc đã kết thúc.', locked: true });
      return;
    }
    const quiz = db.quizzes.find((q) => q.id === attempt.quizId);
    if (!quiz) {
      res.status(404).json({ error: 'Không tìm thấy Quiz.' });
      return;
    }
    const expiresMs = new Date(attempt.expiresAt).getTime();
    if (Date.now() > expiresMs + TIMER_GRACE_MS) {
      finalizeAndStoreAttemptResult(db, quiz, attempt, true);
      res.status(409).json({ error: 'Đã hết thời gian làm bài. Hệ thống đã tự động khóa và chấm bài.', timedOut: true });
      return;
    }

    const { questionId, answer, flaggedForReview } = (req.body || {}) as {
      questionId?: string;
      answer?: QuizAnswerPayload;
      flaggedForReview?: boolean;
    };
    if (!questionId || !attempt.questionOrder.includes(questionId)) {
      res.status(400).json({ error: 'Câu hỏi không hợp lệ trong lượt làm bài này.' });
      return;
    }

    const now = new Date().toISOString();
    let rec = db.quizAnswers.find(
      (a) => a.attemptId === attempt.id && a.questionId === questionId
    );
    if (rec) {
      if (answer !== undefined) rec.answer = answer;
      if (typeof flaggedForReview === 'boolean') rec.flaggedForReview = flaggedForReview;
      rec.savedAt = now;
    } else {
      rec = {
        id: `qans-${attempt.id}-${questionId}`,
        attemptId: attempt.id,
        questionId,
        answer: answer || {},
        flaggedForReview: Boolean(flaggedForReview),
        savedAt: now,
      };
      db.quizAnswers.push(rec);
    }
    attempt.lastSavedAt = now;

    // Update live session progress counter if applicable
    if (attempt.sessionCode) {
      const sess = db.quizSessions.find((s) => s.sessionCode === attempt.sessionCode);
      const part = sess?.participants.find((p) => p.studentId === attempt.studentId);
      if (part) {
        part.answeredCount = db.quizAnswers.filter((a) => {
          if (a.attemptId !== attempt.id) return false;
          const v = a.answer;
          return Boolean(
            (v.selectedOptionIds && v.selectedOptionIds.length > 0) ||
              (v.textValue && v.textValue.trim()) ||
              (v.booleanMap && Object.keys(v.booleanMap).length > 0) ||
              (v.matchingMap && Object.keys(v.matchingMap).length > 0) ||
              (v.orderIds && v.orderIds.length > 0)
          );
        }).length;
      }
    }

    saveQuizDb(db);
    res.json({
      savedAt: now,
      remainingSeconds: Math.max(0, Math.floor((expiresMs - Date.now()) / 1000)),
    });
  });

  router.post('/attempts/:attemptId/submit', (req: AuthedRequest, res: Response) => {
    const db = loadQuizDb();
    const user = req.authUser!;
    const attempt = db.quizAttempts.find((a) => a.id === req.params.attemptId);
    if (!attempt) {
      res.status(404).json({ error: 'Không tìm thấy lượt làm bài.' });
      return;
    }
    if (user.role === 'STUDENT' && attempt.studentId !== getStudentIdentity(user).studentId) {
      res.status(403).json({ error: 'Không có quyền nộp bài làm này.' });
      return;
    }
    const quiz = db.quizzes.find((q) => q.id === attempt.quizId);
    if (!quiz) {
      res.status(404).json({ error: 'Bài kiểm tra không tồn tại.' });
      return;
    }

    const { answers: bulkAnswers, idempotencyKey } = (req.body || {}) as {
      answers?: Record<string, QuizAnswerPayload>;
      idempotencyKey?: string;
    };

    // Atomic idempotency: if already submitted, return existing result WITHOUT overwriting!
    if (attempt.status !== 'in_progress') {
      const existing = db.quizResults.find((r) => r.attemptId === attempt.id) || null;
      const versionQs = getQuizVersionQuestions(db, quiz.id, attempt.quizVersion);
      res.json({
        alreadySubmitted: true,
        result: quiz.settings.showScoreAfterSubmit || user.role !== 'STUDENT' ? existing : null,
        reviewQuestions:
          quiz.settings.showCorrectAnswers || quiz.settings.showExplanations
            ? versionQs.map((q) =>
                sanitizeQuestionForStudent(
                  q,
                  quiz.settings.showCorrectAnswers,
                  quiz.settings.showExplanations,
                  attempt.optionOrdersByQuestion[q.id]
                )
              )
            : [],
      });
      return;
    }

    const expiresMs = new Date(attempt.expiresAt).getTime();
    const timedOut = Date.now() > expiresMs + TIMER_GRACE_MS;

    // Persist any final unsaved client answers ONLY if not past hard timeout
    if (bulkAnswers && typeof bulkAnswers === 'object' && !timedOut) {
      const now = new Date().toISOString();
      for (const [qId, ans] of Object.entries(bulkAnswers)) {
        if (!attempt.questionOrder.includes(qId)) continue;
        const existing = db.quizAnswers.find(
          (a) => a.attemptId === attempt.id && a.questionId === qId
        );
        if (existing) {
          existing.answer = ans;
          existing.savedAt = now;
        } else {
          db.quizAnswers.push({
            id: `qans-${attempt.id}-${qId}`,
            attemptId: attempt.id,
            questionId: qId,
            answer: ans,
            flaggedForReview: false,
            savedAt: now,
          });
        }
      }
    }

    if (idempotencyKey) attempt.idempotencyKey = idempotencyKey;
    const result = finalizeAndStoreAttemptResult(db, quiz, attempt, timedOut);
    const versionQs = getQuizVersionQuestions(db, quiz.id, attempt.quizVersion);

    res.json({
      alreadySubmitted: false,
      timedOut,
      result: quiz.settings.showScoreAfterSubmit || user.role !== 'STUDENT' ? result : null,
      scoreHidden: !quiz.settings.showScoreAfterSubmit && user.role === 'STUDENT',
      reviewQuestions:
        quiz.settings.showCorrectAnswers || quiz.settings.showExplanations
          ? versionQs.map((q) =>
              sanitizeQuestionForStudent(
                q,
                quiz.settings.showCorrectAnswers,
                quiz.settings.showExplanations,
                attempt.optionOrdersByQuestion[q.id]
              )
            )
          : [],
    });
  });

  // ==================== CREATE QUIZ (TEACHER / ADMIN) ====================
  router.post(
    '/',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const user = req.authUser!;
      const body = (req.body || {}) as Record<string, unknown>;
      const title = String(body.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Vui lòng nhập tiêu đề bài kiểm tra.' });
        return;
      }

      const quizId = `quiz-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();
      const rawSettings = (body.settings && typeof body.settings === 'object'
        ? body.settings
        : {}) as Record<string, unknown>;
      const rawPasscode = String(rawSettings.joinPasscode || '').trim();

      const classIds = Array.isArray(body.classIds) && body.classIds.length > 0
        ? body.classIds.map(String)
        : ['class-6a1'];
      const classNames = classIds.map(
        (cId) => SEED_CLASSES.find((c) => c.id === cId)?.name.split(' - ')[0] || cId
      );

      const questions = normalizeIncomingQuestions(
        Array.isArray(body.questions) ? body.questions : [],
        quizId,
        1
      );

      const statusInput = String(body.status || 'draft') as QuizDefinition['status'];
      const status: QuizDefinition['status'] = (
        ['draft', 'scheduled', 'live'].includes(statusInput) ? statusInput : 'draft'
      ) as QuizDefinition['status'];

      const isPublishing = status === 'live' || status === 'scheduled';
      if (isPublishing && questions.length === 0) {
        res.status(400).json({ error: 'Không thể phát hành bài kiểm tra khi chưa có câu hỏi nào.' });
        return;
      }

      const startAt = String(body.startAt || now);
      const endAt = String(body.endAt || new Date(Date.now() + 7 * 86400000).toISOString());

      const quizDef: QuizDefinition = {
        id: quizId,
        code: generateQuizCode(db.quizzes.length),
        title,
        description: String(body.description || ''),
        instructions: String(body.instructions || ''),
        subject: String(body.subject || 'Toán học'),
        gradeLevel: Number(body.gradeLevel) || 6,
        topicIds: Array.isArray(body.topicIds) ? body.topicIds.map(String) : [],
        topicTitles: Array.isArray(body.topicTitles) ? body.topicTitles.map(String) : [],
        classIds,
        classNames,
        durationMinutes: Math.max(1, Math.min(240, Number(body.durationMinutes) || 15)),
        startAt,
        endAt,
        maxScore: Math.max(1, Math.min(100, Number(body.maxScore) || 10)),
        joinMode: body.joinMode === 'live' ? 'live' : 'assigned',
        status,
        version: 1,
        publishedVersion: isPublishing ? 1 : null,
        createdById: user.id,
        createdByName: user.name,
        createdAt: now,
        updatedAt: now,
        publishedAt: isPublishing ? now : null,
        settings: {
          shuffleQuestions: Boolean(rawSettings.shuffleQuestions ?? true),
          shuffleOptions: Boolean(rawSettings.shuffleOptions ?? true),
          displayMode: rawSettings.displayMode === 'all' ? 'all' : 'one_by_one',
          allowBackNavigation: Boolean(rawSettings.allowBackNavigation ?? true),
          allowFlagReview: Boolean(rawSettings.allowFlagReview ?? true),
          autoSubmitOnTimeout: Boolean(rawSettings.autoSubmitOnTimeout ?? true),
          showScoreAfterSubmit: Boolean(rawSettings.showScoreAfterSubmit ?? true),
          showCorrectAnswers: Boolean(rawSettings.showCorrectAnswers ?? true),
          showExplanations: Boolean(rawSettings.showExplanations ?? true),
          allowRetry: Boolean(rawSettings.allowRetry ?? false),
          maxAttempts: Math.max(1, Math.min(10, Number(rawSettings.maxAttempts) || 1)),
          showLeaderboard: Boolean(rawSettings.showLeaderboard ?? true),
          joinPasscode: rawPasscode ? hashPasscode(rawPasscode) : undefined,
          hasPasscode: Boolean(rawPasscode),
          multiChoiceGrading:
            rawSettings.multiChoiceGrading === 'partial' ? 'partial' : 'all_or_nothing',
          numericToleranceDefault: Math.max(0, Number(rawSettings.numericToleranceDefault) || 0),
        },
        allocationConfig: (body.allocationConfig as QuizDefinition['allocationConfig']) || {
          mode: 'even',
          topics: [],
          typeCounts: {},
          cognitiveMode: 'percent',
          cognitiveDistribution: {
            'Nhận biết': 30,
            'Thông hiểu': 40,
            'Vận dụng': 20,
            'Vận dụng cao': 10,
          },
          totalTargetQuestions: questions.length,
        },
        questionCount: questions.length,
      };

      db.quizzes.unshift(quizDef);
      db.quizQuestions.push(...questions);
      if (isPublishing) {
        classIds.forEach((cId, idx) => {
          db.quizAssignments.push({
            id: `qasg-${quizId}-${cId}`,
            quizId,
            classId: cId,
            className: classNames[idx],
            startAt,
            endAt,
            joinMode: quizDef.joinMode,
            assignedById: user.id,
            assignedAt: now,
          });
        });
      }

      saveQuizDb(db);
      res.status(201).json({
        quiz: sanitizeQuizForClient(quizDef),
        questions,
      });
    }
  );

  // ==================== GET QUIZ DETAIL ====================
  router.get('/:id', (req: AuthedRequest, res: Response) => {
    const db = loadQuizDb();
    const user = req.authUser!;
    const quiz = db.quizzes.find((q) => q.id === req.params.id);
    if (!quiz) {
      res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
      return;
    }

    const version =
      user.role === 'STUDENT' ? quiz.publishedVersion ?? quiz.version : quiz.version;
    const questions = getQuizVersionQuestions(db, quiz.id, version);

    if (user.role === 'STUDENT') {
      const stu = getStudentIdentity(user);
      const eff = getEffectiveStatus(quiz);
      if (
        (eff !== 'live' && eff !== 'scheduled' && eff !== 'ended') ||
        (!quiz.classIds.includes(stu.classId) && quiz.joinMode !== 'live')
      ) {
        res.status(403).json({ error: 'Bạn không có quyền truy cập bài kiểm tra này.' });
        return;
      }
      const attempts = db.quizAttempts.filter(
        (a) => a.quizId === quiz.id && a.studentId === stu.studentId
      );
      const results = db.quizResults.filter(
        (r) => r.quizId === quiz.id && r.studentId === stu.studentId
      );
      res.json({
        quiz: { ...sanitizeQuizForClient(quiz), status: eff },
        attempts,
        results: quiz.settings.showScoreAfterSubmit ? results : [],
        // Never leak questions/answers before starting an attempt
        questions: [],
      });
      return;
    }

    const sessions = db.quizSessions.filter((s) => s.quizId === quiz.id);
    res.json({
      quiz: { ...sanitizeQuizForClient(quiz), status: getEffectiveStatus(quiz) },
      questions,
      sessions,
    });
  });

  // ==================== UPDATE QUIZ (VERSIONED SNAPSHOT) ====================
  router.put(
    '/:id',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const quiz = db.quizzes.find((q) => q.id === req.params.id);
      if (!quiz) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const now = new Date().toISOString();
      const hasActiveAttempts = db.quizAttempts.some((a) => a.quizId === quiz.id);

      // If students have already started taking the quiz, create a NEW version so active snapshots stay immutable!
      const targetVersion = hasActiveAttempts ? quiz.version + 1 : quiz.version;

      if (body.title !== undefined) quiz.title = String(body.title).trim() || quiz.title;
      if (body.description !== undefined) quiz.description = String(body.description);
      if (body.instructions !== undefined) quiz.instructions = String(body.instructions);
      if (body.subject !== undefined) quiz.subject = String(body.subject);
      if (body.gradeLevel !== undefined) quiz.gradeLevel = Number(body.gradeLevel) || quiz.gradeLevel;
      if (Array.isArray(body.topicIds)) quiz.topicIds = body.topicIds.map(String);
      if (Array.isArray(body.topicTitles)) quiz.topicTitles = body.topicTitles.map(String);
      if (Array.isArray(body.classIds) && body.classIds.length > 0) {
        quiz.classIds = body.classIds.map(String);
        quiz.classNames = quiz.classIds.map(
          (cId) => SEED_CLASSES.find((c) => c.id === cId)?.name.split(' - ')[0] || cId
        );
      }
      if (body.durationMinutes !== undefined) {
        quiz.durationMinutes = Math.max(1, Math.min(240, Number(body.durationMinutes) || 15));
      }
      if (body.startAt !== undefined) quiz.startAt = String(body.startAt);
      if (body.endAt !== undefined) quiz.endAt = String(body.endAt);
      if (body.maxScore !== undefined) {
        quiz.maxScore = Math.max(1, Math.min(100, Number(body.maxScore) || 10));
      }
      if (body.joinMode === 'live' || body.joinMode === 'assigned') {
        quiz.joinMode = body.joinMode;
      }
      if (body.allocationConfig && typeof body.allocationConfig === 'object') {
        quiz.allocationConfig = body.allocationConfig as QuizDefinition['allocationConfig'];
      }
      if (body.settings && typeof body.settings === 'object') {
        const rs = body.settings as Record<string, unknown>;
        const newPasscode =
          rs.joinPasscode !== undefined ? String(rs.joinPasscode).trim() : undefined;
        quiz.settings = {
          ...quiz.settings,
          shuffleQuestions: Boolean(rs.shuffleQuestions ?? quiz.settings.shuffleQuestions),
          shuffleOptions: Boolean(rs.shuffleOptions ?? quiz.settings.shuffleOptions),
          displayMode: rs.displayMode === 'all' ? 'all' : rs.displayMode === 'one_by_one' ? 'one_by_one' : quiz.settings.displayMode,
          allowBackNavigation: Boolean(rs.allowBackNavigation ?? quiz.settings.allowBackNavigation),
          allowFlagReview: Boolean(rs.allowFlagReview ?? quiz.settings.allowFlagReview),
          autoSubmitOnTimeout: Boolean(rs.autoSubmitOnTimeout ?? quiz.settings.autoSubmitOnTimeout),
          showScoreAfterSubmit: Boolean(rs.showScoreAfterSubmit ?? quiz.settings.showScoreAfterSubmit),
          showCorrectAnswers: Boolean(rs.showCorrectAnswers ?? quiz.settings.showCorrectAnswers),
          showExplanations: Boolean(rs.showExplanations ?? quiz.settings.showExplanations),
          allowRetry: Boolean(rs.allowRetry ?? quiz.settings.allowRetry),
          maxAttempts: Math.max(1, Math.min(10, Number(rs.maxAttempts) || quiz.settings.maxAttempts)),
          showLeaderboard: Boolean(rs.showLeaderboard ?? quiz.settings.showLeaderboard),
          multiChoiceGrading:
            rs.multiChoiceGrading === 'partial'
              ? 'partial'
              : rs.multiChoiceGrading === 'all_or_nothing'
              ? 'all_or_nothing'
              : quiz.settings.multiChoiceGrading,
          numericToleranceDefault:
            rs.numericToleranceDefault !== undefined
              ? Math.max(0, Number(rs.numericToleranceDefault) || 0)
              : quiz.settings.numericToleranceDefault,
          joinPasscode:
            newPasscode === ''
              ? undefined
              : newPasscode
              ? hashPasscode(newPasscode)
              : quiz.settings.joinPasscode,
          hasPasscode:
            newPasscode === ''
              ? false
              : newPasscode
              ? true
              : Boolean(quiz.settings.joinPasscode),
        };
      }

      if (Array.isArray(body.questions)) {
        const nextQuestions = normalizeIncomingQuestions(body.questions, quiz.id, targetVersion);
        if (!hasActiveAttempts) {
          db.quizQuestions = db.quizQuestions.filter(
            (qq) => !(qq.quizId === quiz.id && qq.version === quiz.version)
          );
        }
        db.quizQuestions.push(...nextQuestions);
        quiz.version = targetVersion;
        quiz.questionCount = nextQuestions.length;
      }

      if (body.status === 'live' || body.status === 'scheduled') {
        const qs = getQuizVersionQuestions(db, quiz.id, quiz.version);
        if (qs.length === 0) {
          res.status(400).json({ error: 'Cần có ít nhất 1 câu hỏi trước khi phát hành.' });
          return;
        }
        quiz.status = body.status;
        quiz.publishedVersion = quiz.version;
        quiz.publishedAt = quiz.publishedAt || now;
      } else if (body.status === 'draft' || body.status === 'ended' || body.status === 'archived') {
        quiz.status = body.status;
      }

      quiz.updatedAt = now;
      saveQuizDb(db);
      res.json({
        quiz: sanitizeQuizForClient(quiz),
        questions: getQuizVersionQuestions(db, quiz.id, quiz.version),
      });
    }
  );

  // ==================== PUBLISH / END / ARCHIVE / DUPLICATE / DELETE ====================
  router.post(
    '/:id/publish',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const user = req.authUser!;
      const quiz = db.quizzes.find((q) => q.id === req.params.id);
      if (!quiz) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
        return;
      }
      const qs = getQuizVersionQuestions(db, quiz.id, quiz.version);
      if (qs.length === 0) {
        res.status(400).json({ error: 'Cần có ít nhất 1 câu hỏi trước khi phát hành.' });
        return;
      }
      const now = new Date().toISOString();
      const startMs = new Date(quiz.startAt).getTime();
      quiz.status = !Number.isNaN(startMs) && startMs > Date.now() + 60_000 ? 'scheduled' : 'live';
      quiz.publishedVersion = quiz.version;
      quiz.publishedAt = now;
      quiz.updatedAt = now;

      // Refresh assignments
      db.quizAssignments = db.quizAssignments.filter((a) => a.quizId !== quiz.id);
      quiz.classIds.forEach((cId, idx) => {
        db.quizAssignments.push({
          id: `qasg-${quiz.id}-${cId}`,
          quizId: quiz.id,
          classId: cId,
          className: quiz.classNames[idx] || cId,
          startAt: quiz.startAt,
          endAt: quiz.endAt,
          joinMode: quiz.joinMode,
          assignedById: user.id,
          assignedAt: now,
        });
      });

      saveQuizDb(db);
      res.json({ quiz: sanitizeQuizForClient(quiz) });
    }
  );

  router.post(
    '/:id/end',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const quiz = db.quizzes.find((q) => q.id === req.params.id);
      if (!quiz) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
        return;
      }
      const now = new Date().toISOString();
      quiz.status = 'ended';
      quiz.endedAt = now;
      quiz.updatedAt = now;

      // Auto-finalize any still-open attempts
      const openAttempts = db.quizAttempts.filter(
        (a) => a.quizId === quiz.id && a.status === 'in_progress'
      );
      for (const att of openAttempts) {
        finalizeAndStoreAttemptResult(db, quiz, att, true);
      }

      // End active live sessions
      db.quizSessions
        .filter((s) => s.quizId === quiz.id && s.status !== 'ended')
        .forEach((s) => {
          s.status = 'ended';
          s.endedAt = now;
        });

      saveQuizDb(db);
      res.json({ quiz: sanitizeQuizForClient(quiz), autoFinalizedCount: openAttempts.length });
    }
  );

  router.post(
    '/:id/archive',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const quiz = db.quizzes.find((q) => q.id === req.params.id);
      if (!quiz) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
        return;
      }
      quiz.status = 'archived';
      quiz.updatedAt = new Date().toISOString();
      saveQuizDb(db);
      res.json({ quiz: sanitizeQuizForClient(quiz) });
    }
  );

  router.post(
    '/:id/duplicate',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const user = req.authUser!;
      const src = db.quizzes.find((q) => q.id === req.params.id);
      if (!src) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra gốc.' });
        return;
      }
      const now = new Date().toISOString();
      const newId = `quiz-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const copy: QuizDefinition = {
        ...src,
        id: newId,
        code: generateQuizCode(db.quizzes.length),
        title: `${src.title} (Bản sao)`,
        status: 'draft',
        version: 1,
        publishedVersion: null,
        createdById: user.id,
        createdByName: user.name,
        createdAt: now,
        updatedAt: now,
        publishedAt: null,
        endedAt: null,
      };
      const srcQs = getQuizVersionQuestions(db, src.id, src.version);
      const copiedQs = srcQs.map((q) => ({
        ...q,
        id: `qq-${newId}-v1-${q.orderIndex}-${crypto.randomBytes(3).toString('hex')}`,
        quizId: newId,
        version: 1,
        createdAt: now,
        updatedAt: now,
      }));
      db.quizzes.unshift(copy);
      db.quizQuestions.push(...copiedQs);
      saveQuizDb(db);
      res.status(201).json({ quiz: sanitizeQuizForClient(copy) });
    }
  );

  router.delete(
    '/:id',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const idx = db.quizzes.findIndex((q) => q.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
        return;
      }
      const id = req.params.id;
      db.quizzes.splice(idx, 1);
      db.quizQuestions = db.quizQuestions.filter((x) => x.quizId !== id);
      db.quizAssignments = db.quizAssignments.filter((x) => x.quizId !== id);
      const attemptIds = new Set(db.quizAttempts.filter((a) => a.quizId === id).map((a) => a.id));
      db.quizAttempts = db.quizAttempts.filter((a) => a.quizId !== id);
      db.quizAnswers = db.quizAnswers.filter((a) => !attemptIds.has(a.attemptId));
      db.quizResults = db.quizResults.filter((r) => r.quizId !== id);
      db.quizSessions = db.quizSessions.filter((s) => s.quizId !== id);
      saveQuizDb(db);
      res.json({ ok: true });
    }
  );

  // ==================== START STUDENT ATTEMPT (SERVER-TIMED) ====================
  router.post('/:id/attempts/start', (req: AuthedRequest, res: Response) => {
    const db = loadQuizDb();
    const user = req.authUser!;
    const quiz = db.quizzes.find((q) => q.id === req.params.id);
    if (!quiz) {
      res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
      return;
    }

    const eff = getEffectiveStatus(quiz);
    if (eff !== 'live' && user.role === 'STUDENT') {
      res.status(400).json({
        error:
          eff === 'scheduled'
            ? 'Bài kiểm tra chưa đến giờ mở.'
            : eff === 'ended'
            ? 'Bài kiểm tra đã kết thúc.'
            : 'Bài kiểm tra chưa được phát hành.',
      });
      return;
    }

    const { passcode = '', sessionCode = '' } = (req.body || {}) as {
      passcode?: string;
      sessionCode?: string;
    };

    const stu = getStudentIdentity(user);
    if (
      user.role === 'STUDENT' &&
      !sessionCode &&
      !quiz.classIds.includes(stu.classId) &&
      quiz.joinMode !== 'live'
    ) {
      res.status(403).json({ error: 'Lớp của bạn không nằm trong danh sách được giao bài này.' });
      return;
    }

    if (quiz.settings.joinPasscode && user.role === 'STUDENT') {
      if (!passcode.trim() || !verifyPasscode(passcode.trim(), quiz.settings.joinPasscode)) {
        res.status(403).json({ error: 'Mật mã tham gia Quiz chưa chính xác.', code: 'PASSCODE_INVALID' });
        return;
      }
    }

    const nowMs = Date.now();
    // Resume existing in_progress attempt if still valid
    const existingActive = db.quizAttempts.find(
      (a) =>
        a.quizId === quiz.id &&
        a.studentId === stu.studentId &&
        a.status === 'in_progress'
    );
    if (existingActive) {
      if (nowMs <= new Date(existingActive.expiresAt).getTime() + TIMER_GRACE_MS) {
        const versionQs = getQuizVersionQuestions(db, quiz.id, existingActive.quizVersion);
        const ordered = existingActive.questionOrder
          .map((qid) => versionQs.find((q) => q.id === qid))
          .filter((x): x is NonNullable<typeof x> => Boolean(x));
        const answers: Record<string, QuizAnswerPayload> = {};
        const flaggedIds: string[] = [];
        db.quizAnswers
          .filter((a) => a.attemptId === existingActive.id)
          .forEach((a) => {
            answers[a.questionId] = a.answer;
            if (a.flaggedForReview) flaggedIds.push(a.questionId);
          });
        res.json({
          resumed: true,
          attempt: existingActive,
          quiz: sanitizeQuizForClient(quiz),
          remainingSeconds: Math.max(
            0,
            Math.floor((new Date(existingActive.expiresAt).getTime() - nowMs) / 1000)
          ),
          questions: ordered.map((q) =>
            sanitizeQuestionForStudent(q, false, false, existingActive.optionOrdersByQuestion[q.id])
          ),
          answers,
          flaggedIds,
        });
        return;
      } else {
        finalizeAndStoreAttemptResult(db, quiz, existingActive, true);
      }
    }

    // Enforce maxAttempts
    const pastAttempts = db.quizAttempts.filter(
      (a) => a.quizId === quiz.id && a.studentId === stu.studentId && a.status !== 'in_progress'
    );
    const maxAllowed = quiz.settings.allowRetry ? quiz.settings.maxAttempts : 1;
    if (user.role === 'STUDENT' && pastAttempts.length >= maxAllowed) {
      res.status(409).json({
        error: `Bạn đã hết lượt làm bài (${pastAttempts.length}/${maxAllowed} lượt).`,
      });
      return;
    }

    const version = quiz.publishedVersion ?? quiz.version;
    const versionQs = getQuizVersionQuestions(db, quiz.id, version);
    if (versionQs.length === 0) {
      res.status(400).json({ error: 'Đề kiểm tra hiện chưa có câu hỏi nào.' });
      return;
    }

    const attemptSeed = nowMs & 0xffffffff;
    const orderedQs = quiz.settings.shuffleQuestions
      ? shuffleWithSeed(versionQs, attemptSeed)
      : versionQs;

    const optionOrdersByQuestion: Record<string, string[]> = {};
    for (const q of orderedQs) {
      if (q.options && q.options.length > 0) {
        const ids = q.options.map((o) => o.id);
        optionOrdersByQuestion[q.id] = quiz.settings.shuffleOptions
          ? shuffleWithSeed(ids, attemptSeed + q.orderIndex * 97)
          : ids;
      }
    }

    const endMs = new Date(quiz.endAt).getTime();
    const durationEndMs = nowMs + quiz.durationMinutes * 60_000;
    const expiresMs = !Number.isNaN(endMs) ? Math.min(durationEndMs, endMs) : durationEndMs;

    const attempt: QuizAttemptRecord = {
      id: `qatt-${quiz.id}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      quizId: quiz.id,
      quizVersion: version,
      sessionCode: sessionCode ? sessionCode.trim().toUpperCase() : null,
      studentId: stu.studentId,
      studentCode: stu.studentCode,
      studentName: stu.studentName,
      classId: stu.classId,
      className: stu.className,
      attemptNumber: pastAttempts.length + 1,
      status: 'in_progress',
      startedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(Math.max(expiresMs, nowMs + 10_000)).toISOString(),
      elapsedSeconds: 0,
      questionOrder: orderedQs.map((q) => q.id),
      optionOrdersByQuestion,
    };

    db.quizAttempts.unshift(attempt);
    saveQuizDb(db);

    res.status(201).json({
      resumed: false,
      attempt,
      quiz: sanitizeQuizForClient(quiz),
      remainingSeconds: Math.max(0, Math.floor((new Date(attempt.expiresAt).getTime() - nowMs) / 1000)),
      questions: orderedQs.map((q) =>
        sanitizeQuestionForStudent(q, false, false, optionOrdersByQuestion[q.id])
      ),
      answers: {},
      flaggedIds: [],
    });
  });

  // ==================== CREATE LIVE QUIZ SESSION (TEACHER) ====================
  router.post(
    '/:id/sessions',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const user = req.authUser!;
      const quiz = db.quizzes.find((q) => q.id === req.params.id);
      if (!quiz) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
        return;
      }
      if (!quiz.publishedVersion) {
        quiz.publishedVersion = quiz.version;
        quiz.status = 'live';
        quiz.publishedAt = new Date().toISOString();
      }
      const existingCodes = new Set(db.quizSessions.map((s) => s.sessionCode));
      const session: QuizSessionRecord = {
        id: `qsess-${Date.now()}`,
        quizId: quiz.id,
        quizTitle: quiz.title,
        sessionCode: generateSessionCode(existingCodes),
        hostTeacherId: user.id,
        hostTeacherName: user.name,
        status: 'waiting',
        showLeaderboard: quiz.settings.showLeaderboard,
        createdAt: new Date().toISOString(),
        participants: [],
      };
      db.quizSessions.unshift(session);
      saveQuizDb(db);
      res.status(201).json({ session });
    }
  );

  // ==================== TEACHER REPORT & ANALYTICS ====================
  router.get(
    '/:id/report',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const quiz = db.quizzes.find((q) => q.id === req.params.id);
      if (!quiz) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
        return;
      }
      const report = buildQuizReport(db, quiz);
      const questions = getQuizVersionQuestions(db, quiz.id, quiz.publishedVersion ?? quiz.version);
      const sessions = db.quizSessions.filter((s) => s.quizId === quiz.id);
      res.json({ report, quiz: sanitizeQuizForClient(quiz), questions, sessions });
    }
  );

  // ==================== MANUAL ESSAY GRADING ====================
  router.post(
    '/:id/results/:resultId/grade-essay',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const quiz = db.quizzes.find((q) => q.id === req.params.id);
      if (!quiz) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
        return;
      }
      const result = db.quizResults.find(
        (r) => r.id === req.params.resultId && r.quizId === quiz.id
      );
      if (!result) {
        res.status(404).json({ error: 'Không tìm thấy bài làm.' });
        return;
      }

      const { questionId, score, teacherComment } = (req.body || {}) as {
        questionId?: string;
        score?: number;
        teacherComment?: string;
      };
      const qr = result.questionResults.find((x) => x.questionId === questionId);
      if (!qr) {
        res.status(404).json({ error: 'Không tìm thấy câu hỏi trong kết quả.' });
        return;
      }
      const safeScore = Math.min(qr.maxPoints, Math.max(0, Number(score) || 0));
      qr.earnedPoints = Math.round(safeScore * 100) / 100;
      qr.teacherComment = teacherComment ? String(teacherComment).trim() : qr.teacherComment;
      qr.manuallyGraded = true;
      qr.status =
        qr.earnedPoints >= qr.maxPoints
          ? 'correct'
          : qr.earnedPoints > 0
          ? 'partial'
          : 'wrong';

      const recomputed = buildBreakdownsFromQuestionResults(result.questionResults, quiz.maxScore);
      result.totalScore = recomputed.totalScore;
      result.correctCount = recomputed.correctCount;
      result.partialCount = recomputed.partialCount;
      result.wrongCount = recomputed.wrongCount;
      result.blankCount = recomputed.blankCount;
      result.pendingManualCount = recomputed.pendingManualCount;
      result.accuracyPercent = recomputed.accuracyPercent;
      result.topicBreakdown = recomputed.topicBreakdown;
      result.cognitiveBreakdown = recomputed.cognitiveBreakdown;
      result.weakTopics = recomputed.weakTopics;
      result.needsTeacherReview = recomputed.pendingManualCount > 0;

      const att = db.quizAttempts.find((a) => a.id === result.attemptId);
      if (att && !result.needsTeacherReview) {
        att.status = 'graded';
      }
      saveQuizDb(db);
      res.json({ result });
    }
  );

  // ==================== EXCEL REPORT EXPORT (.XLSX) ====================
  router.get(
    '/:id/export',
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const db = loadQuizDb();
      const quiz = db.quizzes.find((q) => q.id === req.params.id);
      if (!quiz) {
        res.status(404).json({ error: 'Không tìm thấy bài kiểm tra.' });
        return;
      }
      const report = buildQuizReport(db, quiz);

      const studentRows = report.studentResults.map((r, idx) => ({
        STT: idx + 1,
        'Mã HS': neutralizeSpreadsheetCell(r.studentCode),
        'Họ và tên': neutralizeSpreadsheetCell(r.studentName),
        Lớp: neutralizeSpreadsheetCell(r.className),
        'Lần làm': r.attemptNumber,
        Điểm: r.totalScore,
        'Thang điểm': r.maxScore,
        'Số câu đúng': r.correctCount,
        'Số câu sai': r.wrongCount,
        'Bỏ trống': r.blankCount,
        'Chính xác (%)': r.accuracyPercent,
        'Thời gian (giây)': r.elapsedSeconds,
        'Nộp lúc': new Date(r.submittedAt).toLocaleString('vi-VN'),
        'Trạng thái': r.needsTeacherReview ? 'Chờ chấm tự luận' : 'Đã chấm xong',
      }));

      const questionRows = report.questionStats.map((qs) => ({
        Câu: qs.orderIndex,
        'Nội dung': neutralizeSpreadsheetCell(qs.prompt.slice(0, 120)),
        'Chủ đề': neutralizeSpreadsheetCell(qs.topic),
        'Mức độ': neutralizeSpreadsheetCell(qs.cognitiveLevel),
        Đúng: qs.correctCount,
        'Đúng 1 phần': qs.partialCount,
        Sai: qs.wrongCount,
        'Bỏ trống': qs.blankCount,
        'Tỷ lệ sai (%)': qs.wrongRatePercent,
        'Cảnh báo': qs.flaggedHighError ? 'Tỷ lệ sai cao' : 'Bình thường',
      }));

      const wb = XLSX.utils.book_new();
      const wsStudents = XLSX.utils.json_to_sheet(
        studentRows.length > 0 ? studentRows : [{ Thông_báo: 'Chưa có học sinh nộp bài' }]
      );
      const wsQuestions = XLSX.utils.json_to_sheet(
        questionRows.length > 0 ? questionRows : [{ Thông_báo: 'Chưa có thống kê câu hỏi' }]
      );
      XLSX.utils.book_append_sheet(wb, wsStudents, 'Ket qua hoc sinh');
      XLSX.utils.book_append_sheet(wb, wsQuestions, 'Phan tich cau hoi');

      const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      const safeFile = quiz.code.replace(/[^A-Za-z0-9_-]/g, '_');
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="BaoCao_${safeFile}.xlsx"`);
      res.send(buffer);
    }
  );

  return router;
}
