import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  FileCheck,
  Sparkles,
  RefreshCw,
  Trash2,
  Info
} from 'lucide-react';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { StorageService } from '../../services/storage';
import { Student } from '../../types';

interface ParsedRow {
  line: number;
  studentCode: string;
  name: string;
  gender: string;
  dob: string;
  team: string;
  parentName: string;
  parentPhone: string;
  errors: { column: string; message: string }[];
}

export const StudentImportPage: React.FC = () => {
  const { classes, currentClass } = useClass();
  const { success, error, info } = useToast();
  const navigate = useNavigate();

  const [selectedClassId, setSelectedClassId] = useState<string>(currentClass?.id || 'class-6a1');
  const [fileName, setFileName] = useState<string>('');
  const [parsedData, setParsedData] = useState<ParsedRow[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // Download Sample File
  const handleDownloadSample = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      'Mã HS,Họ và Tên,Giới Tính,Ngày Sinh,Tổ,Họ Tên Phụ Huynh,SĐT Phụ Huynh\n' +
      'HS-6029,Hoàng Nhật Minh,Nam,2012-03-12,Tổ 1,Hoàng Văn Long,0912 345 678\n' +
      'HS-6030,Đặng Thùy Dương,Nữ,2012-08-25,Tổ 2,Đặng Tiến Dũng,0913 456 789\n' +
      'HS-6031,Vũ Minh Quân,Nam,2012-11-14,Tổ 3,Vũ Đình Trọng,0914 567 890\n' +
      'HS-6032,Nguyễn Bảo Trâm,Nữ,2012-05-09,Tổ 4,Nguyễn Thành Đạt,0915 678 901\n' +
      'HS-6033,,Nam,2012-09-18,Tổ 1,Trần Văn Bình,0916 789 012\n'; // intentionally missing name to show error detection

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'Mau_danh_sach_hoc_sinh_SmartClass.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Đã tải xuống file mẫu thành công');
  };

  // Helper to parse CSV text
  const parseCSVContent = (text: string, sourceName: string) => {
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length <= 1) {
      error('File không có dữ liệu học sinh');
      return;
    }

    const rows: ParsedRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(',').map(p => p.trim().replace(/^"|"$/g, ''));
      const errors: { column: string; message: string }[] = [];

      const studentCode = parts[0] || '';
      const name = parts[1] || '';
      const gender = parts[2] || 'Nam';
      const dob = parts[3] || '';
      const team = parts[4] || 'Tổ 1';
      const parentName = parts[5] || '';
      const parentPhone = parts[6] || '';

      if (!studentCode) {
        errors.push({ column: 'Mã HS', message: 'Mã học sinh không được để trống' });
      }
      if (!name) {
        errors.push({ column: 'Họ và Tên', message: 'Họ và tên học sinh là bắt buộc' });
      }
      if (!['Nam', 'Nữ'].includes(gender)) {
        errors.push({ column: 'Giới Tính', message: 'Giới tính phải là "Nam" hoặc "Nữ"' });
      }
      if (dob && isNaN(Date.parse(dob))) {
        errors.push({ column: 'Ngày Sinh', message: 'Định dạng ngày sinh phải là YYYY-MM-DD' });
      }

      rows.push({
        line: i + 1,
        studentCode,
        name,
        gender,
        dob: dob || '2012-05-15',
        team,
        parentName,
        parentPhone,
        errors
      });
    }

    setFileName(sourceName);
    setParsedData(rows);
    info(`Đã nạp ${rows.length} dòng dữ liệu từ ${sourceName}`);
  };

  // Upload File handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = event => {
      const text = event.target?.result as string;
      parseCSVContent(text, file.name);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Load sample demo data directly (1-click test)
  const handleLoadDemoData = () => {
    const demoCsv =
      'Mã HS,Họ và Tên,Giới Tính,Ngày Sinh,Tổ,Họ Tên Phụ Huynh,SĐT Phụ Huynh\n' +
      'HS-6029,Hoàng Nhật Minh,Nam,2012-03-12,Tổ 1,Hoàng Văn Long,0912 345 678\n' +
      'HS-6030,Đặng Thùy Dương,Nữ,2012-08-25,Tổ 2,Đặng Tiến Dũng,0913 456 789\n' +
      'HS-6031,Vũ Minh Quân,Nam,2012-11-14,Tổ 3,Vũ Đình Trọng,0914 567 890\n' +
      'HS-6032,Nguyễn Bảo Trâm,Nữ,2012-05-09,Tổ 4,Nguyễn Thành Đạt,0915 678 901\n' +
      'HS-6033,Trần Gia Bảo,Nam,2012-09-18,Tổ 1,Trần Văn Bình,0916 789 012\n';
    parseCSVContent(demoCsv, 'Du_lieu_mau_hoc_sinh.csv');
  };

  // Clear data
  const handleClearData = () => {
    setFileName('');
    setParsedData([]);
  };

  // Check errors
  const validRows = parsedData.filter(r => r.errors.length === 0);
  const errorRows = parsedData.filter(r => r.errors.length > 0);

  // Single-Step Confirm Import
  const handleConfirmImport = () => {
    if (validRows.length === 0) {
      error('Không có dòng dữ liệu hợp lệ để nhập vào hệ thống');
      return;
    }

    setIsProcessing(true);
    const targetClass = classes.find(c => c.id === selectedClassId);
    const className = targetClass ? targetClass.name.split(' - ')[0] : '6A1';
    const currentStudents = StorageService.getStudents();

    // Check duplicate student codes to prevent collision
    const existingCodes = new Set(currentStudents.map(s => s.studentCode.toUpperCase()));
    const finalRowsToImport = validRows.filter(r => !existingCodes.has(r.studentCode.toUpperCase()));

    if (finalRowsToImport.length === 0) {
      setIsProcessing(false);
      error('Tất cả mã học sinh trong danh sách đã tồn tại trong hệ thống');
      return;
    }

    const newStudents: Student[] = finalRowsToImport.map(r => ({
      id: `stu-${Date.now()}-${r.studentCode}`,
      studentCode: r.studentCode,
      name: r.name,
      gender: r.gender as any,
      dob: r.dob,
      classId: selectedClassId,
      className,
      team: r.team,
      avatar:
        r.gender === 'Nữ'
          ? 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=200&q=80'
          : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
      email: `${r.studentCode.toLowerCase()}@smartclass.local`,
      phone: '',
      parentName: r.parentName,
      parentPhone: r.parentPhone,
      attendanceRate: 100,
      gpa: 8.0,
      conduct: 'Tốt',
      rank: currentStudents.length + 1,
      status: 'studying'
    }));

    const combined = [...currentStudents, ...newStudents];
    StorageService.setStudents(combined);

    // Add Audit Log
    StorageService.addAuditLog({
      userName: 'Cô Trần Thị Mai Phương',
      userRole: 'TEACHER',
      action: 'Nhập học sinh từ file',
      entity: 'StudentImport',
      entityId: selectedClassId,
      details: `Đã nhập thành công ${newStudents.length} học sinh vào lớp ${className}`
    });

    success(`Đã nhập thành công ${newStudents.length} học sinh vào lớp ${className}!`);
    setTimeout(() => {
      navigate('/teacher/students');
    }, 400);
  };

  const selectedClass = classes.find(c => c.id === selectedClassId);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-[#245078]">
        <div>
          <button
            onClick={() => navigate('/teacher/students')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A9BCD5] hover:text-[#00D9FF] transition-colors mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách học sinh
          </button>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-[#F4F7FF] tracking-tight">
              Nhập Danh Sách Học Sinh (Excel / CSV)
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-bold bg-[#00D9FF]/15 text-[#00D9FF] rounded-md border border-[#00D9FF]/40">
              Quy trình 1 bước
            </span>
          </div>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Chọn lớp, tải file lên (hoặc dùng mẫu), hệ thống tự động kiểm tra và bạn có thể hoàn tất nhập ngay tại đây.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={handleDownloadSample}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#0D2240] hover:bg-[#16365B] text-[#F4F7FF] text-xs font-semibold rounded-lg border border-[#00D9FF]/50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#00D9FF]" />
            <span>Tải File Mẫu (.CSV)</span>
          </button>
          <button
            onClick={handleLoadDemoData}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#A45CFF]/15 hover:bg-[#A45CFF]/25 text-[#C79BFF] text-xs font-semibold rounded-lg border border-[#A45CFF]/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-[#A45CFF]" />
            <span>Dùng dữ liệu thử nghiệm</span>
          </button>
        </div>
      </div>

      {/* Single Step Control Box */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Input Settings & Upload */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-[#0D2240] p-5 rounded-xl border border-[#245078] space-y-4">
            <h3 className="text-sm font-bold text-[#F4F7FF] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#00D9FF]" />
              <span>1. Thông Tin Nhập Liệu</span>
            </h3>

            {/* Target Class Selector */}
            <div>
              <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                Lớp học tiếp nhận:
              </label>
              <select
                value={selectedClassId}
                onChange={e => setSelectedClassId(e.target.value)}
                className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg p-2.5 focus:border-[#00D9FF] focus:outline-none"
              >
                {classes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.studentCount} HS hiện tại)
                  </option>
                ))}
              </select>
            </div>

            {/* Upload Box */}
            <div>
              <label className="block text-xs font-semibold text-[#A9BCD5] mb-1.5">
                Tệp danh sách (.csv, .txt):
              </label>

              {!fileName ? (
                <label className="border-2 border-dashed border-[#245078] hover:border-[#00D9FF] hover:bg-[#102746] bg-[#081A35] rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-all text-center">
                  <div className="w-12 h-12 bg-[#00D9FF]/12 border border-[#00D9FF]/35 text-[#00D9FF] rounded-xl flex items-center justify-center mb-2.5">
                    <Upload className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-bold text-[#F4F7FF] block">
                    Bấm để chọn file từ máy tính
                  </span>
                  <span className="text-[11px] text-[#A9BCD5] mt-1 block">
                    Định dạng hỗ trợ: CSV, TXT (tối đa 5MB)
                  </span>
                  <input
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              ) : (
                <div className="p-4 bg-[#102746] border border-[#00D9FF]/45 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-3 overflow-hidden">
                    <div className="w-10 h-10 bg-gradient-to-br from-[#00D9FF] to-[#367CFF] text-[#06152E] rounded-xl flex items-center justify-center shrink-0">
                      <FileCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#F4F7FF] truncate">{fileName}</p>
                      <p className="text-[11px] text-[#A9BCD5] tabular-nums">{parsedData.length} dòng dữ liệu</p>
                    </div>
                  </div>
                  <button
                    onClick={handleClearData}
                    title="Xóa tệp này"
                    className="p-1.5 text-[#A9BCD5] hover:text-[#FF4D9D] hover:bg-[#FF4D9D]/12 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Template specs notes */}
            <div className="p-3 bg-[#081A35] rounded-xl border border-[#245078] text-[11px] text-[#A9BCD5] space-y-1.5">
              <div className="font-semibold text-[#F4F7FF] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#00D9FF]" />
                <span>Yêu cầu cột trong file:</span>
              </div>
              <p className="text-[#A9BCD5]/85 leading-relaxed">
                Mã HS, Họ và Tên, Giới Tính (Nam/Nữ), Ngày Sinh (YYYY-MM-DD), Tổ, Phụ Huynh, SĐT.
              </p>
            </div>

            {/* Quick Action Button in Left Column */}
            <div className="pt-2">
              <button
                onClick={handleConfirmImport}
                disabled={validRows.length === 0 || isProcessing}
                className="w-full py-3 bg-gradient-to-r from-[#18D9A0] to-[#00D9FF] hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed text-[#06152E] font-bold text-xs rounded-lg shadow-[0_0_16px_rgba(24,217,160,0.25)] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileCheck className="w-4 h-4" />
                <span>
                  {isProcessing
                    ? 'Đang nhập...'
                    : `Xác Nhận & Hoàn Tất Nhập (${validRows.length} HS)`}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Instant Live Preview & Errors */}
        <div className="lg:col-span-2 space-y-4">
          {parsedData.length === 0 ? (
            <div className="bg-[#0D2240] p-12 rounded-xl border border-[#245078] text-center flex flex-col items-center justify-center min-h-[380px]">
              <div className="w-16 h-16 bg-[#102746] border border-[#245078] text-[#00D9FF] rounded-2xl flex items-center justify-center mb-3">
                <FileSpreadsheet className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-[#F4F7FF]">Chưa Có Dữ Liệu Học Sinh Được Nạp</h3>
              <p className="text-xs text-[#A9BCD5] max-w-sm mx-auto mt-1 mb-5 leading-relaxed">
                Vui lòng chọn file CSV ở bên trái hoặc bấm nút bên dưới để thử nghiệm dữ liệu mẫu ngay trong 1 bước.
              </p>
              <div className="flex items-center gap-3 flex-wrap justify-center">
                <button
                  onClick={handleLoadDemoData}
                  className="px-4 py-2 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-bold text-xs rounded-lg transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Nạp 5 học sinh mẫu thử nghiệm</span>
                </button>
                <button
                  onClick={handleDownloadSample}
                  className="px-4 py-2 bg-[#102746] hover:bg-[#16365B] border border-[#245078] text-[#F4F7FF] font-semibold text-xs rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#00D9FF]" />
                  <span>Tải File Mẫu</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[#0D2240] p-5 rounded-xl border border-[#245078] space-y-4">
              {/* Validation Stats Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#245078]">
                <div>
                  <h3 className="text-sm font-bold text-[#F4F7FF]">
                    2. Xem Trước Dữ Liệu & Kiểm Tra Tự Động
                  </h3>
                  <p className="text-xs text-[#A9BCD5] mt-0.5">
                    Tệp: <strong className="text-[#F4F7FF]">{fileName}</strong> · Tiếp nhận vào lớp:{' '}
                    <strong className="text-[#00D9FF]">{selectedClass?.name}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/40 text-xs font-bold rounded-lg">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{validRows.length} hợp lệ</span>
                  </span>
                  {errorRows.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FF4D9D]/15 text-[#FF4D9D] border border-[#FF4D9D]/40 text-xs font-bold rounded-lg">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{errorRows.length} có lỗi</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Error Alert Box if any */}
              {errorRows.length > 0 && (
                <div className="p-3.5 bg-[#FF4D9D]/10 border border-[#FF4D9D]/40 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#FF4D9D]">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Phát hiện {errorRows.length} dòng có lỗi (các dòng lỗi sẽ được bỏ qua):</span>
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1 text-xs">
                    {errorRows.map(errRow => (
                      <div key={errRow.line} className="bg-[#081A35] p-2 rounded-lg border border-[#FF4D9D]/30 text-[#A9BCD5]">
                        <span className="font-bold text-[#F4F7FF]">Dòng {errRow.line}:</span>{' '}
                        {errRow.errors.map((e, idx) => (
                          <span key={idx} className="text-[#FF85BC] ml-1">
                            [{e.column}]: {e.message};
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Data Table */}
              <div className="overflow-x-auto border border-[#245078] rounded-xl max-h-[360px] overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#0A2042] z-10">
                    <tr className="border-b border-[#245078] text-[#A9BCD5] font-semibold uppercase text-[11px]">
                      <th className="py-2.5 px-3 whitespace-nowrap">Dòng</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Mã HS</th>
                      <th className="py-2.5 px-3 min-w-[160px]">Họ và Tên</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Giới Tính</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Ngày Sinh</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Tổ</th>
                      <th className="py-2.5 px-3 min-w-[150px]">Phụ Huynh</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Trạng Thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#245078]/60">
                    {parsedData.map(r => (
                      <tr
                        key={r.line}
                        className={r.errors.length > 0 ? 'bg-[#FF4D9D]/8 hover:bg-[#FF4D9D]/14' : 'hover:bg-[#16365B]/50'}
                      >
                        <td className="py-2.5 px-3 font-mono text-[#A9BCD5] tabular-nums">{r.line}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#00D9FF] whitespace-nowrap">
                          {r.studentCode || <span className="text-[#FF4D9D] font-bold">[Thiếu]</span>}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#F4F7FF]">
                          {r.name || <span className="text-[#FF4D9D] font-bold">[Thiếu họ tên]</span>}
                        </td>
                        <td className="py-2.5 px-3 text-[#A9BCD5] whitespace-nowrap">{r.gender}</td>
                        <td className="py-2.5 px-3 text-[#A9BCD5] font-mono tabular-nums whitespace-nowrap">{r.dob}</td>
                        <td className="py-2.5 px-3 font-medium text-[#F4F7FF] whitespace-nowrap">{r.team}</td>
                        <td className="py-2.5 px-3 text-[#A9BCD5]">
                          {r.parentName ? (
                            <span>
                              {r.parentName}{' '}
                              {r.parentPhone && <span className="text-[#A9BCD5]/70 font-mono">({r.parentPhone})</span>}
                            </span>
                          ) : (
                            <span className="text-[#A9BCD5]/40">-</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {r.errors.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-[#18D9A0] font-bold bg-[#18D9A0]/12 px-2 py-0.5 rounded-md border border-[#18D9A0]/35">
                              <CheckCircle2 className="w-3 h-3" /> Hợp lệ
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#FF4D9D] font-bold bg-[#FF4D9D]/12 px-2 py-0.5 rounded-md border border-[#FF4D9D]/35">
                              <AlertCircle className="w-3 h-3" /> Lỗi ({r.errors.length})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Bottom Confirmation Bar */}
              <div className="pt-3 border-t border-[#245078] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-[#A9BCD5]">
                  Sẵn sàng nhập <strong className="text-[#18D9A0] font-bold">{validRows.length}</strong> học sinh vào lớp{' '}
                  <strong className="text-[#00D9FF] font-bold">{selectedClass?.name}</strong>.
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleClearData}
                    className="px-3.5 py-2 text-xs font-semibold text-[#A9BCD5] bg-[#102746] hover:bg-[#16365B] border border-[#245078] rounded-lg transition-colors cursor-pointer"
                  >
                    Hủy tệp này
                  </button>
                  <button
                    onClick={handleConfirmImport}
                    disabled={validRows.length === 0 || isProcessing}
                    className="px-5 py-2.5 bg-gradient-to-r from-[#18D9A0] to-[#00D9FF] hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed text-[#06152E] font-bold text-xs rounded-lg transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <FileCheck className="w-4 h-4" />
                    <span>Xác Nhận & Hoàn Tất Nhập Học Sinh</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
