import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  BarChart3,
  FileText,
  MessageSquare
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../services/storage';
import { Breadcrumb, CyberPanel } from '../../components/cyber';

export const ParentDashboard: React.FC = () => {
  const { currentUser } = useAuth();

  const linkedIds = currentUser?.linkedStudentIds || ['stu-01', 'stu-09'];
  const allStudents = StorageService.getStudents();
  const children = allStudents.filter(s => linkedIds.includes(s.id));

  const [selectedChildId, setSelectedChildId] = useState<string>(children[0]?.id || 'stu-01');
  const activeChild = children.find(c => c.id === selectedChildId) || children[0];

  if (!activeChild) {
    return (
      <div className="text-center py-20 text-[#A9BCD5]">
        Không tìm thấy thông tin học sinh được liên kết
      </div>
    );
  }

  const submissions = StorageService.getSubmissions().filter(s => s.studentId === activeChild.id);
  const rewards = StorageService.getRewards().filter(r => r.studentId === activeChild.id);
  const alerts = StorageService.getAlerts().filter(a => a.studentId === activeChild.id);
  const assignments = StorageService.getAssignments().filter(a => a.classId === activeChild.classId);

  const pendingCount = Math.max(0, assignments.length - submissions.length);

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Phụ huynh' }, { label: 'Tổng quan theo dõi con' }]} />

      {/* Child Switcher Header Bar */}
      <CyberPanel surface="panel" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs font-cyber font-bold text-[#00D9FF] uppercase tracking-wider">
            Đang theo dõi hồ sơ con:
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {children.map(c => (
              <button
                key={c.id}
                onClick={() => setSelectedChildId(c.id)}
                className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold transition-all cursor-pointer border ${
                  selectedChildId === c.id
                    ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] border-transparent shadow-[0_0_12px_rgba(0,217,255,0.3)]'
                    : 'bg-[#081A35] hover:bg-[#16365B] text-[#A9BCD5] border-[#245078]'
                }`}
              >
                <img src={c.avatar} alt={c.name} className="w-5 h-5 object-cover" />
                <span>{c.name} (Lớp {c.className})</span>
              </button>
            ))}
          </div>
        </div>

        <Link
          to="/parent/chat"
          className="flex items-center gap-1.5 px-4 py-2 bg-[#A45CFF]/15 hover:bg-[#A45CFF]/25 text-[#C79BFF] border border-[#A45CFF]/45 font-bold text-xs transition-colors self-start sm:self-auto"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Nhắn Tin Giáo Viên</span>
        </Link>
      </CyberPanel>

      {/* Hero Card for Active Child */}
      <CyberPanel
        surface="panel"
        padding="lg"
        className="bg-gradient-to-r from-[#0A2042] via-[#102746] to-[#0D2240] border-[#00D9FF]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-6"
      >
        <div className="flex items-center gap-4">
          <img
            src={activeChild.avatar}
            alt={activeChild.name}
            className="w-20 h-20 object-cover border-2 border-[#00D9FF]/60 shadow-[0_0_18px_rgba(0,217,255,0.25)]"
          />
          <div>
            <span className="inline-block px-2.5 py-0.5 bg-[#00D9FF]/15 border border-[#00D9FF]/40 text-[#00D9FF] text-xs font-bold mb-1.5">
              Lớp {activeChild.className} · {activeChild.team}
            </span>
            <h2 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
              {activeChild.name}
            </h2>
            <p className="text-xs text-[#A9BCD5] mt-1">
              GVCN: Cô Trần Thị Mai Phương · Năm học 2025 - 2026
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 sm:border-l sm:border-[#245078] sm:pl-6">
          <div>
            <span className="text-xs text-[#A9BCD5] block">Điểm trung bình</span>
            <span className="text-3xl font-cyber font-bold text-[#00D9FF] tracking-tight">
              {activeChild.gpa}
            </span>
            <span className="text-[10px] text-[#F5E900] font-mono block">
              Hạng #{activeChild.rank} toàn lớp
            </span>
          </div>

          <div>
            <span className="text-xs text-[#A9BCD5] block">Chuyên cần</span>
            <span className="text-3xl font-cyber font-bold tracking-tight text-[#18D9A0]">
              {activeChild.attendanceRate}%
            </span>
            <span className="text-[10px] text-[#A9BCD5] block">
              Hạnh kiểm: {activeChild.conduct}
            </span>
          </div>
        </div>
      </CyberPanel>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <CyberPanel surface="card" padding="md">
          <span className="text-[10px] text-[#A9BCD5] font-cyber font-bold uppercase tracking-wider block">
            Học Lực Toàn Diện
          </span>
          <span className="text-xl font-cyber font-bold text-[#F4F7FF] mt-1.5 block">
            {activeChild.gpa >= 8.0 ? 'Học sinh Giỏi' : 'Học sinh Khá'}
          </span>
          <span className="text-[10px] text-[#00D9FF]">Kỳ II 2025-2026</span>
        </CyberPanel>

        <CyberPanel surface="card" padding="md">
          <span className="text-[10px] text-[#A9BCD5] font-cyber font-bold uppercase tracking-wider block">
            Bài Tập Đã Nộp
          </span>
          <span className="text-xl font-cyber font-bold text-[#00D9FF] mt-1.5 block tabular-nums">
            {submissions.length} bài
          </span>
          <span className="text-[10px] text-[#A9BCD5]">
            {pendingCount > 0 ? `Còn ${pendingCount} bài chưa nộp` : 'Hoàn thành đầy đủ'}
          </span>
        </CyberPanel>

        <CyberPanel surface="card" padding="md">
          <span className="text-[10px] text-[#A9BCD5] font-cyber font-bold uppercase tracking-wider block">
            Huy Hiệu Thi Đua
          </span>
          <span className="text-xl font-cyber font-bold text-[#F5E900] mt-1.5 block tabular-nums">
            {rewards.length} huy hiệu
          </span>
          <span className="text-[10px] text-[#A9BCD5]">Ghi nhận tiến bộ</span>
        </CyberPanel>

        <CyberPanel surface="card" padding="md">
          <span className="text-[10px] text-[#A9BCD5] font-cyber font-bold uppercase tracking-wider block">
            Cảnh Báo Chuyên Cần
          </span>
          <span
            className={`text-xl font-cyber font-bold mt-1.5 block ${
              alerts.length > 0 ? 'text-[#FF4D9D]' : 'text-[#18D9A0]'
            }`}
          >
            {alerts.length > 0 ? `${alerts.length} lưu ý` : 'Bình thường'}
          </span>
          <span className="text-[10px] text-[#A9BCD5]">{alerts.length} cảnh báo học tập</span>
        </CyberPanel>
      </div>

      {/* Teacher Note & Quick Access */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Teacher Note */}
        <CyberPanel surface="panel" padding="lg" className="space-y-3">
          <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm flex items-center justify-between">
            <span>Lời Nhận Xét Của Giáo Viên Chủ Nhiệm</span>
            <span className="text-[10px] font-mono text-[#00D9FF]">Cập nhật tuần này</span>
          </h3>
          <p className="text-xs text-[#A9BCD5] bg-[#081A35] p-4 border border-[#245078] leading-relaxed italic">
            "{activeChild.notes || 'Cháu học tập rất chăm chỉ, tư duy nhanh nhạy và lễ phép.'}"
          </p>
        </CyberPanel>

        {/* Quick links to child's details */}
        <CyberPanel surface="panel" padding="lg" className="space-y-3">
          <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm">Xem Chi Tiết Từng Phần</h3>
          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/parent/grades"
              className="p-3.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/50 text-xs font-bold text-[#F4F7FF] transition-colors flex items-center justify-between"
            >
              <span>Xem Sổ Điểm Con</span>
              <BarChart3 className="w-4 h-4 text-[#00D9FF]" />
            </Link>

            <Link
              to="/parent/attendance"
              className="p-3.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#18D9A0]/50 text-xs font-bold text-[#F4F7FF] transition-colors flex items-center justify-between"
            >
              <span>Xem Chuyên Cần</span>
              <CheckCircle2 className="w-4 h-4 text-[#18D9A0]" />
            </Link>

            <Link
              to="/parent/assignments"
              className="p-3.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#F5E900]/50 text-xs font-bold text-[#F4F7FF] transition-colors flex items-center justify-between"
            >
              <span>Bài Tập Về Nhà</span>
              <FileText className="w-4 h-4 text-[#F5E900]" />
            </Link>

            <Link
              to="/parent/chat"
              className="p-3.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#A45CFF]/50 text-xs font-bold text-[#F4F7FF] transition-colors flex items-center justify-between"
            >
              <span>Trao Đổi Giáo Viên</span>
              <MessageSquare className="w-4 h-4 text-[#C79BFF]" />
            </Link>
          </div>
        </CyberPanel>
      </div>
    </div>
  );
};
