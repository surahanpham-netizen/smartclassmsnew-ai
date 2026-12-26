import React from 'react';
import { Pencil, Copy, Lock, Unlock, Archive, RotateCcw, Trash2 } from 'lucide-react';
import type { AssignmentListItemDTO } from '../../../services/assignmentApi';
import { formatDateTimeVN, getAssignmentCanEdit, getStatusDisplay } from './assignmentHelpers';

export interface AssignmentMasterTableProps {
  items: AssignmentListItemDTO[];
  selectedId: string;
  checkedIds: string[];
  onToggleCheckAll: () => void;
  onToggleCheck: (id: string) => void;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onStatusAction: (id: string, action: 'close' | 'reopen' | 'publish' | 'archive' | 'restore') => void;
  onDelete: (id: string) => void;
}

export const AssignmentMasterTable: React.FC<AssignmentMasterTableProps> = ({
  items,
  selectedId,
  checkedIds,
  onToggleCheckAll,
  onToggleCheck,
  onSelect,
  onEdit,
  onDuplicate,
  onStatusAction,
  onDelete
}) => {
  const allChecked = items.length > 0 && items.every(i => checkedIds.includes(i.assignment.id));

  return (
    <div className="rounded-xl bg-[#0B1724] border border-[#245078]/80 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#081523] border-b border-[#245078]/70 text-[11px] uppercase tracking-wider text-[#96A3B8]">
              <th className="py-2.5 pl-3 pr-2 w-8">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả bài tập trên trang"
                  checked={allChecked}
                  onChange={onToggleCheckAll}
                  className="w-4 h-4 accent-[#20DDF2] cursor-pointer"
                />
              </th>
              <th className="py-2.5 px-2.5">Bài tập / Lớp</th>
              <th className="py-2.5 px-2.5">Hạn nộp</th>
              <th className="py-2.5 px-2.5">Tiến độ</th>
              <th className="py-2.5 px-2.5">Trạng thái</th>
              <th className="py-2.5 pr-3 pl-2 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#245078]/40">
            {items.map(({ assignment: asg, analytics, effectiveStatus }) => {
              const isSelected = asg.id === selectedId;
              const isChecked = checkedIds.includes(asg.id);
              const statusDisplay = getStatusDisplay(effectiveStatus);
              const isArchived = asg.status === 'archived';
              const isClosed = asg.status === 'closed';
              const canEdit = getAssignmentCanEdit(asg);

              return (
                <tr
                  key={asg.id}
                  onClick={() => onSelect(asg.id)}
                  className={`transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#102746]' : 'hover:bg-[#0F2034]'
                  }`}
                >
                  <td className="py-3 pl-3 pr-2" onClick={e => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Chọn ${asg.title}`}
                      checked={isChecked}
                      onChange={() => onToggleCheck(asg.id)}
                      className="w-4 h-4 accent-[#20DDF2] cursor-pointer"
                    />
                  </td>
                  <td className="py-3 px-2.5 max-w-[210px]">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      {asg.code && (
                        <span className="font-tech text-[10px] text-[#20DDF2]">{asg.code}</span>
                      )}
                      <span className="text-[10px] text-[#96A3B8]">
                        {asg.subject} · {asg.className}
                      </span>
                    </div>
                    <p className="font-semibold text-[#F4F7FF] line-clamp-1">{asg.title}</p>
                  </td>
                  <td className="py-3 px-2.5 whitespace-nowrap font-tech text-[11px] text-[#A9BCD5] tabular-nums">
                    {formatDateTimeVN(asg.dueDate)}
                  </td>
                  <td className="py-3 px-2.5 whitespace-nowrap tabular-nums">
                    <span className="font-tech font-semibold text-[#F4F7FF]">
                      {analytics.submittedCount}/{analytics.totalTargetStudents}
                    </span>
                    <span className="text-[10px] text-[#96A3B8] ml-1">
                      ({analytics.completionRatePercent}%)
                    </span>
                  </td>
                  <td className="py-3 px-2.5 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${statusDisplay.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusDisplay.dotClass}`} />
                      {statusDisplay.label}
                    </span>
                  </td>
                  <td
                    className="py-3 pr-3 pl-2 text-right whitespace-nowrap"
                    onClick={e => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1">
                      {canEdit && (
                        <button
                          type="button"
                          title="Chỉnh sửa"
                          onClick={() => onEdit(asg.id)}
                          className="p-1.5 rounded-lg text-[#65BFFF] hover:bg-[#16365B] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        title="Sao chép"
                        onClick={() => onDuplicate(asg.id)}
                        className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {!isArchived && asg.status !== 'draft' && asg.status !== 'scheduled' && (
                        <button
                          type="button"
                          title={isClosed ? 'Mở nhận bài' : 'Đóng nhận bài'}
                          onClick={() => onStatusAction(asg.id, isClosed ? 'reopen' : 'close')}
                          className="p-1.5 rounded-lg text-[#F5E900] hover:bg-[#16365B] cursor-pointer"
                        >
                          {isClosed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        </button>
                      )}
                      <button
                        type="button"
                        title={isArchived ? 'Khôi phục' : 'Lưu trữ'}
                        onClick={() => onStatusAction(asg.id, isArchived ? 'restore' : 'archive')}
                        className="p-1.5 rounded-lg text-[#C79BFF] hover:bg-[#16365B] cursor-pointer"
                      >
                        {isArchived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        title="Xóa"
                        onClick={() => onDelete(asg.id)}
                        className="p-1.5 rounded-lg text-[#FF6BB0] hover:bg-[#FF4D9D]/15 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
