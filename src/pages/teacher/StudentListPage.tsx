import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import {
  Users,
  Search,
  Plus,
  FileSpreadsheet,
  Download,
  Printer,
  Trash2,
  Edit2,
  ExternalLink,
  Filter,
  CheckCircle2,
  AlertCircle,
  User,
  Phone,
  Mail,
  Briefcase,
  ArrowRight,
  ArrowLeft,
  Check,
  UserCheck
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { Student } from '../../types';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Breadcrumb, CyberButton, CyberPanel } from '../../components/cyber';

export const StudentListPage: React.FC = () => {
  const { classes } = useClass();
  const { success, warning } = useToast();
  const navigate = useNavigate();

  const [students, setStudents] = useState<Student[]>(() => StorageService.getStudents());
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedTeam, setSelectedTeam] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [searchParams] = useSearchParams();
  const location = useLocation();

  const isCreateRoute = location.pathname.includes('/create') || searchParams.get('create') === 'true';
  const initialClassId = searchParams.get('classId') || classes[0]?.id || 'class-6a1';
  const initialTab = (searchParams.get('tab') === 'parent' ? 'parent' : 'student') as 'student' | 'parent';

  // Modal create/edit
  const [isModalOpen, setIsModalOpen] = useState(isCreateRoute);
  const [modalTab, setModalTab] = useState<'student' | 'parent'>(initialTab);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form fields: Student
  const [name, setName] = useState('');
  const [studentCode, setStudentCode] = useState(() => {
    const codeNum = String(StorageService.getStudents().length + 1).padStart(2, '0');
    return `HS-06${codeNum}`;
  });
  const [gender, setGender] = useState<'Nam' | 'Nữ'>('Nam');
  const [dob, setDob] = useState('2012-05-15');
  const [classId, setClassId] = useState(initialClassId);
  const [team, setTeam] = useState('Tổ 1');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('Phố Huế, Hoàn Kiếm, Hà Nội');

  // Form fields: Parent
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentRelationship, setParentRelationship] = useState('Bố');
  const [parentEmail, setParentEmail] = useState('');
  const [parentJob, setParentJob] = useState('');
  const [parentNotes, setParentNotes] = useState('');
  const [parentPreferredChannel, setParentPreferredChannel] = useState<'Zalo' | 'Điện thoại' | 'SMS'>('Zalo');

  const filteredStudents = students.filter(s => {
    const matchSearch =
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.studentCode.toLowerCase().includes(searchTerm.toLowerCase());
    const matchClass = selectedClassId === 'all' || s.classId === selectedClassId;
    const matchTeam = selectedTeam === 'all' || s.team.includes(selectedTeam);
    return matchSearch && matchClass && matchTeam;
  });

  const handleOpenAdd = (defaultTab: 'student' | 'parent' = 'student') => {
    setEditingStudent(null);
    setName('');
    const codeNum = String(students.length + 1).padStart(2, '0');
    setStudentCode(`HS-06${codeNum}`);
    setGender('Nam');
    setDob('2012-05-15');
    setClassId(classes[0]?.id || 'class-6a1');
    setTeam('Tổ 1');
    setEmail('');
    setPhone('');
    setParentName('');
    setParentPhone('');
    setParentRelationship('Bố');
    setParentEmail('');
    setParentJob('');
    setParentNotes('');
    setAddress('Phố Huế, Hoàn Kiếm, Hà Nội');
    setModalTab(defaultTab);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (stu: Student) => {
    setEditingStudent(stu);
    setName(stu.name);
    setStudentCode(stu.studentCode);
    setGender(stu.gender);
    setDob(stu.dob);
    setClassId(stu.classId);
    setTeam(stu.team);
    setEmail(stu.email);
    setPhone(stu.phone || '');
    setParentName(stu.parentName || '');
    setParentPhone(stu.parentPhone || '');
    setParentRelationship(stu.parentRelationship || 'Bố');
    setParentEmail(stu.parentEmail || '');
    setParentJob(stu.parentJob || '');
    setParentNotes(stu.parentNotes || '');
    setAddress(stu.address || '');
    setModalTab('student');
    setIsModalOpen(true);
  };

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !studentCode.trim()) {
      setModalTab('student');
      warning('Vui lòng nhập đầy đủ Mã học sinh và Họ tên học sinh');
      return;
    }

    const targetClass = classes.find(c => c.id === classId);
    const className = targetClass ? targetClass.name.split(' - ')[0] : '6A1';

    if (editingStudent) {
      const updated = students.map(s =>
        s.id === editingStudent.id
          ? {
              ...s,
              name: name.trim(),
              studentCode: studentCode.trim().toUpperCase(),
              gender,
              dob,
              classId,
              className,
              team,
              email: email || `${studentCode.toLowerCase()}@smartclass.local`,
              phone,
              parentName: parentName.trim(),
              parentPhone: parentPhone.trim(),
              parentRelationship,
              parentEmail: parentEmail.trim(),
              parentJob: parentJob.trim(),
              parentNotes: parentNotes.trim(),
              address: address.trim()
            }
          : s
      );
      setStudents(updated);
      StorageService.setStudents(updated);
      success(`Cập nhật thông tin học sinh ${name} thành công`);
    } else {
      const newStu: Student = {
        id: `stu-${Date.now()}`,
        studentCode: studentCode.trim().toUpperCase(),
        name: name.trim(),
        gender,
        dob,
        classId,
        className,
        team,
        avatar:
          gender === 'Nữ'
            ? 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=200&q=80'
            : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
        email: email || `${studentCode.toLowerCase()}@smartclass.local`,
        phone,
        parentName: parentName.trim(),
        parentPhone: parentPhone.trim(),
        parentRelationship,
        parentEmail: parentEmail.trim(),
        parentJob: parentJob.trim(),
        parentNotes: parentNotes.trim(),
        address: address.trim(),
        attendanceRate: 100,
        gpa: 8.0,
        conduct: 'Tốt',
        rank: students.length + 1,
        status: 'studying'
      };
      const updated = [...students, newStu];
      setStudents(updated);
      StorageService.setStudents(updated);
      success(`Thêm học sinh ${name} thành công`);
    }
    setIsModalOpen(false);
  };

  const handleDeleteConfirm = () => {
    if (deletingId) {
      const updated = students.filter(s => s.id !== deletingId);
      setStudents(updated);
      StorageService.setStudents(updated);
      success('Đã xóa học sinh khỏi danh sách');
      setDeletingId(null);
    }
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(filteredStudents.map(s => s.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleExportCSV = () => {
    const headers = ['Mã HS', 'Họ Tên', 'Giới Tính', 'Ngày Sinh', 'Lớp', 'Tổ', 'Chuyên Cần', 'Điểm TB', 'Phụ Huynh', 'SĐT Phụ Huynh'];
    const rows = filteredStudents.map(s => [
      s.studentCode,
      `"${s.name}"`,
      s.gender,
      s.dob,
      s.className,
      `"${s.team}"`,
      `${s.attendanceRate}%`,
      s.gpa,
      `"${s.parentName || ''}"`,
      `"${s.parentPhone || ''}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Danh_sach_hoc_sinh_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Đã tải xuống danh sách học sinh định dạng CSV');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Học sinh' }]} />

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F7FF] tracking-tight">Quản Lý Học Sinh</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Danh sách hồ sơ học sinh, phân tổ, điểm chuyên cần và học lực
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <CyberButton
            variant="outline"
            size="sm"
            onClick={() => navigate('/teacher/students/import')}
            className="whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#18D9A0]" />
            <span>Import Excel</span>
          </CyberButton>

          <CyberButton
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#00D9FF]" />
            <span>Xuất CSV</span>
          </CyberButton>

          <button
            onClick={handlePrint}
            className="p-2 bg-[#0D2240] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/60 text-[#F4F7FF] rounded-lg transition-colors cursor-pointer"
            title="In danh sách"
          >
            <Printer className="w-4 h-4 text-[#A9BCD5]" />
          </button>

          <button
            onClick={() => handleOpenAdd('parent')}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#A45CFF]/15 hover:bg-[#A45CFF]/25 text-[#C79BFF] font-semibold text-xs rounded-lg border border-[#A45CFF]/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4 text-[#A45CFF]" />
            <span>Thêm Phụ Huynh</span>
          </button>

          <CyberButton
            onClick={() => handleOpenAdd('student')}
            className="whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Thêm Học Sinh</span>
          </CyberButton>
        </div>
      </div>

      {/* Search and Filters */}
      <CyberPanel className="p-4 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex-1 w-full md:max-w-md relative">
          <Search className="w-4 h-4 text-[#00D9FF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên học sinh, mã HS..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/60 rounded-lg outline-none focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF]"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <select
            value={selectedClassId}
            onChange={e => setSelectedClassId(e.target.value)}
            className="text-xs font-medium bg-[#081A35] border border-[#245078] rounded-lg px-3 py-2 text-[#F4F7FF] outline-none focus:border-[#00D9FF]"
          >
            <option value="all">Tất cả lớp học</option>
            {classes.map(c => (
              <option key={c.id} value={c.id}>
                {c.name.split(' - ')[0]}
              </option>
            ))}
          </select>

          <select
            value={selectedTeam}
            onChange={e => setSelectedTeam(e.target.value)}
            className="text-xs font-medium bg-[#081A35] border border-[#245078] rounded-lg px-3 py-2 text-[#F4F7FF] outline-none focus:border-[#00D9FF]"
          >
            <option value="all">Tất cả tổ</option>
            <option value="Tổ 1">Tổ 1</option>
            <option value="Tổ 2">Tổ 2</option>
            <option value="Tổ 3">Tổ 3</option>
            <option value="Tổ 4">Tổ 4</option>
          </select>
        </div>
      </CyberPanel>

      {/* Bulk actions banner */}
      {selectedIds.length > 0 && (
        <div className="bg-[#00D9FF]/12 border border-[#00D9FF]/45 rounded-xl p-3 flex items-center justify-between text-xs text-[#F4F7FF] animate-in fade-in">
          <span>
            Đã chọn <strong className="font-bold text-[#00D9FF]">{selectedIds.length}</strong> học sinh
          </span>
          <div className="flex items-center gap-2">
            <CyberButton
              size="sm"
              onClick={() => {
                warning('Đã gửi thông báo đến các phụ huynh được chọn');
                setSelectedIds([]);
              }}
            >
              Gửi tin nhắn phụ huynh
            </CyberButton>
            <button
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1 text-[#A9BCD5] hover:text-[#F4F7FF] cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {/* Students Data Table */}
      <CyberPanel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0A2042] border-b border-[#245078] text-[#A9BCD5] font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === filteredStudents.length && filteredStudents.length > 0}
                    onChange={handleSelectAll}
                    className="rounded accent-[#00D9FF] cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">Mã HS</th>
                <th className="py-3.5 px-4 min-w-[210px]">Họ và Tên</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Lớp / Tổ</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Chuyên Cần</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Điểm TB</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Hạnh Kiểm</th>
                <th className="py-3.5 px-4 min-w-[160px]">Phụ Huynh</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#245078]/60">
              {filteredStudents.map(student => (
                <tr key={student.id} className="hover:bg-[#16365B]/50 transition-colors">
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(student.id)}
                      onChange={() => handleToggleSelect(student.id)}
                      className="rounded accent-[#00D9FF] cursor-pointer"
                    />
                  </td>
                  <td className="py-3 px-4 font-mono font-medium text-[#00D9FF] whitespace-nowrap">{student.studentCode}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <img src={student.avatar} alt={student.name} className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#245078]" />
                      <div>
                        <Link
                          to={`/teacher/students/${student.id}`}
                          className="font-bold text-[#F4F7FF] hover:text-[#00D9FF] transition-colors"
                        >
                          {student.name}
                        </Link>
                        <span className="text-[11px] text-[#A9BCD5] block">{student.gender} · {student.dob}</span>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="font-semibold text-[#F4F7FF]">{student.className}</span>
                    <span className="text-[11px] text-[#A9BCD5] block">{student.team}</span>
                  </td>
                  <td className="py-3 px-4 font-bold text-[#18D9A0] tabular-nums whitespace-nowrap">{student.attendanceRate}%</td>
                  <td className="py-3 px-4 font-bold text-[#00D9FF] tabular-nums whitespace-nowrap">{student.gpa}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#102746] border border-[#245078] text-[#F4F7FF]">
                      {student.conduct}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-medium text-[#F4F7FF]">{student.parentName || 'Chưa cập nhật'}</span>
                    <span className="text-[11px] text-[#A9BCD5] block font-mono tabular-nums">{student.parentPhone || ''}</span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        to={`/teacher/students/${student.id}`}
                        className="px-2.5 py-1 bg-[#00D9FF]/12 text-[#00D9FF] border border-[#00D9FF]/35 hover:bg-[#00D9FF]/22 rounded-lg font-semibold whitespace-nowrap"
                        title="Hồ sơ 360°"
                      >
                        Hồ sơ
                      </Link>
                      <button
                        onClick={() => handleOpenEdit(student)}
                        className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#16365B] rounded-lg transition-colors cursor-pointer"
                        title="Sửa thông tin"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeletingId(student.id)}
                        className="p-1.5 text-[#A9BCD5] hover:text-[#FF4D9D] hover:bg-[#FF4D9D]/12 rounded-lg transition-colors cursor-pointer"
                        title="Xóa học sinh"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CyberPanel>

      {/* Add / Edit Student Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingStudent ? 'Chỉnh Sửa Hồ Sơ' : 'Thêm Mới Hồ Sơ'}
        maxWidth="lg"
      >
        {/* TAB SWITCHER */}
        <div className="flex items-center gap-1.5 p-1 bg-[#081A35] rounded-xl mb-4 border border-[#245078]">
          <button
            type="button"
            onClick={() => setModalTab('student')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              modalTab === 'student'
                ? 'bg-[#102746] text-[#00D9FF] border border-[#00D9FF]/50 font-bold'
                : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
            }`}
          >
            <User className="w-3.5 h-3.5 text-[#00D9FF]" />
            <span>Thêm Học Sinh</span>
            {name && <span className="w-1.5 h-1.5 rounded-full bg-[#00D9FF]" />}
          </button>

          <button
            type="button"
            onClick={() => setModalTab('parent')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              modalTab === 'parent'
                ? 'bg-[#102746] text-[#C79BFF] border border-[#A45CFF]/50 font-bold'
                : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#A45CFF]" />
            <span>Thêm Phụ Huynh</span>
            {parentName ? (
              <span className="w-1.5 h-1.5 rounded-full bg-[#18D9A0]" />
            ) : (
              <span className="text-[10px] bg-[#A45CFF]/20 text-[#C79BFF] font-medium px-1.5 py-0.5 rounded">
                Tab kế bên
              </span>
            )}
          </button>
        </div>

        <form onSubmit={handleSaveStudent} className="space-y-4">
          {modalTab === 'student' ? (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
                    Mã học sinh <span className="text-[#FF4D9D]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={studentCode}
                    onChange={e => setStudentCode(e.target.value.toUpperCase())}
                    placeholder="VD: HS-0686"
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg uppercase font-mono focus:border-[#00D9FF] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
                    Họ và tên <span className="text-[#FF4D9D]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="VD: Nguyễn Hoàng Anh"
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">Giới tính</label>
                  <select
                    value={gender}
                    onChange={e => setGender(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none cursor-pointer"
                  >
                    <option value="Nam">Nam</option>
                    <option value="Nữ">Nữ</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">Ngày sinh</label>
                  <input
                    type="date"
                    value={dob}
                    onChange={e => setDob(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">Lớp học</label>
                  <select
                    value={classId}
                    onChange={e => setClassId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none cursor-pointer"
                  >
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name.split(' - ')[0]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">Phân tổ</label>
                  <select
                    value={team}
                    onChange={e => setTeam(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none cursor-pointer"
                  >
                    <option value="Tổ 1">Tổ 1</option>
                    <option value="Tổ 2">Tổ 2</option>
                    <option value="Tổ 3">Tổ 3</option>
                    <option value="Tổ 4">Tổ 4</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">Địa chỉ thường trú</label>
                <input
                  type="text"
                  value={address}
                  onChange={e => setAddress(e.target.value)}
                  placeholder="VD: Phố Huế, Hoàn Kiếm, Hà Nội"
                  className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none"
                />
              </div>

              {/* Connected Parent Card Preview */}
              <div className="p-3 rounded-xl bg-[#081A35] border border-[#245078] flex items-center justify-between gap-3 text-xs">
                {parentName ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <UserCheck className="w-4 h-4 text-[#18D9A0] shrink-0" />
                    <div className="truncate">
                      <span className="font-semibold text-[#F4F7FF]">{parentName}</span>
                      <span className="text-[#A9BCD5]">
                        {' '}
                        ({parentRelationship}) • SĐT: {parentPhone || 'Chưa cập nhật'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-[#A9BCD5]">
                    <Users className="w-4 h-4 text-[#A9BCD5]/70 shrink-0" />
                    <span>Chưa có thông tin phụ huynh liên kết</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setModalTab('parent')}
                  className="px-2.5 py-1 text-xs font-semibold text-[#C79BFF] bg-[#A45CFF]/15 hover:bg-[#A45CFF]/25 border border-[#A45CFF]/40 rounded-lg shrink-0 transition-colors cursor-pointer"
                >
                  {parentName ? 'Sửa thông tin PH →' : '+ Thêm phụ huynh tab kế bên →'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5 animate-in fade-in duration-150">
              {/* Quick Suggestions from Parents */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#A9BCD5]">
                    Gợi ý phụ huynh nhanh:
                  </label>
                  <span className="text-[11px] text-[#A9BCD5]/70">hoặc tự nhập thông tin mới</span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  {[
                    { name: 'Nguyễn Văn Bình', phone: '0912 345 678', rel: 'Bố' },
                    { name: 'Lê Thị Phương', phone: '0903 889 900', rel: 'Mẹ' },
                    { name: 'Vũ Hoàng Việt', phone: '0988 234 567', rel: 'Bố' },
                    { name: 'Phạm Minh Hoa', phone: '0977 890 123', rel: 'Mẹ' }
                  ].map(p => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => {
                        setParentName(p.name);
                        setParentPhone(p.phone);
                        setParentRelationship(p.rel);
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium bg-[#102746] hover:bg-[#16365B] hover:text-[#00D9FF] text-[#F4F7FF] rounded-lg border border-[#245078] shrink-0 transition-colors cursor-pointer"
                    >
                      + {p.name} ({p.rel})
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
                    Họ và tên phụ huynh <span className="text-[#FF4D9D]">*</span>
                  </label>
                  <input
                    type="text"
                    value={parentName}
                    onChange={e => setParentName(e.target.value)}
                    placeholder="VD: Nguyễn Văn Bình"
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
                    Mối quan hệ với HS
                  </label>
                  <select
                    value={parentRelationship}
                    onChange={e => setParentRelationship(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none cursor-pointer"
                  >
                    <option value="Bố">Bố / Cha</option>
                    <option value="Mẹ">Mẹ</option>
                    <option value="Ông / Bà">Ông / Bà</option>
                    <option value="Người giám hộ">Người giám hộ</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
                    Số điện thoại phụ huynh <span className="text-[#FF4D9D]">*</span>
                  </label>
                  <input
                    type="tel"
                    value={parentPhone}
                    onChange={e => setParentPhone(e.target.value)}
                    placeholder="VD: 0912 345 678"
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
                    Email phụ huynh
                  </label>
                  <input
                    type="email"
                    value={parentEmail}
                    onChange={e => setParentEmail(e.target.value)}
                    placeholder="VD: binh.nv@gmail.com"
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
                    Nghề nghiệp / Cơ quan
                  </label>
                  <input
                    type="text"
                    value={parentJob}
                    onChange={e => setParentJob(e.target.value)}
                    placeholder="VD: Kỹ sư, Bác sĩ, Kinh doanh..."
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
                    Kênh liên lạc ưu tiên
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    {(['Zalo', 'Điện thoại', 'SMS'] as const).map(ch => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setParentPreferredChannel(ch)}
                        className={`py-1.5 text-[11px] font-semibold rounded-lg border transition-all cursor-pointer text-center ${
                          parentPreferredChannel === ch
                            ? 'bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]'
                            : 'bg-[#081A35] text-[#A9BCD5] border-[#245078] hover:bg-[#16365B]'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
                  Ghi chú cho giáo viên
                </label>
                <input
                  type="text"
                  value={parentNotes}
                  onChange={e => setParentNotes(e.target.value)}
                  placeholder="VD: Đón con sau 17h, liên hệ mẹ trong giờ hành chính..."
                  className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg focus:border-[#00D9FF] outline-none"
                />
              </div>
            </div>
          )}

          {/* Modal Footer */}
          <div className="flex items-center justify-between pt-3 border-t border-[#245078]">
            <div>
              {modalTab === 'parent' ? (
                <button
                  type="button"
                  onClick={() => setModalTab('student')}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#A9BCD5] hover:text-[#F4F7FF] bg-[#102746] border border-[#245078] rounded-lg hover:bg-[#16365B] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại học sinh</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setModalTab('parent')}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#C79BFF] bg-[#A45CFF]/15 hover:bg-[#A45CFF]/25 border border-[#A45CFF]/40 rounded-lg transition-colors cursor-pointer"
                >
                  <span>Thêm phụ huynh tab kế bên</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <CyberButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
              >
                Hủy
              </CyberButton>
              <CyberButton type="submit" size="sm">
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>
                  {editingStudent
                    ? 'Lưu Thay Đổi'
                    : modalTab === 'parent' && parentName
                    ? 'Lưu Học Sinh & Phụ Huynh'
                    : 'Thêm Học Sinh'}
                </span>
              </CyberButton>
            </div>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={!!deletingId}
        onClose={() => setDeletingId(null)}
        onConfirm={handleDeleteConfirm}
        title="Xác nhận xóa học sinh"
        message="Bạn có chắc chắn muốn xóa học sinh này khỏi danh sách lớp không? Dữ liệu điểm danh và bài tập liên kết sẽ bị gỡ bỏ."
        confirmText="Xác nhận xóa"
        isDestructive={true}
      />
    </div>
  );
};
