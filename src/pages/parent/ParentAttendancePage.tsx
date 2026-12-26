import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../services/storage';
import { Breadcrumb, CyberPanel } from '../../components/cyber';

export const ParentAttendancePage: React.FC = () => {
  const { currentUser } = useAuth();
  const linkedIds = currentUser?.linkedStudentIds || ['stu-01', 'stu-09'];
  const allStudents = StorageService.getStudents();
  const children = allStudents.filter(s => linkedIds.includes(s.id));

  const [selectedChildId, setSelectedChildId] = useState<string>(children[0]?.id || 'stu-01');
  const activeChild = children.find(c => c.id === selectedChildId) || children[0];

  const allAttendance = StorageService.getAttendance().filter(r => r.classId === activeChild?.classId);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <Breadcrumb items={[{ label: 'Phụ huynh' }, { label: 'Tình hình chuyên cần' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">Tình Hình Chuyên Cần</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Ghi nhận điểm danh hàng ngày của con, số buổi có mặt, đi trễ hoặc xin nghỉ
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
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <CyberPanel surface="panel" padding="lg" className="flex items-center justify-between">
        <div>
          <span className="text-xs text-[#00D9FF] font-cyber font-bold uppercase tracking-wider block">
            Tỷ Lệ Đi Học Chuyên Cần
          </span>
          <span className="text-3xl font-cyber font-bold text-[#18D9A0] mt-1 block">
            {activeChild?.attendanceRate}%
          </span>
          <span className="text-xs text-[#A9BCD5] mt-0.5 block">
            Lớp {activeChild?.className} · {activeChild?.team}
          </span>
        </div>

        <span className="px-3 py-1.5 bg-[#18D9A0]/15 border border-[#18D9A0]/40 text-[#18D9A0] font-bold text-xs">
          ✓ Chuyên cần xuất sắc
        </span>
      </CyberPanel>

      {/* Attendance History */}
      <CyberPanel surface="panel" padding="lg" className="space-y-3">
        <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm uppercase tracking-wider">
          Nhật Ký Điểm Danh Từng Ngày
        </h3>
        <div className="divide-y divide-[#245078]/60">
          {allAttendance.map(rec => {
            const childStatus = rec.items.find(i => i.studentId === activeChild?.id);
            return (
              <div key={rec.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold text-[#F4F7FF]">{rec.date}</span>
                  <span className="text-[#A9BCD5] ml-2">· {rec.period}</span>
                </div>
                <span className="px-2.5 py-1 text-xs font-bold bg-[#18D9A0]/15 border border-[#18D9A0]/40 text-[#18D9A0]">
                  {childStatus?.status === 'present' ? '✓ Có mặt đúng giờ' : childStatus?.status || 'Có mặt'}
                </span>
              </div>
            );
          })}
        </div>
      </CyberPanel>
    </div>
  );
};
