import React, { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { CyberPanel, CyberButton } from '../../components/cyber';

export const ReportsPage: React.FC = () => {
  const { classes, currentClass } = useClass();
  const { success } = useToast();

  const [reportType, setReportType] = useState<'attendance' | 'academic' | 'comprehensive'>('comprehensive');
  const [classId, setClassId] = useState<string>(currentClass?.id || 'class-6a1');
  const [timeframe, setTimeframe] = useState<'week' | 'month' | 'semester'>('semester');

  const students = StorageService.getStudents().filter(s => s.classId === classId);
  const targetClass = classes.find(c => c.id === classId);

  const handleExportExcel = () => {
    const headers = ['Mã HS', 'Họ Tên', 'Chuyên Cần (%)', 'Điểm TB', 'Hạnh Kiểm', 'Xếp Hạng'];
    const rows = students.map(s => [
      s.studentCode,
      `"${s.name}"`,
      s.attendanceRate,
      s.gpa,
      s.conduct,
      s.rank
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Bao_cao_tong_hop_${targetClass?.name.split(' - ')[0] || 'Lop'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Đã tải xuống báo cáo tổng hợp dạng Excel/CSV!');
  };

  const handleExportPDF = () => {
    success('Đang chuẩn bị bản in PDF báo cáo tổng hợp chất lượng...');
    window.print();
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="print:hidden">
        <Breadcrumb items={[{ label: 'Phân tích' }, { label: 'Báo cáo tổng hợp' }]} />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-black text-[#F4F7FF] tracking-tight">Trung Tâm Báo Cáo & Thống Kê</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Tổng hợp dữ liệu chuyên cần, kết quả học tập và rèn luyện; xuất file Excel/PDF chuẩn bị họp phụ huynh
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <CyberButton
            variant="green"
            size="md"
            icon={<Download className="w-4 h-4" />}
            onClick={handleExportExcel}
          >
            Xuất Excel
          </CyberButton>

          <CyberButton
            variant="primary"
            size="md"
            icon={<Printer className="w-4 h-4" />}
            onClick={handleExportPDF}
          >
            In / Xuất PDF
          </CyberButton>
        </div>
      </div>

      {/* Report filters */}
      <CyberPanel surface="panel" padding="md" className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:hidden">
        <div>
          <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Loại báo cáo</label>
          <select
            value={reportType}
            onChange={e => setReportType(e.target.value as any)}
            className="w-full text-xs font-bold text-[#F4F7FF] bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl p-2.5 outline-none cursor-pointer"
          >
            <option value="comprehensive" className="bg-[#081A35]">Báo cáo tổng hợp toàn diện (Học lực + Chuyên cần)</option>
            <option value="attendance" className="bg-[#081A35]">Báo cáo chuyên cần & điểm danh</option>
            <option value="academic" className="bg-[#081A35]">Báo cáo kết quả kiểm tra & điểm số</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Chọn lớp học</label>
          <select
            value={classId}
            onChange={e => setClassId(e.target.value)}
            className="w-full text-xs font-bold text-[#F4F7FF] bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl p-2.5 outline-none cursor-pointer"
          >
            {classes.map(c => (
              <option key={c.id} value={c.id} className="bg-[#081A35]">
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Kỳ báo cáo</label>
          <select
            value={timeframe}
            onChange={e => setTimeframe(e.target.value as any)}
            className="w-full text-xs font-semibold text-[#F4F7FF] bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl p-2.5 outline-none cursor-pointer"
          >
            <option value="semester" className="bg-[#081A35]">Học kỳ II (Năm học 2025 - 2026)</option>
            <option value="month" className="bg-[#081A35]">Tháng hiện tại (Tháng 4)</option>
            <option value="week" className="bg-[#081A35]">Tuần học thứ 28</option>
          </select>
        </div>
      </CyberPanel>

      {/* Printable Report Preview */}
      <CyberPanel
        surface="panel"
        padding="lg"
        className="space-y-6 print:p-0 print:border-none print:shadow-none print:bg-white print:text-slate-900"
      >
        {/* School Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#00D9FF]/50 print:border-slate-900 pb-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider block text-[#A9BCD5] print:text-slate-500">
              TRƯỜNG THCS LÊ QUÝ ĐÔN
            </span>
            <span className="text-sm font-black text-[#00D9FF] print:text-slate-800">
              TỔ KHOA HỌC TỰ NHIÊN - TOÁN
            </span>
          </div>

          <div className="sm:text-right text-xs text-[#A9BCD5] print:text-slate-500">
            <span className="font-bold text-[#F4F7FF] print:text-slate-800 block">
              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
            </span>
            <span>Độc lập - Tự do - Hạnh phúc</span>
          </div>
        </div>

        {/* Title */}
        <div className="text-center py-2">
          <h2 className="text-xl font-black text-[#F4F7FF] print:text-slate-900 uppercase tracking-tight">
            BÁO CÁO ĐÁNH GIÁ CHẤT LƯỢNG HỌC TẬP VÀ RÈN LUYỆN
          </h2>
          <p className="text-xs text-[#A9BCD5] print:text-slate-500 mt-1.5">
            Lớp: <strong className="text-[#00D9FF] print:text-slate-800">{targetClass?.name}</strong> · Sĩ số:{' '}
            <strong className="text-[#F4F7FF] print:text-slate-800 tabular-nums">{students.length} học sinh</strong> · GVCN: Cô Trần Thị Mai Phương
          </p>
        </div>

        {/* Report Preview Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs border border-[#245078] print:border-slate-300 border-collapse">
            <thead>
              <tr className="bg-[#0A2042] print:bg-slate-100 border-b border-[#245078] print:border-slate-300 text-[#A9BCD5] print:text-slate-800 font-bold uppercase text-[11px]">
                <th className="py-3 px-3 border-r border-[#245078] print:border-slate-300 w-12 text-center whitespace-nowrap">STT</th>
                <th className="py-3 px-3 border-r border-[#245078] print:border-slate-300 whitespace-nowrap">Mã HS</th>
                <th className="py-3 px-3 border-r border-[#245078] print:border-slate-300 whitespace-nowrap">Họ và Tên</th>
                <th className="py-3 px-3 border-r border-[#245078] print:border-slate-300 text-center whitespace-nowrap">Tổ</th>
                <th className="py-3 px-3 border-r border-[#245078] print:border-slate-300 text-center whitespace-nowrap">Chuyên Cần</th>
                <th className="py-3 px-3 border-r border-[#245078] print:border-slate-300 text-center whitespace-nowrap">Điểm TB</th>
                <th className="py-3 px-3 border-r border-[#245078] print:border-slate-300 text-center whitespace-nowrap">Hạnh Kiểm</th>
                <th className="py-3 px-3 border-r border-[#245078] print:border-slate-300 text-center whitespace-nowrap">Xếp Hạng</th>
                <th className="py-3 px-3 whitespace-nowrap">Ghi Chú Của Giáo Viên</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#245078]/70 print:divide-slate-200">
              {students.map((stu, idx) => (
                <tr key={stu.id} className="hover:bg-[#16365B]/40 print:hover:bg-transparent">
                  <td className="py-2.5 px-3 border-r border-[#245078]/70 print:border-slate-200 text-center font-mono text-[#A9BCD5] print:text-slate-700 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 border-r border-[#245078]/70 print:border-slate-200 font-mono text-[#00D9FF] print:text-slate-800 whitespace-nowrap">
                    {stu.studentCode}
                  </td>
                  <td className="py-2.5 px-3 border-r border-[#245078]/70 print:border-slate-200 font-bold text-[#F4F7FF] print:text-slate-900 whitespace-nowrap">
                    {stu.name}
                  </td>
                  <td className="py-2.5 px-3 border-r border-[#245078]/70 print:border-slate-200 text-center text-[#A9BCD5] print:text-slate-700 whitespace-nowrap">
                    {stu.team}
                  </td>
                  <td className="py-2.5 px-3 border-r border-[#245078]/70 print:border-slate-200 text-center font-bold text-[#18D9A0] print:text-emerald-700 tabular-nums">
                    {stu.attendanceRate}%
                  </td>
                  <td className="py-2.5 px-3 border-r border-[#245078]/70 print:border-slate-200 text-center font-black font-mono text-[#F4F7FF] print:text-slate-900 tabular-nums">
                    {stu.gpa}
                  </td>
                  <td className="py-2.5 px-3 border-r border-[#245078]/70 print:border-slate-200 text-center text-[#A9BCD5] print:text-slate-700 whitespace-nowrap">
                    {stu.conduct}
                  </td>
                  <td className="py-2.5 px-3 border-r border-[#245078]/70 print:border-slate-200 text-center font-mono font-bold text-[#65BFFF] print:text-blue-700 tabular-nums">
                    #{stu.rank}
                  </td>
                  <td className="py-2.5 px-3 text-[#A9BCD5] print:text-slate-600 text-[11px] max-w-xs truncate">
                    {stu.notes || 'Học tập chuyên cần, thái độ tích cực.'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Signature Box */}
        <div className="flex items-center justify-between pt-8 text-xs text-[#A9BCD5] print:text-slate-700">
          <div className="text-center">
            <span className="font-bold text-[#F4F7FF] print:text-slate-900 block">HIỆU TRƯỞNG DUYỆT</span>
            <span className="text-[10px] text-[#A9BCD5]/70 print:text-slate-400 mt-12 block">(Ký và đóng dấu)</span>
          </div>

          <div className="text-center">
            <span className="italic block text-[#A9BCD5] print:text-slate-500 mb-1">
              Hà Nội, ngày 03 tháng 04 năm 2026
            </span>
            <span className="font-bold text-[#F4F7FF] print:text-slate-900 block">GIÁO VIÊN CHỦ NHIỆM</span>
            <span className="text-[#00D9FF] print:text-slate-800 font-bold mt-12 block">
              Cô Trần Thị Mai Phương
            </span>
          </div>
        </div>
      </CyberPanel>
    </div>
  );
};
