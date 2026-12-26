import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../services/storage';
import { useToast } from '../../contexts/ToastContext';
import { Breadcrumb, CyberPanel, CyberButton } from '../../components/cyber';

export const StudentProfilePage: React.FC = () => {
  const { currentUser, updateUser } = useAuth();
  const { success } = useToast();

  const studentId = currentUser?.studentId || 'stu-01';
  const allStudents = StorageService.getStudents();
  const me = allStudents.find(s => s.id === studentId) || allStudents[0];

  const [phone, setPhone] = useState(me.phone || '0971 112 233');
  const [address, setAddress] = useState(me.address || 'Phố Huế, Hai Bà Trưng, Hà Nội');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = allStudents.map(s =>
      s.id === me.id ? { ...s, phone, address } : s
    );
    StorageService.setStudents(updated);
    updateUser({ phone, address });
    success('Cập nhật thông tin liên hệ thành công!');
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <Breadcrumb items={[{ label: 'Tài khoản' }, { label: 'Hồ sơ học sinh' }]} />

      <div>
        <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">Hồ Sơ Học Sinh</h1>
        <p className="text-xs text-[#A9BCD5] mt-1">
          Thông tin định danh học sinh số, lớp học và thông tin liên hệ gia đình
        </p>
      </div>

      <CyberPanel surface="panel" padding="lg" className="space-y-6">
        <div className="flex items-center gap-4">
          <img
            src={me.avatar}
            alt={me.name}
            className="w-20 h-20 object-cover border-2 border-[#00D9FF]/50 shadow-[0_0_16px_rgba(0,217,255,0.2)]"
          />
          <div>
            <h2 className="text-xl font-cyber font-bold text-[#F4F7FF]">{me.name}</h2>
            <p className="text-xs text-[#A9BCD5] font-mono mt-0.5">
              Mã HS: {me.studentCode} · Lớp: {me.className} ({me.team})
            </p>
            <span className="inline-block mt-1.5 text-[10px] font-bold text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/40 px-2.5 py-0.5 uppercase tracking-wider">
              Học sinh chính thức THCS Lê Quý Đôn
            </span>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4 pt-4 border-t border-[#245078]">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Giới tính</label>
              <input
                type="text"
                disabled
                value={me.gender}
                className="w-full text-xs bg-[#081A35]/70 border border-[#245078] p-2.5 text-[#A9BCD5] font-medium opacity-80"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Ngày sinh</label>
              <input
                type="text"
                disabled
                value={me.dob}
                className="w-full text-xs bg-[#081A35]/70 border border-[#245078] p-2.5 text-[#A9BCD5] font-medium font-mono opacity-80"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Email học sinh</label>
            <input
              type="email"
              disabled
              value={me.email}
              className="w-full text-xs bg-[#081A35]/70 border border-[#245078] p-2.5 text-[#A9BCD5] font-medium font-mono opacity-80"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Số điện thoại liên hệ</label>
            <input
              type="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] p-2.5 text-[#F4F7FF] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Địa chỉ thường trú</label>
            <input
              type="text"
              value={address}
              onChange={e => setAddress(e.target.value)}
              className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] p-2.5 text-[#F4F7FF] outline-none"
            />
          </div>

          <div className="flex justify-end pt-2">
            <CyberButton type="submit" variant="primary" size="md" icon={<Save className="w-4 h-4" />}>
              Lưu Thay Đổi
            </CyberButton>
          </div>
        </form>
      </CyberPanel>
    </div>
  );
};
