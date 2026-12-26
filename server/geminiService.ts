import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

export type CognitiveLevel = 'Nhận biết' | 'Thông hiểu' | 'Vận dụng' | 'Vận dụng cao';
export type DifficultyLevel = 'Dễ' | 'Trung bình' | 'Khó';

export type GeminiErrorCode =
  | 'MISSING_API_KEY'
  | 'API_KEY_INVALID'
  | 'INVALID_ARGUMENT'
  | 'UNAUTHORIZED'
  | 'PERMISSION_DENIED'
  | 'MODEL_NOT_FOUND'
  | 'ENDPOINT_NOT_FOUND'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'SERVER_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'INVALID_JSON'
  | 'UNKNOWN_ERROR';

export class GeminiServiceError extends Error {
  status: number;
  code: GeminiErrorCode;
  retryable: boolean;
  model: string;
  upstreamStatus?: number;
  upstreamReason?: string;
  upstreamApiStatus?: string;
  upstreamDetail?: string;

  constructor(params: {
    message: string;
    status: number;
    code: GeminiErrorCode;
    retryable?: boolean;
    model?: string;
    upstreamStatus?: number;
    upstreamReason?: string;
    upstreamApiStatus?: string;
    upstreamDetail?: string;
  }) {
    super(params.message);
    this.name = 'GeminiServiceError';
    this.status = params.status;
    this.code = params.code;
    this.retryable = Boolean(params.retryable);
    this.model = params.model || getConfiguredModel();
    this.upstreamStatus = params.upstreamStatus;
    this.upstreamReason = params.upstreamReason;
    this.upstreamApiStatus = params.upstreamApiStatus;
    this.upstreamDetail = params.upstreamDetail;
  }
}

// Paid-only models MUST NEVER be auto-selected as fallbacks without explicit opt-in.
const PAID_ONLY_MODELS = new Set([
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3-pro-image',
  'gemini-nano-banana-3',
  'gemini-3.1-flash-lite-image',
  'gemini-omni-1.2-flash',
  'genie-4',
  'lyria-4',
  'lyria-3.5',
  'lyria-3-clip-preview',
]);

// Deprecated/retired model families MUST NEVER be auto-selected.
const DEPRECATED_MODEL_PATTERN = /^(gemini-1\.0|gemini-1\.5|gemini-2\.0|gemini-pro(\b|-|$))/i;

const IS_SERVERLESS_RUNTIME = Boolean(
  process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME
);

// Preferred accessible text + structured-output models.
// On Netlify (external Google AI Studio API keys), prioritize verified gemini-2.5-flash first.
// On AI Studio Build runtime, prioritize gemini-helium / gemini-3.5-flash-lite with full fallback.
const PREFERRED_FREE_MODELS = IS_SERVERLESS_RUNTIME
  ? [
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-helium',
      'gemini-3.8-flash',
      'gemini-3.7-flash',
      'gemini-3.6-flash',
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
    ]
  : [
      'gemini-helium',
      'gemini-3.8-flash',
      'gemini-3.7-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
    ];

// Vertex AI Express Mode (AQ.* keys) publishes standard Gemini Flash models via aiplatform.googleapis.com.
const VERTEX_EXPRESS_PREFERRED_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
];

export const DEFAULT_GEMINI_MODEL = IS_SERVERLESS_RUNTIME
  ? 'gemini-2.5-flash'
  : 'gemini-helium';
const DEFAULT_TIMEOUT_MS = IS_SERVERLESS_RUNTIME ? 24_000 : 45_000;
const CONNECTION_TEST_TIMEOUT_MS = IS_SERVERLESS_RUNTIME ? 18_000 : 22_000;
const MAX_TRANSIENT_RETRIES = IS_SERVERLESS_RUNTIME ? 1 : 2;
const MIN_REQUEST_GAP_MS = IS_SERVERLESS_RUNTIME ? 100 : 400;

let cachedClient: GoogleGenAI | null = null;
let cachedBetaClient: GoogleGenAI | null = null;
let cachedKeyFingerprint = '';
let warnedConflictingEnvKeys = false;
let lastRequestAt = 0;
const inFlightFingerprints = new Map<string, Promise<unknown>>();

// Cached accessible model discovered strictly from live Models API (never faked)
let discoveredFreeModel: string | null = null;
let discoveredModelsList: string[] = [];
let discoveredAt = 0;
const MODEL_CACHE_TTL_MS = 10 * 60 * 1000;

export function getRawApiKey(): string {
  // Strictly read ONLY process.env.GEMINI_API_KEY (never GOOGLE_API_KEY, API_KEY, or hardcoded fallback)
  return (process.env.GEMINI_API_KEY || '').trim();
}

export function isApiKeyConfigured(): boolean {
  const key = getRawApiKey();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function isValidGeminiModelName(raw: string): boolean {
  const normalized = normalizeModelName(raw);
  if (!normalized || normalized.length < 6 || normalized.length > 64) return false;
  if (/^(AIza|AQ\.|sk-|__AI|ya29\.)/i.test(normalized)) return false;
  return /^gemini-[a-z0-9][a-z0-9._-]*$/i.test(normalized);
}

export function isModelExplicitlyConfigured(): boolean {
  const raw = (process.env.GEMINI_MODEL || '').trim();
  return isValidGeminiModelName(raw);
}

export function hasInvalidModelEnv(): boolean {
  const raw = (process.env.GEMINI_MODEL || '').trim();
  return Boolean(raw) && !isValidGeminiModelName(raw);
}

export function isVertexExpressKey(key = getRawApiKey()): boolean {
  return /^AQ\./.test(key.trim());
}

export function getConfiguredModel(): string {
  const envModel = (process.env.GEMINI_MODEL || '').trim();
  if (envModel && isValidGeminiModelName(envModel)) {
    return normalizeModelName(envModel);
  }
  if (discoveredFreeModel && Date.now() - discoveredAt < MODEL_CACHE_TTL_MS) {
    return discoveredFreeModel;
  }
  if (isVertexExpressKey()) {
    return VERTEX_EXPRESS_PREFERRED_MODELS[0];
  }
  return DEFAULT_GEMINI_MODEL;
}

function normalizeModelName(name: string): string {
  return name.trim().replace(/^models\//i, '');
}

function isEligibleFallbackTextModel(name: string): boolean {
  if (!/^gemini-/i.test(name)) return false;
  if (PAID_ONLY_MODELS.has(name)) return false;
  if (DEPRECATED_MODEL_PATTERN.test(name)) return false;
  if (/image|tts|audio|live|transcribe|embedding|omni|veo|lyria|genie|decision|robotics|computer-use/i.test(name)) {
    return false;
  }
  return true;
}

/**
 * Strip API keys, tokens, query strings with key=, and any invalid GEMINI_MODEL value from logs/errors.
 */
export function redactSecrets(input: string): string {
  let text = String(input || '');
  const currentKey = getRawApiKey();
  if (currentKey && currentKey.length >= 6) {
    text = text.split(currentKey).join('[REDACTED_KEY]');
  }
  const rawModel = (process.env.GEMINI_MODEL || '').trim();
  if (rawModel && !isValidGeminiModelName(rawModel) && rawModel.length >= 6) {
    text = text.split(rawModel).join('[REDACTED_INVALID_MODEL]');
  }
  text = text.replace(/AIza[0-9A-Za-z_\-]{20,}/g, '[REDACTED_KEY]');
  text = text.replace(/AQ\.[0-9A-Za-z._\-]{12,}/g, '[REDACTED_TOKEN]');
  text = text.replace(/ya29\.[0-9A-Za-z._\-]{12,}/g, '[REDACTED_TOKEN]');
  text = text.replace(/([?&](?:key|api_key|apiKey)=)[^&\s]+/gi, '$1[REDACTED]');
  text = text.replace(/(__AI[0-9A-Za-z_\-]{8,})/g, '[REDACTED_KEY]');
  return text;
}

function getKeyFingerprint(key: string): string {
  // Full SHA-256 digest in memory only (never logged or returned) so any key rotation invalidates cache immediately
  return crypto.createHash('sha256').update(key).digest('hex');
}

function ensureClientsInitialized(): { ai: GoogleGenAI; v1betaAi: GoogleGenAI } {
  if (!isApiKeyConfigured()) {
    throw new GeminiServiceError({
      code: 'MISSING_API_KEY',
      status: 503,
      message:
        'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập biến môi trường GEMINI_API_KEY trên Netlify (Site configuration > Environment variables) hoặc trong Settings > Secrets.',
    });
  }

  if (
    !warnedConflictingEnvKeys &&
    (Boolean((process.env.GOOGLE_API_KEY || '').trim()) ||
      Boolean((process.env.API_KEY || '').trim()))
  ) {
    warnedConflictingEnvKeys = true;
    console.warn(
      '[Gemini] Detected GOOGLE_API_KEY or API_KEY in runtime environment; ignoring them and strictly using process.env.GEMINI_API_KEY.'
    );
  }

  const key = getRawApiKey();
  const vertexMode = isVertexExpressKey(key);
  const fp = `${vertexMode ? 'vx' : 'dev'}:${getKeyFingerprint(key)}`;
  if (!cachedClient || !cachedBetaClient || cachedKeyFingerprint !== fp) {
    cachedClient = new GoogleGenAI({
      apiKey: key,
      ...(vertexMode ? { vertexai: true } : {}),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedBetaClient = new GoogleGenAI({
      apiKey: key,
      ...(vertexMode ? { vertexai: true } : { apiVersion: 'v1beta' }),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKeyFingerprint = fp;
    // Reset model discovery whenever API key changes
    discoveredFreeModel = null;
    discoveredModelsList = [];
    discoveredAt = 0;
  }
  return { ai: cachedClient, v1betaAi: cachedBetaClient };
}

export function getAiClient(): GoogleGenAI {
  return ensureClientsInitialized().ai;
}

export function getBetaAiClient(): GoogleGenAI {
  return ensureClientsInitialized().v1betaAi;
}

function parseUpstreamError(err: unknown): {
  status: number;
  apiReason: string;
  apiStatus: string;
  message: string;
} {
  const errObj = (err && typeof err === 'object' ? err : {}) as {
    status?: number;
    statusCode?: number;
    code?: string | number;
    message?: string;
    body?: string;
    name?: string;
  };

  let status =
    typeof errObj.status === 'number' && errObj.status >= 400
      ? errObj.status
      : typeof errObj.statusCode === 'number' && errObj.statusCode >= 400
      ? errObj.statusCode
      : 0;
  let message = String(errObj.message || '');
  let apiReason = '';
  let apiStatus = '';

  const candidates = [errObj.body, message];
  for (const rawCandidate of candidates) {
    if (!rawCandidate || typeof rawCandidate !== 'string') continue;
    const trimmed = rawCandidate.trim();
    const jsonStart = trimmed.search(/[\[{]/);
    if (jsonStart === -1) continue;
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as
        | { error?: { code?: number; status?: string; message?: string; details?: Array<{ reason?: string }> } }
        | Array<{ error?: { code?: number; status?: string; message?: string; details?: Array<{ reason?: string }> } }>;
      const payload = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
      if (payload) {
        if (typeof payload.code === 'number' && payload.code >= 400) status = payload.code;
        if (payload.status) apiStatus = String(payload.status);
        if (payload.message) message = String(payload.message);
        const reasonObj = Array.isArray(payload.details)
          ? payload.details.find((d) => typeof d?.reason === 'string')
          : undefined;
        if (reasonObj?.reason) apiReason = reasonObj.reason;
        break;
      }
    } catch {
      // ignore non-JSON payload
    }
  }

  return {
    status,
    apiReason,
    apiStatus,
    message: redactSecrets(message),
  };
}

export function classifyGeminiError(err: unknown, model = getConfiguredModel()): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;

  const errObj = (err && typeof err === 'object' ? err : {}) as {
    name?: string;
    code?: string;
    message?: string;
  };
  const errName = String(errObj.name || '');
  const errCode = String(errObj.code || '');
  const parsed = parseUpstreamError(err);
  const lowerMsg = parsed.message.toLowerCase();

  // Timeout errors
  if (
    errName === 'AbortError' ||
    errCode === 'ETIMEDOUT' ||
    lowerMsg.includes('timeout') ||
    lowerMsg.includes('timed out') ||
    lowerMsg.includes('quá thời gian')
  ) {
    return new GeminiServiceError({
      code: 'TIMEOUT',
      status: 504,
      upstreamStatus: 504,
      model,
      retryable: true,
      message:
        'Thời gian phản hồi từ Gemini AI quá lâu (timeout). Vui lòng giảm số lượng câu hỏi hoặc bấm thử lại.',
    });
  }

  // Network / DNS / connection errors
  if (
    errCode === 'ENOTFOUND' ||
    errCode === 'ECONNREFUSED' ||
    errCode === 'ECONNRESET' ||
    errCode === 'EAI_AGAIN' ||
    lowerMsg.includes('fetch failed') ||
    lowerMsg.includes('networkerror') ||
    lowerMsg.includes('socket hang up')
  ) {
    return new GeminiServiceError({
      code: 'NETWORK_ERROR',
      status: 502,
      model,
      retryable: true,
      message:
        'Không thể kết nối tới máy chủ Gemini API (lỗi mạng). Vui lòng kiểm tra kết nối và thử lại.',
    });
  }

  // Invalid JSON / schema output (only when not an HTTP 4xx/5xx upstream error)
  if (errName === 'SyntaxError' || (!parsed.status && lowerMsg.includes('json'))) {
    return new GeminiServiceError({
      code: 'INVALID_JSON',
      status: 502,
      model,
      retryable: false,
      message:
        'Kết quả Gemini AI trả về không đúng cấu trúc JSON yêu cầu. Vui lòng bấm tạo lại đề.',
    });
  }

  // Specific API key invalid (Google often returns HTTP 400 with reason API_KEY_INVALID)
  if (
    parsed.apiReason === 'API_KEY_INVALID' ||
    lowerMsg.includes('api key not valid') ||
    lowerMsg.includes('invalid api key') ||
    lowerMsg.includes('api_key_invalid')
  ) {
    const invalidModelHint = hasInvalidModelEnv()
      ? ' Lưu ý: biến GEMINI_MODEL hiện không phải tên model hợp lệ (có thể bị dán nhầm khóa API).'
      : '';
    return new GeminiServiceError({
      code: 'API_KEY_INVALID',
      status: 400,
      upstreamStatus: parsed.status || 400,
      model,
      retryable: false,
      message:
        `Khóa GEMINI_API_KEY chưa hợp lệ (HTTP 400 – API_KEY_INVALID). Vui lòng kiểm tra lại và cập nhật biến môi trường GEMINI_API_KEY trên Netlify hoặc Settings > Secrets.${invalidModelHint}`,
    });
  }

  if (parsed.status === 400 || parsed.apiStatus === 'INVALID_ARGUMENT') {
    return new GeminiServiceError({
      code: 'INVALID_ARGUMENT',
      status: 400,
      upstreamStatus: 400,
      model,
      retryable: false,
      message: `Yêu cầu gửi tới Gemini API chưa hợp lệ (HTTP 400): ${
        parsed.message || 'Vui lòng kiểm tra dữ liệu đầu vào trên biểu mẫu.'
      }`,
    });
  }

  if (parsed.status === 401 || parsed.apiStatus === 'UNAUTHENTICATED') {
    return new GeminiServiceError({
      code: 'UNAUTHORIZED',
      status: 401,
      upstreamStatus: 401,
      model,
      retryable: false,
      message:
        'Lỗi xác thực Gemini API (HTTP 401). Vui lòng kiểm tra biến môi trường GEMINI_API_KEY trên Netlify hoặc Settings > Secrets.',
    });
  }

  if (parsed.status === 403 || parsed.apiStatus === 'PERMISSION_DENIED') {
    const cleanDetail = parsed.message ? redactSecrets(parsed.message).slice(0, 220) : '';
    const detailSuffix = cleanDetail ? ` Chi tiết từ Google: ${cleanDetail}` : '';
    return new GeminiServiceError({
      code: 'PERMISSION_DENIED',
      status: 403,
      upstreamStatus: 403,
      upstreamReason: parsed.apiReason || undefined,
      upstreamApiStatus: parsed.apiStatus || 'PERMISSION_DENIED',
      upstreamDetail: cleanDetail || undefined,
      model,
      retryable: false,
      message:
        `API key hoặc dự án Google Cloud chưa có quyền truy cập model/endpoint Gemini "${model}" (HTTP 403 – PERMISSION_DENIED). Vui lòng kiểm tra quyền truy cập của GEMINI_API_KEY trên Netlify hoặc Settings > Secrets.${detailSuffix}`,
    });
  }

  if (parsed.status === 404 || parsed.apiStatus === 'NOT_FOUND') {
    const cleanDetail = parsed.message ? redactSecrets(parsed.message).slice(0, 220) : '';
    return new GeminiServiceError({
      code: 'MODEL_NOT_FOUND',
      status: 404,
      upstreamStatus: 404,
      upstreamReason: parsed.apiReason || undefined,
      upstreamApiStatus: parsed.apiStatus || 'NOT_FOUND',
      upstreamDetail: cleanDetail || undefined,
      model,
      retryable: false,
      message: `Model Gemini "${model}" không khả dụng với API Key hiện tại (HTTP 404 – MODEL_NOT_FOUND). Vui lòng kiểm tra danh sách model hỗ trợ hoặc cập nhật biến GEMINI_MODEL.`,
    });
  }

  if (parsed.status === 429 || parsed.apiStatus === 'RESOURCE_EXHAUSTED') {
    return new GeminiServiceError({
      code: 'RATE_LIMITED',
      status: 429,
      upstreamStatus: 429,
      model,
      retryable: false, // Do NOT repeatedly retry quota exhaustion
      message:
        'Đã vượt hạn mức sử dụng Gemini API (HTTP 429 – RESOURCE_EXHAUSTED). Vui lòng chờ một lúc hoặc kiểm tra gói/hạn mức của GEMINI_API_KEY.',
    });
  }

  if (parsed.status === 503 || parsed.apiStatus === 'UNAVAILABLE' || lowerMsg.includes('high demand')) {
    return new GeminiServiceError({
      code: 'SERVICE_UNAVAILABLE',
      status: 503,
      upstreamStatus: 503,
      model,
      retryable: true,
      message: `Dịch vụ Gemini AI (model ${model}) đang tạm quá tải (HTTP 503). Vui lòng thử lại sau vài giây.`,
    });
  }

  if (parsed.status >= 500) {
    return new GeminiServiceError({
      code: 'SERVER_ERROR',
      status: parsed.status,
      upstreamStatus: parsed.status,
      model,
      retryable: true,
      message: `Máy chủ Gemini AI gặp sự cố tạm thời (HTTP ${parsed.status}). Vui lòng thử lại sau giây lát.`,
    });
  }

  return new GeminiServiceError({
    code: 'UNKNOWN_ERROR',
    status: 500,
    upstreamStatus: parsed.status || undefined,
    model,
    retryable: false,
    message: parsed.message || 'Đã xảy ra lỗi không xác định khi gọi Gemini AI.',
  });
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`Gemini request timed out after ${timeoutMs}ms`);
          err.name = 'AbortError';
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function executeWithRetry<T>(
  operationName: string,
  model: string,
  fn: () => Promise<T>,
  options?: { timeoutMs?: number; maxRetries?: number }
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options?.maxRetries ?? MAX_TRANSIENT_RETRIES;

  // Light rate-limit spacing to prevent burst calls
  const now = Date.now();
  const waitMs = Math.max(0, MIN_REQUEST_GAP_MS - (now - lastRequestAt));
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }
  lastRequestAt = Date.now();

  let lastClassified: GeminiServiceError | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (err) {
      const classified = classifyGeminiError(err, model);
      lastClassified = classified;
      console.error(
        `[Gemini] ${operationName} failed (attempt ${attempt + 1}/${maxRetries + 1}, model=${model}, code=${classified.code}, status=${classified.status}, upstreamStatus=${classified.upstreamStatus ?? 'n/a'}, apiStatus=${classified.upstreamApiStatus ?? 'n/a'}, apiReason=${classified.upstreamReason ?? 'n/a'}): ${redactSecrets(classified.upstreamDetail || classified.message)}`
      );

      // Only retry transient server/network errors with bounded backoff; never retry invalid key or quota errors
      if (!classified.retryable || attempt === maxRetries) {
        throw classified;
      }
      const backoffMs = 1000 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw (
    lastClassified ||
    new GeminiServiceError({
      code: 'UNKNOWN_ERROR',
      status: 500,
      model,
      message: 'Yêu cầu Gemini AI thất bại.',
    })
  );
}

async function deduplicateInFlight<T>(fingerprint: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlightFingerprints.get(fingerprint);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = fn().finally(() => {
    inFlightFingerprints.delete(fingerprint);
  });
  inFlightFingerprints.set(fingerprint, promise);
  return promise;
}

export function extractJsonFromText<T>(raw: string | undefined): T {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    throw new GeminiServiceError({
      code: 'INVALID_JSON',
      status: 502,
      message: 'Gemini AI trả về nội dung rỗng thay vì JSON hợp lệ.',
    });
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = (fenceMatch ? fenceMatch[1] : trimmed).trim();

  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Fallback: locate outer JSON array or object
    const objMatch = candidate.match(/([\{\[][\s\S]*[\}\]])/);
    if (objMatch) {
      try {
        return JSON.parse(objMatch[1]) as T;
      } catch {
        // fall through to throw INVALID_JSON
      }
    }
    throw new GeminiServiceError({
      code: 'INVALID_JSON',
      status: 502,
      message: 'Kết quả Gemini AI trả về không đúng cấu trúc JSON hợp lệ. Vui lòng thử tạo lại đề.',
    });
  }
}

export function getGeminiStatus() {
  const configured = isApiKeyConfigured();
  const validExplicit = isModelExplicitlyConfigured()
    ? normalizeModelName(process.env.GEMINI_MODEL || '')
    : null;
  return {
    configured,
    model: getConfiguredModel(),
    modelSource: validExplicit
      ? 'env'
      : discoveredFreeModel
      ? 'models_api'
      : 'default',
    explicitModel: validExplicit,
    defaultModel: DEFAULT_GEMINI_MODEL,
    invalidModelEnvIgnored: hasInvalidModelEnv(),
  };
}

export interface GeminiConnectionTestResult {
  ok: boolean;
  configured: boolean;
  model: string;
  modelSource: 'env' | 'models_api' | 'default';
  latencyMs: number;
  responsePreview?: string;
  availableFreeModels: string[];
  errorCode?: GeminiErrorCode;
  errorStatus?: number;
  error?: string;
  checkedAt: string;
}

/**
 * Queries the live Gemini Models API and returns eligible non-deprecated, non-paid-only
 * text models supporting generateContent, sorted by PREFERRED_FREE_MODELS priority.
 */
export async function discoverAvailableFlashModels(
  ai: GoogleGenAI,
  timeoutMs = CONNECTION_TEST_TIMEOUT_MS
): Promise<string[]> {
  if (discoveredModelsList.length > 0 && Date.now() - discoveredAt < MODEL_CACHE_TTL_MS) {
    return discoveredModelsList;
  }

  if (isVertexExpressKey()) {
    // Vertex AI Express Mode serves published Gemini Flash models directly via aiplatform.googleapis.com
    // without requiring a separate project-scoped models.list call.
    discoveredModelsList = [...VERTEX_EXPRESS_PREFERRED_MODELS];
    discoveredAt = Date.now();
    return discoveredModelsList;
  }

  const listPager = await withTimeout(ai.models.list({ config: { pageSize: 100 } }), timeoutMs);
  const eligible: string[] = [];
  for await (const m of listPager) {
    if (!m?.name) continue;
    const clean = normalizeModelName(m.name);
    if (!isEligibleFallbackTextModel(clean)) continue;
    if (Array.isArray(m.supportedActions) && !m.supportedActions.includes('generateContent')) {
      continue;
    }
    eligible.push(clean);
    if (eligible.length >= 120) break;
  }

  const eligibleSet = new Set(eligible);
  const ordered: string[] = [];

  for (const pref of PREFERRED_FREE_MODELS) {
    if (eligibleSet.has(pref)) {
      ordered.push(pref);
    }
  }
  // Include any other non-deprecated Flash models returned by the key
  for (const name of eligible) {
    if (/flash|helium|hydrogen/i.test(name) && !ordered.includes(name)) {
      ordered.push(name);
    }
  }
  // Include remaining eligible Gemini text models if no flash matched
  for (const name of eligible) {
    if (!ordered.includes(name)) {
      ordered.push(name);
    }
  }

  discoveredModelsList = ordered;
  discoveredAt = Date.now();
  return ordered;
}

function isModelOrSurfaceFallbackError(err: GeminiServiceError): boolean {
  // Fall back to v1beta generateContent or another accessible Flash model when a model/surface
  // returns 404 (not found) or 403 (model/surface permission denied), but NEVER mask API_KEY_INVALID or 429.
  return (
    err.code === 'MODEL_NOT_FOUND' ||
    err.code === 'NOT_FOUND' ||
    err.code === 'PERMISSION_DENIED' ||
    err.status === 404 ||
    err.status === 403
  );
}

function shouldUseDirectGenerateContent(model: string): boolean {
  if (isVertexExpressKey()) return true;
  // gemini-2.5-* models use the standard v1beta generateContent endpoint verified on external API keys
  return /^gemini-2\.5-/i.test(model);
}

/**
 * Only gemini-helium and gemini-3.5-flash-lite support thinking_level: 'minimal'.
 * Gemini 4 / other Gemini 3 models accept 'low' | 'medium' | 'high'; Gemini 2.5 models omit thinking_level.
 */
function buildThinkingGenerationConfig(
  model: string,
  requested?: 'minimal' | 'low' | 'medium' | 'high'
): { thinking_level: 'minimal' | 'low' | 'medium' | 'high' } | undefined {
  const lower = model.toLowerCase();
  if (lower.startsWith('gemini-2.5')) {
    return undefined;
  }
  const supportsMinimal =
    lower === 'gemini-helium' || lower.startsWith('gemini-3.5-flash-lite');
  if (requested === 'minimal') {
    return { thinking_level: supportsMinimal ? 'minimal' : 'low' };
  }
  if (requested) {
    return { thinking_level: requested };
  }
  return { thinking_level: supportsMinimal ? 'minimal' : 'low' };
}

async function runStructuredAttempt(
  ai: GoogleGenAI,
  v1betaAi: GoogleGenAI,
  model: string,
  params: GeminiStructuredCallParams
): Promise<string> {
  const effectiveTimeoutMs = Math.min(
    params.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    IS_SERVERLESS_RUNTIME ? 24_000 : 60_000
  );

  // Direct v1beta generateContent for gemini-2.5-* and Vertex Express keys (identical to verified PowerShell call)
  if (shouldUseDirectGenerateContent(model)) {
    const genRes = await executeWithRetry(
      `${params.operationName}:v1betaGenerateContent`,
      model,
      () =>
        v1betaAi.models.generateContent({
          model,
          contents: params.input,
          config: {
            systemInstruction: params.systemInstruction,
            responseMimeType: 'application/json',
            responseJsonSchema: params.schema,
          },
        }),
      { timeoutMs: effectiveTimeoutMs, maxRetries: 1 }
    );
    return genRes.text || '';
  }

  const generationConfig = buildThinkingGenerationConfig(model, params.thinkingLevel);
  try {
    const interaction = await executeWithRetry(
      params.operationName,
      model,
      () =>
        ai.interactions.create({
          model,
          input: params.input,
          system_instruction: params.systemInstruction,
          store: false,
          ...(generationConfig ? { generation_config: generationConfig } : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: params.schema,
          },
        }),
      { timeoutMs: effectiveTimeoutMs }
    );
    return interaction.output_text || '';
  } catch (err) {
    const classified = classifyGeminiError(err, model);
    // If Interactions API returns 404 or 403 on an external key, try v1beta generateContent before switching models.
    if (isModelOrSurfaceFallbackError(classified)) {
      const genRes = await executeWithRetry(
        `${params.operationName}:v1betaGenerateContent`,
        model,
        () =>
          v1betaAi.models.generateContent({
            model,
            contents: params.input,
            config: {
              systemInstruction: params.systemInstruction,
              responseMimeType: 'application/json',
              responseJsonSchema: params.schema,
            },
          }),
        { timeoutMs: effectiveTimeoutMs, maxRetries: 1 }
      );
      return genRes.text || '';
    }
    throw classified;
  }
}

async function runPlainTextAttempt(
  ai: GoogleGenAI,
  v1betaAi: GoogleGenAI,
  model: string,
  params: {
    operationName: string;
    input: string;
    systemInstruction: string;
    thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
    timeoutMs?: number;
  }
): Promise<string> {
  const effectiveTimeoutMs = Math.min(
    params.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    IS_SERVERLESS_RUNTIME ? 24_000 : 60_000
  );

  if (shouldUseDirectGenerateContent(model)) {
    const genRes = await executeWithRetry(
      `${params.operationName}:v1betaGenerateContent`,
      model,
      () =>
        v1betaAi.models.generateContent({
          model,
          contents: params.input,
          config: {
            systemInstruction: params.systemInstruction,
          },
        }),
      { timeoutMs: effectiveTimeoutMs, maxRetries: 1 }
    );
    return (genRes.text || '').trim();
  }

  const generationConfig = buildThinkingGenerationConfig(model, params.thinkingLevel);
  try {
    const interaction = await executeWithRetry(
      params.operationName,
      model,
      () =>
        ai.interactions.create({
          model,
          input: params.input,
          system_instruction: params.systemInstruction,
          store: false,
          ...(generationConfig ? { generation_config: generationConfig } : {}),
        }),
      { timeoutMs: effectiveTimeoutMs }
    );
    return (interaction.output_text || '').trim();
  } catch (err) {
    const classified = classifyGeminiError(err, model);
    if (isModelOrSurfaceFallbackError(classified)) {
      const genRes = await executeWithRetry(
        `${params.operationName}:v1betaGenerateContent`,
        model,
        () =>
          v1betaAi.models.generateContent({
            model,
            contents: params.input,
            config: {
              systemInstruction: params.systemInstruction,
            },
          }),
        { timeoutMs: effectiveTimeoutMs, maxRetries: 1 }
      );
      return (genRes.text || '').trim();
    }
    throw classified;
  }
}

/**
 * Performs a real Gemini Models API query and a minimal real text generation probe.
 * Never returns a fake success state and never leaks GEMINI_API_KEY.
 */
export async function testGeminiConnection(): Promise<GeminiConnectionTestResult> {
  const checkedAt = new Date().toISOString();
  const startedAt = Date.now();
  const initialModel = getConfiguredModel();
  const configured = isApiKeyConfigured();

  if (!configured) {
    return {
      ok: false,
      configured: false,
      model: initialModel,
      modelSource: isModelExplicitlyConfigured() ? 'env' : 'default',
      latencyMs: Date.now() - startedAt,
      availableFreeModels: [],
      errorCode: 'MISSING_API_KEY',
      errorStatus: 503,
      error:
        'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thêm API key hợp lệ trong Settings > Secrets hoặc biến môi trường Netlify.',
      checkedAt,
    };
  }

  let ai: GoogleGenAI;
  let v1betaAi: GoogleGenAI;
  try {
    const clients = ensureClientsInitialized();
    ai = clients.ai;
    v1betaAi = clients.v1betaAi;
  } catch (err) {
    const classified = classifyGeminiError(err, initialModel);
    return {
      ok: false,
      configured: false,
      model: initialModel,
      modelSource: isModelExplicitlyConfigured() ? 'env' : 'default',
      latencyMs: Date.now() - startedAt,
      availableFreeModels: [],
      errorCode: classified.code,
      errorStatus: classified.status,
      error: classified.message,
      checkedAt,
    };
  }

  // Step 1: Query real Gemini Models API (v1beta) to discover accessible models
  let availableFreeModels: string[] = [];
  let modelToTest = initialModel;
  let modelSource: 'env' | 'models_api' | 'default' = isModelExplicitlyConfigured()
    ? 'env'
    : 'default';

  try {
    // Force fresh discovery during explicit connection test
    discoveredModelsList = [];
    availableFreeModels = await discoverAvailableFlashModels(v1betaAi, CONNECTION_TEST_TIMEOUT_MS);

    if (!isModelExplicitlyConfigured() && availableFreeModels.length > 0) {
      modelToTest = availableFreeModels[0];
      discoveredFreeModel = modelToTest;
      discoveredAt = Date.now();
      modelSource = 'models_api';
    }
  } catch (err) {
    const classified = classifyGeminiError(err, initialModel);
    // If models.list itself fails with 403/404 on a restricted key, still try direct probe on gemini-2.5-flash!
    if (!isModelOrSurfaceFallbackError(classified)) {
      return {
        ok: false,
        configured: true,
        model: initialModel,
        modelSource,
        latencyMs: Date.now() - startedAt,
        availableFreeModels: [],
        errorCode: classified.code,
        errorStatus: classified.status,
        error: classified.message,
        checkedAt,
      };
    }
    availableFreeModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  }

  // Step 2: Send a minimal real request, falling back across accessible models on 404/403
  const candidatesToTry = isModelExplicitlyConfigured()
    ? [modelToTest]
    : Array.from(
        new Set([modelToTest, 'gemini-2.5-flash', ...availableFreeModels.filter((m) => m !== modelToTest)])
      ).slice(0, 4);

  let lastClassified: GeminiServiceError | null = null;
  for (const candidate of candidatesToTry) {
    try {
      const preview = (
        await runPlainTextAttempt(ai, v1betaAi, candidate, {
          operationName: 'test-connection',
          input: 'Trả lời ngắn gọn đúng 1 từ: OK',
          systemInstruction: 'Chỉ trả lời đúng 1 từ OK.',
          thinkingLevel: candidate === 'gemini-helium' ? 'minimal' : 'low',
          timeoutMs: CONNECTION_TEST_TIMEOUT_MS,
        })
      ).slice(0, 60);

      if (!preview) {
        throw new GeminiServiceError({
          code: 'UNKNOWN_ERROR',
          status: 502,
          model: candidate,
          message: 'Gemini API phản hồi nhưng không có nội dung văn bản trả về.',
        });
      }

      if (!isModelExplicitlyConfigured()) {
        discoveredFreeModel = candidate;
        discoveredAt = Date.now();
      }

      return {
        ok: true,
        configured: true,
        model: candidate,
        modelSource,
        latencyMs: Date.now() - startedAt,
        responsePreview: preview,
        availableFreeModels: availableFreeModels.slice(0, 12),
        checkedAt,
      };
    } catch (err) {
      const classified = classifyGeminiError(err, candidate);
      lastClassified = classified;
      if (!isModelOrSurfaceFallbackError(classified)) {
        break;
      }
    }
  }

  const finalErr =
    lastClassified ||
    new GeminiServiceError({
      code: 'MODEL_NOT_FOUND',
      status: 404,
      model: modelToTest,
      message: `Không tìm thấy model Gemini khả dụng với API Key hiện tại (HTTP 404).`,
    });

  return {
    ok: false,
    configured: true,
    model: finalErr.model,
    modelSource,
    latencyMs: Date.now() - startedAt,
    availableFreeModels: availableFreeModels.slice(0, 12),
    errorCode: finalErr.code,
    errorStatus: finalErr.status,
    error: finalErr.message,
    checkedAt,
  };
}

export interface GeminiStructuredCallParams {
  operationName: string;
  input: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  timeoutMs?: number;
  fingerprint?: string;
}

async function resolveFallbackCandidates(
  v1betaAi: GoogleGenAI,
  initialModel: string
): Promise<string[]> {
  const ordered: string[] = [];
  if (initialModel !== 'gemini-2.5-flash') {
    ordered.push('gemini-2.5-flash');
  }
  try {
    const available = await discoverAvailableFlashModels(v1betaAi, CONNECTION_TEST_TIMEOUT_MS);
    for (const m of available) {
      if (m !== initialModel && !ordered.includes(m)) {
        ordered.push(m);
      }
    }
  } catch {
    // If models.list fails, keep gemini-2.5-flash & gemini-2.5-flash-lite as direct fallback probes
    for (const fallback of ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite']) {
      if (fallback !== initialModel && !ordered.includes(fallback)) {
        ordered.push(fallback);
      }
    }
  }
  return ordered.slice(0, 3);
}

export async function generateStructuredJson<T>(
  params: GeminiStructuredCallParams
): Promise<{ data: T; model: string; latencyMs: number }> {
  const initialModel = getConfiguredModel();
  const run = async () => {
    const { ai, v1betaAi } = ensureClientsInitialized();
    const startedAt = Date.now();

    const tryWithModel = async (model: string) => {
      const text = await runStructuredAttempt(ai, v1betaAi, model, params);
      const data = extractJsonFromText<T>(text);
      const latencyMs = Date.now() - startedAt;
      console.log(`[Gemini] ${params.operationName} ok in ${latencyMs}ms (model=${model})`);
      return { data, model, latencyMs };
    };

    try {
      return await tryWithModel(initialModel);
    } catch (err) {
      const classified = classifyGeminiError(err, initialModel);
      if (!isModelOrSurfaceFallbackError(classified)) {
        throw classified;
      }

      // Automatic recovery when initial model returns 404 or 403 (e.g. model alias restricted on external key)
      const fallbackCandidates = await resolveFallbackCandidates(v1betaAi, initialModel);
      if (fallbackCandidates.length === 0) {
        throw classified;
      }

      let lastErr: GeminiServiceError = classified;
      for (const fallbackModel of fallbackCandidates) {
        try {
          const result = await tryWithModel(fallbackModel);
          if (!isModelExplicitlyConfigured()) {
            discoveredFreeModel = fallbackModel;
            discoveredAt = Date.now();
          }
          return result;
        } catch (fbErr) {
          const fbClassified = classifyGeminiError(fbErr, fallbackModel);
          lastErr = fbClassified;
          if (!isModelOrSurfaceFallbackError(fbClassified)) {
            throw fbClassified;
          }
        }
      }
      throw lastErr;
    }
  };

  if (params.fingerprint) {
    return deduplicateInFlight(params.fingerprint, run);
  }
  return run();
}

export async function generatePlainText(params: {
  operationName: string;
  input: string;
  systemInstruction: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  timeoutMs?: number;
}): Promise<{ text: string; model: string; latencyMs: number }> {
  const initialModel = getConfiguredModel();
  const { ai, v1betaAi } = ensureClientsInitialized();
  const startedAt = Date.now();

  const tryWithModel = async (model: string) => {
    const text = await runPlainTextAttempt(ai, v1betaAi, model, params);
    const latencyMs = Date.now() - startedAt;
    console.log(`[Gemini] ${params.operationName} ok in ${latencyMs}ms (model=${model})`);
    return { text, model, latencyMs };
  };

  try {
    return await tryWithModel(initialModel);
  } catch (err) {
    const classified = classifyGeminiError(err, initialModel);
    if (!isModelOrSurfaceFallbackError(classified)) {
      throw classified;
    }

    const fallbackCandidates = await resolveFallbackCandidates(v1betaAi, initialModel);
    if (fallbackCandidates.length === 0) {
      throw classified;
    }

    let lastErr: GeminiServiceError = classified;
    for (const fallbackModel of fallbackCandidates) {
      try {
        const result = await tryWithModel(fallbackModel);
        if (!isModelExplicitlyConfigured()) {
          discoveredFreeModel = fallbackModel;
          discoveredAt = Date.now();
        }
        return result;
      } catch (fbErr) {
        const fbClassified = classifyGeminiError(fbErr, fallbackModel);
        lastErr = fbClassified;
        if (!isModelOrSurfaceFallbackError(fbClassified)) {
          throw fbClassified;
        }
      }
    }
    throw lastErr;
  }
}

// ----- Shared Normalization & Validation Helpers -----

export function normalizeChoiceAnswerIndex(ans: unknown): string {
  const s = String(ans ?? '0').trim().toUpperCase();
  if (s === 'A' || s === '0') return '0';
  if (s === 'B' || s === '1') return '1';
  if (s === 'C' || s === '2') return '2';
  if (s === 'D' || s === '3') return '3';
  const letterIdx = s.charCodeAt(0) - 65;
  if (letterIdx >= 0 && letterIdx <= 3) return String(letterIdx);
  return '0';
}

export function cleanOptionPrefix(opt: string): string {
  return opt.replace(/^[A-Da-d][.)\]:\s]+/, '').trim() || opt.trim();
}

export function normalizeCognitiveAndDifficulty(rawLevel: unknown): {
  cognitiveLevel: CognitiveLevel;
  difficulty: DifficultyLevel;
} {
  const levelStr = String(rawLevel || '').trim();
  const validLevels: CognitiveLevel[] = ['Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao'];
  let cognitiveLevel: CognitiveLevel = 'Thông hiểu';

  if (validLevels.includes(levelStr as CognitiveLevel)) {
    cognitiveLevel = levelStr as CognitiveLevel;
  } else if (levelStr === 'Dễ') {
    cognitiveLevel = 'Nhận biết';
  } else if (levelStr === 'Khó') {
    cognitiveLevel = 'Vận dụng';
  }

  let difficulty: DifficultyLevel = 'Trung bình';
  if (cognitiveLevel === 'Nhận biết') difficulty = 'Dễ';
  else if (cognitiveLevel === 'Vận dụng' || cognitiveLevel === 'Vận dụng cao') difficulty = 'Khó';

  return { cognitiveLevel, difficulty };
}

export function distributePointsToTotal(
  items: Array<{ type: string }>,
  maxScore: number
): number[] {
  const safeMax = Number(maxScore) > 0 ? Number(maxScore) : 10;
  if (items.length === 0) return [];

  const isObj = (t: string) => t !== 'essay';
  const objCount = items.filter((i) => isObj(i.type)).length;
  const essCount = items.length - objCount;

  // Compute balanced points that sum strictly to safeMax
  let rawPoints: number[] = [];
  if (objCount === 0 || essCount === 0) {
    const base = Math.floor((safeMax / items.length) * 100) / 100;
    rawPoints = items.map(() => base);
  } else {
    let totalObj = Math.min(safeMax * 0.5, objCount * 0.5);
    if (safeMax <= 10 && objCount >= 4 && essCount >= 1) {
      totalObj = Number((safeMax * 0.5).toFixed(2));
    }
    const perObj = Math.floor((totalObj / objCount) * 100) / 100;
    const totalEss = Math.max(0, safeMax - perObj * objCount);
    const perEss = Math.floor((totalEss / essCount) * 100) / 100;
    rawPoints = items.map((i) => (isObj(i.type) ? perObj : perEss));
  }

  const currentSum = rawPoints.reduce((s, p) => s + p, 0);
  const diff = Number((safeMax - currentSum).toFixed(2));
  if (Math.abs(diff) > 0 && rawPoints.length > 0) {
    rawPoints[rawPoints.length - 1] = Number(
      Math.max(0.1, rawPoints[rawPoints.length - 1] + diff).toFixed(2)
    );
  }
  return rawPoints;
}
