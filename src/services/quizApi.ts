import type { User } from '../types';
import type {
  QuizAnswerPayload,
  QuizAttemptRecord,
  QuizCognitiveLevel,
  QuizDefinition,
  QuizLiveParticipant,
  QuizQuestionSnapshot,
  QuizQuestionType,
  QuizReportDTO,
  QuizResultRecord,
  QuizSessionRecord,
  StudentQuizQuestionDTO,
} from '../types/quizDomain';

export class QuizApiError extends Error {
  status: number;
  code?: string;
  locked?: boolean;
  timedOut?: boolean;

  constructor(message: string, status = 400, code?: string, extra?: { locked?: boolean; timedOut?: boolean }) {
    super(message);
    this.name = 'QuizApiError';
    this.status = status;
    this.code = code;
    this.locked = extra?.locked;
    this.timedOut = extra?.timedOut;
  }
}

// Keep signed session token strictly in memory (never localStorage/sessionStorage)
let quizMemoryToken: string | null = null;
let quizMemoryUserId: string | null = null;

async function parseQuizJson(resp: Response, url: string): Promise<Record<string, unknown>> {
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  const isJson = contentType.includes('application/json');
  const rawText = await resp.text().catch(() => '');
  let parsed: Record<string, unknown> = {};
  if (rawText.trim()) {
    try {
      const json = JSON.parse(rawText);
      if (json && typeof json === 'object') {
        parsed = json as Record<string, unknown>;
      }
    } catch {
      // non-JSON body
    }
  }
  const looksLikeHtml = !isJson && /^\s*</.test(rawText);
  if ((resp.status === 404 && (looksLikeHtml || parsed.code === 'ENDPOINT_NOT_FOUND' || !parsed.code)) || (resp.ok && looksLikeHtml)) {
    throw new QuizApiError(
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : `API endpoint "${url}" không tồn tại (HTTP 404 – ENDPOINT_NOT_FOUND). Kiểm tra cấu hình Netlify Functions / netlify.toml.`,
      404,
      'ENDPOINT_NOT_FOUND'
    );
  }
  return parsed;
}

async function ensureToken(user: User | null): Promise<string> {
  if (!user) throw new QuizApiError('Vui lòng đăng nhập để tiếp tục.', 401, 'UNAUTHORIZED');
  if (quizMemoryToken && quizMemoryUserId === user.id) return quizMemoryToken;

  const resp = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: user.id, email: user.email, name: user.name }),
  });
  const data = await parseQuizJson(resp, '/api/auth/session');
  if (!resp.ok || !data?.token) {
    throw new QuizApiError(
      typeof data?.error === 'string' ? data.error : 'Không thể xác thực phiên làm việc.',
      resp.status,
      typeof data?.code === 'string' ? data.code : undefined
    );
  }
  quizMemoryToken = String(data.token);
  quizMemoryUserId = user.id;
  return quizMemoryToken;
}

async function apiRequest<T>(
  user: User | null,
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await ensureToken(user);
  let resp: Response;
  try {
    resp = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
  } catch {
    throw new QuizApiError(
      'Mất kết nối mạng tạm thời. Vui lòng kiểm tra Internet và thử lại.',
      0,
      'NETWORK_ERROR'
    );
  }

  // Handle stale token once
  if (resp.status === 401) {
    quizMemoryToken = null;
    const retryToken = await ensureToken(user);
    resp = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${retryToken}`,
        ...(options.headers || {}),
      },
    });
  }

  const data = await parseQuizJson(resp, url);
  if (!resp.ok) {
    throw new QuizApiError(
      typeof data?.error === 'string' && data.error.trim()
        ? data.error
        : `Yêu cầu thất bại (HTTP ${resp.status}).`,
      resp.status,
      typeof data?.code === 'string' ? data.code : undefined,
      { locked: Boolean(data?.locked), timedOut: Boolean(data?.timedOut) }
    );
  }
  return data as T;
}

export interface QuizListResponse {
  items: QuizDefinition[];
  myAttemptsSummary?: Record<
    string,
    { attemptsUsed: number; bestScore: number | null; activeAttemptId: string | null }
  >;
}

export interface StartAttemptResponse {
  resumed: boolean;
  attempt: QuizAttemptRecord;
  quiz: QuizDefinition;
  remainingSeconds: number;
  questions: StudentQuizQuestionDTO[];
  answers: Record<string, QuizAnswerPayload>;
  flaggedIds: string[];
  result?: QuizResultRecord | null;
}

export const QuizApi = {
  list(
    user: User | null,
    filters?: {
      search?: string;
      classId?: string;
      subject?: string;
      status?: string;
      dateFrom?: string;
      dateTo?: string;
    }
  ): Promise<QuizListResponse> {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.set(k, v);
      });
    }
    const qs = params.toString();
    return apiRequest<QuizListResponse>(user, `/api/quizzes${qs ? `?${qs}` : ''}`);
  },

  getDetail(
    user: User | null,
    id: string
  ): Promise<{
    quiz: QuizDefinition;
    questions: QuizQuestionSnapshot[];
    sessions?: QuizSessionRecord[];
    attempts?: QuizAttemptRecord[];
    results?: QuizResultRecord[];
  }> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(id)}`);
  },

  create(
    user: User | null,
    payload: Record<string, unknown>
  ): Promise<{ quiz: QuizDefinition; questions: QuizQuestionSnapshot[] }> {
    return apiRequest(user, '/api/quizzes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(
    user: User | null,
    id: string,
    payload: Record<string, unknown>
  ): Promise<{ quiz: QuizDefinition; questions: QuizQuestionSnapshot[] }> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  publish(user: User | null, id: string): Promise<{ quiz: QuizDefinition }> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(id)}/publish`, { method: 'POST' });
  },

  end(user: User | null, id: string): Promise<{ quiz: QuizDefinition; autoFinalizedCount: number }> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(id)}/end`, { method: 'POST' });
  },

  archive(user: User | null, id: string): Promise<{ quiz: QuizDefinition }> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(id)}/archive`, { method: 'POST' });
  },

  duplicate(user: User | null, id: string): Promise<{ quiz: QuizDefinition }> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(id)}/duplicate`, { method: 'POST' });
  },

  remove(user: User | null, id: string): Promise<{ ok: boolean }> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // AI 3-mode generator
  generateWithAi(
    user: User | null,
    payload: {
      mode: 'fill_missing' | 'full_quiz' | 'prompt';
      subject: string;
      gradeLevel: number;
      naturalPrompt?: string;
      missingSlots?: Array<{
        topicId: string;
        topicTitle: string;
        topicContent?: string;
        type: QuizQuestionType;
        cognitiveLevel: QuizCognitiveLevel;
        count: number;
      }>;
      typeCounts?: Partial<Record<QuizQuestionType, number>>;
      cognitiveDistribution?: Record<string, number>;
      topics?: Array<{ id: string; title: string; content?: string }>;
      existingPrompts?: string[];
      totalCount?: number;
      maxScore?: number;
    }
  ): Promise<{
    questions: QuizQuestionSnapshot[];
    model: string;
    latencyMs?: number;
    warnings: string[];
    duplicateCount: number;
    duplicateOptionCount: number;
  }> {
    return apiRequest(user, '/api/quizzes/ai/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  suggestEssayGrade(
    user: User | null,
    payload: {
      questionPrompt: string;
      rubric?: string;
      sampleAnswer?: string;
      studentAnswer: string;
      maxPoints: number;
    }
  ): Promise<{ suggestedScore: number; feedback: string }> {
    return apiRequest(user, '/api/quizzes/ai/grade-essay', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getStudentFeedback(user: User | null, resultId: string): Promise<{ feedback: string }> {
    return apiRequest(user, '/api/quizzes/ai/student-feedback', {
      method: 'POST',
      body: JSON.stringify({ resultId }),
    });
  },

  // Student Attempts
  startAttempt(
    user: User | null,
    quizId: string,
    opts?: { passcode?: string; sessionCode?: string }
  ): Promise<StartAttemptResponse> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(quizId)}/attempts/start`, {
      method: 'POST',
      body: JSON.stringify(opts || {}),
    });
  },

  restoreAttempt(user: User | null, attemptId: string): Promise<StartAttemptResponse> {
    return apiRequest(user, `/api/quizzes/attempts/${encodeURIComponent(attemptId)}`);
  },

  saveAnswer(
    user: User | null,
    attemptId: string,
    payload: { questionId: string; answer?: QuizAnswerPayload; flaggedForReview?: boolean }
  ): Promise<{ savedAt: string; remainingSeconds: number }> {
    return apiRequest(user, `/api/quizzes/attempts/${encodeURIComponent(attemptId)}/answer`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  submitAttempt(
    user: User | null,
    attemptId: string,
    payload: { answers?: Record<string, QuizAnswerPayload>; idempotencyKey?: string }
  ): Promise<{
    alreadySubmitted: boolean;
    timedOut?: boolean;
    scoreHidden?: boolean;
    result: QuizResultRecord | null;
    reviewQuestions: StudentQuizQuestionDTO[];
  }> {
    return apiRequest(user, `/api/quizzes/attempts/${encodeURIComponent(attemptId)}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Live Quiz Rooms
  createSession(user: User | null, quizId: string): Promise<{ session: QuizSessionRecord }> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(quizId)}/sessions`, {
      method: 'POST',
    });
  },

  joinSession(
    user: User | null,
    code: string
  ): Promise<{ session: QuizSessionRecord; quiz: QuizDefinition }> {
    return apiRequest(user, '/api/quizzes/sessions/join', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  getSessionStatus(
    user: User | null,
    code: string
  ): Promise<{ session: QuizSessionRecord; leaderboard: QuizLiveParticipant[] }> {
    return apiRequest(user, `/api/quizzes/sessions/${encodeURIComponent(code)}`);
  },

  controlSession(
    user: User | null,
    code: string,
    payload: { action: 'start' | 'end' | 'toggle_leaderboard'; showLeaderboard?: boolean }
  ): Promise<{ session: QuizSessionRecord }> {
    return apiRequest(user, `/api/quizzes/sessions/${encodeURIComponent(code)}/control`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Teacher Reports & Grading
  getReport(
    user: User | null,
    quizId: string
  ): Promise<{
    report: QuizReportDTO;
    quiz: QuizDefinition;
    questions: QuizQuestionSnapshot[];
    sessions: QuizSessionRecord[];
  }> {
    return apiRequest(user, `/api/quizzes/${encodeURIComponent(quizId)}/report`);
  },

  gradeEssay(
    user: User | null,
    quizId: string,
    resultId: string,
    payload: { questionId: string; score: number; teacherComment?: string }
  ): Promise<{ result: QuizResultRecord }> {
    return apiRequest(
      user,
      `/api/quizzes/${encodeURIComponent(quizId)}/results/${encodeURIComponent(resultId)}/grade-essay`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },

  async exportExcel(user: User | null, quizId: string, fileName?: string): Promise<void> {
    const token = await ensureToken(user);
    const resp = await fetch(`/api/quizzes/${encodeURIComponent(quizId)}/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      throw new QuizApiError(data?.error || 'Không thể xuất file Excel.', resp.status);
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || `BaoCao_Quiz_${quizId}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
