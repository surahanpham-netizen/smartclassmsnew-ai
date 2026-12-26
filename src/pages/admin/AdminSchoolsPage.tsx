import React, { useState } from 'react';
import { Building2, BookOpen, Layers, Save } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { Breadcrumb, CyberPanel, CyberButton } from '../../components/cyber';

export const AdminSchoolsPage: React.FC = () => {
  const { success } = useToast();

  const [schoolName, setSchoolName] = useState('Trường THCS Lê Quý Đôn');
  const [academicYear, setAcademicYear] = useState('2025 - 2026');
  const [principal, setPrincipal] = useState('TS. Nguyễn Mạnh Cường');
  const [address, setAddress] = useState('Số 15 Lê Văn Hưu, Phường Phan Chu Trinh, Hoàn Kiếm, Hà Nội');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    success('Đã lưu cấu hình trường và năm học thành công!');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <Breadcrumb items={[{ label: 'Quản trị hệ thống' }, { label: 'Trường & Năm học' }]} />

      <div>
        <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">Quản Lý Trường &amp; Năm Học</h1>
        <p className="text-xs text-[#A9BCD5] mt-1">
          Thiết lập thông tin pháp nhân trường, năm học hiện hành, các khối và môn học quy chuẩn
        </p>
      </div>

      {/* School details form */}
      <form onSubmit={handleSave} className="cyber-panel p-6 space-y-4">
        <h3 className="text-xs font-cyber font-bold text-[#00D9FF] uppercase tracking-wider border-b border-[#245078] pb-3 flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#00D9FF]" />
          <span>Thông Tin Cơ Sở / Trường Học</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Tên trường học *</label>
            <input
              type="text"
              required
              value={schoolName}
              onChange={e => setSchoolName(e.target.value)}
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Hiệu trưởng phụ trách</label>
            <input
              type="text"
              value={principal}
              onChange={e => setPrincipal(e.target.value)}
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Năm học hiện hành</label>
            <input
              type="text"
              value={academicYear}
              onChange={e => setAcademicYear(e.target.value)}
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Địa chỉ trụ sở</label>
            <input
              type="text"
              value={address}
              onChange={e => setAddress(e.target.value)}
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <CyberButton type="submit" variant="primary" size="md" icon={<Save className="w-4 h-4" />}>
            Lưu Cấu Hình Trường
          </CyberButton>
        </div>
      </form>

      {/* Grade levels and subjects breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <CyberPanel surface="panel" padding="lg" className="space-y-3">
          <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm flex items-center gap-2 uppercase tracking-wider">
            <Layers className="w-4 h-4 text-[#C79BFF]" />
            <span>Các Khối Lớp Giảng Dạy</span>
          </h3>
          <div className="space-y-2 text-xs">
            {[
              'Khối 6 (7 lớp - 240 học sinh)',
              'Khối 7 (6 lớp - 210 học sinh)',
              'Khối 8 (6 lớp - 205 học sinh)',
              'Khối 9 (6 lớp - 195 học sinh)'
            ].map((g, idx) => (
              <div
                key={idx}
                className="p-2.5 bg-[#081A35] border border-[#245078] font-medium text-[#F4F7FF] flex items-center justify-between"
              >
                <span>{g}</span>
                <span className="text-[#18D9A0] font-bold text-[10px]">Đang hoạt động</span>
              </div>
            ))}
          </div>
        </CyberPanel>

        <CyberPanel surface="panel" padding="lg" className="space-y-3">
          <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm flex items-center gap-2 uppercase tracking-wider">
            <BookOpen className="w-4 h-4 text-[#00D9FF]" />
            <span>Danh Mục Môn Học Chuẩn</span>
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              'Toán học',
              'Ngữ văn',
              'Tiếng Anh',
              'Khoa học tự nhiên',
              'Lịch sử & Địa lý',
              'Tin học',
              'Giáo dục công dân',
              'Thể chất',
              'Nghệ thuật'
            ].map((sub, idx) => (
              <span
                key={idx}
                className="px-3 py-1 bg-[#102746] border border-[#245078] text-[#00D9FF] font-semibold"
              >
                {sub}
              </span>
            ))}
          </div>
        </CyberPanel>
      </div>
    </div>
  );
};
