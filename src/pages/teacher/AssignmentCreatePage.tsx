import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Sparkles, Check, Plus, BookOpen, Wand2, Trash2 } from 'lucide-react';
import { useClass } from '../../contexts/ClassContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { StorageService, isObjectiveQuestion, isEssayQuestion } from '../../services/storage';
import { AssignmentApi } from '../../services/assignmentApi';
import { AiService } from '../../services/aiService';
import {
  computeProportionalAllocations,
  selectQuestionsProportionally
} from '../../services/topicDistribution';
import { Assignment, Question } from '../../types';
import { Modal } from '../../components/common/Modal';
import { MathRenderer } from '../../components/common/MathRenderer';
import { CyberPanel, CyberButton, Breadcrumb } from '../../components/cyber';

export const AssignmentCreatePage: React.FC = () => {
  const { classes, currentClass } = useClass();
  const { currentUser } = useAuth();
  const { success, info, warning, error: toastError } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Toán học');
  const [classId, setClassId] = useState(searchParams.get('classId') || currentClass?.id || 'class-6a1');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('2026-04-12');
  const [dueTime] = useState('23:59');
  const [maxScore, setMaxScore] = useState<number>(10);
  const [targetType, setTargetType] = useState<'all' | 'group' | 'individual'>('all');
  const [targetGroup] = useState('Theo tổ');
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [isAddSubjectOpen, setIsAddSubjectOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');

  // Proportional multi-topic linkage & AI generation state
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [objectiveCount, setObjectiveCount] = useState<number>(4);
  const [essayCount, setEssayCount] = useState<number>(2);
  const [attachedQuestions, setAttachedQuestions] = useState<Question[]>([]);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const availableTopics = useMemo(() => {
    const all = StorageService.getLessonTopics().filter(
      t => t.status !== 'archived' && t.subject.toLowerCase() === subject.toLowerCase()
    );
    const forClass = all.filter(t => t.classId === classId);
    return forClass.length > 0 ? forClass : all;
  }, [classId, subject, refreshCounter]);

  const activeTopics = useMemo(
    () => availableTopics.filter(t => selectedTopicIds.includes(t.id)),
    [availableTopics, selectedTopicIds]
  );

  const proportionalAllocations = useMemo(
    () => computeProportionalAllocations(activeTopics, objectiveCount, essayCount, subject, 'all'),
    [activeTopics, objectiveCount, essayCount, subject, refreshCounter]
  );

  const handleToggleTopic = (topicId: string) => {
    setSelectedTopicIds(prev =>
      prev.includes(topicId) ? prev.filter(id => id !== topicId) : [...prev, topicId]
    );
  };

  const handlePickFromTopics = () => {
    if (activeTopics.length === 0) {
      warning(`Vui lòng tick chọn ít nhất 1 chủ đề trong mục [Những chủ đề thuộc môn ${subject}].`);
      return;
    }

    const result = selectQuestionsProportionally(
      activeTopics,
      objectiveCount,
      essayCount,
      subject,
      'all'
    );

    if (result.selectedQuestions.length === 0) {
      warning('Các chủ đề đã chọn chưa có câu hỏi trong ngân hàng. Nhấn "Gemini AI Tạo Câu Hỏi" để tự động biên soạn.');
      return;
    }

    setAttachedQuestions(result.selectedQuestions);
    const sharePct = Math.round(100 / activeTopics.length);
    if (!title.trim()) {
      setTitle(
        activeTopics.length === 1
          ? `Bài tập: ${activeTopics[0].title}`
          : `Bài tập tổng hợp (${activeTopics.length} chủ đề): ${activeTopics[0].title}`
      );
    }
    if (!description.trim()) {
      setDescription(
        `Hoàn thành ${result.selectedQuestions.length} câu hỏi phân bổ đều (${sharePct}% mỗi chủ đề) từ các chủ đề: ${activeTopics
          .map(t => t.title)
          .join(', ')}.`
      );
    }

    if (result.shortages.hasAnyShortage) {
      info(
        `Đã chọn ${result.selectedQuestions.length} câu từ ngân hàng (${sharePct}%/chủ đề). Còn thiếu ${
          result.shortages.totalMissingObjective + result.shortages.totalMissingEssay
        } câu — bạn có thể bấm Gemini AI để tạo bổ sung.`
      );
    } else {
      success(
        `Đã chọn ${result.selectedQuestions.length} câu hỏi chia đều ${activeTopics.length} chủ đề (${sharePct}% / chủ đề)!`
      );
    }
  };

  const handleGenerateTopicQuestionsWithAi = async () => {
    if (activeTopics.length === 0) {
      warning('Vui lòng tick chọn ít nhất 1 chủ đề trước khi dùng Gemini AI.');
      return;
    }

    const allocations = computeProportionalAllocations(
      activeTopics,
      objectiveCount,
      essayCount,
      subject,
      'all'
    );

    const topicRequests = allocations
      .map(a => ({
        id: a.topic.id,
        title: a.topic.title,
        content: a.topic.content,
        subject: a.topic.subject || subject,
        objectiveCount: a.objectiveQuota,
        essayCount: a.essayQuota
      }))
      .filter(r => r.objectiveCount > 0 || r.essayCount > 0);

    if (topicRequests.length === 0) {
      warning('Vui lòng nhập số lượng câu hỏi Trắc nghiệm hoặc Tự luận lớn hơn 0.');
      return;
    }

    setIsGeneratingAi(true);
    try {
      const targetClassObj = classes.find(c => c.id === classId);
      const generated: Question[] = await AiService.generateTopicQuestions({
        subject,
        gradeLevel: targetClassObj?.gradeLevel || 6,
        difficultyFilter: 'all',
        topics: topicRequests
      });

      if (generated.length === 0) {
        toastError('Gemini AI chưa trả về câu hỏi hợp lệ. Vui lòng thử lại!');
        return;
      }

      const currentQ = StorageService.getQuestions();
      StorageService.setQuestions([...generated, ...currentQ]);

      for (const t of activeTopics) {
        const addedIds = generated.filter(q => q.topicId === t.id).map(q => q.id);
        if (addedIds.length > 0) {
          StorageService.updateLessonTopic(t.id, {
            questionIds: Array.from(new Set([...(t.questionIds || []), ...addedIds]))
          });
        }
      }

      setRefreshCounter(c => c + 1);

      const preferredIds = new Set(generated.map(q => q.id));
      const picked = selectQuestionsProportionally(
        activeTopics,
        objectiveCount,
        essayCount,
        subject,
        'all',
        preferredIds
      );
      const finalQuestions =
        picked.selectedQuestions.length > 0 ? picked.selectedQuestions : generated;
      setAttachedQuestions(finalQuestions);

      const sharePct = Math.round(100 / activeTopics.length);
      if (!title.trim()) {
        setTitle(
          activeTopics.length === 1
            ? `Bài tập: ${activeTopics[0].title}`
            : `Bài tập ôn tập ${activeTopics.length} chủ đề (${sharePct}%/chủ đề)`
        );
      }
      if (!description.trim()) {
        setDescription(
          `Bài tập gồm ${finalQuestions.length} câu hỏi do Gemini AI biên soạn từ các chủ đề: ${activeTopics
            .map(t => t.title)
            .join(', ')} (tỷ lệ đều ${sharePct}% mỗi chủ đề).`
        );
      }

      success(
        `Gemini AI đã biên soạn ${generated.length} câu hỏi mới và phân bổ đều ${sharePct}%/chủ đề!`
      );
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Lỗi kết nối Gemini AI.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleAiSuggest = () => {
    if (activeTopics.length > 0) {
      const sharePct = Math.round(100 / activeTopics.length);
      setTitle(
        activeTopics.length === 1
          ? `Phiếu bài tập: ${activeTopics[0].title}`
          : `Phiếu bài tập tổng hợp: ${activeTopics.map(t => t.title).slice(0, 2).join(' & ')}`
      );
      setDescription(
        `Yêu cầu học sinh ôn tập và hoàn thành hệ thống câu hỏi phân bổ đều (${sharePct}% mỗi chủ đề) gồm: ${activeTopics
          .map(t => t.title)
          .join('; ')}. Khuyến khích trình bày các bước giải rõ ràng.`
      );
    } else {
      setTitle('Phiếu bài tập số 5: Ôn tập phép nhân, chia phân số và bài toán đố thực tế');
      setDescription(
        'Yêu cầu học sinh hoàn thành các câu hỏi trong phiếu: 1) Tính toán giá trị biểu thức; 2) Tìm x; 3) Bài toán ứng dụng tính diện tích và năng suất cây trồng. Khuyến khích trình bày từng bước rõ ràng.'
      );
    }
    info('Đã gợi ý tiêu đề và nội dung bài tập chuẩn 5512');
  };

  const saveAssignment = async (targetStatus: 'published' | 'draft') => {
    if (!title.trim() || !description.trim()) {
      warning('Vui lòng nhập đầy đủ tiêu đề và nội dung hướng dẫn bài tập.');
      return;
    }

    const targetClass = classes.find(c => c.id === classId);
    const className = targetClass ? targetClass.name.split(' - ')[0] : '6A1';

    const newAssignment: Assignment = {
      id: `asg-${Date.now()}`,
      classId,
      className,
      title,
      subject,
      description,
      createdAt: new Date().toISOString(),
      dueDate: `${dueDate}T${dueTime}:00Z`,
      maxScore,
      status: targetStatus,
      targetType,
      targetGroup: targetType === 'group' ? targetGroup : undefined,
      attachmentUrl: attachmentName ? '#' : undefined,
      totalSubmissions: 0,
      gradedCount: 0,
      topicId: activeTopics[0]?.id,
      topicIds: selectedTopicIds.length > 0 ? selectedTopicIds : undefined,
      topicTitle: activeTopics.length > 0 ? activeTopics.map(t => t.title).join('; ') : undefined,
      questions: attachedQuestions.length > 0 ? attachedQuestions : undefined,
      objectiveCount: attachedQuestions.filter(q => isObjectiveQuestion(q.type)).length || undefined,
      essayCount: attachedQuestions.filter(q => isEssayQuestion(q.type)).length || undefined
    };

    const assignments = StorageService.getAssignments();
    StorageService.setAssignments([newAssignment, ...assignments]);

    if (currentUser) {
      await AssignmentApi.createAssignment(currentUser, newAssignment).catch(() => {});
    }

    StorageService.addAuditLog({
      userName: currentUser?.name || 'Cô Trần Thị Mai Phương',
      userRole: currentUser?.role || 'TEACHER',
      action: targetStatus === 'published' ? 'Giao bài tập mới' : 'Lưu nháp bài tập',
      entity: 'Assignment',
      entityId: newAssignment.id,
      details: `${targetStatus === 'published' ? 'Giao' : 'Lưu nháp'} bài "${title}" cho lớp ${className}${
        attachedQuestions.length > 0 ? ` (${attachedQuestions.length} câu hỏi)` : ''
      }`
    });

    success(
      targetStatus === 'published'
        ? `Giao bài tập "${title}" thành công!`
        : `Đã lưu bản nháp bài tập "${title}"`
    );
    navigate('/teacher/assignments');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveAssignment('published');
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    const res = StorageService.addSubject(newSubjectName.trim());
    if (res.success) {
      setSubject(newSubjectName.trim());
      setNewSubjectName('');
      setIsAddSubjectOpen(false);
      success(res.message);
    } else {
      warning(res.message);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto pb-12">
      <Breadcrumb
        items={[
          { label: 'Danh sách bài tập', path: '/teacher/assignments' },
          { label: 'Giao bài tập mới' }
        ]}
      />

      <div>
        <button
          type="button"
          onClick={() => navigate('/teacher/assignments')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A9BCD5] hover:text-[#00D9FF] transition-colors mb-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách bài tập
        </button>
        <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">Giao Bài Tập Mới</h1>
        <p className="text-xs text-[#A9BCD5] mt-1">
          Thiết lập tiêu đề, liên kết chủ đề môn học để chia tỷ lệ câu hỏi đều, hạn nộp và đối tượng nhận bài
        </p>
      </div>

      {/* Quick link banner to Bank & Topic screen */}
      <CyberPanel className="bg-gradient-to-r from-[#0D2240] via-[#102746] to-[#0D2240] border-[#00D9FF]/45 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#00D9FF]/15 border border-[#00D9FF]/50 text-[#00D9FF] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-cyber font-bold text-[#F4F7FF]">
              Ra đề tự động chuyên sâu từ Ngân hàng câu hỏi &amp; Chủ đề buổi học (Màn 111)
            </h4>
            <p className="text-[11px] text-[#A9BCD5] mt-0.5">
              Cấu hình chi tiết mức độ nhận thức, xem trước từng câu và quy đổi thang điểm tự động.
            </p>
          </div>
        </div>
        <CyberButton
          type="button"
          variant="primary"
          size="sm"
          onClick={() => navigate('/teacher/assignments/create-from-bank')}
        >
          Tạo đề từ Ngân hàng ngay
        </CyberButton>
      </CyberPanel>

      <form onSubmit={handleSubmit} className="cyber-panel p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#245078] pb-3">
          <span className="text-xs font-cyber font-bold text-[#00D9FF] uppercase tracking-wider">
            Thông Tin Bài Tập
          </span>
          <CyberButton
            type="button"
            variant="outline"
            size="sm"
            icon={<Sparkles className="w-3.5 h-3.5 text-[#00D9FF]" />}
            onClick={handleAiSuggest}
          >
            Gợi ý nội dung
          </CyberButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#F4F7FF]">Môn học</label>
              <button
                type="button"
                onClick={() => setIsAddSubjectOpen(true)}
                className="text-[11px] font-bold text-[#00D9FF] hover:text-[#33E3FF] flex items-center gap-0.5 cursor-pointer hover:underline"
              >
                <Plus className="w-3 h-3" /> Thêm môn
              </button>
            </div>
            <select
              value={subject}
              onChange={e => {
                if (e.target.value === '__ADD_NEW__') {
                  setIsAddSubjectOpen(true);
                } else {
                  setSubject(e.target.value);
                  setSelectedTopicIds([]);
                }
              }}
              className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none font-medium text-[#F4F7FF] cursor-pointer"
            >
              {StorageService.getSubjects().map(s => (
                <option key={s} value={s} className="bg-[#0D2240] text-[#F4F7FF]">
                  {s}
                </option>
              ))}
              <option disabled className="bg-[#0D2240]">
                ──────────
              </option>
              <option value="__ADD_NEW__" className="bg-[#0D2240] text-[#00D9FF] font-bold">
                + Thêm môn học mới...
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Giao cho lớp</label>
            <select
              value={classId}
              onChange={e => setClassId(e.target.value)}
              className="w-full text-xs font-medium bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none"
            >
              {classes.map(c => (
                <option key={c.id} value={c.id} className="bg-[#0D2240] text-[#F4F7FF]">
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Những chủ đề thuộc môn {subject} */}
        <div className="p-4 bg-[#102746] border border-[#00D9FF]/45 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#245078] pb-2.5">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#00D9FF]" />
              <span className="text-xs font-cyber font-bold text-[#00D9FF] uppercase tracking-wider">
                Những chủ đề thuộc môn {subject}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-[#A9BCD5]">
                <span>Trắc nghiệm:</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={objectiveCount}
                  onChange={e => setObjectiveCount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-14 px-2 py-1 text-xs font-mono font-bold text-center bg-[#081A35] text-[#00D9FF] border border-[#245078] outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[#A9BCD5]">
                <span>Tự luận:</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={essayCount}
                  onChange={e => setEssayCount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-14 px-2 py-1 text-xs font-mono font-bold text-center bg-[#081A35] text-[#C79BFF] border border-[#245078] outline-none"
                />
              </label>
            </div>
          </div>

          {availableTopics.length === 0 ? (
            <p className="text-xs text-[#A9BCD5]">
              Chưa có chủ đề nào cho môn {subject}. Hãy tạo chủ đề mới ở mục Quản lý chủ đề.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
              {availableTopics.map(t => {
                const checked = selectedTopicIds.includes(t.id);
                const qList = StorageService.getQuestionsForTopic(t.id, subject);
                const objCnt = qList.filter(q => isObjectiveQuestion(q.type)).length;
                const essCnt = qList.filter(q => isEssayQuestion(q.type)).length;
                return (
                  <div
                    key={t.id}
                    onClick={() => handleToggleTopic(t.id)}
                    className={`p-2.5 border text-xs cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                      checked
                        ? 'bg-[#00D9FF]/15 border-[#00D9FF] text-[#F4F7FF]'
                        : 'bg-[#081A35] border-[#245078] text-[#A9BCD5] hover:bg-[#16365B]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {}}
                        className="accent-[#00D9FF] shrink-0"
                      />
                      <span className="truncate font-medium">{t.title}</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#00D9FF] shrink-0">
                      {objCnt}TN / {essCnt}TL
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {activeTopics.length > 0 && (
            <div className="p-3 bg-[#081A35] border border-[#245078] space-y-2 text-xs">
              <div className="text-[#18D9A0] font-bold">
                {activeTopics.length === 1
                  ? 'Tỷ lệ phân bổ: 100% câu hỏi thuộc chủ đề đã chọn'
                  : `Đã chọn ${activeTopics.length} chủ đề → Chia đều ${Math.round(
                      100 / activeTopics.length
                    )}% mỗi chủ đề`}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {proportionalAllocations.map(a => (
                  <span
                    key={a.topic.id}
                    className="text-[10px] font-mono px-2 py-0.5 bg-[#00D9FF]/10 border border-[#00D9FF]/35 text-[#00D9FF]"
                  >
                    {a.topic.title.slice(0, 20)}: {a.objectiveQuota} TN + {a.essayQuota} TL ({a.sharePercent}%)
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <CyberButton
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={<Wand2 className="w-3.5 h-3.5" />}
                  onClick={handlePickFromTopics}
                >
                  Lấy Câu Hỏi Theo Tỷ Lệ
                </CyberButton>
                <CyberButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<Sparkles className={`w-3.5 h-3.5 ${isGeneratingAi ? 'animate-spin' : ''}`} />}
                  disabled={isGeneratingAi}
                  onClick={handleGenerateTopicQuestionsWithAi}
                >
                  {isGeneratingAi ? 'Gemini AI đang tạo câu hỏi...' : 'Gemini AI Tạo & Chia Đều'}
                </CyberButton>
              </div>
            </div>
          )}

          {attachedQuestions.length > 0 && (
            <div className="p-3 bg-[#081A35] border border-[#18D9A0]/45 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#18D9A0]">
                  ✓ Đã đính kèm {attachedQuestions.length} câu hỏi vào bài tập
                </span>
                <button
                  type="button"
                  onClick={() => setAttachedQuestions([])}
                  className="text-[11px] text-[#FF4D9D] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Gỡ bộ câu hỏi
                </button>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {attachedQuestions.map((q, idx) => (
                  <div key={q.id + idx} className="text-[11px] text-[#A9BCD5] bg-[#102746] px-2.5 py-2 border border-[#245078] space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-[#00D9FF] mr-1.5">Câu {idx + 1}:</span>
                        <MathRenderer text={q.prompt} className="text-[#F4F7FF] font-medium" />
                      </div>
                      {q.tags?.includes('Gemini AI') && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 bg-[#A45CFF]/20 border border-[#A45CFF]/45 text-[#C79BFF] shrink-0">
                          Gemini AI
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#A9BCD5]">
                      [{q.topic}] · {isObjectiveQuestion(q.type) ? 'Trắc nghiệm' : 'Tự luận'} · {q.cognitiveLevel || q.difficulty}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Tiêu đề bài tập *</label>
          <input
            type="text"
            required
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="VD: Phiếu bài tập số 5: Phép cộng và trừ phân số"
            className="w-full text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Nội dung hướng dẫn bài làm *</label>
          <textarea
            rows={4}
            required
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Mô tả chi tiết yêu cầu bài tập, cách trình bày và lưu ý..."
            className="w-full text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] rounded-sm p-3 outline-none"
          />
        </div>

        {/* Target and dates */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Đối tượng giao</label>
            <select
              value={targetType}
              onChange={e => setTargetType(e.target.value as 'all' | 'group' | 'individual')}
              className="w-full text-xs font-medium bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none"
            >
              <option value="all" className="bg-[#0D2240]">
                Toàn bộ lớp
              </option>
              <option value="group" className="bg-[#0D2240]">
                Theo nhóm / tổ
              </option>
              <option value="individual" className="bg-[#0D2240]">
                Cá nhân học sinh
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Hạn nộp (Ngày)</label>
            <input
              type="date"
              value={dueDate}
              onChange={e => setDueDate(e.target.value)}
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Thang điểm</label>
            <input
              type="number"
              min={1}
              max={100}
              value={maxScore}
              onChange={e => setMaxScore(Number(e.target.value))}
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none font-mono"
            />
          </div>
        </div>

        {/* Attachment upload */}
        <div>
          <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
            Đính kèm tài liệu / Phiếu bài tập
          </label>
          <div className="flex items-center gap-3 flex-wrap">
            <input
              type="file"
              onChange={e => setAttachmentName(e.target.files?.[0]?.name || '')}
              className="text-xs text-[#A9BCD5] file:mr-3 file:py-2 file:px-3 file:border file:border-[#00D9FF]/50 file:text-xs file:font-semibold file:bg-[#0D2240] file:text-[#00D9FF] hover:file:bg-[#16365B] file:cursor-pointer"
            />
            {attachmentName && (
              <span className="text-xs text-[#18D9A0] font-medium">✓ Đã đính kèm: {attachmentName}</span>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-[#245078] flex items-center justify-between gap-3">
          <CyberButton
            type="button"
            variant="outline"
            size="md"
            onClick={() => saveAssignment('draft')}
          >
            Lưu bản nháp
          </CyberButton>

          <CyberButton
            type="submit"
            variant="primary"
            size="md"
            icon={<Check className="w-4 h-4" />}
          >
            Phát Hành Bài Tập
          </CyberButton>
        </div>
      </form>

      <Modal
        isOpen={isAddSubjectOpen}
        onClose={() => setIsAddSubjectOpen(false)}
        title="Thêm Môn Học Mới"
        maxWidth="sm"
      >
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Tên môn học</label>
            <input
              type="text"
              required
              autoFocus
              value={newSubjectName}
              onChange={e => setNewSubjectName(e.target.value)}
              placeholder="VD: Tin học ứng dụng"
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#245078]">
            <CyberButton type="button" variant="outline" size="sm" onClick={() => setIsAddSubjectOpen(false)}>
              Hủy
            </CyberButton>
            <CyberButton type="submit" variant="primary" size="sm">
              Thêm môn
            </CyberButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
