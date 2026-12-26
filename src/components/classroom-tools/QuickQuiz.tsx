import React, { useState } from 'react';
import { HelpCircle, Check, X, RotateCcw } from 'lucide-react';
import confetti from 'canvas-confetti';
import { CyberPanel, CyberButton } from '../cyber';

interface QuickQuestion {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

const PRESET_QUESTIONS: QuickQuestion[] = [
  {
    question: 'Số nguyên tố chẵn duy nhất trong tập hợp các số tự nhiên là số nào?',
    options: ['Số 0', 'Số 2', 'Số 4', 'Số 6'],
    correct: 1,
    explanation: 'Số 2 là số nguyên tố chẵn duy nhất vì các số chẵn khác > 2 đều chia hết cho 2.'
  },
  {
    question: 'Tổng ba góc trong một tam giác bất kỳ luôn bằng bao nhiêu độ?',
    options: ['90 độ', '180 độ', '270 độ', '360 độ'],
    correct: 1,
    explanation: 'Theo định lý tổng ba góc trong tam giác, tổng luôn bằng 180 độ.'
  },
  {
    question: 'Phân số 15/25 sau khi rút gọn tối giản bằng:',
    options: ['1/2', '3/5', '5/3', '2/3'],
    correct: 1,
    explanation: 'Chia cả tử và mẫu cho ƯCLN = 5: 15:5 = 3, 25:5 = 5 => 3/5.'
  }
];

export const QuickQuiz: React.FC = () => {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState<boolean>(false);
  const [score, setScore] = useState<number>(0);

  const currentQ = PRESET_QUESTIONS[currentIndex];

  const handleSelect = (idx: number) => {
    if (isAnswered) return;
    setSelectedOption(idx);
    setIsAnswered(true);

    if (idx === currentQ.correct) {
      setScore(prev => prev + 1);
      confetti({
        particleCount: 40,
        spread: 50,
        origin: { y: 0.6 }
      });
    }
  };

  const handleNext = () => {
    setSelectedOption(null);
    setIsAnswered(false);
    setCurrentIndex(prev => (prev + 1) % PRESET_QUESTIONS.length);
  };

  const handleReset = () => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setIsAnswered(false);
    setScore(0);
  };

  return (
    <CyberPanel surface="panel" padding="lg" className="flex flex-col">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#F5E900]/15 border border-[#F5E900]/40 flex items-center justify-center text-[#F5E900]">
            <HelpCircle className="w-5 h-5" />
          </div>
          <h3 className="font-black text-[#F4F7FF] text-lg tracking-tight">Câu Hỏi Khởi Động Tiết Học</h3>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-[#A9BCD5] tabular-nums">
            Câu {currentIndex + 1} / {PRESET_QUESTIONS.length}
          </span>
          <span className="text-xs font-black text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/40 px-2.5 py-0.5 rounded-lg tabular-nums">
            Đúng: {score}
          </span>
        </div>
      </div>

      <div className="my-3 p-4 bg-[#102746] rounded-xl border border-[#245078]">
        <p className="text-base font-bold text-[#F4F7FF] leading-relaxed">
          {currentQ.question}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-3">
        {currentQ.options.map((opt, idx) => {
          let btnStyle = 'bg-[#081A35] border-[#245078] hover:border-[#00D9FF] hover:bg-[#16365B] text-[#F4F7FF]';

          if (isAnswered) {
            if (idx === currentQ.correct) {
              btnStyle = 'bg-[#18D9A0]/15 border-[#18D9A0] text-[#18D9A0] font-bold';
            } else if (idx === selectedOption) {
              btnStyle = 'bg-[#FF4D9D]/15 border-[#FF4D9D] text-[#FF7AB8]';
            } else {
              btnStyle = 'bg-[#081A35]/60 text-[#A9BCD5]/60 border-[#245078]/60';
            }
          }

          return (
            <button
              key={idx}
              onClick={() => handleSelect(idx)}
              disabled={isAnswered}
              className={`p-3.5 rounded-xl border text-sm font-semibold transition-all text-left flex items-center justify-between ${btnStyle} cursor-pointer`}
            >
              <span>
                <strong className="text-[#00D9FF] mr-2 font-mono">{String.fromCharCode(65 + idx)}.</strong>
                {opt}
              </span>
              {isAnswered && idx === currentQ.correct && (
                <Check className="w-4 h-4 text-[#18D9A0] shrink-0" />
              )}
              {isAnswered && idx === selectedOption && idx !== currentQ.correct && (
                <X className="w-4 h-4 text-[#FF7AB8] shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {isAnswered && (
        <div className="mt-3 p-3.5 bg-[#00D9FF]/10 border border-[#00D9FF]/40 rounded-xl text-xs text-[#F4F7FF] animate-in fade-in">
          <p className="font-bold text-[#00D9FF] mb-1">Giải thích chi tiết:</p>
          <p className="text-[#A9BCD5] leading-relaxed">{currentQ.explanation}</p>
        </div>
      )}

      <div className="flex items-center justify-between mt-6 pt-4 border-t border-[#245078]">
        <button
          onClick={handleReset}
          className="flex items-center gap-1.5 text-xs text-[#A9BCD5] hover:text-[#F4F7FF] transition-colors font-bold cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Khởi động lại
        </button>

        <CyberButton
          variant="primary"
          size="sm"
          onClick={handleNext}
          disabled={!isAnswered}
        >
          Câu tiếp theo →
        </CyberButton>
      </div>
    </CyberPanel>
  );
};
