import React, { useState } from 'react';
import { useNavigate, useSearchParams, useOutletContext } from 'react-router-dom';
import {
  GraduationCap,
  Plus,
  Search,
  Users,
  CheckSquare,
  FileText,
  Edit2,
  Trash2,
  Copy,
  Check,
  X,
  ArrowRight,
  ArrowLeft,
  MapPin,
  Calendar,
  UserCheck,
  LayoutGrid,
  List,
  Layers,
  ChevronDown,
  Menu,
  BookOpen,
  Phone,
  Mail,
  Briefcase,
  ShieldCheck,
  UserPlus,
  HeartHandshake
} from 'lucide-react';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { ClassRoom } from '../../types';
import { TeacherCombobox } from '../../components/common/TeacherCombobox';
import { StorageService } from '../../services/storage';

interface OutletContextType {
  onToggleSidebar?: () => void;
}

export const ClassListPage: React.FC = () => {
  const { classes, createClass, updateClass, deleteClass, setCurrentClassId } = useClass();
  const { currentUser } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const outletContext = useOutletContext<OutletContextType>();

  // Search & Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [isGradeDropdownOpen, setIsGradeDropdownOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Copy feedback
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(searchParams.get('create') === 'true');
  const [editingClass, setEditingClass] = useState<ClassRoom | null>(null);
  const [deletingClassId, setDeletingClassId] = useState<string | null>(null);


  // Form Fields
  const [formData, setFormData] = useState({
    name: '',
    gradeLevel: 6,
    academicYear: '2025 - 2026',
    room: '',
    subject: 'Toán học & Khoa Học',
    color: '#06b6d4',
    code: '',
    description: '',
    homeroomTeacherName: currentUser?.name || 'Cô Trần Thị Mai Phương'
  });

  const gradeOptions = [
    { label: 'Tất cả khối', value: 'all' },
    { label: 'Khối 6', value: '6' },
    { label: 'Khối 7', value: '7' },
    { label: 'Khối 8', value: '8' },
    { label: 'Khối 9', value: '9' }
  ];

  const currentGradeLabel =
    gradeOptions.find(opt => opt.value === gradeFilter)?.label || 'Tất cả khối';

  const filteredClasses = classes.filter(cls => {
    // Grade filter
    if (gradeFilter !== 'all' && cls.gradeLevel.toString() !== gradeFilter) return false;

    // Search filter
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const matchName = cls.name.toLowerCase().includes(q);
      const matchCode = cls.code.toLowerCase().includes(q);
      const matchRoom = cls.room.toLowerCase().includes(q);
      const matchTeacher = cls.homeroomTeacherName.toLowerCase().includes(q);
      const matchSubject = cls.subject?.toLowerCase().includes(q);
      return matchName || matchCode || matchRoom || matchTeacher || matchSubject;
    }

    return true;
  });

  const handleCopyCode = (e: React.MouseEvent, code: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    success(`Đã sao chép mã lớp: ${code}`);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleSelectClass = (cls: ClassRoom) => {
    setCurrentClassId(cls.id);
    navigate(`/teacher/classes/${cls.id}`);
  };

  const handleOpenCreate = () => {
    const randomCode = `${Math.floor(100 + Math.random() * 900)}-SMART`;
    setFormData({
      name: '',
      gradeLevel: 6,
      academicYear: '2025 - 2026',
      room: 'Phòng 301 - Nhà A',
      subject: 'Toán học',
      color: '#06b6d4',
      code: randomCode,
      description: '',
      homeroomTeacherName: currentUser?.name || 'Cô Trần Thị Mai Phương'
    });
    setIsCreateOpen(true);
  };

  const handleOpenEdit = (cls: ClassRoom) => {
    setEditingClass(cls);
    setFormData({
      name: cls.name,
      gradeLevel: cls.gradeLevel,
      academicYear: cls.academicYear,
      room: cls.room,
      subject: cls.subject || 'Toán học',
      color: cls.color || '#06b6d4',
      code: cls.code,
      description: cls.description || '',
      homeroomTeacherName: cls.homeroomTeacherName
    });
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    if (editingClass) {
      updateClass(editingClass.id, {
        name: formData.name.trim(),
        gradeLevel: Number(formData.gradeLevel),
        academicYear: formData.academicYear.trim(),
        room: formData.room.trim(),
        subject: formData.subject.trim(),
        color: formData.color,
        code: formData.code.trim().toUpperCase(),
        description: formData.description.trim(),
        homeroomTeacherName: formData.homeroomTeacherName.trim()
      });
      success(`Đã cập nhật thông tin: ${formData.name}`);
      setEditingClass(null);
    } else {
      createClass({
        name: formData.name.trim(),
        gradeLevel: Number(formData.gradeLevel),
        academicYear: formData.academicYear.trim(),
        room: formData.room.trim(),
        subject: formData.subject.trim(),
        color: formData.color,
        code: formData.code.trim().toUpperCase() || `${Math.floor(100 + Math.random() * 900)}-SMART`,
        description: formData.description.trim(),
        homeroomTeacherId: currentUser?.id || 'usr-teacher-1',
        homeroomTeacherName: formData.homeroomTeacherName.trim(),
        status: 'active'
      });
      success(`Đã tạo lớp học mới: ${formData.name}`);
      setIsCreateOpen(false);
    }
  };

  const handleDeleteConfirm = () => {
    if (deletingClassId) {
      const cls = classes.find(c => c.id === deletingClassId);
      deleteClass(deletingClassId);
      success(`Đã xóa lớp: ${cls?.name || 'thành công'}`);
      setDeletingClassId(null);
    }
  };

  return (
    <div className="w-full text-[#F4F7FF] font-sans select-none">
      <div className="max-w-[1600px] mx-auto space-y-6 pb-12">
        {/* ======================================================== */}
        {/* 1. TOP HEADER BAR                                        */}
        {/* ======================================================== */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-3.5">
            {outletContext?.onToggleSidebar && (
              <button
                onClick={outletContext.onToggleSidebar}
                className="p-2 text-[#A9BCD5] hover:text-[#F4F7FF] bg-[#0D2240] border border-[#245078] rounded-xl lg:hidden cursor-pointer"
                aria-label="Mở menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            {/* Cyan Graduation Cap Icon Container */}
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#00D9FF]/10 border border-[#00D9FF]/40 flex items-center justify-center text-[#00D9FF] shadow-[0_0_20px_rgba(0,217,255,0.22)] shrink-0">
              <GraduationCap className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.2]" />
            </div>

            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="font-cyber text-2xl sm:text-3xl font-bold uppercase tracking-wide text-[#F4F7FF]">
                  Quản Lý Lớp Học
                </h1>

                {/* Counter Badge */}
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[#102746] border border-[#00D9FF]/40 text-[#65BFFF] shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-[#18D9A0] animate-pulse" />
                  <span>
                    Tổng cộng: <strong className="text-[#F4F7FF]">{classes.length} Lớp học</strong>
                  </span>
                </div>
              </div>

              <p className="text-xs text-[#A9BCD5] mt-0.5">
                Quản lý sĩ số, bài giảng, điểm danh và sổ điểm của các lớp phụ trách
              </p>
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* 2. FILTER & TOOLBAR ROW: SEARCH + KHỐI + THÊM LỚP HỌC + VIEW */}
        {/* ======================================================== */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 pb-2">
          {/* Left: Search Input & Grade Dropdown & Add Actions */}
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A9BCD5]" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Tìm kiếm lớp học..."
                className="w-full pl-9 pr-9 py-2 text-sm rounded-xl bg-[#0D2240] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/60 focus:outline-none focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] transition-all"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A9BCD5] hover:text-[#F4F7FF] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Grade Selector button ("Tất cả khối") */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsGradeDropdownOpen(!isGradeDropdownOpen)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0D2240] border border-[#245078] hover:border-[#00D9FF]/60 text-xs sm:text-sm font-medium text-[#F4F7FF] hover:bg-[#16365B] transition-all cursor-pointer"
              >
                <Layers className="w-4 h-4 text-[#00D9FF]" />
                <span>{currentGradeLabel}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-[#A9BCD5] transition-transform ${isGradeDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {isGradeDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-44 rounded-xl bg-[#102746] border border-[#245078] shadow-2xl shadow-[#06152E]/80 py-1 z-30 animate-in fade-in zoom-in-95 duration-150">
                  {gradeOptions.map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setGradeFilter(opt.value);
                        setIsGradeDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between hover:bg-[#16365B] cursor-pointer transition-colors ${
                        gradeFilter === opt.value
                          ? 'text-[#00D9FF] font-bold bg-[#00D9FF]/10'
                          : 'text-[#F4F7FF]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {gradeFilter === opt.value && <Check className="w-3.5 h-3.5 text-[#00D9FF]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Button: "Thêm lớp học" */}
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#33E2FF] hover:to-[#65BFFF] text-[#06152E] font-cyber font-bold uppercase tracking-wider text-xs sm:text-sm rounded-xl shadow-lg shadow-[#00D9FF]/25 transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] shrink-0"
              title="Thêm lớp học mới"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Thêm lớp học</span>
            </button>
          </div>

          {/* Right: View Mode Toggle (Grid / List) */}
          <div className="flex items-center gap-1.5 self-end sm:self-auto bg-[#0D2240] border border-[#245078] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/45 shadow-sm'
                  : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
              }`}
              title="Chế độ Lưới (Grid)"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/45 shadow-sm'
                  : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
              }`}
              title="Chế độ Danh sách (List)"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ======================================================== */}
        {/* 3. CLASS CARDS: GRID OR LIST VIEW                         */}
        {/* ======================================================== */}
        {filteredClasses.length === 0 ? (
          <div className="text-center py-20 rounded-2xl border border-dashed border-[#245078] bg-[#0D2240]/85 p-8">
            <BookOpen className="w-12 h-12 text-[#65BFFF] mx-auto mb-3 opacity-70" />
            <h3 className="text-base font-bold text-[#F4F7FF]">Không tìm thấy lớp học nào</h3>
            <p className="text-xs text-[#A9BCD5] mt-1 max-w-sm mx-auto">
              Không có lớp nào phù hợp với bộ lọc. Hãy thử tìm kiếm từ khóa khác hoặc tạo thêm lớp mới.
            </p>
            <button
              onClick={handleOpenCreate}
              className="mt-4 px-4 py-2 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-bold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Thêm lớp học ngay</span>
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          /* GRID VIEW */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredClasses.map(cls => {
              const isHomeroom =
                cls.homeroomTeacherName.includes('Mai Phương') || cls.subject?.includes('Chủ nhiệm');

              return (
                <div
                  key={cls.id}
                  className="rounded-2xl border border-[#245078] bg-[#102746] hover:bg-[#16365B] hover:border-[#00D9FF]/60 transition-all duration-300 p-5 flex flex-col justify-between group relative shadow-xl shadow-[#06152E]/50 hover:shadow-2xl hover:shadow-[#00D9FF]/12 overflow-hidden"
                >
                  {/* Cyan top-left & Blue bottom-right subtle corner accents */}
                  <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00D9FF] rounded-tl-2xl" />
                  <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#367CFF] rounded-br-2xl" />

                  {/* Subtle top glow line using class color */}
                  <div
                    className="absolute top-0 left-3 right-3 h-0.5 opacity-80"
                    style={{ background: cls.color || '#00D9FF' }}
                  />

                  {/* Card Content Top */}
                  <div>
                    {/* Header Row: Status dot + Title + Direct Edit/Delete Buttons */}
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full bg-[#18D9A0] ring-4 ring-[#18D9A0]/20 shrink-0"
                          title="Lớp đang hoạt động"
                        />
                        <h3
                          onClick={() => handleSelectClass(cls)}
                          className="text-base sm:text-lg font-bold text-[#F4F7FF] group-hover:text-[#00D9FF] transition-colors truncate cursor-pointer"
                          title={cls.name}
                        >
                          {cls.name}
                        </h3>
                      </div>

                      {/* Direct Edit & Delete Buttons */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            handleOpenEdit(cls);
                          }}
                          className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#0D2240] transition-colors cursor-pointer"
                          title="Chỉnh sửa lớp"
                          aria-label="Chỉnh sửa lớp"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            setDeletingClassId(cls.id);
                          }}
                          className="p-1.5 rounded-lg text-[#A9BCD5] hover:text-[#FF4D9D] hover:bg-[#FF4D9D]/10 transition-colors cursor-pointer"
                          title="Xóa lớp học"
                          aria-label="Xóa lớp học"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Code Pill & Badges Row */}
                    <div className="flex items-center gap-2 flex-wrap mb-3.5">
                      {/* Code Pill with copy */}
                      <button
                        onClick={e => handleCopyCode(e, cls.code)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-[#0D2240] text-[#00D9FF] border border-[#245078] hover:border-[#00D9FF]/60 transition-colors cursor-pointer group/code"
                        title="Bấm để sao chép mã lớp"
                      >
                        <span className="text-[#A9BCD5] font-sans text-[11px]">Mã:</span>
                        <span className="font-bold">{cls.code}</span>
                        {copiedCode === cls.code ? (
                          <Check className="w-3 h-3 text-[#18D9A0] ml-0.5" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-60 group-hover/code:opacity-100 ml-0.5" />
                        )}
                      </button>

                      {/* Grade Badge */}
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#0D2240] text-[#F4F7FF] border border-[#245078]">
                        Khối {cls.gradeLevel}
                      </span>

                      {/* Subject/Homeroom Badge */}
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                          isHomeroom
                            ? 'bg-[#18D9A0]/15 text-[#18D9A0] border-[#18D9A0]/40'
                            : 'bg-[#367CFF]/15 text-[#65BFFF] border-[#367CFF]/40'
                        }`}
                      >
                        {isHomeroom ? 'Chủ nhiệm' : 'Bộ môn'}
                      </span>
                    </div>

                    {/* Subtitle / Metadata Lines (Room, Teacher, Academic Year) */}
                    <div className="space-y-1.5 text-xs text-[#A9BCD5] mb-4 pb-3.5 border-b border-[#245078]/80">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" />
                        <span className="truncate">{cls.room}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <UserCheck className="w-3.5 h-3.5 text-[#65BFFF] shrink-0" />
                        <span className="truncate">
                          GV:{' '}
                          <strong className="text-[#F4F7FF] font-medium">
                            {cls.homeroomTeacherName}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-[#F5E900] shrink-0" />
                        <span className="truncate">Năm học: {cls.academicYear}</span>
                      </div>
                    </div>

                    {/* Stats 3 Columns (Sĩ số, Chuyên cần, Bài tập) */}
                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-[#0D2240] border border-[#245078] text-center mb-4">
                      <div>
                        <div className="flex items-center justify-center gap-1 text-[11px] text-[#A9BCD5] mb-0.5">
                          <Users className="w-3 h-3 text-[#00D9FF]" />
                          <span>Sĩ số</span>
                        </div>
                        <span className="text-sm font-bold text-[#F4F7FF]">
                          {cls.studentCount || 0}
                        </span>
                      </div>

                      <div className="border-x border-[#245078] px-1">
                        <div className="flex items-center justify-center gap-1 text-[11px] text-[#A9BCD5] mb-0.5">
                          <CheckSquare className="w-3 h-3 text-[#18D9A0]" />
                          <span>Chuyên cần</span>
                        </div>
                        <span className="text-sm font-bold text-[#18D9A0]">
                          {cls.attendanceRate || 0}%
                        </span>
                      </div>

                      <div>
                        <div className="flex items-center justify-center gap-1 text-[11px] text-[#A9BCD5] mb-0.5">
                          <FileText className="w-3 h-3 text-[#F5E900]" />
                          <span>Bài tập</span>
                        </div>
                        <span className="text-sm font-bold text-[#F5E900]">
                          {cls.pendingAssignmentsCount || 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Action Row */}
                  <div>
                    {/* Big Action Button: "Vào lớp học" */}
                    <button
                      onClick={() => handleSelectClass(cls)}
                      className="w-full py-2.5 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#33E2FF] hover:to-[#65BFFF] text-[#06152E] font-cyber font-bold uppercase tracking-wider text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 shadow-md shadow-[#00D9FF]/20 transition-all cursor-pointer hover:gap-3"
                    >
                      <span>Vào lớp học</span>
                      <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                    </button>

                    {/* Secondary shortcuts row */}
                    <div className="flex items-center justify-around pt-2.5 text-[11px] text-[#A9BCD5]">
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          navigate(`/teacher/attendance?classId=${cls.id}`);
                        }}
                        className="hover:text-[#00D9FF] transition-colors py-0.5 px-1.5 rounded cursor-pointer"
                      >
                        Điểm danh
                      </button>
                      <span className="text-[#245078]">·</span>
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          navigate(`/teacher/assignments?classId=${cls.id}`);
                        }}
                        className="hover:text-[#00D9FF] transition-colors py-0.5 px-1.5 rounded cursor-pointer"
                      >
                        Bài tập
                      </button>
                      <span className="text-[#245078]">·</span>
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          navigate(`/teacher/grades?classId=${cls.id}`);
                        }}
                        className="hover:text-[#00D9FF] transition-colors py-0.5 px-1.5 rounded cursor-pointer"
                      >
                        Sổ điểm
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* LIST VIEW */
          <div className="space-y-3">
            {filteredClasses.map(cls => (
              <div
                key={cls.id}
                className="rounded-xl border border-[#245078] bg-[#102746] hover:bg-[#16365B] hover:border-[#00D9FF]/60 transition-all p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-md"
              >
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#18D9A0] ring-4 ring-[#18D9A0]/20 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3
                        onClick={() => handleSelectClass(cls)}
                        className="text-base font-bold text-[#F4F7FF] hover:text-[#00D9FF] cursor-pointer truncate"
                      >
                        {cls.name}
                      </h3>
                      <button
                        onClick={e => handleCopyCode(e, cls.code)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono font-semibold bg-[#0D2240] text-[#00D9FF] border border-[#245078] cursor-pointer"
                      >
                        <span>{cls.code}</span>
                        {copiedCode === cls.code ? (
                          <Check className="w-3 h-3 text-[#18D9A0]" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-60" />
                        )}
                      </button>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[#A9BCD5] mt-1 flex-wrap">
                      <span>{cls.room}</span>
                      <span>•</span>
                      <span>GV: {cls.homeroomTeacherName}</span>
                      <span>•</span>
                      <span>Năm học: {cls.academicYear}</span>
                    </div>
                  </div>
                </div>

                {/* Stats in List Mode */}
                <div className="flex items-center gap-4 text-xs shrink-0 bg-[#0D2240] px-3.5 py-1.5 rounded-lg border border-[#245078]">
                  <div className="text-center">
                    <span className="text-[10px] text-[#A9BCD5] block">Sĩ số</span>
                    <strong className="text-[#F4F7FF]">{cls.studentCount || 0}</strong>
                  </div>
                  <div className="h-6 w-px bg-[#245078]" />
                  <div className="text-center">
                    <span className="text-[10px] text-[#A9BCD5] block">Chuyên cần</span>
                    <strong className="text-[#18D9A0]">{cls.attendanceRate || 0}%</strong>
                  </div>
                  <div className="h-6 w-px bg-[#245078]" />
                  <div className="text-center">
                    <span className="text-[10px] text-[#A9BCD5] block">Bài tập</span>
                    <strong className="text-[#F5E900]">{cls.pendingAssignmentsCount || 0}</strong>
                  </div>
                </div>

                {/* Actions in List Mode */}
                <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
                  <button
                    onClick={() => handleSelectClass(cls)}
                    className="px-4 py-2 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#33E2FF] hover:to-[#65BFFF] text-[#06152E] font-cyber font-bold uppercase text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <span>Vào lớp</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleOpenEdit(cls)}
                    className="p-2 rounded-lg text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#0D2240] cursor-pointer"
                    title="Chỉnh sửa"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeletingClassId(cls.id)}
                    className="p-2 rounded-lg text-[#A9BCD5] hover:text-[#FF4D9D] hover:bg-[#FF4D9D]/10 cursor-pointer"
                    title="Xóa"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* 4. MODAL: THÊM MỚI / CHỈNH SỬA LỚP HỌC (BLUE CYBER)      */}
      {/* ======================================================== */}
      {(isCreateOpen || editingClass) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06152E]/85 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#0D2240] border border-[#00D9FF]/45 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl shadow-[#00D9FF]/15 flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#245078] flex items-center justify-between bg-[#0A2042] shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#00D9FF]/15 border border-[#00D9FF]/45 flex items-center justify-center text-[#00D9FF]">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[#F4F7FF]">
                    {editingClass ? 'Chỉnh sửa thông tin lớp học' : 'Thêm mới lớp học'}
                  </h3>
                  <p className="text-[11px] text-[#A9BCD5]">
                    Thiết lập thông tin quản lý, phòng học và giáo viên phụ trách
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsCreateOpen(false);
                  setEditingClass(null);
                }}
                className="p-1 text-[#A9BCD5] hover:text-[#F4F7FF] rounded-lg hover:bg-[#16365B] cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Scrollable */}
            <div className="overflow-y-auto p-6 flex-1 space-y-4">
              <form id="class-modal-form" onSubmit={handleSaveForm} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#F4F7FF] uppercase tracking-wider mb-1.5">
                      Tên lớp học <span className="text-[#FF4D9D]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ví dụ: Lớp 10A1 - Chuyên Toán"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/60 text-sm focus:outline-none focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#F4F7FF] uppercase tracking-wider mb-1.5">
                        Khối lớp
                      </label>
                      <select
                        value={formData.gradeLevel}
                        onChange={e => setFormData({ ...formData, gradeLevel: Number(e.target.value) })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#081A35] border border-[#245078] text-[#F4F7FF] text-sm focus:outline-none focus:border-[#00D9FF]"
                      >
                        {[6, 7, 8, 9, 10, 11, 12].map(g => (
                          <option key={g} value={g} className="bg-[#081A35]">
                            Khối {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#F4F7FF] uppercase tracking-wider mb-1.5">
                        Năm học
                      </label>
                      <input
                        type="text"
                        value={formData.academicYear}
                        onChange={e => setFormData({ ...formData, academicYear: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#081A35] border border-[#245078] text-[#F4F7FF] text-sm focus:outline-none focus:border-[#00D9FF]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#F4F7FF] uppercase tracking-wider mb-1.5">
                        Phòng học
                      </label>
                      <input
                        type="text"
                        placeholder="P.302 - Nhà A"
                        value={formData.room}
                        onChange={e => setFormData({ ...formData, room: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#081A35] border border-[#245078] text-[#F4F7FF] text-sm focus:outline-none focus:border-[#00D9FF]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#F4F7FF] uppercase tracking-wider mb-1.5">
                        Mã định danh
                      </label>
                      <input
                        type="text"
                        value={formData.code}
                        onChange={e => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#081A35] border border-[#245078] text-[#00D9FF] font-mono text-sm focus:outline-none focus:border-[#00D9FF]"
                      />
                    </div>
                  </div>

                  <div>
                    <TeacherCombobox
                      label="Giáo viên phụ trách"
                      value={formData.homeroomTeacherName}
                      onChange={name => setFormData({ ...formData, homeroomTeacherName: name })}
                      placeholder="Chọn giáo viên phụ trách..."
                      required
                    />
                  </div>

                  {/* Color Selector */}
                  <div>
                    <label className="block text-xs font-semibold text-[#F4F7FF] uppercase tracking-wider mb-1.5">
                      Màu sắc nhận diện
                    </label>
                    <div className="flex items-center gap-3">
                      {[
                        '#00D9FF',
                        '#367CFF',
                        '#18D9A0',
                        '#A45CFF',
                        '#F5E900',
                        '#FF4D9D',
                        '#65BFFF'
                      ].map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setFormData({ ...formData, color: c })}
                          className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                            formData.color === c ? 'scale-125 ring-2 ring-[#F4F7FF] ring-offset-2 ring-offset-[#0D2240]' : 'opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                </form>
            </div>

            {/* Modal Footer Buttons */}
            <div className="px-6 py-3.5 border-t border-[#245078] bg-[#0A2042] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsCreateOpen(false);
                  setEditingClass(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0D2240] border border-[#00D9FF]/50 text-[#F4F7FF] hover:bg-[#16365B] transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSaveForm}
                className="px-5 py-2 rounded-xl text-xs font-cyber font-bold uppercase tracking-wider bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#33E2FF] hover:to-[#65BFFF] text-[#06152E] transition-all cursor-pointer shadow-lg shadow-[#00D9FF]/25"
              >
                {editingClass ? 'Lưu thay đổi' : 'Tạo lớp ngay'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. MODAL: XÁC NHẬN XÓA LỚP HỌC                           */}
      {/* ======================================================== */}
      {deletingClassId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06152E]/85 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#0D2240] border border-[#FF4D9D]/45 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#FF4D9D]/15 border border-[#FF4D9D]/40 text-[#FF4D9D] mx-auto flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#F4F7FF]">Xác nhận xóa lớp học?</h3>
              <p className="text-xs text-[#A9BCD5] mt-1">
                Lớp học này sẽ được xóa khỏi hệ thống. Dữ liệu điểm số và bài tập liên kết sẽ được lưu trữ an toàn.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingClassId(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#F4F7FF] bg-[#102746] border border-[#245078] hover:bg-[#16365B] transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#FF4D9D] hover:bg-[#FF6FB0] text-white transition-all cursor-pointer shadow-lg shadow-[#FF4D9D]/25"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
