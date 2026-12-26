import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../services/storage';
import { Breadcrumb, CyberPanel } from '../../components/cyber';

export const ParentGradesPage: React.FC = () => {
  const { currentUser } = useAuth();
  const linkedIds = currentUser?.linkedStudentIds || ['stu-01', 'stu-09'];
  const allStudents = StorageService.getStudents();
  const children = allStudents.filter(s => linkedIds.includes(s.id));

  const [selectedChildId, setSelectedChildId] = useState<string>(children[0]?.id || 'stu-01');
  const activeChild = children.find(c => c.id === selectedChildId) || children[0];

  const grades = StorageService.getGrades().filter(g => g.studentId === activeChild?.id);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <Breadcrumb items={[{ label: 'Phụ huynh' }, { label: 'Bảng điểm của con' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">Bảng Điểm Của Con</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Theo dõi chi tiết điểm kiểm tra thường xuyên, giữa kỳ và điểm trung bình từng môn
          </p>
        </div>

        {/* Child Selector */}
        <div className="flex items-center gap-2 flex-wrap">
          {children.map(c => (
            <button
              key={c.id}
              onClick={() => setSelectedChildId(c.id)}
              className={`px-3 py-1.5 text-xs font-bold transition-all border cursor-pointer ${
                selectedChildId === c.id
                  ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] border-transparent shadow-[0_0_12px_rgba(0,217,255,0.3)]'
                  : 'bg-[#081A35] border-[#245078] text-[#A9BCD5] hover:bg-[#16365B]'
              }`}
            >
              {c.name} (Lớp {c.className})
            </button>
          ))}
        </div>
      </div>

      <CyberPanel surface="panel" padding="lg" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs text-[#00D9FF] font-cyber font-bold uppercase tracking-wider block">
            Học Lực Tổng Hợp
          </span>
          <h3 className="text-3xl font-cyber font-bold text-[#F4F7FF] mt-1">
            {activeChild?.gpa} <span className="text-sm font-normal text-[#A9BCD5]">/ 10</span>
          </h3>
          <span className="text-xs text-[#A9BCD5] mt-1 block">
            Xếp hạng <strong className="text-[#F5E900] font-mono">#{activeChild?.rank}</strong> toàn lớp · Hạnh kiểm:{' '}
            <strong className="text-[#18D9A0]">{activeChild?.conduct}</strong>
          </span>
        </div>

        <div className="text-right">
          <span className="text-xs text-[#C79BFF] bg-[#A45CFF]/15 border border-[#A45CFF]/40 font-bold px-3 py-1.5 inline-block">
            Học sinh Tiêu biểu khối {activeChild?.className.substring(0, 1)}
          </span>
        </div>
      </CyberPanel>

      {/* Grades Table */}
      <CyberPanel surface="panel" padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0D2240] border-b border-[#245078] text-[#00D9FF] font-cyber font-bold uppercase text-[11px]">
                <th className="py-3.5 px-4">Môn Học</th>
                <th className="py-3.5 px-4">Điểm Thường Xuyên (x1)</th>
                <th className="py-3.5 px-4">Giữa Kỳ (x2)</th>
                <th className="py-3.5 px-4">Cuối Kỳ (x3)</th>
                <th className="py-3.5 px-4">Điểm TB Môn</th>
                <th className="py-3.5 px-4">Đánh Giá Của Giáo Viên</th>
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
                  <td className="py-3.5 px-4 text-[#A9BCD5] italic text-[11px]">{g.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CyberPanel>
    </div>
  );
};
