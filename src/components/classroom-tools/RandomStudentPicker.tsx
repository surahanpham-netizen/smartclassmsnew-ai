import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { Dice5, Users, RefreshCw } from 'lucide-react';
import { Student } from '../../types';
import { CyberPanel, CyberButton } from '../cyber';

interface RandomStudentPickerProps {
  students: Student[];
}

export const RandomStudentPicker: React.FC<RandomStudentPickerProps> = ({ students }) => {
  const [pickCount, setPickCount] = useState<number>(1);
  const [avoidRepeat, setAvoidRepeat] = useState<boolean>(true);
  const [pickedHistory, setPickedHistory] = useState<string[]>([]);
  const [currentPicked, setCurrentPicked] = useState<Student[]>([]);
  const [isPicking, setIsPicking] = useState<boolean>(false);

  const eligibleStudents = avoidRepeat
    ? students.filter(s => !pickedHistory.includes(s.id))
    : students;

  const handlePick = () => {
    if (eligibleStudents.length === 0) return;

    setIsPicking(true);
    let counter = 0;
    const interval = setInterval(() => {
      // Shuffling animation effect
      const randomIndices: number[] = [];
      const count = Math.min(pickCount, eligibleStudents.length);
      while (randomIndices.length < count) {
        const r = Math.floor(Math.random() * eligibleStudents.length);
        if (!randomIndices.includes(r)) randomIndices.push(r);
      }
      setCurrentPicked(randomIndices.map(i => eligibleStudents[i]));

      counter++;
      if (counter > 10) {
        clearInterval(interval);
        setIsPicking(false);
        // Final pick
        const finalPool = [...eligibleStudents].sort(() => 0.5 - Math.random());
        const finalSelected = finalPool.slice(0, Math.min(pickCount, eligibleStudents.length));
        setCurrentPicked(finalSelected);

        if (avoidRepeat) {
          setPickedHistory(prev => [...prev, ...finalSelected.map(s => s.id)]);
        }

        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.7 }
        });
      }
    }, 100);
  };

  const handleReset = () => {
    setPickedHistory([]);
    setCurrentPicked([]);
  };

  return (
    <CyberPanel surface="panel" padding="lg" className="flex flex-col">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#A45CFF]/15 border border-[#A45CFF]/40 flex items-center justify-center text-[#C79BFF]">
            <Dice5 className="w-5 h-5" />
          </div>
          <h3 className="font-black text-[#F4F7FF] text-lg tracking-tight">Gọi Học Sinh Ngẫu Nhiên</h3>
        </div>
        {pickedHistory.length > 0 && (
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 text-xs text-[#00D9FF] hover:text-[#65BFFF] font-bold cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Đặt lại lượt đã gọi ({pickedHistory.length})
          </button>
        )}
      </div>

      {/* Control bar */}
      <div className="flex items-center gap-4 bg-[#102746] p-3.5 rounded-xl border border-[#245078] flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className="text-xs text-[#A9BCD5] font-bold">Số lượng gọi:</span>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map(num => (
              <button
                key={num}
                onClick={() => setPickCount(num)}
                className={`w-8 h-8 rounded-lg text-xs font-black transition-all cursor-pointer tabular-nums ${
                  pickCount === num
                    ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_10px_rgba(0,217,255,0.28)]'
                    : 'bg-[#081A35] text-[#A9BCD5] hover:text-[#F4F7FF] border border-[#245078]'
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-1.5 text-xs text-[#A9BCD5] font-semibold cursor-pointer ml-auto">
          <input
            type="checkbox"
            checked={avoidRepeat}
            onChange={e => setAvoidRepeat(e.target.checked)}
            className="rounded accent-[#00D9FF]"
          />
          Tránh gọi lặp lại
        </label>
      </div>

      {/* Picked Cards Area */}
      <div className="my-8 min-h-[160px] flex items-center justify-center">
        {currentPicked.length === 0 ? (
          <div className="text-center text-[#A9BCD5]">
            <Users className="w-12 h-12 mx-auto mb-2 text-[#245078] stroke-[1.5]" />
            <p className="text-sm font-bold text-[#F4F7FF]">Bấm "Chọn Ngẫu Nhiên" để bắt đầu</p>
            <p className="text-xs text-[#A9BCD5] mt-1">
              Học sinh khả dụng: <span className="text-[#00D9FF] font-bold tabular-nums">{eligibleStudents.length}</span> / {students.length}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 w-full">
            {currentPicked.map((stu, i) => (
              <div
                key={stu.id}
                className="bg-[#102746] border border-[#00D9FF]/50 rounded-xl p-4 flex items-center gap-3.5 shadow-[0_0_15px_rgba(0,217,255,0.12)] animate-in zoom-in-95 duration-200"
              >
                <img
                  src={stu.avatar}
                  alt={stu.name}
                  className="w-12 h-12 rounded-full object-cover border-2 border-[#00D9FF]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black text-[#00D9FF] bg-[#00D9FF]/15 px-1.5 py-0.5 rounded border border-[#00D9FF]/40 font-mono">
                      #{i + 1}
                    </span>
                    <span className="text-xs text-[#A9BCD5] font-mono">{stu.studentCode}</span>
                  </div>
                  <h4 className="font-bold text-[#F4F7FF] text-sm truncate mt-1">{stu.name}</h4>
                  <p className="text-xs text-[#A9BCD5] truncate">{stu.team}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main trigger */}
      <CyberButton
        variant="primary"
        size="lg"
        icon={<Dice5 className={`w-5 h-5 ${isPicking ? 'animate-spin' : ''}`} />}
        onClick={handlePick}
        disabled={isPicking || eligibleStudents.length === 0}
        className="w-full"
      >
        {isPicking ? 'Đang chọn ngẫu nhiên...' : 'Chọn Ngẫu Nhiên'}
      </CyberButton>
    </CyberPanel>
  );
};
