import React, { useState } from 'react';
import {
  FileText,
  Download,
  Star,
  Plus,
  Search,
  Eye,
  Trash2
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useToast } from '../../contexts/ToastContext';
import { LearningResource } from '../../types';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { CyberPanel, CyberButton } from '../../components/cyber';

export const ResourcesPage: React.FC = () => {
  const { success, info } = useToast();
  const [resources, setResources] = useState<LearningResource[]>(() => StorageService.getResources());
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [previewResource, setPreviewResource] = useState<LearningResource | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Upload Modal
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [gradeLevel, setGradeLevel] = useState<number>(6);
  const [subject, setSubject] = useState('Toán học');
  const [chapter, setChapter] = useState('Chương 5: Phân số');
  const [lesson, setLesson] = useState('Bài 1: Khái niệm phân số');
  const [fileType, setFileType] = useState<LearningResource['fileType']>('pdf');

  const filtered = resources.filter(r => {
    const matchSearch = r.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.chapter.toLowerCase().includes(searchTerm.toLowerCase());
    const matchSub = selectedSubject === 'all' || r.subject === selectedSubject;
    return matchSearch && matchSub;
  });

  const toggleFavorite = (id: string) => {
    const updated = resources.map(r =>
      r.id === id ? { ...r, isFavorite: !r.isFavorite } : r
    );
    setResources(updated);
    StorageService.setResources(updated);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const newRes: LearningResource = {
      id: `res-${Date.now()}`,
      title,
      gradeLevel,
      subject,
      chapter,
      lesson,
      fileType,
      fileSize: '3.4 MB',
      url: '#',
      uploadedBy: 'Cô Trần Thị Mai Phương',
      uploadedAt: new Date().toISOString().split('T')[0],
      isFavorite: false
    };

    const next = [newRes, ...resources];
    setResources(next);
    StorageService.setResources(next);
    success(`Tải lên tài liệu "${title}" thành công!`);
    setIsUploadOpen(false);
    setTitle('');
  };

  const handleDeleteConfirm = () => {
    if (!deleteTargetId) return;
    const next = resources.filter(r => r.id !== deleteTargetId);
    setResources(next);
    StorageService.setResources(next);
    success('Đã xóa tài liệu');
    setDeleteTargetId(null);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <Breadcrumb items={[{ label: 'Công cụ' }, { label: 'Kho học liệu số' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F4F7FF] tracking-tight">Kho Học Liệu Số</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Lưu trữ giáo án điện tử, slide bài giảng, đề cương ôn tập và video bài giảng
          </p>
        </div>

        <CyberButton
          variant="primary"
          size="md"
          icon={<Plus className="w-4 h-4 stroke-[2.5]" />}
          onClick={() => setIsUploadOpen(true)}
        >
          Tải Lên Tài Liệu Mới
        </CyberButton>
      </div>

      {/* Search & Filter */}
      <CyberPanel surface="panel" padding="md" className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full sm:max-w-md">
          <Search className="w-4 h-4 text-[#A9BCD5] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên bài giảng, chương..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none"
          />
        </div>

        <select
          value={selectedSubject}
          onChange={e => setSelectedSubject(e.target.value)}
          className="text-xs font-bold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl px-3.5 py-2 text-[#F4F7FF] outline-none cursor-pointer w-full sm:w-auto"
        >
          <option value="all" className="bg-[#081A35]">Tất cả môn học</option>
          <option value="Toán học" className="bg-[#081A35]">Toán học</option>
          <option value="Khoa học" className="bg-[#081A35]">Khoa học Tự nhiên</option>
          <option value="Ngữ Văn" className="bg-[#081A35]">Ngữ Văn</option>
        </select>
      </CyberPanel>

      {/* Resources Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map(res => (
          <CyberPanel
            key={res.id}
            surface="panel"
            padding="md"
            hoverable
            className="flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-2.5">
                <span className="text-[10px] font-black text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/40 px-2.5 py-0.5 rounded uppercase">
                  {res.fileType.toUpperCase()} · Khối {res.gradeLevel}
                </span>

                <button
                  onClick={() => toggleFavorite(res.id)}
                  className="p-1 text-[#A9BCD5] hover:text-[#F5E900] transition-colors cursor-pointer"
                >
                  <Star className={`w-4 h-4 ${res.isFavorite ? 'text-[#F5E900] fill-[#F5E900]' : ''}`} />
                </button>
              </div>

              <h3 className="text-sm font-bold text-[#F4F7FF] line-clamp-2 mb-1.5 leading-snug">
                {res.title}
              </h3>
              <p className="text-xs text-[#A9BCD5] mb-3">
                {res.chapter} · {res.lesson}
              </p>
            </div>

            <div className="pt-3 border-t border-[#245078] flex items-center justify-between text-xs text-[#A9BCD5]">
              <span className="font-mono tabular-nums">{res.fileSize || '2.5 MB'}</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPreviewResource(res)}
                  className="p-1.5 hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#F4F7FF] rounded-lg transition-colors cursor-pointer"
                  title="Xem trước"
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  onClick={() => info(`Bắt đầu tải xuống file ${res.title}`)}
                  className="p-1.5 hover:bg-[#00D9FF]/15 text-[#00D9FF] rounded-lg transition-colors cursor-pointer"
                  title="Tải về"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setDeleteTargetId(res.id)}
                  className="p-1.5 hover:bg-[#FF4D9D]/15 text-[#FF7AB8] rounded-lg transition-colors cursor-pointer"
                  title="Xóa"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </CyberPanel>
        ))}
      </div>

      {/* Upload Modal */}
      <Modal isOpen={isUploadOpen} onClose={() => setIsUploadOpen(false)} title="Tải Lên Học Liệu Số" maxWidth="md">
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Tên tài liệu *</label>
            <input
              type="text"
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="VD: Slide bài giảng: Phép nhân chia phân số"
              className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] placeholder-[#A9BCD5]/60 rounded-xl p-2.5 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Môn học</label>
              <input
                type="text"
                value={subject}
                onChange={e => setSubject(e.target.value)}
                className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Khối lớp</label>
              <select
                value={gradeLevel}
                onChange={e => setGradeLevel(Number(e.target.value))}
                className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
              >
                {[6, 7, 8, 9].map(g => (
                  <option key={g} value={g} className="bg-[#081A35]">Khối {g}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Định dạng file</label>
              <select
                value={fileType}
                onChange={e => setFileType(e.target.value as any)}
                className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none cursor-pointer"
              >
                <option value="pptx" className="bg-[#081A35]">PowerPoint (.pptx)</option>
                <option value="pdf" className="bg-[#081A35]">Tài liệu PDF (.pdf)</option>
                <option value="docx" className="bg-[#081A35]">Word (.docx)</option>
                <option value="video" className="bg-[#081A35]">Video bài giảng (.mp4)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Chương</label>
              <input
                type="text"
                value={chapter}
                onChange={e => setChapter(e.target.value)}
                className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Bài học</label>
              <input
                type="text"
                value={lesson}
                onChange={e => setLesson(e.target.value)}
                className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] text-[#F4F7FF] rounded-xl p-2.5 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Chọn file đính kèm</label>
            <input
              type="file"
              className="text-xs text-[#A9BCD5] file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border file:border-[#245078] file:text-xs file:font-bold file:bg-[#081A35] file:text-[#00D9FF] hover:file:bg-[#16365B] cursor-pointer"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#245078]">
            <CyberButton variant="outline" size="sm" type="button" onClick={() => setIsUploadOpen(false)}>
              Hủy
            </CyberButton>
            <CyberButton variant="primary" size="sm" type="submit">
              Tải Lên Ngay
            </CyberButton>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      {previewResource && (
        <Modal
          isOpen={!!previewResource}
          onClose={() => setPreviewResource(null)}
          title={`Xem Trước: ${previewResource.title}`}
          maxWidth="2xl"
        >
          <div className="space-y-4">
            <div className="p-4 bg-[#102746] rounded-xl border border-[#245078] text-xs text-[#A9BCD5] space-y-1">
              <p><strong className="text-[#00D9FF]">Chương trình:</strong> Khối {previewResource.gradeLevel} - Môn {previewResource.subject}</p>
              <p><strong className="text-[#00D9FF]">Chuyên đề:</strong> {previewResource.chapter} · {previewResource.lesson}</p>
              <p><strong className="text-[#00D9FF]">Người tải lên:</strong> {previewResource.uploadedBy} ({previewResource.uploadedAt})</p>
            </div>

            <div className="h-64 bg-[#081A35] rounded-xl flex items-center justify-center text-center p-6 border border-[#245078] text-[#A9BCD5]">
              <div>
                <FileText className="w-12 h-12 mx-auto mb-2 text-[#00D9FF]" />
                <p className="text-sm font-bold text-[#F4F7FF]">Trình xem trước tài liệu ({previewResource.fileType.toUpperCase()})</p>
                <p className="text-xs text-[#A9BCD5] mt-1">Đã sẵn sàng tải xuống hoặc trình chiếu trực tiếp trên lớp</p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <CyberButton
                variant="primary"
                size="md"
                icon={<Download className="w-4 h-4" />}
                onClick={() => {
                  info(`Đang tải xuống: ${previewResource.title}`);
                  setPreviewResource(null);
                }}
              >
                Tải về máy
              </CyberButton>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deleteTargetId}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={handleDeleteConfirm}
        title="Xác nhận xóa tài liệu"
        message="Bạn có chắc chắn muốn xóa tài liệu học liệu số này khỏi kho?"
        confirmText="Xóa tài liệu"
        isDestructive
      />
    </div>
  );
};
