import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HelpCircle,
  Plus,
  Clock,
  Bookmark,
  Search,
  Copy,
  Edit3,
  BarChart3,
  Trash2,
  Play,
  Square,
  Radio,
  Archive,
  Eye,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { QuizApi } from '../../services/quizApi';
import { useAuth } from '../../contexts/AuthContext';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import {
  QUIZ_STATUS_LABELS,
  QuizDefinition,
  QuizLifecycleStatus,
  QuizQuestionSnapshot,
  QuizSessionRecord,
} from '../../types/quizDomain';
import { CyberPanel, CyberButton, Breadcrumb } from '../../components/cyber';
import { Modal } from '../../components/common/Modal';
import { MathRenderer } from '../../components/common/MathRenderer';

const STATUS_STYLE: Record<QuizLifecycleStatus, string> = {
  draft: 'text-[#A9BCD5] bg-[#102746] border-[#245078]',
  scheduled: 'text-[#F5E900] bg-[#F5E900]/15 border-[#F5E900]/40',
  live: 'text-[#18D9A0] bg-[#18D9A0]/15 border-[#18D9A0]/45',
  ended: 'text-[#00D9FF] bg-[#00D9FF]/15 border-[#00D9FF]/40',
  archived: 'text-[#96A3B8] bg-[#081A35] border-[#245078]/60',
};

export const QuizListPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { classes } = useClass();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  const [quizzes, setQuizzes] = useState<QuizDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('all');
  const [filterSubject, setFilterSubject] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<QuizDefinition | null>(null);
  const [previewData, setPreviewData] = useState<{
    quiz: QuizDefinition;
    questions: QuizQuestionSnapshot[];
  } | null>(null);
  const [liveModalSession, setLiveModalSession] = useState<QuizSessionRecord | null>(null);

  const loadQuizzes = async () => {
    setLoading(true);
    try {
      const resp = await QuizApi.list(currentUser, {
        search,
        classId: filterClass,
        subject: filterSubject,
        status: filterStatus,
        dateFrom,
        dateTo,
      });
      setQuizzes(resp.items || []);
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không tải được danh sách Quiz.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    const t = setTimeout(loadQuizzes, 180);
    return () => clearTimeout(t);
  }, [currentUser, search, filterClass, filterSubject, filterStatus, dateFrom, dateTo]);

  const kpis = useMemo(() => {
    const live = quizzes.filter((q) => q.status === 'live').length;
    const draft = quizzes.filter((q) => q.status === 'draft').length;
    const totalSubs = quizzes.reduce((s, q) => s + (q.submissionsCount || 0), 0);
    const withScores = quizzes.filter((q) => (q.submissionsCount || 0) > 0);
    const avgAll =
      withScores.length > 0
        ? (
            withScores.reduce((s, q) => s + (q.avgScore || 0), 0) / withScores.length
          ).toFixed(2)
        : '—';
    return { total: quizzes.length, live, draft, totalSubs, avgAll };
  }, [quizzes]);

  const handleDuplicate = async (quiz: QuizDefinition) => {
    try {
      await QuizApi.duplicate(currentUser, quiz.id);
      success(`Đã nhân bản "${quiz.title}".`);
      loadQuizzes();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Lỗi nhân bản Quiz.');
    }
  };

  const handlePublish = async (quiz: QuizDefinition) => {
    try {
      await QuizApi.publish(currentUser, quiz.id);
      success(`Đã phát hành "${quiz.title}".`);
      loadQuizzes();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không thể phát hành Quiz.');
    }
  };

  const handleEnd = async (quiz: QuizDefinition) => {
    try {
      const r = await QuizApi.end(currentUser, quiz.id);
      success(
        `Đã kết thúc "${quiz.title}"${
          r.autoFinalizedCount > 0 ? ` và tự động nộp ${r.autoFinalizedCount} bài đang mở` : ''
        }.`
      );
      loadQuizzes();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không thể kết thúc Quiz.');
    }
  };

  const handleArchive = async (quiz: QuizDefinition) => {
    try {
      await QuizApi.archive(currentUser, quiz.id);
      success(`Đã lưu trữ "${quiz.title}".`);
      loadQuizzes();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không thể lưu trữ Quiz.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await QuizApi.remove(currentUser, deleteTarget.id);
      success(`Đã xóa bài kiểm tra "${deleteTarget.title}".`);
      setDeleteTarget(null);
      loadQuizzes();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Lỗi xóa Quiz.');
    }
  };

  const handlePreview = async (quiz: QuizDefinition) => {
    try {
      const d = await QuizApi.getDetail(currentUser, quiz.id);
      setPreviewData({ quiz: d.quiz, questions: d.questions });
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không tải được xem trước đề.');
    }
  };

  const handleLaunchLive = async (quiz: QuizDefinition) => {
    try {
      const { session } = await QuizApi.createSession(currentUser, quiz.id);
      setLiveModalSession(session);
      success(`Đã tạo phòng Quiz trực tiếp: ${session.sessionCode}`);
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không tạo được phòng trực tiếp.');
    }
  };

  const subjects = StorageService.getSubjects();

  return (
    <div className="space-y-6 pb-12">
      <Breadcrumb items={[{ label: 'Bài kiểm tra & Quiz' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-[#0D2240] border border-[#00D9FF]/50 cyber-clip-sm flex items-center justify-center text-[#00D9FF] shadow-[0_0_16px_rgba(0,217,255,0.2)]">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
              Quản Lý Quiz &amp; Kiểm Tra Trực Tuyến
            </h1>
            <p className="text-xs text-[#A9BCD5] mt-1">
              Tạo đề 5 bước, phân bổ chủ đề thông minh, Gemini AI, chấm điểm tự động và báo cáo thống kê
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <CyberButton
            type="button"
            variant="outline"
            size="md"
            icon={<Bookmark className="w-4 h-4 text-[#C79BFF]" />}
            onClick={() => navigate('/teacher/question-bank')}
          >
            Ngân Hàng Câu Hỏi
          </CyberButton>

          <CyberButton
            type="button"
            variant="primary"
            size="md"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/teacher/quizzes/create')}
          >
            Tạo Quiz Mới
          </CyberButton>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Tổng bài Quiz', value: kpis.total, color: 'text-[#F4F7FF]' },
          { label: 'Đang diễn ra', value: kpis.live, color: 'text-[#18D9A0]' },
          { label: 'Bản nháp', value: kpis.draft, color: 'text-[#F5E900]' },
          { label: 'Lượt đã nộp', value: kpis.totalSubs, color: 'text-[#00D9FF]' },
          { label: 'Điểm TB chung', value: kpis.avgAll, color: 'text-[#C79BFF]' },
        ].map((item) => (
          <CyberPanel key={item.label} surface="card" padding="sm">
            <span className="text-[11px] text-[#A9BCD5] block">{item.label}</span>
            <span className={`text-xl font-mono font-bold tabular-nums ${item.color}`}>
              {item.value}
            </span>
          </CyberPanel>
        ))}
      </div>

      {/* Filters */}
      <CyberPanel surface="card" padding="sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-[#A9BCD5] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, mã Quiz hoặc môn học..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
            />
          </div>

          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] px-2.5 py-2 outline-none"
          >
            <option value="all">Tất cả lớp</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name.split(' - ')[0]}
              </option>
            ))}
          </select>

          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] px-2.5 py-2 outline-none"
          >
            <option value="all">Tất cả môn</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] px-2.5 py-2 outline-none"
          >
            <option value="all">Tất cả trạng thái</option>
            {(Object.keys(QUIZ_STATUS_LABELS) as QuizLifecycleStatus[]).map((st) => (
              <option key={st} value={st}>
                {QUIZ_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <div className="flex gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-1/2 text-[11px] bg-[#081A35] text-[#F4F7FF] border border-[#245078] px-1.5 py-1.5 outline-none"
              title="Từ ngày"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-1/2 text-[11px] bg-[#081A35] text-[#F4F7FF] border border-[#245078] px-1.5 py-1.5 outline-none"
              title="Đến ngày"
            />
          </div>
        </div>
      </CyberPanel>

      {/* Quiz Cards Grid */}
      {loading ? (
        <div className="py-12 text-center text-xs text-[#A9BCD5]">Đang tải danh sách bài kiểm tra...</div>
      ) : quizzes.length === 0 ? (
        <CyberPanel surface="card" padding="lg" className="text-center space-y-3">
          <p className="text-sm text-[#A9BCD5]">Chưa có bài kiểm tra phù hợp bộ lọc.</p>
          <CyberButton variant="primary" size="sm" onClick={() => navigate('/teacher/quizzes/create')}>
            + Tạo Quiz Đầu Tiên
          </CyberButton>
        </CyberPanel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {quizzes.map((quiz) => (
            <CyberPanel
              key={quiz.id}
              surface="card"
              hoverable
              padding="md"
              className="flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-mono font-bold text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/40 px-2 py-0.5 uppercase">
                      {quiz.code}
                    </span>
                    <span className="text-[10px] font-bold text-[#C79BFF] bg-[#A45CFF]/15 border border-[#A45CFF]/35 px-2 py-0.5">
                      {quiz.subject} · {quiz.classNames.join(', ')}
                    </span>
                    {quiz.joinMode === 'live' && (
                      <span className="text-[10px] font-bold text-[#F5E900] bg-[#F5E900]/15 border border-[#F5E900]/40 px-2 py-0.5">
                        Live
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-bold border px-2 py-0.5 ${STATUS_STYLE[quiz.status]}`}
                  >
                    {QUIZ_STATUS_LABELS[quiz.status]}
                  </span>
                </div>

                <h3 className="text-base font-cyber font-bold text-[#F4F7FF] leading-snug">
                  {quiz.title}
                </h3>

                <div className="flex items-center gap-3 text-xs text-[#A9BCD5] flex-wrap">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#00D9FF]" />
                    <strong className="text-[#F4F7FF] font-mono">{quiz.durationMinutes} phút</strong>
                  </span>
                  <span>·</span>
                  <span>
                    <strong className="text-[#F4F7FF] font-mono">{quiz.questionCount}</strong> câu hỏi
                  </span>
                  <span>·</span>
                  <span>
                    Đã nộp: <strong className="text-[#18D9A0] font-mono">{quiz.submissionsCount || 0} HS</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Điểm TB:{' '}
                    <strong className="text-[#00D9FF] font-mono">
                      {(quiz.submissionsCount || 0) > 0 ? `${quiz.avgScore}/${quiz.maxScore}` : '—'}
                    </strong>
                  </span>
                </div>
                <div className="text-[11px] text-[#96A3B8]">
                  Tạo ngày: {new Date(quiz.createdAt).toLocaleDateString('vi-VN')} · Phiên bản v{quiz.publishedVersion ?? quiz.version}
                </div>
              </div>

              <div className="pt-3 border-t border-[#245078]/70 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => navigate(`/teacher/quizzes/${quiz.id}/edit`)}
                    className="px-2 py-1 text-[11px] bg-[#081A35] border border-[#245078] hover:border-[#00D9FF] text-[#F4F7FF] flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3 text-[#00D9FF]" /> Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePreview(quiz)}
                    className="px-2 py-1 text-[11px] bg-[#081A35] border border-[#245078] hover:border-[#00D9FF] text-[#F4F7FF] flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3 text-[#65BFFF]" /> Xem
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(quiz)}
                    className="px-2 py-1 text-[11px] bg-[#081A35] border border-[#245078] hover:border-[#00D9FF] text-[#F4F7FF] flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3 text-[#C79BFF]" /> Nhân bản
                  </button>
                  {quiz.status === 'draft' && (
                    <button
                      type="button"
                      onClick={() => handlePublish(quiz)}
                      className="px-2 py-1 text-[11px] bg-[#18D9A0]/15 border border-[#18D9A0]/45 text-[#18D9A0] flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3" /> Phát hành
                    </button>
                  )}
                  {quiz.status === 'live' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleLaunchLive(quiz)}
                        className="px-2 py-1 text-[11px] bg-[#F5E900]/15 border border-[#F5E900]/45 text-[#F5E900] flex items-center gap-1 cursor-pointer"
                      >
                        <Radio className="w-3 h-3" /> Live
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEnd(quiz)}
                        className="px-2 py-1 text-[11px] bg-[#FF4D9D]/15 border border-[#FF4D9D]/45 text-[#FF8DC2] flex items-center gap-1 cursor-pointer"
                      >
                        <Square className="w-3 h-3" /> Kết thúc
                      </button>
                    </>
                  )}
                  {quiz.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => handleArchive(quiz)}
                      className="px-2 py-1 text-[11px] bg-[#081A35] border border-[#245078] text-[#A9BCD5] hover:text-[#F4F7FF] flex items-center gap-1 cursor-pointer"
                      title="Lưu trữ"
                    >
                      <Archive className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(quiz)}
                    className="px-2 py-1 text-[11px] bg-[#081A35] border border-[#245078] text-[#FF4D9D] hover:border-[#FF4D9D] flex items-center gap-1 cursor-pointer"
                    title="Xóa Quiz"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <CyberButton
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={<BarChart3 className="w-3.5 h-3.5" />}
                  onClick={() => navigate(`/teacher/quizzes/${quiz.id}/report`)}
                >
                  Kết quả
                </CyberButton>
              </div>
            </CyberPanel>
          ))}
        </div>
      )}

      {/* Confirm Delete Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Xác Nhận Xóa Bài Kiểm Tra"
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs text-[#A9BCD5]">
          <p>
            Bạn có chắc chắn muốn xóa vĩnh viễn bài kiểm tra{' '}
            <strong className="text-[#F4F7FF]">"{deleteTarget?.title}"</strong> cùng toàn bộ lượt làm bài và kết quả liên quan?
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#245078]">
            <CyberButton variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              Hủy
            </CyberButton>
            <CyberButton variant="primary" size="sm" onClick={handleDeleteConfirm}>
              Xác nhận xóa
            </CyberButton>
          </div>
        </div>
      </Modal>

      {/* Preview Modal */}
      <Modal
        isOpen={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={`Xem Trước Đề: ${previewData?.quiz.title || ''}`}
        maxWidth="2xl"
      >
        {previewData && (
          <div className="space-y-3 max-h-[72vh] overflow-y-auto pr-1 text-xs">
            <div className="p-3 bg-[#081A35] border border-[#245078] flex flex-wrap gap-3 text-[#A9BCD5]">
              <span>Môn: <strong className="text-[#00D9FF]">{previewData.quiz.subject}</strong></span>
              <span>Thời gian: <strong className="text-[#F4F7FF]">{previewData.quiz.durationMinutes} phút</strong></span>
              <span>Tổng điểm: <strong className="text-[#18D9A0]">{previewData.quiz.maxScore}</strong></span>
              <span>Số câu: <strong className="text-[#F4F7FF]">{previewData.questions.length}</strong></span>
            </div>
            {previewData.questions.map((q, idx) => (
              <div key={q.id} className="p-3 bg-[#102746] border border-[#245078] space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[#F4F7FF] font-medium">
                    <span className="text-[#00D9FF] font-mono mr-1.5">Câu {idx + 1}:</span>
                    <MathRenderer text={q.prompt} />
                  </div>
                  <span className="font-mono text-[#18D9A0] shrink-0">{q.points}đ</span>
                </div>
                {q.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pl-3 text-[11px]">
                    {q.options.map((opt, oi) => (
                      <div
                        key={opt.id}
                        className={q.correctOptionIds?.includes(opt.id) ? 'text-[#18D9A0] font-semibold' : 'text-[#A9BCD5]'}
                      >
                        {String.fromCharCode(65 + oi)}. <MathRenderer text={opt.text} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Live Room Launch Modal */}
      <Modal
        isOpen={Boolean(liveModalSession)}
        onClose={() => setLiveModalSession(null)}
        title="Phòng Quiz Trực Tiếp Đã Sẵn Sàng"
        maxWidth="md"
      >
        {liveModalSession && (
          <div className="space-y-4 text-center">
            <p className="text-xs text-[#A9BCD5]">
              Học sinh truy cập mục <strong className="text-[#F4F7FF]">Kiểm tra trực tuyến</strong> và nhập mã phòng:
            </p>
            <div className="p-5 bg-[#06111D] border-2 border-[#00D9FF] text-4xl font-mono font-bold tracking-[0.25em] text-[#00D9FF]">
              {liveModalSession.sessionCode}
            </div>
            <div className="flex justify-center gap-2">
              <CyberButton
                variant="outline"
                size="sm"
                onClick={() => {
                  navigator.clipboard?.writeText(liveModalSession.sessionCode);
                  success('Đã sao chép mã tham gia.');
                }}
              >
                Sao chép mã
              </CyberButton>
              <CyberButton
                variant="primary"
                size="sm"
                onClick={() => {
                  const qId = liveModalSession.quizId;
                  setLiveModalSession(null);
                  navigate(`/teacher/quizzes/${qId}/report?tab=live`);
                }}
              >
                Mở màn hình theo dõi Live
              </CyberButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
