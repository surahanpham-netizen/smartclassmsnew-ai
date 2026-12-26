import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Plus,
  Search,
  Calendar,
  Sparkles,
  Edit2,
  Trash2,
  Copy,
  CheckCircle2,
  Clock,
  Archive,
  HelpCircle,
  AlertCircle,
  AlertTriangle,
  FileText,
  X,
  Eye,
  Link2,
  Unlink
} from 'lucide-react';
import { StorageService, isObjectiveQuestion, isEssayQuestion, isQuestionEligible, isOptionCorrect } from '../../services/storage';
import { AiService } from '../../services/aiService';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { LessonTopic, Question } from '../../types';
import { Breadcrumb, CyberButton, CyberPanel } from '../../components/cyber';
import { MathRenderer } from '../../components/common/MathRenderer';

export const LessonTopicsPage: React.FC = () => {
  const { classes, currentClass } = useClass();
  const { success, warning, error: toastError } = useToast();
  const navigate = useNavigate();

  // State
  const [topics, setTopics] = useState<LessonTopic[]>(() => StorageService.getLessonTopics());
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>('all');

  // Topic Questions Management Drawer / Modal
  const [selectedTopicForQuestions, setSelectedTopicForQuestions] = useState<LessonTopic | null>(null);
  const [isQuestionsListModalOpen, setIsQuestionsListModalOpen] = useState(false);
  const [isLinkBankModalOpen, setIsLinkBankModalOpen] = useState(false);
  const [bankSearchTerm, setBankSearchTerm] = useState('');
  const [bankTypeFilter, setBankTypeFilter] = useState<'all' | 'objective' | 'essay'>('all');
  const [aiTopicObjCount, setAiTopicObjCount] = useState<number>(3);
  const [aiTopicEssCount, setAiTopicEssCount] = useState<number>(1);
  const [isGeneratingTopicAi, setIsGeneratingTopicAi] = useState(false);

  // Modal State for Create / Edit Topic
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [deletingTopic, setDeletingTopic] = useState<LessonTopic | null>(null);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);

  // Form Fields
  const [formClassId, setFormClassId] = useState<string>('class-6a1');
  const [formSubject, setFormSubject] = useState<string>('Toán học');
  const [formSessionDate, setFormSessionDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [formPeriod, setFormPeriod] = useState<string>('Tiết 1-2, Buổi sáng');
  const [formTitle, setFormTitle] = useState<string>('');
  const [formContent, setFormContent] = useState<string>('');
  const [formStatus, setFormStatus] = useState<'draft' | 'ready' | 'archived'>('ready');
  const [formErrors, setFormErrors] = useState<{ title?: string; content?: string }>({});

  // Quick Question Create inside Topic Modal
  const [isQuickQuestionModalOpen, setIsQuickQuestionModalOpen] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickType, setQuickType] = useState<'single_choice' | 'essay'>('single_choice');
  const [quickOptions, setQuickOptions] = useState(['', '', '', '']);
  const [quickCorrectAnswer, setQuickCorrectAnswer] = useState('0');
  const [quickDifficulty, setQuickDifficulty] = useState<'Dễ' | 'Trung bình' | 'Khó'>('Dễ');

  // Subjects available
  const availableSubjects = useMemo(() => StorageService.getSubjects(), []);

  // Filtered Topics
  const filteredTopics = useMemo(() => {
    return topics.filter(t => {
      const matchSearch =
        t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.content.toLowerCase().includes(searchTerm.toLowerCase());
      const matchClass = selectedClassId === 'all' || t.classId === selectedClassId;
      const matchSubject = selectedSubject === 'all' || t.subject.toLowerCase() === selectedSubject.toLowerCase();
      const matchStatus = selectedStatus === 'all' || t.status === selectedStatus;
      const matchYear = selectedAcademicYear === 'all' || (t.academicYear && t.academicYear.includes(selectedAcademicYear));
      return matchSearch && matchClass && matchSubject && matchStatus && matchYear;
    });
  }, [topics, searchTerm, selectedClassId, selectedSubject, selectedStatus, selectedAcademicYear]);

  // Topic questions calculation helper
  const getTopicQuestionStats = (topic: LessonTopic) => {
    const questions = StorageService.getQuestionsForTopic(topic.id, topic.subject);
    const eligibleQuestions = questions.filter(isQuestionEligible);
    const objectiveCount = eligibleQuestions.filter(q => isObjectiveQuestion(q.type)).length;
    const essayCount = eligibleQuestions.filter(q => isEssayQuestion(q.type)).length;
    return {
      total: eligibleQuestions.length,
      objective: objectiveCount,
      essay: essayCount
    };
  };

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingTopicId(null);
    setFormClassId(currentClass?.id || (classes[0]?.id || 'class-6a1'));
    setFormSubject('Toán học');
    setFormSessionDate(new Date().toISOString().split('T')[0]);
    setFormPeriod('Tiết 1-2, Buổi sáng');
    setFormTitle('');
    setFormContent('');
    setFormStatus('ready');
    setFormErrors({});
    setConfirmDuplicate(false);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (topic: LessonTopic) => {
    setEditingTopicId(topic.id);
    setFormClassId(topic.classId);
    setFormSubject(topic.subject);
    setFormSessionDate(topic.sessionDate || new Date().toISOString().split('T')[0]);
    setFormPeriod(topic.period || 'Tiết 1-2');
    setFormTitle(topic.title);
    setFormContent(topic.content);
    setFormStatus(topic.status);
    setFormErrors({});
    setConfirmDuplicate(false);
    setIsModalOpen(true);
  };

  // Duplicate Topic
  const handleDuplicateTopic = (topic: LessonTopic) => {
    const targetClass = classes.find(c => c.id === topic.classId);
    const newTopic = StorageService.addLessonTopic({
      classId: topic.classId,
      className: targetClass ? targetClass.name.split(' - ')[0] : topic.className,
      subject: topic.subject,
      academicYear: topic.academicYear || '2025 - 2026',
      title: `${topic.title} (Bản sao)`,
      content: topic.content,
      sessionDate: new Date().toISOString().split('T')[0],
      period: topic.period,
      status: 'draft',
      createdBy: 'Cô Trần Thị Mai Phương',
      questionIds: [...(topic.questionIds || [])]
    });
    setTopics(StorageService.getLessonTopics());
    success(`Đã nhân bản chủ đề thành công: "${newTopic.title}"`);
  };

  // Open Delete Confirmation Modal
  const handleDeleteTopic = (topic: LessonTopic) => {
    setDeletingTopic(topic);
  };

  // Linked assignments for the topic being deleted
  const linkedAssignmentsForDeletingTopic = useMemo(() => {
    if (!deletingTopic) return [];
    return StorageService.getAssignments().filter(
      a => a.topicId === deletingTopic.id || (Array.isArray(a.topicIds) && a.topicIds.includes(deletingTopic.id))
    );
  }, [deletingTopic]);

  // Confirm Delete Topic (supports force delete when topic is used in assignments)
  const handleConfirmDeleteTopic = (force = false) => {
    if (!deletingTopic) return;
    const res = StorageService.deleteLessonTopic(deletingTopic.id, { force });
    if (res.success) {
      setTopics(StorageService.getLessonTopics());
      if (editingTopicId === deletingTopic.id) {
        setIsModalOpen(false);
        setEditingTopicId(null);
      }
      if (selectedTopicForQuestions?.id === deletingTopic.id) {
        setIsQuestionsListModalOpen(false);
        setSelectedTopicForQuestions(null);
      }
      success(`Đã xóa chủ đề "${deletingTopic.title}" thành công!`);
      setDeletingTopic(null);
    } else {
      warning(res.message || 'Không thể xóa chủ đề đã được gắn với bài tập.');
    }
  };

  // Archive Topic instead of deleting when linked to assignments
  const handleArchiveDeletingTopic = () => {
    if (!deletingTopic) return;
    StorageService.updateLessonTopic(deletingTopic.id, { status: 'archived' });
    setTopics(StorageService.getLessonTopics());
    if (editingTopicId === deletingTopic.id) {
      setIsModalOpen(false);
      setEditingTopicId(null);
    }
    success(`Đã chuyển chủ đề "${deletingTopic.title}" sang trạng thái Lưu trữ!`);
    setDeletingTopic(null);
  };

  // Save Topic Form
  const handleSaveTopic = (e?: React.FormEvent, saveAsStatus?: 'draft' | 'ready') => {
    if (e) e.preventDefault();

    const statusToSave = saveAsStatus || formStatus;
    const errors: { title?: string; content?: string } = {};

    if (!formTitle.trim()) {
      errors.title = 'Vui lòng nhập Tên chủ đề bài học!';
    } else if (formTitle.trim().length > 200) {
      errors.title = 'Tên chủ đề không được vượt quá 200 ký tự!';
    }

    if (!formContent.trim()) {
      errors.content = 'Vui lòng nhập Nội dung chủ đề bài học!';
    } else if (formContent.length > 8000) {
      errors.content = 'Nội dung chủ đề không được vượt quá 8.000 ký tự!';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    // Check duplicate name warning for same class, subject, and session date
    const isDuplicate = topics.some(
      t =>
        t.id !== editingTopicId &&
        t.classId === formClassId &&
        t.subject.toLowerCase() === formSubject.toLowerCase() &&
        t.title.trim().toLowerCase() === formTitle.trim().toLowerCase() &&
        t.sessionDate === formSessionDate
    );

    if (isDuplicate && !confirmDuplicate) {
      setConfirmDuplicate(true);
      warning('Lớp học và buổi này đã có chủ đề trùng tên. Bấm "Lưu chủ đề" lần nữa để xác nhận vẫn lưu.');
      return;
    }
    setConfirmDuplicate(false);

    const targetClass = classes.find(c => c.id === formClassId);
    const className = targetClass ? targetClass.name.split(' - ')[0] : '6A1';

    if (editingTopicId) {
      StorageService.updateLessonTopic(editingTopicId, {
        classId: formClassId,
        className,
        subject: formSubject,
        title: formTitle.trim(),
        content: formContent.trim(),
        sessionDate: formSessionDate,
        period: formPeriod.trim(),
        status: statusToSave
      });
      success(`Đã cập nhật chủ đề "${formTitle}" thành công!`);
    } else {
      StorageService.addLessonTopic({
        classId: formClassId,
        className,
        subject: formSubject,
        academicYear: '2025 - 2026',
        title: formTitle.trim(),
        content: formContent.trim(),
        sessionDate: formSessionDate,
        period: formPeriod.trim(),
        status: statusToSave,
        createdBy: 'Cô Trần Thị Mai Phương',
        questionIds: []
      });
      success(`Đã tạo mới chủ đề "${formTitle}" thành công!`);
    }

    setTopics(StorageService.getLessonTopics());
    setIsModalOpen(false);
  };

  // Quick Question Add Handler
  const handleQuickQuestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) {
      toastError('Vui lòng nhập nội dung câu hỏi');
      return;
    }

    const newQ: Question = {
      id: `q-${Date.now()}`,
      subject: formSubject,
      gradeLevel: 6,
      topic: formTitle.trim() || 'Chủ đề bài học',
      topicId: editingTopicId || undefined,
      type: quickType,
      prompt: quickPrompt.trim(),
      options: quickType === 'single_choice' ? quickOptions.filter(Boolean) : undefined,
      correctAnswer: quickType === 'single_choice' ? quickCorrectAnswer : 'Hướng dẫn chấm bài tự luận',
      difficulty: quickDifficulty,
      tags: [formSubject, 'Chủ đề bài học']
    };

    const allQ = StorageService.getQuestions();
    StorageService.setQuestions([newQ, ...allQ]);

    // If editing a topic, link it
    if (editingTopicId) {
      const currentTopic = topics.find(t => t.id === editingTopicId);
      if (currentTopic) {
        const nextIds = [...(currentTopic.questionIds || []), newQ.id];
        StorageService.updateLessonTopic(editingTopicId, { questionIds: nextIds });
        setTopics(StorageService.getLessonTopics());
      }
    }

    success('Đã thêm câu hỏi vào ngân hàng và gắn với chủ đề này!');
    setIsQuickQuestionModalOpen(false);
    setQuickPrompt('');
  };

  // Open questions list modal for a topic
  const handleOpenQuestionsModal = (topic: LessonTopic) => {
    setSelectedTopicForQuestions(topic);
    setIsQuestionsListModalOpen(true);
    setBankSearchTerm('');
    setBankTypeFilter('all');
  };

  // Unlink question from topic
  const handleUnlinkQuestion = (topicId: string, questionId: string) => {
    const topic = topics.find(t => t.id === topicId);
    if (!topic) return;
    const nextIds = (topic.questionIds || []).filter(id => id !== questionId);
    StorageService.updateLessonTopic(topicId, { questionIds: nextIds });
    const allQ = StorageService.getQuestions();
    const qIndex = allQ.findIndex(q => q.id === questionId);
    if (qIndex !== -1 && allQ[qIndex].topicId === topicId) {
      allQ[qIndex] = { ...allQ[qIndex], topicId: undefined };
      StorageService.setQuestions(allQ);
    }
    const updatedTopics = StorageService.getLessonTopics();
    setTopics(updatedTopics);
    setSelectedTopicForQuestions(updatedTopics.find(t => t.id === topicId) || null);
    success('Đã gỡ liên kết câu hỏi khỏi chủ đề!');
  };

  // Link question from Question Bank into topic
  const handleLinkQuestionFromBank = (topicId: string, questionId: string) => {
    const topic = topics.find(t => t.id === topicId);
    if (!topic) return;
    const nextIds = Array.from(new Set([...(topic.questionIds || []), questionId]));
    StorageService.updateLessonTopic(topicId, { questionIds: nextIds });
    const allQ = StorageService.getQuestions();
    const qIndex = allQ.findIndex(q => q.id === questionId);
    if (qIndex !== -1) {
      allQ[qIndex] = { ...allQ[qIndex], topicId, topic: topic.title };
      StorageService.setQuestions(allQ);
    }
    const updatedTopics = StorageService.getLessonTopics();
    setTopics(updatedTopics);
    setSelectedTopicForQuestions(updatedTopics.find(t => t.id === topicId) || null);
    success('Đã liên kết câu hỏi từ ngân hàng vào chủ đề thành công!');
  };

  // Real Gemini AI generator inside Topic Questions modal
  const handleGenerateTopicQuestionsAi = async (topic: LessonTopic) => {
    if (aiTopicObjCount <= 0 && aiTopicEssCount <= 0) {
      warning('Vui lòng chọn số lượng câu Trắc nghiệm hoặc Tự luận lớn hơn 0.');
      return;
    }
    setIsGeneratingTopicAi(true);
    try {
      const targetClassObj = classes.find(c => c.id === topic.classId);
      const generated = await AiService.generateTopicQuestions({
        subject: topic.subject,
        gradeLevel: targetClassObj?.gradeLevel || 6,
        difficultyFilter: 'all',
        topics: [
          {
            id: topic.id,
            title: topic.title,
            content: topic.content,
            subject: topic.subject,
            objectiveCount: Math.max(0, aiTopicObjCount),
            essayCount: Math.max(0, aiTopicEssCount)
          }
        ]
      });

      if (generated.length === 0) {
        toastError('Gemini AI chưa trả về câu hỏi hợp lệ. Vui lòng thử lại!');
        return;
      }

      const allQ = StorageService.getQuestions();
      StorageService.setQuestions([...generated, ...allQ]);

      const addedIds = generated.map(q => q.id);
      const nextIds = Array.from(new Set([...(topic.questionIds || []), ...addedIds]));
      StorageService.updateLessonTopic(topic.id, { questionIds: nextIds });

      const updatedTopics = StorageService.getLessonTopics();
      setTopics(updatedTopics);
      setSelectedTopicForQuestions(updatedTopics.find(t => t.id === topic.id) || null);
      success(`Gemini AI đã tạo và gắn ${generated.length} câu hỏi vào chủ đề "${topic.title}"!`);
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không thể kết nối Gemini AI để tạo câu hỏi.');
    } finally {
      setIsGeneratingTopicAi(false);
    }
  };

  const formatDateDisplay = (isoStr?: string) => {
    if (!isoStr) return '--';
    try {
      const d = new Date(isoStr);
      return `${d.toLocaleDateString('vi-VN')} ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <header className="pb-5 border-b border-[#245078] space-y-3">
        <Breadcrumb
          items={[
            { label: 'Trang chủ', path: '/teacher/dashboard' },
            { label: 'Giao bài tập', path: '/teacher/assignments' },
            { label: 'Quản lý chủ đề' }
          ]}
        />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 bg-[#00D9FF]/15 border border-[#00D9FF]/45 flex items-center justify-center text-[#00D9FF] shadow-[0_0_16px_rgba(0,217,255,0.2)] shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="font-cyber text-2xl sm:text-3xl font-bold uppercase tracking-wide text-[#F4F7FF]">
                  Quản Lý Chủ Đề Bài Học Theo Buổi
                </h1>
                <span className="font-tech text-[11px] font-bold px-2.5 py-0.5 bg-[#102746] border border-[#00D9FF]/40 text-[#00D9FF] tabular-nums whitespace-nowrap">
                  {filteredTopics.length} CHỦ ĐỀ
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#A9BCD5] mt-1">
                Thiết lập chủ đề bài học từng buổi, liên kết ngân hàng câu hỏi phục vụ ra đề thi & bài tập về nhà.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <CyberButton
              variant="outline"
              icon={<Sparkles className="w-4 h-4 text-[#00D9FF]" />}
              onClick={() => navigate('/teacher/assignments/create-from-bank')}
              className="whitespace-nowrap shrink-0"
            >
              Ra đề từ ngân hàng
            </CyberButton>

            <CyberButton
              variant="primary"
              icon={<Plus className="w-4 h-4 stroke-[2.5]" />}
              onClick={handleOpenCreateModal}
              className="whitespace-nowrap shrink-0"
            >
              Thêm chủ đề mới
            </CyberButton>
          </div>
        </div>
      </header>

      {/* Filter and Search Bar */}
      <CyberPanel padding="md">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="relative lg:col-span-4">
            <Search className="w-4 h-4 text-[#00D9FF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Tìm theo tên chủ đề hoặc nội dung..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none focus:border-[#00D9FF] focus:ring-1 focus:ring-[#00D9FF] transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A9BCD5] hover:text-[#F4F7FF] cursor-pointer"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {/* Class Filter */}
            <select
              value={selectedClassId}
              onChange={e => setSelectedClassId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] outline-none font-medium focus:border-[#00D9FF] cursor-pointer"
            >
              <option value="all">Tất cả lớp học</option>
              {classes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Subject Filter */}
            <select
              value={selectedSubject}
              onChange={e => setSelectedSubject(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] outline-none font-medium focus:border-[#00D9FF] cursor-pointer"
            >
              <option value="all">Tất cả môn học</option>
              {availableSubjects.map(sub => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            {/* Academic Year Filter */}
            <select
              value={selectedAcademicYear}
              onChange={e => setSelectedAcademicYear(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] outline-none font-medium focus:border-[#00D9FF] cursor-pointer"
            >
              <option value="all">Tất cả năm học</option>
              <option value="2025 - 2026">Năm học 2025 - 2026</option>
              <option value="2024 - 2025">Năm học 2024 - 2025</option>
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] outline-none font-medium focus:border-[#00D9FF] cursor-pointer"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="ready">Đã hoàn thiện</option>
              <option value="draft">Bản nháp</option>
              <option value="archived">Lưu trữ</option>
            </select>
          </div>
        </div>
      </CyberPanel>

      {/* Topics List Table */}
      <CyberPanel padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0A2042] border-b border-[#245078] text-[#65BFFF] font-cyber font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4 min-w-[230px]">Tên chủ đề & Nội dung</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Lớp & Môn</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Tiết học</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">Câu hỏi</th>
                <th className="py-3.5 px-3 hidden 2xl:table-cell whitespace-nowrap">Người tạo & Cập nhật</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">Trạng thái</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#245078]/70">
              {filteredTopics.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-[#A9BCD5]">
                    <BookOpen className="w-10 h-10 mx-auto mb-2.5 text-[#00D9FF]/60 stroke-[1.5]" />
                    <p className="font-cyber text-base font-bold uppercase text-[#F4F7FF]">
                      Không tìm thấy chủ đề bài học nào
                    </p>
                    <p className="text-xs mt-1 text-[#A9BCD5]">
                      Hãy tạo chủ đề mới để bắt đầu liên kết ngân hàng câu hỏi.
                    </p>
                    <div className="mt-4 flex justify-center">
                      <CyberButton
                        variant="primary"
                        size="sm"
                        icon={<Plus className="w-3.5 h-3.5" />}
                        onClick={handleOpenCreateModal}
                      >
                        Tạo chủ đề ngay
                      </CyberButton>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTopics.map(topic => {
                  const stats = getTopicQuestionStats(topic);
                  const isReady = topic.status === 'ready';
                  const isDraft = topic.status === 'draft';

                  return (
                    <tr key={topic.id} className="bg-[#0D2240] hover:bg-[#16365B]/80 transition-colors">
                      {/* Title & snippet */}
                      <td className="py-3.5 px-4 min-w-[230px] max-w-[340px] align-top">
                        <div className="font-semibold text-sm text-[#F4F7FF] line-clamp-1">
                          {topic.title}
                        </div>
                        <div className="text-[11.5px] text-[#A9BCD5] line-clamp-2 mt-1 leading-relaxed">
                          {topic.content}
                        </div>
                        <div className="2xl:hidden text-[10.5px] text-[#A9BCD5]/75 mt-1.5 flex items-center gap-1.5 tabular-nums">
                          <span>{topic.createdBy || 'Cô Trần Thị Mai Phương'}</span>
                          <span>·</span>
                          <span>{formatDateDisplay(topic.updatedAt || topic.createdAt)}</span>
                        </div>
                      </td>

                      {/* Class & Subject */}
                      <td className="py-3.5 px-3 whitespace-nowrap align-top">
                        <div className="font-bold text-[#F4F7FF]">{topic.className}</div>
                        <div className="text-[11px] text-[#65BFFF] font-medium mt-0.5">
                          {topic.subject}
                        </div>
                      </td>

                      {/* Period & Date */}
                      <td className="py-3.5 px-3 whitespace-nowrap align-top">
                        <div className="flex items-center gap-1.5 text-[#F4F7FF] font-semibold">
                          <Clock className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" />
                          <span>{topic.period || 'Tiết 1-2, Buổi sáng'}</span>
                        </div>
                        <div className="text-[11px] text-[#A9BCD5] mt-1 flex items-center gap-1 font-tech tabular-nums">
                          <Calendar className="w-3 h-3 text-[#65BFFF] shrink-0" />
                          <span>{topic.sessionDate}</span>
                        </div>
                      </td>

                      {/* Questions Count Breakdown with Manager Click */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap align-top">
                        <button
                          type="button"
                          onClick={() => handleOpenQuestionsModal(topic)}
                          title="Bấm để xem và quản lý danh sách câu hỏi của chủ đề này"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#102746] hover:bg-[#16365B] border border-[#00D9FF]/45 font-tech font-bold text-[#00D9FF] cursor-pointer transition-colors tabular-nums"
                        >
                          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{stats.total} câu</span>
                        </button>
                        <div className="text-[10.5px] text-[#A9BCD5] mt-1 tabular-nums">
                          {stats.objective} TN · {stats.essay} TL
                        </div>
                      </td>

                      {/* Creator & Last updated */}
                      <td className="py-3.5 px-3 hidden 2xl:table-cell whitespace-nowrap align-top">
                        <div className="font-medium text-[#F4F7FF]">
                          {topic.createdBy || 'Cô Trần Thị Mai Phương'}
                        </div>
                        <div className="font-tech text-[10.5px] text-[#A9BCD5] mt-1 tabular-nums">
                          {formatDateDisplay(topic.updatedAt || topic.createdAt)}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap align-top">
                        {isReady && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/45">
                            <CheckCircle2 className="w-3 h-3 shrink-0" /> Đã hoàn thiện
                          </span>
                        )}
                        {isDraft && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/45">
                            <Clock className="w-3 h-3 shrink-0" /> Bản nháp
                          </span>
                        )}
                        {topic.status === 'archived' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#081A35] text-[#A9BCD5] border border-[#245078]">
                            <Archive className="w-3 h-3 shrink-0" /> Lưu trữ
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/teacher/assignments/create-from-bank?topicId=${topic.id}&classId=${topic.classId}&subject=${encodeURIComponent(
                                  topic.subject
                                )}`
                              )
                            }
                            title="Ra bài tập từ chủ đề này"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#00D9FF]/15 hover:bg-[#00D9FF]/25 border border-[#00D9FF]/50 text-[#00D9FF] text-[11px] font-cyber font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>Ra đề</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenQuestionsModal(topic)}
                            title="Xem và quản lý câu hỏi"
                            aria-label={`Xem câu hỏi chủ đề ${topic.title}`}
                            className="p-1.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/60 text-[#A9BCD5] hover:text-[#00D9FF] transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(topic)}
                            title="Chỉnh sửa chủ đề"
                            aria-label={`Chỉnh sửa chủ đề ${topic.title}`}
                            className="p-1.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#65BFFF] text-[#A9BCD5] hover:text-[#65BFFF] transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDuplicateTopic(topic)}
                            title="Nhân bản chủ đề"
                            aria-label={`Nhân bản chủ đề ${topic.title}`}
                            className="p-1.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#A45CFF] text-[#A9BCD5] hover:text-[#A45CFF] transition-colors cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteTopic(topic)}
                            title="Xóa chủ đề"
                            aria-label={`Xóa chủ đề ${topic.title}`}
                            className="p-1.5 bg-[#FF4D9D]/10 hover:bg-[#FF4D9D]/20 border border-[#FF4D9D]/45 text-[#FF4D9D] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </CyberPanel>

      {/* Modal Thêm / Chỉnh Sửa Chủ Đề */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#06152E]/85 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="cyber-panel bg-[#0D2240] w-full max-w-2xl shadow-[0_0_36px_rgba(0,217,255,0.18)] border border-[#245078] overflow-hidden my-6 text-[#F4F7FF]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#0A2042] border-b border-[#245078] flex items-center justify-between">
              <div>
                <h2 className="font-cyber text-lg font-bold uppercase tracking-wide text-[#F4F7FF]">
                  {editingTopicId ? 'Chỉnh Sửa Chủ Đề Bài Học' : 'Thêm Chủ Đề Môn Học Mới'}
                </h2>
                <p className="text-[11px] text-[#A9BCD5] mt-0.5">
                  Nhập thông tin buổi học, tiêu đề và chi tiết nội dung (tối đa 8.000 ký tự)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#16365B] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={e => handleSaveTopic(e)} className="p-6 space-y-4">
              {/* Row 1: Lớp, Môn, Buổi/Ngày */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#F4F7FF] mb-1">
                    Lớp học <span className="text-[#FF4D9D]">*</span>
                  </label>
                  <select
                    value={formClassId}
                    onChange={e => setFormClassId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] outline-none focus:border-[#00D9FF]"
                  >
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#F4F7FF] mb-1">
                    Môn học <span className="text-[#FF4D9D]">*</span>
                  </label>
                  <select
                    value={formSubject}
                    onChange={e => setFormSubject(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] outline-none focus:border-[#00D9FF]"
                  >
                    {availableSubjects.map(sub => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#F4F7FF] mb-1">
                    Ngày học <span className="text-[#FF4D9D]">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formSessionDate}
                    onChange={e => setFormSessionDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] outline-none focus:border-[#00D9FF]"
                  />
                </div>
              </div>

              {/* Row 2: Tiết học */}
              <div>
                <label className="block text-xs font-semibold text-[#F4F7FF] mb-1">
                  Tiết học
                </label>
                <input
                  type="text"
                  value={formPeriod}
                  onChange={e => setFormPeriod(e.target.value)}
                  placeholder="Ví dụ: Tiết 1-2, Buổi sáng (07:30 - 09:15)"
                  className="w-full px-3 py-2 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none focus:border-[#00D9FF]"
                />
              </div>

              {/* Row 3: Tên chủ đề kèm nút "Thêm câu hỏi" */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-semibold text-[#F4F7FF]">
                    Tên chủ đề bài học <span className="text-[#FF4D9D]">*</span> (tối đa 200 ký tự)
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsQuickQuestionModalOpen(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00D9FF] hover:text-[#65BFFF] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Thêm câu hỏi cho chủ đề này</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={formTitle}
                  onChange={e => {
                    setFormTitle(e.target.value);
                    setConfirmDuplicate(false);
                    if (formErrors.title) setFormErrors({ ...formErrors, title: undefined });
                  }}
                  placeholder="Ví dụ: Chủ đề 1: Phép nhân và chia phân số - Ứng dụng thực tế"
                  className={`w-full px-3.5 py-2 text-xs bg-[#081A35] border text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none transition-all ${
                    formErrors.title
                      ? 'border-[#FF4D9D] focus:border-[#FF4D9D]'
                      : 'border-[#245078] focus:border-[#00D9FF]'
                  }`}
                />
                <div className="flex items-center justify-between text-[11px] mt-1">
                  {formErrors.title ? (
                    <span className="text-[#FF4D9D] font-medium">{formErrors.title}</span>
                  ) : (
                    <span className="text-[#A9BCD5]">
                      Gợi ý: Đặt tên rõ ràng, bao gồm số thứ tự và nội dung trọng tâm
                    </span>
                  )}
                  <span className="font-tech text-[#A9BCD5] tabular-nums">{formTitle.length} / 200</span>
                </div>
              </div>

              {confirmDuplicate && (
                <div className="p-3 bg-[#F5E900]/10 border border-[#F5E900]/45 text-[#F5E900] text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Lớp học và buổi này đã có chủ đề trùng tên. Bấm <strong>Lưu chủ đề</strong> lần nữa để xác nhận vẫn lưu.
                  </span>
                </div>
              )}

              {/* Row 4: Nội dung chủ đề */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[#F4F7FF]">
                    Nội dung chủ đề bài học <span className="text-[#FF4D9D]">*</span> (tối đa 8.000 ký tự)
                  </label>
                  <div
                    className={`font-tech text-[11px] font-semibold tabular-nums ${
                      formContent.length >= 8000
                        ? 'text-[#FF4D9D] font-bold'
                        : formContent.length > 7500
                        ? 'text-[#F5E900]'
                        : 'text-[#A9BCD5]'
                    }`}
                  >
                    {formContent.length.toLocaleString('vi-VN')} / 8.000 ký tự
                  </div>
                </div>
                <textarea
                  required
                  rows={6}
                  maxLength={8000}
                  value={formContent}
                  onChange={e => {
                    setFormContent(e.target.value);
                    if (formErrors.content) setFormErrors({ ...formErrors, content: undefined });
                  }}
                  placeholder="Nhập nội dung tóm tắt lý thuyết, kiến thức trọng tâm, yêu cầu cần đạt, ví dụ minh họa và bài tập vận dụng..."
                  className={`w-full p-3.5 text-xs bg-[#081A35] border text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none leading-relaxed transition-all resize-y ${
                    formErrors.content
                      ? 'border-[#FF4D9D] focus:border-[#FF4D9D]'
                      : 'border-[#245078] focus:border-[#00D9FF]'
                  }`}
                />
                {formErrors.content && (
                  <p className="text-[11px] text-[#FF4D9D] font-medium mt-1">{formErrors.content}</p>
                )}
              </div>

              {/* Row 5: Trạng thái chủ đề */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-[#102746] border border-[#245078]">
                <div>
                  <span className="block text-xs font-semibold text-[#F4F7FF]">Trạng thái hoàn thiện:</span>
                  <span className="text-[11px] text-[#A9BCD5]">
                    Chủ đề đã hoàn thiện sẽ hiển thị ở danh sách giao bài tập
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#F4F7FF] font-medium cursor-pointer">
                    <input
                      type="radio"
                      name="topicStatus"
                      checked={formStatus === 'ready'}
                      onChange={() => setFormStatus('ready')}
                      className="accent-[#00D9FF]"
                    />
                    <span>Đã hoàn thiện</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#F4F7FF] font-medium cursor-pointer">
                    <input
                      type="radio"
                      name="topicStatus"
                      checked={formStatus === 'draft'}
                      onChange={() => setFormStatus('draft')}
                      className="accent-[#00D9FF]"
                    />
                    <span>Bản nháp</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#F4F7FF] font-medium cursor-pointer">
                    <input
                      type="radio"
                      name="topicStatus"
                      checked={formStatus === 'archived'}
                      onChange={() => setFormStatus('archived')}
                      className="accent-[#00D9FF]"
                    />
                    <span>Lưu trữ</span>
                  </label>
                </div>
              </div>

              {/* Question Bank Attached info snippet */}
              {editingTopicId && (
                <div className="p-3 bg-[#102746] border border-[#00D9FF]/40 text-xs text-[#F4F7FF] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-[#00D9FF] shrink-0" />
                    <span>
                      Chủ đề này hiện có{' '}
                      <strong className="text-[#00D9FF] tabular-nums">
                        {StorageService.getQuestionsForTopic(editingTopicId, formSubject).length}
                      </strong>{' '}
                      câu hỏi trong ngân hàng câu hỏi.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsQuickQuestionModalOpen(true)}
                    className="px-2.5 py-1 bg-[#0D2240] border border-[#00D9FF]/60 hover:bg-[#16365B] text-[#00D9FF] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    + Thêm câu hỏi
                  </button>
                </div>
              )}

              {/* Modal Actions */}
              <div className="pt-3 border-t border-[#245078] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 border border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#F4F7FF] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  {editingTopicId && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = topics.find(t => t.id === editingTopicId);
                        if (target) handleDeleteTopic(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#FF4D9D]/50 bg-[#FF4D9D]/15 hover:bg-[#FF4D9D]/25 text-[#FF4D9D] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa chủ đề</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveTopic(undefined, 'draft')}
                    className="px-3.5 py-2 border border-[#00D9FF]/50 bg-[#0D2240] hover:bg-[#16365B] text-[#F4F7FF] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Lưu bản nháp
                  </button>

                  <button
                    type="submit"
                    className="px-5 py-2 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#33E2FF] hover:to-[#65BFFF] text-[#06152E] text-xs font-cyber font-bold uppercase tracking-wider shadow-[0_0_14px_rgba(0,217,255,0.28)] transition-all cursor-pointer"
                  >
                    Lưu chủ đề
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sub-modal: Quick Question Create */}
      {isQuickQuestionModalOpen && (
        <div className="fixed inset-0 z-60 bg-[#06152E]/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="cyber-panel bg-[#0D2240] w-full max-w-lg shadow-2xl border border-[#245078] overflow-hidden text-[#F4F7FF]">
            <div className="px-5 py-3.5 bg-[#0A2042] border-b border-[#245078] flex items-center justify-between">
              <div>
                <h3 className="font-cyber text-sm font-bold uppercase tracking-wide text-[#F4F7FF]">
                  Thêm Câu Hỏi Mới Cho Chủ Đề
                </h3>
                <p className="text-[11px] text-[#A9BCD5] line-clamp-1">
                  Chủ đề: {formTitle || 'Chủ đề hiện tại'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickQuestionModalOpen(false)}
                className="p-1 text-[#A9BCD5] hover:text-[#00D9FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickQuestionSubmit} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-[#F4F7FF] mb-1">Dạng câu hỏi:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickType('single_choice')}
                    className={`py-1.5 px-3 border text-xs font-semibold cursor-pointer transition-colors ${
                      quickType === 'single_choice'
                        ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#00D9FF]'
                        : 'border-[#245078] bg-[#102746] text-[#A9BCD5] hover:text-[#F4F7FF]'
                    }`}
                  >
                    Trắc nghiệm (1 đáp án)
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickType('essay')}
                    className={`py-1.5 px-3 border text-xs font-semibold cursor-pointer transition-colors ${
                      quickType === 'essay'
                        ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#00D9FF]'
                        : 'border-[#245078] bg-[#102746] text-[#A9BCD5] hover:text-[#F4F7FF]'
                    }`}
                  >
                    Tự luận
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#F4F7FF] mb-1">Độ khó:</label>
                <select
                  value={quickDifficulty}
                  onChange={e => setQuickDifficulty(e.target.value as 'Dễ' | 'Trung bình' | 'Khó')}
                  className="w-full px-2.5 py-1.5 bg-[#081A35] border border-[#245078] text-[#F4F7FF] outline-none focus:border-[#00D9FF]"
                >
                  <option value="Dễ">Dễ (Nhận biết)</option>
                  <option value="Trung bình">Trung bình (Thông hiểu)</option>
                  <option value="Khó">Khó (Vận dụng / Vận dụng cao)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#F4F7FF] mb-1">Nội dung câu hỏi *:</label>
                <textarea
                  rows={3}
                  required
                  value={quickPrompt}
                  onChange={e => setQuickPrompt(e.target.value)}
                  placeholder="Nhập nội dung câu hỏi..."
                  className="w-full p-2.5 bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none focus:border-[#00D9FF]"
                />
              </div>

              {quickType === 'single_choice' && (
                <div className="space-y-2">
                  <label className="block font-semibold text-[#F4F7FF]">
                    Các lựa chọn đáp án & Chọn đáp án đúng:
                  </label>
                  {['A', 'B', 'C', 'D'].map((letter, idx) => (
                    <div key={letter} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="quickCorrectRadio"
                        checked={quickCorrectAnswer === String(idx)}
                        onChange={() => setQuickCorrectAnswer(String(idx))}
                        className="accent-[#00D9FF]"
                      />
                      <span className="font-bold text-[#65BFFF] w-4">{letter}.</span>
                      <input
                        type="text"
                        required
                        value={quickOptions[idx]}
                        onChange={e => {
                          const updated = [...quickOptions];
                          updated[idx] = e.target.value;
                          setQuickOptions(updated);
                        }}
                        placeholder={`Lựa chọn ${letter}`}
                        className="flex-1 px-2.5 py-1.5 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none focus:border-[#00D9FF]"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#245078]">
                <button
                  type="button"
                  onClick={() => setIsQuickQuestionModalOpen(false)}
                  className="px-3 py-1.5 border border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#F4F7FF] font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-cyber font-bold uppercase tracking-wider cursor-pointer"
                >
                  Lưu vào Ngân hàng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Quản Lý Câu Hỏi Thuộc Chủ Đề */}
      {isQuestionsListModalOpen && selectedTopicForQuestions && (
        <div className="fixed inset-0 z-50 bg-[#06152E]/85 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="cyber-panel bg-[#0D2240] w-full max-w-4xl shadow-2xl border border-[#245078] overflow-hidden my-6 flex flex-col max-h-[90vh] text-[#F4F7FF]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#0A2042] border-b border-[#245078] flex items-center justify-between shrink-0">
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-[#00D9FF]">
                    {selectedTopicForQuestions.className} · {selectedTopicForQuestions.subject}
                  </span>
                  <span className="text-[#A9BCD5]">
                    · {selectedTopicForQuestions.period || 'Tiết 1-2'} · {selectedTopicForQuestions.sessionDate}
                  </span>
                </div>
                <h2 className="font-cyber text-base sm:text-lg font-bold uppercase tracking-wide text-[#F4F7FF] mt-1">
                  Quản Lý Câu Hỏi: {selectedTopicForQuestions.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsQuestionsListModalOpen(false)}
                className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#16365B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sub-header Summary & Action Bar */}
            <div className="p-4 bg-[#0D2240] border-b border-[#245078] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              {(() => {
                const topicStats = getTopicQuestionStats(selectedTopicForQuestions);
                return (
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                    <span className="px-2.5 py-1 bg-[#102746] border border-[#245078] text-[#F4F7FF]">
                      Tổng: {topicStats.total} câu đủ điều kiện
                    </span>
                    <span className="px-2.5 py-1 bg-[#00D9FF]/15 border border-[#00D9FF]/40 text-[#00D9FF]">
                      {topicStats.objective} trắc nghiệm
                    </span>
                    <span className="px-2.5 py-1 bg-[#A45CFF]/15 border border-[#A45CFF]/40 text-[#A45CFF]">
                      {topicStats.essay} tự luận
                    </span>
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-[#081A35] border border-[#00D9FF]/40 px-2 py-1 text-[11px]">
                  <span className="text-[#A9BCD5]">TN:</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={aiTopicObjCount}
                    onChange={e => setAiTopicObjCount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-10 text-center bg-[#102746] border border-[#245078] text-[#00D9FF] font-mono font-bold outline-none"
                  />
                  <span className="text-[#A9BCD5] ml-1">TL:</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={aiTopicEssCount}
                    onChange={e => setAiTopicEssCount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-10 text-center bg-[#102746] border border-[#245078] text-[#C79BFF] font-mono font-bold outline-none"
                  />
                  <button
                    type="button"
                    disabled={isGeneratingTopicAi}
                    onClick={() => handleGenerateTopicQuestionsAi(selectedTopicForQuestions)}
                    className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 bg-gradient-to-r from-[#A45CFF] to-[#367CFF] text-white font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Sparkles className={`w-3 h-3 ${isGeneratingTopicAi ? 'animate-spin' : ''}`} />
                    <span>{isGeneratingTopicAi ? 'AI đang tạo...' : 'Gemini AI Tạo'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsLinkBankModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#102746] hover:bg-[#16365B] border border-[#00D9FF]/50 text-[#F4F7FF] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#00D9FF]" />
                  <span>Liên kết từ Ngân hàng</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFormSubject(selectedTopicForQuestions.subject);
                    setFormTitle(selectedTopicForQuestions.title);
                    setEditingTopicId(selectedTopicForQuestions.id);
                    setIsQuickQuestionModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] text-xs font-cyber font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Tạo câu hỏi mới</span>
                </button>
              </div>
            </div>

            {/* Questions List Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3.5">
              {(() => {
                const topicQuestions = StorageService.getQuestionsForTopic(
                  selectedTopicForQuestions.id,
                  selectedTopicForQuestions.subject
                );

                if (topicQuestions.length === 0) {
                  return (
                    <div className="py-12 text-center text-[#A9BCD5]">
                      <HelpCircle className="w-12 h-12 mx-auto mb-2 text-[#00D9FF]/50 stroke-[1.5]" />
                      <p className="font-bold text-[#F4F7FF] text-sm">Chủ đề này chưa có câu hỏi nào</p>
                      <p className="text-xs text-[#A9BCD5] mt-1">
                        Bạn có thể tạo câu hỏi mới hoặc liên kết các câu hỏi đã có sẵn trong Ngân hàng câu hỏi.
                      </p>
                      <div className="mt-4 flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsLinkBankModalOpen(true)}
                          className="px-4 py-2 bg-[#102746] border border-[#00D9FF]/50 hover:bg-[#16365B] text-[#F4F7FF] text-xs font-bold cursor-pointer"
                        >
                          Liên kết từ Ngân hàng
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormSubject(selectedTopicForQuestions.subject);
                            setFormTitle(selectedTopicForQuestions.title);
                            setEditingTopicId(selectedTopicForQuestions.id);
                            setIsQuickQuestionModalOpen(true);
                          }}
                          className="px-4 py-2 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] text-xs font-bold cursor-pointer"
                        >
                          Tạo câu hỏi mới
                        </button>
                      </div>
                    </div>
                  );
                }

                return topicQuestions.map((q, idx) => {
                  const eligible = isQuestionEligible(q);
                  const isObj = isObjectiveQuestion(q.type);

                  return (
                    <div
                      key={q.id}
                      className="p-4 border border-[#245078] bg-[#102746] hover:border-[#00D9FF]/60 transition-all space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-[#65BFFF]">#{idx + 1}</span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold border ${
                              isObj
                                ? 'bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]/40'
                                : 'bg-[#A45CFF]/15 text-[#A45CFF] border-[#A45CFF]/40'
                            }`}
                          >
                            {isObj ? 'Trắc nghiệm' : 'Tự luận'}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-medium bg-[#0D2240] border border-[#245078] text-[#A9BCD5]">
                            {q.difficulty}
                          </span>
                          {eligible ? (
                            <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/40 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Đủ điều kiện
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#FF4D9D]/15 text-[#FF4D9D] border border-[#FF4D9D]/40 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> Chưa đủ điều kiện
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleUnlinkQuestion(selectedTopicForQuestions.id, q.id)}
                          title="Gỡ câu hỏi khỏi chủ đề này"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[#A9BCD5] hover:text-[#FF4D9D] hover:bg-[#FF4D9D]/10 border border-transparent hover:border-[#FF4D9D]/40 transition-colors cursor-pointer text-[11px]"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                          <span>Gỡ liên kết</span>
                        </button>
                      </div>

                      <div className="font-semibold text-[#F4F7FF] leading-relaxed whitespace-pre-wrap">
                        <MathRenderer text={q.prompt} />
                      </div>

                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                          {q.options.map((opt, oIdx) => {
                            const isCorrect =
                              isOptionCorrect(oIdx, q.correctAnswer) || opt === q.correctAnswer;
                            const letter = String.fromCharCode(65 + oIdx);
                            return (
                              <div
                                key={oIdx}
                                className={`px-2.5 py-1.5 border text-[11px] flex items-center gap-2 ${
                                  isCorrect
                                    ? 'border-[#18D9A0]/60 bg-[#18D9A0]/15 text-[#18D9A0] font-bold'
                                    : 'border-[#245078] bg-[#0D2240] text-[#A9BCD5]'
                                }`}
                              >
                                <span className={isCorrect ? 'text-[#18D9A0]' : 'text-[#65BFFF]'}>
                                  {letter}.
                                </span>
                                <span className="min-w-0 flex-1"><MathRenderer text={opt} /></span>
                                {isCorrect && (
                                  <CheckCircle2 className="w-3 h-3 text-[#18D9A0] ml-auto shrink-0" />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {!q.options && q.correctAnswer && (
                        <div className="p-2.5 bg-[#081A35] border border-[#245078] text-[11px] text-[#A9BCD5]">
                          <span className="font-bold text-[#A45CFF]">Đáp án / Hướng dẫn: </span>
                          <MathRenderer text={String(q.correctAnswer)} />
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 bg-[#0A2042] border-t border-[#245078] flex items-center justify-between shrink-0">
              <span className="text-[11px] text-[#A9BCD5]">
                Câu hỏi được liên kết sẽ tự động xuất hiện ở màn hình Giao bài tập từ ngân hàng.
              </span>
              <button
                type="button"
                onClick={() => setIsQuestionsListModalOpen(false)}
                className="px-4 py-2 bg-[#102746] border border-[#00D9FF]/50 hover:bg-[#16365B] text-[#F4F7FF] text-xs font-bold transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sub-modal: Liên Kết Câu Hỏi Từ Ngân Hàng */}
      {isLinkBankModalOpen && selectedTopicForQuestions && (
        <div className="fixed inset-0 z-60 bg-[#06152E]/85 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="cyber-panel bg-[#0D2240] w-full max-w-3xl shadow-2xl border border-[#245078] overflow-hidden my-6 flex flex-col max-h-[85vh] text-[#F4F7FF]">
            {/* Header */}
            <div className="px-5 py-3.5 bg-[#0A2042] border-b border-[#245078] flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-cyber text-sm font-bold uppercase tracking-wide text-[#F4F7FF]">
                  Liên Kết Câu Hỏi Từ Ngân Hàng ({selectedTopicForQuestions.subject})
                </h3>
                <p className="text-[11px] text-[#A9BCD5]">
                  Chọn các câu hỏi đã có sẵn trong ngân hàng để gán vào chủ đề "{selectedTopicForQuestions.title}"
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsLinkBankModalOpen(false)}
                className="p-1 text-[#A9BCD5] hover:text-[#00D9FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter */}
            <div className="p-3 bg-[#0D2240] border-b border-[#245078] flex items-center gap-2 shrink-0">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#00D9FF] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bankSearchTerm}
                  onChange={e => setBankSearchTerm(e.target.value)}
                  placeholder="Tìm theo nội dung câu hỏi trong ngân hàng..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none focus:border-[#00D9FF]"
                />
              </div>

              <select
                value={bankTypeFilter}
                onChange={e => setBankTypeFilter(e.target.value as 'all' | 'objective' | 'essay')}
                className="px-2.5 py-1.5 text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] outline-none"
              >
                <option value="all">Tất cả dạng</option>
                <option value="objective">Trắc nghiệm</option>
                <option value="essay">Tự luận</option>
              </select>
            </div>

            {/* Available Bank Questions List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {(() => {
                const allBankQ = StorageService.getQuestions();
                const existingAttached = new Set(
                  StorageService.getQuestionsForTopic(
                    selectedTopicForQuestions.id,
                    selectedTopicForQuestions.subject
                  ).map(q => q.id)
                );

                const candidates = allBankQ.filter(q => {
                  const matchSubject =
                    !q.subject ||
                    q.subject.toLowerCase() === selectedTopicForQuestions.subject.toLowerCase();
                  const matchSearch =
                    !bankSearchTerm ||
                    q.prompt.toLowerCase().includes(bankSearchTerm.toLowerCase());
                  const matchType =
                    bankTypeFilter === 'all'
                      ? true
                      : bankTypeFilter === 'objective'
                      ? isObjectiveQuestion(q.type)
                      : isEssayQuestion(q.type);
                  return matchSubject && matchSearch && matchType;
                });

                if (candidates.length === 0) {
                  return (
                    <div className="py-8 text-center text-[#A9BCD5] text-xs">
                      Không tìm thấy câu hỏi phù hợp trong ngân hàng câu hỏi môn{' '}
                      {selectedTopicForQuestions.subject}.
                    </div>
                  );
                }

                return candidates.map(q => {
                  const isLinked = existingAttached.has(q.id);
                  const isObj = isObjectiveQuestion(q.type);

                  return (
                    <div
                      key={q.id}
                      className={`p-3 border text-xs flex items-center justify-between gap-3 ${
                        isLinked
                          ? 'border-[#18D9A0]/50 bg-[#18D9A0]/10'
                          : 'border-[#245078] bg-[#102746] hover:border-[#00D9FF]/60'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold border ${
                              isObj
                                ? 'bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]/40'
                                : 'bg-[#A45CFF]/15 text-[#A45CFF] border-[#A45CFF]/40'
                            }`}
                          >
                            {isObj ? 'Trắc nghiệm' : 'Tự luận'}
                          </span>
                          <span className="text-[10px] text-[#A9BCD5] font-medium">
                            {q.difficulty}
                          </span>
                          {isLinked && (
                            <span className="text-[10px] text-[#18D9A0] font-bold flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" /> Đã liên kết
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-[#F4F7FF] line-clamp-2">
                          <MathRenderer text={q.prompt} />
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isLinked ? (
                          <button
                            type="button"
                            onClick={() => handleUnlinkQuestion(selectedTopicForQuestions.id, q.id)}
                            className="px-2.5 py-1 text-[11px] text-[#FF4D9D] hover:bg-[#FF4D9D]/15 border border-[#FF4D9D]/45 font-semibold cursor-pointer"
                          >
                            Gỡ bỏ
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleLinkQuestionFromBank(selectedTopicForQuestions.id, q.id)
                            }
                            className="px-3 py-1 text-[11px] bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-bold cursor-pointer"
                          >
                            + Liên kết
                          </button>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 bg-[#0A2042] border-t border-[#245078] flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsLinkBankModalOpen(false)}
                className="px-4 py-1.5 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-cyber font-bold uppercase tracking-wider text-xs cursor-pointer"
              >
                Xong
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Xác Nhận Xóa Chủ Đề */}
      {deletingTopic && (
        <div className="fixed inset-0 z-70 bg-[#06152E]/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="cyber-panel bg-[#0D2240] w-full max-w-md shadow-2xl border border-[#FF4D9D]/45 overflow-hidden text-[#F4F7FF]">
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 bg-[#FF4D9D]/15 border border-[#FF4D9D]/45 text-[#FF4D9D] flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-cyber text-base font-bold uppercase text-[#F4F7FF]">
                    Xác nhận xóa chủ đề?
                  </h3>
                  <p className="text-xs text-[#A9BCD5] mt-1 leading-relaxed">
                    Bạn đang thao tác xóa chủ đề{' '}
                    <span className="font-bold text-[#F4F7FF]">"{deletingTopic.title}"</span> (
                    {deletingTopic.className} · {deletingTopic.subject}).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeletingTopic(null)}
                  className="p-1 text-[#A9BCD5] hover:text-[#00D9FF] cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {linkedAssignmentsForDeletingTopic.length > 0 ? (
                <div className="p-3.5 bg-[#F5E900]/10 border border-[#F5E900]/45 space-y-2">
                  <div className="flex items-start gap-2 text-xs text-[#F5E900] font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Chủ đề này đang được gắn với {linkedAssignmentsForDeletingTopic.length} bài tập đã giao:
                    </span>
                  </div>
                  <ul className="text-[11px] text-[#F4F7FF] space-y-1 pl-6 list-disc">
                    {linkedAssignmentsForDeletingTopic.slice(0, 3).map(a => (
                      <li key={a.id} className="truncate">
                        {a.title} ({a.className})
                      </li>
                    ))}
                    {linkedAssignmentsForDeletingTopic.length > 3 && (
                      <li>...và {linkedAssignmentsForDeletingTopic.length - 3} bài tập khác</li>
                    )}
                  </ul>
                  <p className="text-[11px] text-[#A9BCD5] leading-relaxed">
                    Bạn nên <strong className="text-[#F4F7FF]">Chuyển sang Lưu trữ</strong> để ẩn khỏi danh sách ra đề mới mà vẫn giữ liên kết lịch sử, hoặc chọn <strong className="text-[#FF4D9D]">Vẫn xóa vĩnh viễn</strong> để gỡ liên kết và xóa chủ đề này.
                  </p>
                </div>
              ) : (
                <div className="p-3 bg-[#102746] border border-[#245078] text-[11px] text-[#A9BCD5] leading-relaxed">
                  Các câu hỏi thuộc chủ đề này vẫn được giữ lại an toàn trong Ngân hàng câu hỏi và không bị xóa theo.
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-[#245078]">
                <button
                  type="button"
                  onClick={() => setDeletingTopic(null)}
                  className="px-4 py-2 border border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#F4F7FF] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>

                {linkedAssignmentsForDeletingTopic.length > 0 ? (
                  <>
                    {deletingTopic.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={handleArchiveDeletingTopic}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#F5E900] hover:bg-[#FFF433] text-[#06152E] text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Chuyển sang Lưu trữ</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleConfirmDeleteTopic(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FF4D9D] hover:bg-[#FF6FB0] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Vẫn xóa vĩnh viễn</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConfirmDeleteTopic(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#FF4D9D] hover:bg-[#FF6FB0] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xác nhận xóa</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
