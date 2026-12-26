import React from 'react';
import { Award } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../services/storage';
import { Breadcrumb, CyberPanel } from '../../components/cyber';

export const StudentGradesPage: React.FC = () => {
  const { currentUser } = useAuth();
  const studentId = currentUser?.studentId || 'stu-01';
  const allStudents = StorageService.getStudents();
  const me = allStudents.find(s => s.id === studentId) || allStudents[0];

  const grades = StorageService.getGrades().filter(g => g.studentId === me.id);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <Breadcrumb items={[{ label: 'Học tập' }, { label: 'Bảng điểm cá nhân' }]} />

      <div>
        <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">Bảng Điểm Cá Nhân</h1>
        <p className="text-xs text-[#A9BCD5] mt-1">
          Hồ sơ kết quả học tập, điểm thường xuyên, giữa kỳ và nhận xét môn học
        </p>
      </div>

      {/* GPA summary card */}
      <CyberPanel surface="panel" padding="lg" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-cyber font-bold text-[#00D9FF] uppercase tracking-wider flex items-center gap-1.5">
            <Award className="w-4 h-4" />
            Điểm Trung Bình Tích Lũy
          </span>
          <span className="text-4xl font-cyber font-bold text-[#00D9FF] mt-1.5 block tabular-nums">
            {me.gpa} <span className="text-sm font-normal text-[#A9BCD5]">/ 10</span>
          </span>
          <span className="text-xs text-[#A9BCD5] mt-1 block">
            Xếp hạng <strong className="text-[#F5E900] font-mono">#{me.rank}</strong> · Hạnh kiểm:{' '}
            <strong className="text-[#18D9A0]">{me.conduct}</strong>
          </span>
        </div>

        <div className="p-4 bg-[#102746] border border-[#00D9FF]/35 text-xs text-[#F4F7FF] max-w-xs">
          <p className="font-bold text-[#00D9FF] mb-1">Nhận xét của giáo viên chủ nhiệm:</p>
          <p className="italic text-[#A9BCD5] leading-relaxed">
            {me.notes || 'Học tập tích cực, phát biểu xây dựng bài sôi nổi.'}
          </p>
        </div>
      </CyberPanel>

      {/* Grade Table */}
      <CyberPanel surface="panel" padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0D2240] border-b border-[#245078] text-[#00D9FF] font-cyber font-bold uppercase text-[11px]">
                <th className="py-3.5 px-4">Môn Học</th>
                <th className="py-3.5 px-4">Điểm Thường Xuyên (x1)</th>
                <th className="py-3.5 px-4">Giữa Kỳ (x2)</th>
                <th className="py-3.5 px-4">Cuối Kỳ (x3)</th>
                <th className="py-3.5 px-4">Điểm TB</th>
                <th className="py-3.5 px-4">Lời Nhận Xét</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#245078]/60">
              {grades.map(g => (
                <tr key={g.id} className="hover:bg-[#16365B]/60 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-[#F4F7FF]">{g.subject}</td>
                  <td className="py-3.5 px-4 font-mono font-medium text-[#A9BCD5]">
                    {g.regularGrades.join(' · ')}
                  </td>
                  <td className="py-3.5 px-4 font-mono font-bold text-[#F4F7FF]">{g.midtermGrade}</td>
                  <td className="py-3.5 px-4 font-mono font-bold text-[#F4F7FF]">{g.finalGrade}</td>
                  <td className="py-3.5 px-4 font-mono font-bold text-[#18D9A0] text-sm">{g.averageGrade}</td>
                  <td className="py-3.5 px-4 text-[#A9BCD5] text-[11px] italic">{g.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CyberPanel>
    </div>
  );
};
