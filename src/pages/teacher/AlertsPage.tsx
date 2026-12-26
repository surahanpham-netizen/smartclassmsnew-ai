import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Phone } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useToast } from '../../contexts/ToastContext';
import { SystemAlert } from '../../types';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { CyberPanel, CyberButton } from '../../components/cyber';

export const AlertsPage: React.FC = () => {
  const { success } = useToast();
  const [alerts, setAlerts] = useState<SystemAlert[]>(() => StorageService.getAlerts());
  const [statusFilter, setStatusFilter] = useState<'all' | 'new' | 'reviewed' | 'in_progress' | 'resolved'>('all');

  const filtered = alerts.filter(a => statusFilter === 'all' || a.status === statusFilter);

  const handleUpdateStatus = (id: string, newStatus: SystemAlert['status']) => {
    const updated = alerts.map(a =>
      a.id === id ? { ...a, status: newStatus, updatedAt: new Date().toISOString() } : a
    );
    setAlerts(updated);
    StorageService.setAlerts(updated);
    success(`Đã cập nhật trạng thái xử lý cảnh báo thành: ${statusLabels[newStatus]}`);
  };

  const statusLabels: Record<SystemAlert['status'], string> = {
    new: 'Mới phát hiện',
    reviewed: 'Đã xem',
    in_progress: 'Đang phối hợp phụ huynh',
    resolved: 'Đã giải quyết xong'
  };

  const statusColors: Record<SystemAlert['status'], string> = {
    new: 'bg-[#FF4D9D]/15 text-[#FF7AB8] border-[#FF4D9D]/40',
    reviewed: 'bg-[#F5E900]/15 text-[#F5E900] border-[#F5E900]/40',
    in_progress: 'bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]/40',
    resolved: 'bg-[#18D9A0]/15 text-[#18D9A0] border-[#18D9A0]/40'
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <Breadcrumb items={[{ label: 'Phân tích' }, { label: 'Cảnh báo thông minh' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F4F7FF] tracking-tight">Hệ Thống Cảnh Báo Thông Minh</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Phát hiện sớm nguy cơ học tập: nghỉ nhiều, chưa nộp bài hoặc điểm số có dấu hiệu giảm
          </p>
        </div>

        {/* Filter */}
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as any)}
          className="text-xs font-bold bg-[#0D2240] border border-[#245078] focus:border-[#00D9FF] rounded-xl px-3.5 py-2.5 text-[#F4F7FF] outline-none self-start sm:self-auto cursor-pointer"
        >
          <option value="all" className="bg-[#081A35]">Tất cả trạng thái ({alerts.length})</option>
          <option value="new" className="bg-[#081A35]">Mới phát hiện</option>
          <option value="reviewed" className="bg-[#081A35]">Đã xem</option>
          <option value="in_progress" className="bg-[#081A35]">Đang xử lý</option>
          <option value="resolved" className="bg-[#081A35]">Đã giải quyết</option>
        </select>
      </div>

      {/* Alerts list */}
      <div className="space-y-4">
        {filtered.map(alt => (
          <CyberPanel
            key={alt.id}
            surface="panel"
            padding="md"
            className={`transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              alt.status === 'new' ? 'border-[#FF4D9D]/60 shadow-[0_0_16px_rgba(255,77,157,0.12)]' : ''
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`p-2.5 rounded-xl shrink-0 mt-0.5 border ${
                  alt.level === 'critical' || alt.status === 'new'
                    ? 'bg-[#FF4D9D]/15 text-[#FF7AB8] border-[#FF4D9D]/40'
                    : 'bg-[#F5E900]/15 text-[#F5E900] border-[#F5E900]/40'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span className="font-bold text-sm text-[#F4F7FF]">{alt.title}</span>
                  <span className="text-[10px] font-bold text-[#00D9FF] bg-[#081A35] border border-[#245078] px-2 py-0.5 rounded">
                    Lớp {alt.className}
                  </span>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded border ${statusColors[alt.status]}`}>
                    {statusLabels[alt.status]}
                  </span>
                </div>

                <p className="text-xs text-[#A9BCD5] leading-relaxed max-w-2xl">{alt.description}</p>
                <span className="text-[10px] text-[#A9BCD5]/80 font-mono block mt-2">
                  Phát hiện lúc: {alt.createdAt.replace('T', ' ').substring(0, 19)}
                </span>
              </div>
            </div>

            {/* Workflow status transition actions */}
            <div className="flex items-center gap-2 self-end md:self-center shrink-0 flex-wrap">
              {alt.status === 'new' && (
                <button
                  onClick={() => handleUpdateStatus(alt.id, 'reviewed')}
                  className="px-3.5 py-2 bg-[#F5E900]/15 hover:bg-[#F5E900]/25 text-[#F5E900] border border-[#F5E900]/40 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  Đánh dấu Đã xem
                </button>
              )}

              {alt.status === 'reviewed' && (
                <CyberButton
                  variant="outline"
                  size="sm"
                  icon={<Phone className="w-3.5 h-3.5" />}
                  onClick={() => handleUpdateStatus(alt.id, 'in_progress')}
                >
                  Xử lý & Gọi phụ huynh
                </CyberButton>
              )}

              {alt.status === 'in_progress' && (
                <CyberButton
                  variant="green"
                  size="sm"
                  icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  onClick={() => handleUpdateStatus(alt.id, 'resolved')}
                >
                  Hoàn tất giải quyết
                </CyberButton>
              )}

              {alt.status === 'resolved' && (
                <span className="text-xs font-bold text-[#18D9A0] flex items-center gap-1.5 whitespace-nowrap">
                  <CheckCircle2 className="w-4 h-4" /> Đã xử lý xong
                </span>
              )}
            </div>
          </CyberPanel>
        ))}

        {filtered.length === 0 && (
          <CyberPanel surface="panel" padding="lg" className="text-center text-xs text-[#A9BCD5]">
            Không có cảnh báo nào thuộc trạng thái này.
          </CyberPanel>
        )}
      </div>
    </div>
  );
};
