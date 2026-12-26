import React, { useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useToast } from '../../contexts/ToastContext';
import { User as UserType, Role } from '../../types';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Breadcrumb, CyberPanel, CyberButton } from '../../components/cyber';

export const AdminUsersPage: React.FC = () => {
  const { success } = useToast();
  const [users, setUsers] = useState<UserType[]>(() => StorageService.getUsers());
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Add User Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('TEACHER');
  const [department, setDepartment] = useState('');
  const [phone, setPhone] = useState('');

  // Confirm delete dialog
  const [deletingUser, setDeletingUser] = useState<UserType | null>(null);

  const filtered = users.filter(u => {
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const matchSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase());
    return matchRole && matchSearch;
  });

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;

    const newUser: UserType = {
      id: `usr-${Date.now()}`,
      name,
      email,
      role,
      department: department || (role === 'TEACHER' ? 'Tổ Khoa Học Tự Nhiên' : undefined),
      phone,
      avatar:
        role === 'TEACHER'
          ? 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80'
          : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
    };

    const next = [...users, newUser];
    setUsers(next);
    StorageService.setUsers(next);

    StorageService.addAuditLog({
      userName: 'Quản trị viên Nguyễn Quốc Huy',
      userRole: 'ADMIN',
      action: 'Thêm tài khoản người dùng',
      entity: 'User',
      entityId: newUser.id,
      details: `Đã cấp tài khoản ${email} với vai trò ${role}`
    });

    success(`Đã tạo tài khoản cho ${name} thành công`);
    setIsModalOpen(false);
    setName('');
    setEmail('');
  };

  const confirmDeleteUser = () => {
    if (!deletingUser) return;
    const next = users.filter(u => u.id !== deletingUser.id);
    setUsers(next);
    StorageService.setUsers(next);
    success(`Đã xóa tài khoản ${deletingUser.name}`);
    setDeletingUser(null);
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Quản trị hệ thống' }, { label: 'Người dùng & Phân quyền' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
            Quản Lý Người Dùng &amp; Phân Quyền
          </h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Quản trị danh sách tài khoản Giáo viên, Học sinh, Phụ huynh và Ban giám hiệu
          </p>
        </div>

        <CyberButton
          variant="primary"
          size="md"
          icon={<Plus className="w-4 h-4 stroke-[2.5]" />}
          onClick={() => setIsModalOpen(true)}
        >
          Thêm Người Dùng Mới
        </CyberButton>
      </div>

      {/* Filter and Search Bar */}
      <CyberPanel surface="panel" padding="md" className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full sm:max-w-md">
          <Search className="w-4 h-4 text-[#00D9FF]/70 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên hoặc email người dùng..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] outline-none"
          />
        </div>

        <select
          value={roleFilter}
          onChange={e => setRoleFilter(e.target.value)}
          className="text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] px-3 py-2 text-[#F4F7FF] outline-none cursor-pointer"
        >
          <option value="all" className="bg-[#0D2240]">Tất cả vai trò</option>
          <option value="TEACHER" className="bg-[#0D2240]">Giáo viên</option>
          <option value="STUDENT" className="bg-[#0D2240]">Học sinh</option>
          <option value="PARENT" className="bg-[#0D2240]">Phụ huynh</option>
          <option value="ADMIN" className="bg-[#0D2240]">Quản trị viên</option>
        </select>
      </CyberPanel>

      {/* Users Table */}
      <CyberPanel surface="panel" padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0D2240] border-b border-[#245078] text-[#00D9FF] font-cyber font-bold uppercase text-[11px]">
                <th className="py-3.5 px-4">Họ và Tên</th>
                <th className="py-3.5 px-4">Email Đăng Nhập</th>
                <th className="py-3.5 px-4">Vai Trò</th>
                <th className="py-3.5 px-4">Phòng Ban / Chuyên Môn</th>
                <th className="py-3.5 px-4">Số Điện Thoại</th>
                <th className="py-3.5 px-4 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#245078]/60">
              {filtered.map(u => (
                <tr key={u.id} className="hover:bg-[#16365B]/60 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <img src={u.avatar} alt={u.name} className="w-8 h-8 object-cover border border-[#00D9FF]/40 shrink-0" />
                      <span className="font-bold text-[#F4F7FF]">{u.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#A9BCD5]">{u.email}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold border ${
                        u.role === 'ADMIN'
                          ? 'bg-[#FF4D9D]/15 text-[#FF4D9D] border-[#FF4D9D]/40'
                          : u.role === 'TEACHER'
                          ? 'bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]/40'
                          : u.role === 'STUDENT'
                          ? 'bg-[#18D9A0]/15 text-[#18D9A0] border-[#18D9A0]/40'
                          : 'bg-[#A45CFF]/15 text-[#C79BFF] border-[#A45CFF]/40'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[#A9BCD5]">{u.department || '-'}</td>
                  <td className="py-3 px-4 font-mono text-[#A9BCD5]">{u.phone || '-'}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => setDeletingUser(u)}
                      className="p-1.5 text-[#A9BCD5] hover:text-[#FF4D9D] hover:bg-[#FF4D9D]/15 transition-colors cursor-pointer"
                      title="Xóa tài khoản"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CyberPanel>

      {/* Add User Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Tạo Tài Khoản Mới" maxWidth="md">
        <form onSubmit={handleAddUser} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Họ và tên *</label>
            <input
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="VD: Thầy Vũ Tuấn Anh"
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Email đăng nhập *</label>
            <input
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@smartclass.local"
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Vai trò</label>
              <select
                value={role}
                onChange={e => setRole(e.target.value as Role)}
                className="w-full text-xs font-medium bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
              >
                <option value="TEACHER" className="bg-[#0D2240]">Giáo viên</option>
                <option value="STUDENT" className="bg-[#0D2240]">Học sinh</option>
                <option value="PARENT" className="bg-[#0D2240]">Phụ huynh</option>
                <option value="ADMIN" className="bg-[#0D2240]">Quản trị viên</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Số điện thoại</label>
              <input
                type="tel"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="0912 345 678"
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Tổ bộ môn / Ghi chú</label>
            <input
              type="text"
              value={department}
              onChange={e => setDepartment(e.target.value)}
              placeholder="VD: Tổ Ngoại Ngữ"
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#245078]">
            <CyberButton type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
              Hủy
            </CyberButton>
            <CyberButton type="submit" variant="primary" size="sm">
              Tạo Tài Khoản
            </CyberButton>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        onConfirm={confirmDeleteUser}
        title="Xác Nhận Xóa Tài Khoản"
        message={`Bạn có chắc chắn muốn xóa hoặc thu hồi tài khoản "${deletingUser?.name}" (${deletingUser?.email})?`}
        confirmText="Xóa tài khoản"
        isDestructive={true}
      />
    </div>
  );
};
