import http from 'node:http';
import type net from 'node:net';
import { PassThrough } from 'node:stream';
import express from 'express';
import { createAssignmentsRouter } from '../../server/assignmentsRouter';
import {
  loadAssignmentsDb,
  verifySessionToken,
  type ServerUserRecord,
} from '../../server/assignmentsDb';
import {
  formatGeminiErrorResponse,
  generateQuizStudentFeedbackText,
  handleGeminiStatus,
  handleGeminiTestConnection,
  handleGenerateQuestions,
  handleGenerateTopicQuestions,
  handleHealth,
  handleLessonPlan,
  handleSuggestComment,
  handleQuizAiGenerate,
  handleQuizAiGradeEssay,
} from '../../server/geminiHandlers';

let assignmentsExpressApp: express.Express | null = null;

function getAssignmentsExpressApp(): express.Express {
  if (!assignmentsExpressApp) {
    const app = express();
    app.disable('x-powered-by');
    app.use(express.json({ limit: '4mb' }));
    app.use('/api', createAssignmentsRouter());
    assignmentsExpressApp = app;
  }
  return assignmentsExpressApp;
}

function isAllowedCorsOrigin(req: Request, origin: string): boolean {
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }
  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
    return false;
  }

  // Allow local development origins
  if (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1') {
    return true;
  }

  // Allow same-origin requests matching the current request host
  const reqHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (reqHost && parsedOrigin.host.toLowerCase() === reqHost) {
    return true;
  }

  // Allow configured Netlify / AI Studio deployment origins
  const configuredOrigins = [
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.DEPLOY_URL,
    process.env.APP_URL,
  ];
  for (const candidate of configuredOrigins) {
    if (!candidate) continue;
    try {
      if (new URL(candidate).origin === parsedOrigin.origin) {
        return true;
      }
    } catch {
      // ignore invalid env URL
    }
  }
  return false;
}

function getBaseSecurityAndCorsHeaders(
  req: Request,
  includeJsonContentType = true
): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json; charset=utf-8';
  }
  if (origin && isAllowedCorsOrigin(req, origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] =
      'Content-Type, Authorization, X-File-Name, X-File-Mime';
  }
  return headers;
}

function jsonResponse(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: getBaseSecurityAndCorsHeaders(req, true),
  });
}

function normalizeApiPath(rawUrl: string): { route: string; search: string } {
  const parsed = new URL(rawUrl, 'http://localhost');
  const stripped = parsed.pathname
    .replace(/^\/\.netlify\/functions\/api(?=\/|$)/i, '')
    .replace(/^\/api(?=\/|$)/i, '');
  const clean = stripped.replace(/\/+$/, '');
  return {
    route: clean || '/',
    search: parsed.search || '',
  };
}

async function parseJsonBody(
  req: Request
): Promise<{ ok: true; data: unknown } | { ok: false }> {
  const raw = await req.text();
  if (!raw.trim()) return { ok: true, data: {} };
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

function extractAuthUser(req: Request): ServerUserRecord | null {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const db = loadAssignmentsDb();
  return verifySessionToken(token, db.users);
}

/**
 * Dispatches a Web Standard Request (Netlify Functions v2) directly into the shared Express
 * Assignments router so every /api/auth/session and /api/assignments/* route executes with
 * identical RBAC, validation, binary file streaming, and Word/ZIP export behavior.
 */
async function dispatchToExpress(
  req: Request,
  expressUrl: string
): Promise<Response> {
  const app = getAssignmentsExpressApp();
  const method = req.method.toUpperCase();
  const bodyBuffer =
    method === 'GET' || method === 'HEAD'
      ? Buffer.alloc(0)
      : Buffer.from(await req.arrayBuffer());

  return new Promise<Response>((resolve, reject) => {
    const fakeSocket = new PassThrough() as unknown as net.Socket & {
      remoteAddress?: string;
      encrypted?: boolean;
    };
    fakeSocket.remoteAddress = '127.0.0.1';
    fakeSocket.encrypted = true;

    const nodeReq = new http.IncomingMessage(fakeSocket);
    nodeReq.method = method;
    nodeReq.url = expressUrl;
    nodeReq.httpVersion = '1.1';
    nodeReq.httpVersionMajor = 1;
    nodeReq.httpVersionMinor = 1;

    const headersObj: http.IncomingHttpHeaders = {};
    req.headers.forEach((value, key) => {
      headersObj[key.toLowerCase()] = value;
    });
    if (bodyBuffer.length > 0 && !headersObj['content-length']) {
      headersObj['content-length'] = String(bodyBuffer.length);
    }
    nodeReq.headers = headersObj;

    // Feed request body stream asynchronously on next tick so Express middleware listeners attach first
    process.nextTick(() => {
      if (bodyBuffer.length > 0) {
        nodeReq.push(bodyBuffer);
      }
      nodeReq.push(null);
    });

    const nodeRes = new http.ServerResponse(nodeReq);
    const chunks: Buffer[] = [];
    let resolved = false;

    const toBuffer = (
      chunk: unknown,
      encoding?: BufferEncoding
    ): Buffer | null => {
      if (chunk === null || chunk === undefined) return null;
      if (Buffer.isBuffer(chunk)) return chunk;
      if (chunk instanceof Uint8Array) return Buffer.from(chunk);
      return Buffer.from(String(chunk), encoding || 'utf8');
    };

    const origWriteHead = nodeRes.writeHead.bind(nodeRes);
    nodeRes.writeHead = ((
      statusCode: number,
      statusMessageOrHeaders?: string | http.OutgoingHttpHeaders | http.OutgoingHttpHeader[],
      maybeHeaders?: http.OutgoingHttpHeaders | http.OutgoingHttpHeader[]
    ) => {
      nodeRes.statusCode = statusCode;
      const hdrs =
        typeof statusMessageOrHeaders === 'string'
          ? maybeHeaders
          : statusMessageOrHeaders;
      if (hdrs && !Array.isArray(hdrs)) {
        for (const [k, v] of Object.entries(hdrs)) {
          if (v !== undefined) {
            nodeRes.setHeader(k, v);
          }
        }
      }
      return origWriteHead(statusCode);
    }) as typeof nodeRes.writeHead;

    nodeRes.write = ((
      chunk: unknown,
      encodingOrCb?: BufferEncoding | ((error: Error | null | undefined) => void),
      cb?: (error: Error | null | undefined) => void
    ) => {
      const enc = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      const done = typeof encodingOrCb === 'function' ? encodingOrCb : cb;
      const buf = toBuffer(chunk, enc);
      if (buf && buf.length > 0) {
        chunks.push(buf);
      }
      if (done) done(null);
      return true;
    }) as typeof nodeRes.write;

    nodeRes.end = ((
      chunkOrCb?: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void
    ) => {
      let chunk: unknown = undefined;
      let enc: BufferEncoding | undefined = undefined;
      let done: (() => void) | undefined = undefined;

      if (typeof chunkOrCb === 'function') {
        done = chunkOrCb as () => void;
      } else {
        chunk = chunkOrCb;
        if (typeof encodingOrCb === 'function') {
          done = encodingOrCb;
        } else {
          enc = encodingOrCb;
          done = cb;
        }
      }

      const buf = toBuffer(chunk, enc);
      if (buf && buf.length > 0) {
        chunks.push(buf);
      }

      if (!resolved) {
        resolved = true;
        const outHeaders = new Headers();
        const rawHeaders = nodeRes.getHeaders();
        for (const [key, val] of Object.entries(rawHeaders)) {
          if (val === undefined) continue;
          if (Array.isArray(val)) {
            for (const item of val) {
              outHeaders.append(key, String(item));
            }
          } else {
            outHeaders.set(key, String(val));
          }
        }

        // Apply trusted CORS & baseline security headers without overriding Express's Content-Type
        const corsHeaders = getBaseSecurityAndCorsHeaders(req, false);
        for (const [k, v] of Object.entries(corsHeaders)) {
          if (!outHeaders.has(k)) {
            outHeaders.set(k, v);
          }
        }

        const finalBuffer = Buffer.concat(chunks);
        const status = nodeRes.statusCode || 200;
        const responseBody =
          status === 204 || status === 304 || method === 'HEAD'
            ? null
            : new Uint8Array(finalBuffer);

        resolve(
          new Response(responseBody, {
            status,
            headers: outHeaders,
          })
        );
      }

      nodeRes.emit('finish');
      if (done) done();
      return nodeRes;
    }) as typeof nodeRes.end;

    const expressHandler = app as unknown as (
      req: http.IncomingMessage,
      res: http.ServerResponse,
      next: (err?: unknown) => void
    ) => void;
    expressHandler(nodeReq, nodeRes, (err?: unknown) => {
      if (resolved) return;
      resolved = true;
      if (err) {
        console.error('[NetlifyAPI] Express dispatch error:', err);
        resolve(
          jsonResponse(req, 500, {
            error: 'Lỗi xử lý yêu cầu trên máy chủ Netlify Functions.',
            code: 'SERVER_ERROR',
          })
        );
        return;
      }
      resolve(
        jsonResponse(req, 404, {
          error: `API endpoint "${expressUrl}" không tồn tại trên Netlify Functions (HTTP 404 – ENDPOINT_NOT_FOUND).`,
          code: 'ENDPOINT_NOT_FOUND',
          path: expressUrl,
        })
      );
    });
  });
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: getBaseSecurityAndCorsHeaders(req, false),
    });
  }

  const { route, search } = normalizeApiPath(req.url);
  const method = req.method.toUpperCase();

  // GET /api/health
  if (method === 'GET' && route === '/health') {
    const res = handleHealth();
    return jsonResponse(req, res.status, res.body);
  }

  // GET /api/gemini/status
  if (method === 'GET' && route === '/gemini/status') {
    const res = handleGeminiStatus();
    return jsonResponse(req, res.status, res.body);
  }

  // Delegate /api/auth/session and all /api/assignments* routes to the real Express Assignments Router
  if (
    route === '/auth/session' ||
    route === '/assignments' ||
    route.startsWith('/assignments/')
  ) {
    const expressUrl = `/api${route}${search}`;
    return dispatchToExpress(req, expressUrl);
  }

  // POST /api/gemini/test-connection (Admin-only)
  if (method === 'POST' && route === '/gemini/test-connection') {
    const authUser = extractAuthUser(req);
    if (!authUser) {
      return jsonResponse(req, 401, {
        error:
          'Phiên đăng nhập quản trị chưa được xác thực hoặc đã hết hạn. Vui lòng đăng nhập tài khoản Admin.',
        code: 'UNAUTHORIZED',
      });
    }
    if (authUser.role !== 'ADMIN') {
      return jsonResponse(req, 403, {
        error: 'Chỉ Quản trị viên (Admin) mới có quyền chạy kiểm tra kết nối Gemini API.',
        code: 'PERMISSION_DENIED',
      });
    }
    const res = await handleGeminiTestConnection();
    return jsonResponse(req, res.status, res.body);
  }

  // All remaining POST Gemini & Quiz AI routes parse JSON body
  if (method === 'POST') {
    const parsed = await parseJsonBody(req);
    if (!parsed.ok) {
      return jsonResponse(req, 400, {
        error: 'Dữ liệu JSON gửi lên không hợp lệ.',
        code: 'INVALID_ARGUMENT',
      });
    }

    if (route === '/gemini/generate-topic-questions') {
      const res = await handleGenerateTopicQuestions(parsed.data);
      return jsonResponse(req, res.status, res.body);
    }

    if (route === '/gemini/generate-questions') {
      const res = await handleGenerateQuestions(parsed.data);
      return jsonResponse(req, res.status, res.body);
    }

    if (route === '/gemini/lesson-plan') {
      const res = await handleLessonPlan(parsed.data);
      return jsonResponse(req, res.status, res.body);
    }

    if (route === '/gemini/suggest-comment') {
      const res = await handleSuggestComment(parsed.data);
      return jsonResponse(req, res.status, res.body);
    }

    if (route === '/quizzes/ai/generate') {
      const authUser = extractAuthUser(req);
      if (!authUser) {
        return jsonResponse(req, 401, {
          error: 'Vui lòng đăng nhập để sử dụng tính năng AI tạo Quiz.',
          code: 'UNAUTHORIZED',
        });
      }
      if (authUser.role !== 'TEACHER' && authUser.role !== 'ADMIN') {
        return jsonResponse(req, 403, {
          error: 'Chỉ Giáo viên hoặc Quản trị viên mới có quyền tạo câu hỏi Quiz bằng AI.',
          code: 'PERMISSION_DENIED',
        });
      }
      const res = await handleQuizAiGenerate(parsed.data);
      return jsonResponse(req, res.status, res.body);
    }

    if (route === '/quizzes/ai/grade-essay') {
      const authUser = extractAuthUser(req);
      if (!authUser) {
        return jsonResponse(req, 401, {
          error: 'Vui lòng đăng nhập để sử dụng AI gợi ý chấm tự luận.',
          code: 'UNAUTHORIZED',
        });
      }
      if (authUser.role !== 'TEACHER' && authUser.role !== 'ADMIN') {
        return jsonResponse(req, 403, {
          error: 'Chỉ Giáo viên hoặc Quản trị viên mới có quyền dùng AI chấm bài.',
          code: 'PERMISSION_DENIED',
        });
      }
      const res = await handleQuizAiGradeEssay(parsed.data);
      return jsonResponse(req, res.status, res.body);
    }

    if (route === '/quizzes/ai/student-feedback') {
      const authUser = extractAuthUser(req);
      if (!authUser) {
        return jsonResponse(req, 401, {
          error: 'Vui lòng đăng nhập để xem nhận xét AI.',
          code: 'UNAUTHORIZED',
        });
      }
      try {
        const body = (parsed.data && typeof parsed.data === 'object' ? parsed.data : {}) as {
          studentName?: string;
          quizTitle?: string;
          totalScore?: number;
          maxScore?: number;
          correctCount?: number;
          wrongCount?: number;
          blankCount?: number;
          weakTopics?: string[];
          wrongSummary?: string;
        };
        const { feedback, model } = await generateQuizStudentFeedbackText({
          studentName: body.studentName || authUser.name || 'Học sinh',
          quizTitle: body.quizTitle || 'Bài kiểm tra Quiz',
          totalScore: Number(body.totalScore) || 0,
          maxScore: Number(body.maxScore) || 10,
          correctCount: Number(body.correctCount) || 0,
          wrongCount: Number(body.wrongCount) || 0,
          blankCount: Number(body.blankCount) || 0,
          weakTopics: Array.isArray(body.weakTopics) ? body.weakTopics.map(String) : [],
          wrongSummary: String(body.wrongSummary || ''),
        });
        return jsonResponse(req, 200, { feedback, model });
      } catch (err) {
        const res = formatGeminiErrorResponse(err, 'quiz-student-feedback');
        return jsonResponse(req, res.status, res.body);
      }
    }
  }

  return jsonResponse(req, 404, {
    error: `API endpoint "/api${route === '/' ? '' : route}" không tồn tại trên Netlify Functions (HTTP 404 – ENDPOINT_NOT_FOUND).`,
    code: 'ENDPOINT_NOT_FOUND',
    path: `/api${route === '/' ? '' : route}`,
  });
}
