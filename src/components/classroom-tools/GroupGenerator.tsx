import React, { useState } from 'react';
import { Users, Shuffle, Copy, Check } from 'lucide-react';
import { Student } from '../../types';
import { useToast } from '../../contexts/ToastContext';
import { CyberPanel, CyberButton } from '../cyber';

interface GroupGeneratorProps {
  students: Student[];
}

export const GroupGenerator: React.FC<GroupGeneratorProps> = ({ students }) => {
  const { success } = useToast();
  const [groupCount, setGroupCount] = useState<number>(4);
  const [balanceOption, setBalanceOption] = useState<'random' | 'balanced'>('balanced');
  const [generatedGroups, setGeneratedGroups] = useState<Student[][]>([]);
  const [copied, setCopied] = useState<boolean>(false);

  const generateGroups = () => {
    if (students.length === 0 || groupCount <= 0) return;

    let pool = [...students];

    if (balanceOption === 'balanced') {
      // Sort by GPA descending, then distribute in snake order for balanced groups
      pool.sort((a, b) => b.gpa - a.gpa);
      const groups: Student[][] = Array.from({ length: groupCount }, () => []);

      pool.forEach((student, index) => {
        const round = Math.floor(index / groupCount);
        const groupIndex = round % 2 === 0 ? index % groupCount : groupCount - 1 - (index % groupCount);
        groups[groupIndex].push(student);
      });
      setGeneratedGroups(groups);
    } else {
      // Pure random shuffle
      pool = pool.sort(() => 0.5 - Math.random());
      const groups: Student[][] = Array.from({ length: groupCount }, () => []);
      pool.forEach((student, index) => {
        groups[index % groupCount].push(student);
      });
      setGeneratedGroups(groups);
    }
  };

  const handleCopy = () => {
    if (generatedGroups.length === 0) return;
    const text = generatedGroups
      .map((g, idx) => {
        const members = g.map(s => `  - ${s.name} (${s.studentCode})`).join('\n');
        return `Nhóm ${idx + 1} (${g.length} thành viên):\n${members}`;
      })
      .join('\n\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    success('Đã sao chép danh sách nhóm vào bộ nhớ tạm');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <CyberPanel surface="panel" padding="lg" className="flex flex-col">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#18D9A0]/15 border border-[#18D9A0]/40 flex items-center justify-center text-[#18D9A0]">
            <Users className="w-5 h-5" />
          </div>
          <h3 className="font-black text-[#F4F7FF] text-lg tracking-tight">Chia Nhóm Thảo Luận Lớp Học</h3>
        </div>
        {generatedGroups.length > 0 && (
          <CyberButton
            variant="outline"
            size="sm"
            icon={copied ? <Check className="w-3.5 h-3.5 text-[#18D9A0]" /> : <Copy className="w-3.5 h-3.5" />}
            onClick={handleCopy}
          >
            {copied ? 'Đã chép' : 'Sao chép danh sách'}
          </CyberButton>
        )}
      </div>

      {/* Configuration bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#102746] p-4 rounded-xl border border-[#245078] mb-6">
        <div>
          <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Số lượng nhóm</label>
          <select
            value={groupCount}
            onChange={e => setGroupCount(Number(e.target.value))}
            className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
          >
            <option value={2} className="bg-[#081A35]">2 nhóm (~{Math.ceil(students.length / 2)} bạn/nhóm)</option>
            <option value={3} className="bg-[#081A35]">3 nhóm (~{Math.ceil(students.length / 3)} bạn/nhóm)</option>
            <option value={4} className="bg-[#081A35]">4 nhóm (~{Math.ceil(students.length / 4)} bạn/nhóm)</option>
            <option value={5} className="bg-[#081A35]">5 nhóm (~{Math.ceil(students.length / 5)} bạn/nhóm)</option>
            <option value={6} className="bg-[#081A35]">6 nhóm (~{Math.ceil(students.length / 6)} bạn/nhóm)</option>
            <option value={8} className="bg-[#081A35]">8 nhóm (~{Math.ceil(students.length / 8)} bạn/nhóm)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Tiêu chí phân bổ</label>
          <select
            value={balanceOption}
            onChange={e => setBalanceOption(e.target.value as any)}
            className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
          >
            <option value="balanced" className="bg-[#081A35]">Cân bằng học lực (GPA đều các nhóm)</option>
            <option value="random" className="bg-[#081A35]">Hoàn toàn ngẫu nhiên</option>
          </select>
        </div>

        <div className="flex items-end">
          <CyberButton
            variant="green"
            size="md"
            icon={<Shuffle className="w-3.5 h-3.5" />}
            onClick={generateGroups}
            className="w-full"
          >
            Tiến Hành Chia Nhóm
          </CyberButton>
        </div>
      </div>

      {/* Generated Groups Display */}
      {generatedGroups.length === 0 ? (
        <div className="text-center py-12 text-[#A9BCD5] border border-dashed border-[#245078] rounded-xl bg-[#081A35]/40">
          <Users className="w-10 h-10 mx-auto mb-2 text-[#245078] stroke-[1.5]" />
          <p className="text-sm font-bold text-[#F4F7FF]">Chưa có nhóm nào được tạo</p>
          <p className="text-xs text-[#A9BCD5] mt-1">Chọn thông số và bấm "Tiến Hành Chia Nhóm"</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {generatedGroups.map((group, gIdx) => {
            const avgGpa = (group.reduce((acc, s) => acc + s.gpa, 0) / (group.length || 1)).toFixed(1);
            return (
              <div
                key={gIdx}
                className="bg-[#102746] border border-[#245078] rounded-xl p-3.5 flex flex-col"
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-[#245078] mb-2.5">
                  <span className="font-black text-[#00D9FF] text-xs uppercase tracking-wider">
                    Nhóm {gIdx + 1}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#A9BCD5]">
                    <span className="tabular-nums font-semibold">{group.length} bạn</span>
                    <span>·</span>
                    <span className="font-bold text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/30 px-1.5 py-0.5 rounded">
                      TB {avgGpa}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 overflow-y-auto max-h-48 pr-0.5">
                  {group.map((stu, sIdx) => (
                    <div
                      key={stu.id}
                      className="flex items-center justify-between bg-[#081A35] px-2.5 py-1.5 rounded-lg border border-[#245078]/70 text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="text-[10px] text-[#00D9FF] font-mono tabular-nums">0{sIdx + 1}</span>
                        <span className="font-semibold text-[#F4F7FF] truncate">{stu.name}</span>
                      </div>
                      <span className="text-[10px] text-[#A9BCD5] shrink-0 font-mono font-bold tabular-nums">
                        {stu.gpa}đ
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </CyberPanel>
  );
};
