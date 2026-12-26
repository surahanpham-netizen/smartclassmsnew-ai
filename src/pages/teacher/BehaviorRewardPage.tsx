import React, { useState } from 'react';
import { Award, ThumbsUp, ThumbsDown, Star, Users } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { BehaviorLog, StudentReward } from '../../types';
import { Modal } from '../../components/common/Modal';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { CyberPanel, CyberButton } from '../../components/cyber';

export const BehaviorRewardPage: React.FC = () => {
  const { currentClass } = useClass();
  const { success } = useToast();

  const [activeTab, setActiveTab] = useState<'rewards' | 'behavior'>('rewards');
  const [rewards, setRewards] = useState<StudentReward[]>(() => StorageService.getRewards());
  const [behaviorLogs] = useState<BehaviorLog[]>(() => StorageService.getBehavior());

  const allStudents = StorageService.getStudents();
  const classStudents = allStudents.filter(s =>
    currentClass ? s.classId === currentClass.id : true
  );

  // Award Modal
  const [isAwardModalOpen, setIsAwardModalOpen] = useState(false);
  const [studentId, setStudentId] = useState(classStudents[0]?.id || '');
  const [badgeTitle, setBadgeTitle] = useState('Ngôi Sao Tuần');
  const [badgeIcon, setBadgeIcon] = useState('⭐');
  const [category, setCategory] = useState<StudentReward['category']>('ngôi_sao_tuần');
  const [reason, setReason] = useState('');

  const handleAwardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = classStudents.find(s => s.id === studentId);
    if (!stu || !reason.trim()) return;

    const newReward: StudentReward = {
      id: `rw-${Date.now()}`,
      studentId: stu.id,
      studentName: stu.name,
      badgeTitle,
      badgeIcon,
      category,
      awardedAt: new Date().toISOString().split('T')[0],
      reason
    };

    const next = [newReward, ...rewards];
    setRewards(next);
    StorageService.setRewards(next);
    success(`Đã trao tặng huy hiệu "${badgeTitle}" cho học sinh ${stu.name}`);
    setIsAwardModalOpen(false);
    setReason('');
  };

  // Team Ranking Calculation (Tổ 1, 2, 3, 4)
  const teams = ['Tổ 1', 'Tổ 2', 'Tổ 3', 'Tổ 4'].map(teamName => {
    const teamStudents = classStudents.filter(s => s.team.includes(teamName));
    const teamStudentIds = teamStudents.map(s => s.id);
    const totalPoints = behaviorLogs
      .filter(b => teamStudentIds.includes(b.studentId))
      .reduce((acc, b) => acc + b.points, 0);

    const avgGpa = teamStudents.length > 0
      ? (teamStudents.reduce((acc, s) => acc + s.gpa, 0) / teamStudents.length).toFixed(1)
      : '0.0';

    return {
      name: teamName,
      membersCount: teamStudents.length,
      points: totalPoints + 100, // Baseline start 100
      avgGpa
    };
  }).sort((a, b) => b.points - a.points);

  return (
    <div className="space-y-6 animate-fadeIn">
      <Breadcrumb items={[{ label: 'Công cụ' }, { label: 'Thi đua & Khen thưởng' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F4F7FF] tracking-tight">Thi Đua, Khen Thưởng & Rèn Luyện</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Biểu dương thành tích, vinh danh học sinh tiến bộ và xếp hạng thi đua các tổ
          </p>
        </div>

        <CyberButton
          variant="primary"
          size="md"
          icon={<Award className="w-4 h-4" />}
          onClick={() => setIsAwardModalOpen(true)}
        >
          Trao Tặng Huy Hiệu
        </CyberButton>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#245078] pb-3">
        <button
          onClick={() => setActiveTab('rewards')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
            activeTab === 'rewards'
              ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_12px_rgba(0,217,255,0.28)]'
              : 'bg-[#0D2240] text-[#A9BCD5] border border-[#245078] hover:text-[#F4F7FF] hover:bg-[#16365B]'
          }`}
        >
          Thi đua các tổ & Huy hiệu
        </button>
        <button
          onClick={() => setActiveTab('behavior')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
            activeTab === 'behavior'
              ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_12px_rgba(0,217,255,0.28)]'
              : 'bg-[#0D2240] text-[#A9BCD5] border border-[#245078] hover:text-[#F4F7FF] hover:bg-[#16365B]'
          }`}
        >
          Nhật ký rèn luyện ({behaviorLogs.length})
        </button>
      </div>

      {activeTab === 'rewards' ? (
        <div className="space-y-6">
          {/* Team Leaderboard */}
          <div>
            <h3 className="text-sm font-black text-[#F4F7FF] mb-3 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#00D9FF]" />
              <span>Bảng Xếp Hạng Thi Đua Tổ Trong Tuần</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {teams.map((t, idx) => (
                <CyberPanel
                  key={t.name}
                  surface="card"
                  padding="md"
                  className={`relative overflow-hidden ${
                    idx === 0 ? 'border-[#F5E900]/60 shadow-[0_0_16px_rgba(245,233,0,0.14)]' : ''
                  }`}
                >
                  {idx === 0 && (
                    <div className="absolute top-0 right-0 bg-[#F5E900] text-[#06152E] text-[10px] font-black px-3 py-0.5 rounded-bl-xl uppercase">
                      Top 1 Tuần
                    </div>
                  )}
                  <span className="text-xs font-bold text-[#00D9FF] font-mono block uppercase">Hạng #{idx + 1}</span>
                  <h4 className="text-lg font-black text-[#F4F7FF] mt-1">{t.name}</h4>
                  <div className="mt-3 flex items-baseline justify-between text-xs border-t border-[#245078] pt-3">
                    <span className="text-[#A9BCD5]">Điểm thi đua:</span>
                    <span className="text-base font-black text-[#18D9A0] font-mono tabular-nums">
                      {t.points} điểm
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between text-xs">
                    <span className="text-[#A9BCD5]">GPA trung bình:</span>
                    <span className="font-bold text-[#F4F7FF] font-mono tabular-nums">
                      {t.avgGpa}đ
                    </span>
                  </div>
                </CyberPanel>
              ))}
            </div>
          </div>

          {/* Badges Wall */}
          <div>
            <h3 className="text-sm font-black text-[#F4F7FF] mb-3 flex items-center gap-2">
              <Star className="w-4 h-4 text-[#F5E900] fill-[#F5E900]" />
              <span>Gương Mặt Tiêu Biểu & Huy Hiệu Đã Trao</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {rewards.map(rw => (
                <CyberPanel
                  key={rw.id}
                  surface="panel"
                  padding="md"
                  hoverable
                  className="flex items-start gap-4"
                >
                  <span className="text-3xl p-2.5 bg-[#F5E900]/10 border border-[#F5E900]/30 rounded-2xl shrink-0">
                    {rw.badgeIcon}
                  </span>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black text-[#F5E900] uppercase tracking-wider block">
                      {rw.badgeTitle}
                    </span>
                    <h4 className="text-sm font-bold text-[#F4F7FF] mt-0.5 truncate">{rw.studentName}</h4>
                    <p className="text-xs text-[#A9BCD5] mt-1 leading-snug">{rw.reason}</p>
                    <span className="text-[10px] text-[#A9BCD5]/80 font-mono block mt-2">
                      Ngày trao: {rw.awardedAt}
                    </span>
                  </div>
                </CyberPanel>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Behavior Log Tab */
        <CyberPanel surface="panel" padding="none" className="divide-y divide-[#245078]/70 overflow-hidden">
          {behaviorLogs.map(log => (
            <div key={log.id} className="p-4 hover:bg-[#16365B]/40 transition-colors flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2 rounded-xl mt-0.5 shrink-0 border ${
                    log.type === 'positive'
                      ? 'bg-[#18D9A0]/15 text-[#18D9A0] border-[#18D9A0]/40'
                      : 'bg-[#FF4D9D]/15 text-[#FF7AB8] border-[#FF4D9D]/40'
                  }`}
                >
                  {log.type === 'positive' ? (
                    <ThumbsUp className="w-4 h-4" />
                  ) : (
                    <ThumbsDown className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#F4F7FF]">
                    {log.studentName} - <span className="font-normal text-[#A9BCD5]">{log.category}</span>
                  </h4>
                  <p className="text-xs text-[#A9BCD5] mt-0.5">{log.description}</p>
                  <span className="text-[10px] text-[#A9BCD5]/75 font-mono block mt-1.5">
                    Ngày {log.date} · Ghi nhận bởi {log.recordedBy}
                  </span>
                </div>
              </div>

              <span
                className={`text-sm font-black font-mono tabular-nums px-2.5 py-0.5 rounded-lg border shrink-0 ${
                  log.points > 0
                    ? 'bg-[#18D9A0]/15 text-[#18D9A0] border-[#18D9A0]/40'
                    : 'bg-[#FF4D9D]/15 text-[#FF7AB8] border-[#FF4D9D]/40'
                }`}
              >
                {log.points > 0 ? `+${log.points}` : log.points}đ
              </span>
            </div>
          ))}
        </CyberPanel>
      )}

      {/* Award Badge Modal */}
      <Modal
        isOpen={isAwardModalOpen}
        onClose={() => setIsAwardModalOpen(false)}
        title="Trao Tặng Huy Hiệu Vinh Danh"
        maxWidth="md"
      >
        <form onSubmit={handleAwardSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Chọn học sinh *</label>
            <select
              value={studentId}
              onChange={e => setStudentId(e.target.value)}
              className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
            >
              {classStudents.map(s => (
                <option key={s.id} value={s.id} className="bg-[#081A35]">
                  {s.name} ({s.studentCode} - {s.team})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Huy hiệu</label>
              <select
                value={badgeTitle}
                onChange={e => {
                  setBadgeTitle(e.target.value);
                  if (e.target.value === 'Ngôi Sao Tuần') setBadgeIcon('⭐');
                  if (e.target.value === 'Chiến Binh Chăm Chỉ') setBadgeIcon('🏆');
                  if (e.target.value === 'Bậc Thầy Chuyên Cần') setBadgeIcon('🎯');
                  if (e.target.value === 'Trái Tim Nhân Ái') setBadgeIcon('❤️');
                }}
                className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
              >
                <option value="Ngôi Sao Tuần" className="bg-[#081A35]">⭐ Ngôi Sao Tuần</option>
                <option value="Chiến Binh Chăm Chỉ" className="bg-[#081A35]">🏆 Chiến Binh Chăm Chỉ</option>
                <option value="Bậc Thầy Chuyên Cần" className="bg-[#081A35]">🎯 Bậc Thầy Chuyên Cần</option>
                <option value="Trái Tim Nhân Ái" className="bg-[#081A35]">❤️ Trái Tim Nhân Ái (Giúp bạn)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Phân loại</label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value as any)}
                className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
              >
                <option value="ngôi_sao_tuần" className="bg-[#081A35]">Ngôi sao tuần</option>
                <option value="chăm_chỉ" className="bg-[#081A35]">Chăm chỉ</option>
                <option value="tiến_bộ" className="bg-[#081A35]">Tiến bộ</option>
                <option value="chuyên_cần" className="bg-[#081A35]">Chuyên cần</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Lý do tuyên dương *</label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="VD: Đạt 3 bài kiểm tra điểm 10 liên tiếp và tận tình hướng dẫn các bạn cùng tổ..."
              className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] placeholder-[#A9BCD5]/60 rounded-xl p-3 outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#245078]">
            <CyberButton variant="outline" size="sm" type="button" onClick={() => setIsAwardModalOpen(false)}>
              Hủy
            </CyberButton>
            <CyberButton variant="primary" size="sm" type="submit">
              Trao Tặng Huy Hiệu
            </CyberButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
