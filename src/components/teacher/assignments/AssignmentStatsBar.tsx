import React from 'react';
import {
  Layers,
  CheckCircle2,
  AlertTriangle,
  ClipboardCheck,
  TrendingUp
} from 'lucide-react';
import type { AssignmentListKPIs } from '../../../services/assignmentApi';
import type { AssignmentFilterStatus } from './assignmentHelpers';

export interface AssignmentStatsBarProps {
  kpis: AssignmentListKPIs;
  activeStatusFilter: AssignmentFilterStatus;
  onFilterSelect: (status: AssignmentFilterStatus) => void;
  onFilterPendingGrade: () => void;
}

export const AssignmentStatsBar: React.FC<AssignmentStatsBarProps> = ({
  kpis,
  activeStatusFilter,
  onFilterSelect,
  onFilterPendingGrade
}) => {
  const cards = [
    {
      id: 'total',
      title: 'Tổng bài',
      value: `${kpis.totalAssignments}`,
      subtitle: `Tổng bài đã giao · Đang nhận: ${kpis.receivingCount} bài · Đã đóng: ${kpis.closedCount} bài`,
      icon: Layers,
      accentHex: '#20DDF2',
      bgTint: 'bg-[#20DDF2]/12',
      borderTint: 'border-[#20DDF2]/35',
      onClick: () => onFilterSelect('all'),
      isActive: activeStatusFilter === 'all'
    },
    {
      id: 'receiving',
      title: 'Nhận / Đóng',
      value: `${kpis.receivingCount} / ${kpis.closedCount}`,
      subtitle: 'Đang nhận / Đã đóng (bài tập) — Nhấn để lọc',
      icon: CheckCircle2,
      accentHex: '#18D9A0',
      bgTint: 'bg-[#18D9A0]/12',
      borderTint: 'border-[#18D9A0]/35',
      onClick: () => onFilterSelect(activeStatusFilter === 'receiving' ? 'closed' : 'receiving'),
      isActive: activeStatusFilter === 'receiving' || activeStatusFilter === 'closed'
    },
    {
      id: 'overdue',
      title: 'Quá hạn',
      value: `${kpis.overdueIncompleteCount}`,
      subtitle: `Bài quá hạn chưa nộp đủ · ${kpis.studentsNeedingReminder} học sinh cần nhắc`,
      icon: AlertTriangle,
      accentHex: '#FF4D9D',
      bgTint: 'bg-[#FF4D9D]/12',
      borderTint: 'border-[#FF4D9D]/35',
      onClick: () => onFilterSelect('overdue'),
      isActive: activeStatusFilter === 'overdue'
    },
    {
      id: 'pending_grade',
      title: 'Chờ chấm',
      value: `${kpis.pendingGradeSubmissions}`,
      subtitle: `${kpis.pendingGradeSubmissions} lượt nộp đang đợi chấm điểm`,
      icon: ClipboardCheck,
      accentHex: '#A45CFF',
      bgTint: 'bg-[#A45CFF]/12',
      borderTint: 'border-[#A45CFF]/35',
      onClick: onFilterPendingGrade,
      isActive: false
    },
    {
      id: 'completion_rate',
      title: 'Hoàn thành',
      value: `${kpis.avgCompletionRate}%`,
      subtitle: 'Tỷ lệ hoàn thành trung bình của học sinh theo bộ lọc',
      icon: TrendingUp,
      accentHex: '#F5E900',
      bgTint: 'bg-[#F5E900]/12',
      borderTint: 'border-[#F5E900]/35',
      onClick: () => onFilterSelect('all'),
      isActive: false
    }
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
      {cards.map(card => {
        const Icon = card.icon;
        return (
          <button
            key={card.id}
            type="button"
            onClick={card.onClick}
            title={card.subtitle}
            className={`group text-left rounded-xl bg-[#0B1724] border px-3 py-2 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20DDF2] ${
              card.isActive
                ? 'border-[#20DDF2]/75 shadow-[0_0_16px_rgba(32,221,242,0.14)]'
                : 'border-[#245078]/75 hover:border-[#20DDF2]/50 hover:bg-[#0F2034]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-baseline gap-1.5">
                <span className="text-[11px] font-medium text-[#A9BCD5] truncate">
                  {card.title}:
                </span>
                <span className="text-base sm:text-lg font-cyber font-bold tracking-tight tabular-nums text-[#F4F7FF] shrink-0">
                  {card.value}
                </span>
              </div>
              <div
                className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${card.bgTint} ${card.borderTint}`}
                style={{ color: card.accentHex }}
              >
                <Icon className="w-3.5 h-3.5" />
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
