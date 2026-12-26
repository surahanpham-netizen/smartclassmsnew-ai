import React, { useEffect, useState } from 'react';
import {
  X,
  CalendarClock,
  Sparkles,
  Check,
  FileText,
  Download,
  Award,
  Pencil,
  Copy,
  BellRing,
  Lock,
  Unlock,
  Archive,
  Trash2,
  AlertTriangle,
  AlertCircle,
  Eye,
  RotateCcw,
  Send,
  FileDown
} from 'lucide-react';
import type {
  Assignment,
  ClassEnrollment,
  ClassRoom,
  GradeEntry,
  Submission,
  SubmissionFile
} from '../../../types';
import { AssignmentApiError } from '../../../services/assignmentApi';
import {
  SubmissionRosterItem,
  formatDateTimeVN,
  toDateTimeLocalValue
} from './assignmentHelpers';

function useEscapeClose(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);
}

/* ==================== 1. EDIT ASSIGNMENT MODAL ==================== */
interface EditAssignmentModalProps {
  isOpen: boolean;
  assignment: Assignment | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSave: (payload: Partial<Assignment>) => Promise<void>;
}

export const EditAssignmentModal: React.FC<EditAssignmentModalProps> = ({
  isOpen,
  assignment,
  isSubmitting,
  onClose,
  onSave
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [allowLate, setAllowLate] = useState(true);
  const [allowResub, setAllowResub] = useState(true);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [effectiveRule, setEffectiveRule] = useState<'latest' | 'highest'>('latest');
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeClose(isOpen, onClose);

  useEffect(() => {
    if (isOpen && assignment) {
      setTitle(assignment.title);
      setDescription(assignment.description || '');
      setInstructions(assignment.instructions || '');
      setDueDate(toDateTimeLocalValue(assignment.dueDate));
      setAllowLate(assignment.allowLateSubmission !== false);
      setAllowResub(assignment.allowResubmission !== false);
      setMaxAttempts(assignment.maxAttempts || 3);
      setEffectiveRule(assignment.effectiveSubmissionRule || 'latest');
      setErrorMsg('');
    }
  }, [isOpen, assignment]);

  if (!isOpen || !assignment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!title.trim()) {
      setErrorMsg('Tiêu đề bài tập không được để trống.');
      return;
    }
    if (!dueDate || Number.isNaN(new Date(dueDate).getTime())) {
      setErrorMsg('Vui lòng chọn hạn nộp hợp lệ.');
      return;
    }
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        instructions: instructions.trim(),
        dueDate: new Date(dueDate).toISOString(),
        allowLateSubmission: allowLate,
        allowResubmission: allowResub,
        maxAttempts,
        effectiveSubmissionRule: effectiveRule
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật bài tập.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06111D]/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-xl rounded-xl bg-[#0B1724] border border-[#20DDF2]/50 shadow-[0_12px_40px_rgba(0,0,0,0.65)] overflow-hidden max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#245078]/80 flex items-center justify-between bg-[#0E2036]">
          <div className="flex items-center gap-2.5">
            <Pencil className="w-5 h-5 text-[#20DDF2]" />
            <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">Chỉnh Sửa Bài Tập</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto text-xs">
          <div>
            <label htmlFor="edit-title" className="block font-semibold text-[#F4F7FF] mb-1">
              Tiêu đề bài tập *
            </label>
            <input
              id="edit-title"
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-desc" className="block font-semibold text-[#F4F7FF] mb-1">
              Mô tả yêu cầu
            </label>
            <textarea
              id="edit-desc"
              rows={3}
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-inst" className="block font-semibold text-[#F4F7FF] mb-1">
              Hướng dẫn nộp bài
            </label>
            <input
              id="edit-inst"
              type="text"
              value={instructions}
              onChange={e => setInstructions(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-due" className="block font-semibold text-[#F4F7FF] mb-1">
                Hạn nộp
              </label>
              <input
                id="edit-due"
                type="datetime-local"
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg font-tech bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-max-att" className="block font-semibold text-[#F4F7FF] mb-1">
                Số lần nộp tối đa
              </label>
              <input
                id="edit-max-att"
                type="number"
                min={1}
                max={10}
                value={maxAttempts}
                onChange={e => setMaxAttempts(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-lg font-tech bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="flex items-center gap-2 text-[#A9BCD5] cursor-pointer">
              <input
                type="checkbox"
                checked={allowLate}
                onChange={e => setAllowLate(e.target.checked)}
                className="w-4 h-4 accent-[#20DDF2]"
              />
              <span>Cho phép học sinh nộp muộn</span>
            </label>
            <label className="flex items-center gap-2 text-[#A9BCD5] cursor-pointer">
              <input
                type="checkbox"
                checked={allowResub}
                onChange={e => setAllowResub(e.target.checked)}
                className="w-4 h-4 accent-[#20DDF2]"
              />
              <span>Cho phép nộp lại nhiều lần</span>
            </label>
          </div>

          <div>
            <label htmlFor="edit-rule" className="block font-semibold text-[#F4F7FF] mb-1">
              Quy tắc tính lần nộp hiệu lực
            </label>
            <select
              id="edit-rule"
              value={effectiveRule}
              onChange={e => setEffectiveRule(e.target.value as 'latest' | 'highest')}
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            >
              <option value="latest">Lấy lần nộp mới nhất</option>
              <option value="highest">Lấy lần nộp có điểm cao nhất</option>
            </select>
          </div>

          {errorMsg && (
            <p className="text-[#FF6BB0] bg-[#FF4D9D]/10 border border-[#FF4D9D]/35 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#245078]/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-semibold text-[#A9BCD5] bg-[#102746] border border-[#245078] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold bg-[#20DDF2] hover:bg-[#3CE7FA] text-[#06111D] cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{isSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==================== 2. EXTEND DEADLINE MODAL (CLASS OR INDIVIDUAL) ==================== */
interface ExtendDeadlineModalProps {
  isOpen: boolean;
  assignment: Assignment | null;
  enrolledStudents: ClassEnrollment[];
  initialStudentId?: string;
  isSubmitting: boolean;
  onClose: () => void;
  onSave: (payload: {
    scope: 'class' | 'individual';
    studentId?: string;
    newDueDate: string;
    reason: string;
    reopenIfClosed: boolean;
  }) => Promise<void>;
}

export const ExtendDeadlineModal: React.FC<ExtendDeadlineModalProps> = ({
  isOpen,
  assignment,
  enrolledStudents,
  initialStudentId,
  isSubmitting,
  onClose,
  onSave
}) => {
  const [scope, setScope] = useState<'class' | 'individual'>('class');
  const [studentId, setStudentId] = useState<string>('');
  const [dateValue, setDateValue] = useState('');
  const [reason, setReason] = useState('');
  const [reopen, setReopen] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeClose(isOpen, onClose);

  useEffect(() => {
    if (isOpen && assignment) {
      const currentDue = new Date(assignment.dueDate).getTime();
      const baseMs = Math.max(Date.now(), Number.isNaN(currentDue) ? Date.now() : currentDue);
      const suggested = new Date(baseMs + 3 * 24 * 60 * 60 * 1000).toISOString();
      setDateValue(toDateTimeLocalValue(suggested));
      setReopen(assignment.status === 'closed');
      if (initialStudentId) {
        setScope('individual');
        setStudentId(initialStudentId);
      } else {
        setScope('class');
        setStudentId(enrolledStudents[0]?.studentId || '');
      }
      setReason('');
      setErrorMsg('');
    }
  }, [isOpen, assignment, initialStudentId, enrolledStudents]);

  if (!isOpen || !assignment) return null;

  const applyOffsetDays = (days: number) => {
    const base = Math.max(Date.now(), new Date(assignment.dueDate).getTime() || Date.now());
    const next = new Date(base + days * 24 * 60 * 60 * 1000).toISOString();
    setDateValue(toDateTimeLocalValue(next));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!dateValue) {
      setErrorMsg('Vui lòng chọn thời hạn mới.');
      return;
    }
    const iso = new Date(dateValue).toISOString();
    if (new Date(iso).getTime() <= Date.now()) {
      setErrorMsg('Thời hạn gia hạn phải lớn hơn thời điểm hiện tại.');
      return;
    }
    if (reason.trim().length < 4) {
      setErrorMsg('Vui lòng nhập lý do gia hạn (tối thiểu 4 ký tự).');
      return;
    }
    if (scope === 'individual' && !studentId) {
      setErrorMsg('Vui lòng chọn học sinh được gia hạn riêng.');
      return;
    }
    try {
      await onSave({
        scope,
        studentId: scope === 'individual' ? studentId : undefined,
        newDueDate: iso,
        reason: reason.trim(),
        reopenIfClosed: scope === 'class' ? reopen : false
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể gia hạn bài tập.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06111D]/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="extend-deadline-title"
        className="w-full max-w-md rounded-xl bg-[#0B1724] border border-[#20DDF2]/50 shadow-[0_12px_40px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#245078]/80 flex items-center justify-between bg-[#0E2036]">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="w-5 h-5 text-[#20DDF2]" />
            <h3 id="extend-deadline-title" className="text-base font-cyber font-bold text-[#F4F7FF]">
              Gia Hạn Thời Gian Nộp Bài
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="rounded-lg bg-[#06111D] border border-[#245078]/60 p-3">
            <p className="font-semibold text-[#F4F7FF] line-clamp-1">{assignment.title}</p>
            <p className="text-[#96A3B8] mt-1 font-tech tabular-nums">
              Hạn lớp hiện tại: {formatDateTimeVN(assignment.dueDate)}
            </p>
          </div>

          {/* Scope switcher */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#06111D] border border-[#245078]/70">
            <button
              type="button"
              onClick={() => setScope('class')}
              className={`py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                scope === 'class'
                  ? 'bg-[#20DDF2] text-[#06111D]'
                  : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
              }`}
            >
              Gia hạn cả lớp
            </button>
            <button
              type="button"
              onClick={() => setScope('individual')}
              className={`py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                scope === 'individual'
                  ? 'bg-[#20DDF2] text-[#06111D]'
                  : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
              }`}
            >
              Gia hạn riêng 1 HS
            </button>
          </div>

          {scope === 'individual' && (
            <div>
              <label htmlFor="ext-student" className="block font-semibold text-[#F4F7FF] mb-1">
                Chọn học sinh (Không làm đổi hạn chung của lớp)
              </label>
              <select
                id="ext-student"
                value={studentId}
                onChange={e => setStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
              >
                {enrolledStudents.map(stu => (
                  <option key={stu.studentId} value={stu.studentId}>
                    {stu.studentName} ({stu.studentCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <span className="block font-semibold text-[#F4F7FF] mb-1.5">Chọn nhanh mốc gia hạn</span>
            <div className="flex flex-wrap gap-2">
              {[2, 5, 7].map(days => (
                <button
                  key={days}
                  type="button"
                  onClick={() => applyOffsetDays(days)}
                  className="px-3 py-1.5 rounded-lg font-semibold bg-[#102746] hover:bg-[#16365B] text-[#20DDF2] border border-[#245078] hover:border-[#20DDF2] cursor-pointer"
                >
                  +{days} ngày
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="new-due-date" className="block font-semibold text-[#F4F7FF] mb-1">
              Hạn nộp mới *
            </label>
            <input
              id="new-due-date"
              type="datetime-local"
              required
              value={dateValue}
              onChange={e => setDateValue(e.target.value)}
              className="w-full px-3 py-2 rounded-lg font-tech bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            />
          </div>

          <div>
            <label htmlFor="extend-reason" className="block font-semibold text-[#F4F7FF] mb-1">
              Lý do gia hạn *
            </label>
            <input
              id="extend-reason"
              type="text"
              required
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="VD: Tạo thêm thời gian ôn tập sau tiết phụ đạo..."
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            />
          </div>

          {scope === 'class' && assignment.status === 'closed' && (
            <label className="flex items-center gap-2 text-[#A9BCD5] cursor-pointer">
              <input
                type="checkbox"
                checked={reopen}
                onChange={e => setReopen(e.target.checked)}
                className="accent-[#20DDF2] w-4 h-4 rounded"
              />
              <span>Mở lại trạng thái nhận bài cho cả lớp</span>
            </label>
          )}

          {errorMsg && (
            <p className="text-[#FF6BB0] bg-[#FF4D9D]/10 border border-[#FF4D9D]/35 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#245078]/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-semibold text-[#A9BCD5] bg-[#102746] border border-[#245078] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold bg-[#20DDF2] hover:bg-[#3CE7FA] text-[#06111D] cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{isSubmitting ? 'Đang lưu...' : 'Lưu gia hạn'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==================== 3. REMINDER MODAL ==================== */
interface ReminderModalProps {
  isOpen: boolean;
  assignment: Assignment | null;
  roster: SubmissionRosterItem[];
  preselectedIds?: string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSend: (
    recipientIds: string[],
    message: string,
    channel: 'in_app' | 'email_and_app'
  ) => Promise<void>;
}

export const ReminderModal: React.FC<ReminderModalProps> = ({
  isOpen,
  assignment,
  roster,
  preselectedIds,
  isSubmitting,
  onClose,
  onSend
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [channel, setChannel] = useState<'in_app' | 'email_and_app'>('in_app');
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeClose(isOpen, onClose);

  useEffect(() => {
    if (isOpen && assignment) {
      const defaults =
        preselectedIds && preselectedIds.length > 0
          ? preselectedIds
          : roster.filter(r => r.isUnsubmitted && !r.recentlyReminded).map(r => r.studentId);
      setSelectedIds(defaults);
      setMessage(
        `Nhắc nhở lớp ${assignment.className}: Em vui lòng hoàn thành và nộp bài "${assignment.title}" trước hạn ${formatDateTimeVN(
          assignment.dueDate
        )}.`
      );
      setErrorMsg('');
    }
  }, [isOpen, assignment, preselectedIds, roster]);

  if (!isOpen || !assignment) return null;

  const toggle = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (selectedIds.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 học sinh để gửi nhắc nhở.');
      return;
    }
    if (message.trim().length < 6) {
      setErrorMsg('Nội dung tin nhắn tối thiểu 6 ký tự.');
      return;
    }
    try {
      await onSend(selectedIds, message.trim(), channel);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể gửi nhắc nhở.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06111D]/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-xl bg-[#0B1724] border border-[#F5E900]/45 shadow-[0_12px_40px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#245078]/80 flex items-center justify-between bg-[#0E2036]">
          <div className="flex items-center gap-2.5">
            <BellRing className="w-5 h-5 text-[#F5E900]" />
            <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">Gửi Nhắc Nộp Bài</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          <div className="max-h-40 overflow-y-auto rounded-lg bg-[#06111D] border border-[#245078]/70 divide-y divide-[#245078]/40">
            {roster.map(item => (
              <label
                key={item.studentId}
                className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-[#0B1724]"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(item.studentId)}
                    onChange={() => toggle(item.studentId)}
                    className="w-3.5 h-3.5 accent-[#F5E900]"
                  />
                  <span className="text-[#F4F7FF] font-medium">{item.studentName}</span>
                  <span className="font-tech text-[10px] text-[#96A3B8]">{item.studentCode}</span>
                </div>
                <span className="text-[10px] text-[#A9BCD5]">
                  {item.recentlyReminded
                    ? 'Vừa nhắc (<30p)'
                    : item.isUnsubmitted
                    ? 'Chưa nộp'
                    : 'Đã nộp'}
                </span>
              </label>
            ))}
          </div>

          <div>
            <label htmlFor="modal-remind-channel" className="block font-semibold text-[#F4F7FF] mb-1">
              Kênh thông báo
            </label>
            <select
              id="modal-remind-channel"
              value={channel}
              onChange={e => setChannel(e.target.value as 'in_app' | 'email_and_app')}
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078]"
            >
              <option value="in_app">Thông báo trong hệ thống</option>
              <option value="email_and_app">Thông báo + Email phụ huynh</option>
            </select>
          </div>

          <div>
            <label htmlFor="modal-remind-msg" className="block font-semibold text-[#F4F7FF] mb-1">
              Nội dung tin nhắn
            </label>
            <textarea
              id="modal-remind-msg"
              rows={3}
              value={message}
              onChange={e => setMessage(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#F5E900] outline-none"
            />
          </div>

          {errorMsg && (
            <p className="text-[#FF6BB0] bg-[#FF4D9D]/10 border border-[#FF4D9D]/35 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#245078]/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-semibold text-[#A9BCD5] bg-[#102746] border border-[#245078] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold bg-[#F5E900] hover:bg-[#FFF44F] text-[#06111D] cursor-pointer disabled:opacity-50"
            >
              <BellRing className="w-4 h-4" />
              <span>{isSubmitting ? 'Đang gửi...' : `Gửi (${selectedIds.length} HS)`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==================== 4. TOGGLE STATUS CONFIRM MODAL ==================== */
interface ToggleStatusModalProps {
  isOpen: boolean;
  assignment: Assignment | null;
  action: 'close' | 'reopen' | 'publish' | 'archive' | 'restore' | null;
  unsubmittedCount: number;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export const ToggleStatusConfirmModal: React.FC<ToggleStatusModalProps> = ({
  isOpen,
  assignment,
  action,
  unsubmittedCount,
  isSubmitting,
  onClose,
  onConfirm
}) => {
  useEscapeClose(isOpen, onClose);
  if (!isOpen || !assignment || !action) return null;

  const config = {
    close: {
      title: 'Xác nhận đóng nhận bài',
      icon: Lock,
      color: 'text-[#F5E900]',
      btnClass: 'bg-[#F5E900] text-[#06111D]',
      btnText: 'Đóng nhận bài',
      desc:
        unsubmittedCount > 0
          ? `Hiện vẫn còn ${unsubmittedCount} học sinh chưa nộp bài "${assignment.title}". Khi đóng nhận, học sinh sẽ không thể nộp mới hoặc nộp lại.`
          : `Đóng nhận bài cho "${assignment.title}". Học sinh sẽ chỉ xem được bài tập ở chế độ chỉ đọc.`
    },
    reopen: {
      title: 'Mở lại nhận bài tập',
      icon: Unlock,
      color: 'text-[#18D9A0]',
      btnClass: 'bg-[#18D9A0] text-[#06111D]',
      btnText: 'Mở lại nhận bài',
      desc: `Mở lại nhận bài cho "${assignment.title}" để học sinh tiếp tục nộp hoặc nộp lại.`
    },
    publish: {
      title: 'Phát hành bài tập ngay',
      icon: Send,
      color: 'text-[#18D9A0]',
      btnClass: 'bg-[#18D9A0] text-[#06111D]',
      btnText: 'Phát hành ngay',
      desc: `Chuyển "${assignment.title}" sang trạng thái Đang nhận bài và hiển thị cho học sinh lớp ${assignment.className}.`
    },
    archive: {
      title: 'Lưu trữ bài tập',
      icon: Archive,
      color: 'text-[#C79BFF]',
      btnClass: 'bg-[#A45CFF] text-white',
      btnText: 'Chuyển vào Lưu trữ',
      desc: `Bài tập "${assignment.title}" và toàn bộ điểm số, lịch sử nộp bài sẽ được bảo toàn trong kho Lưu trữ (ẩn khỏi danh sách mặc định).`
    },
    restore: {
      title: 'Khôi phục bài tập',
      icon: RotateCcw,
      color: 'text-[#20DDF2]',
      btnClass: 'bg-[#20DDF2] text-[#06111D]',
      btnText: 'Khôi phục về danh sách',
      desc: `Khôi phục "${assignment.title}" từ Lưu trữ về trạng thái Đã đóng để bạn rà soát trước khi mở lại.`
    }
  }[action];

  const Icon = config.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06111D]/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-xl bg-[#0B1724] border border-[#245078] shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#245078]/80 flex items-center gap-2.5 bg-[#0E2036]">
          <Icon className={`w-5 h-5 ${config.color}`} />
          <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">{config.title}</h3>
        </div>
        <div className="p-5 space-y-4 text-xs">
          <p className="text-[#A9BCD5] leading-relaxed">{config.desc}</p>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#245078]/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-semibold text-[#A9BCD5] bg-[#102746] border border-[#245078] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onConfirm}
              className={`px-4 py-2 rounded-lg font-bold cursor-pointer disabled:opacity-50 ${config.btnClass}`}
            >
              {isSubmitting ? 'Đang xử lý...' : config.btnText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== 5. QUICK GRADE / REVISE MODAL ==================== */
interface QuickGradeModalProps {
  isOpen: boolean;
  assignment: Assignment | null;
  rosterItem: SubmissionRosterItem | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSaveGrade: (
    submissionId: string,
    payload: {
      mode: 'save_draft' | 'publish' | 'revise_published';
      score: number;
      feedback: string;
      revisionReason?: string;
    }
  ) => Promise<void>;
  submissionFiles?: SubmissionFile[];
  onPreviewFile?: (file: SubmissionFile) => void;
  onDownloadFile?: (file: SubmissionFile) => void;
  onExportWord?: (submissionId: string) => void;
  onDownloadAttachment?: (fileName: string) => void;
}

export const QuickGradeModal: React.FC<QuickGradeModalProps> = ({
  isOpen,
  assignment,
  rosterItem,
  isSubmitting,
  onClose,
  onSaveGrade,
  submissionFiles = [],
  onPreviewFile,
  onDownloadFile,
  onExportWord
}) => {
  const maxScore = assignment?.maxScore || 10;
  const sub = rosterItem?.submission;
  const [score, setScore] = useState<number>(8.5);
  const [feedback, setFeedback] = useState<string>('');
  const [revisionReason, setRevisionReason] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEscapeClose(isOpen, onClose);

  useEffect(() => {
    if (isOpen && sub) {
      setScore(sub.score !== undefined ? sub.score : Math.min(maxScore, 8.5));
      setFeedback(sub.feedback || '');
      setRevisionReason('');
      setErrorMsg('');
    }
  }, [isOpen, sub, maxScore]);

  if (!isOpen || !assignment || !rosterItem || !sub) return null;

  const wasPublished = sub.status === 'graded' && sub.gradePublished !== false;

  const suggestFeedback = () => {
    if (score >= 9) {
      setFeedback('Bài làm xuất sắc! Lập luận logic chặt chẽ, trình bày khoa học và đáp án chính xác.');
    } else if (score >= 7.5) {
      setFeedback('Bài làm khá tốt, nắm vững kiến thức trọng tâm.');
    } else {
      setFeedback('Cần ôn lại công thức cơ bản và trình bày chi tiết từng bước giải.');
    }
  };

  const submitWithMode = async (mode: 'save_draft' | 'publish' | 'revise_published') => {
    setErrorMsg('');
    if (Number.isNaN(score) || score < 0 || score > maxScore) {
      setErrorMsg(`Điểm số phải từ 0 đến ${maxScore}.`);
      return;
    }
    if (mode === 'revise_published' && revisionReason.trim().length < 3) {
      setErrorMsg('Sửa điểm đã công bố bắt buộc phải nhập lý do (tối thiểu 3 ký tự).');
      return;
    }
    try {
      await onSaveGrade(sub.id, {
        mode,
        score: Number(score),
        feedback: feedback.trim(),
        revisionReason: revisionReason.trim() || undefined
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu điểm.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06111D]/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-grade-title"
        className="w-full max-w-lg rounded-xl bg-[#0B1724] border border-[#20DDF2]/50 shadow-[0_12px_40px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#245078]/80 flex items-center justify-between bg-[#0E2036]">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#20DDF2]" />
            <div>
              <h3 id="quick-grade-title" className="text-base font-cyber font-bold text-[#F4F7FF]">
                {wasPublished ? 'Sửa Điểm Đã Công Bố' : 'Chấm Điểm Nhanh'}
              </h3>
              <p className="text-[11px] text-[#A9BCD5]">
                {rosterItem.studentName} ({rosterItem.studentCode})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="rounded-lg bg-[#06111D] border border-[#245078]/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#96A3B8]">
              <span>Bài nộp lần {sub.attemptNumber || 1}</span>
              <span className="font-tech tabular-nums">Nộp lúc: {formatDateTimeVN(sub.submittedAt)}</span>
            </div>
            <p className="text-[#F4F7FF] leading-relaxed">{sub.content}</p>
            {(() => {
              const filesForSub: SubmissionFile[] =
                submissionFiles.length > 0
                  ? submissionFiles
                  : sub.attachmentName
                  ? [
                      {
                        id: `legacy-${sub.id}`,
                        submissionId: sub.id,
                        fileName: sub.attachmentName,
                        originalName: sub.attachmentName,
                        fileSizeBytes: 0,
                        mimeType: 'application/octet-stream',
                        url: '',
                        available: false,
                        uploadedAt: sub.submittedAt
                      }
                    ]
                  : [];
              if (filesForSub.length === 0) return null;
              return (
                <div className="pt-2 border-t border-[#245078]/50 space-y-2">
                  {filesForSub.map(f => {
                    const isAvail = f.available !== false && Boolean(f.downloadUrl);
                    return (
                      <div key={f.id} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span className={`inline-flex items-center gap-1.5 truncate ${isAvail ? 'text-[#20DDF2]' : 'text-[#FF6BB0]'}`}>
                            {isAvail ? (
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span className="truncate">{f.originalName || f.fileName}</span>
                          </span>
                          {isAvail && f.isDemo && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#F5E900]/15 border border-[#F5E900]/40 text-[#F5E900] shrink-0">
                              {f.demoLabel || 'Bài làm mẫu – Dữ liệu demo'}
                            </span>
                          )}
                        </div>
                        {isAvail ? (
                          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                            {onPreviewFile && (
                              <button
                                type="button"
                                onClick={() => onPreviewFile(f)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00D9FF] hover:text-[#33E3FF] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" /> Xem trước
                              </button>
                            )}
                            {onExportWord && (
                              <button
                                type="button"
                                onClick={() => onExportWord(sub.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#00D9FF] hover:bg-[#33E3FF] text-[#06111D] text-[11px] font-bold cursor-pointer"
                              >
                                <FileDown className="w-3 h-3" /> Xuất Word
                              </button>
                            )}
                            {onDownloadFile && (
                              <button
                                type="button"
                                onClick={() => onDownloadFile(f)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#65BFFF] hover:text-[#20DDF2] cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" /> Tải gốc
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] font-semibold text-[#FF6BB0] shrink-0">
                            Tệp không còn khả dụng
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="quick-score-input" className="font-semibold text-[#F4F7FF]">
                Điểm số (0 – {maxScore})
              </label>
              <div className="flex items-center gap-1.5">
                {[7.5, 8.5, 9, 10]
                  .filter(v => v <= maxScore)
                  .map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setScore(preset)}
                      className={`px-2 py-0.5 rounded text-[11px] font-tech font-bold border cursor-pointer ${
                        score === preset
                          ? 'bg-[#20DDF2] text-[#06111D] border-[#20DDF2]'
                          : 'bg-[#102746] text-[#A9BCD5] border-[#245078]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
              </div>
            </div>
            <input
              id="quick-score-input"
              type="number"
              min={0}
              max={maxScore}
              step="0.25"
              value={score}
              onChange={e => setScore(Number(e.target.value))}
              className="w-36 px-3 py-2 rounded-lg text-base font-tech font-bold text-[#20DDF2] bg-[#06111D] border border-[#245078] focus:border-[#20DDF2] outline-none tabular-nums"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="quick-feedback-input" className="font-semibold text-[#F4F7FF]">
                Nhận xét
              </label>
              <button
                type="button"
                onClick={suggestFeedback}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#20DDF2] hover:text-[#65BFFF] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" /> Gợi ý nhận xét
              </button>
            </div>
            <textarea
              id="quick-feedback-input"
              rows={3}
              value={feedback}
              onChange={e => setFeedback(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            />
          </div>

          {wasPublished && (
            <div className="rounded-lg bg-[#F5E900]/10 border border-[#F5E900]/40 p-3 space-y-1.5">
              <label htmlFor="quick-revision-reason" className="block font-semibold text-[#F5E900]">
                Lý do sửa điểm đã công bố *
              </label>
              <input
                id="quick-revision-reason"
                type="text"
                value={revisionReason}
                onChange={e => setRevisionReason(e.target.value)}
                placeholder="Ghi rõ lý do điều chỉnh để lưu lịch sử kiểm toán..."
                className="w-full px-3 py-1.5 rounded bg-[#06111D] text-[#F4F7FF] border border-[#245078]"
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-[#FF6BB0] bg-[#FF4D9D]/10 border border-[#FF4D9D]/35 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#245078]/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-semibold text-[#A9BCD5] bg-[#102746] border border-[#245078] cursor-pointer"
            >
              Đóng
            </button>
            {!wasPublished && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => submitWithMode('save_draft')}
                className="px-4 py-2 rounded-lg font-semibold bg-[#102746] text-[#F5E900] border border-[#F5E900]/40 cursor-pointer disabled:opacity-50"
              >
                Lưu nháp (Ẩn HS)
              </button>
            )}
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => submitWithMode(wasPublished ? 'revise_published' : 'publish')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold bg-[#20DDF2] hover:bg-[#3CE7FA] text-[#06111D] cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{wasPublished ? 'Lưu điều chỉnh điểm' : 'Công bố & trả bài'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== 6. DUPLICATE ASSIGNMENT MODAL ==================== */
interface DuplicateAssignmentModalProps {
  isOpen: boolean;
  assignment: Assignment | null;
  allowedClasses: ClassRoom[];
  isSubmitting: boolean;
  onClose: () => void;
  onDuplicate: (payload: {
    targetClassId: string;
    title: string;
    scheduledAt?: string;
    dueDate: string;
  }) => Promise<void>;
}

export const DuplicateAssignmentModal: React.FC<DuplicateAssignmentModalProps> = ({
  isOpen,
  assignment,
  allowedClasses,
  isSubmitting,
  onClose,
  onDuplicate
}) => {
  const [targetClassId, setTargetClassId] = useState('');
  const [title, setTitle] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeClose(isOpen, onClose);

  useEffect(() => {
    if (isOpen && assignment) {
      setTargetClassId(
        allowedClasses.find(c => c.id !== assignment.classId)?.id ||
          allowedClasses[0]?.id ||
          assignment.classId
      );
      setTitle(`${assignment.title} (Bản sao)`);
      setScheduledAt('');
      setDueDate(toDateTimeLocalValue(new Date(Date.now() + 7 * 86400000).toISOString()));
      setErrorMsg('');
    }
  }, [isOpen, assignment, allowedClasses]);

  if (!isOpen || !assignment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!title.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề cho bản sao.');
      return;
    }
    if (!dueDate) {
      setErrorMsg('Vui lòng chọn hạn nộp mới.');
      return;
    }
    try {
      await onDuplicate({
        targetClassId,
        title: title.trim(),
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
        dueDate: new Date(dueDate).toISOString()
      });
    } catch (err) {
      setErrorMsg(
        err instanceof AssignmentApiError || err instanceof Error
          ? err.message
          : 'Không thể sao chép bài tập.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06111D]/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-xl bg-[#0B1724] border border-[#20DDF2]/50 shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#245078]/80 flex items-center justify-between bg-[#0E2036]">
          <div className="flex items-center gap-2.5">
            <Copy className="w-5 h-5 text-[#65BFFF]" />
            <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">
              Sao Chép Sang Lớp Khác
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label htmlFor="dup-class" className="block font-semibold text-[#F4F7FF] mb-1">
              Lớp nhận bản sao
            </label>
            <select
              id="dup-class"
              value={targetClassId}
              onChange={e => setTargetClassId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] outline-none"
            >
              {allowedClasses.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dup-title" className="block font-semibold text-[#F4F7FF] mb-1">
              Tiêu đề bản sao (Kiểm tra trùng trong lớp đích) *
            </label>
            <input
              id="dup-title"
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dup-sched" className="block font-semibold text-[#F4F7FF] mb-1">
                Lịch mở (Tùy chọn)
              </label>
              <input
                id="dup-sched"
                type="datetime-local"
                value={scheduledAt}
                onChange={e => setScheduledAt(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg font-tech bg-[#06111D] text-[#F4F7FF] border border-[#245078]"
              />
            </div>
            <div>
              <label htmlFor="dup-due" className="block font-semibold text-[#F4F7FF] mb-1">
                Hạn nộp mới *
              </label>
              <input
                id="dup-due"
                type="datetime-local"
                required
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg font-tech bg-[#06111D] text-[#F4F7FF] border border-[#245078]"
              />
            </div>
          </div>

          {errorMsg && (
            <p className="text-[#FF6BB0] bg-[#FF4D9D]/10 border border-[#FF4D9D]/35 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#245078]/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-semibold text-[#A9BCD5] bg-[#102746] border border-[#245078] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold bg-[#20DDF2] hover:bg-[#3CE7FA] text-[#06111D] cursor-pointer disabled:opacity-50"
            >
              <Copy className="w-4 h-4" />
              <span>{isSubmitting ? 'Đang tạo...' : 'Tạo bản sao'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==================== 7. DELETE OR ARCHIVE CONDITIONAL MODAL ==================== */
interface DeleteOrArchiveModalProps {
  isOpen: boolean;
  assignment: Assignment | null;
  submittedCount: number;
  gradedCount: number;
  isAdmin: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onArchiveInstead: () => Promise<void>;
  onConfirmDelete: () => Promise<void>;
}

export const DeleteOrArchiveModal: React.FC<DeleteOrArchiveModalProps> = ({
  isOpen,
  assignment,
  submittedCount,
  gradedCount,
  isAdmin,
  isSubmitting,
  onClose,
  onArchiveInstead,
  onConfirmDelete
}) => {
  useEscapeClose(isOpen, onClose);
  if (!isOpen || !assignment) return null;

  const hasData = submittedCount > 0 || gradedCount > 0;
  const hardDeleteBlocked = hasData && !isAdmin;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06111D]/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-xl bg-[#0B1724] border border-[#FF4D9D]/50 shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#245078]/80 flex items-center gap-2.5 bg-[#0E2036]">
          <AlertTriangle className="w-5 h-5 text-[#FF6BB0]" />
          <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">
            {hardDeleteBlocked ? 'Bảo Toàn Dữ Liệu Bài Tập' : 'Xác Nhận Xóa Bài Tập'}
          </h3>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="rounded-lg bg-[#06111D] border border-[#245078]/70 p-3">
            <p className="font-semibold text-[#F4F7FF]">{assignment.title}</p>
            <p className="text-[#96A3B8] mt-1 tabular-nums">
              Lượt nộp: <strong className="text-[#20DDF2]">{submittedCount}</strong> · Đã chấm:{' '}
              <strong className="text-[#18D9A0]">{gradedCount}</strong>
            </p>
          </div>

          {hardDeleteBlocked ? (
            <p className="text-[#F5E900] bg-[#F5E900]/10 border border-[#F5E900]/35 rounded-lg p-3 leading-relaxed">
              Bài tập đã phát sinh bài nộp hoặc điểm số của học sinh nên hệ thống khóa chức năng xóa vĩnh viễn. Vui lòng chuyển sang <strong>Lưu trữ</strong> để bảo toàn lịch sử học tập.
            </p>
          ) : hasData && isAdmin ? (
            <p className="text-[#A9BCD5] leading-relaxed">
              Với quyền Quản trị viên, thao tác này thực hiện <strong>xóa mềm</strong> và vẫn giữ lại toàn bộ dữ liệu nộp bài &amp; điểm số phục vụ kiểm toán. Bạn cũng có thể chọn Lưu trữ.
            </p>
          ) : (
            <p className="text-[#A9BCD5] leading-relaxed">
              Bài tập này chưa có lượt nộp hoặc điểm số nào. Bạn có thể xóa khỏi danh sách hoặc chuyển vào Lưu trữ.
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#245078]/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-semibold text-[#A9BCD5] bg-[#102746] border border-[#245078] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onArchiveInstead}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold bg-[#A45CFF] hover:bg-[#B478FF] text-white cursor-pointer disabled:opacity-50"
            >
              <Archive className="w-4 h-4" />
              <span>Lưu trữ bài tập</span>
            </button>
            {!hardDeleteBlocked && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold bg-[#FF4D9D] hover:bg-[#FF6BB0] text-white cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{hasData ? 'Xóa mềm (Admin)' : 'Xóa bài tập'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== 8. BULK ACTION CONFIRM & PARTIAL REPORT MODAL ==================== */
interface BulkActionConfirmModalProps {
  isOpen: boolean;
  action: 'close' | 'archive' | null;
  selectedCount: number;
  isSubmitting: boolean;
  result: {
    succeededIds: string[];
    failedItems: { id: string; title: string; reason: string }[];
  } | null;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export const BulkActionConfirmModal: React.FC<BulkActionConfirmModalProps> = ({
  isOpen,
  action,
  selectedCount,
  isSubmitting,
  result,
  onClose,
  onConfirm
}) => {
  useEscapeClose(isOpen, onClose);
  if (!isOpen || !action) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06111D]/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-xl bg-[#0B1724] border border-[#20DDF2]/50 shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#245078]/80 flex items-center justify-between bg-[#0E2036]">
          <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">
            {action === 'close' ? 'Đóng Nhận Hàng Loạt' : 'Lưu Trữ Hàng Loạt'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#F4F7FF]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {!result ? (
            <>
              <p className="text-[#A9BCD5] leading-relaxed">
                Bạn đang chọn <strong>{selectedCount}</strong> bài tập để thực hiện thao tác{' '}
                <strong>{action === 'close' ? 'Đóng nhận bài' : 'Lưu trữ'}</strong>. Hệ thống sẽ ghi nhận nhật ký cho từng bài hợp lệ và báo cáo nếu có bài không thể xử lý.
              </p>
              <div className="flex justify-end gap-2.5 pt-2 border-t border-[#245078]/60">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg font-semibold text-[#A9BCD5] bg-[#102746] border border-[#245078] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onConfirm}
                  className="px-4 py-2 rounded-lg font-bold bg-[#20DDF2] text-[#06111D] cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang xử lý...' : 'Xác nhận thực hiện'}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-lg bg-[#18D9A0]/12 border border-[#18D9A0]/40 p-3 text-[#18D9A0] font-semibold">
                ✓ Đã xử lý thành công {result.succeededIds.length} bài tập.
              </div>
              {result.failedItems.length > 0 && (
                <div className="rounded-lg bg-[#FF4D9D]/10 border border-[#FF4D9D]/40 p-3 space-y-1.5">
                  <p className="font-bold text-[#FF6BB0]">
                    Có {result.failedItems.length} bài tập không thể thực hiện:
                  </p>
                  {result.failedItems.map(f => (
                    <p key={f.id} className="text-[#A9BCD5]">
                      • <strong>{f.title}</strong>: {f.reason}
                    </p>
                  ))}
                </div>
              )}
              <div className="flex justify-end pt-2 border-t border-[#245078]/60">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg font-bold bg-[#20DDF2] text-[#06111D] cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* ==================== 9. SUBMISSION PREVIEW MODAL ==================== */
interface SubmissionPreviewModalProps {
  isOpen: boolean;
  assignment: Assignment | null;
  rosterItem: SubmissionRosterItem | null;
  submission: Submission | null;
  onClose: () => void;
  onSwitchToGrade: (item: SubmissionRosterItem) => void;
  submissionFiles?: SubmissionFile[];
  onPreviewFile?: (file: SubmissionFile) => void;
  onDownloadFile?: (file: SubmissionFile) => void;
  onExportWord?: (submissionId: string) => void;
  onDownloadAttachment?: (fileName: string) => void;
}

export const SubmissionPreviewModal: React.FC<SubmissionPreviewModalProps> = ({
  isOpen,
  assignment,
  rosterItem,
  submission,
  submissionFiles = [],
  onClose,
  onSwitchToGrade,
  onPreviewFile,
  onDownloadFile,
  onExportWord
}) => {
  useEscapeClose(isOpen, onClose);
  if (!isOpen || !assignment || !rosterItem || !submission) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06111D]/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-xl bg-[#0B1724] border border-[#20DDF2]/50 shadow-[0_12px_40px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#245078]/80 flex items-center justify-between bg-[#0E2036]">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#20DDF2]" />
            <div>
              <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">
                Chi Tiết Bài Nộp Học Sinh
              </h3>
              <p className="text-[11px] text-[#A9BCD5]">
                {rosterItem.studentName} · {rosterItem.studentCode} (Lần {submission.attemptNumber || 1})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between text-[#96A3B8] font-tech tabular-nums">
            <span>Thời gian nộp: {formatDateTimeVN(submission.submittedAt)}</span>
            {submission.score !== undefined && (
              <span className="text-[#18D9A0] font-bold">
                Điểm: {submission.score}/{assignment.maxScore}
              </span>
            )}
          </div>

          <div className="rounded-lg bg-[#06111D] border border-[#245078]/70 p-4 text-[#F4F7FF] leading-relaxed whitespace-pre-line">
            {submission.content}
          </div>

          {(() => {
            const filesForSub: SubmissionFile[] =
              submissionFiles.length > 0
                ? submissionFiles
                : submission.attachmentName
                ? [
                    {
                      id: `legacy-${submission.id}`,
                      submissionId: submission.id,
                      fileName: submission.attachmentName,
                      originalName: submission.attachmentName,
                      fileSizeBytes: 0,
                      mimeType: 'application/octet-stream',
                      url: '',
                      available: false,
                      uploadedAt: submission.submittedAt
                    }
                  ]
                : [];
            if (filesForSub.length === 0) return null;
            return (
              <div className="space-y-2">
                {filesForSub.map(f => {
                  const isAvail = f.available !== false && Boolean(f.downloadUrl);
                  return (
                    <div
                      key={f.id}
                      className={`flex items-center justify-between gap-3 rounded-lg p-3 border ${
                        isAvail
                          ? 'bg-[#102746] border-[#20DDF2]/35'
                          : 'bg-[#1A1326] border-[#FF4D9D]/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        {isAvail ? (
                          <FileText className="w-4 h-4 text-[#20DDF2] shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-[#FF6BB0] shrink-0" />
                        )}
                        <span className="text-[#F4F7FF] font-medium truncate">
                          {f.originalName || f.fileName}
                        </span>
                        {isAvail && f.isDemo && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#F5E900]/15 border border-[#F5E900]/40 text-[#F5E900] shrink-0">
                            {f.demoLabel || 'Bài làm mẫu – Dữ liệu demo'}
                          </span>
                        )}
                      </div>
                      {isAvail ? (
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                          {onPreviewFile && (
                            <button
                              type="button"
                              onClick={() => onPreviewFile(f)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#081A35] border border-[#00D9FF]/45 text-[#00D9FF] hover:bg-[#00D9FF]/15 font-semibold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Xem trước
                            </button>
                          )}
                          {onExportWord && (
                            <button
                              type="button"
                              onClick={() => onExportWord(submission.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00D9FF] hover:bg-[#33E3FF] text-[#06111D] font-bold cursor-pointer"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              Xuất Word
                            </button>
                          )}
                          {onDownloadFile && (
                            <button
                              type="button"
                              onClick={() => onDownloadFile(f)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#20DDF2]/15 hover:bg-[#20DDF2]/25 text-[#20DDF2] font-semibold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Tải gốc
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#FF6BB0] shrink-0">
                          Tệp không còn khả dụng
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {submission.feedback && (
            <div className="rounded-lg bg-[#06111D] border border-[#18D9A0]/35 p-3">
              <span className="text-[#18D9A0] font-semibold block mb-1">Nhận xét giáo viên:</span>
              <p className="text-[#A9BCD5] leading-relaxed">{submission.feedback}</p>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#245078]/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-semibold text-[#A9BCD5] bg-[#102746] border border-[#245078] cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSwitchToGrade(rosterItem);
              }}
              className="px-4 py-2 rounded-lg font-bold bg-[#20DDF2] hover:bg-[#3CE7FA] text-[#06111D] cursor-pointer"
            >
              {rosterItem.isGraded ? 'Sửa điểm' : 'Chấm điểm ngay'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
