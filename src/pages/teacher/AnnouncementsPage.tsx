import React, { useState } from 'react';
import { Plus, Send } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { ClassroomAnnouncement } from '../../types';
import { Modal } from '../../components/common/Modal';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { CyberPanel, CyberButton } from '../../components/cyber';

export const AnnouncementsPage: React.FC = () => {
  const { classes, currentClass } = useClass();
  const { success } = useToast();

  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>(() =>
    StorageService.getAnnouncements()
  );
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [classId, setClassId] = useState(currentClass?.id || 'class-6a1');
  const [priority, setPriority] = useState<ClassroomAnnouncement['priority']>('normal');
  const [targetAudience, setTargetAudience] = useState<ClassroomAnnouncement['targetAudience']>('all');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    const targetClass = classes.find(c => c.id === classId);
    const className = targetClass ? targetClass.name.split(' - ')[0] : 'Toàn trường';

    const newAnn: ClassroomAnnouncement = {
      id: `ann-${Date.now()}`,
      classId,
      className,
      title,
      content,
      priority,
      targetAudience,
      senderName: 'Cô Trần Thị Mai Phương',
      senderRole: 'Giáo viên chủ nhiệm',
      createdAt: new Date().toISOString(),
      readCount: 0
    };

    const next = [newAnn, ...announcements];
    setAnnouncements(next);
    StorageService.setAnnouncements(next);

    // Also add to notifications for parents & students
    const notifs = StorageService.getNotifications();
    StorageService.setNotifications([
      {
        id: `notif-${Date.now()}`,
        userId: 'all',
        title: `Thông báo mới: ${title}`,
        message: content.substring(0, 80) + '...',
        link: '/parent/announcements',
        type: 'announcement',
        read: false,
        createdAt: 'Vừa xong'
      },
      ...notifs
    ]);

    success(`Đã gửi thông báo đến lớp ${className}`);
    setIsModalOpen(false);
    setTitle('');
    setContent('');
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <Breadcrumb items={[{ label: 'Liên lạc' }, { label: 'Thông báo lớp học' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F4F7FF] tracking-tight">Kênh Thông Báo & Liên Lạc</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Gửi thông báo học tập, lịch kiểm tra và tin tức quan trọng tới học sinh và phụ huynh
          </p>
        </div>

        <CyberButton
          variant="primary"
          size="md"
          icon={<Plus className="w-4 h-4 stroke-[2.5]" />}
          onClick={() => setIsModalOpen(true)}
        >
          Gửi Thông Báo Mới
        </CyberButton>
      </div>

      <div className="space-y-4">
        {announcements.map(ann => (
          <CyberPanel
            key={ann.id}
            surface="panel"
            padding="md"
            className={`space-y-3 ${
              ann.priority === 'urgent'
                ? 'border-[#FF4D9D]/60 shadow-[0_0_16px_rgba(255,77,157,0.12)]'
                : ann.priority === 'important'
                ? 'border-[#F5E900]/50'
                : ''
            }`}
          >
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-[10px] font-black px-2.5 py-0.5 rounded uppercase border ${
                    ann.priority === 'urgent'
                      ? 'bg-[#FF4D9D]/15 text-[#FF7AB8] border-[#FF4D9D]/40'
                      : ann.priority === 'important'
                      ? 'bg-[#F5E900]/15 text-[#F5E900] border-[#F5E900]/40'
                      : 'bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]/40'
                  }`}
                >
                  {ann.priority === 'urgent'
                    ? 'Khẩn'
                    : ann.priority === 'important'
                    ? 'Quan trọng'
                    : 'Thông thường'}
                </span>
                <span className="text-xs font-bold text-[#F4F7FF]">Lớp: {ann.className}</span>
                <span className="text-[#245078]">·</span>
                <span className="text-xs text-[#A9BCD5]">
                  Đối tượng:{' '}
                  {ann.targetAudience === 'all'
                    ? 'Cả phụ huynh & học sinh'
                    : ann.targetAudience === 'parents'
                    ? 'Chỉ phụ huynh'
                    : 'Chỉ học sinh'}
                </span>
              </div>

              <span className="text-[11px] text-[#A9BCD5]/80 font-mono">
                {ann.createdAt.split('T')[0]}
              </span>
            </div>

            <h3 className="text-base font-bold text-[#F4F7FF] leading-snug">{ann.title}</h3>
            <p className="text-xs text-[#A9BCD5] leading-relaxed bg-[#102746] p-3.5 rounded-xl border border-[#245078]">
              {ann.content}
            </p>

            <div className="flex items-center justify-between pt-2.5 border-t border-[#245078]/70 text-xs text-[#A9BCD5] flex-wrap gap-2">
              <span>
                Người gửi: <strong className="text-[#F4F7FF]">{ann.senderName}</strong> ({ann.senderRole})
              </span>
              <span className="font-mono text-[#00D9FF] tabular-nums">{ann.readCount || 26} người đã xem</span>
            </div>
          </CyberPanel>
        ))}
      </div>

      {/* Compose Announcement Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Soạn Thông Báo Lớp Học" maxWidth="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Tiêu đề thông báo *</label>
            <input
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="VD: Kế hoạch học tập tuần 28 và lịch thi giữa học kỳ II"
              className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] placeholder-[#A9BCD5]/60 rounded-xl p-2.5 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Gửi tới lớp</label>
              <select
                value={classId}
                onChange={e => setClassId(e.target.value)}
                className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
              >
                <option value="all" className="bg-[#081A35]">Toàn trường</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id} className="bg-[#081A35]">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Mức ưu tiên</label>
              <select
                value={priority}
                onChange={e => setPriority(e.target.value as any)}
                className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
              >
                <option value="normal" className="bg-[#081A35]">Thông thường</option>
                <option value="important" className="bg-[#081A35]">Quan trọng</option>
                <option value="urgent" className="bg-[#081A35]">Khẩn cấp</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Đối tượng nhận</label>
              <select
                value={targetAudience}
                onChange={e => setTargetAudience(e.target.value as any)}
                className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
              >
                <option value="all" className="bg-[#081A35]">Học sinh & Phụ huynh</option>
                <option value="parents" className="bg-[#081A35]">Chỉ Phụ huynh</option>
                <option value="students" className="bg-[#081A35]">Chỉ Học sinh</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Nội dung chi tiết *</label>
            <textarea
              rows={5}
              required
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder="Nhập nội dung đầy đủ của thông báo..."
              className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] placeholder-[#A9BCD5]/60 rounded-xl p-3 outline-none leading-relaxed"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#245078]">
            <CyberButton variant="outline" size="sm" type="button" onClick={() => setIsModalOpen(false)}>
              Hủy
            </CyberButton>
            <CyberButton variant="primary" size="sm" type="submit" icon={<Send className="w-3.5 h-3.5" />}>
              Gửi Thông Báo Ngay
            </CyberButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
