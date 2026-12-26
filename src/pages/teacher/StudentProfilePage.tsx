import React, { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Award,
  AlertTriangle,
  FileText,
  BarChart3,
  CheckCircle2,
  Clock,
  ArrowLeft,
  Plus,
  Sparkles,
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  UserCheck
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useToast } from '../../contexts/ToastContext';
import { AiService } from '../../services/aiService';
import { Breadcrumb, CyberButton, CyberPanel } from '../../components/cyber';
import { Modal } from '../../components/common/Modal';
import { Student, BehaviorLog, StudentReward } from '../../types';

export const StudentProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { success, info } = useToast();

  const students = StorageService.getStudents();
  const student = students.find(s => s.id === id) || students[0];

  const [activeTab, setActiveTab] = useState<
    'overview' | 'grades' | 'attendance' | 'assignments' | 'behavior' | 'rewards' | 'feedback' | 'alerts' | 'parent'
  >('overview');

  // Related data
  const grades = StorageService.getGrades().filter(g => g.studentId === student?.id);
  const submissions = StorageService.getSubmissions().filter(s => s.studentId === student?.id);
  const behaviors = StorageService.getBehavior().filter(b => b.studentId === student?.id);
  const rewards = StorageService.getRewards().filter(r => r.studentId === student?.id);
  const alerts = StorageService.getAlerts().filter(a => a.studentId === student?.id);

  // Behavior Modal state
  const [isBehaviorModalOpen, setIsBehaviorModalOpen] = useState(false);
  const [behaviorType, setBehaviorType] = useState<'positive' | 'negative'>('positive');
  const [behaviorCategory, setBehaviorCategory] = useState('Phát biểu');
  const [behaviorPoints, setBehaviorPoints] = useState(10);
  const [behaviorDesc, setBehaviorDesc] = useState('');

  // Comment Modal state
  const [isCommentModalOpen, setIsCommentModalOpen] = useState(false);
  const [commentText, setCommentText] = useState(student?.notes || '');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  // Message Parent Modal state
  const [isParentMsgOpen, setIsParentMsgOpen] = useState(false);
  const [parentMsgText, setParentMsgText] = useState('');

  if (!student) {
    return (
      <div className="text-center py-20">
        <p className="text-sm text-[#A9BCD5]">Không tìm thấy thông tin học sinh</p>
        <CyberButton onClick={() => navigate('/teacher/students')} className="mt-4 mx-auto">
          Quay lại danh sách
        </CyberButton>
      </div>
    );
  }

  const handleSaveBehavior = (e: React.FormEvent) => {
    e.preventDefault();
    if (!behaviorDesc.trim()) return;

    const newLog: BehaviorLog = {
      id: `bh-${Date.now()}`,
      studentId: student.id,
      studentName: student.name,
      classId: student.classId,
      type: behaviorType,
      category: behaviorCategory,
      points: behaviorType === 'positive' ? Math.abs(behaviorPoints) : -Math.abs(behaviorPoints),
      description: behaviorDesc,
      date: new Date().toISOString().split('T')[0],
      recordedBy: 'Cô Trần Thị Mai Phương'
    };

    const allBehavior = StorageService.getBehavior();
    StorageService.setBehavior([newLog, ...allBehavior]);
    success(`Đã ghi nhận điểm rèn luyện cho ${student.name}`);
    setIsBehaviorModalOpen(false);
    setBehaviorDesc('');
  };

  const handleGenerateAiComment = async () => {
    setIsGeneratingAi(true);
    try {
      const suggested = await AiService.suggestComment(
        student.name,
        student.gpa,
        student.attendanceRate,
        student.conduct
      );
      setCommentText(suggested);
      info('AI đã tạo bản thảo nhận xét học bạ gợi ý');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleSaveComment = () => {
    const updated = students.map(s =>
      s.id === student.id ? { ...s, notes: commentText } : s
    );
    StorageService.setStudents(updated);
    success('Đã lưu nhận xét học bạ thành công');
    setIsCommentModalOpen(false);
  };

  const handleSendParentMsg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentMsgText.trim()) return;

    const messages = StorageService.getParentMessages();
    const newMsg = {
      id: `msg-${Date.now()}`,
      parentId: 'usr-parent-1',
      parentName: student.parentName || 'Phụ huynh',
      teacherId: 'usr-teacher-1',
      teacherName: 'Cô Trần Thị Mai Phương',
      studentId: student.id,
      studentName: student.name,
      sender: 'teacher' as const,
      message: parentMsgText,
      timestamp: new Date().toISOString(),
      read: true
    };
    StorageService.setParentMessages([...messages, newMsg]);
    success(`Đã gửi tin nhắn đến phụ huynh em ${student.name}`);
    setIsParentMsgOpen(false);
    setParentMsgText('');
  };

  const tabs = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'grades', label: 'Điểm số' },
    { id: 'attendance', label: 'Chuyên cần' },
    { id: 'assignments', label: `Bài tập (${submissions.length})` },
    { id: 'behavior', label: `Hành vi (${behaviors.length})` },
    { id: 'rewards', label: `Huy hiệu (${rewards.length})` },
    { id: 'feedback', label: 'Nhận xét' },
    { id: 'alerts', label: `Cảnh báo (${alerts.length})` },
    { id: 'parent', label: 'Phụ huynh' }
  ];

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: 'Học sinh', path: '/teacher/students' },
          { label: `Lớp ${student.className}`, path: `/teacher/classes/${student.classId}` },
          { label: student.name }
        ]}
      />

      {/* 360 Header Profile Card */}
      <CyberPanel className="p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <img
              src={student.avatar}
              alt={student.name}
              className="w-20 h-20 rounded-xl object-cover border-2 border-[#00D9FF]/50 shadow-[0_0_16px_rgba(0,217,255,0.2)]"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono font-bold text-[#00D9FF] bg-[#00D9FF]/12 px-2 py-0.5 rounded-md border border-[#00D9FF]/35">
                  {student.studentCode}
                </span>
                <span className="text-xs font-bold text-[#F4F7FF] bg-[#102746] border border-[#245078] px-2 py-0.5 rounded-md">
                  Lớp {student.className} · {student.team}
                </span>
                <span className="text-xs font-bold text-[#18D9A0] bg-[#18D9A0]/12 border border-[#18D9A0]/35 px-2 py-0.5 rounded-md">
                  Đang học
                </span>
              </div>

              <h1 className="text-2xl font-bold text-[#F4F7FF] tracking-tight mt-1.5">
                {student.name}
              </h1>

              <div className="flex items-center gap-4 text-xs text-[#A9BCD5] mt-1 flex-wrap">
                <span>{student.gender}</span>
                <span>·</span>
                <span className="flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#00D9FF]" /> {student.dob}
                </span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#00D9FF]" /> {student.address || 'Hà Nội'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              onClick={() => setIsBehaviorModalOpen(true)}
              className="px-3.5 py-2 bg-[#18D9A0]/15 hover:bg-[#18D9A0]/25 text-[#18D9A0] border border-[#18D9A0]/40 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>Ghi Nhận Hành Vi</span>
            </button>

            <button
              onClick={() => setIsCommentModalOpen(true)}
              className="px-3.5 py-2 bg-[#00D9FF]/15 hover:bg-[#00D9FF]/25 text-[#00D9FF] border border-[#00D9FF]/40 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Thêm Nhận Xét</span>
            </button>

            <button
              onClick={() => setIsParentMsgOpen(true)}
              className="px-3.5 py-2 bg-[#A45CFF]/15 hover:bg-[#A45CFF]/25 text-[#C79BFF] border border-[#A45CFF]/40 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Nhắn Phụ Huynh</span>
            </button>
          </div>
        </div>

        {/* 360 KPIs Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6 pt-6 border-t border-[#245078] text-center">
          <div className="p-3 bg-[#102746] border border-[#245078] rounded-xl">
            <span className="text-[10px] text-[#A9BCD5] font-bold uppercase tracking-wider block">Điểm TB (GPA)</span>
            <span className="text-xl font-bold text-[#00D9FF] mt-0.5 block tabular-nums">{student.gpa}</span>
            <span className="text-[10px] text-[#A9BCD5]/80">Xếp hạng #{student.rank}</span>
          </div>

          <div className="p-3 bg-[#102746] border border-[#245078] rounded-xl">
            <span className="text-[10px] text-[#A9BCD5] font-bold uppercase tracking-wider block">Chuyên Cần</span>
            <span className="text-xl font-bold text-[#18D9A0] mt-0.5 block tabular-nums">{student.attendanceRate}%</span>
            <span className="text-[10px] text-[#A9BCD5]/80">Mức độ chuyên cần cao</span>
          </div>

          <div className="p-3 bg-[#102746] border border-[#245078] rounded-xl">
            <span className="text-[10px] text-[#A9BCD5] font-bold uppercase tracking-wider block">Hạnh Kiểm</span>
            <span className="text-xl font-bold text-[#F4F7FF] mt-0.5 block">{student.conduct}</span>
            <span className="text-[10px] text-[#A9BCD5]/80">Đạt chuẩn toàn diện</span>
          </div>

          <div className="p-3 bg-[#102746] border border-[#245078] rounded-xl">
            <span className="text-[10px] text-[#A9BCD5] font-bold uppercase tracking-wider block">Bài Tập Đã Nộp</span>
            <span className="text-xl font-bold text-[#C79BFF] mt-0.5 block tabular-nums">{submissions.length}</span>
            <span className="text-[10px] text-[#A9BCD5]/80">Hoàn thành 100%</span>
          </div>

          <div className="p-3 bg-[#102746] border border-[#245078] rounded-xl col-span-2 sm:col-span-1">
            <span className="text-[10px] text-[#A9BCD5] font-bold uppercase tracking-wider block">Huy Hiệu & Sao</span>
            <span className="text-xl font-bold text-[#F5E900] mt-0.5 block tabular-nums">{rewards.length} ⭐</span>
            <span className="text-[10px] text-[#A9BCD5]/80">Chiến binh tiến bộ</span>
          </div>
        </div>

        {/* Tab Headers */}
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

      {/* Tab Panels */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <CyberPanel className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-[#F4F7FF] text-sm">Nhận Xét Học Bạ Của Giáo Viên Chủ Nhiệm</h3>
                <button
                  onClick={() => setIsCommentModalOpen(true)}
                  className="text-xs font-semibold text-[#00D9FF] hover:text-[#65BFFF] cursor-pointer"
                >
                  Sửa nhận xét
                </button>
              </div>
              <p className="text-xs text-[#A9BCD5] leading-relaxed bg-[#081A35] p-4 rounded-xl border border-[#245078] italic">
                "{student.notes || 'Chưa có nhận xét nào.'}"
              </p>
            </CyberPanel>

            <CyberPanel className="p-5">
              <h3 className="font-bold text-[#F4F7FF] text-sm mb-3">Nhật Ký Hành Vi & Điểm Rèn Luyện Gần Đây</h3>
              {behaviors.length === 0 ? (
                <p className="text-xs text-[#A9BCD5] py-4 text-center">Chưa có bản ghi hành vi nào</p>
              ) : (
                <div className="space-y-2.5">
                  {behaviors.map(b => (
                    <div
                      key={b.id}
                      className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                        b.type === 'positive'
                          ? 'bg-[#18D9A0]/10 border-[#18D9A0]/35'
                          : 'bg-[#FF4D9D]/10 border-[#FF4D9D]/35'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {b.type === 'positive' ? (
                          <ThumbsUp className="w-4 h-4 text-[#18D9A0] shrink-0 mt-0.5" />
                        ) : (
                          <ThumbsDown className="w-4 h-4 text-[#FF4D9D] shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-bold text-[#F4F7FF]">{b.category}: {b.description}</p>
                          <span className="text-[10px] text-[#A9BCD5] font-mono mt-0.5 block">{b.date} · {b.recordedBy}</span>
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold text-xs shrink-0 ${
                          b.points > 0 ? 'text-[#18D9A0]' : 'text-[#FF4D9D]'
                        }`}
                      >
                        {b.points > 0 ? `+${b.points}` : b.points} điểm
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CyberPanel>
          </div>

          <div className="space-y-6">
            <CyberPanel className="p-5">
              <h3 className="font-bold text-[#F4F7FF] text-sm mb-4">Thông Tin Phụ Huynh Học Sinh</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-[11px] text-[#A9BCD5] block font-medium">Họ tên phụ huynh:</span>
                  <span className="font-bold text-[#F4F7FF] text-sm">{student.parentName || 'Nguyễn Văn Hùng'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-[#A9BCD5] block font-medium">Số điện thoại liên hệ:</span>
                  <span className="font-bold text-[#00D9FF] font-mono text-sm tabular-nums">{student.parentPhone || '0903 889 900'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-[#A9BCD5] block font-medium">Địa chỉ gia đình:</span>
                  <span className="text-[#F4F7FF]/90">{student.address || 'Phố Huế, Hai Bà Trưng, Hà Nội'}</span>
                </div>
              </div>

              <button
                onClick={() => setIsParentMsgOpen(true)}
                className="w-full mt-4 py-2.5 bg-[#A45CFF]/15 hover:bg-[#A45CFF]/25 text-[#C79BFF] border border-[#A45CFF]/40 font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" /> Gửi Tin Nhắn Phụ Huynh
              </button>
            </CyberPanel>
          </div>
        </div>
      )}

      {activeTab === 'grades' && (
        <CyberPanel className="p-5">
          <h3 className="font-bold text-[#F4F7FF] text-base mb-4">Bảng Điểm Chi Tiết</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#0A2042] border-b border-[#245078] text-[#A9BCD5] font-semibold uppercase text-[11px]">
                  <th className="py-3 px-4">Môn Học</th>
                  <th className="py-3 px-4">Điểm Thường Xuyên</th>
                  <th className="py-3 px-4">Giữa Kỳ (x2)</th>
                  <th className="py-3 px-4">Cuối Kỳ (x3)</th>
                  <th className="py-3 px-4">Điểm Trung Bình</th>
                  <th className="py-3 px-4">Ghi Chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#245078]/60">
                {grades.map(g => (
                  <tr key={g.id} className="hover:bg-[#16365B]/40">
                    <td className="py-3 px-4 font-bold text-[#F4F7FF]">{g.subject}</td>
                    <td className="py-3 px-4 font-mono font-medium text-[#A9BCD5] tabular-nums">
                      {g.regularGrades.join(' · ')}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[#F4F7FF] tabular-nums">{g.midtermGrade}</td>
                    <td className="py-3 px-4 font-mono font-bold text-[#F4F7FF] tabular-nums">{g.finalGrade}</td>
                    <td className="py-3 px-4 font-mono font-bold text-[#00D9FF] text-sm tabular-nums">{g.averageGrade}</td>
                    <td className="py-3 px-4 text-[#A9BCD5]">{g.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CyberPanel>
      )}

      {activeTab === 'behavior' && (
        <CyberPanel className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#F4F7FF] text-base">Toàn Bộ Lịch Sử Hành Vi</h3>
            <CyberButton size="sm" onClick={() => setIsBehaviorModalOpen(true)}>
              + Ghi nhận mới
            </CyberButton>
          </div>

          <div className="space-y-2.5">
            {behaviors.map(b => (
              <div
                key={b.id}
                className="p-3.5 bg-[#102746] rounded-xl border border-[#245078] flex items-center justify-between gap-4 text-xs"
              >
                <div>
                  <span className="font-bold text-[#F4F7FF] block text-sm">
                    {b.category}: {b.description}
                  </span>
                  <span className="text-[#A9BCD5] text-[11px] mt-0.5 block">
                    Ngày {b.date} · Ghi nhận bởi {b.recordedBy}
                  </span>
                </div>
                <span
                  className={`font-mono font-bold text-sm px-2.5 py-0.5 rounded-md border ${
                    b.points > 0
                      ? 'bg-[#18D9A0]/15 text-[#18D9A0] border-[#18D9A0]/35'
                      : 'bg-[#FF4D9D]/15 text-[#FF4D9D] border-[#FF4D9D]/35'
                  }`}
                >
                  {b.points > 0 ? `+${b.points}` : b.points} điểm
                </span>
              </div>
            ))}
          </div>
        </CyberPanel>
      )}

      {activeTab === 'rewards' && (
        <CyberPanel className="p-5">
          <h3 className="font-bold text-[#F4F7FF] text-base mb-4">Danh Hiệu & Huy Hiệu Đã Đạt</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {rewards.map(rw => (
              <div key={rw.id} className="p-4 bg-[#102746] border border-[#F5E900]/35 rounded-xl text-center">
                <span className="text-4xl block mb-2">{rw.badgeIcon}</span>
                <h4 className="font-bold text-[#F4F7FF] text-sm">{rw.badgeTitle}</h4>
                <p className="text-[11px] text-[#A9BCD5] mt-1">{rw.reason}</p>
                <span className="text-[10px] text-[#F5E900] font-mono block mt-2 font-semibold">
                  Trao ngày: {rw.awardedAt}
                </span>
              </div>
            ))}
          </div>
        </CyberPanel>
      )}

      {(activeTab === 'attendance' || activeTab === 'assignments' || activeTab === 'feedback' || activeTab === 'alerts' || activeTab === 'parent') && (
        <CyberPanel className="p-5">
          {activeTab === 'parent' ? (
            <div className="space-y-3 text-xs">
              <h3 className="font-bold text-[#F4F7FF] text-base">Thông Tin Liên Hệ Phụ Huynh</h3>
              <p className="text-[#A9BCD5]">Họ tên: <strong className="text-[#F4F7FF]">{student.parentName || 'Nguyễn Văn Hùng'}</strong></p>
              <p className="text-[#A9BCD5]">Điện thoại: <strong className="text-[#00D9FF] font-mono">{student.parentPhone || '0903 889 900'}</strong></p>
              <CyberButton size="sm" onClick={() => setIsParentMsgOpen(true)}>Gửi Tin Nhắn Phụ Huynh</CyberButton>
            </div>
          ) : activeTab === 'feedback' ? (
            <div className="space-y-3 text-xs">
              <h3 className="font-bold text-[#F4F7FF] text-base">Nhận Xét Học Bạ</h3>
              <p className="text-[#A9BCD5] bg-[#081A35] p-4 rounded-xl border border-[#245078] italic">"{student.notes || 'Chưa có nhận xét nào.'}"</p>
              <CyberButton size="sm" onClick={() => setIsCommentModalOpen(true)}>Chỉnh sửa nhận xét</CyberButton>
            </div>
          ) : (
            <div className="text-xs text-[#A9BCD5] space-y-2">
              <h3 className="font-bold text-[#F4F7FF] text-base">Tổng Hợp {tabs.find(t => t.id === activeTab)?.label}</h3>
              <p>Chuyên cần: <strong className="text-[#18D9A0]">{student.attendanceRate}%</strong> · Bài nộp: <strong className="text-[#00D9FF]">{submissions.length}</strong> · Cảnh báo: <strong className="text-[#F5E900]">{alerts.length}</strong></p>
            </div>
          )}
        </CyberPanel>
      )}

      {/* Modals */}
      <Modal
        isOpen={isBehaviorModalOpen}
        onClose={() => setIsBehaviorModalOpen(false)}
        title="Ghi Nhận Hành Vi & Rèn Luyện"
        maxWidth="md"
      >
        <form onSubmit={handleSaveBehavior} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setBehaviorType('positive');
                setBehaviorCategory('Phát biểu');
                setBehaviorPoints(10);
              }}
              className={`p-3 rounded-lg border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                behaviorType === 'positive'
                  ? 'border-[#18D9A0] bg-[#18D9A0]/15 text-[#18D9A0]'
                  : 'border-[#245078] bg-[#102746] text-[#A9BCD5]'
              }`}
            >
              <ThumbsUp className="w-4 h-4 text-[#18D9A0]" /> Tích cực (+điểm)
            </button>

            <button
              type="button"
              onClick={() => {
                setBehaviorType('negative');
                setBehaviorCategory('Nói chuyện');
                setBehaviorPoints(5);
              }}
              className={`p-3 rounded-lg border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                behaviorType === 'negative'
                  ? 'border-[#FF4D9D] bg-[#FF4D9D]/15 text-[#FF4D9D]'
                  : 'border-[#245078] bg-[#102746] text-[#A9BCD5]'
              }`}
            >
              <ThumbsDown className="w-4 h-4 text-[#FF4D9D]" /> Nhắc nhở (-điểm)
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">Loại hành vi</label>
            <select
              value={behaviorCategory}
              onChange={e => setBehaviorCategory(e.target.value)}
              className="w-full text-xs font-medium bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg p-2.5 outline-none focus:border-[#00D9FF]"
            >
              {behaviorType === 'positive' ? (
                <>
                  <option value="Phát biểu">Xung phong phát biểu xây dựng bài</option>
                  <option value="Giúp bạn">Tận tình giúp bạn học tập</option>
                  <option value="Làm tốt">Hoàn thành xuất sắc nhiệm vụ được giao</option>
                  <option value="Tiến bộ">Có tiến bộ vượt bậc so với tuần trước</option>
                </>
              ) : (
                <>
                  <option value="Nói chuyện">Nói chuyện riêng trong giờ học</option>
                  <option value="Quên bài">Quên sách vở hoặc bài tập về nhà</option>
                  <option value="Đi muộn">Đi học muộn không phép</option>
                  <option value="Mất tập trung">Làm việc riêng trong giờ</option>
                </>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">Chi tiết nội dung</label>
            <textarea
              rows={3}
              required
              value={behaviorDesc}
              onChange={e => setBehaviorDesc(e.target.value)}
              placeholder="VD: Chủ động lên bảng giải câu hỏi khó và giải thích lưu loát..."
              className="w-full text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg p-2.5 outline-none focus:border-[#00D9FF]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#245078]">
            <CyberButton type="button" variant="outline" size="sm" onClick={() => setIsBehaviorModalOpen(false)}>
              Hủy
            </CyberButton>
            <CyberButton type="submit" size="sm">
              Lưu Ghi Nhận
            </CyberButton>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isCommentModalOpen}
        onClose={() => setIsCommentModalOpen(false)}
        title="Nhận Xét Học Bạ Học Sinh"
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs text-[#A9BCD5]">
              Nhận xét về năng lực học tập, thái độ và khuyến nghị cho phụ huynh.
            </p>
            <button
              type="button"
              onClick={handleGenerateAiComment}
              disabled={isGeneratingAi}
              className="px-3 py-1.5 bg-[#00D9FF]/15 hover:bg-[#00D9FF]/25 text-[#00D9FF] border border-[#00D9FF]/40 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isGeneratingAi ? 'animate-spin' : ''}`} />
              <span>{isGeneratingAi ? 'AI đang viết...' : 'AI Gợi ý nhận xét'}</span>
            </button>
          </div>

          <textarea
            rows={5}
            value={commentText}
            onChange={e => setCommentText(e.target.value)}
            className="w-full text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg p-3 outline-none leading-relaxed focus:border-[#00D9FF]"
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-[#245078]">
            <CyberButton variant="outline" size="sm" onClick={() => setIsCommentModalOpen(false)}>
              Hủy
            </CyberButton>
            <CyberButton size="sm" onClick={handleSaveComment}>
              Lưu Vào Hồ Sơ
            </CyberButton>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isParentMsgOpen}
        onClose={() => setIsParentMsgOpen(false)}
        title={`Gửi Tin Nhắn Phụ Huynh Em ${student.name}`}
        maxWidth="md"
      >
        <form onSubmit={handleSendParentMsg} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#A9BCD5] mb-1">
              Người nhận: {student.parentName || 'Ông Nguyễn Văn Hùng'} ({student.parentPhone})
            </label>
            <textarea
              rows={4}
              required
              value={parentMsgText}
              onChange={e => setParentMsgText(e.target.value)}
              placeholder="Kính gửi quý phụ huynh, cô giáo muốn trao đổi về..."
              className="w-full text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg p-3 outline-none focus:border-[#00D9FF]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#245078]">
            <CyberButton type="button" variant="outline" size="sm" onClick={() => setIsParentMsgOpen(false)}>
              Hủy
            </CyberButton>
            <CyberButton type="submit" size="sm">
              Gửi Tin Nhắn Ngay
            </CyberButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
