import 'dotenv/config';
import dns from 'node:dns';
import http from 'node:http';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createAssignmentsRouter } from './server/assignmentsRouter';
import { createQuizRouter } from './server/quizRouter';
import {
  loadAssignmentsDb,
  resetAssignmentsDbCache,
  verifySessionToken,
} from './server/assignmentsDb';
import { runSeedDemoSubmissionFiles } from './server/seedDemoSubmissionFiles';
import { getConfiguredModel } from './server/geminiService';
import {
  handleGeminiStatus,
  handleGeminiTestConnection,
  handleGenerateQuestions,
  handleGenerateTopicQuestions,
  handleHealth,
  handleLessonPlan,
  handleSuggestComment,
} from './server/geminiHandlers';

dns.setDefaultResultOrder('ipv4first');

const PORT = Number(process.env.PORT) || 3000;

function requireAdminForGeminiTest(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({
      error: 'Phiên đăng nhập quản trị chưa được xác thực. Vui lòng đăng nhập tài khoản Admin.',
      code: 'UNAUTHORIZED',
    });
    return;
  }
  const db = loadAssignmentsDb();
  const user = verifySessionToken(token, db.users);
  if (!user) {
    res.status(401).json({
      error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
      code: 'UNAUTHORIZED',
    });
    return;
  }
  if (user.role !== 'ADMIN') {
    res.status(403).json({
      error: 'Chỉ Quản trị viên (Admin) mới có quyền chạy kiểm tra kết nối Gemini API.',
      code: 'PERMISSION_DENIED',
    });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
  app.use('/api', createAssignmentsRouter());
  app.use('/api/quizzes', createQuizRouter());

  // Health check endpoint (never exposes secret values)
  app.get('/api/health', (_req, res) => {
    const result = handleHealth();
    res.status(result.status).json(result.body);
  });

  // Public non-secret Gemini configuration status
  app.get('/api/gemini/status', (_req, res) => {
    const result = handleGeminiStatus();
    res.status(result.status).json(result.body);
  });

  // Admin-only real Gemini API connection test (Models API + minimal Interactions probe)
  app.post('/api/gemini/test-connection', requireAdminForGeminiTest, async (_req, res) => {
    const result = await handleGeminiTestConnection();
    res.status(result.status).json(result.body);
  });

  // Proportional multi-topic question generator (AI tạo đề & xem trước + AI bổ sung câu hỏi còn thiếu)
  app.post('/api/gemini/generate-topic-questions', async (req, res) => {
    const result = await handleGenerateTopicQuestions(req.body);
    res.status(result.status).json(result.body);
  });

  // General AI Question Bank generator
  app.post('/api/gemini/generate-questions', async (req, res) => {
    const result = await handleGenerateQuestions(req.body);
    res.status(result.status).json(result.body);
  });

  // Lesson plan generator (Công văn 5512)
  app.post('/api/gemini/lesson-plan', async (req, res) => {
    const result = await handleLessonPlan(req.body);
    res.status(result.status).json(result.body);
  });

  // Student comment suggester
  app.post('/api/gemini/suggest-comment', async (req, res) => {
    const result = await handleSuggestComment(req.body);
    res.status(result.status).json(result.body);
  });

  // Explicit JSON 404 for unknown /api/* endpoints (never fall through to SPA HTML)
  app.all('/api/*', (req, res) => {
    res.status(404).json({
      error: `API endpoint "${req.originalUrl}" không tồn tại trên máy chủ (HTTP 404 – ENDPOINT_NOT_FOUND).`,
      code: 'ENDPOINT_NOT_FOUND',
      path: req.originalUrl,
    });
  });

  const httpServer = http.createServer(app);

  // Mount Vite middleware in dev, or static files in production
  if (process.env.NODE_ENV !== 'production') {
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrEnabled
          ? {
              server: httpServer,
              overlay: false,
            }
          : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    httpServer.on('clientError', (_err, socket) => {
      if (socket.writable) {
        socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Smart Class server listening on http://0.0.0.0:${PORT} (Gemini model: ${getConfiguredModel()})`
    );
    // Ensure demo submission files exist in the background without delaying port binding
    void (async () => {
      try {
        loadAssignmentsDb();
        const seedRes = await runSeedDemoSubmissionFiles();
        if (seedRes.createdCount > 0 || seedRes.updatedCount > 0) {
          resetAssignmentsDbCache();
          loadAssignmentsDb();
          console.log(
            `[DemoFiles] Ensured demo submission files: created=${seedRes.createdCount}, updated=${seedRes.updatedCount}`
          );
        }
      } catch (err) {
        console.warn('[DemoFiles] Startup demo file check skipped:', err);
      }
    })();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
