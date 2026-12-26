import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  BarChart3,
  AlertTriangle,
  Radio,
  Sparkles,
  CheckCircle2,
  Play,
  Square,
  Users,
  Trophy,
  FileText,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { QuizApi } from '../../services/quizApi';
import {
  QUIZ_QUESTION_TYPE_LABELS,
  QuizDefinition,
  QuizQuestionGradingResult,
  QuizQuestionSnapshot,
  QuizReportDTO,
  QuizResultRecord,
  QuizSessionRecord,
} from '../../types/quizDomain';
import { CyberPanel, CyberButton, Breadcrumb } from '../../components/cyber';
import { Modal } from '../../components/common/Modal';
import { MathRenderer } from '../../components/common/MathRenderer';

export const QuizReportPage: React.FC = () => {
  const { id: quizId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { currentUser } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'overview' | 'questions' | 'students' | 'live'>(
    searchParams.get('tab') === 'live' ? 'live' : 'overview'
  );
  const [loading, setLoading] = useState(true);
  const [quiz, setQuiz] = useState<QuizDefinition | null>(null);
  const [report, setReport] = useState<QuizReportDTO | null>(null);
  const [questions, setQuestions] = useState<QuizQuestionSnapshot[]>([]);
  const [sessions, setSessions] = useState<QuizSessionRecord[]>([]);
  const [activeSession, setActiveSession] = useState<QuizSessionRecord | null>(null);
  const [leaderboard, setLeaderboard] = useState<QuizSessionRecord['participants']>([]);

  // Essay grading modal
  const [gradingTarget, setGradingTarget] = useState<{
    result: QuizResultRecord;
    qr: QuizQuestionGradingResult;
    question: QuizQuestionSnapshot;
  } | null>(null);
  const [manualScore, setManualScore] = useState(0);
  const [manualComment, setManualComment] = useState('');
  const [aiGradingLoading, setAiGradingLoading] = useState(false);

  const loadData = async () => {
    if (!quizId || !currentUser) return;
    setLoading(true);
    try {
      const resp = await QuizApi.getReport(currentUser, quizId);
      setQuiz(resp.quiz);
      setReport(resp.report);
      setQuestions(resp.questions || []);
      setSessions(resp.sessions || []);
      if (resp.sessions?.length > 0) {
        setActiveSession((prev) => prev || resp.sessions[0]);
      }
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không tải được báo cáo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [quizId, currentUser]);

  // Poll live session status every 4 seconds when on Live tab
  useEffect(() => {
    if (tab !== 'live' || !activeSession || !currentUser) return;
    const fetchSess = () => {
      QuizApi.getSessionStatus(currentUser, activeSession.sessionCode)
        .then((res) => {
          setActiveSession(res.session);
          setLeaderboard(res.leaderboard || []);
        })
        .catch(() => {});
    };
    fetchSess();
    const timer = setInterval(fetchSess, 4000);
    return () => clearInterval(timer);
  }, [tab, activeSession?.sessionCode, currentUser]);

  const handleExport = async () => {
    if (!quizId || !quiz) return;
    try {
      await QuizApi.exportExcel(currentUser, quizId, `BaoCao_${quiz.code}.xlsx`);
      success('Đã xuất báo cáo Excel thành công!');
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Lỗi xuất file Excel.');
    }
  };

  const handleCreateLiveRoom = async () => {
    if (!quizId) return;
    try {
      const { session } = await QuizApi.createSession(currentUser, quizId);
      setSessions((prev) => [session, ...prev]);
      setActiveSession(session);
      success(`Đã tạo phòng Quiz trực tiếp: ${session.sessionCode}`);
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không tạo được phòng trực tiếp.');
    }
  };

  const handleLiveControl = async (action: 'start' | 'end' | 'toggle_leaderboard') => {
    if (!activeSession) return;
    try {
      const { session } = await QuizApi.controlSession(currentUser, activeSession.sessionCode, {
        action,
        showLeaderboard:
          action === 'toggle_leaderboard' ? !activeSession.showLeaderboard : undefined,
      });
      setActiveSession(session);
      success(
        action === 'start'
          ? 'Đã bắt đầu phiên Quiz trực tiếp!'
          : action === 'end'
          ? 'Đã kết thúc phiên Quiz trực tiếp.'
          : 'Đã cập nhật hiển thị bảng xếp hạng.'
      );
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Lỗi điều khiển phiên.');
    }
  };

  const handleAiSuggestGrade = async () => {
    if (!gradingTarget) return;
    setAiGradingLoading(true);
    try {
      const res = await QuizApi.suggestEssayGrade(currentUser, {
        questionPrompt: gradingTarget.question.prompt,
        rubric: gradingTarget.question.rubric,
        sampleAnswer: gradingTarget.question.sampleAnswer,
        studentAnswer: gradingTarget.qr.studentAnswer.textValue || '',
        maxPoints: gradingTarget.qr.maxPoints,
      });
      setManualScore(res.suggestedScore);
      setManualComment(res.feedback);
      success('Gemini AI đã đề xuất điểm và nhận xét theo rubric.');
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không gọi được AI gợi ý chấm.');
    } finally {
      setAiGradingLoading(false);
    }
  };

  const handleSaveEssayGrade = async () => {
    if (!gradingTarget || !quizId) return;
    try {
      await QuizApi.gradeEssay(currentUser, quizId, gradingTarget.result.id, {
        questionId: gradingTarget.qr.questionId,
        score: manualScore,
        teacherComment: manualComment,
      });
      success('Đã lưu điểm tự luận và cập nhật tổng điểm!');
      setGradingTarget(null);
      loadData();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Lỗi lưu điểm tự luận.');
    }
  };

  if (loading || !report || !quiz) {
    return (
      <div className="py-16 text-center text-xs text-[#A9BCD5]">
        Đang tổng hợp báo cáo &amp; biểu đồ thống kê...
      </div>
    );
  }

  const hardQuestions = report.questionStats.filter((q) => q.flaggedHighError);

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      <Breadcrumb
        items={[
          { label: 'Bài kiểm tra & Quiz', path: '/teacher/quizzes' },
          { label: `Báo cáo: ${quiz.code}` },
        ]}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate('/teacher/quizzes')}
            className="inline-flex items-center gap-1.5 text-xs text-[#A9BCD5] hover:text-[#00D9FF] mb-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách Quiz
          </button>
          <h1 className="text-xl sm:text-2xl font-cyber font-bold text-[#F4F7FF]">
            {quiz.title}
          </h1>
          <p className="text-xs text-[#A9BCD5] mt-0.5">
            {quiz.subject} · Lớp {quiz.classNames.join(', ')} · Thang điểm {quiz.maxScore}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <CyberButton
            variant="outline"
            size="sm"
            icon={<Radio className="w-4 h-4 text-[#F5E900]" />}
            onClick={() => setTab('live')}
          >
            Phòng Live
          </CyberButton>
          <CyberButton
            variant="primary"
            size="sm"
            icon={<Download className="w-4 h-4" />}
            onClick={handleExport}
          >
            Xuất Excel (.xlsx)
          </CyberButton>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Được giao / Đã nộp', value: `${report.kpis.completedStudents}/${report.kpis.assignedStudents}`, color: 'text-[#00D9FF]' },
          { label: 'Tỷ lệ hoàn thành', value: `${report.kpis.completionRate}%`, color: 'text-[#18D9A0]' },
          { label: 'Điểm trung bình', value: `${report.kpis.avgScore}/${report.maxScore}`, color: 'text-[#C79BFF]' },
          { label: 'Cao nhất / Thấp nhất', value: `${report.kpis.highestScore} / ${report.kpis.lowestScore}`, color: 'text-[#F5E900]' },
          { label: 'Chưa hoàn thành', value: `${report.kpis.pendingStudents} HS`, color: 'text-[#FF8DC2]' },
          { label: 'Thời gian TB', value: `${Math.floor(report.kpis.avgElapsedSeconds / 60)}p ${report.kpis.avgElapsedSeconds % 60}s`, color: 'text-[#65BFFF]' },
          { label: 'Chờ chấm tự luận', value: report.kpis.pendingEssayReviews, color: 'text-[#F5E900]' },
          { label: 'Câu tỷ lệ sai cao', value: hardQuestions.length, color: hardQuestions.length > 0 ? 'text-[#FF4D9D]' : 'text-[#18D9A0]' },
        ].map((k) => (
          <CyberPanel key={k.label} surface="card" padding="sm">
            <span className="text-[11px] text-[#A9BCD5] block">{k.label}</span>
            <span className={`text-lg font-mono font-bold tabular-nums ${k.color}`}>{k.value}</span>
          </CyberPanel>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#245078] overflow-x-auto">
        {[
          { key: 'overview' as const, label: 'Biểu đồ thống kê', icon: BarChart3 },
          { key: 'questions' as const, label: `Phân tích câu hỏi (${report.questionStats.length})`, icon: FileText },
          { key: 'students' as const, label: `Kết quả học sinh (${report.studentResults.length})`, icon: Users },
          { key: 'live' as const, label: 'Phòng Quiz trực tiếp', icon: Radio },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-4 py-2.5 text-xs font-bold flex items-center gap-1.5 border-b-2 whitespace-nowrap cursor-pointer ${
                tab === t.key
                  ? 'border-[#00D9FF] text-[#00D9FF]'
                  : 'border-transparent text-[#A9BCD5] hover:text-[#F4F7FF]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW CHARTS */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <CyberPanel surface="card" padding="md">
            <h3 className="text-xs font-cyber font-bold text-[#00D9FF] uppercase mb-3">
              Phân bố điểm số
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.scoreDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#245078" />
                  <XAxis dataKey="range" stroke="#A9BCD5" fontSize={11} />
                  <YAxis stroke="#A9BCD5" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#081A35', borderColor: '#00D9FF', fontSize: 12 }} />
                  <Bar dataKey="count" name="Số học sinh" fill="#00D9FF" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CyberPanel>

          <CyberPanel surface="card" padding="md">
            <h3 className="text-xs font-cyber font-bold text-[#18D9A0] uppercase mb-3">
              Độ chính xác theo chủ đề (%)
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.topicStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#245078" />
                  <XAxis dataKey="topic" stroke="#A9BCD5" fontSize={10} tickFormatter={(v) => String(v).slice(0, 14)} />
                  <YAxis stroke="#A9BCD5" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: '#081A35', borderColor: '#18D9A0', fontSize: 12 }} />
                  <Bar dataKey="accuracyPercent" name="Chính xác (%)" fill="#18D9A0" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CyberPanel>

          <CyberPanel surface="card" padding="md">
            <h3 className="text-xs font-cyber font-bold text-[#C79BFF] uppercase mb-3">
              Kết quả theo mức độ nhận thức (%)
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.cognitiveStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#245078" />
                  <XAxis dataKey="level" stroke="#A9BCD5" fontSize={11} />
                  <YAxis stroke="#A9BCD5" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: '#081A35', borderColor: '#A45CFF', fontSize: 12 }} />
                  <Bar dataKey="accuracyPercent" name="Đạt (%)" fill="#A45CFF" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CyberPanel>

          <CyberPanel surface="card" padding="md">
            <h3 className="text-xs font-cyber font-bold text-[#F5E900] uppercase mb-3">
              So sánh các lớp
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.classComparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#245078" />
                  <XAxis dataKey="className" stroke="#A9BCD5" fontSize={11} />
                  <YAxis stroke="#A9BCD5" fontSize={11} domain={[0, report.maxScore]} />
                  <Tooltip contentStyle={{ backgroundColor: '#081A35', borderColor: '#F5E900', fontSize: 12 }} />
                  <Bar dataKey="avgScore" name="Điểm TB" radius={[3, 3, 0, 0]}>
                    {report.classComparison.map((_, i) => (
                      <Cell key={i} fill={i % 2 === 0 ? '#00D9FF' : '#F5E900'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CyberPanel>
        </div>
      )}

      {/* QUESTIONS ANALYSIS */}
      {tab === 'questions' && (
        <CyberPanel surface="card" padding="md" className="space-y-3">
          {hardQuestions.length > 0 && (
            <div className="p-3 bg-[#FF4D9D]/10 border border-[#FF4D9D]/40 text-xs text-[#FF8DC2] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Phát hiện <strong>{hardQuestions.length} câu hỏi</strong> có tỷ lệ sai/bỏ trống từ 50% trở lên cần giáo viên lưu ý ôn tập lại.
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#06111D] text-[#A9BCD5] border-b border-[#245078]">
                <tr>
                  <th className="p-2.5">Câu</th>
                  <th className="p-2.5">Nội dung</th>
                  <th className="p-2.5">Chủ đề / Mức độ</th>
                  <th className="p-2.5 text-center">Đúng</th>
                  <th className="p-2.5 text-center">Sai</th>
                  <th className="p-2.5 text-center">Trống</th>
                  <th className="p-2.5 text-right">Tỷ lệ sai</th>
                </tr>
              </thead>
              <tbody>
                {report.questionStats.map((qs) => (
                  <tr key={qs.questionId} className="border-b border-[#245078]/50">
                    <td className="p-2.5 font-mono font-bold text-[#00D9FF]">#{qs.orderIndex}</td>
                    <td className="p-2.5 text-[#F4F7FF] max-w-md">
                      <MathRenderer text={qs.prompt} />
                      <div className="text-[10px] text-[#96A3B8] mt-0.5">
                        {QUIZ_QUESTION_TYPE_LABELS[qs.type]}
                      </div>
                    </td>
                    <td className="p-2.5 text-[#A9BCD5]">
                      <div>{qs.topic}</div>
                      <span className="text-[10px] text-[#C79BFF]">{qs.cognitiveLevel}</span>
                    </td>
                    <td className="p-2.5 text-center font-mono text-[#18D9A0]">{qs.correctCount}</td>
                    <td className="p-2.5 text-center font-mono text-[#FF8DC2]">{qs.wrongCount}</td>
                    <td className="p-2.5 text-center font-mono text-[#96A3B8]">{qs.blankCount}</td>
                    <td className="p-2.5 text-right font-mono font-bold">
                      <span className={qs.flaggedHighError ? 'text-[#FF4D9D]' : 'text-[#18D9A0]'}>
                        {qs.wrongRatePercent}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CyberPanel>
      )}

      {/* STUDENT RESULTS & ESSAY GRADING */}
      {tab === 'students' && (
        <CyberPanel surface="card" padding="md">
          {report.studentResults.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#A9BCD5]">Chưa có học sinh nào nộp bài.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#06111D] text-[#A9BCD5] border-b border-[#245078]">
                  <tr>
                    <th className="p-2.5">Học sinh</th>
                    <th className="p-2.5">Lớp</th>
                    <th className="p-2.5 text-center">Lần</th>
                    <th className="p-2.5 text-right">Điểm</th>
                    <th className="p-2.5 text-center">Đúng / Sai / Trống</th>
                    <th className="p-2.5 text-center">Trạng thái</th>
                    <th className="p-2.5 text-right">Tự luận</th>
                  </tr>
                </thead>
                <tbody>
                  {report.studentResults.map((r) => {
                    const pendingEssay = r.questionResults.find((qr) => qr.type === 'essay');
                    const essayQ = pendingEssay
                      ? questions.find((q) => q.id === pendingEssay.questionId)
                      : null;
                    return (
                      <tr key={r.id} className="border-b border-[#245078]/50">
                        <td className="p-2.5">
                          <div className="font-semibold text-[#F4F7FF]">{r.studentName}</div>
                          <div className="text-[10px] font-mono text-[#96A3B8]">{r.studentCode}</div>
                        </td>
                        <td className="p-2.5 text-[#A9BCD5]">{r.className}</td>
                        <td className="p-2.5 text-center font-mono text-[#A9BCD5]">{r.attemptNumber}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-[#18D9A0]">
                          {r.totalScore}/{r.maxScore}
                        </td>
                        <td className="p-2.5 text-center font-mono">
                          <span className="text-[#18D9A0]">{r.correctCount}</span> /{' '}
                          <span className="text-[#FF8DC2]">{r.wrongCount}</span> /{' '}
                          <span className="text-[#96A3B8]">{r.blankCount}</span>
                        </td>
                        <td className="p-2.5 text-center">
                          {r.needsTeacherReview ? (
                            <span className="px-2 py-0.5 text-[10px] bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40">
                              Chờ chấm tự luận
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/40">
                              Hoàn tất
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-right">
                          {pendingEssay && essayQ ? (
                            <button
                              type="button"
                              onClick={() => {
                                setGradingTarget({ result: r, qr: pendingEssay, question: essayQ });
                                setManualScore(pendingEssay.earnedPoints || 0);
                                setManualComment(pendingEssay.teacherComment || '');
                              }}
                              className="px-2.5 py-1 text-[11px] bg-[#00D9FF]/15 border border-[#00D9FF]/45 text-[#00D9FF] cursor-pointer"
                            >
                              Chấm bài
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#96A3B8]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CyberPanel>
      )}

      {/* LIVE QUIZ SESSION MONITOR */}
      {tab === 'live' && (
        <CyberPanel surface="card" padding="md" className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h3 className="text-sm font-cyber font-bold text-[#F5E900] flex items-center gap-2">
                <Radio className="w-4 h-4" /> Quản lý phiên Quiz trực tiếp
              </h3>
              <p className="text-xs text-[#A9BCD5]">
                Học sinh nhập mã 6 ký tự tại cổng học sinh để tham gia theo thời gian thực.
              </p>
            </div>
            <CyberButton variant="primary" size="sm" onClick={handleCreateLiveRoom}>
              + Tạo phòng Live mới
            </CyberButton>
          </div>

          {sessions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveSession(s)}
                  className={`px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                    activeSession?.sessionCode === s.sessionCode
                      ? 'bg-[#00D9FF]/20 border-[#00D9FF] text-[#F4F7FF]'
                      : 'bg-[#081A35] border-[#245078] text-[#A9BCD5]'
                  }`}
                >
                  {s.sessionCode} ({s.status})
                </button>
              ))}
            </div>
          )}

          {activeSession ? (
            <div className="p-4 bg-[#081A35] border border-[#245078] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] text-[#A9BCD5]">Mã tham gia phòng:</span>
                  <div className="text-3xl font-mono font-bold tracking-[0.2em] text-[#00D9FF]">
                    {activeSession.sessionCode}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {activeSession.status === 'waiting' && (
                    <CyberButton
                      variant="green"
                      size="sm"
                      icon={<Play className="w-4 h-4" />}
                      onClick={() => handleLiveControl('start')}
                    >
                      Bắt đầu Quiz
                    </CyberButton>
                  )}
                  {activeSession.status === 'active' && (
                    <CyberButton
                      variant="outline"
                      size="sm"
                      icon={<Square className="w-4 h-4 text-[#FF4D9D]" />}
                      onClick={() => handleLiveControl('end')}
                    >
                      Kết thúc phiên
                    </CyberButton>
                  )}
                  <CyberButton
                    variant="outline"
                    size="sm"
                    icon={<Trophy className="w-4 h-4 text-[#F5E900]" />}
                    onClick={() => handleLiveControl('toggle_leaderboard')}
                  >
                    {activeSession.showLeaderboard ? 'Ẩn BXH' : 'Hiện BXH'}
                  </CyberButton>
                </div>
              </div>

              <div className="text-xs text-[#A9BCD5]">
                Trạng thái: <strong className="text-[#18D9A0] uppercase">{activeSession.status}</strong> · Số người tham gia:{' '}
                <strong className="text-[#F4F7FF] font-mono">{activeSession.participants.length}</strong>
              </div>

              {leaderboard.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#F5E900] uppercase">Bảng xếp hạng &amp; tiến độ</div>
                  {leaderboard.map((p, idx) => (
                    <div
                      key={p.studentId}
                      className="p-2.5 bg-[#102746] border border-[#245078] flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-bold text-[#00D9FF] w-6">#{idx + 1}</span>
                        <span className="text-[#F4F7FF] font-semibold">{p.studentName}</span>
                        <span className="text-[10px] text-[#96A3B8]">({p.className})</span>
                      </div>
                      <div className="flex items-center gap-4 font-mono">
                        <span className="text-[#A9BCD5]">
                          {p.answeredCount}/{p.totalQuestions} câu
                        </span>
                        <span className="text-[#18D9A0] font-bold">
                          {p.score !== undefined ? `${p.score}đ` : p.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-[#A9BCD5] border border-dashed border-[#245078]">
              Chưa có phòng Quiz trực tiếp nào. Nhấn "+ Tạo phòng Live mới" để sinh mã tham gia.
            </div>
          )}
        </CyberPanel>
      )}

      {/* ESSAY GRADING MODAL */}
      <Modal
        isOpen={Boolean(gradingTarget)}
        onClose={() => setGradingTarget(null)}
        title={`Chấm tự luận: ${gradingTarget?.result.studentName || ''}`}
        maxWidth="lg"
      >
        {gradingTarget && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-[#081A35] border border-[#245078] space-y-1">
              <div className="text-[10px] uppercase text-[#00D9FF] font-bold">Đề bài:</div>
              <div className="text-[#F4F7FF]">
                <MathRenderer text={gradingTarget.question.prompt} />
              </div>
              {gradingTarget.question.rubric && (
                <div className="text-[11px] text-[#A9BCD5] pt-1">
                  <strong>Rubric:</strong> {gradingTarget.question.rubric}
                </div>
              )}
            </div>

            <div className="p-3 bg-[#102746] border border-[#245078] space-y-1">
              <div className="text-[10px] uppercase text-[#18D9A0] font-bold">Bài làm học sinh:</div>
              <div className="text-[#F4F7FF] whitespace-pre-wrap">
                {gradingTarget.qr.studentAnswer.textValue || '(Trống)'}
              </div>
            </div>

            <div className="flex justify-end">
              <CyberButton
                type="button"
                variant="outline"
                size="sm"
                disabled={aiGradingLoading}
                icon={<Sparkles className={`w-3.5 h-3.5 ${aiGradingLoading ? 'animate-spin' : ''}`} />}
                onClick={handleAiSuggestGrade}
              >
                {aiGradingLoading ? 'AI đang chấm gợi ý...' : 'Gemini AI gợi ý điểm theo Rubric'}
              </CyberButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-[#A9BCD5] mb-1">
                  Điểm (0 – {gradingTarget.qr.maxPoints})
                </label>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={gradingTarget.qr.maxPoints}
                  value={manualScore}
                  onChange={(e) => setManualScore(Number(e.target.value))}
                  className="w-full font-mono text-sm bg-[#081A35] text-[#18D9A0] border border-[#245078] p-2"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-[#A9BCD5] mb-1">Nhận xét của giáo viên</label>
                <input
                  type="text"
                  value={manualComment}
                  onChange={(e) => setManualComment(e.target.value)}
                  className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#245078]">
              <CyberButton variant="outline" size="sm" onClick={() => setGradingTarget(null)}>
                Đóng
              </CyberButton>
              <CyberButton
                variant="green"
                size="sm"
                icon={<CheckCircle2 className="w-4 h-4" />}
                onClick={handleSaveEssayGrade}
              >
                Xác nhận điểm
              </CyberButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
