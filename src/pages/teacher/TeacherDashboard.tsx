import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  UserCheck,
  FileText,
  ClipboardCheck,
  AlertTriangle,
  Calendar,
  CheckSquare,
  BarChart3,
  Sparkles,
  Disc,
  Zap,
  GraduationCap
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { StorageService } from '../../services/storage';
import { SystemAlert } from '../../types';
import {
  Breadcrumb,
  CyberButton,
  StatCard,
  CyberPanel,
  SectionHeader,
  QuickActionCard,
  ClassCard,
  ClassCardAccent,
  SmartAlertPanel,
  EmptyState
} from '../../components/cyber';

export const TeacherDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const { classes, currentClass } = useClass();
  const { success } = useToast();
  const navigate = useNavigate();

  const [alerts, setAlerts] = useState<SystemAlert[]>(() => StorageService.getAlerts());

  const students = useMemo(() => StorageService.getStudents(), []);
  const assignments = useMemo(() => StorageService.getAssignments(), []);
  const attendanceRecords = useMemo(() => StorageService.getAttendance(), []);

  // Total students managed across classes (or students store fallback)
  const totalStudentsManaged = useMemo(() => {
    const classSum = classes.reduce((sum, cls) => sum + (cls.studentCount || 0), 0);
    return classSum > 0 ? classSum : students.length;
  }, [classes, students]);

  // Real attendance calculation from stored records (or currentClass rate fallback)
  const attendanceSummary = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const todayRecords = attendanceRecords.filter(r => r.date === todayStr);
    const targetRecords = todayRecords.length > 0 ? todayRecords : attendanceRecords.slice(0, 1);

    if (targetRecords.length > 0) {
      const allItems = targetRecords.flatMap(r => r.items);
      const present = allItems.filter(i => i.status === 'present').length;
      const late = allItems.filter(i => i.status === 'late' || i.status === 'early_leave').length;
      const absent = allItems.filter(
        i => i.status === 'absent_excused' || i.status === 'absent_unexcused'
      ).length;
      const total = allItems.length || 1;
      const rate = (((present + late) / total) * 100).toFixed(1);
      return {
        presentCount: present,
        absentCount: absent,
        lateCount: late,
        rateText: `${rate}% chuyên cần`
      };
    }

    const fallbackTotal = currentClass?.studentCount || students.length || 0;
    const fallbackRate = currentClass?.attendanceRate ?? 96.8;
    const presentCount = Math.round((fallbackTotal * fallbackRate) / 100);
    return {
      presentCount,
      absentCount: Math.max(0, fallbackTotal - presentCount),
      lateCount: 0,
      rateText: `${fallbackRate}% chuyên cần`
    };
  }, [attendanceRecords, currentClass, students]);

  const pendingAssignments = useMemo(
    () => assignments.filter(a => (a.totalSubmissions || 0) > (a.gradedCount || 0)),
    [assignments]
  );

  const activeAlerts = useMemo(
    () => alerts.filter(a => a.status !== 'resolved'),
    [alerts]
  );

  const handleUpdateAlertStatus = (id: string, newStatus: SystemAlert['status']) => {
    const updated = alerts.map(a =>
      a.id === id ? { ...a, status: newStatus, updatedAt: new Date().toISOString() } : a
    );
    setAlerts(updated);
    StorageService.setAlerts(updated);
    const label =
      newStatus === 'reviewed'
        ? 'Đã xem'
        : newStatus === 'in_progress'
        ? 'Đang xử lý'
        : 'Đã giải quyết';
    success(`Đã cập nhật trạng thái cảnh báo: ${label}`);
  };

  const todayFormatted = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(new Date());

  const teacherGreetingName = currentUser?.name || 'Cô Nguyễn Thị Mai';

  return (
    <div className="space-y-5">
      {/* 1. Dashboard Header: Breadcrumb, Greeting, Primary CTAs, Dark Cyan Divider */}
      <header className="pb-5 border-b border-[#245078] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Breadcrumb
            items={[
              { label: 'Trang chủ', path: '/teacher/dashboard' },
              { label: 'Tổng quan', path: '/teacher/dashboard' },
              { label: 'Bàn làm việc giáo viên' }
            ]}
          />
          <span className="font-tech text-[11px] text-[#A9BCD5] uppercase tracking-wider">
            {todayFormatted}
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-cyber text-2xl sm:text-3xl font-bold uppercase tracking-wide text-[#F4F7FF]">
              XIN CHÀO, {teacherGreetingName.toUpperCase()}!
            </h1>
            <p className="text-xs sm:text-sm text-[#A9BCD5] mt-1">
              Chào mừng trở lại SMART CLASS. Đây là tổng quan hoạt động lớp học của bạn hôm nay.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            <CyberButton
              variant="primary"
              icon={<Calendar className="w-4 h-4" />}
              onClick={() => navigate('/teacher/schedule')}
            >
              Thời khóa biểu
            </CyberButton>
            <CyberButton
              variant="outline"
              icon={<CheckSquare className="w-4 h-4 text-[#00D9FF]" />}
              onClick={() => navigate('/teacher/attendance')}
            >
              Điểm danh
            </CyberButton>
          </div>
        </div>
      </header>

      {/* 2. Four KPI Cards */}
      <section aria-label="Chỉ số tổng quan lớp học" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          title="Tổng học sinh"
          value={totalStudentsManaged}
          subtitle={`Thuộc ${classes.length} lớp học`}
          icon={<Users className="w-5 h-5" />}
          accent="cyan"
          onClick={() => navigate('/teacher/students')}
        />

        <StatCard
          title="Có mặt hôm nay"
          value={attendanceSummary.presentCount}
          badgeText={attendanceSummary.rateText}
          subtitle={`Vắng: ${attendanceSummary.absentCount} · Đi muộn: ${attendanceSummary.lateCount}`}
          icon={<UserCheck className="w-5 h-5" />}
          accent="green"
          onClick={() => navigate('/teacher/attendance')}
        />

        <StatCard
          title="Bài tập chờ chấm"
          value={pendingAssignments.length}
          subtitle={
            pendingAssignments[0]?.title || 'Tất cả bài tập đã được chấm xong'
          }
          icon={<ClipboardCheck className="w-5 h-5" />}
          accent="purple"
          onClick={() =>
            navigate(
              pendingAssignments[0]
                ? `/teacher/assignments/${pendingAssignments[0].id}/grading`
                : '/teacher/assignments'
            )
          }
        />

        <StatCard
          title="Cảnh báo học tập"
          value={activeAlerts.length}
          subtitle="Cần theo dõi và hỗ trợ"
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="magenta"
          onClick={() => navigate('/teacher/alerts')}
        />
      </section>

      {/* 3. Panel: TÁC VỤ NHANH THƯỜNG DÙNG (6 cards) */}
      <section aria-label="Tác vụ nhanh thường dùng">
        <CyberPanel padding="md">
          <SectionHeader
            title="Tác vụ nhanh thường dùng"
            subtitle="Truy cập nhanh các công cụ quản lý và giảng dạy."
            icon={<Zap className="w-4 h-4 text-[#00D9FF]" />}
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <QuickActionCard
              label="Thời khóa biểu"
              subtitle="Lịch dạy tuần"
              icon={<Calendar className="w-5 h-5" />}
              color="cyan"
              onClick={() => navigate('/teacher/schedule')}
            />
            <QuickActionCard
              label="Điểm danh"
              subtitle="Điểm danh lớp"
              icon={<CheckSquare className="w-5 h-5" />}
              color="green"
              onClick={() => navigate('/teacher/attendance')}
            />
            <QuickActionCard
              label="Giao bài tập"
              subtitle="Từ ngân hàng đề"
              icon={<FileText className="w-5 h-5" />}
              color="purple"
              onClick={() => navigate('/teacher/assignments/create-from-bank')}
            />
            <QuickActionCard
              label="Nhập sổ điểm"
              subtitle="Bảng điểm môn"
              icon={<BarChart3 className="w-5 h-5" />}
              color="blue"
              onClick={() => navigate('/teacher/grades')}
            />
            <QuickActionCard
              label="Vòng quay lớp"
              subtitle="Công cụ tương tác"
              icon={<Disc className="w-5 h-5" />}
              color="yellow"
              onClick={() => navigate('/teacher/tools?tool=wheel')}
            />
            <QuickActionCard
              label="AI Soạn bài"
              subtitle="Trợ lý giáo án"
              icon={<Sparkles className="w-5 h-5" />}
              color="magenta"
              onClick={() => navigate('/teacher/ai')}
            />
          </div>
        </CyberPanel>
      </section>

      {/* 4. Bottom Dashboard: Active Classes (Left) & Smart Alert Panel (Right) */}
      <section aria-label="Lớp học phụ trách và cảnh báo thông minh" className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left: Lớp học đang phụ trách */}
        <div className="xl:col-span-7 flex flex-col">
          <CyberPanel padding="md" className="flex-1 flex flex-col">
            <SectionHeader
              title="Lớp học đang phụ trách"
              badgeText={`${String(classes.length).padStart(2, '0')} LỚP`}
              icon={<GraduationCap className="w-4 h-4 text-[#00D9FF]" />}
              actionLabel="Xem tất cả"
              actionTo="/teacher/classes"
            />

            {classes.length === 0 ? (
              <EmptyState
                title="Chưa có lớp học nào"
                description="Tạo lớp học đầu tiên để bắt đầu quản lý học sinh, điểm danh và giao bài tập."
                actionLabel="Quản lý lớp học"
                onAction={() => navigate('/teacher/classes')}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                {classes.slice(0, 4).map((cls, idx) => {
                  const accents: ClassCardAccent[] = ['cyan', 'green', 'purple', 'blue'];
                  return (
                    <ClassCard
                      key={cls.id}
                      classRoom={cls}
                      accent={accents[idx % accents.length]}
                      onOpenDetail={classId => navigate(`/teacher/classes/${classId}`)}
                      onQuickAttendance={classId => navigate(`/teacher/attendance?classId=${classId}`)}
                    />
                  );
                })}
              </div>
            )}
          </CyberPanel>
        </div>

        {/* Right: Cảnh báo thông minh */}
        <div className="xl:col-span-5 flex flex-col">
          <SmartAlertPanel
            alerts={alerts}
            onAlertClick={() => navigate('/teacher/alerts')}
            onUpdateStatus={handleUpdateAlertStatus}
            onViewAll={() => navigate('/teacher/alerts')}
          />
        </div>
      </section>
    </div>
  );
};
