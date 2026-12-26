import crypto from 'node:crypto';
import type {
  QuizCognitiveLevel,
  QuizQuestionSnapshot,
  QuizQuestionType,
} from '../src/types/quizDomain';
import {
  classifyGeminiError,
  cleanOptionPrefix,
  distributePointsToTotal,
  generatePlainText,
  generateStructuredJson,
  getConfiguredModel,
  getGeminiStatus,
  isApiKeyConfigured,
  normalizeChoiceAnswerIndex,
  normalizeCognitiveAndDifficulty,
  redactSecrets,
  testGeminiConnection,
} from './geminiService';
import { verifyMathQuestionAnswer } from '../src/utils/mathVerification';

export interface HandlerResult<T = Record<string, unknown>> {
  status: number;
  body: T;
}

export interface TopicRequestInput {
  id: string;
  title: string;
  content?: string;
  subject?: string;
  objectiveCount: number;
  essayCount: number;
}

function normalizePromptKey(prompt: string): string {
  return String(prompt || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

export function formatGeminiErrorResponse(
  err: unknown,
  fallbackContext: string
): HandlerResult<{
  error: string;
  code: string;
  model: string;
  upstreamStatus?: number;
}> {
  const classified = classifyGeminiError(err);
  console.error(
    `[Gemini] ${fallbackContext} error (code=${classified.code}, status=${classified.status}, model=${classified.model}, upstreamStatus=${classified.upstreamStatus ?? 'n/a'}, apiStatus=${classified.upstreamApiStatus ?? 'n/a'}, apiReason=${classified.upstreamReason ?? 'n/a'}): ${redactSecrets(
      classified.upstreamDetail || classified.message
    )}`
  );
  return {
    status: classified.status,
    body: {
      error: redactSecrets(classified.message),
      code: classified.code,
      model: classified.model,
      upstreamStatus: classified.upstreamStatus,
    },
  };
}

export function handleHealth(): HandlerResult {
  return {
    status: 200,
    body: {
      ok: true,
      model: getConfiguredModel(),
      configured: isApiKeyConfigured(),
      runtime: process.env.NETLIFY ? 'netlify-functions' : 'express',
    },
  };
}

export function handleGeminiStatus(): HandlerResult {
  return {
    status: 200,
    body: {
      ...getGeminiStatus(),
      runtime: process.env.NETLIFY ? 'netlify-functions' : 'express',
    },
  };
}

export async function handleGeminiTestConnection(): Promise<HandlerResult> {
  try {
    const result = await testGeminiConnection();
    return {
      status: result.ok ? 200 : result.errorStatus || 502,
      body: result as unknown as Record<string, unknown>,
    };
  } catch (err) {
    return formatGeminiErrorResponse(err, 'test-connection');
  }
}

export async function handleGenerateTopicQuestions(rawBody: unknown): Promise<HandlerResult> {
  try {
    const {
      subject = 'Toán học',
      gradeLevel = 6,
      className = '',
      title = '',
      activityType = 'homework',
      questionFormat = 'mixed',
      durationMinutes,
      maxScore = 10,
      difficultyFilter = 'all',
      extraInstructions = '',
      existingPrompts = [],
      topics = [],
    } = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      subject?: string;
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
      topics?: TopicRequestInput[];
    };

    if (!Array.isArray(topics) || topics.length === 0) {
      return {
        status: 400,
        body: { error: 'Vui lòng cung cấp ít nhất một chủ đề bài học.', code: 'INVALID_ARGUMENT' },
      };
    }

    const activeRequests = topics
      .map((t) => ({
        id: String(t.id || '').trim(),
        title: String(t.title || '').trim(),
        content: t.content ? String(t.content).trim() : '',
        subject: t.subject ? String(t.subject).trim() : subject,
        objectiveCount: Math.max(0, Math.min(20, Math.floor(Number(t.objectiveCount) || 0))),
        essayCount: Math.max(0, Math.min(10, Math.floor(Number(t.essayCount) || 0))),
      }))
      .filter((t) => t.id && t.title && (t.objectiveCount > 0 || t.essayCount > 0));

    if (activeRequests.length === 0) {
      return {
        status: 200,
        body: { questions: [], model: getConfiguredModel(), warnings: [], totalPoints: 0 },
      };
    }

    const totalObjective = activeRequests.reduce((s, t) => s + t.objectiveCount, 0);
    const totalEssay = activeRequests.reduce((s, t) => s + t.essayCount, 0);
    const totalRequested = totalObjective + totalEssay;
    if (totalRequested > 30) {
      return {
        status: 400,
        body: {
          error:
            'Tổng số câu hỏi mỗi lần tạo tối đa 30 câu để đảm bảo chất lượng và tránh quá thời gian phản hồi.',
          code: 'INVALID_ARGUMENT',
        },
      };
    }

    const safeMaxScore = Math.max(1, Math.min(100, Number(maxScore) || 10));

    const topicSpecsText = activeRequests
      .map(
        (t, idx) =>
          `${idx + 1}. topicId="${t.id}" | Tên chủ đề: "${t.title}" | Nội dung trọng tâm: "${
            t.content || t.title
          }" -> CẦN TẠO CHÍNH XÁC: ${t.objectiveCount} câu trắc nghiệm (type="single_choice") và ${
            t.essayCount
          } câu tự luận (type="essay").`
      )
      .join('\n');

    const cognitiveDirective =
      difficultyFilter && difficultyFilter !== 'all'
        ? `Ưu tiên mức độ nhận thức: "${difficultyFilter}" (ánh xạ: Dễ -> Nhận biết, Trung bình -> Thông hiểu, Khó -> Vận dụng / Vận dụng cao).`
        : 'Phân bổ hợp lý các mức độ nhận thức: Nhận biết, Thông hiểu, Vận dụng.';

    const teacherNote = extraInstructions.trim()
      ? `Yêu cầu bổ sung của giáo viên: "${extraInstructions.trim().slice(0, 1000)}"`
      : '';

    const activityLabel = activityType === 'exam' ? 'Bài kiểm tra' : 'Bài tập về nhà';
    const formatLabel =
      questionFormat === 'objective'
        ? 'Chỉ trắc nghiệm'
        : questionFormat === 'essay'
        ? 'Chỉ tự luận'
        : 'Kết hợp trắc nghiệm & tự luận';

    const strictTypeOnlyDirective =
      totalObjective === 0 && totalEssay > 0
        ? `QUY ĐỊNH ĐẶC BIỆT: TUYỆT ĐỐI KHÔNG tạo bất kỳ câu trắc nghiệm (single_choice) nào! Toàn bộ ${totalEssay} câu hỏi trả về PHẢI là tự luận (type="essay").`
        : totalEssay === 0 && totalObjective > 0
        ? `QUY ĐỊNH ĐẶC BIỆT: TUYỆT ĐỐI KHÔNG tạo bất kỳ câu tự luận (essay) nào! Toàn bộ ${totalObjective} câu hỏi trả về PHẢI là trắc nghiệm (type="single_choice").`
        : '';

    const avoidDupDirective =
      Array.isArray(existingPrompts) && existingPrompts.length > 0
        ? `Tránh trùng lặp với các câu hỏi đã có trong ngân hàng (tóm tắt tối đa 10 câu): ${existingPrompts
            .slice(0, 10)
            .map((p) => `"${String(p).slice(0, 100)}"`)
            .join('; ')}`
        : '';

    const prompt = `Hãy biên soạn đề ${activityLabel} (${formatLabel}) cho:
- Môn học: "${subject}" (Khối ${gradeLevel}${className ? `, lớp ${className}` : ''}, chương trình GDPT 2018 Việt Nam)
${title.trim() ? `- Tiêu đề bài tập: "${title.trim()}"\n` : ''}${
      durationMinutes ? `- Thời gian làm bài: ${durationMinutes} phút\n` : ''
    }- Tổng thang điểm: ${safeMaxScore} điểm
- Tổng số câu cần tạo: CHÍNH XÁC ${totalObjective} câu trắc nghiệm + ${totalEssay} câu tự luận = ${totalRequested} câu.
${strictTypeOnlyDirective ? `\n${strictTypeOnlyDirective}\n` : ''}
Phân bổ theo chủ đề:
${topicSpecsText}

${cognitiveDirective}
${teacherNote}
${avoidDupDirective}

Quy định bắt buộc:
1. Mỗi câu hỏi phải bám sát nội dung trọng tâm của đúng chủ đề được phân công, KHÔNG tạo câu hỏi ngoài chủ đề, KHÔNG trùng lặp câu hỏi.
2. Kiểm tra lại toàn bộ phép tính toán học/khoa học để đảm bảo đáp án đúng chính xác 100%.
3. Công thức toán học (nếu có, như phân số, hỗn số, lũy thừa, căn thức, biểu thức, góc, hình học) viết chuẩn LaTeX nằm trong cặp dấu $...$ (ví dụ: $\\frac{2}{3} \\times \\frac{5}{4} = \\frac{5}{6}$, $2\\frac{1}{3}$, $\\widehat{ABC} = 90^\\circ$), áp dụng đồng bộ trong prompt, options, correctAnswer và explanation.
4. Với câu trắc nghiệm ("single_choice"):
   - "options": mảng đúng 4 phương án rõ ràng bằng tiếng Việt (KHÔNG ghi tiền tố A./B./C./D. trong từng phương án).
   - "correctAnswer": một ký tự in hoa "A", "B", "C" hoặc "D".
   - "explanation": lời giải chi tiết giải thích vì sao đáp án đúng.
   - "solutionSteps": mảng ngắn gọn các bước giải (có thể rỗng []).
5. Với câu tự luận ("essay"):
   - "options": mảng rỗng [].
   - "correctAnswer": đáp án / kết quả cuối cùng chuẩn xác, ngắn gọn (nếu là công thức/phân số hãy bọc trong $...$).
   - "explanation": hướng dẫn giải và thang điểm chi tiết.
   - "solutionSteps": mảng từng bước giải rõ ràng (ít nhất 2 bước).
6. Trường "topicId" PHẢI khớp chính xác với topicId ở danh sách phân bổ trên.`;

    const schema = {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topicId: { type: 'string', description: 'Exact topicId from specification.' },
          topicTitle: { type: 'string', description: 'Topic title.' },
          type: { type: 'string', description: 'Either "single_choice" or "essay".' },
          prompt: {
            type: 'string',
            description: 'Full question text in Vietnamese with LaTeX $...$ for math.',
          },
          options: {
            type: 'array',
            items: { type: 'string' },
            description: 'Exactly 4 options for single_choice, or [] for essay.',
          },
          correctAnswer: {
            type: 'string',
            description: 'For single_choice: A, B, C, or D. For essay: final concise answer.',
          },
          explanation: {
            type: 'string',
            description: 'Detailed solution or grading rubric in Vietnamese.',
          },
          solutionSteps: {
            type: 'array',
            items: { type: 'string' },
            description: 'Step-by-step solution array (especially for essay questions).',
          },
          cognitiveLevel: {
            type: 'string',
            description: 'One of: Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao.',
          },
        },
        required: [
          'topicId',
          'topicTitle',
          'type',
          'prompt',
          'options',
          'correctAnswer',
          'explanation',
          'cognitiveLevel',
        ],
      },
    };

    const fingerprint = `topic:${subject}:${gradeLevel}:${totalObjective}:${totalEssay}:${title}:${extraInstructions.slice(
      0,
      120
    )}:${activeRequests.map((t) => `${t.id}=${t.objectiveCount}/${t.essayCount}`).join(',')}`;

    const { data: parsed, model, latencyMs } = await generateStructuredJson<unknown[]>({
      operationName: 'generate-topic-questions',
      input: prompt,
      systemInstruction:
        'Bạn là chuyên gia giáo dục Việt Nam biên soạn đề kiểm tra/bài tập chuẩn GDPT 2018. Luôn kiểm tra kỹ phép tính và trả về JSON hợp lệ theo schema.',
      schema,
      thinkingLevel: 'minimal',
      timeoutMs: 55_000,
      fingerprint,
    });

    const list = Array.isArray(parsed) ? parsed : [];
    const now = Date.now();
    const validTopicIds = new Set(activeRequests.map((t) => t.id));
    const seenPrompts = new Set<string>(
      Array.isArray(existingPrompts)
        ? existingPrompts.map((p) => normalizePromptKey(String(p || ''))).filter(Boolean)
        : []
    );
    const warnings: string[] = [];
    let duplicatesRemoved = 0;

    const parsedItems = list
      .map((item: unknown, idx: number) => {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const rawTopicId = String(rec.topicId || '').trim();
        const rawTopicTitle = String(rec.topicTitle || '').trim().toLowerCase();
        const matchedTopic =
          activeRequests.find((t) => t.id === rawTopicId) ||
          activeRequests.find((t) => rawTopicTitle && t.title.toLowerCase() === rawTopicTitle) ||
          activeRequests[idx % activeRequests.length];

        const qType: 'single_choice' | 'essay' =
          rec.type === 'essay' ? 'essay' : 'single_choice';
        const promptText = String(rec.prompt || '').trim();
        if (!promptText) return null;

        const pKey = normalizePromptKey(promptText);
        if (seenPrompts.has(pKey)) {
          duplicatesRemoved++;
          return null;
        }
        seenPrompts.add(pKey);

        const rawOptions = Array.isArray(rec.options)
          ? rec.options.map((o) => cleanOptionPrefix(String(o))).filter(Boolean)
          : [];
        const options =
          qType === 'single_choice'
            ? rawOptions.length >= 4
              ? rawOptions.slice(0, 4)
              : [...rawOptions, ...['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D']].slice(0, 4)
            : undefined;

        if (qType === 'single_choice' && rawOptions.length < 4) {
          warnings.push(`Câu "${promptText.slice(0, 40)}..." thiếu đủ 4 phương án, cần giáo viên kiểm tra.`);
        }

        const { cognitiveLevel, difficulty } = normalizeCognitiveAndDifficulty(rec.cognitiveLevel);
        const rawAns = String(rec.correctAnswer || '').trim();
        if (!rawAns) {
          warnings.push(`Câu "${promptText.slice(0, 40)}..." thiếu đáp án chuẩn, cần rà soát.`);
        }
        const correctAnswer =
          qType === 'single_choice'
            ? normalizeChoiceAnswerIndex(rawAns || 'A')
            : rawAns || 'Xem hướng dẫn chấm';

        // Cross-check AI math answers using exact Rational/Euclidean GCD engine
        const answerTextToVerify =
          qType === 'single_choice' && options
            ? options[Number(correctAnswer)] ?? ''
            : String(correctAnswer);
        const mathCheck = verifyMathQuestionAnswer(promptText, answerTextToVerify);
        if (mathCheck.checked && (mathCheck.hasZeroDenominator || mathCheck.isCorrect === false)) {
          warnings.push(
            `[Kiểm tra toán học] Câu "${promptText.slice(0, 45)}...": ${
              mathCheck.message || 'Cần giáo viên đối chiếu lại đáp án.'
            }`
          );
        }

        const rawSteps = Array.isArray(rec.solutionSteps)
          ? rec.solutionSteps.map((s) => String(s || '').trim()).filter(Boolean)
          : [];
        const baseExplanation = String(rec.explanation || '').trim();
        const explanation =
          rawSteps.length > 0 && !baseExplanation.includes(rawSteps[0])
            ? `${baseExplanation ? baseExplanation + '\n' : ''}Các bước giải:\n${rawSteps
                .map((s, si) => `Bước ${si + 1}: ${s}`)
                .join('\n')}`
            : baseExplanation || 'Cần giáo viên bổ sung hướng dẫn giải.';

        return {
          rawId: validTopicIds.has(rawTopicId) ? rawTopicId : matchedTopic.id,
          qType,
          promptText,
          options,
          correctAnswer,
          explanation,
          solutionSteps: rawSteps,
          difficulty,
          cognitiveLevel,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    // Strictly enforce per-topic objectiveCount and essayCount quotas
    const usedIndices = new Set<number>();
    const finalQuestions: Array<Record<string, unknown>> = [];

    const takeForTopic = (
      topic: TopicRequestInput,
      targetType: 'single_choice' | 'essay',
      quota: number
    ) => {
      if (quota <= 0) return;
      let taken = 0;

      for (const exactOnly of [true, false]) {
        for (let i = 0; i < parsedItems.length && taken < quota; i++) {
          if (usedIndices.has(i)) continue;
          const item = parsedItems[i];
          if (item.qType !== targetType) continue;
          if (exactOnly && item.rawId !== topic.id) continue;

          usedIndices.add(i);
          finalQuestions.push({
            id: `q-ai-${now}-${finalQuestions.length}`,
            subject: topic.subject || subject,
            gradeLevel: Number(gradeLevel) || 6,
            topic: topic.title,
            topicId: topic.id,
            type: item.qType,
            prompt: item.promptText,
            options: item.options,
            correctAnswer: item.correctAnswer,
            explanation: item.explanation,
            difficulty: item.difficulty,
            cognitiveLevel: item.cognitiveLevel,
            tags: ['Gemini AI', model, topic.subject || subject],
            sourceCitation: `Biên soạn bởi Gemini AI (${model}) theo chủ đề "${topic.title}"`,
            status: 'pending',
            needsTeacherReview: true,
          });
          taken++;
        }
      }
    };

    for (const t of activeRequests) {
      takeForTopic(t, 'single_choice', t.objectiveCount);
    }
    for (const t of activeRequests) {
      takeForTopic(t, 'essay', t.essayCount);
    }

    if (duplicatesRemoved > 0) {
      warnings.push(`Đã loại bỏ ${duplicatesRemoved} câu hỏi trùng lặp từ phản hồi AI.`);
    }

    const generatedObjCount = finalQuestions.filter((q) => q.type === 'single_choice').length;
    const generatedEssCount = finalQuestions.filter((q) => q.type === 'essay').length;
    if (generatedObjCount < totalObjective || generatedEssCount < totalEssay) {
      warnings.push(
        `AI trả về ${generatedObjCount}/${totalObjective} câu trắc nghiệm và ${generatedEssCount}/${totalEssay} câu tự luận. Vui lòng rà soát hoặc bấm tạo lại nếu cần bổ sung.`
      );
    }

    // Compute normalized points summing strictly to maxScore
    const pointList = distributePointsToTotal(
      finalQuestions.map((q) => ({ type: String(q.type) })),
      safeMaxScore
    );
    const totalPoints = Number(pointList.reduce((s, p) => s + p, 0).toFixed(2));
    const questionsWithPoints = finalQuestions.map((q, i) => ({
      ...q,
      points: pointList[i] ?? 0,
    }));

    return {
      status: 200,
      body: {
        questions: questionsWithPoints,
        model,
        latencyMs,
        totalPoints,
        maxScore: safeMaxScore,
        requestedObjective: totalObjective,
        requestedEssay: totalEssay,
        generatedObjective: generatedObjCount,
        generatedEssay: generatedEssCount,
        warnings,
      },
    };
  } catch (err) {
    return formatGeminiErrorResponse(err, 'generate-topic-questions');
  }
}

export async function handleGenerateQuestions(rawBody: unknown): Promise<HandlerResult> {
  try {
    const {
      sourceType = 'text',
      content = '',
      fileName,
      subject = 'Toán học',
      gradeLevel = 6,
      count = 5,
      preferredType = 'mixed',
      cognitiveLevel,
    } = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      sourceType?: string;
      content?: string;
      fileName?: string;
      subject?: string;
      gradeLevel?: number;
      count?: number;
      preferredType?: string;
      cognitiveLevel?: string;
    };

    const safeCount = Math.min(Math.max(Number(count) || 3, 1), 20);
    const typeDirective =
      preferredType === 'mixed'
        ? 'Đa dạng hóa câu hỏi (ưu tiên single_choice, multiple_choice, true_false, fill_blank, short_answer, essay).'
        : `Tất cả câu hỏi phải có type="${preferredType}".`;

    const levelDirective = cognitiveLevel
      ? `Mức độ nhận thức trọng tâm: ${cognitiveLevel}.`
      : 'Phân bổ đều các mức độ Nhận biết, Thông hiểu, Vận dụng.';

    const prompt = `Tạo chính xác ${safeCount} câu hỏi môn "${subject}" Khối ${gradeLevel} dựa trên nguồn (${sourceType}${
      fileName ? `, tệp "${fileName}"` : ''
    }):
"""
${String(content || `${subject} Khối ${gradeLevel}`).slice(0, 4000)}
"""

${typeDirective}
${levelDirective}

Quy định:
- Nếu type là single_choice, multiple_choice, true_false, hoặc ordering: cung cấp mảng "options" có 4 phương án rõ ràng. Với single_choice: correctAnswer là "0", "1", "2", hoặc "3" (chỉ số 0-based). Với multiple_choice / true_false: các chỉ số cách nhau bởi dấu phẩy, ví dụ "0, 2".
- Nếu type là fill_blank, short_answer, hoặc essay: "options" là mảng rỗng [], "correctAnswer" là đáp án chuẩn.
- Công thức toán học (nếu có) dùng LaTeX chuẩn trong cặp dấu $...$ ở cả prompt, options, correctAnswer và explanation.
- Toàn bộ bằng tiếng Việt chuẩn sư phạm (trừ môn Tiếng Anh có thể viết đề tiếng Anh và giải thích tiếng Việt).`;

    const schema = {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          topic: { type: 'string' },
          prompt: { type: 'string' },
          options: {
            type: 'array',
            items: { type: 'string' },
          },
          correctAnswer: { type: 'string' },
          explanation: { type: 'string' },
          cognitiveLevel: { type: 'string' },
        },
        required: [
          'type',
          'topic',
          'prompt',
          'options',
          'correctAnswer',
          'explanation',
          'cognitiveLevel',
        ],
      },
    };

    const { data: parsed, model, latencyMs } = await generateStructuredJson<unknown[]>({
      operationName: 'generate-questions',
      input: prompt,
      systemInstruction:
        'Bạn là trợ lý biên soạn ngân hàng câu hỏi Smart Class theo chuẩn GDPT 2018 Việt Nam. Luôn trả về JSON đúng schema.',
      schema,
      thinkingLevel: 'minimal',
    });

    const list = Array.isArray(parsed) ? parsed : [];
    const now = Date.now();
    const allowedTypes = [
      'single_choice',
      'multiple_choice',
      'true_false',
      'ordering',
      'fill_blank',
      'short_answer',
      'essay',
      'passage',
    ];

    const seenPrompts = new Set<string>();
    const questions = list
      .slice(0, safeCount)
      .map((item: unknown, i: number) => {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const promptText = String(rec.prompt || '').trim();
        if (!promptText) return null;
        const pKey = normalizePromptKey(promptText);
        if (seenPrompts.has(pKey)) return null;
        seenPrompts.add(pKey);

        const qType = allowedTypes.includes(String(rec.type))
          ? String(rec.type)
          : preferredType !== 'mixed'
          ? preferredType
          : 'single_choice';
        const needsOptions = ['single_choice', 'multiple_choice', 'true_false', 'ordering'].includes(
          qType
        );
        const rawOptions = Array.isArray(rec.options)
          ? rec.options.map((o) => cleanOptionPrefix(String(o))).filter(Boolean)
          : [];
        const options = needsOptions
          ? rawOptions.length >= 2
            ? rawOptions.slice(0, 4)
            : ['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D']
          : undefined;
        const { cognitiveLevel: safeCog, difficulty } = normalizeCognitiveAndDifficulty(
          rec.cognitiveLevel
        );
        const rawCorrect = String(rec.correctAnswer ?? (needsOptions ? '0' : 'Đáp án mẫu'));
        const correctAnswer =
          qType === 'single_choice' ? normalizeChoiceAnswerIndex(rawCorrect) : rawCorrect;

        const mathCheckTarget =
          qType === 'single_choice' && options
            ? options[Number(correctAnswer)] ?? ''
            : String(correctAnswer);
        const mathCheck = verifyMathQuestionAnswer(promptText, mathCheckTarget);
        const mathWarning =
          mathCheck.checked && (mathCheck.hasZeroDenominator || mathCheck.isCorrect === false)
            ? mathCheck.message || 'Cần giáo viên đối chiếu lại đáp án toán học.'
            : undefined;

        return {
          id: `ai-${sourceType}-${now}-${i + 1}`,
          subject,
          gradeLevel: Number(gradeLevel) || 6,
          topic: String(rec.topic || content || `Chủ đề ${subject}`).slice(0, 60),
          type: qType,
          prompt: promptText,
          options,
          correctAnswer,
          explanation: mathWarning
            ? `${String(rec.explanation || '').trim()}\n[Cảnh báo kiểm tra tự động]: ${mathWarning}`.trim()
            : String(rec.explanation || '').trim(),
          difficulty,
          cognitiveLevel: safeCog,
          tags: [subject, `Khối ${gradeLevel}`, 'Gemini AI', model],
          sourceCitation:
            sourceType === 'file'
              ? `Trích xuất bởi Gemini AI (${model}) từ tệp "${fileName || 'tai-lieu'}"`
              : `Biên soạn bởi Gemini AI (${model})`,
          needsTeacherReview: true,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const warnings = questions
      .filter((q) => q.explanation.includes('[Cảnh báo kiểm tra tự động]:'))
      .map((q) => `Câu "${q.prompt.slice(0, 45)}..." cần đối chiếu đáp án toán học.`);

    return {
      status: 200,
      body: { questions, model, latencyMs, warnings },
    };
  } catch (err) {
    return formatGeminiErrorResponse(err, 'generate-questions');
  }
}

export async function handleLessonPlan(rawBody: unknown): Promise<HandlerResult> {
  try {
    const { topic = 'Bài học mới', grade = '6' } = (
      rawBody && typeof rawBody === 'object' ? rawBody : {}
    ) as {
      topic?: string;
      grade?: string;
    };

    const schema = {
      type: 'object',
      properties: {
        title: { type: 'string' },
        grade: { type: 'string' },
        duration: { type: 'string' },
        objectives: { type: 'array', items: { type: 'string' } },
        materials: { type: 'array', items: { type: 'string' } },
        activities: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              phase: { type: 'string' },
              duration: { type: 'string' },
              teacherActivity: { type: 'string' },
              studentActivity: { type: 'string' },
            },
            required: ['phase', 'duration', 'teacherActivity', 'studentActivity'],
          },
        },
        assessment: { type: 'string' },
      },
      required: ['title', 'grade', 'duration', 'objectives', 'materials', 'activities', 'assessment'],
    };

    const { data: plan, model } = await generateStructuredJson<Record<string, unknown>>({
      operationName: 'lesson-plan',
      input: `Soạn Kế hoạch bài dạy (Giáo án chuẩn Công văn 5512) cho chủ đề "${String(topic).slice(
        0,
        300
      )}", Khối ${String(grade).slice(
        0,
        20
      )}, thời lượng 45 phút (1 tiết). Viết hoàn toàn bằng tiếng Việt, thực tế, dễ áp dụng trên lớp với 4 hoạt động: Khởi động, Hình thành kiến thức, Luyện tập, Vận dụng.`,
      systemInstruction:
        'Bạn là chuyên gia sư phạm Việt Nam am hiểu sâu sắc Công văn 5512 và chương trình GDPT 2018.',
      schema,
      thinkingLevel: 'minimal',
    });

    return { status: 200, body: { plan, model } };
  } catch (err) {
    return formatGeminiErrorResponse(err, 'lesson-plan');
  }
}

export async function handleSuggestComment(rawBody: unknown): Promise<HandlerResult> {
  try {
    const { studentName = 'Học sinh', gpa = 8, attendanceRate = 95, conduct = 'Tốt' } = (
      rawBody && typeof rawBody === 'object' ? rawBody : {}
    ) as {
      studentName?: string;
      gpa?: number;
      attendanceRate?: number;
      conduct?: string;
    };

    const { text: comment, model } = await generatePlainText({
      operationName: 'suggest-comment',
      input: `Viết 1 đoạn nhận xét học bạ ngắn gọn, tích cực, mang tính xây dựng (2-3 câu, tiếng Việt) cho học sinh "${String(
        studentName
      ).slice(0, 100)}" có Điểm TB: ${Number(gpa) || 0}/10, Tỷ lệ chuyên cần: ${
        Number(attendanceRate) || 0
      }%, Hạnh kiểm: ${String(conduct).slice(0, 40)}. Chỉ trả về nội dung nhận xét, không thêm tiêu đề.`,
      systemInstruction:
        'Bạn là giáo viên chủ nhiệm tận tâm, ngôn từ chuẩn mực, khích lệ học sinh và phối hợp phụ huynh.',
      thinkingLevel: 'minimal',
    });

    return { status: 200, body: { comment, model } };
  } catch (err) {
    return formatGeminiErrorResponse(err, 'suggest-comment');
  }
}

// ==================== QUIZ AI HANDLERS (SHARED BY EXPRESS & NETLIFY) ====================

export async function handleQuizAiGenerate(rawBody: unknown): Promise<HandlerResult> {
  try {
    const {
      mode = 'full_quiz',
      subject = 'Toán học',
      gradeLevel = 6,
      naturalPrompt = '',
      missingSlots = [],
      typeCounts = {},
      cognitiveDistribution = {},
      topics = [],
      existingPrompts = [],
      totalCount = 5,
      maxScore = 10,
    } = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      mode?: 'fill_missing' | 'full_quiz' | 'prompt';
      subject?: string;
      gradeLevel?: number;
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
    };

    let targetCount = Math.max(1, Math.min(25, Math.floor(Number(totalCount) || 5)));
    let directiveBlock = '';

    if (mode === 'fill_missing') {
      const validSlots = (missingSlots || []).filter((s) => s.count > 0);
      if (validSlots.length === 0) {
        return {
          status: 200,
          body: { questions: [], model: getConfiguredModel(), warnings: [], duplicateCount: 0, duplicateOptionCount: 0 },
        };
      }
      targetCount = Math.min(
        25,
        validSlots.reduce((s, x) => s + Math.max(0, Math.floor(x.count)), 0)
      );
      directiveBlock = `CHẾ ĐỘ 1: BỔ SUNG CHÍNH XÁC CÁC CÂU CÒN THIẾU (tổng ${targetCount} câu):\n${validSlots
        .map(
          (s, i) =>
            `${i + 1}. topicId="${s.topicId}" | Chủ đề="${s.topicTitle}" | Nội dung="${
              s.topicContent || s.topicTitle
            }" | type="${s.type}" | Mức độ="${s.cognitiveLevel}" | SỐ LƯỢNG=${s.count}`
        )
        .join('\n')}`;
    } else if (mode === 'prompt') {
      if (!naturalPrompt.trim()) {
        return {
          status: 400,
          body: { error: 'Vui lòng nhập yêu cầu tạo câu hỏi.', code: 'INVALID_ARGUMENT' },
        };
      }
      directiveBlock = `CHẾ ĐỘ 3: TẠO THEO YÊU CẦU TỰ NHIÊN CỦA GIÁO VIÊN:\n"${naturalPrompt
        .trim()
        .slice(0, 1500)}"\nHãy tạo bám sát số lượng, dạng bài và mức độ mà giáo viên mô tả (mặc định nếu chưa nêu rõ: ${targetCount} câu).`;
    } else {
      const typesDesc = Object.entries(typeCounts)
        .filter(([, v]) => Number(v) > 0)
        .map(([k, v]) => `${k}: ${v} câu`)
        .join(', ');
      const cogDesc = Object.entries(cognitiveDistribution)
        .filter(([, v]) => Number(v) > 0)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
      const topicDesc = topics
        .map((t) => `"${t.title}" (topicId="${t.id}"${t.content ? ` - ${t.content}` : ''})`)
        .join('; ');
      directiveBlock = `CHẾ ĐỘ 2: TẠO TOÀN BỘ ĐỀ KIỂM TRA (${targetCount} câu):\n- Chủ đề: ${
        topicDesc || subject
      }\n- Phân bổ dạng câu hỏi: ${typesDesc || `single_choice: ${targetCount} câu`}\n- Phân bổ mức độ nhận thức: ${
        cogDesc || 'Cân đối Nhận biết / Thông hiểu / Vận dụng'
      }`;
    }

    const avoidDup =
      Array.isArray(existingPrompts) && existingPrompts.length > 0
        ? `\nTránh trùng lặp với các câu hỏi đã có: ${existingPrompts
            .slice(0, 12)
            .map((p) => `"${String(p).slice(0, 80)}"`)
            .join('; ')}`
        : '';

    const prompt = `Hãy biên soạn câu hỏi kiểm tra trực tuyến môn "${subject}" (Khối ${gradeLevel}, GDPT 2018 Việt Nam).
${directiveBlock}
${avoidDup}

QUY TẮC BẮT BUỘC:
1. Chỉ dùng các "type" hợp lệ: single_choice, multiple_choice, true_false, fill_blank, numeric, matching, ordering, short_answer, essay.
2. Mọi công thức toán học (phân số, hỗn số, lũy thừa, căn thức, phương trình, góc, ký hiệu hình học) PHẢI bọc trong $...$ (ví dụ: $\\frac{2}{3} \\times \\frac{5}{4} = \\frac{5}{6}$).
3. Quy ước từng dạng:
   - single_choice: "options" có đúng 4 phương án KHÔNG trùng lặp, KHÔNG có tiền tố A./B./C./D.; "correctIndices": mảng 1 chỉ số 0-based (ví dụ [1]).
   - multiple_choice: "options" có 4 phương án KHÔNG trùng lặp; "correctIndices": mảng >=2 chỉ số 0-based (ví dụ [0, 2]).
   - true_false: "statements": mảng 2-4 đối tượng {text, isTrue}.
   - numeric: "numericAnswer": kết quả số hoặc phân số gọn (ví dụ "5/6" hoặc "2.5").
   - fill_blank / short_answer: "acceptedAnswers": mảng đáp án ngắn chấp nhận được.
   - matching: "matchingPairs": mảng 3-4 đối tượng {left, right}.
   - ordering: "orderingItems": mảng 3-5 chuỗi THEO ĐÚNG THỨ TỰ CHUẨN.
   - essay: "sampleAnswer" (đáp án mẫu) và "rubric" (tiêu chí chấm điểm).
4. Mỗi câu bắt buộc có "explanation" chi tiết bằng tiếng Việt.
5. Kiểm tra lại toàn bộ phép tính toán học trước khi trả về.`;

    const schema = {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topicId: { type: 'string' },
          topic: { type: 'string' },
          type: { type: 'string' },
          cognitiveLevel: { type: 'string' },
          prompt: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          correctIndices: { type: 'array', items: { type: 'number' } },
          statements: {
            type: 'array',
            items: {
              type: 'object',
              properties: { text: { type: 'string' }, isTrue: { type: 'boolean' } },
              required: ['text', 'isTrue'],
            },
          },
          numericAnswer: { type: 'string' },
          acceptedAnswers: { type: 'array', items: { type: 'string' } },
          matchingPairs: {
            type: 'array',
            items: {
              type: 'object',
              properties: { left: { type: 'string' }, right: { type: 'string' } },
              required: ['left', 'right'],
            },
          },
          orderingItems: { type: 'array', items: { type: 'string' } },
          sampleAnswer: { type: 'string' },
          rubric: { type: 'string' },
          explanation: { type: 'string' },
        },
        required: ['topic', 'type', 'cognitiveLevel', 'prompt', 'explanation'],
      },
    };

    const { data: parsed, model, latencyMs } = await generateStructuredJson<unknown[]>({
      operationName: `quiz-ai-${mode}`,
      input: prompt,
      systemInstruction:
        'Bạn là chuyên gia giáo dục và kiểm định đề thi Việt Nam. Luôn trả về JSON mảng đúng schema, không trùng lặp câu hỏi hay phương án.',
      schema,
      thinkingLevel: 'minimal',
      timeoutMs: 55_000,
    });

    const rawList = Array.isArray(parsed) ? parsed : [];
    const seenPrompts = new Set<string>(existingPrompts.map(normalizePromptKey).filter(Boolean));
    const warnings: string[] = [];
    let duplicateCount = 0;
    let duplicateOptionCount = 0;
    const draftQuestions: QuizQuestionSnapshot[] = [];
    const now = new Date().toISOString();
    const defaultPts =
      Math.round(((Number(maxScore) || 10) / Math.max(1, rawList.length)) * 4) / 4;

    for (let i = 0; i < rawList.length; i++) {
      const rec = (
        rawList[i] && typeof rawList[i] === 'object' ? rawList[i] : {}
      ) as Record<string, unknown>;
      const promptText = String(rec.prompt || '').trim();
      if (!promptText) continue;

      const pKey = normalizePromptKey(promptText);
      if (seenPrompts.has(pKey)) {
        duplicateCount++;
        continue;
      }
      seenPrompts.add(pKey);

      const rawType = String(rec.type || 'single_choice') as QuizQuestionType;
      const qType: QuizQuestionType = (
        [
          'single_choice',
          'multiple_choice',
          'true_false',
          'fill_blank',
          'numeric',
          'matching',
          'ordering',
          'short_answer',
          'essay',
        ].includes(rawType)
          ? rawType
          : 'single_choice'
      ) as QuizQuestionType;

      const cogRaw = String(rec.cognitiveLevel || 'Thông hiểu');
      const cognitiveLevel: QuizCognitiveLevel = (
        ['Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao'].includes(cogRaw)
          ? cogRaw
          : 'Thông hiểu'
      ) as QuizCognitiveLevel;

      const snap: QuizQuestionSnapshot = {
        id: `qai-${Date.now()}-${i}-${crypto.randomBytes(2).toString('hex')}`,
        quizId: 'draft',
        version: 1,
        orderIndex: draftQuestions.length + 1,
        type: qType,
        topicId: rec.topicId ? String(rec.topicId) : undefined,
        topic: String(rec.topic || topics[0]?.title || subject),
        cognitiveLevel,
        prompt: promptText,
        points: Math.max(0.25, defaultPts),
        explanation: String(rec.explanation || '').trim(),
        aiGenerated: true,
        createdAt: now,
        updatedAt: now,
      };

      if (qType === 'single_choice' || qType === 'multiple_choice') {
        const opts = Array.isArray(rec.options)
          ? rec.options.map((o) => cleanOptionPrefix(String(o))).filter(Boolean)
          : [];
        const uniqueOptTexts = new Set(opts.map((o) => o.toLowerCase()));
        if (uniqueOptTexts.size < opts.length) {
          duplicateOptionCount++;
          warnings.push(`Câu ${i + 1} có phương án trả lời bị trùng nhau, cần chỉnh sửa trước khi duyệt.`);
        }
        if (opts.length < 2) {
          warnings.push(`Câu ${i + 1} thiếu đủ phương án trả lời.`);
          continue;
        }
        snap.options = opts.slice(0, 6).map((text, idx) => ({
          id: `opt-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
          text,
        }));
        const indices = Array.isArray(rec.correctIndices)
          ? rec.correctIndices.map(Number).filter((idx) => idx >= 0 && idx < snap.options!.length)
          : [0];
        snap.correctOptionIds =
          indices.length > 0
            ? Array.from(new Set(indices.map((idx) => snap.options![idx].id)))
            : [snap.options[0].id];
        if (qType === 'single_choice') {
          snap.correctOptionIds = [snap.correctOptionIds[0]];
        }
        snap.multiChoiceGrading = qType === 'multiple_choice' ? 'partial' : 'all_or_nothing';

        if (qType === 'single_choice') {
          const ansOpt = snap.options.find((o) => o.id === snap.correctOptionIds?.[0]);
          if (ansOpt) {
            const check = verifyMathQuestionAnswer(promptText, ansOpt.text);
            if (check.checked && (check.hasZeroDenominator || check.isCorrect === false)) {
              snap.mathWarning = check.message || 'Kết quả AI cần kiểm tra lại.';
              warnings.push(
                `[Kiểm tra toán học] Câu "${promptText.slice(0, 40)}...": ${snap.mathWarning}`
              );
            }
          }
        }
      } else if (qType === 'true_false') {
        const st = Array.isArray(rec.statements) ? rec.statements : [];
        snap.statements = st.map((x, sIdx) => {
          const sRec = (x && typeof x === 'object' ? x : {}) as { text?: string; isTrue?: boolean };
          return {
            id: `tf-${sIdx + 1}-${crypto.randomBytes(2).toString('hex')}`,
            text: String(sRec.text || ''),
            isTrue: Boolean(sRec.isTrue),
          };
        });
      } else if (qType === 'numeric') {
        snap.numericAnswer = String(rec.numericAnswer || '').trim();
        snap.numericTolerance = 0;
        const check = verifyMathQuestionAnswer(promptText, snap.numericAnswer);
        if (check.checked && (check.hasZeroDenominator || check.isCorrect === false)) {
          snap.mathWarning = check.message || 'Kết quả số AI cần đối chiếu lại.';
          warnings.push(`[Kiểm tra toán học] Câu "${promptText.slice(0, 40)}...": ${snap.mathWarning}`);
        }
      } else if (qType === 'fill_blank' || qType === 'short_answer') {
        snap.acceptedAnswers = Array.isArray(rec.acceptedAnswers)
          ? rec.acceptedAnswers.map((a) => String(a).trim()).filter(Boolean)
          : [];
      } else if (qType === 'matching') {
        const mp = Array.isArray(rec.matchingPairs) ? rec.matchingPairs : [];
        snap.matchingPairs = mp.map((x, pIdx) => {
          const pRec = (x && typeof x === 'object' ? x : {}) as { left?: string; right?: string };
          return {
            id: `mp-${pIdx + 1}-${crypto.randomBytes(2).toString('hex')}`,
            left: String(pRec.left || ''),
            right: String(pRec.right || ''),
          };
        });
      } else if (qType === 'ordering') {
        const oi = Array.isArray(rec.orderingItems) ? rec.orderingItems : [];
        snap.orderingItems = oi.map((txt, oIdx) => ({
          id: `ord-${oIdx + 1}-${crypto.randomBytes(2).toString('hex')}`,
          text: String(txt || ''),
        }));
        snap.correctOrderIds = snap.orderingItems.map((i) => i.id);
      } else if (qType === 'essay') {
        snap.sampleAnswer = String(rec.sampleAnswer || '');
        snap.rubric = String(rec.rubric || '');
      }

      draftQuestions.push(snap);
    }

    if (duplicateCount > 0) {
      warnings.push(`Đã tự động loại bỏ ${duplicateCount} câu hỏi trùng lặp.`);
    }
    if (mode === 'fill_missing' && draftQuestions.length < targetCount) {
      warnings.push(
        `AI trả về ${draftQuestions.length}/${targetCount} câu còn thiếu. Giáo viên có thể tạo bổ sung thêm.`
      );
    }

    return {
      status: 200,
      body: {
        questions: draftQuestions,
        model,
        latencyMs,
        warnings,
        duplicateCount,
        duplicateOptionCount,
      },
    };
  } catch (err) {
    return formatGeminiErrorResponse(err, 'quiz-ai-generate');
  }
}

export async function handleQuizAiGradeEssay(rawBody: unknown): Promise<HandlerResult> {
  try {
    const { questionPrompt, rubric, sampleAnswer, studentAnswer, maxPoints } = (
      rawBody && typeof rawBody === 'object' ? rawBody : {}
    ) as {
      questionPrompt?: string;
      rubric?: string;
      sampleAnswer?: string;
      studentAnswer?: string;
      maxPoints?: number;
    };
    const safeMax = Math.max(0.25, Number(maxPoints) || 1);
    const prompt = `Hãy đánh giá câu trả lời tự luận sau theo thang điểm tối đa ${safeMax} điểm:
- Đề bài: ${questionPrompt || '(Không có)'}
- Đáp án mẫu: ${sampleAnswer || 'Không có'}
- Tiêu chí (rubric): ${rubric || 'Độ chính xác kiến thức và trình bày mạch lạc'}
- Bài làm học sinh: ${studentAnswer || '(Trống)'}

Trả về JSON gồm: suggestedScore (số từ 0 đến ${safeMax}), feedback (nhận xét ngắn gọn bằng tiếng Việt mang tính xây dựng).`;

    const { data, model } = await generateStructuredJson<{
      suggestedScore: number;
      feedback: string;
    }>({
      operationName: 'quiz-grade-essay',
      input: prompt,
      systemInstruction: 'Bạn là giáo viên Việt Nam chấm bài công tâm dựa trên rubric.',
      schema: {
        type: 'object',
        properties: {
          suggestedScore: { type: 'number' },
          feedback: { type: 'string' },
        },
        required: ['suggestedScore', 'feedback'],
      },
      thinkingLevel: 'minimal',
      timeoutMs: 30_000,
    });

    const score = Math.min(
      safeMax,
      Math.max(0, Math.round(Number(data?.suggestedScore || 0) * 4) / 4)
    );
    return {
      status: 200,
      body: {
        suggestedScore: score,
        feedback: String(data?.feedback || 'Cần giáo viên rà soát thêm.'),
        model,
      },
    };
  } catch (err) {
    return formatGeminiErrorResponse(err, 'quiz-grade-essay');
  }
}

export async function generateQuizStudentFeedbackText(params: {
  studentName: string;
  quizTitle: string;
  totalScore: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  weakTopics: string[];
  wrongSummary: string;
}): Promise<{ feedback: string; model: string }> {
  const prompt = `Học sinh ${params.studentName} vừa hoàn thành bài kiểm tra "${
    params.quizTitle || 'Quiz'
  }" đạt ${params.totalScore}/${params.maxScore} điểm (đúng ${params.correctCount}, sai ${
    params.wrongCount
  }, bỏ trống ${params.blankCount}).
Các câu sai/bỏ trống tiêu biểu:
${params.wrongSummary || 'Không có câu sai!'}
Chủ đề cần củng cố: ${params.weakTopics.join(', ') || 'Không có'}.

Hãy viết một nhận xét khích lệ ngắn gọn (4-6 câu bằng tiếng Việt), chỉ rõ kiến thức cần ôn tập và gợi ý cách luyện tập cụ thể.`;

  const { text, model } = await generatePlainText({
    operationName: 'quiz-student-feedback',
    input: prompt,
    systemInstruction: 'Bạn là trợ lý học tập thân thiện, súc tích bằng tiếng Việt.',
    thinkingLevel: 'minimal',
    timeoutMs: 25_000,
  });

  return { feedback: text.trim(), model };
}
