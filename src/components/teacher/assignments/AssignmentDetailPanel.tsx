import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  BellRing,
  Lock,
  Unlock,
  Copy,
  Download,
  Trash2,
  FileText,
  ExternalLink,
  Search,
  Award,
  Clock,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Pencil,
  Archive,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Send,
  ShieldCheck,
  BarChart3,
  History,
  ListChecks
} from 'lucide-react';
import type { AssignmentDetailBundle } from '../../../services/assignmentApi';
import type { GradeEntry, Submission } from '../../../types';
import { MathRenderer } from '../../common/MathRenderer';
import {
  DetailMainTabKey,
  SubmissionRosterItem,
  SubmissionTabKey,
  buildDetailRoster,
  formatDateTimeVN,
  getAssignmentCanEdit,
  getStatusDisplay
} from './assignmentHelpers';
import {
  AnalyticsTab,
  EmbeddedGradingTab,
  HistoryTab,
  RemindersTab
} from './AssignmentDetailTabs';

export interface AssignmentDetailPanelProps {
  bundle: AssignmentDetailBundle | null;
  isLoading: boolean;
  activeMainTab: DetailMainTabKey;
  onMainTabChange: (tab: DetailMainTabKey) => void;
  activeSubmissionTab: SubmissionTabKey;
  onSubmissionTabChange: (tab: SubmissionTabKey) => void;
  isMutating: boolean;
  onBackMobile?: () => void;
  onEdit: () => void;
  onExtendDeadline: (studentId?: string) => void;
  onOpenRemindModal: (studentIds?: string[]) => void;
  onSendReminderDirect: (
    recipientIds: string[],
    message: string,
    channel: 'in_app' | 'email_and_app'
  ) => Promise<void>;
  onStatusAction: (action: 'close' | 'reopen' | 'publish' | 'archive' | 'restore') => void;
  onDuplicate: () => void;
  onExportReport: () => void;
  onDelete: () => void;
  onOpenFullGrading: () => void;
  onGradeItemModal: (item: SubmissionRosterItem) => void;
  onPreviewSubmission: (item: SubmissionRosterItem, submission: Submission) => void;
  onAutoGrade: (submissionId: string) => Promise<void>;
  onSubmitGrade: (
    submissionId: string,
    payload: {
      mode: 'save_draft' | 'publish' | 'request_revision' | 'revise_published';
      score?: number;
      autoGradedScore?: number;
      manualScore?: number;
      rubricScores?: GradeEntry['rubricScores'];
      feedback?: string;
      revisionReason?: string;
    }
  ) => Promise<void>;
}

export const AssignmentDetailPanel: React.FC<AssignmentDetailPanelProps> = ({
  bundle,
  isLoading,
  activeMainTab,
  onMainTabChange,
  activeSubmissionTab,
  onSubmissionTabChange,
  isMutating,
  onBackMobile,
  onEdit,
  onExtendDeadline,
  onOpenRemindModal,
  onSendReminderDirect,
  onStatusAction,
  onDuplicate,
  onExportReport,
  onDelete,
  onOpenFullGrading,
  onGradeItemModal,
  onPreviewSubmission,
  onAutoGrade,
  onSubmitGrade
}) => {
  const [studentQuery, setStudentQuery] = useState('');
  const [expandedAttemptsStudentId, setExpandedAttemptsStudentId] = useState<string | null>(null);
  const [gradingStudentId, setGradingStudentId] = useState<string>('');
  const [showExtraActions, setShowExtraActions] = useState<boolean>(false);

  const roster = useMemo(() => (bundle ? buildDetailRoster(bundle) : []), [bundle]);

  const filteredRoster = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return roster.filter(item => {
      if (activeSubmissionTab === 'submitted' && !item.hasSubmitted) return false;
      if (activeSubmissionTab === 'unsubmitted' && !item.isUnsubmitted) return false;
      if (activeSubmissionTab === 'late' && !item.isLate) return false;
      if (activeSubmissionTab === 'ungraded' && !item.isPendingGrade && !item.isDraftGrade)
        return false;
      if (activeSubmissionTab === 'graded' && !item.isGraded) return false;
      if (activeSubmissionTab === 'needs_revision' && !item.isNeedsRevision) return false;

      if (!q) return true;
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.studentCode.toLowerCase().includes(q)
      );
    });
  }, [roster, activeSubmissionTab, studentQuery]);

  if (isLoading && !bundle) {
    return (
      <div className="rounded-xl bg-[#0B1724] border border-[#245078]/85 p-6 space-y-4 animate-pulse">
        <div className="h-6 w-2/3 rounded bg-[#102746]" />
        <div className="h-4 w-full rounded bg-[#102746]" />
        <div className="grid grid-cols-4 gap-3">
          <div className="h-14 rounded bg-[#102746]" />
          <div className="h-14 rounded bg-[#102746]" />
          <div className="h-14 rounded bg-[#102746]" />
          <div className="h-14 rounded bg-[#102746]" />
        </div>
        <div className="h-64 rounded bg-[#081523]" />
      </div>
    );
  }

  if (!bundle) return null;

  const { assignment, effectiveStatus, analytics, questions } = bundle;
  const statusDisplay = getStatusDisplay(effectiveStatus);
  const isExam = assignment.activityType === 'exam';
  const isClosed = assignment.status === 'closed';
  const isArchived = assignment.status === 'archived';
  const isDraftOrScheduled = assignment.status === 'draft' || assignment.status === 'scheduled';
  const canEdit = getAssignmentCanEdit(assignment);

  const mainTabs: { key: DetailMainTabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'overview', label: 'Tổng quan', icon: FileText },
    { key: 'submissions', label: `Bài nộp (${analytics.submittedCount}/${analytics.totalTargetStudents})`, icon: ListChecks },
    { key: 'grading', label: 'Chấm bài', icon: Award },
    { key: 'analytics', label: 'Phân tích', icon: BarChart3 },
    { key: 'reminders', label: `Nhắc nhở (${bundle.reminders.length})`, icon: BellRing },
    { key: 'history', label: `Lịch sử (${bundle.events.length})`, icon: History }
  ];

  const subTabs: { key: SubmissionTabKey; label: string; count: number }[] = [
    { key: 'all', label: 'Tất cả', count: roster.length },
    { key: 'submitted', label: 'Đã nộp', count: roster.filter(r => r.hasSubmitted).length },
    { key: 'unsubmitted', label: 'Chưa nộp', count: roster.filter(r => r.isUnsubmitted).length },
    { key: 'late', label: 'Nộp muộn', count: roster.filter(r => r.isLate).length },
    {
      key: 'ungraded',
      label: 'Chưa chấm',
      count: roster.filter(r => r.isPendingGrade || r.isDraftGrade).length
    },
    { key: 'graded', label: 'Đã chấm', count: roster.filter(r => r.isGraded).length },
    { key: 'needs_revision', label: 'Cần làm lại', count: roster.filter(r => r.isNeedsRevision).length }
  ];

  const jumpToGradingForStudent = (studentId: string) => {
    setGradingStudentId(studentId);
    onMainTabChange('grading');
  };

  return (
    <div className="rounded-xl bg-[#0B1724] border border-[#245078]/85 shadow-[0_8px_32px_rgba(6,17,29,0.55)] overflow-hidden flex flex-col">
      {/* Compact Header & Primary Actions */}
      <div className="p-4 border-b border-[#245078]/70 bg-gradient-to-b from-[#0E2036] to-[#0B1724]">
        {onBackMobile && (
          <button
            type="button"
            onClick={onBackMobile}
            className="xl:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-[#20DDF2] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại danh sách</span>
          </button>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {assignment.code && (
              <span className="font-tech text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#06111D] text-[#20DDF2] border border-[#20DDF2]/40">
                {assignment.code}
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                isExam
                  ? 'bg-[#A45CFF]/15 text-[#C79BFF] border-[#A45CFF]/40'
                  : 'bg-[#367CFF]/15 text-[#65BFFF] border-[#367CFF]/40'
              }`}
            >
              {isExam ? 'Kiểm tra' : 'BTVN'}
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#20DDF2]/12 text-[#20DDF2] border border-[#20DDF2]/35">
              {assignment.subject}
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#102746] text-[#F4F7FF] border border-[#245078]">
              Lớp {assignment.className}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${statusDisplay.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusDisplay.dotClass}`} />
              {statusDisplay.label}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenFullGrading}
            title="Mở trang chấm toàn màn hình"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#20DDF2] hover:text-[#65BFFF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Toàn màn hình</span>
          </button>
        </div>

        <h2 className="text-base font-cyber font-bold text-[#F4F7FF] tracking-tight leading-snug">
          {assignment.title}
        </h2>

        {/* Compact Inline Metadata Strip */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#96A3B8]">
          <span>
            Giao: <strong className="font-tech text-[#F4F7FF]">{formatDateTimeVN(assignment.createdAt)}</strong>
          </span>
          <span>
            Hạn:{' '}
            <strong className={`font-tech ${effectiveStatus === 'overdue' ? 'text-[#FF6BB0]' : 'text-[#20DDF2]'}`}>
              {formatDateTimeVN(assignment.dueDate)}
            </strong>
          </span>
          <span>
            Nộp:{' '}
            <strong className="font-tech text-[#18D9A0]">
              {analytics.submittedCount}/{analytics.totalTargetStudents} ({analytics.completionRatePercent}%)
            </strong>
          </span>
          <span className="font-tech text-[#F4F7FF] font-semibold">
            {assignment.maxScore}đ{assignment.durationMinutes ? ` · ${assignment.durationMinutes}p` : ''}
          </span>
        </div>

        {/* Sleek Action Bar with Outward Arrow Toggle (closed by default) */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {!isArchived && (
            <button
              type="button"
              onClick={() => onExtendDeadline()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#16365B] text-[#20DDF2] border border-[#20DDF2]/40 hover:border-[#20DDF2] transition-colors cursor-pointer whitespace-nowrap"
            >
              <CalendarClock className="w-3 h-3" />
              <span>Gia hạn</span>
            </button>
          )}

          {!isArchived && !isDraftOrScheduled && (
            <button
              type="button"
              onClick={() => onOpenRemindModal()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#16365B] text-[#F5E900] border border-[#F5E900]/35 hover:border-[#F5E900] transition-colors cursor-pointer whitespace-nowrap"
            >
              <BellRing className="w-3 h-3" />
              <span>Nhắc nộp</span>
            </button>
          )}

          {isDraftOrScheduled && (
            <button
              type="button"
              onClick={() => onStatusAction('publish')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#18D9A0] hover:bg-[#2CE8B0] text-[#06111D] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3 h-3" />
              <span>Phát hành</span>
            </button>
          )}

          {!isArchived && !isDraftOrScheduled && (
            <button
              type="button"
              onClick={() => onStatusAction(isClosed ? 'reopen' : 'close')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                isClosed
                  ? 'bg-[#18D9A0]/12 hover:bg-[#18D9A0]/20 text-[#18D9A0] border-[#18D9A0]/45'
                  : 'bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#F4F7FF] border-[#245078]'
              }`}
            >
              {isClosed ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              <span>{isClosed ? 'Mở nhận' : 'Đóng nhận'}</span>
            </button>
          )}

          {/* Outward Arrow Toggle: click to reveal secondary actions, otherwise closed */}
          <button
            type="button"
            onClick={() => setShowExtraActions(prev => !prev)}
            aria-expanded={showExtraActions}
            title={showExtraActions ? 'Thu gọn thao tác phụ' : 'Mở thêm thao tác (Sửa, Sao chép, Xuất CSV, Lưu trữ, Xóa)'}
            className={`inline-flex items-center justify-center p-1 rounded-lg border transition-colors cursor-pointer ${
              showExtraActions
                ? 'bg-[#102746] text-[#20DDF2] border-[#20DDF2]/60'
                : 'bg-[#06111D] text-[#A9BCD5] hover:text-[#20DDF2] border-[#245078] hover:border-[#20DDF2]/50'
            }`}
          >
            {showExtraActions ? (
              <ChevronLeft className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>

          {showExtraActions && (
            <>
              {canEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#16365B] text-[#F4F7FF] border border-[#245078] hover:border-[#20DDF2]/60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3 h-3 text-[#65BFFF]" />
                  <span>Sửa</span>
                </button>
              )}

              <button
                type="button"
                onClick={onDuplicate}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#16365B] text-[#F4F7FF] border border-[#245078] hover:border-[#65BFFF]/60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3 h-3 text-[#65BFFF]" />
                <span>Sao chép</span>
              </button>

              <button
                type="button"
                onClick={onExportReport}
                title="Xuất báo cáo CSV"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#16365B] text-[#18D9A0] border border-[#18D9A0]/40 hover:border-[#18D9A0] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>Xuất CSV</span>
              </button>

              <button
                type="button"
                onClick={() => onStatusAction(isArchived ? 'restore' : 'archive')}
                title={isArchived ? 'Khôi phục bài tập' : 'Lưu trữ bài tập'}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#16365B] text-[#C79BFF] border border-[#A45CFF]/35 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isArchived ? <RotateCcw className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
                <span>{isArchived ? 'Khôi phục' : 'Lưu trữ'}</span>
              </button>

              <button
                type="button"
                onClick={onDelete}
                title="Xóa bài tập"
                aria-label="Xóa bài tập"
                className="inline-flex items-center justify-center p-1.5 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#FF4D9D]/15 text-[#FF6BB0] border border-[#FF4D9D]/35 hover:border-[#FF4D9D] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* 6 Main Tabs Bar */}
      <div className="px-4 pt-1 bg-[#081523] border-b border-[#245078]/75 flex items-center gap-1 overflow-x-auto">
        {mainTabs.map(t => {
          const Icon = t.icon;
          const active = activeMainTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onMainTabChange(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                active
                  ? 'border-[#20DDF2] text-[#20DDF2] font-bold bg-[#0B1724]/70 rounded-t-lg'
                  : 'border-transparent text-[#A9BCD5] hover:text-[#F4F7FF] font-medium'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Bodies */}
      <div className="p-4">
        {/* TAB 1: OVERVIEW */}
        {activeMainTab === 'overview' && (
          <div className="space-y-5">
            <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-4 space-y-3">
              <h3 className="text-xs font-cyber font-bold uppercase tracking-wider text-[#20DDF2]">
                Mô tả &amp; Yêu cầu bài tập
              </h3>
              <p className="text-xs sm:text-sm text-[#F4F7FF] leading-relaxed whitespace-pre-line">
                {assignment.description || 'Chưa có mô tả chi tiết.'}
              </p>
              {assignment.instructions && (
                <div className="rounded-lg bg-[#06111D] border border-[#245078]/60 p-3 text-xs text-[#A9BCD5]">
                  <span className="font-semibold text-[#65BFFF] block mb-1">Hướng dẫn làm bài:</span>
                  {assignment.instructions}
                </div>
              )}
              {assignment.topicTitle && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#A45CFF]/12 border border-[#A45CFF]/35 text-[11px] text-[#C79BFF]">
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>{assignment.topicTitle}</span>
                </div>
              )}
              {assignment.attachmentNames && assignment.attachmentNames.length > 0 && (
                <div className="pt-2 flex flex-wrap gap-2">
                  {assignment.attachmentNames.map(name => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#102746] border border-[#20DDF2]/35 text-xs text-[#20DDF2]"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Policy Configuration Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-[#081523] border border-[#245078]/70 p-3">
                <span className="text-[11px] text-[#96A3B8] block">Nộp muộn</span>
                <span
                  className={`font-semibold mt-1 block ${
                    assignment.allowLateSubmission !== false ? 'text-[#18D9A0]' : 'text-[#FF6BB0]'
                  }`}
                >
                  {assignment.allowLateSubmission !== false ? 'Cho phép nộp muộn' : 'Khóa khi hết hạn'}
                </span>
              </div>
              <div className="rounded-xl bg-[#081523] border border-[#245078]/70 p-3">
                <span className="text-[11px] text-[#96A3B8] block">Số lần nộp tối đa</span>
                <span className="font-semibold text-[#F4F7FF] mt-1 block tabular-nums">
                  {assignment.allowResubmission !== false
                    ? `Cho phép nộp lại (Tối đa ${assignment.maxAttempts || 3} lần)`
                    : 'Chỉ nộp 1 lần'}
                </span>
              </div>
              <div className="rounded-xl bg-[#081523] border border-[#245078]/70 p-3">
                <span className="text-[11px] text-[#96A3B8] block">Quy tắc tính bài hiệu lực</span>
                <span className="font-semibold text-[#20DDF2] mt-1 block">
                  {assignment.effectiveSubmissionRule === 'highest'
                    ? 'Lấy lần có điểm cao nhất'
                    : 'Lấy lần nộp mới nhất'}
                </span>
              </div>
              <div className="rounded-xl bg-[#081523] border border-[#245078]/70 p-3">
                <span className="text-[11px] text-[#96A3B8] block">Lịch mở &amp; công bố</span>
                <span className="font-semibold text-[#F4F7FF] mt-1 block">
                  {assignment.scheduledAt
                    ? `Mở: ${formatDateTimeVN(assignment.scheduledAt)}`
                    : 'Phát hành trực tiếp'}
                </span>
              </div>
            </div>

            {/* Questions Preview */}
            <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-cyber font-bold uppercase tracking-wider text-[#F4F7FF]">
                  Danh sách câu hỏi đính kèm ({questions.length} câu)
                </h3>
                {canEdit && (
                  <button
                    type="button"
                    onClick={onEdit}
                    className="text-xs font-semibold text-[#20DDF2] hover:underline cursor-pointer"
                  >
                    Chỉnh sửa cấu hình
                  </button>
                )}
              </div>
              {questions.length === 0 ? (
                <p className="text-xs text-[#96A3B8]">
                  Bài tập giao theo phiếu / tự luận đính kèm (không sử dụng bộ câu hỏi tách câu).
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {questions.map(q => (
                    <div
                      key={q.id}
                      className="rounded-lg bg-[#06111D] border border-[#245078]/60 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium text-[#F4F7FF]">
                          <strong className="text-[#20DDF2] font-tech mr-1.5">
                            Câu {q.orderIndex}:
                          </strong>
                          <MathRenderer text={q.prompt} />
                        </span>
                        <span className="font-tech text-[11px] font-bold text-[#18D9A0] shrink-0 tabular-nums">
                          {q.points}đ
                        </span>
                      </div>
                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-[#96A3B8] pl-3">
                          {q.options.map((opt, idx) => (
                            <span key={idx}><MathRenderer text={opt} /></span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: SUBMISSIONS & MULTI-ATTEMPT ROSTER */}
        {activeMainTab === 'submissions' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {subTabs.map(tab => {
                  const isTabActive = activeSubmissionTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => onSubmissionTabChange(tab.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                        isTabActive
                          ? 'bg-[#20DDF2] text-[#06111D] font-bold shadow-[0_0_10px_rgba(32,221,242,0.24)]'
                          : 'bg-[#081523] text-[#A9BCD5] border border-[#245078]/70 hover:text-[#F4F7FF] hover:border-[#20DDF2]/50 font-medium'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-48">
                <Search className="w-3.5 h-3.5 text-[#20DDF2]/80 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentQuery}
                  onChange={e => setStudentQuery(e.target.value)}
                  placeholder="Tìm học sinh..."
                  className="w-full pl-7 pr-2.5 py-1 rounded-lg text-xs bg-[#081523] text-[#F4F7FF] placeholder-[#96A3B8]/60 border border-[#245078] focus:border-[#20DDF2] outline-none"
                />
              </div>
            </div>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {filteredRoster.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#245078] bg-[#06111D]/60 py-10 px-4 text-center">
                  <FileText className="w-8 h-8 text-[#245078] mx-auto mb-2" />
                  <p className="text-xs font-semibold text-[#F4F7FF]">
                    Không có học sinh phù hợp
                  </p>
                </div>
              ) : (
                filteredRoster.map(item => {
                  const sub = item.submission;
                  const initials = item.studentName
                    .split(' ')
                    .slice(-2)
                    .map(p => p[0])
                    .join('')
                    .toUpperCase();
                  const attemptsOpen = expandedAttemptsStudentId === item.studentId;

                  return (
                    <div
                      key={item.studentId}
                      className="rounded-xl bg-[#0D1E32] border border-[#245078]/75 hover:border-[#20DDF2]/45 px-3 py-2.5 transition-colors space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-[#102746] border border-[#20DDF2]/40 text-[#20DDF2] font-cyber font-bold text-[11px] flex items-center justify-center shrink-0">
                            {initials}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-[#F4F7FF] truncate">
                                {item.studentName}
                              </span>
                              <span className="font-tech text-[10px] text-[#96A3B8] tabular-nums">
                                {item.studentCode}
                              </span>

                              {item.isUnsubmitted ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#96A3B8]/12 text-[#A9BCD5] border border-[#96A3B8]/30">
                                  Chưa nộp
                                </span>
                              ) : item.isNeedsRevision ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FF4D9D]/15 text-[#FF6BB0] border border-[#FF4D9D]/40">
                                  Làm lại
                                </span>
                              ) : item.isDraftGrade ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40">
                                  Nháp điểm
                                </span>
                              ) : item.isGraded ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/40">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  Đã chấm
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40">
                                  <Clock className="w-2.5 h-2.5" />
                                  Chờ chấm
                                </span>
                              )}

                              {item.isLate && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FF4D9D]/15 text-[#FF6BB0] border border-[#FF4D9D]/40">
                                  Muộn
                                </span>
                              )}

                              {item.attemptCount > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedAttemptsStudentId(
                                      attemptsOpen ? null : item.studentId
                                    )
                                  }
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#367CFF]/15 text-[#65BFFF] border border-[#367CFF]/40 cursor-pointer"
                                >
                                  <span>{item.attemptCount} lần</span>
                                  {attemptsOpen ? (
                                    <ChevronUp className="w-2.5 h-2.5" />
                                  ) : (
                                    <ChevronDown className="w-2.5 h-2.5" />
                                  )}
                                </button>
                              )}

                              {item.individualExtension && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#20DDF2]/15 text-[#20DDF2] border border-[#20DDF2]/40">
                                  Gia hạn → {formatDateTimeVN(item.individualExtension.newDueDate)}
                                </span>
                              )}
                            </div>

                            {sub && (
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#96A3B8]">
                                <span className="font-tech tabular-nums">
                                  Lần {sub.attemptNumber || 1}: {formatDateTimeVN(sub.submittedAt)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onPreviewSubmission(item, sub)}
                                  className="inline-flex items-center gap-1 font-medium text-[#20DDF2] hover:text-[#65BFFF] underline cursor-pointer"
                                >
                                  <FileText className="w-3 h-3 shrink-0" />
                                  <span>{sub.attachmentName || 'Xem bài'}</span>
                                </button>
                              </div>
                            )}

                            {sub?.feedback && (
                              <p className="mt-1 text-[11px] text-[#A9BCD5] line-clamp-1">
                                <span className="text-[#20DDF2] font-semibold">NX: </span>
                                {sub.feedback}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Right Controls */}
                        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                          {!isArchived && (
                            <button
                              type="button"
                              onClick={() => onExtendDeadline(item.studentId)}
                              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#06111D] hover:bg-[#102746] text-[#20DDF2] border border-[#245078] cursor-pointer"
                              title="Gia hạn riêng cho học sinh này"
                            >
                              Gia hạn
                            </button>
                          )}

                          {sub ? (
                            <>
                              {sub.score !== undefined ? (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 font-tech text-xs font-bold tabular-nums ${
                                    item.isDraftGrade ? 'text-[#F5E900]' : 'text-[#18D9A0]'
                                  }`}
                                >
                                  <Award className="w-3 h-3" />
                                  {sub.score}/{assignment.maxScore}
                                </span>
                              ) : (
                                <span className="px-1 font-tech text-[11px] text-[#96A3B8] tabular-nums">
                                  —/{assignment.maxScore}
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => jumpToGradingForStudent(item.studentId)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                  item.isGraded
                                    ? 'bg-[#102746] hover:bg-[#16365B] text-[#20DDF2] border border-[#20DDF2]/50'
                                    : 'bg-[#20DDF2] hover:bg-[#3CE7FA] text-[#06111D]'
                                }`}
                              >
                                {item.isGraded ? 'Sửa điểm' : 'Chấm'}
                              </button>

                              <button
                                type="button"
                                onClick={() => onGradeItemModal(item)}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#081523] hover:bg-[#102746] text-[#A9BCD5] border border-[#245078] cursor-pointer"
                                title="Mở hộp thoại chấm nhanh"
                              >
                                Nhanh
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={item.recentlyReminded}
                              onClick={() => onOpenRemindModal([item.studentId])}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                                item.recentlyReminded
                                  ? 'bg-[#06111D] text-[#96A3B8]/60 border-[#245078]/40 cursor-not-allowed'
                                  : 'bg-[#102746] hover:bg-[#16365B] text-[#F5E900] border-[#F5E900]/35 hover:border-[#F5E900] cursor-pointer'
                              }`}
                            >
                              <BellRing className="w-3 h-3" />
                              <span>{item.recentlyReminded ? 'Đã nhắc' : 'Nhắc'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Multi-Attempt Expandable Drawer */}
                      {attemptsOpen && item.attempts.length > 1 && (
                        <div className="rounded-lg bg-[#06111D] border border-[#245078]/60 p-3 space-y-2 text-xs">
                          <span className="text-[11px] font-cyber font-bold text-[#65BFFF] uppercase">
                            Lịch sử các lần nộp ({item.attempts.length} lần — Quy tắc:{' '}
                            {assignment.effectiveSubmissionRule === 'highest'
                              ? 'Điểm cao nhất'
                              : 'Mới nhất'}
                            )
                          </span>
                          {item.attempts.map(att => (
                            <div
                              key={att.id}
                              className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-t border-[#245078]/40 text-[11px]"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-tech font-bold text-[#F4F7FF]">
                                  Lần {att.attemptNumber || 1}
                                </span>
                                {att.id === sub?.id && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#18D9A0]/15 text-[#18D9A0] text-[10px] font-bold">
                                    Đang tính hiệu lực
                                  </span>
                                )}
                                <span className="text-[#96A3B8] font-tech tabular-nums">
                                  {formatDateTimeVN(att.submittedAt)}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-tech text-[#20DDF2]">
                                  {att.score !== undefined ? `${att.score} điểm` : 'Chưa chấm'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onPreviewSubmission(item, att)}
                                  className="text-[#65BFFF] hover:underline cursor-pointer"
                                >
                                  Xem bài lần này
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: EMBEDDED GRADING WORKBENCH */}
        {activeMainTab === 'grading' && (
          <EmbeddedGradingTab
            bundle={bundle}
            roster={roster}
            activeStudentId={gradingStudentId}
            onSelectStudent={setGradingStudentId}
            isSubmitting={isMutating}
            onAutoGrade={onAutoGrade}
            onSubmitGrade={onSubmitGrade}
          />
        )}

        {/* TAB 4: ANALYTICS */}
        {activeMainTab === 'analytics' && (
          <AnalyticsTab
            bundle={bundle}
            onQuickRemindStudent={studentId => onOpenRemindModal([studentId])}
          />
        )}

        {/* TAB 5: REMINDERS */}
        {activeMainTab === 'reminders' && (
          <RemindersTab
            bundle={bundle}
            roster={roster}
            isSubmitting={isMutating}
            onSendReminder={onSendReminderDirect}
          />
        )}

        {/* TAB 6: HISTORY */}
        {activeMainTab === 'history' && <HistoryTab bundle={bundle} />}
      </div>
    </div>
  );
};
