import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Save,
  Calendar,
  History,
  CheckSquare
} from 'lucide-react';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { StorageService } from '../../services/storage';
import { AttendanceRecord } from '../../types';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { CyberPanel, CyberButton, Breadcrumb } from '../../components/cyber';

export const AttendancePage: React.FC = () => {
  const { classes, currentClass } = useClass();
  const { success, warning, info } = useToast();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Active view: 'check' or 'history'
  const [viewTab, setViewTab] = useState<'check' | 'history'>('check');

  // Context selectors
  const [classId, setClassId] = useState<string>(
    searchParams.get('classId') || currentClass?.id || 'class-6a1'
  );
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [period, setPeriod] = useState<string>('Buổi sáng (Tiết 1 - 4)');

  const allStudents = StorageService.getStudents();
  const classStudents = allStudents.filter(s => s.classId === classId);

  // Attendance state
  const [items, setItems] = useState<AttendanceRecord['items']>([]);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    message: string;
    confirmText: string;
    isDestructive?: boolean;
    action: () => void;
  } | null>(null);

  // Load existing record or prepare initial state
  useEffect(() => {
    const records = StorageService.getAttendance();
    const existing = records.find(r => r.classId === classId && r.date === date);

    if (existing) {
      setItems(existing.items);
      setIsDirty(false);
    } else {
      // Initialize with present
      const initial = classStudents.map(s => ({
        studentId: s.id,
        studentName: s.name,
        studentCode: s.studentCode,
        status: 'present' as const,
        reason: '',
        note: ''
      }));
      setItems(initial);
      setIsDirty(false);
    }
  }, [classId, date]);

  // Warn on browser leave if unsaved
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const updateStudentStatus = (studentId: string, status: AttendanceRecord['items'][0]['status']) => {
    setItems(prev =>
      prev.map(item =>
        item.studentId === studentId ? { ...item, status } : item
      )
    );
    setIsDirty(true);
  };

  const updateStudentNote = (studentId: string, reason: string) => {
    setItems(prev =>
      prev.map(item =>
        item.studentId === studentId ? { ...item, reason } : item
      )
    );
    setIsDirty(true);
  };

  const handleMarkAllPresent = () => {
    setItems(prev =>
      prev.map(item => ({
        ...item,
        status: 'present' as const
      }))
    );
    setIsDirty(true);
    info('Đã đánh dấu tất cả học sinh có mặt');
  };

  const handleSave = () => {
    const records = StorageService.getAttendance();
    const newRecord: AttendanceRecord = {
      id: `att-${classId}-${date}`,
      classId,
      date,
      period,
      teacherId: 'usr-teacher-1',
      savedAt: new Date().toISOString(),
      items
    };

    const nextRecords = records.filter(r => !(r.classId === classId && r.date === date));
    nextRecords.unshift(newRecord);
    StorageService.setAttendance(nextRecords);

    // Audit log
    StorageService.addAuditLog({
      userName: 'Cô Trần Thị Mai Phương',
      userRole: 'TEACHER',
      action: 'Cập nhật sổ điểm danh',
      entity: 'Attendance',
      entityId: newRecord.id,
      details: `Đã lưu điểm danh lớp ${classes.find(c => c.id === classId)?.name || classId} ngày ${date}`
    });

    setIsDirty(false);
    success('Lưu kết quả điểm danh thành công!');
  };

  // Stats calculation
  const total = items.length;
  const presentCount = items.filter(i => i.status === 'present').length;
  const absentExcused = items.filter(i => i.status === 'absent_excused').length;
  const absentUnexcused = items.filter(i => i.status === 'absent_unexcused').length;
  const lateCount = items.filter(i => i.status === 'late').length;
  const earlyCount = items.filter(i => i.status === 'early_leave').length;

  const attendanceHistory = StorageService.getAttendance().filter(r => r.classId === classId);

  return (
    <div className="space-y-6 pb-20">
      <Breadcrumb items={[{ label: 'Điểm danh lớp học' }]} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-[#0D2240] border border-[#00D9FF]/50 cyber-clip-sm flex items-center justify-center text-[#00D9FF] shadow-[0_0_16px_rgba(0,217,255,0.2)]">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
              Sổ Điểm Danh Lớp Học
            </h1>
            <p className="text-xs text-[#A9BCD5] mt-1">
              Giao diện tối ưu thao tác một chạm trên điện thoại &amp; máy tính bảng
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <CyberButton
            type="button"
            variant={viewTab === 'check' ? 'primary' : 'outline'}
            size="sm"
            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
            onClick={() => setViewTab('check')}
          >
            Điểm danh hôm nay
          </CyberButton>
          <CyberButton
            type="button"
            variant={viewTab === 'history' ? 'primary' : 'outline'}
            size="sm"
            icon={<History className="w-3.5 h-3.5" />}
            onClick={() => setViewTab('history')}
          >
            Lịch sử điểm danh ({attendanceHistory.length})
          </CyberButton>
        </div>
      </div>

      {viewTab === 'check' ? (
        <>
          {/* Controls Bar */}
          <CyberPanel padding="sm" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-cyber uppercase tracking-wider text-[#A9BCD5] mb-1.5">
                Chọn lớp học
              </label>
              <select
                value={classId}
                onChange={e => {
                  const nextClassId = e.target.value;
                  if (isDirty) {
                    setPendingConfirm({
                      title: 'Chuyển lớp học',
                      message: 'Bạn có thay đổi chưa lưu. Bạn có muốn chuyển sang lớp khác không?',
                      confirmText: 'Chuyển lớp',
                      isDestructive: false,
                      action: () => setClassId(nextClassId)
                    });
                    return;
                  }
                  setClassId(nextClassId);
                }}
                className="w-full text-xs font-medium bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none"
              >
                {classes.map(c => (
                  <option key={c.id} value={c.id} className="bg-[#0D2240] text-[#F4F7FF]">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-cyber uppercase tracking-wider text-[#A9BCD5] mb-1.5">
                Ngày điểm danh
              </label>
              <input
                type="date"
                value={date}
                onChange={e => {
                  const nextDate = e.target.value;
                  if (isDirty) {
                    setPendingConfirm({
                      title: 'Đổi ngày điểm danh',
                      message: 'Bạn có thay đổi chưa lưu. Bạn có muốn đổi sang ngày khác không?',
                      confirmText: 'Đổi ngày',
                      isDestructive: false,
                      action: () => setDate(nextDate)
                    });
                    return;
                  }
                  setDate(nextDate);
                }}
                className="w-full text-xs font-medium bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-cyber uppercase tracking-wider text-[#A9BCD5] mb-1.5">
                Tiết / Buổi học
              </label>
              <select
                value={period}
                onChange={e => setPeriod(e.target.value)}
                className="w-full text-xs font-medium bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none"
              >
                <option value="Buổi sáng (Tiết 1 - 4)" className="bg-[#0D2240] text-[#F4F7FF]">
                  Buổi sáng (Tiết 1 - 4)
                </option>
                <option value="Buổi chiều (Tiết 5 - 8)" className="bg-[#0D2240] text-[#F4F7FF]">
                  Buổi chiều (Tiết 5 - 8)
                </option>
                <option value="Tiết 1 - Chào cờ" className="bg-[#0D2240] text-[#F4F7FF]">
                  Tiết 1 - Chào cờ
                </option>
                <option value="Tiết 2 - Toán học" className="bg-[#0D2240] text-[#F4F7FF]">
                  Tiết 2 - Toán học
                </option>
              </select>
            </div>
          </CyberPanel>

          {/* KPI Mini-Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-center">
            <div className="bg-[#102746] p-3 border border-[#245078]">
              <span className="text-[10px] text-[#A9BCD5] font-cyber tracking-wider block">SĨ SỐ</span>
              <span className="text-lg font-cyber font-bold text-[#F4F7FF] tabular-nums">{total}</span>
            </div>
            <div className="bg-[#18D9A0]/10 border border-[#18D9A0]/40 p-3">
              <span className="text-[10px] text-[#18D9A0] font-cyber tracking-wider block">CÓ MẶT</span>
              <span className="text-lg font-cyber font-bold text-[#18D9A0] tabular-nums">{presentCount}</span>
            </div>
            <div className="bg-[#F5E900]/10 border border-[#F5E900]/40 p-3">
              <span className="text-[10px] text-[#F5E900] font-cyber tracking-wider block">ĐI TRỄ</span>
              <span className="text-lg font-cyber font-bold text-[#F5E900] tabular-nums">{lateCount}</span>
            </div>
            <div className="bg-[#00D9FF]/10 border border-[#00D9FF]/40 p-3">
              <span className="text-[10px] text-[#00D9FF] font-cyber tracking-wider block">VẮNG CÓ PHÉP</span>
              <span className="text-lg font-cyber font-bold text-[#00D9FF] tabular-nums">{absentExcused}</span>
            </div>
            <div className="bg-[#FF4D9D]/10 border border-[#FF4D9D]/40 p-3">
              <span className="text-[10px] text-[#FF4D9D] font-cyber tracking-wider block">KHÔNG PHÉP</span>
              <span className="text-lg font-cyber font-bold text-[#FF4D9D] tabular-nums">{absentUnexcused}</span>
            </div>
            <div className="bg-[#A45CFF]/15 border border-[#A45CFF]/40 p-3">
              <span className="text-[10px] text-[#C79BFF] font-cyber tracking-wider block">VỀ SỚM</span>
              <span className="text-lg font-cyber font-bold text-[#C79BFF] tabular-nums">{earlyCount}</span>
            </div>
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CyberButton
              type="button"
              variant="green"
              size="md"
              icon={<CheckCircle2 className="w-4 h-4" />}
              onClick={handleMarkAllPresent}
            >
              Đánh Dấu Tất Cả Có Mặt
            </CyberButton>

            {isDirty && (
              <span className="text-xs text-[#F5E900] font-tech font-medium animate-pulse">
                * Có thay đổi chưa lưu
              </span>
            )}
          </div>

          {/* Student Attendance List */}
          <CyberPanel padding="none" className="divide-y divide-[#245078]/60 overflow-hidden">
            {items.map((item, idx) => (
              <div
                key={item.studentId}
                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#16365B]/50 transition-colors"
              >
                {/* Student Info */}
                <div className="flex items-center gap-3 min-w-[200px]">
                  <span className="text-xs font-mono text-[#00D9FF] font-bold w-6">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-[#F4F7FF]">{item.studentName}</h4>
                    <span className="text-xs text-[#A9BCD5] font-mono">{item.studentCode}</span>
                  </div>
                </div>

                {/* Touch Status Selector (44px min touch target compliant) */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    {
                      key: 'present',
                      label: 'Có mặt',
                      activeColor: 'bg-[#18D9A0] text-[#06152E] border-[#18D9A0]'
                    },
                    {
                      key: 'late',
                      label: 'Đi trễ',
                      activeColor: 'bg-[#F5E900] text-[#06152E] border-[#F5E900]'
                    },
                    {
                      key: 'absent_excused',
                      label: 'Vắng phép',
                      activeColor: 'bg-[#00D9FF] text-[#06152E] border-[#00D9FF]'
                    },
                    {
                      key: 'absent_unexcused',
                      label: 'Không phép',
                      activeColor: 'bg-[#FF4D9D] text-white border-[#FF4D9D]'
                    },
                    {
                      key: 'early_leave',
                      label: 'Về sớm',
                      activeColor: 'bg-[#A45CFF] text-white border-[#A45CFF]'
                    }
                  ].map(statusBtn => {
                    const isSelected = item.status === statusBtn.key;
                    return (
                      <button
                        key={statusBtn.key}
                        type="button"
                        onClick={() => updateStudentStatus(item.studentId, statusBtn.key as any)}
                        className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? `${statusBtn.activeColor} font-bold shadow-[0_0_12px_rgba(0,217,255,0.2)]`
                            : 'bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#F4F7FF] border-[#245078]'
                        }`}
                      >
                        {statusBtn.label}
                      </button>
                    );
                  })}
                </div>

                {/* Note input if absent or late */}
                {item.status !== 'present' && (
                  <div className="w-full md:w-64 mt-2 md:mt-0">
                    <input
                      type="text"
                      value={item.reason || ''}
                      onChange={e => updateStudentNote(item.studentId, e.target.value)}
                      placeholder="Ghi lý do / giờ vào..."
                      className="w-full px-3 py-2 text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] rounded-sm outline-none"
                    />
                  </div>
                )}
              </div>
            ))}
          </CyberPanel>

          {/* Sticky Bottom Save Bar */}
          <div className="sticky bottom-4 z-20 bg-[#0A2042]/95 backdrop-blur-xs border border-[#00D9FF]/50 text-[#F4F7FF] p-4 shadow-[0_0_24px_rgba(0,217,255,0.18)] flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="text-xs font-cyber font-bold text-[#F4F7FF]">
                Điểm danh lớp {classes.find(c => c.id === classId)?.name.split(' - ')[0]}
              </p>
              <p className="text-[11px] text-[#A9BCD5] mt-0.5 tabular-nums">
                Có mặt: <span className="text-[#18D9A0] font-semibold">{presentCount}</span> / {total} · Đi trễ:{' '}
                <span className="text-[#F5E900] font-semibold">{lateCount}</span> · Vắng:{' '}
                <span className="text-[#FF4D9D] font-semibold">{absentExcused + absentUnexcused}</span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <CyberButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (isDirty) {
                    setPendingConfirm({
                      title: 'Hủy bỏ thay đổi',
                      message: 'Hủy bỏ toàn bộ thay đổi điểm danh chưa lưu?',
                      confirmText: 'Hủy thay đổi',
                      isDestructive: true,
                      action: () => {
                        setIsDirty(false);
                        navigate(-1);
                      }
                    });
                  } else {
                    navigate(-1);
                  }
                }}
              >
                Hủy bỏ
              </CyberButton>
              <CyberButton
                type="button"
                variant="primary"
                size="md"
                icon={<Save className="w-4 h-4" />}
                onClick={handleSave}
              >
                Lưu Sổ Điểm Danh
              </CyberButton>
            </div>
          </div>
        </>
      ) : (
        /* History View */
        <CyberPanel padding="md">
          <h3 className="font-cyber font-bold text-[#F4F7FF] text-base mb-4">Lịch Sử Điểm Danh</h3>
          {attendanceHistory.length === 0 ? (
            <p className="text-xs text-[#A9BCD5] py-8 text-center">Chưa có bản ghi điểm danh nào</p>
          ) : (
            <div className="divide-y divide-[#245078]/60">
              {attendanceHistory.map(rec => {
                const recPresent = rec.items.filter(i => i.status === 'present').length;
                const recLate = rec.items.filter(i => i.status === 'late').length;
                const recAbsent = rec.items.filter(i => i.status.startsWith('absent')).length;

                return (
                  <div key={rec.id} className="py-4 flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#00D9FF]" />
                        <span className="font-bold text-[#F4F7FF] text-sm font-mono">{rec.date}</span>
                        <span className="text-xs text-[#A9BCD5]">· {rec.period}</span>
                      </div>
                      <div className="flex items-center gap-4 text-xs mt-1.5">
                        <span className="text-[#18D9A0] font-semibold">Có mặt: {recPresent}</span>
                        <span className="text-[#F5E900] font-semibold">Đi trễ: {recLate}</span>
                        <span className="text-[#FF4D9D] font-semibold">Vắng: {recAbsent}</span>
                      </div>
                    </div>

                    <CyberButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setDate(rec.date);
                        setViewTab('check');
                      }}
                    >
                      Xem &amp; Sửa lại
                    </CyberButton>
                  </div>
                );
              })}
            </div>
          )}
        </CyberPanel>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingConfirm)}
        onClose={() => setPendingConfirm(null)}
        onConfirm={() => pendingConfirm?.action()}
        title={pendingConfirm?.title || ''}
        message={pendingConfirm?.message || ''}
        confirmText={pendingConfirm?.confirmText || 'Xác nhận'}
        isDestructive={pendingConfirm?.isDestructive ?? false}
      />
    </div>
  );
};
