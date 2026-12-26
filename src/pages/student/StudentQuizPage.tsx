import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Clock,
  CheckCircle2,
  CheckSquare,
  Square,
  Circle,
  Flag,
  Radio,
  Sparkles,
  WifiOff,
  ArrowUp,
  ArrowDown,
  Lock,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { QuizApi, QuizApiError } from '../../services/quizApi';
import {
  QUIZ_QUESTION_TYPE_LABELS,
  QUIZ_STATUS_LABELS,
  QuizAnswerPayload,
  QuizAttemptRecord,
  QuizDefinition,
  QuizResultRecord,
  StudentQuizQuestionDTO,
} from '../../types/quizDomain';
import { CyberPanel, CyberButton } from '../../components/cyber';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { MathRenderer } from '../../components/common/MathRenderer';
import { Modal } from '../../components/common/Modal';

const DRAFT_STORAGE_PREFIX = 'sc_quiz_offline_draft_';

function hasAnswerValue(ans: QuizAnswerPayload | undefined): boolean {
  if (!ans) return false;
  return Boolean(
    (ans.selectedOptionIds && ans.selectedOptionIds.length > 0) ||
      (ans.booleanMap && Object.keys(ans.booleanMap).length > 0) ||
      (ans.textValue && ans.textValue.trim()) ||
      (ans.matchingMap && Object.keys(ans.matchingMap).length > 0) ||
      (ans.orderIds && ans.orderIds.length > 0)
  );
}

export const StudentQuizPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { success, warning, error: toastError } = useToast();

  const [quizzes, setQuizzes] = useState<QuizDefinition[]>([]);
  const [attemptsSummary, setAttemptsSummary] = useState<
    Record<string, { attemptsUsed: number; bestScore: number | null; activeAttemptId: string | null }>
  >({});
  const [loadingList, setLoadingList] = useState(true);

  // Live join state
  const [joinCode, setJoinCode] = useState('');
  const [joiningLive, setJoiningLive] = useState(false);

  // Passcode prompt
  const [passcodeQuiz, setPasscodeQuiz] = useState<{
    quiz: QuizDefinition;
    sessionCode?: string;
  } | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');

  // Active taking state
  const [activeQuiz, setActiveQuiz] = useState<QuizDefinition | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<QuizAttemptRecord | null>(null);
  const [questions, setQuestions] = useState<StudentQuizQuestionDTO[]>([]);
  const [answers, setAnswers] = useState<Record<string, QuizAnswerPayload>>({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(new Set());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [savingStatus, setSavingStatus] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Result state
  const [finishedResult, setFinishedResult] = useState<QuizResultRecord | null>(null);
  const [scoreHidden, setScoreHidden] = useState(false);
  const [reviewQuestions, setReviewQuestions] = useState<StudentQuizQuestionDTO[]>([]);
  const [aiFeedback, setAiFeedback] = useState<string | null>(null);
  const [loadingAiFeedback, setLoadingAiFeedback] = useState(false);

  const submitLockRef = useRef(false);
  const debounceTimersRef = useRef<Record<string, number>>({});

  const loadList = async () => {
    if (!currentUser) return;
    setLoadingList(true);
    try {
      const resp = await QuizApi.list(currentUser);
      setQuizzes(resp.items || []);
      setAttemptsSummary(resp.myAttemptsSummary || {});
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không tải được danh sách bài kiểm tra.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadList();
  }, [currentUser]);

  // Countdown synchronized strictly with server expiresAt
  useEffect(() => {
    if (!activeAttempt || finishedResult || scoreHidden) return;
    const tick = () => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(activeAttempt.expiresAt).getTime() - Date.now()) / 1000)
      );
      setTimeLeft(remaining);
      if (remaining <= 0 && activeQuiz?.settings.autoSubmitOnTimeout && !submitLockRef.current) {
        handleSubmitQuiz(true);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeAttempt?.id, activeAttempt?.expiresAt, finishedResult, scoreHidden]);

  const enterAttempt = (resp: {
    attempt: QuizAttemptRecord;
    quiz: QuizDefinition;
    remainingSeconds: number;
    questions: StudentQuizQuestionDTO[];
    answers: Record<string, QuizAnswerPayload>;
    flaggedIds: string[];
    result?: QuizResultRecord | null;
  }) => {
    // Merge any unsynced offline draft saved locally for this attempt
    let mergedAnswers = { ...(resp.answers || {}) };
    try {
      const cached = localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${resp.attempt.id}`);
      if (cached) {
        const parsed = JSON.parse(cached) as Record<string, QuizAnswerPayload>;
        mergedAnswers = { ...mergedAnswers, ...parsed };
      }
    } catch {
      // ignore local storage errors
    }

    setActiveQuiz(resp.quiz);
    setActiveAttempt(resp.attempt);
    setQuestions(resp.questions || []);
    setAnswers(mergedAnswers);
    setFlaggedIds(new Set(resp.flaggedIds || []));
    setTimeLeft(resp.remainingSeconds);
    setCurrentIdx(0);
    setFinishedResult(resp.result || null);
    setScoreHidden(false);
    setReviewQuestions([]);
    setAiFeedback(null);
    submitLockRef.current = false;
  };

  const handleStartQuiz = async (
    quiz: QuizDefinition,
    opts?: { passcode?: string; sessionCode?: string }
  ) => {
    if (quiz.settings.hasPasscode && !opts?.passcode) {
      setPasscodeInput('');
      setPasscodeQuiz({ quiz, sessionCode: opts?.sessionCode });
      return;
    }
    try {
      const resp = await QuizApi.startAttempt(currentUser, quiz.id, opts);
      setPasscodeQuiz(null);
      enterAttempt(resp);
      if (resp.resumed) {
        success('Đã khôi phục bài làm đang dở từ máy chủ!');
      }
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không thể bắt đầu bài kiểm tra.');
    }
  };

  const handleJoinLiveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setJoiningLive(true);
    try {
      const resp = await QuizApi.joinSession(currentUser, joinCode.trim());
      success(`Đã vào phòng Quiz "${resp.quiz.title}"!`);
      await handleStartQuiz(resp.quiz, { sessionCode: resp.session.sessionCode });
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Mã phòng không hợp lệ.');
    } finally {
      setJoiningLive(false);
    }
  };

  const persistAnswerToBackend = (
    questionId: string,
    answer: QuizAnswerPayload,
    flagged?: boolean
  ) => {
    if (!activeAttempt || !currentUser) return;
    // Save offline copy immediately for reload/network recovery
    try {
      const nextAll = { ...answers, [questionId]: answer };
      localStorage.setItem(`${DRAFT_STORAGE_PREFIX}${activeAttempt.id}`, JSON.stringify(nextAll));
    } catch {
      // ignore storage quota errors
    }

    if (debounceTimersRef.current[questionId]) {
      window.clearTimeout(debounceTimersRef.current[questionId]);
    }
    setSavingStatus('saving');
    debounceTimersRef.current[questionId] = window.setTimeout(async () => {
      try {
        const res = await QuizApi.saveAnswer(currentUser, activeAttempt.id, {
          questionId,
          answer,
          flaggedForReview: flagged,
        });
        setTimeLeft(res.remainingSeconds);
        setSavingStatus('saved');
      } catch (err: unknown) {
        if (err instanceof QuizApiError && (err.locked || err.timedOut)) {
          warning(err.message);
          handleSubmitQuiz(true);
        } else {
          setSavingStatus('offline');
        }
      }
    }, 350);
  };

  const updateAnswer = (qId: string, nextAnswer: QuizAnswerPayload) => {
    setAnswers((prev) => ({ ...prev, [qId]: nextAnswer }));
    persistAnswerToBackend(qId, nextAnswer);
  };

  const toggleFlag = (qId: string) => {
    setFlaggedIds((prev) => {
      const next = new Set(prev);
      const willFlag = !next.has(qId);
      if (willFlag) next.add(qId);
      else next.delete(qId);
      persistAnswerToBackend(qId, answers[qId] || {}, willFlag);
      return next;
    });
  };

  const handleSubmitQuiz = async (auto = false) => {
    if (!activeAttempt || submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setConfirmSubmitOpen(false);
    try {
      const resp = await QuizApi.submitAttempt(currentUser, activeAttempt.id, {
        answers,
        idempotencyKey: `sub-${activeAttempt.id}`,
      });
      try {
        localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${activeAttempt.id}`);
      } catch {
        // ignore
      }
      setReviewQuestions(resp.reviewQuestions || []);
      if (resp.scoreHidden) {
        setScoreHidden(true);
        setFinishedResult(null);
      } else {
        setFinishedResult(resp.result);
        if (resp.result && !auto) {
          confetti({ particleCount: 65, spread: 70, origin: { y: 0.6 } });
        }
      }
      success(
        resp.timedOut
          ? 'Hết giờ làm bài! Hệ thống đã tự động khóa và chấm điểm.'
          : resp.alreadySubmitted
          ? 'Bài làm đã được ghi nhận trước đó.'
          : 'Đã nộp bài kiểm tra thành công!'
      );
      loadList();
    } catch (err: unknown) {
      submitLockRef.current = false;
      toastError(err instanceof Error ? err.message : 'Lỗi nộp bài. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestAiFeedback = async () => {
    if (!finishedResult) return;
    setLoadingAiFeedback(true);
    try {
      const { feedback } = await QuizApi.getStudentFeedback(currentUser, finishedResult.id);
      setAiFeedback(feedback);
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không tải được nhận xét AI.');
    } finally {
      setLoadingAiFeedback(false);
    }
  };

  const answeredCount = useMemo(
    () => questions.filter((q) => hasAnswerValue(answers[q.id])).length,
    [questions, answers]
  );

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  const renderQuestionInput = (q: StudentQuizQuestionDTO) => {
    const ans = answers[q.id] || {};

    if (q.type === 'single_choice' || q.type === 'multiple_choice') {
      const isMulti = q.type === 'multiple_choice';
      const chosen = ans.selectedOptionIds || [];
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(q.options || []).map((opt, idx) => {
            const checked = chosen.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  const nextIds = isMulti
                    ? checked
                      ? chosen.filter((x) => x !== opt.id)
                      : [...chosen, opt.id]
                    : [opt.id];
                  updateAnswer(q.id, { selectedOptionIds: nextIds });
                }}
                className={`p-3.5 border text-xs font-medium text-left flex items-start gap-2.5 cursor-pointer transition-all ${
                  checked
                    ? isMulti
                      ? 'border-[#A45CFF] bg-[#A45CFF]/20 text-[#F4F7FF]'
                      : 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#F4F7FF]'
                    : 'border-[#245078] bg-[#081A35] text-[#A9BCD5] hover:border-[#00D9FF]/50 hover:text-[#F4F7FF]'
                }`}
              >
                {isMulti ? (
                  checked ? (
                    <CheckSquare className="w-4 h-4 text-[#C79BFF] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-[#A9BCD5]/60 shrink-0 mt-0.5" />
                  )
                ) : checked ? (
                  <CheckCircle2 className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-[#A9BCD5]/60 shrink-0 mt-0.5" />
                )}
                <span>
                  <strong className="mr-1.5 text-[#65BFFF]">{String.fromCharCode(65 + idx)}.</strong>
                  <MathRenderer text={opt.text} />
                </span>
              </button>
            );
          })}
        </div>
      );
    }

    if (q.type === 'true_false') {
      const bm = ans.booleanMap || {};
      return (
        <div className="space-y-2">
          {(q.statements || []).map((st, idx) => (
            <div
              key={st.id}
              className="p-3 bg-[#081A35] border border-[#245078] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <span className="text-[#F4F7FF]">
                <strong className="text-[#00D9FF] mr-1.5">{idx + 1}.</strong>
                <MathRenderer text={st.text} />
              </span>
              <div className="flex gap-2 shrink-0">
                {[true, false].map((val) => {
                  const active = bm[st.id] === val;
                  return (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => updateAnswer(q.id, { booleanMap: { ...bm, [st.id]: val } })}
                      className={`px-3 py-1 border text-[11px] font-bold cursor-pointer ${
                        active
                          ? val
                            ? 'bg-[#18D9A0]/20 border-[#18D9A0] text-[#18D9A0]'
                            : 'bg-[#FF4D9D]/20 border-[#FF4D9D] text-[#FF8DC2]'
                          : 'bg-[#102746] border-[#245078] text-[#A9BCD5]'
                      }`}
                    >
                      {val ? 'Đúng' : 'Sai'}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (q.type === 'numeric' || q.type === 'fill_blank' || q.type === 'short_answer') {
      return (
        <div className="space-y-1.5">
          <input
            type="text"
            value={ans.textValue || ''}
            onChange={(e) => updateAnswer(q.id, { textValue: e.target.value })}
            placeholder={
              q.type === 'numeric'
                ? 'Nhập kết quả số hoặc phân số (VD: 1/2, 0.5, -3)...'
                : 'Nhập câu trả lời ngắn gọn...'
            }
            className="w-full max-w-md text-sm font-mono bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-3 outline-none"
          />
          {q.type === 'numeric' && (
            <p className="text-[11px] text-[#96A3B8]">
              Hệ thống tự nhận diện giá trị tương đương (ví dụ: 1/2, 2/4 và 0,5).
            </p>
          )}
        </div>
      );
    }

    if (q.type === 'matching') {
      const mm = ans.matchingMap || {};
      return (
        <div className="space-y-2">
          {(q.matchingLeftItems || []).map((left, idx) => (
            <div
              key={left.id}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center p-2.5 bg-[#081A35] border border-[#245078] text-xs"
            >
              <div className="text-[#F4F7FF]">
                <strong className="text-[#00D9FF] mr-1.5">{idx + 1}.</strong>
                <MathRenderer text={left.text} />
              </div>
              <select
                value={mm[left.id] || ''}
                onChange={(e) =>
                  updateAnswer(q.id, { matchingMap: { ...mm, [left.id]: e.target.value } })
                }
                className="bg-[#102746] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              >
                <option value="">-- Chọn đáp án nối --</option>
                {(q.matchingRightChoices || []).map((rc) => (
                  <option key={rc.id} value={rc.id}>
                    {rc.text}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      );
    }

    if (q.type === 'ordering') {
      const items = q.orderingItems || [];
      const currentOrder =
        ans.orderIds && ans.orderIds.length === items.length
          ? ans.orderIds
          : items.map((i) => i.id);
      const move = (idx: number, dir: -1 | 1) => {
        const target = idx + dir;
        if (target < 0 || target >= currentOrder.length) return;
        const next = [...currentOrder];
        [next[idx], next[target]] = [next[target], next[idx]];
        updateAnswer(q.id, { orderIds: next });
      };
      return (
        <div className="space-y-2">
          {currentOrder.map((id, idx) => {
            const item = items.find((x) => x.id === id);
            if (!item) return null;
            return (
              <div
                key={id}
                className="p-2.5 bg-[#081A35] border border-[#245078] flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-[#F4F7FF]">
                  <strong className="font-mono text-[#00D9FF] mr-2">#{idx + 1}</strong>
                  <MathRenderer text={item.text} />
                </span>
                <div className="flex gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                    className="p-1 bg-[#102746] border border-[#245078] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === currentOrder.length - 1}
                    onClick={() => move(idx, 1)}
                    className="p-1 bg-[#102746] border border-[#245078] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // Essay
    return (
      <textarea
        rows={5}
        value={ans.textValue || ''}
        onChange={(e) => updateAnswer(q.id, { textValue: e.target.value })}
        placeholder="Trình bày lời giải chi tiết của bạn tại đây..."
        className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-3 outline-none"
      />
    );
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <Breadcrumb
        items={[
          { label: 'Cổng Học Sinh', path: '/student/dashboard' },
          { label: 'Kiểm tra trực tuyến' },
        ]}
      />

      {!activeQuiz ? (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF]">
                Kiểm Tra &amp; Quiz Trực Tuyến
              </h1>
              <p className="text-xs text-[#A9BCD5] mt-1">
                Đồng hồ kiểm soát từ máy chủ, tự động lưu đáp án và chấm điểm chính xác ngay sau khi nộp bài
              </p>
            </div>
          </div>

          {/* Join Live Quiz Room by Code */}
          <CyberPanel surface="card" padding="md">
            <form onSubmit={handleJoinLiveRoom} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#F5E900] shrink-0">
                <Radio className="w-4 h-4" /> Tham gia Quiz trực tiếp:
              </div>
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Nhập mã phòng (VD: AB12CD)"
                className="flex-1 text-sm font-mono uppercase tracking-widest bg-[#081A35] text-[#00D9FF] border border-[#245078] focus:border-[#00D9FF] px-3 py-2 outline-none"
              />
              <CyberButton type="submit" variant="primary" size="sm" disabled={joiningLive || !joinCode.trim()}>
                {joiningLive ? 'Đang vào...' : 'Vào phòng'}
              </CyberButton>
            </form>
          </CyberPanel>

          {loadingList ? (
            <div className="py-12 text-center text-xs text-[#A9BCD5]">Đang tải bài kiểm tra...</div>
          ) : quizzes.length === 0 ? (
            <CyberPanel surface="card" padding="lg" className="text-center text-xs text-[#A9BCD5]">
              Hiện chưa có bài kiểm tra nào được giao cho lớp của bạn.
            </CyberPanel>
          ) : (
            <div className="space-y-3">
              {quizzes.map((quiz) => {
                const sum = attemptsSummary[quiz.id];
                const maxAtt = quiz.settings.allowRetry ? quiz.settings.maxAttempts : 1;
                const canStart =
                  quiz.status === 'live' && (Boolean(sum?.activeAttemptId) || (sum?.attemptsUsed || 0) < maxAtt);
                return (
                  <CyberPanel
                    key={quiz.id}
                    surface="card"
                    hoverable
                    padding="md"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-bold text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/40 px-2 py-0.5 uppercase">
                          {quiz.subject}
                        </span>
                        <span className="text-[10px] font-bold text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/40 px-2 py-0.5">
                          {QUIZ_STATUS_LABELS[quiz.status]}
                        </span>
                        {quiz.settings.hasPasscode && (
                          <span className="text-[10px] text-[#F5E900] flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Có mật mã
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#F4F7FF]">{quiz.title}</h3>
                      <div className="flex items-center gap-3 text-xs text-[#A9BCD5] flex-wrap">
                        <span>Thời gian: <strong className="font-mono text-[#65BFFF]">{quiz.durationMinutes} phút</strong></span>
                        <span>· {quiz.questionCount} câu</span>
                        <span>· Lượt: <strong className="font-mono">{sum?.attemptsUsed || 0}/{maxAtt}</strong></span>
                        {sum?.bestScore !== null && sum?.bestScore !== undefined && (
                          <span>· Cao nhất: <strong className="font-mono text-[#18D9A0]">{sum.bestScore}/{quiz.maxScore}đ</strong></span>
                        )}
                      </div>
                    </div>

                    <CyberButton
                      variant={sum?.activeAttemptId ? 'green' : 'primary'}
                      size="md"
                      disabled={!canStart}
                      onClick={() => handleStartQuiz(quiz)}
                    >
                      {sum?.activeAttemptId
                        ? 'Tiếp tục làm bài →'
                        : quiz.status === 'ended'
                        ? 'Đã kết thúc'
                        : !canStart
                        ? 'Hết lượt'
                        : 'Bắt đầu làm bài →'}
                    </CyberButton>
                  </CyberPanel>
                );
              })}
            </div>
          )}
        </>
      ) : scoreHidden ? (
        <CyberPanel surface="card" padding="lg" className="text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-[#18D9A0] mx-auto" />
          <h2 className="text-xl font-bold text-[#F4F7FF]">Đã nộp bài thành công!</h2>
          <p className="text-xs text-[#A9BCD5]">
            Giáo viên chưa bật hiển thị điểm ngay sau khi nộp. Kết quả sẽ được công bố sau.
          </p>
          <CyberButton variant="primary" size="md" onClick={() => setActiveQuiz(null)}>
            Quay về danh sách
          </CyberButton>
        </CyberPanel>
      ) : finishedResult ? (
        /* RESULT SCREEN */
        <CyberPanel surface="card" padding="lg" className="space-y-6">
          <div className="text-center space-y-2">
            <CheckCircle2 className="w-12 h-12 text-[#18D9A0] mx-auto" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#00D9FF]">
              Kết Quả Bài Kiểm Tra
            </span>
            <h2 className="text-xl font-cyber font-bold text-[#F4F7FF]">{activeQuiz.title}</h2>
            <div className="inline-block px-8 py-4 bg-[#081A35] border border-[#18D9A0]/50 mt-2">
              <span className="text-4xl font-mono font-bold text-[#18D9A0]">
                {finishedResult.totalScore}
              </span>
              <span className="text-lg text-[#A9BCD5]"> / {finishedResult.maxScore}</span>
            </div>
            {finishedResult.needsTeacherReview && (
              <p className="text-xs text-[#F5E900]">
                * Bài làm có câu tự luận đang chờ giáo viên chấm bổ sung.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center text-xs">
            {[
              { label: 'Đúng', value: finishedResult.correctCount, color: 'text-[#18D9A0]' },
              { label: 'Sai', value: finishedResult.wrongCount, color: 'text-[#FF8DC2]' },
              { label: 'Bỏ trống', value: finishedResult.blankCount, color: 'text-[#96A3B8]' },
              { label: 'Chính xác', value: `${finishedResult.accuracyPercent}%`, color: 'text-[#00D9FF]' },
              {
                label: 'Thời gian',
                value: `${Math.floor(finishedResult.elapsedSeconds / 60)}p ${finishedResult.elapsedSeconds % 60}s`,
                color: 'text-[#F5E900]',
              },
            ].map((item) => (
              <div key={item.label} className="p-2.5 bg-[#081A35] border border-[#245078]">
                <div className="text-[10px] text-[#A9BCD5]">{item.label}</div>
                <div className={`text-base font-mono font-bold ${item.color}`}>{item.value}</div>
              </div>
            ))}
          </div>

          {/* Topic Breakdown */}
          {finishedResult.topicBreakdown.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-cyber font-bold text-[#00D9FF] uppercase">
                Kết quả theo từng chủ đề
              </h4>
              <div className="space-y-1.5">
                {finishedResult.topicBreakdown.map((tb) => (
                  <div key={tb.topic} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#F4F7FF]">{tb.topic}</span>
                      <span className="font-mono text-[#18D9A0]">
                        {tb.accuracyPercent}% ({tb.earnedPoints}/{tb.maxPoints}đ)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#081A35] overflow-hidden">
                      <div
                        className={`h-full ${tb.accuracyPercent >= 60 ? 'bg-[#18D9A0]' : 'bg-[#FF4D9D]'}`}
                        style={{ width: `${tb.accuracyPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Weak topics & AI Study Feedback */}
          <div className="p-4 bg-[#081A35] border border-[#A45CFF]/40 space-y-2.5 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-bold text-[#C79BFF] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> Nhận xét &amp; gợi ý ôn tập từ AI
              </span>
              {!aiFeedback && (
                <CyberButton
                  variant="outline"
                  size="sm"
                  disabled={loadingAiFeedback}
                  onClick={handleRequestAiFeedback}
                >
                  {loadingAiFeedback ? 'Đang phân tích...' : 'Xem gợi ý ôn tập'}
                </CyberButton>
              )}
            </div>
            {finishedResult.weakTopics.length > 0 && (
              <div className="text-[#F5E900]">
                Kiến thức cần ưu tiên ôn lại: <strong>{finishedResult.weakTopics.join(', ')}</strong>
              </div>
            )}
            {aiFeedback && <p className="text-[#F4F7FF] leading-relaxed whitespace-pre-wrap">{aiFeedback}</p>}
          </div>

          {/* Per-question review */}
          {reviewQuestions.length > 0 && (
            <div className="space-y-2.5 border-t border-[#245078] pt-4 max-h-96 overflow-y-auto pr-1">
              <h4 className="text-xs font-cyber font-bold text-[#00D9FF] uppercase">
                Chi tiết đáp án &amp; lời giải
              </h4>
              {reviewQuestions.map((q, idx) => {
                const qr = finishedResult.questionResults.find((x) => x.questionId === q.id);
                const statusColor =
                  qr?.status === 'correct'
                    ? 'border-[#18D9A0]/45 bg-[#18D9A0]/10'
                    : qr?.status === 'partial'
                    ? 'border-[#F5E900]/45 bg-[#F5E900]/10'
                    : 'border-[#FF4D9D]/45 bg-[#FF4D9D]/10';
                return (
                  <div key={q.id} className={`p-3 border text-xs space-y-1.5 ${statusColor}`}>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#F4F7FF] font-semibold">
                        Câu {idx + 1}: <MathRenderer text={q.prompt} />
                      </span>
                      <span className="font-mono font-bold shrink-0">
                        {qr?.earnedPoints ?? 0}/{qr?.maxPoints ?? q.points}đ
                      </span>
                    </div>
                    {q.explanation && (
                      <div className="text-[11px] text-[#A9BCD5] italic border-t border-[#245078]/50 pt-1">
                        <strong className="not-italic text-[#00D9FF]">Lời giải:</strong>{' '}
                        <MathRenderer text={q.explanation} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-center">
            <CyberButton variant="primary" size="md" onClick={() => setActiveQuiz(null)}>
              Hoàn tất &amp; về danh sách
            </CyberButton>
          </div>
        </CyberPanel>
      ) : (
        /* TAKING QUIZ SCREEN */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Main question area */}
          <div className="lg:col-span-8 space-y-4">
            <CyberPanel surface="card" padding="md" className="space-y-4">
              {/* Top header */}
              <div className="flex items-center justify-between gap-3 flex-wrap border-b border-[#245078] pb-3">
                <div>
                  <span className="text-[10px] font-bold text-[#00D9FF] uppercase">{activeQuiz.subject}</span>
                  <h2 className="text-base font-bold text-[#F4F7FF]">{activeQuiz.title}</h2>
                </div>
                <div className="flex items-center gap-2">
                  {savingStatus === 'offline' && (
                    <span className="text-[11px] text-[#F5E900] flex items-center gap-1">
                      <WifiOff className="w-3.5 h-3.5" /> Lưu tạm cục bộ
                    </span>
                  )}
                  {savingStatus === 'saved' && (
                    <span className="text-[11px] text-[#18D9A0]">✓ Đã lưu</span>
                  )}
                  <div
                    className={`flex items-center gap-1.5 px-3 py-1.5 border font-mono font-bold text-sm tabular-nums ${
                      timeLeft < 60
                        ? 'bg-[#FF4D9D]/20 border-[#FF4D9D] text-[#FF8DC2]'
                        : 'bg-[#F5E900]/15 border-[#F5E900]/50 text-[#F5E900]'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
                  </div>
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-[#A9BCD5]">
                  <span>Tiến độ: {answeredCount}/{questions.length} câu đã trả lời</span>
                  <span className="font-mono">
                    {questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#081A35]">
                  <div
                    className="h-full bg-[#18D9A0] transition-all"
                    style={{
                      width: `${questions.length > 0 ? (answeredCount / questions.length) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>

              {/* Questions body */}
              {activeQuiz.settings.displayMode === 'all' ? (
                <div className="space-y-5">
                  {questions.map((q, idx) => (
                    <div key={q.id} className="p-4 bg-[#06111D] border border-[#245078] space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold text-[#F4F7FF]">
                          <span className="text-[#00D9FF] font-mono mr-1.5">Câu {idx + 1}:</span>
                          <MathRenderer text={q.prompt} />
                        </div>
                        {activeQuiz.settings.allowFlagReview && (
                          <button
                            type="button"
                            onClick={() => toggleFlag(q.id)}
                            className={`p-1.5 border text-[11px] shrink-0 cursor-pointer ${
                              flaggedIds.has(q.id)
                                ? 'bg-[#F5E900]/20 border-[#F5E900] text-[#F5E900]'
                                : 'bg-[#081A35] border-[#245078] text-[#A9BCD5]'
                            }`}
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {renderQuestionInput(q)}
                    </div>
                  ))}
                </div>
              ) : (
                questions[currentIdx] && (() => {
                  const q = questions[currentIdx];
                  const isFlagged = flaggedIds.has(q.id);
                  return (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-xs text-[#A9BCD5] flex-wrap gap-2">
                        <span className="font-mono font-bold text-[#00D9FF]">
                          Câu {currentIdx + 1} / {questions.length} ({q.points}đ)
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-[#102746] border border-[#245078]">
                            {QUIZ_QUESTION_TYPE_LABELS[q.type]}
                          </span>
                          {activeQuiz.settings.allowFlagReview && (
                            <button
                              type="button"
                              onClick={() => toggleFlag(q.id)}
                              className={`px-2.5 py-1 border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                isFlagged
                                  ? 'bg-[#F5E900]/20 border-[#F5E900] text-[#F5E900]'
                                  : 'bg-[#081A35] border-[#245078] text-[#A9BCD5]'
                              }`}
                            >
                              <Flag className="w-3 h-3" /> {isFlagged ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="p-4 bg-[#06111D] border border-[#245078] text-sm font-semibold text-[#F4F7FF] leading-relaxed whitespace-pre-wrap">
                        <MathRenderer text={q.prompt} />
                      </div>

                      {renderQuestionInput(q)}

                      <div className="flex items-center justify-between pt-3 border-t border-[#245078]">
                        <CyberButton
                          variant="outline"
                          size="sm"
                          disabled={!activeQuiz.settings.allowBackNavigation || currentIdx === 0}
                          onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                        >
                          ← Câu trước
                        </CyberButton>
                        {currentIdx < questions.length - 1 ? (
                          <CyberButton
                            variant="primary"
                            size="sm"
                            onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                          >
                            Câu tiếp →
                          </CyberButton>
                        ) : (
                          <CyberButton
                            variant="green"
                            size="sm"
                            icon={<CheckCircle2 className="w-4 h-4" />}
                            onClick={() => setConfirmSubmitOpen(true)}
                          >
                            Nộp bài
                          </CyberButton>
                        )}
                      </div>
                    </div>
                  );
                })()
              )}
            </CyberPanel>
          </div>

          {/* Right: Question Navigator Palette */}
          <div className="lg:col-span-4 space-y-3">
            <CyberPanel surface="card" padding="md" className="space-y-4">
              <h3 className="text-xs font-cyber font-bold text-[#00D9FF] uppercase">
                Bảng điều hướng câu hỏi
              </h3>

              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIdx && activeQuiz.settings.displayMode === 'one_by_one';
                  const isFlagged = flaggedIds.has(q.id);
                  const isAnswered = hasAnswerValue(answers[q.id]);

                  // Requested status colors: Blue=current, Yellow=flagged, Green=answered, Gray=unanswered
                  const cls = isCurrent
                    ? 'bg-blue-600 border-blue-400 text-white'
                    : isFlagged
                    ? 'bg-yellow-500/25 border-yellow-400 text-yellow-200'
                    : isAnswered
                    ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                    : 'bg-slate-700/40 border-slate-500/60 text-slate-300';

                  return (
                    <button
                      key={q.id}
                      type="button"
                      disabled={
                        !activeQuiz.settings.allowBackNavigation &&
                        idx < currentIdx &&
                        activeQuiz.settings.displayMode === 'one_by_one'
                      }
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-9 border font-mono text-xs font-bold cursor-pointer transition-all disabled:opacity-40 ${cls}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[10px] text-[#A9BCD5] pt-2 border-t border-[#245078]">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 bg-slate-700/60 border border-slate-500 inline-block" /> Chưa trả lời
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 bg-emerald-600/40 border border-emerald-400 inline-block" /> Đã trả lời
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 bg-yellow-500/35 border border-yellow-400 inline-block" /> Xem lại
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 bg-blue-600 border border-blue-400 inline-block" /> Đang làm
                </span>
              </div>

              <CyberButton
                variant="green"
                size="md"
                className="w-full"
                disabled={isSubmitting}
                icon={<CheckCircle2 className="w-4 h-4" />}
                onClick={() => setConfirmSubmitOpen(true)}
              >
                {isSubmitting ? 'Đang nộp bài...' : 'Nộp Bài Kiểm Tra'}
              </CyberButton>
            </CyberPanel>
          </div>
        </div>
      )}

      {/* Passcode Modal */}
      <Modal
        isOpen={Boolean(passcodeQuiz)}
        onClose={() => setPasscodeQuiz(null)}
        title="Nhập mật mã tham gia Quiz"
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (passcodeQuiz) {
              handleStartQuiz(passcodeQuiz.quiz, {
                passcode: passcodeInput,
                sessionCode: passcodeQuiz.sessionCode,
              });
            }
          }}
          className="space-y-3"
        >
          <p className="text-xs text-[#A9BCD5]">
            Bài kiểm tra <strong className="text-[#F4F7FF]">{passcodeQuiz?.quiz.title}</strong> yêu cầu mật mã.
          </p>
          <input
            type="password"
            autoFocus
            required
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder="Nhập mật mã..."
            className="w-full text-sm bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
          />
          <div className="flex justify-end gap-2">
            <CyberButton variant="outline" size="sm" onClick={() => setPasscodeQuiz(null)}>
              Hủy
            </CyberButton>
            <CyberButton type="submit" variant="primary" size="sm">
              Xác nhận &amp; vào làm bài
            </CyberButton>
          </div>
        </form>
      </Modal>

      {/* Confirm Submit Modal */}
      <Modal
        isOpen={confirmSubmitOpen}
        onClose={() => setConfirmSubmitOpen(false)}
        title="Xác nhận nộp bài"
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs text-[#A9BCD5]">
          <p>
            Bạn đã trả lời <strong className="text-[#18D9A0]">{answeredCount}/{questions.length}</strong> câu hỏi.
          </p>
          {answeredCount < questions.length && (
            <div className="p-2.5 bg-[#F5E900]/10 border border-[#F5E900]/40 text-[#F5E900] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Còn {questions.length - answeredCount} câu chưa trả lời. Sau khi nộp không thể chỉnh sửa lại.
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-[#245078]">
            <CyberButton variant="outline" size="sm" onClick={() => setConfirmSubmitOpen(false)}>
              Kiểm tra lại
            </CyberButton>
            <CyberButton variant="green" size="sm" disabled={isSubmitting} onClick={() => handleSubmitQuiz(false)}>
              Nộp bài ngay
            </CyberButton>
          </div>
        </div>
      </Modal>
    </div>
  );
};
