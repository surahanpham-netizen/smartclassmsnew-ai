import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Question } from '../src/types';
import type {
  QuizAnswerRecord,
  QuizAssignmentRecord,
  QuizAttemptRecord,
  QuizChoiceOption,
  QuizDefinition,
  QuizQuestionSnapshot,
  QuizReportDTO,
  QuizResultRecord,
  QuizSessionRecord,
  QuizTrueFalseStatement,
} from '../src/types/quizDomain';
import {
  mapBankQuestionTypeToQuizType,
  normalizeQuestionCognitiveLevel,
  distributeQuizPoints,
} from '../src/utils/quizDistribution';
import { SEED_QUESTIONS, SEED_QUIZZES, SEED_STUDENTS } from '../src/data/seedData';
import { gradeQuizAttempt } from './quizGradingService';

export interface QuizDatabaseState {
  quizzes: QuizDefinition[];
  quizQuestions: QuizQuestionSnapshot[];
  quizAssignments: QuizAssignmentRecord[];
  quizAttempts: QuizAttemptRecord[];
  quizAnswers: QuizAnswerRecord[];
  quizResults: QuizResultRecord[];
  quizSessions: QuizSessionRecord[];
  quizReports: QuizReportDTO[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const QUIZ_DB_FILE = path.join(DATA_DIR, 'quizzes-db.json');

export function hashPasscode(raw: string): string {
  const salt = crypto.randomBytes(8).toString('hex');
  const hash = crypto.scryptSync(raw, salt, 24).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPasscode(raw: string, stored?: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  try {
    const actualHex = crypto.scryptSync(raw, salt, 24).toString('hex');
    const a = Buffer.from(actualHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function convertBankQuestionToSnapshot(
  q: Question,
  quizId: string,
  version: number,
  orderIndex: number,
  points: number
): QuizQuestionSnapshot {
  const now = new Date().toISOString();
  const qType = mapBankQuestionTypeToQuizType(q.type);
  const cog = normalizeQuestionCognitiveLevel(q);

  const snapshot: QuizQuestionSnapshot = {
    id: `qq-${quizId}-v${version}-${orderIndex}-${crypto.randomBytes(3).toString('hex')}`,
    sourceQuestionId: q.id,
    quizId,
    version,
    orderIndex,
    type: qType,
    topicId: q.topicId,
    topic: q.topic || 'Chủ đề chung',
    cognitiveLevel: cog,
    prompt: q.prompt || '',
    points,
    explanation: q.explanation || '',
    aiGenerated: q.tags?.includes('Gemini AI') || false,
    createdAt: now,
    updatedAt: now,
  };

  if (qType === 'single_choice' || qType === 'multiple_choice') {
    const opts: QuizChoiceOption[] = (q.options || []).map((text, idx) => ({
      id: `opt-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
      text,
    }));
    snapshot.options = opts;

    const rawCorrect = Array.isArray(q.correctAnswer)
      ? q.correctAnswer.map(String)
      : String(q.correctAnswer ?? '0').split(/[,\s;/]+/);
    const mappedIds: string[] = [];
    for (const token of rawCorrect) {
      const clean = token.trim().toUpperCase();
      if (!clean) continue;
      if (/^[A-Z]$/.test(clean)) {
        const idx = clean.charCodeAt(0) - 65;
        if (opts[idx]) mappedIds.push(opts[idx].id);
      } else {
        const idx = parseInt(clean, 10);
        if (!Number.isNaN(idx) && opts[idx]) mappedIds.push(opts[idx].id);
      }
    }
    snapshot.correctOptionIds =
      mappedIds.length > 0 ? Array.from(new Set(mappedIds)) : opts[0] ? [opts[0].id] : [];
    if (qType === 'single_choice' && snapshot.correctOptionIds.length > 1) {
      snapshot.correctOptionIds = [snapshot.correctOptionIds[0]];
    }
    snapshot.multiChoiceGrading = 'all_or_nothing';
  } else if (qType === 'true_false') {
    const statements: QuizTrueFalseStatement[] = (q.options || ['Đúng', 'Sai']).map(
      (text, idx) => ({
        id: `tf-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
        text,
        isTrue:
          Array.isArray(q.correctAnswer)
            ? q.correctAnswer.map(String).includes(String(idx))
            : String(q.correctAnswer ?? '')
                .toLowerCase()
                .includes('đúng') ||
              String(q.correctAnswer ?? '')
                .split(',')
                .map((s) => s.trim())
                .includes(String(idx)),
      })
    );
    snapshot.statements = statements;
  } else if (qType === 'matching') {
    snapshot.matchingPairs = (q.matchingPairs || []).map((p, idx) => ({
      id: `mp-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
      left: p.left,
      right: p.right,
    }));
  } else if (qType === 'ordering') {
    const items = (q.options || []).map((text, idx) => ({
      id: `ord-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
      text,
    }));
    snapshot.orderingItems = items;
    snapshot.correctOrderIds = items.map((i) => i.id);
  } else if (qType === 'numeric') {
    snapshot.numericAnswer = String(
      Array.isArray(q.correctAnswer) ? q.correctAnswer[0] : q.correctAnswer ?? ''
    ).trim();
    snapshot.numericTolerance = 0;
  } else if (qType === 'fill_blank' || qType === 'short_answer') {
    snapshot.acceptedAnswers = Array.isArray(q.correctAnswer)
      ? q.correctAnswer.map((x) => String(x).trim()).filter(Boolean)
      : [String(q.correctAnswer ?? '').trim()].filter(Boolean);
    snapshot.caseSensitive = false;
  } else if (qType === 'essay') {
    snapshot.sampleAnswer = String(
      Array.isArray(q.correctAnswer) ? q.correctAnswer.join('\n') : q.correctAnswer ?? ''
    );
    snapshot.rubric = q.explanation || 'Chấm theo mức độ chính xác kiến thức và trình bày.';
  }

  return snapshot;
}

function buildInitialQuizSeedState(): QuizDatabaseState {
  const now = new Date().toISOString();
  const futureEnd = new Date(Date.now() + 30 * 86400000).toISOString();

  const quizzes: QuizDefinition[] = [];
  const quizQuestions: QuizQuestionSnapshot[] = [];
  const quizAssignments: QuizAssignmentRecord[] = [];
  const quizAttempts: QuizAttemptRecord[] = [];
  const quizAnswers: QuizAnswerRecord[] = [];
  const quizResults: QuizResultRecord[] = [];

  // Seed from existing SEED_QUIZZES (preserving real domain questions)
  const baseSeed = SEED_QUIZZES[0];
  if (baseSeed) {
    const quizId = baseSeed.id;
    const rawQs = (baseSeed.questions || SEED_QUESTIONS.slice(0, 4)).filter(Boolean);
    const pts = distributeQuizPoints(rawQs.length, 10);
    const snaps = rawQs.map((q, idx) =>
      convertBankQuestionToSnapshot(q, quizId, 1, idx + 1, pts[idx])
    );

    const quizDef: QuizDefinition = {
      id: quizId,
      code: 'QZ-2026-001',
      title: baseSeed.title,
      description: 'Bài kiểm tra trực tuyến ôn tập các phép tính với phân số và ứng dụng.',
      instructions:
        'Đọc kỹ đề bài, kiểm tra lại phép tính trước khi nộp. Hệ thống tự động lưu đáp án sau mỗi lựa chọn.',
      subject: baseSeed.subject || 'Toán học',
      gradeLevel: 6,
      topicIds: [],
      topicTitles: Array.from(new Set(snaps.map((s) => s.topic))),
      classIds: [baseSeed.classId || 'class-6a1'],
      classNames: [baseSeed.className || '6A1'],
      durationMinutes: baseSeed.durationMinutes || 15,
      startAt: new Date(Date.now() - 86400000).toISOString(),
      endAt: futureEnd,
      maxScore: 10,
      joinMode: 'assigned',
      status: 'live',
      version: 1,
      publishedVersion: 1,
      createdById: 'usr-teacher-1',
      createdByName: 'Cô Trần Thị Mai Phương',
      createdAt: '2026-11-18T07:00:00Z',
      updatedAt: now,
      publishedAt: '2026-11-18T07:10:00Z',
      settings: {
        shuffleQuestions: true,
        shuffleOptions: true,
        displayMode: 'one_by_one',
        allowBackNavigation: true,
        allowFlagReview: true,
        autoSubmitOnTimeout: true,
        showScoreAfterSubmit: true,
        showCorrectAnswers: true,
        showExplanations: true,
        allowRetry: true,
        maxAttempts: 2,
        showLeaderboard: true,
        hasPasscode: false,
        multiChoiceGrading: 'partial',
        numericToleranceDefault: 0,
      },
      allocationConfig: {
        mode: 'even',
        topics: [],
        typeCounts: { single_choice: snaps.length },
        cognitiveMode: 'percent',
        cognitiveDistribution: {
          'Nhận biết': 30,
          'Thông hiểu': 40,
          'Vận dụng': 20,
          'Vận dụng cao': 10,
        },
        totalTargetQuestions: snaps.length,
      },
      questionCount: snaps.length,
    };

    quizzes.push(quizDef);
    quizQuestions.push(...snaps);
    quizAssignments.push({
      id: `qasg-${quizId}-class-6a1`,
      quizId,
      classId: 'class-6a1',
      className: '6A1',
      startAt: quizDef.startAt,
      endAt: quizDef.endAt,
      joinMode: 'assigned',
      assignedById: 'usr-teacher-1',
      assignedAt: quizDef.publishedAt || now,
    });

    // Seed 2 realistic historical attempts from class 6A1 so the teacher dashboard charts render real graded data right away
    const sampleStudents = SEED_STUDENTS.filter(
      (s) => s.classId === 'class-6a1' && s.id !== 'stu-01'
    ).slice(0, 3);
    sampleStudents.forEach((stu, sIdx) => {
      const attemptId = `qatt-seed-${quizId}-${stu.id}`;
      const started = new Date(Date.now() - (sIdx + 2) * 3600000).toISOString();
      const elapsed = 320 + sIdx * 115;
      const submitted = new Date(new Date(started).getTime() + elapsed * 1000).toISOString();
      const ansMap: Record<string, { selectedOptionIds?: string[] }> = {};
      snaps.forEach((q, qIdx) => {
        if (q.options && q.correctOptionIds?.[0]) {
          // Vary answers realistically across students
          const pickCorrect = (qIdx + sIdx) % 4 !== 0;
          const wrongOpt = q.options.find((o) => o.id !== q.correctOptionIds?.[0]);
          const chosenId = pickCorrect
            ? q.correctOptionIds[0]
            : wrongOpt?.id || q.correctOptionIds[0];
          ansMap[q.id] = { selectedOptionIds: [chosenId] };
          quizAnswers.push({
            id: `qans-seed-${attemptId}-${q.id}`,
            attemptId,
            questionId: q.id,
            answer: ansMap[q.id],
            flaggedForReview: false,
            savedAt: submitted,
          });
        }
      });

      quizAttempts.push({
        id: attemptId,
        quizId,
        quizVersion: 1,
        studentId: stu.id,
        studentCode: stu.studentCode,
        studentName: stu.name,
        classId: stu.classId,
        className: '6A1',
        attemptNumber: 1,
        status: 'graded',
        startedAt: started,
        expiresAt: new Date(new Date(started).getTime() + 15 * 60000).toISOString(),
        submittedAt: submitted,
        elapsedSeconds: elapsed,
        questionOrder: snaps.map((q) => q.id),
        optionOrdersByQuestion: {},
      });

      const res = gradeQuizAttempt({
        resultId: `qres-seed-${attemptId}`,
        quizId,
        quizVersion: 1,
        maxScore: 10,
        attemptId,
        studentId: stu.id,
        studentCode: stu.studentCode,
        studentName: stu.name,
        classId: stu.classId,
        className: '6A1',
        attemptNumber: 1,
        elapsedSeconds: elapsed,
        submittedAt: submitted,
        timedOut: false,
        questions: snaps,
        answersByQuestionId: ansMap,
        defaultMultiChoiceMode: 'partial',
        defaultNumericTolerance: 0,
      });
      quizResults.push(res);
    });
  }

  return {
    quizzes,
    quizQuestions,
    quizAssignments,
    quizAttempts,
    quizAnswers,
    quizResults,
    quizSessions: [],
    quizReports: [],
  };
}

let cachedState: QuizDatabaseState | null = null;

export function loadQuizDb(): QuizDatabaseState {
  if (cachedState) return cachedState;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(QUIZ_DB_FILE)) {
      const raw = fs.readFileSync(QUIZ_DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<QuizDatabaseState>;
      cachedState = {
        quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : [],
        quizQuestions: Array.isArray(parsed.quizQuestions) ? parsed.quizQuestions : [],
        quizAssignments: Array.isArray(parsed.quizAssignments) ? parsed.quizAssignments : [],
        quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
        quizAnswers: Array.isArray(parsed.quizAnswers) ? parsed.quizAnswers : [],
        quizResults: Array.isArray(parsed.quizResults) ? parsed.quizResults : [],
        quizSessions: Array.isArray(parsed.quizSessions) ? parsed.quizSessions : [],
        quizReports: Array.isArray(parsed.quizReports) ? parsed.quizReports : [],
      };
      return cachedState;
    }
  } catch (err) {
    console.error('[QuizDB] Failed to load quizzes-db.json, re-initializing:', err);
  }

  cachedState = buildInitialQuizSeedState();
  saveQuizDb(cachedState);
  return cachedState;
}

export function saveQuizDb(state: QuizDatabaseState): void {
  cachedState = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${QUIZ_DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpFile, QUIZ_DB_FILE);
  } catch (err) {
    console.error('[QuizDB] Failed to persist quizzes-db.json:', err);
  }
}

export function generateQuizCode(existingCount: number): string {
  const year = new Date().getFullYear();
  return `QZ-${year}-${String(existingCount + 1).padStart(3, '0')}`;
}

export function generateSessionCode(existingCodes: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!existingCodes.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}
