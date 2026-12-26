import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { Sparkles, RotateCw, CheckCircle2, UserCheck } from 'lucide-react';
import { Student } from '../../types';
import { CyberPanel } from '../cyber';

interface LuckyWheelProps {
  students: Student[];
}

export const LuckyWheel: React.FC<LuckyWheelProps> = ({ students }) => {
  const [excludeSelected, setExcludeSelected] = useState<boolean>(true);
  const [calledStudentIds, setCalledStudentIds] = useState<string[]>([]);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [currentRotation, setCurrentRotation] = useState<number>(0);

  const availableStudents = excludeSelected
    ? students.filter(s => !calledStudentIds.includes(s.id))
    : students;

  const spinWheel = () => {
    if (isSpinning || availableStudents.length === 0) return;

    setIsSpinning(true);
    setSelectedStudent(null);

    // Pick random index
    const randomIndex = Math.floor(Math.random() * availableStudents.length);
    const targetStudent = availableStudents[randomIndex];

    // Compute rotation: Each slice angle = 360 / availableStudents.length
    const sliceAngle = 360 / availableStudents.length;
    // Pin is at top (90 deg in standard cartesian or 270 deg)
    // Extra full turns (5 to 8 rotations)
    const extraTurns = 360 * (5 + Math.floor(Math.random() * 3));
    const targetAngle = 360 - (randomIndex * sliceAngle + sliceAngle / 2);
    const totalRotation = currentRotation + extraTurns + (targetAngle - (currentRotation % 360));

    setCurrentRotation(totalRotation);

    setTimeout(() => {
      setIsSpinning(false);
      setSelectedStudent(targetStudent);
      if (excludeSelected) {
        setCalledStudentIds(prev => [...prev, targetStudent.id]);
      }
      // Trigger confetti celebration
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 }
      });
    }, 4000);
  };

  const handleResetCalled = () => {
    setCalledStudentIds([]);
    setSelectedStudent(null);
  };

  // Slices colors
  const sliceColors = [
    '#2563EB', '#7C3AED', '#059669', '#D97706',
    '#DC2626', '#0891B2', '#4F46E5', '#EA580C',
    '#16A34A', '#9333EA', '#0284C7', '#CA8A04'
  ];

  return (
    <CyberPanel surface="panel" padding="lg" className="flex flex-col items-center">
      <div className="flex items-center justify-between w-full mb-6 flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#F5E900]/15 border border-[#F5E900]/40 flex items-center justify-center text-[#F5E900]">
            <Sparkles className="w-5 h-5" />
          </div>
          <h3 className="font-black text-[#F4F7FF] text-lg tracking-tight">Vòng Quay May Mắn</h3>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer text-[#A9BCD5] font-semibold">
            <input
              type="checkbox"
              checked={excludeSelected}
              onChange={e => setExcludeSelected(e.target.checked)}
              className="rounded accent-[#00D9FF]"
            />
            Loại bạn đã gọi
          </label>
          {calledStudentIds.length > 0 && (
            <button
              onClick={handleResetCalled}
              className="text-[#00D9FF] hover:text-[#65BFFF] font-bold transition-colors cursor-pointer"
            >
              Đặt lại ({calledStudentIds.length})
            </button>
          )}
        </div>
      </div>

      {/* Wheel Container */}
      <div className="relative w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center my-4">
        {/* Pointer indicator */}
        <div className="absolute -top-3 z-20 w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[24px] border-t-[#F5E900] filter drop-shadow-[0_0_8px_rgba(245,233,0,0.6)]" />

        {/* The rotating wheel */}
        <div
          className="w-full h-full rounded-full border-4 border-[#00D9FF] shadow-[0_0_30px_rgba(0,217,255,0.28)] overflow-hidden relative"
          style={{
            transform: `rotate(${currentRotation}deg)`,
            transition: isSpinning ? 'transform 4s cubic-bezier(0.15, 0.9, 0.25, 1)' : 'none'
          }}
        >
          {availableStudents.length === 0 ? (
            <div className="w-full h-full flex items-center justify-center bg-[#081A35] text-xs text-[#A9BCD5] font-semibold">
              Đã quay hết học sinh
            </div>
          ) : (
            availableStudents.map((student, idx) => {
              const count = availableStudents.length;
              const angle = 360 / count;
              const rotate = idx * angle;
              const bgColor = sliceColors[idx % sliceColors.length];

              return (
                <div
                  key={student.id}
                  className="absolute w-1/2 h-full top-0 right-0 origin-left flex items-center"
                  style={{
                    transform: `rotate(${rotate}deg)`,
                    clipPath: count === 1 ? 'none' : `polygon(0% 50%, 100% 0%, 100% 100%)`,
                    backgroundColor: bgColor
                  }}
                >
                  <span
                    className="text-white text-[11px] font-bold truncate pl-6 select-none"
                    style={{
                      transform: 'translateY(-50%)',
                      maxWidth: '110px'
                    }}
                  >
                    {student.name.split(' ').slice(-2).join(' ')}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* Center hub */}
        <button
          onClick={spinWheel}
          disabled={isSpinning || availableStudents.length === 0}
          className="absolute z-10 w-16 h-16 rounded-full bg-[#081A35] border-4 border-[#00D9FF] shadow-[0_0_16px_rgba(0,217,255,0.45)] flex flex-col items-center justify-center hover:scale-105 active:scale-95 transition-transform disabled:opacity-50 disabled:hover:scale-100 cursor-pointer"
        >
          <RotateCw className={`w-5 h-5 text-[#00D9FF] ${isSpinning ? 'animate-spin' : ''}`} />
          <span className="text-[10px] font-black text-[#F4F7FF] uppercase mt-0.5">QUAY</span>
        </button>
      </div>

      {/* Result Display */}
      {selectedStudent && (
        <div className="mt-4 p-4 rounded-xl bg-[#00D9FF]/10 border border-[#00D9FF]/40 text-center animate-in zoom-in-95 duration-200 w-full max-w-sm">
          <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#18D9A0] uppercase tracking-wider mb-1">
            <CheckCircle2 className="w-4 h-4" /> Chúc mừng học sinh
          </div>
          <p className="text-xl font-black text-[#F4F7FF]">{selectedStudent.name}</p>
          <p className="text-xs text-[#A9BCD5] mt-1">
            {selectedStudent.studentCode} · {selectedStudent.className} · {selectedStudent.team}
          </p>
        </div>
      )}

      <div className="mt-4 text-xs text-[#A9BCD5] flex items-center gap-2">
        <UserCheck className="w-4 h-4 text-[#00D9FF]" />
        <span>
          Học sinh trong danh sách quay:{' '}
          <strong className="text-[#F4F7FF] tabular-nums">{availableStudents.length}</strong> / {students.length}
        </span>
      </div>
    </CyberPanel>
  );
};
