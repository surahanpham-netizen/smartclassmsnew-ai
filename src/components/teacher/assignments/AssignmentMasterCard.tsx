import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  Users,
  MoreVertical,
  Eye,
  Pencil,
  Copy,
  Lock,
  Unlock,
  Archive,
  RotateCcw,
  Trash2,
  Send
} from 'lucide-react';
import type { AssignmentListItemDTO } from '../../../services/assignmentApi';
import {
  formatDateTimeVN,
  getAssignmentCanEdit,
  getStatusDisplay
} from './assignmentHelpers';

export interface AssignmentMasterCardProps {
  item: AssignmentListItemDTO;
  isSelected: boolean;
  isChecked: boolean;
  onToggleCheck: (id: string) => void;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onExtend: (id: string) => void;
  onStatusAction: (id: string, action: 'close' | 'reopen' | 'publish' | 'archive' | 'restore') => void;
  onDelete: (id: string) => void;
}

export const AssignmentMasterCard: React.FC<AssignmentMasterCardProps> = ({
  item,
  isSelected,
  isChecked,
  onToggleCheck,
  onSelect,
  onEdit,
  onDuplicate,
  onExtend,
  onStatusAction,
  onDelete
}) => {
  const { assignment, analytics, effectiveStatus } = item;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const statusDisplay = getStatusDisplay(effectiveStatus);
  const isExam = assignment.activityType === 'exam';
  const isArchived = assignment.status === 'archived';
  const isClosed = assignment.status === 'closed';
  const isDraftOrScheduled = assignment.status === 'draft' || assignment.status === 'scheduled';
  const canEdit = getAssignmentCanEdit(assignment);

  const progressColorClass =
    effectiveStatus === 'overdue'
      ? 'bg-[#FF4D9D]'
      : analytics.completionRatePercent >= 80
      ? 'bg-[#18D9A0]'
      : 'bg-[#20DDF2]';

  return (
    <div
      className={`relative rounded-xl border transition-all duration-150 ${
        isSelected
          ? 'bg-[#102746] border-[#20DDF2] shadow-[0_0_20px_rgba(32,221,242,0.16)]'
          : 'bg-[#0B1724] border-[#245078]/75 hover:bg-[#0F2034] hover:border-[#20DDF2]/45'
      }`}
    >
      <div className="p-2.5">
        {/* Top Row: Checkbox + Activity type + Subject/Class + Status + 3-dot Menu */}
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <input
              type="checkbox"
              aria-label={`Chọn bài tập ${assignment.title}`}
              checked={isChecked}
              onChange={() => onToggleCheck(assignment.id)}
              onClick={e => e.stopPropagation()}
              className="w-3.5 h-3.5 accent-[#20DDF2] rounded cursor-pointer shrink-0"
            />
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border shrink-0 ${
                isExam
                  ? 'bg-[#A45CFF]/15 text-[#C79BFF] border-[#A45CFF]/40'
                  : 'bg-[#367CFF]/15 text-[#65BFFF] border-[#367CFF]/40'
              }`}
            >
              {isExam ? 'KT' : 'BTVN'}
            </span>
            <span className="text-[11px] font-medium text-[#A9BCD5] truncate" title={assignment.code || ''}>
              {assignment.subject} · {assignment.className}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${statusDisplay.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusDisplay.dotClass}`} />
              {statusDisplay.label}
            </span>

            {/* 3-dot menu */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-label={`Thao tác cho ${assignment.title}`}
                aria-expanded={menuOpen}
                onClick={e => {
                  e.stopPropagation();
                  setMenuOpen(v => !v);
                }}
                className="p-1 rounded-md text-[#96A3B8] hover:text-[#F4F7FF] hover:bg-[#16365B] transition-colors cursor-pointer"
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-1 w-44 z-30 rounded-xl bg-[#0D1E32] border border-[#20DDF2]/45 shadow-[0_12px_32px_rgba(0,0,0,0.75)] py-1 text-xs"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSelect(assignment.id);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#20DDF2]" />
                    <span>Chi tiết</span>
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onEdit(assignment.id);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#65BFFF]" />
                      <span>Chỉnh sửa</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDuplicate(assignment.id);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#65BFFF]" />
                    <span>Sao chép lớp</span>
                  </button>

                  {!isArchived && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onExtend(assignment.id);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5 text-[#20DDF2]" />
                      <span>Gia hạn</span>
                    </button>
                  )}

                  {isDraftOrScheduled && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onStatusAction(assignment.id, 'publish');
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#18D9A0] hover:bg-[#16365B] cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Phát hành</span>
                    </button>
                  )}

                  {!isArchived && !isDraftOrScheduled && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onStatusAction(assignment.id, isClosed ? 'reopen' : 'close');
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#F5E900] hover:bg-[#16365B] cursor-pointer"
                    >
                      {isClosed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>{isClosed ? 'Mở nhận' : 'Đóng nhận'}</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-[#245078]/60" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onStatusAction(assignment.id, isArchived ? 'restore' : 'archive');
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#C79BFF] hover:bg-[#16365B] cursor-pointer"
                  >
                    {isArchived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                    <span>{isArchived ? 'Khôi phục' : 'Lưu trữ'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(assignment.id);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#FF6BB0] hover:bg-[#FF4D9D]/15 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clickable Body for Master-Detail Selection */}
        <button
          type="button"
          onClick={() => onSelect(assignment.id)}
          aria-pressed={isSelected}
          className="w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20DDF2] rounded-lg"
        >
          <h3 className="text-[13px] font-bold text-[#F4F7FF] leading-snug line-clamp-1 mb-1">
            {assignment.title}
          </h3>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#96A3B8] mb-1.5">
            <span className="inline-flex items-center gap-1 font-tech tabular-nums truncate">
              <CalendarClock className="w-3 h-3 text-[#20DDF2]/80 shrink-0" />
              <span>{formatDateTimeVN(assignment.dueDate)}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {analytics.pendingGradeCount > 0 && (
                <span className="text-[10px] font-semibold text-[#F5E900] tabular-nums">
                  {analytics.pendingGradeCount} chờ
                </span>
              )}
              <span className="inline-flex items-center gap-1 font-tech font-semibold text-[#F4F7FF] tabular-nums">
                <Users className="w-3 h-3 text-[#65BFFF]" />
                {analytics.submittedCount}/{analytics.totalTargetStudents}
              </span>
            </div>
          </div>

          <div className="w-full h-1 rounded-full bg-[#06111D] overflow-hidden border border-[#245078]/50">
            <div
              className={`h-full rounded-full transition-all duration-300 ${progressColorClass}`}
              style={{ width: `${analytics.completionRatePercent}%` }}
            />
          </div>
        </button>
      </div>
    </div>
  );
};
