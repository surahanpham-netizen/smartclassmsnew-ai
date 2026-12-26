import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Calendar, FileText } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../services/storage';
import { CyberPanel, CyberButton } from '../../components/cyber';
import { Breadcrumb } from '../../components/common/Breadcrumb';

export const StudentDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const studentId = currentUser?.studentId || 'stu-01';
  const allStudents = StorageService.getStudents();
  const me = allStudents.find(s => s.id === studentId) || allStudents[0];

  const assignments = StorageService.getAssignments().filter(
    a => a.classId === me.classId || a.classId === 'all'
  );
  const submissions = StorageService.getSubmissions().filter(s => s.studentId === me.id);
  const schedule = StorageService.getSchedule().filter(s => s.classId === me.classId);
  const rewards = StorageService.getRewards().filter(r => r.studentId === me.id);

  const pendingAssignments = assignments.filter(
    a => !submissions.some(s => s.assignmentId === a.id)
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      <Breadcrumb items={[{ label: 'Cổng Học Sinh' }, { label: 'Tổng quan' }]} />

      {/* Student Welcome Header */}
      <CyberPanel
        padding="lg"
        className="bg-gradient-to-r from-[#0D2240] via-[#102746] to-[#0A2042] border-[#00D9FF]/40 shadow-[0_0_24px_rgba(0,217,255,0.12)]"
      >
        <span className="inline-block px-3 py-1 rounded-lg bg-[#081A35] border border-[#00D9FF]/40 text-[#00D9FF] text-xs font-semibold mb-3">
          Cổng Thông Tin Học Sinh · Lớp {me.className}
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F7FF] tracking-tight">
          Chào {me.name}!
        </h1>
        <p className="mt-2 text-sm text-[#A9BCD5] max-w-xl">
          Hôm nay em có <strong className="text-[#F4F7FF] font-semibold">2 tiết học</strong>. Điểm trung bình hiện tại của em là{' '}
          <strong className="text-[#00D9FF] font-mono font-bold tabular-nums">{me.gpa}</strong> (Hạng #{me.rank} toàn lớp).
        </p>

        <div className="mt-5 flex items-center gap-3 flex-wrap">
          <CyberButton
            variant="primary"
            size="md"
            onClick={() => navigate('/student/assignments')}
          >
            Xem bài tập cần nộp ({pendingAssignments.length})
          </CyberButton>
        </div>
      </CyberPanel>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <CyberPanel surface="card" padding="md">
          <span className="text-[10px] text-[#A9BCD5] font-bold uppercase block">Điểm Trung Bình</span>
          <span className="text-2xl font-bold text-[#00D9FF] mt-1 block tabular-nums">{me.gpa}</span>
          <span className="text-[10px] text-[#65BFFF]">Xếp hạng #{me.rank}</span>
        </CyberPanel>

        <CyberPanel surface="card" padding="md">
          <span className="text-[10px] text-[#A9BCD5] font-bold uppercase block">Chuyên Cần</span>
          <span className="text-2xl font-bold text-[#18D9A0] mt-1 block tabular-nums">{me.attendanceRate}%</span>
          <span className="text-[10px] text-[#A9BCD5]">Không có vi phạm</span>
        </CyberPanel>

        <CyberPanel surface="card" padding="md">
          <span className="text-[10px] text-[#A9BCD5] font-bold uppercase block">Bài Cần Hoàn Thành</span>
          <span className="text-2xl font-bold text-[#F5E900] mt-1 block tabular-nums">{pendingAssignments.length}</span>
          <span className="text-[10px] text-[#A9BCD5]">Hạn nộp tuần này</span>
        </CyberPanel>

        <CyberPanel surface="card" padding="md">
          <span className="text-[10px] text-[#A9BCD5] font-bold uppercase block">Huy Hiệu Đã Đạt</span>
          <span className="text-2xl font-bold text-[#C79BFF] mt-1 block tabular-nums">{rewards.length}</span>
          <span className="text-[10px] text-[#A9BCD5]">Tiếp tục phát huy</span>
        </CyberPanel>
      </div>

      {/* Pending Homework & Today's Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Homework to do */}
        <CyberPanel padding="md" className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#F4F7FF] text-base flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#F5E900]" />
              <span>Bài Tập Cần Hoàn Thành</span>
            </h3>
            <Link to="/student/assignments" className="text-xs font-semibold text-[#00D9FF] hover:text-[#65BFFF]">
              Xem tất cả
            </Link>
          </div>

          {assignments.length === 0 ? (
            <p className="text-xs text-[#A9BCD5] py-6 text-center">Không có bài tập nào cần làm</p>
          ) : (
            <div className="space-y-3">
              {assignments.map(asg => {
                const sub = submissions.find(s => s.assignmentId === asg.id);
                return (
                  <div
                    key={asg.id}
                    className="p-3.5 bg-[#081A35] rounded-xl border border-[#245078] flex items-center justify-between gap-3 text-xs hover:border-[#00D9FF]/50 transition-colors"
                  >
                    <div>
                      <span className="text-[10px] font-bold text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/30 px-1.5 py-0.5 rounded uppercase">
                        {asg.subject}
                      </span>
                      <h4 className="font-bold text-[#F4F7FF] mt-1">{asg.title}</h4>
                      <span className="text-[#A9BCD5] text-[11px] block mt-0.5">
                        Hạn chót: <strong className="font-mono text-[#65BFFF]">{asg.dueDate.split('T')[0]}</strong>
                      </span>
                    </div>

                    {sub ? (
                      <span className="px-2.5 py-1 bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/40 font-bold rounded-lg text-xs shrink-0 tabular-nums">
                        {sub.status === 'graded' ? `${sub.score} điểm` : 'Đã nộp bài'}
                      </span>
                    ) : (
                      <CyberButton
                        variant="primary"
                        size="sm"
                        onClick={() => navigate('/student/assignments')}
                      >
                        Nộp bài
                      </CyberButton>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CyberPanel>

        {/* Schedule */}
        <CyberPanel padding="md" className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#F4F7FF] text-base flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#00D9FF]" />
              <span>Thời Khóa Biểu Của Lớp {me.className}</span>
            </h3>
            <Link to="/student/schedule" className="text-xs font-semibold text-[#00D9FF] hover:text-[#65BFFF]">
              Chi tiết tuần
            </Link>
          </div>

          <div className="space-y-2.5">
            {schedule.slice(0, 4).map(item => (
              <div key={item.id} className="p-3 bg-[#081A35] rounded-xl border border-[#245078] text-xs flex items-center justify-between hover:border-[#00D9FF]/50 transition-colors">
                <div>
                  <span className="font-mono font-bold text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/30 px-1.5 py-0.5 rounded text-[10px]">
                    Thứ {item.dayOfWeek} · Tiết {item.period}
                  </span>
                  <h4 className="font-bold text-[#F4F7FF] mt-1">{item.subject}</h4>
                  <span className="text-[#A9BCD5] text-[11px]">{item.room} · {item.teacherName}</span>
                </div>
                <span className="font-mono text-[#65BFFF] text-[11px] tabular-nums">{item.time}</span>
              </div>
            ))}
          </div>
        </CyberPanel>
      </div>
    </div>
  );
};
