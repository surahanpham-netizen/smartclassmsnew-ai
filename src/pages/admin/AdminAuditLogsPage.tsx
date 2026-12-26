import React, { useState } from 'react';
import { Search, Download } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useToast } from '../../contexts/ToastContext';
import { Breadcrumb, CyberPanel, CyberButton } from '../../components/cyber';

export const AdminAuditLogsPage: React.FC = () => {
  const { success } = useToast();
  const [logs] = useState(() => StorageService.getAuditLogs());
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = logs.filter(
    l =>
      l.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.userName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.details.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleExport = () => {
    const headers = ['Mã Log', 'Thời Gian', 'Người Thực Hiện', 'Vai Trò', 'Hành Động', 'Đối Tượng', 'Chi Tiết'];
    const rows = filtered.map(l => [
      l.id,
      l.timestamp,
      `"${l.userName}"`,
      l.userRole,
      `"${l.action}"`,
      l.entity,
      `"${l.details}"`
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Audit_Log_SmartClass_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Đã xuất nhật ký Audit Log hệ thống!');
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Quản trị hệ thống' }, { label: 'Nhật ký Audit Log' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
            Nhật Ký Thao Tác Hệ Thống (Audit Log)
          </h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Ghi nhận toàn bộ thao tác sửa điểm, điểm danh, xóa học sinh hoặc thay đổi quyền hạn
          </p>
        </div>

        <CyberButton variant="outline" size="md" icon={<Download className="w-4 h-4" />} onClick={handleExport}>
          Xuất Báo Cáo Audit Log
        </CyberButton>
      </div>

      <CyberPanel surface="panel" padding="md" className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="w-4 h-4 text-[#00D9FF]/70 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Tìm theo hành động, người thực hiện, chi tiết..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] outline-none"
          />
        </div>

        <span className="text-xs text-[#00D9FF] font-mono">
          Tổng cộng: {filtered.length} bản ghi
        </span>
      </CyberPanel>

      <CyberPanel surface="panel" padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0D2240] border-b border-[#245078] text-[#00D9FF] font-cyber font-bold uppercase text-[11px]">
                <th className="py-3.5 px-4">Thời Gian</th>
                <th className="py-3.5 px-4">Người Thực Hiện</th>
                <th className="py-3.5 px-4">Hành Động</th>
                <th className="py-3.5 px-4">Đối Tượng</th>
                <th className="py-3.5 px-4">Nội Dung Chi Tiết Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#245078]/60">
              {filtered.map(log => (
                <tr key={log.id} className="hover:bg-[#16365B]/60 transition-colors">
                  <td className="py-3 px-4 font-mono text-[#A9BCD5] whitespace-nowrap">{log.timestamp}</td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-[#F4F7FF] block">{log.userName}</span>
                    <span className="text-[10px] text-[#A9BCD5] uppercase font-mono">{log.userRole}</span>
                  </td>
                  <td className="py-3 px-4 font-semibold text-[#F4F7FF]">{log.action}</td>
                  <td className="py-3 px-4">
                    <span className="font-mono text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/40 px-2 py-0.5 text-[11px]">
                      {log.entity}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[#A9BCD5] leading-relaxed">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CyberPanel>
    </div>
  );
};
