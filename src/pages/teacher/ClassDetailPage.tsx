import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Users,
  CheckSquare,
  FileText,
  BarChart3,
  Award,
  Calendar,
  Settings,
  Plus,
  ArrowLeft,
  Share2,
  Sparkles,
  Search,
  ExternalLink,
  ChevronRight,
  BookOpen
} from 'lucide-react';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { StorageService } from '../../services/storage';
import { Student, Assignment, GradeRecord, StudentReward, ScheduleItem } from '../../types';
import { Breadcrumb, CyberButton, CyberPanel } from '../../components/cyber';

export const ClassDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { classes, setCurrentClassId } = useClass();
  const { success } = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<
    'overview' | 'students' | 'attendance' | 'assignments' | 'grades' | 'rewards' | 'schedule' | 'reports'
  >('overview');

  const currentClass = classes.find(c => c.id === id) || classes[0];

  useEffect(() => {
    if (currentClass) {
      setCurrentClassId(currentClass.id);
    }
  }, [currentClass]);

  if (!currentClass) {
    return (
      <div className="text-center py-20">
        <p className="text-sm text-[#A9BCD5]">Không tìm thấy thông tin lớp học</p>
        <CyberButton
          onClick={() => navigate('/teacher/classes')}
          className="mt-4 mx-auto"
        >
          Quay lại danh sách lớp
        </CyberButton>
      </div>
    );
  }

  // Related data for this class
  const allStudents = StorageService.getStudents();
  const classStudents = allStudents.filter(s => s.classId === currentClass.id);
  const assignments = StorageService.getAssignments().filter(a => a.classId === currentClass.id || a.classId === 'all');
  const grades = StorageService.getGrades().filter(g => g.classId === currentClass.id);
  const rewards = StorageService.getRewards();
  const schedule = StorageService.getSchedule().filter(s => s.classId === currentClass.id);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(currentClass.code);
    success(`Đã sao chép mã tham gia lớp: ${currentClass.code}`);
  };

  const tabs = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'students', label: `Học sinh (${classStudents.length})` },
    { id: 'attendance', label: 'Điểm danh' },
    { id: 'assignments', label: `Bài tập (${assignments.length})` },
    { id: 'grades', label: 'Sổ điểm' },
    { id: 'rewards', label: 'Thi đua & Huy hiệu' },
    { id: 'schedule', label: 'Thời khóa biểu' },
    { id: 'reports', label: 'Báo cáo' }
  ];

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: 'Lớp của tôi', path: '/teacher/classes' },
          { label: currentClass.name }
        ]}
      />

      {/* Class Hero Header Workspace */}
      <CyberPanel className="p-6 relative overflow-hidden">
        <div
          className="absolute top-0 left-0 right-0 h-1.5"
          style={{ backgroundColor: currentClass.color || '#00D9FF' }}
        />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-[#00D9FF] bg-[#00D9FF]/12 px-2.5 py-0.5 rounded-md border border-[#00D9FF]/35">
                Khối {currentClass.gradeLevel}
              </span>
              <span className="text-xs text-[#A9BCD5]">Năm học {currentClass.academicYear}</span>
              <span className="text-[#245078]">·</span>
              <span className="text-xs text-[#A9BCD5]">{currentClass.room}</span>
            </div>

            <h1 className="text-2xl font-bold text-[#F4F7FF] tracking-tight mt-1.5">
              {currentClass.name}
            </h1>
            <p className="text-xs text-[#A9BCD5] mt-1">
              Giáo viên chủ nhiệm: <strong className="text-[#F4F7FF]">{currentClass.homeroomTeacherName}</strong> · Bộ môn: {currentClass.subject || 'Toán học'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#102746] hover:bg-[#16365B] text-[#00D9FF] border border-[#245078] hover:border-[#00D9FF]/60 text-xs font-mono font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              title="Mã tham gia học sinh"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Mã lớp: {currentClass.code}</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 overflow-x-auto mt-6 border-b border-[#245078] -mb-6 pb-px">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-3 text-xs font-semibold whitespace-nowrap transition-all border-b-2 cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#00D9FF] text-[#00D9FF] font-bold'
                  : 'border-transparent text-[#A9BCD5] hover:text-[#F4F7FF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </CyberPanel>

      {/* Tab Content Panes */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#102746] p-5 rounded-xl border border-[#245078]">
              <span className="text-xs font-semibold text-[#A9BCD5] uppercase tracking-wider block">Sĩ Số</span>
              <span className="text-2xl font-bold text-[#F4F7FF] mt-1 block tabular-nums">{classStudents.length}</span>
              <span className="text-xs text-[#A9BCD5]/80">Đầy đủ hồ sơ học bạ</span>
            </div>
            <div className="bg-[#102746] p-5 rounded-xl border border-[#245078]">
              <span className="text-xs font-semibold text-[#A9BCD5] uppercase tracking-wider block">Chuyên Cần</span>
              <span className="text-2xl font-bold text-[#18D9A0] mt-1 block tabular-nums">{currentClass.attendanceRate}%</span>
              <span className="text-xs text-[#A9BCD5]/80">Xếp hạng 2 toàn khối</span>
            </div>
            <div className="bg-[#102746] p-5 rounded-xl border border-[#245078]">
              <span className="text-xs font-semibold text-[#A9BCD5] uppercase tracking-wider block">Điểm TB Lớp</span>
              <span className="text-2xl font-bold text-[#00D9FF] mt-1 block tabular-nums">8.4</span>
              <span className="text-xs text-[#A9BCD5]/80">Môn Toán & KHTN</span>
            </div>
            <div className="bg-[#102746] p-5 rounded-xl border border-[#245078]">
              <span className="text-xs font-semibold text-[#A9BCD5] uppercase tracking-wider block">Bài Tập Đang Mở</span>
              <span className="text-2xl font-bold text-[#F5E900] mt-1 block tabular-nums">{assignments.length}</span>
              <span className="text-xs text-[#A9BCD5]/80">Hạn nộp tuần này</span>
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <CyberPanel className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <CheckSquare className="w-5 h-5 text-[#00D9FF]" />
                  <h3 className="font-bold text-[#F4F7FF] text-sm">Điểm Danh Tiết Học</h3>
                </div>
                <p className="text-xs text-[#A9BCD5]">
                  Ghi nhận chuyên cần, đi trễ, nghỉ có phép / không phép cho {currentClass.name}.
                </p>
              </div>
              <button
                onClick={() => navigate(`/teacher/attendance?classId=${currentClass.id}`)}
                className="mt-4 px-3 py-2 bg-[#00D9FF]/12 hover:bg-[#00D9FF]/20 text-[#00D9FF] border border-[#00D9FF]/40 text-xs font-bold rounded-lg transition-colors text-center cursor-pointer"
              >
                Vào bảng điểm danh →
              </button>
            </CyberPanel>

            <CyberPanel className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <FileText className="w-5 h-5 text-[#F5E900]" />
                  <h3 className="font-bold text-[#F4F7FF] text-sm">Quản Lý Bài Tập</h3>
                </div>
                <p className="text-xs text-[#A9BCD5]">
                  Hiện có {assignments.length} bài tập đã giao. Chấm điểm và gửi nhận xét tức thì.
                </p>
              </div>
              <button
                onClick={() => navigate(`/teacher/assignments`)}
                className="mt-4 px-3 py-2 bg-[#F5E900]/12 hover:bg-[#F5E900]/20 text-[#F5E900] border border-[#F5E900]/40 text-xs font-bold rounded-lg transition-colors text-center cursor-pointer"
              >
                Xem danh sách bài tập →
              </button>
            </CyberPanel>

            <CyberPanel className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="w-5 h-5 text-[#A45CFF]" />
                  <h3 className="font-bold text-[#F4F7FF] text-sm">Công Cụ Trong Giờ Dạy</h3>
                </div>
                <p className="text-xs text-[#A9BCD5]">
                  Vòng quay may mắn, chọn ngẫu nhiên học sinh, chia nhóm tổ, đồng hồ đếm ngược.
                </p>
              </div>
              <button
                onClick={() => navigate('/teacher/tools')}
                className="mt-4 px-3 py-2 bg-[#A45CFF]/15 hover:bg-[#A45CFF]/25 text-[#C79BFF] border border-[#A45CFF]/40 text-xs font-bold rounded-lg transition-colors text-center cursor-pointer"
              >
                Mở công cụ lớp học →
              </button>
            </CyberPanel>
          </div>
        </div>
      )}

      {/* Tab: Students */}
      {activeTab === 'students' && (
        <CyberPanel className="p-5">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <div>
              <h3 className="font-bold text-[#F4F7FF] text-base">Danh Sách Học Sinh Lớp {currentClass.name.split(' - ')[0]}</h3>
              <p className="text-xs text-[#A9BCD5] mt-0.5">Bấm vào tên học sinh để xem Hồ sơ 360° toàn diện</p>
            </div>
            <div className="flex items-center gap-2">
              <CyberButton
                variant="outline"
                size="sm"
                onClick={() => navigate(`/teacher/students/import`)}
              >
                Nhập từ Excel
              </CyberButton>
              <CyberButton
                size="sm"
                onClick={() => navigate(`/teacher/students/create?classId=${currentClass.id}`)}
              >
                + Thêm học sinh
              </CyberButton>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#0A2042] border-b border-[#245078] text-[#A9BCD5] font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4 whitespace-nowrap">Mã HS</th>
                  <th className="py-3 px-4 min-w-[200px]">Họ và Tên</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tổ</th>
                  <th className="py-3 px-4 whitespace-nowrap">Chuyên Cần</th>
                  <th className="py-3 px-4 whitespace-nowrap">Điểm TB</th>
                  <th className="py-3 px-4 whitespace-nowrap">Hạnh Kiểm</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Hồ sơ 360°</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#245078]/60">
                {classStudents.map(student => (
                  <tr key={student.id} className="hover:bg-[#16365B]/50 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-[#00D9FF] whitespace-nowrap">{student.studentCode}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <img src={student.avatar} alt={student.name} className="w-7 h-7 rounded-full object-cover border border-[#245078]" />
                        <Link
                          to={`/teacher/students/${student.id}`}
                          className="font-bold text-[#F4F7FF] hover:text-[#00D9FF] transition-colors"
                        >
                          {student.name}
                        </Link>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#A9BCD5] whitespace-nowrap">{student.team}</td>
                    <td className="py-3 px-4 font-bold text-[#18D9A0] tabular-nums whitespace-nowrap">{student.attendanceRate}%</td>
                    <td className="py-3 px-4 font-bold text-[#00D9FF] tabular-nums whitespace-nowrap">{student.gpa}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#102746] border border-[#245078] text-[#F4F7FF]">
                        {student.conduct}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <Link
                        to={`/teacher/students/${student.id}`}
                        className="text-xs font-semibold text-[#00D9FF] hover:text-[#65BFFF]"
                      >
                        Chi tiết →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CyberPanel>
      )}

      {/* Tab: Attendance */}
      {activeTab === 'attendance' && (
        <CyberPanel className="p-5 text-center py-12">
          <CheckSquare className="w-10 h-10 text-[#00D9FF] mx-auto mb-2" />
          <h3 className="font-bold text-[#F4F7FF] text-base">Điểm Danh Lớp {currentClass.name.split(' - ')[0]}</h3>
          <p className="text-xs text-[#A9BCD5] max-w-sm mx-auto mt-1 mb-5">
            Mở giao diện điểm danh chuyên biệt được tối ưu hóa cho màn hình cảm ứng và điện thoại.
          </p>
          <CyberButton onClick={() => navigate(`/teacher/attendance?classId=${currentClass.id}`)} className="mx-auto">
            Mở Bảng Điểm Danh Lớp Này
          </CyberButton>
        </CyberPanel>
      )}

      {/* Tab: Assignments */}
      {activeTab === 'assignments' && (
        <CyberPanel className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-[#F4F7FF] text-base">Bài Tập Của Lớp</h3>
            <CyberButton
              size="sm"
              onClick={() => navigate(`/teacher/assignments/create?classId=${currentClass.id}`)}
            >
              + Giao bài mới
            </CyberButton>
          </div>

          <div className="space-y-3">
            {assignments.map(asg => (
              <div
                key={asg.id}
                className="p-4 rounded-xl bg-[#102746] border border-[#245078] flex items-center justify-between gap-4 flex-wrap hover:border-[#00D9FF]/60 transition-colors"
              >
                <div>
                  <h4 className="text-sm font-bold text-[#F4F7FF]">{asg.title}</h4>
                  <p className="text-xs text-[#A9BCD5] mt-0.5">
                    Hạn nộp: <strong className="text-[#F4F7FF] font-mono tabular-nums">{asg.dueDate.split('T')[0]}</strong> · Thang điểm {asg.maxScore}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-xs text-[#A9BCD5]">
                    Đã nộp: <strong className="font-mono text-[#00D9FF] tabular-nums">{asg.totalSubmissions || 0}</strong>
                  </span>
                  <button
                    onClick={() => navigate(`/teacher/assignments/${asg.id}/grading`)}
                    className="px-3 py-1.5 bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/40 hover:bg-[#00D9FF]/25 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Chấm bài
                  </button>
                </div>
              </div>
            ))}
          </div>
        </CyberPanel>
      )}

      {/* Tab: Grades */}
      {activeTab === 'grades' && (
        <CyberPanel className="p-5 text-center py-12">
          <BarChart3 className="w-10 h-10 text-[#18D9A0] mx-auto mb-2" />
          <h3 className="font-bold text-[#F4F7FF] text-base">Sổ Điểm Điện Tử Lớp {currentClass.name.split(' - ')[0]}</h3>
          <p className="text-xs text-[#A9BCD5] max-w-sm mx-auto mt-1 mb-5">
            Nhập điểm thường xuyên, giữa kỳ, cuối kỳ với tính toán điểm trung bình tự động.
          </p>
          <CyberButton onClick={() => navigate('/teacher/grades')} className="mx-auto">
            Mở Sổ Điểm Điện Tử Toàn Diện
          </CyberButton>
        </CyberPanel>
      )}

      {/* Tab: Rewards */}
      {activeTab === 'rewards' && (
        <CyberPanel className="p-5 text-center py-12">
          <Award className="w-10 h-10 text-[#F5E900] mx-auto mb-2" />
          <h3 className="font-bold text-[#F4F7FF] text-base">Thi Đua & Vinh Danh Lớp Học</h3>
          <p className="text-xs text-[#A9BCD5] max-w-sm mx-auto mt-1 mb-5">
            Tuyên dương học sinh tiến bộ, trao huy hiệu "Ngôi sao tuần", điểm thi đua các tổ.
          </p>
          <CyberButton onClick={() => navigate('/teacher/rewards')} className="mx-auto">
            Quản Lý Thi Đua & Huy Hiệu
          </CyberButton>
        </CyberPanel>
      )}

      {/* Tab: Schedule */}
      {activeTab === 'schedule' && (
        <CyberPanel className="p-5">
          <h3 className="font-bold text-[#F4F7FF] text-base mb-4">Thời Khóa Biểu Tuần - Lớp {currentClass.name.split(' - ')[0]}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {schedule.map(item => (
              <div key={item.id} className="p-3.5 bg-[#102746] rounded-xl border border-[#245078] text-xs">
                <span className="font-bold text-[#00D9FF] block">Thứ {item.dayOfWeek} · Tiết {item.period}</span>
                <p className="font-bold text-[#F4F7FF] text-sm mt-1">{item.subject}</p>
                <p className="text-[#A9BCD5] mt-0.5">{item.time} · {item.room}</p>
              </div>
            ))}
          </div>
        </CyberPanel>
      )}

      {/* Tab: Reports */}
      {activeTab === 'reports' && (
        <CyberPanel className="p-5 text-center py-12">
          <BarChart3 className="w-10 h-10 text-[#00D9FF] mx-auto mb-2" />
          <h3 className="font-bold text-[#F4F7FF] text-base">Xuất Báo Cáo Tổng Hợp Lớp {currentClass.name.split(' - ')[0]}</h3>
          <p className="text-xs text-[#A9BCD5] max-w-sm mx-auto mt-1 mb-5">
            Tải file PDF, bảng tính Excel tổng hợp chuyên cần, kết quả học tập và rèn luyện.
          </p>
          <CyberButton onClick={() => navigate('/teacher/reports')} className="mx-auto">
            Trung Tâm Báo Cáo & Thống Kê
          </CyberButton>
        </CyberPanel>
      )}
    </div>
  );
};
