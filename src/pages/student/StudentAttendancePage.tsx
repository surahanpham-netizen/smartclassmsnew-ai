import React from 'react';
import { UserCheck, CheckCircle2, Clock, Calendar } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../services/storage';
import { Breadcrumb, CyberPanel } from '../../components/cyber';

export const StudentAttendancePage: React.FC = () => {
  const { currentUser } = useAuth();
  const studentId = currentUser?.studentId || 'stu-01';
  const allStudents = StorageService.getStudents();
  const me = allStudents.find(s => s.id === studentId) || allStudents[0];

  const allAttendance = StorageService.getAttendance().filter(r => r.classId === me.classId);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <Breadcrumb items={[{ label: 'Học tập' }, { label: 'Chuyên cần cá nhân' }]} />

      <div>
        <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
          Tình Hình Chuyên Cần Cá Nhân
        </h1>
        <p className="text-xs text-[#A9BCD5] mt-1">
          Lịch sử tham gia các buổi học, số buổi có mặt, đi trễ hoặc vắng có phép
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <CyberPanel surface="card" padding="md" className="text-center">
          <span className="text-[10px] text-[#A9BCD5] font-cyber font-bold uppercase tracking-wider block">
            Tỷ Lệ Chuyên Cần
          </span>
          <span className="text-2xl font-cyber font-bold text-[#18D9A0] mt-1.5 block tabular-nums">
            {me.attendanceRate}%
          </span>
        </CyberPanel>
        <CyberPanel surface="card" padding="md" className="text-center">
          <span className="text-[10px] text-[#A9BCD5] font-cyber font-bold uppercase tracking-wider block">
            Có Mặt
          </span>
          <span className="text-2xl font-cyber font-bold text-[#F4F7FF] mt-1.5 block tabular-nums flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-5 h-5 text-[#18D9A0]" /> 48 buổi
          </span>
        </CyberPanel>
        <CyberPanel surface="card" padding="md" className="text-center">
          <span className="text-[10px] text-[#A9BCD5] font-cyber font-bold uppercase tracking-wider block">
            Đi Trễ
          </span>
          <span className="text-2xl font-cyber font-bold text-[#F5E900] mt-1.5 block tabular-nums flex items-center justify-center gap-1.5">
            <Clock className="w-5 h-5 text-[#F5E900]" /> 0
          </span>
        </CyberPanel>
        <CyberPanel surface="card" padding="md" className="text-center">
          <span className="text-[10px] text-[#A9BCD5] font-cyber font-bold uppercase tracking-wider block">
            Nghỉ Có Phép
          </span>
          <span className="text-2xl font-cyber font-bold text-[#00D9FF] mt-1.5 block tabular-nums flex items-center justify-center gap-1.5">
            <Calendar className="w-5 h-5 text-[#00D9FF]" /> 1 buổi
          </span>
        </CyberPanel>
      </div>

      {/* History table */}
      <CyberPanel surface="panel" padding="lg">
        <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm mb-4 flex items-center gap-2 uppercase tracking-wider">
          <UserCheck className="w-4 h-4 text-[#00D9FF]" />
          Chi Tiết Các Buổi Học Gần Nhất
        </h3>
        <div className="divide-y divide-[#245078]/60">
          {allAttendance.map(rec => {
            const myStatus = rec.items.find(i => i.studentId === me.id);
            return (
              <div key={rec.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold text-[#F4F7FF]">{rec.date}</span>
                  <span className="text-[#A9BCD5] ml-2">· {rec.period}</span>
                </div>
                <span className="px-2.5 py-1 text-xs font-bold bg-[#18D9A0]/15 border border-[#18D9A0]/40 text-[#18D9A0]">
                  {myStatus?.status === 'present' ? '✓ Có mặt' : myStatus?.status || 'Có mặt'}
                </span>
              </div>
            );
          })}
        </div>
      </CyberPanel>
    </div>
  );
};
