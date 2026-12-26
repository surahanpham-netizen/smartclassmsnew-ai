import React from 'react';
import { AlertTriangle, CheckCircle2, ArrowRight, ShieldAlert, Clock } from 'lucide-react';
import { SystemAlert } from '../../types';
import { CyberPanel } from './CyberPanel';
import { CyberBadge } from './CyberBadge';
import { SectionHeader } from './SectionHeader';

export interface SmartAlertPanelProps {
  alerts: SystemAlert[];
  onAlertClick: (alert: SystemAlert) => void;
  onUpdateStatus?: (id: string, status: SystemAlert['status']) => void;
  onViewAll: () => void;
}

export const SmartAlertPanel: React.FC<SmartAlertPanelProps> = ({
  alerts,
  onAlertClick,
  onUpdateStatus,
  onViewAll
}) => {
  const statusLabels: Record<SystemAlert['status'], string> = {
    new: 'Mới phát hiện',
    reviewed: 'Đã xem',
    in_progress: 'Đang xử lý',
    resolved: 'Đã giải quyết'
  };

  const statusColorMap: Record<SystemAlert['status'], 'magenta' | 'yellow' | 'cyan' | 'green'> = {
    new: 'magenta',
    reviewed: 'yellow',
    in_progress: 'cyan',
    resolved: 'green'
  };

  const levelLabels: Record<SystemAlert['level'], string> = {
    critical: 'Khẩn cấp',
    warning: 'Cảnh báo',
    info: 'Thông tin'
  };

  const activeAlerts = alerts.filter(a => a.status !== 'resolved');
  const paddedCount = String(activeAlerts.length).padStart(2, '0');

  return (
    <CyberPanel padding="md" className="h-full flex flex-col">
      <SectionHeader
        title="Cảnh báo thông minh"
        icon={<ShieldAlert className="w-4 h-4 text-[#FF4D9D]" />}
        rightSlot={
          <CyberBadge color={activeAlerts.length > 0 ? 'magenta' : 'green'}>
            {paddedCount} VIỆC CẦN LÀM
          </CyberBadge>
        }
      />

      <div className="flex-1 space-y-3">
        {alerts.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-[#245078] bg-[#102746] px-4">
            <CheckCircle2 className="w-8 h-8 text-[#18D9A0] mx-auto mb-2" />
            <p className="text-xs font-semibold text-[#F4F7FF]">Không có cảnh báo nào</p>
            <p className="text-[11px] text-[#A9BCD5] mt-1">
              Tất cả học sinh đang duy trì tiến độ học tập ổn định.
            </p>
          </div>
        ) : (
          alerts.slice(0, 4).map(alt => {
            const isCritical = alt.level === 'critical' || alt.status === 'new';
            const timeDisplay = alt.createdAt
              ? new Date(alt.createdAt).toLocaleDateString('vi-VN', {
                  day: '2-digit',
                  month: '2-digit'
                })
              : 'Hôm nay';

            return (
              <div
                key={alt.id}
                onClick={() => onAlertClick(alt)}
                role="button"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onAlertClick(alt);
                  }
                }}
                className={`p-3.5 border transition-all duration-200 cursor-pointer bg-[#102746] hover:bg-[#16365B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] ${
                  isCritical
                    ? 'border-[#FF4D9D]/55 hover:border-[#FF4D9D]'
                    : 'border-[#245078] hover:border-[#00D9FF]/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isCritical ? 'text-[#FF4D9D]' : 'text-[#F5E900]'
                      }`}
                    />
                    <span className="text-xs font-bold text-[#F4F7FF] truncate">
                      {alt.title}
                    </span>
                  </div>
                  <CyberBadge color={statusColorMap[alt.status]}>
                    {statusLabels[alt.status]}
                  </CyberBadge>
                </div>

                <p className="text-[11px] text-[#A9BCD5] leading-relaxed line-clamp-2">
                  {alt.description}
                </p>

                <div className="mt-2.5 pt-2 border-t border-[#245078]/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 text-[#A9BCD5] font-tech">
                    <span>
                      Lớp <strong className="text-[#F4F7FF]">{alt.className}</strong>
                    </span>
                    <span className="text-[#245078]">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3 text-[#00D9FF]" />
                      {timeDisplay}
                    </span>
                    <span className="text-[#245078]">·</span>
                    <span className={isCritical ? 'text-[#FF7AB8]' : 'text-[#F5E900]'}>
                      {levelLabels[alt.level] || 'Cảnh báo'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        onAlertClick(alt);
                      }}
                      className="font-cyber font-bold uppercase tracking-wider text-[#A9BCD5] hover:text-[#F4F7FF] cursor-pointer"
                    >
                      Xem chi tiết
                    </button>
                    {onUpdateStatus && alt.status !== 'resolved' ? (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          const nextStatus =
                            alt.status === 'new'
                              ? 'reviewed'
                              : alt.status === 'reviewed'
                              ? 'in_progress'
                              : 'resolved';
                          onUpdateStatus(alt.id, nextStatus);
                        }}
                        className="font-cyber font-bold uppercase tracking-wider text-[#00D9FF] hover:text-[#65BFFF] cursor-pointer"
                      >
                        {alt.status === 'new'
                          ? 'Xử lý'
                          : alt.status === 'reviewed'
                          ? 'Xử lý ngay'
                          : 'Hoàn tất'}
                      </button>
                    ) : (
                      <span className="font-tech text-[#18D9A0]">Đã xử lý</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-[#245078]/70 flex justify-end">
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex items-center gap-1.5 text-xs font-cyber font-bold uppercase tracking-wider text-[#00D9FF] hover:text-[#65BFFF] transition-colors cursor-pointer"
        >
          <span>Mở trung tâm cảnh báo</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </CyberPanel>
  );
};
