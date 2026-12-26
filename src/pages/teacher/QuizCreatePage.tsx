import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Sparkles,
  BookOpen,
  Wand2,
  GripVertical,
  Trash2,
  Edit3,
  Eye,
  AlertTriangle,
  SlidersHorizontal,
  Settings,
  Save,
  Search,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { StorageService } from '../../services/storage';
import { QuizApi } from '../../services/quizApi';
import {
  QUIZ_COGNITIVE_LEVELS,
  QUIZ_QUESTION_TYPE_LABELS,
  QuizCognitiveLevel,
  QuizQuestionSnapshot,
  QuizQuestionType,
  QuizSettings,
} from '../../types/quizDomain';
import type { Question } from '../../types';
import {
  computeCognitiveQuotas,
  computeQuizTopicAllocations,
  distributeQuizPoints,
  mapBankQuestionTypeToQuizType,
  normalizeQuestionCognitiveLevel,
  selectQuizQuestionsControlled,
} from '../../utils/quizDistribution';
import { Modal } from '../../components/common/Modal';
import { MathRenderer } from '../../components/common/MathRenderer';
import { CyberButton, CyberPanel, Breadcrumb } from '../../components/cyber';
import { QuizQuestionEditorModal } from '../../components/quiz/QuizQuestionEditorModal';
import { QuizAiGeneratorModal } from '../../components/quiz/QuizAiGeneratorModal';

const STEPS = [
  { num: 1, label: 'Thông tin chung' },
  { num: 2, label: 'Cấu hình câu hỏi' },
  { num: 3, label: 'Chọn & soạn câu hỏi' },
  { num: 4, label: 'Cài đặt làm bài' },
  { num: 5, label: 'Xem trước & phát hành' },
];

const ALL_TYPES = Object.keys(QUIZ_QUESTION_TYPE_LABELS) as QuizQuestionType[];

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function toLocalDatetimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function convertClientBankQuestionToSnapshot(
  q: Question,
  points: number,
  orderIndex: number
): QuizQuestionSnapshot {
  const now = new Date().toISOString();
  const qType = mapBankQuestionTypeToQuizType(q.type);
  const cog = normalizeQuestionCognitiveLevel(q);

  const snap: QuizQuestionSnapshot = {
    id: makeLocalId('qq'),
    sourceQuestionId: q.id,
    quizId: 'draft',
    version: 1,
    orderIndex,
    type: qType,
    topicId: q.topicId,
    topic: q.topic || 'Chủ đề chung',
    cognitiveLevel: cog,
    prompt: q.prompt || '',
    points,
    explanation: q.explanation || '',
    aiGenerated: q.tags?.includes('Gemini AI') || false,
    createdAt: now,
    updatedAt: now,
  };

  if (qType === 'single_choice' || qType === 'multiple_choice') {
    const opts = (q.options || []).map((text, idx) => ({
      id: makeLocalId(`opt${idx}`),
      text,
    }));
    snap.options = opts;
    const rawAns = Array.isArray(q.correctAnswer)
      ? q.correctAnswer.map(String)
      : String(q.correctAnswer ?? '0').split(/[,\s;/]+/);
    const correctIds: string[] = [];
    for (const token of rawAns) {
      const clean = token.trim().toUpperCase();
      if (!clean) continue;
      if (/^[A-Z]$/.test(clean)) {
        const idx = clean.charCodeAt(0) - 65;
        if (opts[idx]) correctIds.push(opts[idx].id);
      } else {
        const idx = parseInt(clean, 10);
        if (!Number.isNaN(idx) && opts[idx]) correctIds.push(opts[idx].id);
      }
    }
    snap.correctOptionIds =
      correctIds.length > 0 ? Array.from(new Set(correctIds)) : opts[0] ? [opts[0].id] : [];
    if (qType === 'single_choice' && snap.correctOptionIds.length > 1) {
      snap.correctOptionIds = [snap.correctOptionIds[0]];
    }
    snap.multiChoiceGrading = qType === 'multiple_choice' ? 'partial' : 'all_or_nothing';
  } else if (qType === 'true_false') {
    snap.statements = (q.options || ['Đúng', 'Sai']).map((text, idx) => ({
      id: makeLocalId(`tf${idx}`),
      text,
      isTrue:
        String(q.correctAnswer ?? '')
          .toLowerCase()
          .includes('đúng') ||
        String(q.correctAnswer ?? '')
          .split(',')
          .map((s) => s.trim())
          .includes(String(idx)),
    }));
  } else if (qType === 'matching') {
    snap.matchingPairs = (q.matchingPairs || []).map((p, idx) => ({
      id: makeLocalId(`mp${idx}`),
      left: p.left,
      right: p.right,
    }));
  } else if (qType === 'ordering') {
    const items = (q.options || []).map((text, idx) => ({
      id: makeLocalId(`ord${idx}`),
      text,
    }));
    snap.orderingItems = items;
    snap.correctOrderIds = items.map((i) => i.id);
  } else if (qType === 'numeric') {
    snap.numericAnswer = String(
      Array.isArray(q.correctAnswer) ? q.correctAnswer[0] : q.correctAnswer ?? ''
    ).trim();
    snap.numericTolerance = 0;
  } else if (qType === 'fill_blank' || qType === 'short_answer') {
    snap.acceptedAnswers = Array.isArray(q.correctAnswer)
      ? q.correctAnswer.map(String)
      : [String(q.correctAnswer ?? '').trim()].filter(Boolean);
  } else if (qType === 'essay') {
    snap.sampleAnswer = String(
      Array.isArray(q.correctAnswer) ? q.correctAnswer.join('\n') : q.correctAnswer ?? ''
    );
    snap.rubric = q.explanation || '';
  }

  return snap;
}

export const QuizCreatePage: React.FC = () => {
  const { id: editQuizId } = useParams<{ id?: string }>();
  const isEditMode = Boolean(editQuizId);
  const { currentUser } = useAuth();
  const { classes, currentClass } = useClass();
  const { success, warning, error: toastError, info } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Step 1: General Info
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState(
    'Đọc kỹ đề bài trước khi chọn đáp án. Hệ thống tự động lưu bài làm sau mỗi thay đổi.'
  );
  const [subject, setSubject] = useState('Toán học');
  const [gradeLevel, setGradeLevel] = useState<number>(currentClass?.gradeLevel || 6);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([
    currentClass?.id || 'class-6a1',
  ]);
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [durationMinutes, setDurationMinutes] = useState<number>(15);
  const [startAt, setStartAt] = useState(() => toLocalDatetimeInput(new Date().toISOString()));
  const [endAt, setEndAt] = useState(() =>
    toLocalDatetimeInput(new Date(Date.now() + 7 * 86400000).toISOString())
  );
  const [maxScore, setMaxScore] = useState<number>(10);
  const [joinMode, setJoinMode] = useState<'assigned' | 'live'>('assigned');

  // Step 2: Question Configuration & Allocation
  const [allocationMode, setAllocationMode] = useState<'even' | 'custom'>('even');
  const [customWeights, setCustomWeights] = useState<Record<string, number>>({});
  const [typeCounts, setTypeCounts] = useState<Partial<Record<QuizQuestionType, number>>>({
    single_choice: 6,
    multiple_choice: 2,
    numeric: 2,
  });
  const [cognitiveMode, setCognitiveMode] = useState<'count' | 'percent'>('percent');
  const [cognitiveDistribution, setCognitiveDistribution] = useState<
    Record<QuizCognitiveLevel, number>
  >({
    'Nhận biết': 30,
    'Thông hiểu': 40,
    'Vận dụng': 20,
    'Vận dụng cao': 10,
  });
  const [randomSeed, setRandomSeed] = useState<number>(() => Math.floor(Date.now() % 100000));

  // Step 3: Questions Snapshot List
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionSnapshot[]>([]);
  const [bankFilterKeyword, setBankFilterKeyword] = useState('');
  const [bankFilterType, setBankFilterType] = useState<string>('all');
  const [bankFilterCog, setBankFilterCog] = useState<string>('all');
  const [bankFilterTopic, setBankFilterTopic] = useState<string>('all');
  const [bankSelectedIds, setBankSelectedIds] = useState<Set<string>>(new Set());
  const [bankRefresh, setBankRefresh] = useState(0);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);

  // Modals
  const [isAddSubjectOpen, setIsAddSubjectOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuizQuestionSnapshot | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  // Step 4: Settings
  const [settings, setSettings] = useState<QuizSettings>({
    shuffleQuestions: true,
    shuffleOptions: true,
    displayMode: 'one_by_one',
    allowBackNavigation: true,
    allowFlagReview: true,
    autoSubmitOnTimeout: true,
    showScoreAfterSubmit: true,
    showCorrectAnswers: true,
    showExplanations: true,
    allowRetry: true,
    maxAttempts: 2,
    showLeaderboard: true,
    joinPasscode: '',
    hasPasscode: false,
    multiChoiceGrading: 'partial',
    numericToleranceDefault: 0,
  });

  // Load existing quiz when editing
  useEffect(() => {
    if (!editQuizId || !currentUser) return;
    setLoadingEdit(true);
    QuizApi.getDetail(currentUser, editQuizId)
      .then(({ quiz, questions }) => {
        setTitle(quiz.title);
        setDescription(quiz.description || '');
        setInstructions(quiz.instructions || '');
        setSubject(quiz.subject);
        setGradeLevel(quiz.gradeLevel || 6);
        setSelectedClassIds(quiz.classIds || ['class-6a1']);
        setSelectedTopicIds(quiz.topicIds || []);
        setDurationMinutes(quiz.durationMinutes || 15);
        setStartAt(toLocalDatetimeInput(quiz.startAt));
        setEndAt(toLocalDatetimeInput(quiz.endAt));
        setMaxScore(quiz.maxScore || 10);
        setJoinMode(quiz.joinMode || 'assigned');
        setSettings({
          ...quiz.settings,
          joinPasscode: '', // never pre-fill hashed passcode
        });
        if (quiz.allocationConfig) {
          setAllocationMode(quiz.allocationConfig.mode || 'even');
          setTypeCounts(quiz.allocationConfig.typeCounts || {});
          setCognitiveMode(quiz.allocationConfig.cognitiveMode || 'percent');
          setCognitiveDistribution(
            quiz.allocationConfig.cognitiveDistribution || {
              'Nhận biết': 30,
              'Thông hiểu': 40,
              'Vận dụng': 20,
              'Vận dụng cao': 10,
            }
          );
          const cw: Record<string, number> = {};
          quiz.allocationConfig.topics?.forEach((t) => {
            cw[t.topicId] = t.weightPercent;
          });
          setCustomWeights(cw);
          if (quiz.allocationConfig.randomSeed) {
            setRandomSeed(quiz.allocationConfig.randomSeed);
          }
        }
        setQuizQuestions(questions || []);
      })
      .catch((err: unknown) => {
        toastError(err instanceof Error ? err.message : 'Không tải được dữ liệu Quiz.');
      })
      .finally(() => setLoadingEdit(false));
  }, [editQuizId, currentUser]);

  const allBankQuestions = useMemo(
    () => StorageService.getQuestions(),
    [bankRefresh]
  );

  const availableTopics = useMemo(() => {
    const all = StorageService.getLessonTopics().filter(
      (t) => t.status !== 'archived' && t.subject.toLowerCase() === subject.toLowerCase()
    );
    const forClasses = all.filter((t) => selectedClassIds.includes(t.classId));
    return forClasses.length > 0 ? forClasses : all;
  }, [subject, selectedClassIds, bankRefresh]);

  const activeTopics = useMemo(
    () => availableTopics.filter((t) => selectedTopicIds.includes(t.id)),
    [availableTopics, selectedTopicIds]
  );

  const totalTargetQuestions = useMemo(() => {
    const sum = Object.values(typeCounts).reduce(
      (s, v) => s + Math.max(0, Math.floor(Number(v) || 0)),
      0
    );
    return Math.max(1, sum);
  }, [typeCounts]);

  const topicAllocations = useMemo(
    () =>
      computeQuizTopicAllocations(
        activeTopics.map((t) => ({ id: t.id, title: t.title })),
        totalTargetQuestions,
        allocationMode,
        customWeights
      ),
    [activeTopics, totalTargetQuestions, allocationMode, customWeights]
  );

  const cognitiveQuotas = useMemo(
    () => computeCognitiveQuotas(totalTargetQuestions, cognitiveMode, cognitiveDistribution),
    [totalTargetQuestions, cognitiveMode, cognitiveDistribution]
  );

  // Live availability & missing-slot report (does NOT modify quizQuestions)
  const selectionPreview = useMemo(
    () =>
      selectQuizQuestionsControlled({
        bankQuestions: allBankQuestions,
        topics: activeTopics,
        subject,
        topicAllocations,
        typeCounts,
        cognitiveQuotas,
        seed: randomSeed,
      }),
    [allBankQuestions, activeTopics, subject, topicAllocations, typeCounts, cognitiveQuotas, randomSeed]
  );

  const filteredBankQuestions = useMemo(() => {
    const kw = bankFilterKeyword.trim().toLowerCase();
    return allBankQuestions.filter((q) => {
      if (subject && q.subject.toLowerCase() !== subject.toLowerCase()) return false;
      if (bankFilterType !== 'all' && mapBankQuestionTypeToQuizType(q.type) !== bankFilterType) {
        return false;
      }
      if (bankFilterCog !== 'all' && normalizeQuestionCognitiveLevel(q) !== bankFilterCog) {
        return false;
      }
      if (bankFilterTopic !== 'all' && q.topicId !== bankFilterTopic && q.topic !== bankFilterTopic) {
        return false;
      }
      if (
        kw &&
        !q.prompt.toLowerCase().includes(kw) &&
        !(q.topic || '').toLowerCase().includes(kw)
      ) {
        return false;
      }
      return true;
    });
  }, [allBankQuestions, subject, bankFilterKeyword, bankFilterType, bankFilterCog, bankFilterTopic]);

  const totalPointsInQuiz = useMemo(
    () =>
      Math.round(quizQuestions.reduce((s, q) => s + (Number(q.points) || 0), 0) * 100) / 100,
    [quizQuestions]
  );

  const handleToggleClass = (classId: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(classId)
        ? prev.length > 1
          ? prev.filter((x) => x !== classId)
          : prev
        : [...prev, classId]
    );
  };

  const handleToggleTopic = (topicId: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(topicId) ? prev.filter((x) => x !== topicId) : [...prev, topicId]
    );
  };

  const handleDistributePointsEvenly = (list: QuizQuestionSnapshot[] = quizQuestions) => {
    const pts = distributeQuizPoints(list.length, maxScore);
    const updated = list.map((q, idx) => ({ ...q, orderIndex: idx + 1, points: pts[idx] ?? 1 }));
    setQuizQuestions(updated);
    return updated;
  };

  const handleApplyControlledRandomPick = () => {
    if (activeTopics.length === 0) {
      warning('Vui lòng chọn ít nhất 1 chủ đề ở Bước 1 trước khi phân bổ ngẫu nhiên.');
      return;
    }
    const nextSeed = Math.floor(Math.random() * 100000);
    setRandomSeed(nextSeed);
    const result = selectQuizQuestionsControlled({
      bankQuestions: allBankQuestions,
      topics: activeTopics,
      subject,
      topicAllocations,
      typeCounts,
      cognitiveQuotas,
      seed: nextSeed,
    });
    const pts = distributeQuizPoints(result.selectedQuestions.length, maxScore);
    const snaps = result.selectedQuestions.map((q, idx) =>
      convertClientBankQuestionToSnapshot(q, pts[idx] ?? 1, idx + 1)
    );
    setQuizQuestions(snaps);
    if (result.totalMissing > 0) {
      info(
        `Đã chọn ${snaps.length}/${result.totalRequired} câu theo đúng tỷ lệ chủ đề. Còn thiếu ${result.totalMissing} câu — bạn có thể bấm "Gemini AI" để bù đúng phần thiếu.`
      );
    } else {
      success(`Đã chọn đủ ${snaps.length} câu hỏi không trùng lặp theo thuật toán phần dư lớn nhất!`);
    }
  };

  const handleAddBankSelected = () => {
    const chosen = allBankQuestions.filter((q) => bankSelectedIds.has(q.id));
    if (chosen.length === 0) return;

    if (replaceIndex !== null && quizQuestions[replaceIndex]) {
      const replacement = convertClientBankQuestionToSnapshot(
        chosen[0],
        quizQuestions[replaceIndex].points,
        replaceIndex + 1
      );
      setQuizQuestions((prev) =>
        prev.map((item, idx) => (idx === replaceIndex ? replacement : item))
      );
      setReplaceIndex(null);
      setBankSelectedIds(new Set());
      success(`Đã thay thế Câu ${replaceIndex + 1}.`);
      return;
    }

    const existingSourceIds = new Set(quizQuestions.map((q) => q.sourceQuestionId).filter(Boolean));
    const fresh = chosen.filter((q) => !existingSourceIds.has(q.id));
    if (fresh.length === 0) {
      warning('Các câu hỏi được chọn đã có sẵn trong đề.');
      return;
    }
    const snaps = fresh.map((q, idx) =>
      convertClientBankQuestionToSnapshot(q, 1, quizQuestions.length + idx + 1)
    );
    handleDistributePointsEvenly([...quizQuestions, ...snaps]);
    setBankSelectedIds(new Set());
    success(`Đã thêm ${snaps.length} câu hỏi từ ngân hàng vào đề.`);
  };

  const handleApproveAiQuestions = (
    approved: QuizQuestionSnapshot[],
    saveToBank: boolean,
    mode: 'append' | 'replace'
  ) => {
    if (saveToBank) {
      const currentBank = StorageService.getQuestions();
      const newBankEntries: Question[] = approved.map((aq) => ({
        id: makeLocalId('q-ai'),
        subject,
        gradeLevel,
        topic: aq.topic,
        topicId: aq.topicId,
        type: (aq.type === 'numeric' ? 'short_answer' : aq.type) as Question['type'],
        prompt: aq.prompt,
        options: aq.options?.map((o) => o.text) || aq.orderingItems?.map((o) => o.text),
        matchingPairs: aq.matchingPairs?.map((p) => ({ left: p.left, right: p.right })),
        correctAnswer:
          aq.type === 'single_choice' || aq.type === 'multiple_choice'
            ? (aq.correctOptionIds || [])
                .map((id) => aq.options?.findIndex((o) => o.id === id) ?? -1)
                .filter((i) => i >= 0)
                .map(String)
            : aq.numericAnswer || aq.acceptedAnswers?.[0] || aq.sampleAnswer || '',
        explanation: aq.explanation,
        difficulty: aq.cognitiveLevel,
        cognitiveLevel: aq.cognitiveLevel,
        tags: ['Gemini AI', subject, `Khối ${gradeLevel}`],
        status: 'approved',
      }));
      StorageService.setQuestions([...newBankEntries, ...currentBank]);
      setBankRefresh((c) => c + 1);
    }

    const baseList = mode === 'replace' ? approved : [...quizQuestions, ...approved];
    handleDistributePointsEvenly(baseList);
    success(`Đã đưa ${approved.length} câu hỏi AI vào đề kiểm tra${saveToBank ? ' và lưu vào Ngân hàng' : ''}!`);
  };

  const handleSaveQuiz = async (targetStatus: 'draft' | 'scheduled' | 'live') => {
    if (!title.trim()) {
      warning('Vui lòng nhập tiêu đề bài kiểm tra ở Bước 1.');
      setStep(1);
      return;
    }
    if ((targetStatus === 'live' || targetStatus === 'scheduled') && quizQuestions.length === 0) {
      warning('Vui lòng thêm ít nhất 1 câu hỏi ở Bước 3 trước khi phát hành.');
      setStep(3);
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description,
        instructions,
        subject,
        gradeLevel,
        topicIds: selectedTopicIds,
        topicTitles: activeTopics.map((t) => t.title),
        classIds: selectedClassIds,
        durationMinutes,
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        maxScore,
        joinMode,
        status: targetStatus,
        settings,
        allocationConfig: {
          mode: allocationMode,
          topics: topicAllocations,
          typeCounts,
          cognitiveMode,
          cognitiveDistribution,
          totalTargetQuestions,
          randomSeed,
        },
        questions: quizQuestions.map((q, idx) => ({ ...q, orderIndex: idx + 1 })),
      };

      if (isEditMode && editQuizId) {
        await QuizApi.update(currentUser, editQuizId, payload);
        success(
          targetStatus === 'draft'
            ? 'Đã lưu cập nhật bản nháp Quiz.'
            : 'Đã cập nhật & phát hành phiên bản mới của Quiz!'
        );
      } else {
        await QuizApi.create(currentUser, payload);
        success(
          targetStatus === 'draft'
            ? `Đã lưu bản nháp "${title}".`
            : `Đã phát hành bài kiểm tra "${title}" thành công!`
        );
      }
      navigate('/teacher/quizzes');
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Lỗi lưu bài kiểm tra.');
    } finally {
      setIsSaving(false);
    }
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

  const handleDropQuestion = (targetIdx: number) => {
    if (dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null);
      return;
    }
    const next = [...quizQuestions];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIdx, 0, moved);
    setQuizQuestions(next.map((q, idx) => ({ ...q, orderIndex: idx + 1 })));
    setDragIndex(null);
  };

  if (loadingEdit) {
    return (
      <div className="py-16 text-center text-xs text-[#A9BCD5]">
        Đang tải dữ liệu bài kiểm tra...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      <Breadcrumb
        items={[
          { label: 'Bài kiểm tra & Quiz', path: '/teacher/quizzes' },
          { label: isEditMode ? 'Chỉnh sửa bài kiểm tra' : 'Tạo bài kiểm tra mới' },
        ]}
      />

      <div>
        <button
          type="button"
          onClick={() => navigate('/teacher/quizzes')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A9BCD5] hover:text-[#00D9FF] transition-colors mb-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách kiểm tra
        </button>
        <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
          {isEditMode ? 'Chỉnh Sửa Bài Kiểm Tra / Quiz' : 'Tạo Bài Kiểm Tra / Quiz Mới'}
        </h1>
        <p className="text-xs text-[#A9BCD5] mt-1">
          Chọn chủ đề môn học để phân bổ tỷ lệ câu hỏi tự động (100% / 50% / 25%...), hoặc tùy chọn câu hỏi từ ngân hàng đề
        </p>
      </div>

      {/* 5-Step Progress Indicator */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {STEPS.map((s) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`p-2.5 border text-left transition-all cursor-pointer ${
                active
                  ? 'bg-[#00D9FF]/15 border-[#00D9FF] text-[#F4F7FF]'
                  : done
                  ? 'bg-[#18D9A0]/10 border-[#18D9A0]/45 text-[#18D9A0]'
                  : 'bg-[#081A35] border-[#245078] text-[#A9BCD5] hover:bg-[#102746]'
              }`}
            >
              <div className="text-[10px] font-mono uppercase opacity-80">Bước {s.num}</div>
              <div className="text-xs font-bold truncate">{s.label}</div>
            </button>
          );
        })}
      </div>

      {/* ==================== STEP 1: THÔNG TIN CHUNG ==================== */}
      {step === 1 && (
        <CyberPanel surface="card" padding="lg" className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
              Tiêu đề bài kiểm tra *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Kiểm tra 15 phút: Ôn tập chương 5 Phân số"
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Mô tả ngắn</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mục tiêu và phạm vi kiến thức..."
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Hướng dẫn làm bài</label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#F4F7FF]">Môn học</label>
                <button
                  type="button"
                  onClick={() => setIsAddSubjectOpen(true)}
                  className="text-[11px] text-[#00D9FF] hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Thêm
                </button>
              </div>
              <select
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setSelectedTopicIds([]);
                }}
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2.5 outline-none"
              >
                {StorageService.getSubjects().map((s) => (
                  <option key={s} value={s} className="bg-[#0D2240]">
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Khối lớp</label>
              <select
                value={gradeLevel}
                onChange={(e) => setGradeLevel(Number(e.target.value))}
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2.5 outline-none"
              >
                {[6, 7, 8, 9, 10, 11, 12].map((g) => (
                  <option key={g} value={g} className="bg-[#0D2240]">
                    Khối {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Thời gian (phút)</label>
              <input
                type="number"
                min={1}
                max={240}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Math.max(1, Number(e.target.value) || 15))}
                className="w-full text-xs font-mono bg-[#081A35] text-[#00D9FF] border border-[#245078] p-2.5 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Tổng điểm</label>
              <input
                type="number"
                min={1}
                max={100}
                value={maxScore}
                onChange={(e) => setMaxScore(Math.max(1, Number(e.target.value) || 10))}
                className="w-full text-xs font-mono bg-[#081A35] text-[#18D9A0] border border-[#245078] p-2.5 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Thời gian bắt đầu</label>
              <input
                type="datetime-local"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Thời hạn nộp bài</label>
              <input
                type="datetime-local"
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Số lần làm</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={settings.maxAttempts}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      maxAttempts: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                      allowRetry: (Number(e.target.value) || 1) > 1,
                    }))
                  }
                  className="w-full text-xs font-mono bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Chế độ</label>
                <select
                  value={joinMode}
                  onChange={(e) => setJoinMode(e.target.value as 'assigned' | 'live')}
                  className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
                >
                  <option value="assigned">Giao bài</option>
                  <option value="live">Trực tiếp</option>
                </select>
              </div>
            </div>
          </div>

          {/* Multi-class assignment */}
          <div>
            <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
              Giao cho các lớp (có thể chọn nhiều lớp)
            </label>
            <div className="flex flex-wrap gap-2">
              {classes.map((c) => {
                const checked = selectedClassIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleToggleClass(c.id)}
                    className={`px-3 py-1.5 text-xs border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#00D9FF]/20 border-[#00D9FF] text-[#F4F7FF] font-bold'
                        : 'bg-[#081A35] border-[#245078] text-[#A9BCD5] hover:bg-[#102746]'
                    }`}
                  >
                    {checked ? '✓ ' : ''}{c.name.split(' - ')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Topic selection */}
          <div className="p-4 bg-[#102746] border border-[#00D9FF]/40 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-cyber font-bold text-[#00D9FF] uppercase">
              <BookOpen className="w-4 h-4" />
              Chủ đề kiến thức thuộc môn {subject}
            </div>
            {availableTopics.length === 0 ? (
              <p className="text-xs text-[#A9BCD5]">
                Chưa có chủ đề cho môn {subject}. Bạn vẫn có thể sang Bước 3 để chọn trực tiếp từ ngân hàng hoặc tạo bằng AI.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {availableTopics.map((t) => {
                  const checked = selectedTopicIds.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`p-2.5 border text-xs flex items-center gap-2 cursor-pointer ${
                        checked
                          ? 'bg-[#00D9FF]/15 border-[#00D9FF] text-[#F4F7FF]'
                          : 'bg-[#081A35] border-[#245078] text-[#A9BCD5] hover:bg-[#16365B]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleTopic(t.id)}
                        className="accent-[#00D9FF]"
                      />
                      <span className="truncate">{t.title}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </CyberPanel>
      )}

      {/* ==================== STEP 2: CẤU HÌNH CÂU HỎI ==================== */}
      {step === 2 && (
        <CyberPanel surface="card" padding="lg" className="space-y-6">
          {/* 9 Question types */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-cyber font-bold text-[#00D9FF] uppercase flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4" /> Cấu hình số lượng theo 9 dạng câu hỏi
              </h2>
              <span className="text-xs font-mono text-[#18D9A0]">
                Tổng câu mục tiêu: <strong>{totalTargetQuestions} câu</strong>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {ALL_TYPES.map((qType) => (
                <div
                  key={qType}
                  className="p-2.5 bg-[#081A35] border border-[#245078] flex items-center justify-between gap-2"
                >
                  <span className="text-xs text-[#F4F7FF] truncate">
                    {QUIZ_QUESTION_TYPE_LABELS[qType]}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={typeCounts[qType] || 0}
                    onChange={(e) =>
                      setTypeCounts((prev) => ({
                        ...prev,
                        [qType]: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-16 text-xs font-mono text-center bg-[#102746] text-[#00D9FF] border border-[#245078] p-1 outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Cognitive levels */}
          <div className="space-y-3 pt-4 border-t border-[#245078]">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-cyber font-bold text-[#C79BFF] uppercase">
                Phân bổ mức độ nhận thức
              </h3>
              <div className="flex border border-[#245078]">
                {(['percent', 'count'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCognitiveMode(m)}
                    className={`px-3 py-1 text-[11px] cursor-pointer ${
                      cognitiveMode === m
                        ? 'bg-[#A45CFF]/25 text-[#F4F7FF] font-bold'
                        : 'bg-[#081A35] text-[#A9BCD5]'
                    }`}
                  >
                    {m === 'percent' ? 'Theo %' : 'Theo số câu'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {QUIZ_COGNITIVE_LEVELS.map((lvl) => (
                <div key={lvl} className="p-3 bg-[#081A35] border border-[#245078] space-y-1.5">
                  <div className="text-xs font-semibold text-[#F4F7FF]">{lvl}</div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={cognitiveDistribution[lvl]}
                      onChange={(e) =>
                        setCognitiveDistribution((prev) => ({
                          ...prev,
                          [lvl]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full text-xs font-mono bg-[#102746] text-[#C79BFF] border border-[#245078] p-1.5 outline-none"
                    />
                    <span className="text-[11px] text-[#A9BCD5]">
                      {cognitiveMode === 'percent' ? '%' : 'câu'}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-[#18D9A0]">
                    Quy đổi: {cognitiveQuotas[lvl]} câu
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Topic Largest Remainder Allocation */}
          <div className="space-y-3 pt-4 border-t border-[#245078]">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-cyber font-bold text-[#00D9FF] uppercase">
                Thuật toán phân bổ theo chủ đề (Phần dư lớn nhất)
              </h3>
              <div className="flex border border-[#245078]">
                <button
                  type="button"
                  onClick={() => setAllocationMode('even')}
                  className={`px-3 py-1 text-[11px] cursor-pointer ${
                    allocationMode === 'even'
                      ? 'bg-[#00D9FF]/25 text-[#F4F7FF] font-bold'
                      : 'bg-[#081A35] text-[#A9BCD5]'
                  }`}
                >
                  Chia đều tự động
                </button>
                <button
                  type="button"
                  onClick={() => setAllocationMode('custom')}
                  className={`px-3 py-1 text-[11px] cursor-pointer ${
                    allocationMode === 'custom'
                      ? 'bg-[#00D9FF]/25 text-[#F4F7FF] font-bold'
                      : 'bg-[#081A35] text-[#A9BCD5]'
                  }`}
                >
                  Tùy chỉnh tỷ lệ %
                </button>
              </div>
            </div>

            {activeTopics.length === 0 ? (
              <div className="p-3 bg-[#081A35] border border-[#245078] text-xs text-[#F5E900]">
                Bạn chưa chọn chủ đề ở Bước 1. Quay lại Bước 1 để bật phân bổ tự động, hoặc sang Bước 3 chọn câu thủ công / dùng AI.
              </div>
            ) : (
              <div className="overflow-x-auto border border-[#245078]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#06111D] text-[#A9BCD5] border-b border-[#245078]">
                    <tr>
                      <th className="p-2.5">Chủ đề</th>
                      <th className="p-2.5 text-right">Tỷ lệ (%)</th>
                      <th className="p-2.5 text-right">Cần</th>
                      <th className="p-2.5 text-right">Có sẵn</th>
                      <th className="p-2.5 text-right">Còn thiếu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectionPreview.topicReports.map((row) => (
                      <tr key={row.topicId} className="border-b border-[#245078]/50 bg-[#081A35]">
                        <td className="p-2.5 text-[#F4F7FF]">{row.topicTitle}</td>
                        <td className="p-2.5 text-right font-mono">
                          {allocationMode === 'custom' ? (
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={customWeights[row.topicId] ?? row.sharePercent}
                              onChange={(e) =>
                                setCustomWeights((prev) => ({
                                  ...prev,
                                  [row.topicId]: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-16 text-right bg-[#102746] text-[#00D9FF] border border-[#245078] px-1.5 py-0.5"
                            />
                          ) : (
                            <span className="text-[#00D9FF]">{row.sharePercent}%</span>
                          )}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-[#F4F7FF]">
                          {row.required}
                        </td>
                        <td className="p-2.5 text-right font-mono text-[#18D9A0]">
                          {row.available}
                        </td>
                        <td
                          className={`p-2.5 text-right font-mono font-bold ${
                            row.missing > 0 ? 'text-[#FF8DC2]' : 'text-[#18D9A0]'
                          }`}
                        >
                          {row.missing}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <CyberButton
                type="button"
                variant="outline"
                size="sm"
                icon={<Wand2 className="w-4 h-4" />}
                onClick={() => {
                  handleApplyControlledRandomPick();
                  setStep(3);
                }}
              >
                Chọn Ngẫu Nhiên Theo Tỷ Lệ &amp; Sang Bước 3
              </CyberButton>
              {selectionPreview.totalMissing > 0 && (
                <CyberButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<Sparkles className="w-4 h-4" />}
                  onClick={() => {
                    handleApplyControlledRandomPick();
                    setAiModalOpen(true);
                  }}
                >
                  Gemini AI Bổ Sung {selectionPreview.totalMissing} Câu Thiếu
                </CyberButton>
              )}
            </div>
          </div>
        </CyberPanel>
      )}

      {/* ==================== STEP 3: CHỌN & SOẠN CÂU HỎI ==================== */}
      {step === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Current Quiz Snapshot List */}
          <div className="lg:col-span-7 space-y-3">
            <CyberPanel surface="card" padding="md" className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-sm font-cyber font-bold text-[#F4F7FF]">
                    Đề kiểm tra hiện tại ({quizQuestions.length} câu)
                  </h2>
                  <p className="text-[11px] text-[#A9BCD5]">
                    Tổng điểm:{' '}
                    <strong
                      className={`font-mono ${
                        Math.abs(totalPointsInQuiz - maxScore) < 0.01
                          ? 'text-[#18D9A0]'
                          : 'text-[#F5E900]'
                      }`}
                    >
                      {totalPointsInQuiz} / {maxScore}đ
                    </strong>{' '}
                    · Kéo thả biểu tượng ⋮⋮ để đổi thứ tự
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <CyberButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleDistributePointsEvenly()}
                    disabled={quizQuestions.length === 0}
                  >
                    Chia đều điểm
                  </CyberButton>
                  <CyberButton
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setEditingQuestion(null);
                      setEditorOpen(true);
                    }}
                  >
                    Thêm câu
                  </CyberButton>
                  <CyberButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<Sparkles className="w-3.5 h-3.5" />}
                    onClick={() => setAiModalOpen(true)}
                  >
                    Gemini AI
                  </CyberButton>
                </div>
              </div>

              {quizQuestions.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-[#245078] text-xs text-[#A9BCD5] space-y-2">
                  <p>Chưa có câu hỏi nào trong đề.</p>
                  <p>Chọn từ ngân hàng bên phải, bấm "Thêm câu" hoặc dùng "Gemini AI".</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {quizQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropQuestion(idx)}
                      className={`p-3 border text-xs space-y-1.5 bg-[#081A35] transition-colors ${
                        dragIndex === idx ? 'border-[#00D9FF] opacity-60' : 'border-[#245078]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <GripVertical className="w-4 h-4 text-[#96A3B8] shrink-0 mt-0.5 cursor-grab" />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-[#00D9FF]">Câu {idx + 1}</span>
                              <span className="text-[10px] px-1.5 py-0.5 bg-[#102746] border border-[#245078] text-[#A9BCD5]">
                                {QUIZ_QUESTION_TYPE_LABELS[q.type]}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 bg-[#A45CFF]/20 text-[#C79BFF]">
                                {q.cognitiveLevel}
                              </span>
                              {q.aiGenerated && (
                                <span className="text-[10px] px-1.5 py-0.5 bg-[#18D9A0]/15 text-[#18D9A0]">
                                  AI
                                </span>
                              )}
                            </div>
                            <div className="text-[#F4F7FF] leading-relaxed">
                              <MathRenderer text={q.prompt} />
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            step="0.25"
                            min="0.25"
                            value={q.points}
                            onChange={(e) =>
                              setQuizQuestions((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, points: Math.max(0.25, Number(e.target.value) || 0.25) } : x
                                )
                              )
                            }
                            className="w-14 text-[11px] font-mono text-center bg-[#102746] text-[#18D9A0] border border-[#245078] p-1"
                            title="Điểm câu này"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQuestion(q);
                              setEditorOpen(true);
                            }}
                            className="p-1 text-[#00D9FF] hover:bg-[#102746] cursor-pointer"
                            title="Chỉnh sửa trong đề (không đổi bản gốc)"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplaceIndex(idx);
                              info(`Chọn 1 câu bên Ngân hàng để thay thế Câu ${idx + 1}.`);
                            }}
                            className={`p-1 hover:bg-[#102746] cursor-pointer ${
                              replaceIndex === idx ? 'text-[#F5E900]' : 'text-[#A9BCD5]'
                            }`}
                            title="Thay thế từ ngân hàng"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setQuizQuestions((prev) =>
                                prev.filter((_, i) => i !== idx).map((x, i) => ({ ...x, orderIndex: i + 1 }))
                              )
                            }
                            className="p-1 text-[#FF4D9D] hover:bg-[#102746] cursor-pointer"
                            title="Xóa khỏi đề"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CyberPanel>
          </div>

          {/* Right: Question Bank Picker */}
          <div className="lg:col-span-5">
            <CyberPanel surface="card" padding="md" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-cyber font-bold text-[#00D9FF] uppercase">
                  Ngân hàng câu hỏi ({filteredBankQuestions.length})
                </h3>
                {replaceIndex !== null && (
                  <button
                    type="button"
                    onClick={() => setReplaceIndex(null)}
                    className="text-[11px] text-[#F5E900] hover:underline cursor-pointer"
                  >
                    Hủy thay thế Câu {replaceIndex + 1}
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#A9BCD5] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bankFilterKeyword}
                    onChange={(e) => setBankFilterKeyword(e.target.value)}
                    placeholder="Tìm từ khóa..."
                    className="w-full pl-8 pr-2 py-1.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] outline-none"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={bankFilterTopic}
                    onChange={(e) => setBankFilterTopic(e.target.value)}
                    className="text-[11px] bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-1"
                  >
                    <option value="all">Chủ đề</option>
                    {availableTopics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title.slice(0, 20)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={bankFilterType}
                    onChange={(e) => setBankFilterType(e.target.value)}
                    className="text-[11px] bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-1"
                  >
                    <option value="all">Dạng câu</option>
                    {ALL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {QUIZ_QUESTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={bankFilterCog}
                    onChange={(e) => setBankFilterCog(e.target.value)}
                    className="text-[11px] bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-1"
                  >
                    <option value="all">Mức độ</option>
                    {QUIZ_COGNITIVE_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (bankSelectedIds.size === filteredBankQuestions.length) {
                      setBankSelectedIds(new Set());
                    } else {
                      setBankSelectedIds(new Set(filteredBankQuestions.map((q) => q.id)));
                    }
                  }}
                  className="text-[11px] text-[#00D9FF] hover:underline cursor-pointer"
                >
                  {bankSelectedIds.size === filteredBankQuestions.length && filteredBankQuestions.length > 0
                    ? 'Bỏ chọn tất cả'
                    : 'Chọn hàng loạt'}
                </button>
                <CyberButton
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={bankSelectedIds.size === 0}
                  onClick={handleAddBankSelected}
                >
                  {replaceIndex !== null
                    ? `Thay Câu ${replaceIndex + 1}`
                    : `Thêm (${bankSelectedIds.size})`}
                </CyberButton>
              </div>

              <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                {filteredBankQuestions.slice(0, 60).map((q) => {
                  const checked = bankSelectedIds.has(q.id);
                  const alreadyIn = quizQuestions.some((x) => x.sourceQuestionId === q.id);
                  return (
                    <label
                      key={q.id}
                      className={`p-2.5 border text-xs flex items-start gap-2 cursor-pointer ${
                        checked
                          ? 'bg-[#00D9FF]/15 border-[#00D9FF]'
                          : 'bg-[#081A35] border-[#245078] hover:bg-[#102746]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBankSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (replaceIndex !== null) {
                              next.clear();
                              next.add(q.id);
                            } else if (next.has(q.id)) {
                              next.delete(q.id);
                            } else {
                              next.add(q.id);
                            }
                            return next;
                          })
                        }
                        className="mt-0.5 accent-[#00D9FF] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[#F4F7FF] line-clamp-2">
                          <MathRenderer text={q.prompt} />
                        </div>
                        <div className="text-[10px] text-[#A9BCD5] mt-0.5 flex gap-1.5 flex-wrap">
                          <span>{QUIZ_QUESTION_TYPE_LABELS[mapBankQuestionTypeToQuizType(q.type)]}</span>
                          <span>· {normalizeQuestionCognitiveLevel(q)}</span>
                          {alreadyIn && <span className="text-[#18D9A0]">• Đã có trong đề</span>}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </CyberPanel>
          </div>
        </div>
      )}

      {/* ==================== STEP 4: CÀI ĐẶT LÀM BÀI ==================== */}
      {step === 4 && (
        <CyberPanel surface="card" padding="lg" className="space-y-5">
          <h2 className="text-sm font-cyber font-bold text-[#00D9FF] uppercase flex items-center gap-2">
            <Settings className="w-4 h-4" /> Thiết lập quy tắc làm bài &amp; chấm điểm
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { key: 'shuffleQuestions' as const, label: 'Đảo thứ tự câu hỏi' },
              { key: 'shuffleOptions' as const, label: 'Đảo thứ tự phương án (giữ nguyên ID đúng)' },
              { key: 'allowBackNavigation' as const, label: 'Cho phép quay lại câu trước' },
              { key: 'allowFlagReview' as const, label: 'Cho phép đánh dấu câu xem lại' },
              { key: 'autoSubmitOnTimeout' as const, label: 'Tự động nộp bài khi hết giờ' },
              { key: 'showScoreAfterSubmit' as const, label: 'Hiển thị điểm sau khi nộp' },
              { key: 'showCorrectAnswers' as const, label: 'Hiển thị đáp án đúng' },
              { key: 'showExplanations' as const, label: 'Hiển thị lời giải chi tiết' },
              { key: 'allowRetry' as const, label: 'Cho phép làm lại' },
              { key: 'showLeaderboard' as const, label: 'Hiển thị bảng xếp hạng' },
            ].map((opt) => (
              <label
                key={opt.key}
                className="p-3 bg-[#081A35] border border-[#245078] flex items-center gap-2.5 text-xs text-[#F4F7FF] cursor-pointer hover:border-[#00D9FF]/60"
              >
                <input
                  type="checkbox"
                  checked={Boolean(settings[opt.key])}
                  onChange={(e) => setSettings((prev) => ({ ...prev, [opt.key]: e.target.checked }))}
                  className="accent-[#00D9FF] w-4 h-4 shrink-0"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-3 border-t border-[#245078]">
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                Chế độ hiển thị
              </label>
              <select
                value={settings.displayMode}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    displayMode: e.target.value as 'one_by_one' | 'all',
                  }))
                }
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              >
                <option value="one_by_one">Từng câu một</option>
                <option value="all">Hiển thị toàn bộ</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                Chấm câu nhiều đáp án
              </label>
              <select
                value={settings.multiChoiceGrading}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    multiChoiceGrading: e.target.value as 'all_or_nothing' | 'partial',
                  }))
                }
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              >
                <option value="partial">Điểm từng phần</option>
                <option value="all_or_nothing">Toàn phần</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                Sai số số học mặc định (±)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={settings.numericToleranceDefault}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    numericToleranceDefault: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full text-xs font-mono bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                Mật mã tham gia (tùy chọn)
              </label>
              <input
                type="password"
                value={settings.joinPasscode || ''}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, joinPasscode: e.target.value }))
                }
                placeholder={settings.hasPasscode ? 'Để trống nếu giữ nguyên' : 'Không bắt buộc'}
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              />
            </div>
          </div>
        </CyberPanel>
      )}

      {/* ==================== STEP 5: XEM TRƯỚC & PHÁT HÀNH ==================== */}
      {step === 5 && (
        <CyberPanel surface="card" padding="lg" className="space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-3 border-b border-[#245078] pb-3">
            <div>
              <h2 className="text-base font-cyber font-bold text-[#F4F7FF] flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#00D9FF]" /> {title || 'Chưa có tiêu đề'}
              </h2>
              <p className="text-xs text-[#A9BCD5] mt-0.5">
                {subject} · Khối {gradeLevel} · {durationMinutes} phút · {quizQuestions.length} câu · Thang điểm {maxScore}
              </p>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 bg-[#18D9A0]/15 border border-[#18D9A0]/40 text-[#18D9A0]">
              Bản xem trước đầy đủ
            </span>
          </div>

          {Math.abs(totalPointsInQuiz - maxScore) > 0.05 && (
            <div className="p-3 bg-[#F5E900]/10 border border-[#F5E900]/40 text-xs text-[#F5E900] flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Tổng điểm các câu ({totalPointsInQuiz}) đang khác thang điểm ({maxScore}).
              </span>
              <CyberButton variant="outline" size="sm" onClick={() => handleDistributePointsEvenly()}>
                Tự cân bằng điểm
              </CyberButton>
            </div>
          )}

          <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            {quizQuestions.map((q, idx) => (
              <div key={q.id} className="p-3.5 bg-[#081A35] border border-[#245078] text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[#F4F7FF] font-medium">
                    <span className="font-mono font-bold text-[#00D9FF] mr-1.5">Câu {idx + 1}:</span>
                    <MathRenderer text={q.prompt} />
                  </div>
                  <span className="font-mono font-bold text-[#18D9A0] shrink-0">{q.points}đ</span>
                </div>
                {q.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pl-4 text-[11px]">
                    {q.options.map((opt, oi) => (
                      <div
                        key={opt.id}
                        className={q.correctOptionIds?.includes(opt.id) ? 'text-[#18D9A0] font-semibold' : 'text-[#A9BCD5]'}
                      >
                        {String.fromCharCode(65 + oi)}. <MathRenderer text={opt.text} />{' '}
                        {q.correctOptionIds?.includes(opt.id) ? '✓' : ''}
                      </div>
                    ))}
                  </div>
                )}
                {q.numericAnswer && (
                  <div className="pl-4 text-[11px] text-[#18D9A0]">
                    Đáp án số: <MathRenderer text={q.numericAnswer} />
                    {q.numericTolerance ? ` (±${q.numericTolerance})` : ''}
                  </div>
                )}
                {q.explanation && (
                  <div className="pl-4 text-[11px] text-[#A9BCD5] italic border-t border-[#245078]/60 pt-1">
                    Lời giải: <MathRenderer text={q.explanation} />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[#245078] flex items-center justify-end gap-2.5 flex-wrap">
            <CyberButton
              type="button"
              variant="outline"
              size="md"
              disabled={isSaving}
              icon={<Save className="w-4 h-4" />}
              onClick={() => handleSaveQuiz('draft')}
            >
              Lưu Bản Nháp
            </CyberButton>
            <CyberButton
              type="button"
              variant="green"
              size="md"
              disabled={isSaving || quizQuestions.length === 0}
              icon={<Check className="w-4 h-4" />}
              onClick={() => handleSaveQuiz('live')}
            >
              {isSaving ? 'Đang xử lý...' : 'Phát Hành Bài Kiểm Tra'}
            </CyberButton>
          </div>
        </CyberPanel>
      )}

      {/* Footer Navigation */}
      <div className="flex items-center justify-between pt-2">
        <CyberButton
          type="button"
          variant="outline"
          size="md"
          disabled={step === 1}
          icon={<ArrowLeft className="w-4 h-4" />}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
        >
          Quay lại bước trước
        </CyberButton>
        {step < 5 && (
          <CyberButton
            type="button"
            variant="primary"
            size="md"
            onClick={() => setStep((s) => Math.min(5, s + 1))}
          >
            Bước tiếp theo <ArrowRight className="w-4 h-4 inline ml-1" />
          </CyberButton>
        )}
      </div>

      {/* Modals */}
      <QuizQuestionEditorModal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        initialQuestion={editingQuestion}
        defaultSubject={subject}
        defaultTopic={activeTopics[0]?.title || subject}
        onSave={(saved) => {
          if (editingQuestion) {
            setQuizQuestions((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
            success('Đã cập nhật câu hỏi trong đề (không sửa gốc ngân hàng).');
          } else {
            const next = [...quizQuestions, { ...saved, orderIndex: quizQuestions.length + 1 }];
            setQuizQuestions(next);
            success('Đã thêm câu hỏi mới vào đề.');
          }
        }}
      />

      <QuizAiGeneratorModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        user={currentUser}
        subject={subject}
        gradeLevel={gradeLevel}
        maxScore={maxScore}
        missingSlots={selectionPreview.missingSlots}
        typeCounts={typeCounts}
        cognitiveDistribution={cognitiveDistribution}
        topics={activeTopics.map((t) => ({ id: t.id, title: t.title, content: t.content }))}
        existingPrompts={quizQuestions.map((q) => q.prompt)}
        totalTargetQuestions={totalTargetQuestions}
        onApproveQuestions={handleApproveAiQuestions}
      />

      <Modal
        isOpen={isAddSubjectOpen}
        onClose={() => setIsAddSubjectOpen(false)}
        title="Thêm Môn Học Mới"
        maxWidth="sm"
      >
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <input
            type="text"
            required
            autoFocus
            value={newSubjectName}
            onChange={(e) => setNewSubjectName(e.target.value)}
            placeholder="VD: Tin học ứng dụng"
            className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
          />
          <div className="flex justify-end gap-2">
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
