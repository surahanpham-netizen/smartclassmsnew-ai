import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GraduationCap,
  Users,
  BookOpen,
  History,
  Database
} from 'lucide-react';
import { StatCard } from '../../components/common/StatCard';
import { StorageService } from '../../services/storage';
import { Breadcrumb, CyberPanel, CyberButton } from '../../components/cyber';

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();

  const users = StorageService.getUsers();
  const classes = StorageService.getClasses();
  const students = StorageService.getStudents();
  const auditLogs = StorageService.getAuditLogs();

  const teacherCount = users.filter(u => u.role === 'TEACHER').length;
  const studentCount = students.length;

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Quản trị hệ thống' }, { label: 'Tổng quan toàn trường' }]} />

      {/* Admin Hero Banner */}
      <CyberPanel
        surface="panel"
        padding="lg"
        className="bg-gradient-to-r from-[#0A2042] via-[#102746] to-[#0D2240] border-[#00D9FF]/50"
      >
        <span className="inline-block px-3 py-1 bg-[#00D9FF]/15 border border-[#00D9FF]/40 text-[#00D9FF] text-xs font-cyber font-bold uppercase tracking-wider mb-3">
          Bảng Điều Khiển Quản Trị Hệ Thống Toàn Trường
        </span>
        <h1 className="text-2xl sm:text-3xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
          Trường THCS Lê Quý Đôn
        </h1>
        <p className="mt-2 text-xs sm:text-sm text-[#A9BCD5] max-w-xl leading-relaxed">
          Năm học 2025 - 2026 đang diễn ra bình thường. Toàn bộ cơ sở dữ liệu học sinh, giáo viên và hệ thống điểm số được bảo mật và tự động sao lưu.
        </p>

        <div className="mt-5 flex items-center gap-3 flex-wrap">
          <CyberButton variant="primary" size="md" onClick={() => navigate('/admin/users')}>
            Quản lý tài khoản người dùng
          </CyberButton>
          <CyberButton variant="outline" size="md" onClick={() => navigate('/admin/audit-logs')}>
            Xem nhật ký Audit Log
          </CyberButton>
        </div>
      </CyberPanel>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Tổng Số Lớp Học"
          value={classes.length}
          subtitle="Khối 6, 7, 8, 9"
          icon={<BookOpen className="w-5 h-5" />}
          iconBg="bg-[#00D9FF]/15 border border-[#00D9FF]/40"
          iconColor="text-[#00D9FF]"
          onClick={() => navigate('/admin/schools')}
        />
        <StatCard
          title="Đội Ngũ Giáo Viên"
          value={teacherCount}
          subtitle="Giáo viên bộ môn & CN"
          icon={<GraduationCap className="w-5 h-5" />}
          iconBg="bg-[#18D9A0]/15 border border-[#18D9A0]/40"
          iconColor="text-[#18D9A0]"
          onClick={() => navigate('/admin/users')}
        />
        <StatCard
          title="Tổng Học Sinh Số"
          value={studentCount}
          subtitle="Dữ liệu học bạ số hóa"
          icon={<Users className="w-5 h-5" />}
          iconBg="bg-[#A45CFF]/15 border border-[#A45CFF]/40"
          iconColor="text-[#C79BFF]"
          onClick={() => navigate('/admin/users')}
        />
        <StatCard
          title="Nhật Ký Thao Tác"
          value={auditLogs.length}
          subtitle="Được ghi nhận an toàn"
          icon={<History className="w-5 h-5" />}
          iconBg="bg-[#F5E900]/15 border border-[#F5E900]/40"
          iconColor="text-[#F5E900]"
          onClick={() => navigate('/admin/audit-logs')}
        />
      </div>

      {/* Audit Logs & System Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <CyberPanel surface="panel" padding="lg" className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between border-b border-[#245078] pb-3">
            <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm uppercase tracking-wider">
              Nhật Ký Thao Tác Trọng Yếu (Audit Log)
            </h3>
            <button
              onClick={() => navigate('/admin/audit-logs')}
              className="text-xs font-semibold text-[#00D9FF] hover:text-[#65BFFF] cursor-pointer"
            >
              Xem tất cả →
            </button>
          </div>

          <div className="divide-y divide-[#245078]/60">
            {auditLogs.slice(0, 5).map(log => (
              <div key={log.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                <div>
                  <span className="font-bold text-[#F4F7FF]">{log.action}</span>
                  <span className="text-[#00D9FF] font-mono ml-2">[{log.entity}]</span>
                  <p className="text-[#A9BCD5] text-[11px] mt-0.5">{log.details}</p>
                  <span className="text-[10px] text-[#A9BCD5]/80 font-mono block mt-1">
                    Thực hiện bởi: {log.userName} ({log.userRole})
                  </span>
                </div>
                <span className="text-[10px] font-mono text-[#A9BCD5] shrink-0">{log.timestamp}</span>
              </div>
            ))}
          </div>
        </CyberPanel>

        {/* System Settings & Storage Backup shortcut */}
        <CyberPanel surface="panel" padding="lg" className="space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm uppercase tracking-wider border-b border-[#245078] pb-3">
              Thông Tin Hệ Thống
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 bg-[#18D9A0]/10 text-[#18D9A0] border border-[#18D9A0]/35">
                <span className="font-semibold">Cơ sở dữ liệu:</span>
                <span className="font-bold">Hoạt động ổn định</span>
              </div>

              <div className="flex items-center justify-between p-3 bg-[#00D9FF]/10 text-[#00D9FF] border border-[#00D9FF]/35">
                <span className="font-semibold">Sao lưu tự động:</span>
                <span className="font-bold">Đã lưu lúc 03:00 AM</span>
              </div>

              <div className="flex items-center justify-between p-3 bg-[#081A35] text-[#A9BCD5] border border-[#245078]">
                <span className="font-semibold">Phiên bản Smart Class:</span>
                <span className="font-mono font-bold text-[#F4F7FF]">v2.5.0-Cyber</span>
              </div>
            </div>
          </div>

          <CyberButton
            variant="primary"
            size="md"
            icon={<Database className="w-4 h-4" />}
            className="w-full"
            onClick={() => navigate('/admin/settings')}
          >
            Trung Tâm Sao Lưu &amp; Cấu Hình
          </CyberButton>
        </CyberPanel>
      </div>
    </div>
  );
};
