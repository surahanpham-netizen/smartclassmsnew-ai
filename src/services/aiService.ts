import { Question, QuestionType, User } from '../types';

export interface LessonPlanResult {
  title: string;
  grade: string;
  duration: string;
  objectives: string[];
  materials: string[];
  activities: {
    phase: string;
    duration: string;
    teacherActivity: string;
    studentActivity: string;
  }[];
  assessment: string;
}

export interface GenerateQuestionsParams {
  sourceType: 'text' | 'file' | 'link' | 'image';
  content: string;
  fileName?: string;
  subject: string;
  gradeLevel: number;
  count: number;
  preferredType?: QuestionType | 'mixed';
  cognitiveLevel?: string;
}

export interface TopicGenerationSpec {
  id: string;
  title: string;
  content?: string;
  subject?: string;
  objectiveCount: number;
  essayCount: number;
}

export interface GenerateTopicQuestionsParams {
  subject: string;
  gradeLevel?: number;
  className?: string;
  title?: string;
  activityType?: 'homework' | 'exam';
  questionFormat?: 'mixed' | 'objective' | 'essay';
  durationMinutes?: number;
  maxScore?: number;
  difficultyFilter?: string;
  extraInstructions?: string;
  existingPrompts?: string[];
  topics: TopicGenerationSpec[];
}

export interface GeneratedQuestionWithPoints extends Question {
  points?: number;
}

export interface GenerateTopicQuestionsResponse {
  questions: GeneratedQuestionWithPoints[];
  model: string;
  latencyMs?: number;
  totalPoints?: number;
  maxScore?: number;
  warnings?: string[];
}

export interface GeminiStatusResponse {
  configured: boolean;
  model: string;
  modelSource: 'env' | 'models_api' | 'default';
  explicitModel: string | null;
  defaultModel: string;
  invalidModelEnvIgnored?: boolean;
}

export interface GeminiConnectionTestResponse {
  ok: boolean;
  configured: boolean;
  model: string;
  modelSource: 'env' | 'models_api' | 'default';
  latencyMs: number;
  responsePreview?: string;
  availableFreeModels: string[];
  errorCode?: string;
  errorStatus?: number;
  error?: string;
  checkedAt: string;
}

export class AiServiceError extends Error {
  status: number;
  code?: string;
  model?: string;

  constructor(message: string, status = 500, code?: string, model?: string) {
    super(message);
    this.name = 'AiServiceError';
    this.status = status;
    this.code = code;
    this.model = model;
  }
}

async function parseApiJsonOrThrow(
  response: Response,
  url: string
): Promise<{ data: Record<string, unknown>; isJson: boolean }> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const isJson = contentType.includes('application/json');
  const rawText = await response.text().catch(() => '');

  let parsed: Record<string, unknown> = {};
  if (rawText.trim()) {
    try {
      const json = JSON.parse(rawText);
      if (json && typeof json === 'object') {
        parsed = json as Record<string, unknown>;
      }
    } catch {
      // Non-JSON payload (typically Netlify/static HTML 404 or SPA index.html fallback)
    }
  }

  // Detect HTML 404 or SPA fallback returning HTML instead of API JSON
  const looksLikeHtml = !isJson && /^\s*</.test(rawText);
  if (response.status === 404 && (looksLikeHtml || parsed.code === 'ENDPOINT_NOT_FOUND' || !parsed.code)) {
    throw new AiServiceError(
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : `API endpoint "${url}" không tồn tại (HTTP 404 – ENDPOINT_NOT_FOUND). Nếu triển khai trên Netlify, vui lòng kiểm tra thư mục netlify/functions và file netlify.toml.`,
      404,
      'ENDPOINT_NOT_FOUND'
    );
  }

  if (response.ok && looksLikeHtml) {
    throw new AiServiceError(
      `API endpoint "${url}" trả về trang HTML thay vì dữ liệu JSON (HTTP 404 – ENDPOINT_NOT_FOUND). Quy tắc định tuyến /api/* cần được đặt trước fallback SPA trong netlify.toml.`,
      404,
      'ENDPOINT_NOT_FOUND'
    );
  }

  return { data: parsed, isJson: isJson || Object.keys(parsed).length > 0 };
}

function buildClassifiedAiError(
  response: Response,
  url: string,
  data: Record<string, unknown>
): AiServiceError {
  const code = typeof data.code === 'string' ? data.code : undefined;
  const model = typeof data.model === 'string' ? data.model : undefined;
  const serverMsg = typeof data.error === 'string' && data.error.trim() ? data.error.trim() : '';

  if (response.status === 404) {
    if (code === 'MODEL_NOT_FOUND' || code === 'NOT_FOUND') {
      return new AiServiceError(
        serverMsg ||
          `Model Gemini${model ? ` "${model}"` : ''} không khả dụng với API Key hiện tại (HTTP 404 – MODEL_NOT_FOUND).`,
        404,
        'MODEL_NOT_FOUND',
        model
      );
    }
    return new AiServiceError(
      serverMsg ||
        `API endpoint "${url}" không khả dụng trên máy chủ (HTTP 404 – ENDPOINT_NOT_FOUND).`,
      404,
      'ENDPOINT_NOT_FOUND',
      model
    );
  }

  if (response.status === 429 || code === 'RATE_LIMITED') {
    return new AiServiceError(
      serverMsg ||
        'Đã vượt hạn mức sử dụng Gemini API (HTTP 429 – RATE_LIMITED). Vui lòng thử lại sau ít phút hoặc kiểm tra hạn mức API Key.',
      429,
      'RATE_LIMITED',
      model
    );
  }

  if (
    response.status === 503 &&
    code === 'MISSING_API_KEY'
  ) {
    return new AiServiceError(
      serverMsg ||
        'Chưa cấu hình GEMINI_API_KEY trên máy chủ (HTTP 503 – MISSING_API_KEY). Vui lòng thiết lập biến môi trường GEMINI_API_KEY.',
      503,
      'MISSING_API_KEY',
      model
    );
  }

  if (
    code === 'API_KEY_INVALID' ||
    response.status === 401 ||
    response.status === 403
  ) {
    return new AiServiceError(
      serverMsg ||
        `Lỗi xác thực hoặc khóa GEMINI_API_KEY không hợp lệ (HTTP ${response.status}).`,
      response.status,
      code || (response.status === 401 ? 'UNAUTHORIZED' : 'PERMISSION_DENIED'),
      model
    );
  }

  return new AiServiceError(
    serverMsg || `Yêu cầu Gemini AI thất bại (mã HTTP ${response.status}).`,
    response.status,
    code,
    model
  );
}

async function postJson<T>(url: string, body: unknown, extraHeaders?: Record<string, string>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(extraHeaders || {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AiServiceError(
      'Không thể kết nối tới máy chủ Smart Class. Vui lòng kiểm tra kết nối mạng và thử lại.',
      0,
      'NETWORK_ERROR'
    );
  }

  const { data } = await parseApiJsonOrThrow(response, url);
  if (!response.ok) {
    throw buildClassifiedAiError(response, url, data);
  }
  return data as T;
}

async function obtainAdminBearerToken(user: User | null): Promise<string> {
  if (!user) {
    throw new AiServiceError('Vui lòng đăng nhập tài khoản Quản trị viên (Admin).', 401, 'UNAUTHORIZED');
  }
  const resp = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: user.id,
      email: user.email,
      name: user.name,
    }),
  });
  const { data } = await parseApiJsonOrThrow(resp, '/api/auth/session');
  if (!resp.ok || !data?.token) {
    throw buildClassifiedAiError(resp, '/api/auth/session', data);
  }
  return String(data.token);
}

export const AiService = {
  // Fetch public non-secret Gemini configuration status (active model & whether key is configured)
  async getStatus(): Promise<GeminiStatusResponse> {
    const response = await fetch('/api/gemini/status');
    const { data } = await parseApiJsonOrThrow(response, '/api/gemini/status');
    if (!response.ok) {
      throw buildClassifiedAiError(response, '/api/gemini/status', data);
    }
    return data as unknown as GeminiStatusResponse;
  },

  // Real Admin-only Gemini connection test (Models API + minimal Interactions probe)
  async testConnection(user: User | null): Promise<GeminiConnectionTestResponse> {
    const token = await obtainAdminBearerToken(user);
    const response = await fetch('/api/gemini/test-connection', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    const { data } = await parseApiJsonOrThrow(response, '/api/gemini/test-connection');
    if (typeof data.ok === 'boolean') {
      return data as unknown as GeminiConnectionTestResponse;
    }
    throw buildClassifiedAiError(response, '/api/gemini/test-connection', data);
  },

  // Real server-side proportional multi-topic question generator (returns questions + active model + warnings)
  async generateTopicQuestionsDetailed(
    params: GenerateTopicQuestionsParams
  ): Promise<GenerateTopicQuestionsResponse> {
    const data = await postJson<GenerateTopicQuestionsResponse>(
      '/api/gemini/generate-topic-questions',
      params
    );
    return {
      questions: Array.isArray(data.questions) ? data.questions : [],
      model: data.model || 'gemini-helium',
      latencyMs: data.latencyMs,
      totalPoints: data.totalPoints,
      maxScore: data.maxScore,
      warnings: Array.isArray(data.warnings) ? data.warnings : [],
    };
  },

  // Backward-compatible wrapper returning questions array directly
  async generateTopicQuestions(params: GenerateTopicQuestionsParams): Promise<Question[]> {
    const res = await this.generateTopicQuestionsDetailed(params);
    return res.questions;
  },

  // Advanced AI Question Generator via Express /api/gemini/generate-questions
  async generateQuestionsAdvanced(params: GenerateQuestionsParams): Promise<Question[]> {
    const data = await postJson<{ questions: Question[] }>(
      '/api/gemini/generate-questions',
      params
    );
    return Array.isArray(data.questions) ? data.questions : [];
  },

  // Simple Quiz Question Generator
  async generateQuestions(
    topic: string,
    grade: number,
    count: number = 3,
    subject: string = 'Toán học'
  ): Promise<Question[]> {
    return this.generateQuestionsAdvanced({
      sourceType: 'text',
      content: topic,
      subject,
      gradeLevel: grade,
      count,
      preferredType: 'single_choice',
    });
  },

  // Generate Lesson Plan (Giáo án 5512)
  async generateLessonPlan(topic: string, grade: string): Promise<LessonPlanResult> {
    const data = await postJson<{ plan: LessonPlanResult }>('/api/gemini/lesson-plan', {
      topic,
      grade,
    });
    return data.plan;
  },

  // Suggest Student Comments
  async suggestComment(
    studentName: string,
    gpa: number,
    attendanceRate: number,
    conduct: string
  ): Promise<string> {
    const data = await postJson<{ comment: string }>('/api/gemini/suggest-comment', {
      studentName,
      gpa,
      attendanceRate,
      conduct,
    });
    return data.comment || '';
  },
};
