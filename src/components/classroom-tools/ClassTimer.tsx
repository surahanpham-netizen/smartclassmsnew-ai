import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Bell } from 'lucide-react';
import { CyberPanel, CyberButton } from '../cyber';

export const ClassTimer: React.FC = () => {
  const [totalSeconds, setTotalSeconds] = useState<number>(300); // 5 mins
  const [timeLeft, setTimeLeft] = useState<number>(300);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Sound chime via Web Audio API
  const playChime = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.3); // A5

      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.2);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start();
      osc.stop(audioCtx.currentTime + 1.2);
    } catch (e) {
      console.log('AudioContext not allowed or not supported yet');
    }
  };

  useEffect(() => {
    if (isRunning && timeLeft > 0) {
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            clearInterval(timerRef.current!);
            setIsRunning(false);
            playChime();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, timeLeft]);

  const handleSetPreset = (seconds: number) => {
    setIsRunning(false);
    setTotalSeconds(seconds);
    setTimeLeft(seconds);
  };

  const resetTimer = () => {
    setIsRunning(false);
    setTimeLeft(totalSeconds);
  };

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const progressPercent = totalSeconds > 0 ? ((totalSeconds - timeLeft) / totalSeconds) * 100 : 0;

  return (
    <CyberPanel surface="panel" padding="lg" className="flex flex-col items-center">
      <div className="flex items-center gap-2.5 mb-6">
        <div className="w-9 h-9 rounded-xl bg-[#00D9FF]/15 border border-[#00D9FF]/40 flex items-center justify-center text-[#00D9FF]">
          <Bell className="w-5 h-5" />
        </div>
        <h3 className="font-black text-[#F4F7FF] text-lg tracking-tight">Đồng Hồ Đếm Ngược Lớp Học</h3>
      </div>

      {/* Preset pills */}
      <div className="flex items-center gap-2 mb-8 flex-wrap justify-center">
        {[
          { label: '1 phút', val: 60 },
          { label: '3 phút', val: 180 },
          { label: '5 phút', val: 300 },
          { label: '10 phút', val: 600 },
          { label: '15 phút', val: 900 }
        ].map(item => (
          <button
            key={item.val}
            onClick={() => handleSetPreset(item.val)}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
              totalSeconds === item.val
                ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_12px_rgba(0,217,255,0.28)]'
                : 'bg-[#081A35] text-[#A9BCD5] border border-[#245078] hover:text-[#F4F7FF] hover:border-[#00D9FF]/50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Circular Progress & Time Display */}
      <div className="relative w-56 h-56 flex items-center justify-center">
        <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r="44"
            className="stroke-[#102746]"
            strokeWidth="6"
            fill="none"
          />
          <circle
            cx="50"
            cy="50"
            r="44"
            className={`transition-all duration-1000 ease-linear ${
              timeLeft <= 10 ? 'stroke-[#FF4D9D]' : 'stroke-[#00D9FF]'
            }`}
            strokeWidth="6"
            strokeDasharray={276.46}
            strokeDashoffset={276.46 - (276.46 * progressPercent) / 100}
            strokeLinecap="round"
            fill="none"
          />
        </svg>

        <div className="absolute flex flex-col items-center">
          <span
            className={`text-5xl font-mono font-black tabular-nums tracking-tight ${
              timeLeft <= 10 ? 'text-[#FF7AB8] animate-pulse' : 'text-[#F4F7FF]'
            }`}
          >
            {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
          </span>
          <span className="text-xs font-bold text-[#A9BCD5] mt-1.5 uppercase tracking-wider">
            {timeLeft === 0 ? 'Hết giờ!' : isRunning ? 'Đang đếm...' : 'Tạm dừng'}
          </span>
        </div>
      </div>

      {/* Action Controls */}
      <div className="flex items-center gap-3 mt-8">
        <CyberButton
          variant={isRunning ? 'magenta' : 'primary'}
          size="md"
          icon={isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          onClick={() => setIsRunning(!isRunning)}
        >
          {isRunning ? 'Tạm dừng' : 'Bắt đầu'}
        </CyberButton>

        <button
          onClick={resetTimer}
          className="p-2.5 text-[#A9BCD5] hover:text-[#F4F7FF] bg-[#081A35] hover:bg-[#16365B] rounded-xl border border-[#245078] transition-colors cursor-pointer"
          title="Đặt lại"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          onClick={playChime}
          className="p-2.5 text-[#00D9FF] hover:text-[#F4F7FF] bg-[#081A35] hover:bg-[#16365B] rounded-xl border border-[#245078] transition-colors cursor-pointer"
          title="Thử chuông"
        >
          <Bell className="w-4 h-4" />
        </button>
      </div>
    </CyberPanel>
  );
};
