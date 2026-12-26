import React, { useState } from 'react';
import { Download, Search } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { GradeRecord } from '../../types';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { CyberPanel, CyberButton } from '../../components/cyber';

export const GradebookPage: React.FC = () => {
  const { classes, currentClass } = useClass();
  const { success } = useToast();

  const [classId, setClassId] = useState<string>(currentClass?.id || 'class-6a1');
  const [grades, setGrades] = useState<GradeRecord[]>(() => StorageService.getGrades());
  const [searchTerm, setSearchTerm] = useState('');

  const classGrades = grades.filter(g => g.classId === classId);
  const filtered = classGrades.filter(g =>
    g.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    g.studentCode.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const calculateAverage = (regular: number[], mid?: number, fin?: number): number => {
    let totalScore = 0;
    let totalWeights = 0;

    regular.forEach(r => {
      totalScore += r * 1;
      totalWeights += 1;
    });

    if (mid !== undefined && !isNaN(mid)) {
      totalScore += mid * 2;
      totalWeights += 2;
    }

    if (fin !== undefined && !isNaN(fin)) {
      totalScore += fin * 3;
      totalWeights += 3;
    }

    return totalWeights > 0 ? Number((totalScore / totalWeights).toFixed(1)) : 0;
  };

  const handleUpdateGrade = (
    studentId: string,
    field: 'reg0' | 'reg1' | 'reg2' | 'mid' | 'fin',
    value: number
  ) => {
    const updated = grades.map(g => {
      if (g.studentId !== studentId) return g;

      const newRegular = [...g.regularGrades];
      let newMid = g.midtermGrade;
      let newFin = g.finalGrade;

      if (field === 'reg0') newRegular[0] = value;
      if (field === 'reg1') newRegular[1] = value;
      if (field === 'reg2') newRegular[2] = value;
      if (field === 'mid') newMid = value;
      if (field === 'fin') newFin = value;

      const avg = calculateAverage(newRegular, newMid, newFin);

      return {
        ...g,
        regularGrades: newRegular,
        midtermGrade: newMid,
        finalGrade: newFin,
        averageGrade: avg,
        updatedAt: new Date().toISOString().split('T')[0]
      };
    });

    setGrades(updated);
    StorageService.setGrades(updated);
  };

  const handleExportCSV = () => {
    const headers = ['Mã HS', 'Họ Tên', 'Điểm TX 1', 'Điểm TX 2', 'Điểm TX 3', 'Giữa Kỳ', 'Cuối Kỳ', 'Điểm TB'];
    const rows = filtered.map(g => [
      g.studentCode,
      `"${g.studentName}"`,
      g.regularGrades[0] ?? '',
      g.regularGrades[1] ?? '',
      g.regularGrades[2] ?? '',
      g.midtermGrade ?? '',
      g.finalGrade ?? '',
      g.averageGrade
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `So_diem_lop_${classes.find(c => c.id === classId)?.name.split(' - ')[0] || '6A1'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Xuất file bảng điểm thành công!');
  };

  // Grade distributions
  const excellentCount = filtered.filter(g => g.averageGrade >= 8.5).length;
  const goodCount = filtered.filter(g => g.averageGrade >= 7.0 && g.averageGrade < 8.5).length;
  const averageCount = filtered.filter(g => g.averageGrade >= 5.0 && g.averageGrade < 7.0).length;
  const weakCount = filtered.filter(g => g.averageGrade < 5.0).length;

  return (
    <div className="space-y-6 animate-fadeIn">
      <Breadcrumb items={[{ label: 'Lớp học' }, { label: 'Sổ điểm điện tử' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F4F7FF] tracking-tight">Sổ Điểm Điện Tử</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Nhập điểm thường xuyên, giữa kỳ (hệ số 2), cuối kỳ (hệ số 3) và tự động tính điểm trung bình
          </p>
        </div>

        <CyberButton
          variant="outline"
          size="md"
          icon={<Download className="w-4 h-4 text-[#18D9A0]" />}
          onClick={handleExportCSV}
        >
          Xuất Bảng Điểm (Excel/CSV)
        </CyberButton>
      </div>

      {/* Grade distribution overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <CyberPanel surface="card" padding="md" className="text-center">
          <span className="text-[11px] text-[#A9BCD5] font-bold block uppercase tracking-wider mb-1">
            Giỏi (≥ 8.5)
          </span>
          <span className="text-xl font-black text-[#00D9FF] tabular-nums">{excellentCount} học sinh</span>
        </CyberPanel>
        <CyberPanel surface="card" padding="md" className="text-center">
          <span className="text-[11px] text-[#A9BCD5] font-bold block uppercase tracking-wider mb-1">
            Khá (7.0 - 8.4)
          </span>
          <span className="text-xl font-black text-[#18D9A0] tabular-nums">{goodCount} học sinh</span>
        </CyberPanel>
        <CyberPanel surface="card" padding="md" className="text-center">
          <span className="text-[11px] text-[#A9BCD5] font-bold block uppercase tracking-wider mb-1">
            Trung Bình (5.0 - 6.9)
          </span>
          <span className="text-xl font-black text-[#F5E900] tabular-nums">{averageCount} học sinh</span>
        </CyberPanel>
        <CyberPanel surface="card" padding="md" className="text-center">
          <span className="text-[11px] text-[#A9BCD5] font-bold block uppercase tracking-wider mb-1">
            Cần Cố Gắng (&lt; 5.0)
          </span>
          <span className="text-xl font-black text-[#FF7AB8] tabular-nums">{weakCount} học sinh</span>
        </CyberPanel>
      </div>

      {/* Class selector & Search bar */}
      <CyberPanel surface="panel" padding="md" className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <span className="text-xs font-bold text-[#A9BCD5] whitespace-nowrap">Chọn lớp:</span>
          <select
            value={classId}
            onChange={e => setClassId(e.target.value)}
            className="text-xs font-bold text-[#F4F7FF] bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl px-3.5 py-2 outline-none cursor-pointer"
          >
            {classes.map(c => (
              <option key={c.id} value={c.id} className="bg-[#081A35] text-[#F4F7FF]">
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1 w-full sm:max-w-xs">
          <Search className="w-4 h-4 text-[#A9BCD5] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên hoặc mã học sinh..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none"
          />
        </div>
      </CyberPanel>

      {/* Grade Table */}
      <CyberPanel surface="panel" padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0A2042] border-b border-[#245078] text-[#A9BCD5] font-bold uppercase text-[11px] tracking-wider">
                <th className="py-3.5 px-4 w-12 text-center whitespace-nowrap">STT</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Mã HS</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Họ và Tên</th>
                <th className="py-3.5 px-2 text-center w-20 whitespace-nowrap">TX 1 (x1)</th>
                <th className="py-3.5 px-2 text-center w-20 whitespace-nowrap">TX 2 (x1)</th>
                <th className="py-3.5 px-2 text-center w-20 whitespace-nowrap">TX 3 (x1)</th>
                <th className="py-3.5 px-2 text-center w-24 whitespace-nowrap text-[#65BFFF]">Giữa Kỳ (x2)</th>
                <th className="py-3.5 px-2 text-center w-24 whitespace-nowrap text-[#C79BFF]">Cuối Kỳ (x3)</th>
                <th className="py-3.5 px-4 text-center w-24 whitespace-nowrap text-[#00D9FF]">Điểm TB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#245078]/60">
              {filtered.map((g, idx) => (
                <tr key={g.id} className="hover:bg-[#16365B]/50 transition-colors">
                  <td className="py-3 px-4 font-mono text-[#A9BCD5] text-center tabular-nums">{idx + 1}</td>
                  <td className="py-3 px-4 font-mono font-bold text-[#00D9FF] whitespace-nowrap">{g.studentCode}</td>
                  <td className="py-3 px-4 font-bold text-[#F4F7FF] whitespace-nowrap">{g.studentName}</td>

                  {/* Inline Score inputs */}
                  <td className="py-2.5 px-2 text-center">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={g.regularGrades[0] ?? ''}
                      onChange={e => handleUpdateGrade(g.studentId, 'reg0', Number(e.target.value))}
                      className="w-16 text-center font-mono font-semibold tabular-nums py-1.5 rounded-lg bg-[#081A35] border border-[#245078] text-[#F4F7FF] focus:border-[#00D9FF] focus:outline-none transition-colors"
                    />
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={g.regularGrades[1] ?? ''}
                      onChange={e => handleUpdateGrade(g.studentId, 'reg1', Number(e.target.value))}
                      className="w-16 text-center font-mono font-semibold tabular-nums py-1.5 rounded-lg bg-[#081A35] border border-[#245078] text-[#F4F7FF] focus:border-[#00D9FF] focus:outline-none transition-colors"
                    />
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={g.regularGrades[2] ?? ''}
                      onChange={e => handleUpdateGrade(g.studentId, 'reg2', Number(e.target.value))}
                      className="w-16 text-center font-mono font-semibold tabular-nums py-1.5 rounded-lg bg-[#081A35] border border-[#245078] text-[#F4F7FF] focus:border-[#00D9FF] focus:outline-none transition-colors"
                    />
                  </td>

                  <td className="py-2.5 px-2 text-center">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={g.midtermGrade ?? ''}
                      onChange={e => handleUpdateGrade(g.studentId, 'mid', Number(e.target.value))}
                      className="w-16 text-center font-mono font-bold tabular-nums text-[#65BFFF] py-1.5 rounded-lg bg-[#367CFF]/10 border border-[#367CFF]/50 focus:border-[#00D9FF] focus:outline-none transition-colors"
                    />
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={g.finalGrade ?? ''}
                      onChange={e => handleUpdateGrade(g.studentId, 'fin', Number(e.target.value))}
                      className="w-16 text-center font-mono font-bold tabular-nums text-[#C79BFF] py-1.5 rounded-lg bg-[#A45CFF]/10 border border-[#A45CFF]/50 focus:border-[#00D9FF] focus:outline-none transition-colors"
                    />
                  </td>

                  <td className="py-2.5 px-4 text-center">
                    <span
                      className={`inline-block font-mono font-black text-sm tabular-nums px-2.5 py-1 rounded-lg border ${
                        g.averageGrade >= 8.5
                          ? 'text-[#00D9FF] bg-[#00D9FF]/15 border-[#00D9FF]/40'
                          : g.averageGrade >= 7.0
                          ? 'text-[#18D9A0] bg-[#18D9A0]/15 border-[#18D9A0]/40'
                          : g.averageGrade >= 5.0
                          ? 'text-[#F5E900] bg-[#F5E900]/15 border-[#F5E900]/40'
                          : 'text-[#FF7AB8] bg-[#FF4D9D]/15 border-[#FF4D9D]/40'
                      }`}
                    >
                      {g.averageGrade}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-[#A9BCD5]">
                    Không tìm thấy học sinh nào trong lớp này.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CyberPanel>
    </div>
  );
};
