import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Sparkles,
  ArrowLeft,
  Layers,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Clock,
  Trash2,
  Plus,
  BookOpen,
  Check,
  Send,
  Save,
  ExternalLink,
  X,
  ChevronDown,
  Search,
  Pencil
} from 'lucide-react';
import {
  StorageService,
  isObjectiveQuestion,
  isEssayQuestion,
  isQuestionEligible,
  isOptionCorrect
} from '../../services/storage';
import { AiService } from '../../services/aiService';
import { MathText } from '../../components/common/MathText';
import {
  computeProportionalAllocations,
  computeMissingQuestionRequests,
  selectQuestionsProportionally,
  matchesDifficultyFilter
} from '../../services/topicDistribution';
import { useClass } from '../../contexts/ClassContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { AssignmentApi } from '../../services/assignmentApi';
import { LessonTopic, Question, Assignment, Quiz } from '../../types';

export const AssignmentCreateFromBankPage: React.FC = () => {
  const { classes, currentClass } = useClass();
  const { currentUser } = useAuth();
  const { success, warning, error: toastError, info } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Route pre-fills
  const initialTopicId = searchParams.get('topicId') || '';
  const initialClassId = searchParams.get('classId') || currentClass?.id || (classes[0]?.id || 'class-6a1');
  const initialSubject = searchParams.get('subject') || 'Toán học';

  // Step state: 1: Cấu hình đề | 2: Xem trước & Chỉnh sửa đề (Preview)
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);

  // Form Basic Info
  const [activityType, setActivityType] = useState<'homework' | 'exam'>('homework');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>(
    initialClassId ? [initialClassId] : (classes[0]?.id ? [classes[0].id] : ['class-6a1'])
  );
  const [isClassDropdownOpen, setIsClassDropdownOpen] = useState<boolean>(false);
  const [subject, setSubject] = useState<string>(initialSubject);
  const [title, setTitle] = useState<string>('');

  // Multi-class pick helpers
  const handleToggleClass = (classIdToToggle: string) => {
    setSelectedClassIds(prev => {
      if (prev.includes(classIdToToggle)) {
        if (prev.length === 1) {
          warning('Cần chọn ít nhất 1 lớp nhận bài!');
          return prev;
        }
        return prev.filter(id => id !== classIdToToggle);
      } else {
        return [...prev, classIdToToggle];
      }
    });
  };

  const handleToggleAllClasses = () => {
    if (selectedClassIds.length === classes.length) {
      setSelectedClassIds([classes[0]?.id || 'class-6a1']);
    } else {
      setSelectedClassIds(classes.map(c => c.id));
    }
  };
  const [dueDate, setDueDate] = useState<string>(
    new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [dueTime, setDueTime] = useState<string>('23:59');
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [maxScore, setMaxScore] = useState<number>(10);

  // Topic Combobox Selection (Supports Multi-topic selection: Section 4.1)
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>(
    initialTopicId ? [initialTopicId] : []
  );
  const [topicSearchTerm, setTopicSearchTerm] = useState<string>('');
  const [isTopicDropdownOpen, setIsTopicDropdownOpen] = useState<boolean>(false);

  // Question Format: 3 exact options
  // (1) Trắc nghiệm và tự luận | (2) Trắc nghiệm | (3) Tự luận
  const [questionFormat, setQuestionFormat] = useState<'mixed' | 'objective' | 'essay'>('mixed');

  // Question Counts (Dynamic Comboboxes)
  const [objectiveCount, setObjectiveCount] = useState<number>(5);
  const [essayCount, setEssayCount] = useState<number>(2);

  // Additional instructions (textarea max 1000 chars)
  const [extraInstructions, setExtraInstructions] = useState<string>('');

  // Cognitive Difficulty Filter: All | Dễ | Trung bình | Khó
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'Dễ' | 'Trung bình' | 'Khó'>('all');

  // Pick Mode: 'random' | 'manual'
  const [pickMode, setPickMode] = useState<'random' | 'manual'>('random');
  const [manualSelectedQuestionIds, setManualSelectedQuestionIds] = useState<string[]>([]);

  // Advance settings
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(true);
  const [showAnswersAfterSubmission, setShowAnswersAfterSubmission] = useState<boolean>(true);

  // Generated Questions for Preview
  interface PreviewQuestionItem {
    question: Question;
    points: number;
  }
  const [previewQuestions, setPreviewQuestions] = useState<PreviewQuestionItem[]>([]);

  // Confirmation Modal
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // AI Auto Question Generation State
  const [isGeneratingAiQuestions, setIsGeneratingAiQuestions] = useState<boolean>(false);
  const [activeAiModel, setActiveAiModel] = useState<string>('gemini-helium');
  const [aiErrorMessage, setAiErrorMessage] = useState<string | null>(null);
  const [aiWarnings, setAiWarnings] = useState<string[]>([]);
  const [editingPreviewIndex, setEditingPreviewIndex] = useState<number | null>(null);
  const [savedToBankSet, setSavedToBankSet] = useState<Set<string>>(() => new Set());
  // Top-up ("Bổ sung câu thiếu") review modal state — never overwrites or auto-saves without confirmation
  const [pendingTopUpQuestions, setPendingTopUpQuestions] = useState<Question[] | null>(null);
  const [pendingTopUpWarnings, setPendingTopUpWarnings] = useState<string[]>([]);
  const [editingTopUpIndex, setEditingTopUpIndex] = useState<number | null>(null);
  const [refreshCounter, setRefreshCounter] = useState<number>(0);

  // Reset alert message
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  // Load actual configured Gemini model name from server (never hardcode)
  useEffect(() => {
    let active = true;
    AiService.getStatus()
      .then(st => {
        if (active && st?.model) {
          setActiveAiModel(st.model);
        }
      })
      .catch(() => {
        // Keep default display until request completes
      });
    return () => {
      active = false;
    };
  }, []);

  // Load all topics and subjects
  const allTopics = useMemo(() => StorageService.getLessonTopics(), [refreshCounter]);
  const availableSubjects = useMemo(() => StorageService.getSubjects(), []);

  // Filter topics by subject first, preferring selected classes with fallback to all classes of that subject
  const relevantTopics = useMemo(() => {
    const bySubject = allTopics.filter(
      t =>
        t.subject.toLowerCase() === subject.toLowerCase() &&
        t.status !== 'archived'
    );
    const bySelectedClasses = bySubject.filter(t => selectedClassIds.includes(t.classId));
    return bySelectedClasses.length > 0 ? bySelectedClasses : bySubject;
  }, [allTopics, selectedClassIds, subject]);

  // Group topics into: "Buổi hiện tại" (today or closest recent date) and "Các buổi trước đó"
  const groupedTopics = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const currentSessionTopics: LessonTopic[] = [];
    const pastSessionTopics: LessonTopic[] = [];

    // Sort newest first
    const sorted = [...relevantTopics].sort((a, b) => (b.sessionDate || '').localeCompare(a.sessionDate || ''));

    sorted.forEach(t => {
      if (t.sessionDate >= todayStr) {
        currentSessionTopics.push(t);
      } else {
        pastSessionTopics.push(t);
      }
    });

    // If no topic is >= today, place the newest topic in currentSessionTopics
    if (currentSessionTopics.length === 0 && sorted.length > 0) {
      currentSessionTopics.push(sorted[0]);
      pastSessionTopics.splice(0, 1);
    }

    return {
      current: currentSessionTopics,
      past: pastSessionTopics
    };
  }, [relevantTopics]);

  // If initial topic provided or none selected, pick the first valid topic
  useEffect(() => {
    if (initialTopicId && relevantTopics.some(t => t.id === initialTopicId)) {
      setSelectedTopicIds([initialTopicId]);
    } else if (selectedTopicIds.length === 0 && relevantTopics.length > 0) {
      setSelectedTopicIds([relevantTopics[0].id]);
    } else {
      const valid = selectedTopicIds.filter(id => relevantTopics.some(t => t.id === id));
      if (valid.length === 0 && relevantTopics.length > 0) {
        setSelectedTopicIds([relevantTopics[0].id]);
      } else if (valid.length !== selectedTopicIds.length) {
        setSelectedTopicIds(valid);
      }
    }
  }, [relevantTopics, initialTopicId]);

  // Selected Topic objects
  const activeTopics = useMemo(() => {
    return relevantTopics.filter(t => selectedTopicIds.includes(t.id));
  }, [relevantTopics, selectedTopicIds]);

  const activeTopic = activeTopics[0] || null;

  // Toggle topic selection
  const handleToggleTopic = (topicIdToToggle: string) => {
    setSelectedTopicIds(prev => {
      if (prev.includes(topicIdToToggle)) {
        if (prev.length === 1) {
          warning('Cần chọn ít nhất 1 chủ đề bài học!');
          return prev;
        }
        return prev.filter(id => id !== topicIdToToggle);
      } else {
        return [...prev, topicIdToToggle];
      }
    });
  };

  // Select all past topics helper
  const handleSelectAllPastTopics = () => {
    const pastIds = groupedTopics.past.map(t => t.id);
    const combined = Array.from(new Set([...selectedTopicIds, ...pastIds]));
    setSelectedTopicIds(combined);
    info(`Đã chọn toàn bộ ${pastIds.length} chủ đề của các buổi học trước.`);
  };

  // Auto-suggest title when topic, class, subject or activity type changes
  useEffect(() => {
    const typeLabel = activityType === 'homework' ? 'Bài tập về nhà' : 'Bài kiểm tra';
    if (activeTopics.length > 0) {
      if (activeTopics.length === 1) {
        setTitle(`${typeLabel}: ${activeTopics[0].title}`);
      } else {
        setTitle(`${typeLabel} ôn tập: ${activeTopics[0].title} (+${activeTopics.length - 1} chủ đề)`);
      }
    } else {
      setTitle(`${typeLabel} môn ${subject}`);
    }
  }, [activeTopics, activityType, subject]);

  // Available questions aggregated across selected topics with deduplication by question ID (Section 4.1 & 4.2)
  const topicPoolQuestions = useMemo(() => {
    if (selectedTopicIds.length === 0) return [];
    const questionMap = new Map<string, Question>();

    selectedTopicIds.forEach(tId => {
      const raw = StorageService.getQuestionsForTopic(tId, subject);
      raw.filter(isQuestionEligible).forEach(q => {
        if (!questionMap.has(q.id)) {
          questionMap.set(q.id, q);
        }
      });
    });

    return Array.from(questionMap.values());
  }, [selectedTopicIds, subject, refreshCounter]);

  // Filtered by cognitive level / difficulty if set
  const filteredPoolQuestions = useMemo(() => {
    return topicPoolQuestions.filter(q => matchesDifficultyFilter(q, difficultyFilter));
  }, [topicPoolQuestions, difficultyFilter]);

  // Available counts
  const availableObjectiveQuestions = useMemo(() => {
    return filteredPoolQuestions.filter(q => isObjectiveQuestion(q.type));
  }, [filteredPoolQuestions]);

  const availableEssayQuestions = useMemo(() => {
    return filteredPoolQuestions.filter(q => isEssayQuestion(q.type));
  }, [filteredPoolQuestions]);

  const availableObjectiveCount = availableObjectiveQuestions.length;
  const availableEssayCount = availableEssayQuestions.length;

  // Check if bank has enough questions overall AND per-topic proportional quota
  const requiredObjective = questionFormat === 'essay' ? 0 : objectiveCount;
  const requiredEssay = questionFormat === 'objective' ? 0 : essayCount;
  const isShortOfObjective = requiredObjective > availableObjectiveCount;
  const isShortOfEssay = requiredEssay > availableEssayCount;

  const proportionalAllocations = useMemo(() => {
    return computeProportionalAllocations(
      activeTopics,
      requiredObjective,
      requiredEssay,
      subject,
      difficultyFilter
    );
  }, [activeTopics, requiredObjective, requiredEssay, subject, difficultyFilter, refreshCounter]);

  const missingObjProportional = useMemo(
    () => proportionalAllocations.reduce((s, a) => s + a.missingObjective, 0),
    [proportionalAllocations]
  );
  const missingEssProportional = useMemo(
    () => proportionalAllocations.reduce((s, a) => s + a.missingEssay, 0),
    [proportionalAllocations]
  );

  const missingTopicRequests = useMemo(() => {
    return computeMissingQuestionRequests(
      activeTopics,
      requiredObjective,
      requiredEssay,
      subject,
      difficultyFilter
    );
  }, [activeTopics, requiredObjective, requiredEssay, subject, difficultyFilter, refreshCounter]);

  const missingObjNet = useMemo(
    () => missingTopicRequests.reduce((s, r) => s + r.objectiveCount, 0),
    [missingTopicRequests]
  );
  const missingEssNet = useMemo(
    () => missingTopicRequests.reduce((s, r) => s + r.essayCount, 0),
    [missingTopicRequests]
  );

  const isShortOfQuestions = isShortOfObjective || isShortOfEssay;
  const needsTopicAiTopUp = isShortOfQuestions || missingObjNet > 0 || missingEssNet > 0;

  const buildPreviewFromQuestions = (selectedQ: Question[]): PreviewQuestionItem[] => {
    const totalQ = selectedQ.length;
    const objList = selectedQ.filter(q => isObjectiveQuestion(q.type));
    const essList = selectedQ.filter(q => isEssayQuestion(q.type));

    if (questionFormat === 'objective' || questionFormat === 'essay') {
      const ptPerQ = Number((maxScore / Math.max(totalQ, 1)).toFixed(2));
      return selectedQ.map(q => ({ question: q, points: ptPerQ }));
    }

    let totalObjPoints = objList.length * 0.5;
    if (totalObjPoints >= maxScore) {
      totalObjPoints = maxScore * 0.5;
    }
    const ptPerObj = Number((totalObjPoints / (objList.length || 1)).toFixed(2));
    const remainingEssayTotal = Math.max(0, maxScore - totalObjPoints);
    const ptPerEss = Number((remainingEssayTotal / (essList.length || 1)).toFixed(2));

    return selectedQ.map(q => ({
      question: q,
      points: isObjectiveQuestion(q.type) ? ptPerObj : ptPerEss
    }));
  };

  // Save previewed AI questions explicitly into Question Bank & link to topics
  const handleSaveQuestionsToBank = (questionsToSave: Question[]) => {
    if (questionsToSave.length === 0) return 0;
    const allQ = StorageService.getQuestions();
    const existingIds = new Set(allQ.map(q => q.id));
    const uniqueNew = questionsToSave.filter(q => !existingIds.has(q.id));
    if (uniqueNew.length > 0) {
      const approved = uniqueNew.map(q => ({
        ...q,
        status: 'approved' as const,
        needsTeacherReview: false
      }));
      StorageService.setQuestions([...approved, ...allQ]);
      // Link to matching lesson topics
      const topicGroups = new Map<string, string[]>();
      approved.forEach(q => {
        if (q.topicId) {
          const list = topicGroups.get(q.topicId) || [];
          list.push(q.id);
          topicGroups.set(q.topicId, list);
        }
      });
      topicGroups.forEach((ids, tId) => {
        const topic = allTopics.find(t => t.id === tId);
        if (topic) {
          const merged = Array.from(new Set([...(topic.questionIds || []), ...ids]));
          StorageService.updateLessonTopic(tId, { questionIds: merged });
        }
      });
      setRefreshCounter(prev => prev + 1);
    }
    setSavedToBankSet(prev => {
      const next = new Set(prev);
      questionsToSave.forEach(q => next.add(q.id));
      return next;
    });
    return uniqueNew.length;
  };

  // Inline edit helpers for Step 2 Preview
  const handleUpdatePreviewQuestion = (index: number, patch: Partial<Question>) => {
    setPreviewQuestions(prev =>
      prev.map((item, idx) =>
        idx === index ? { ...item, question: { ...item.question, ...patch } } : item
      )
    );
  };

  const handleUpdatePreviewOption = (qIndex: number, optIndex: number, value: string) => {
    setPreviewQuestions(prev =>
      prev.map((item, idx) => {
        if (idx !== qIndex) return item;
        const nextOpts = [...(item.question.options || [])];
        nextOpts[optIndex] = value;
        return { ...item, question: { ...item.question, options: nextOpts } };
      })
    );
  };

  // Real Gemini AI proportional multi-topic question generator (uses shared backend service)
  const handleAutoGenerateQuestions = async (forceFreshAll = false, goToPreview = false) => {
    if (isGeneratingAiQuestions) return; // Prevent duplicate calls
    setAiErrorMessage(null);

    if (goToPreview && !title.trim()) {
      toastError('Vui lòng nhập tiêu đề bài tập / bài kiểm tra!');
      return;
    }

    const targetTopics =
      activeTopics.length > 0
        ? activeTopics
        : relevantTopics.length > 0
        ? [relevantTopics[0]]
        : [];

    if (targetTopics.length === 0) {
      toastError('Vui lòng chọn ít nhất một chủ đề bài học!');
      return;
    }

    const topicRequests = forceFreshAll
      ? computeProportionalAllocations(
          targetTopics,
          requiredObjective,
          requiredEssay,
          subject,
          difficultyFilter
        )
          .map(alloc => ({
            id: alloc.topic.id,
            title: alloc.topic.title,
            content: alloc.topic.content,
            subject: alloc.topic.subject || subject,
            objectiveCount: alloc.objectiveQuota,
            essayCount: alloc.essayQuota
          }))
          .filter(req => req.objectiveCount > 0 || req.essayCount > 0)
      : computeMissingQuestionRequests(
          targetTopics,
          requiredObjective,
          requiredEssay,
          subject,
          difficultyFilter
        );

    if (topicRequests.length === 0) {
      if (goToPreview) {
        handleGenerateQuestions();
      } else {
        info('Ngân hàng câu hỏi đã đủ số lượng trắc nghiệm và tự luận theo cấu hình!');
      }
      return;
    }

    setIsGeneratingAiQuestions(true);

    try {
      const selectedClassObjs = classes.filter(c => selectedClassIds.includes(c.id));
      const targetClassObj = selectedClassObjs[0];
      const classNamesLabel = selectedClassObjs
        .map(c => c.name.split(' - ')[0])
        .filter(Boolean)
        .join(', ');

      const existingPrompts = filteredPoolQuestions
        .map(q => q.prompt)
        .filter(Boolean)
        .slice(0, 30);

      const aiResponse = await AiService.generateTopicQuestionsDetailed({
        subject,
        gradeLevel: targetClassObj?.gradeLevel || 6,
        className: classNamesLabel,
        title: title.trim(),
        activityType,
        questionFormat,
        durationMinutes: activityType === 'exam' ? durationMinutes : undefined,
        maxScore,
        difficultyFilter,
        extraInstructions,
        existingPrompts,
        topics: topicRequests
      });

      const newGeneratedQuestions = aiResponse.questions || [];
      if (aiResponse.model) {
        setActiveAiModel(aiResponse.model);
      }

      if (newGeneratedQuestions.length === 0) {
        const emptyMsg = 'Gemini AI chưa trả về câu hỏi hợp lệ. Vui lòng thử lại!';
        setAiErrorMessage(emptyMsg);
        toastError(emptyMsg);
        return;
      }

      const sharePct = Math.round(100 / targetTopics.length);
      setAiWarnings(aiResponse.warnings || []);

      if (goToPreview) {
        // Keep generated questions in preview for teacher review/edit BEFORE saving to bank or assigning
        const serverPoints = newGeneratedQuestions.map(q => q.points);
        const hasValidServerPoints = serverPoints.every(p => typeof p === 'number' && p > 0);
        const previewItems: PreviewQuestionItem[] = hasValidServerPoints
          ? newGeneratedQuestions.map(q => ({
              question: q,
              points: Number(q.points)
            }))
          : buildPreviewFromQuestions(newGeneratedQuestions);

        setEditingPreviewIndex(null);
        setPreviewQuestions(previewItems);
        setCurrentStep(2);
        success(
          `Gemini AI (${aiResponse.model}) đã biên soạn xong ${previewItems.length} câu hỏi! Vui lòng xem trước, chỉnh sửa (nếu cần) trước khi lưu hoặc giao bài.`
        );
        return;
      }

      // Top-up mode ("Bổ Sung Câu Thiếu"): open preview modal so teacher can review/edit BEFORE appending to bank
      setPendingTopUpQuestions(newGeneratedQuestions);
      setPendingTopUpWarnings(aiResponse.warnings || []);
      setEditingTopUpIndex(null);
      const genObj = newGeneratedQuestions.filter(q => isObjectiveQuestion(q.type)).length;
      const genEss = newGeneratedQuestions.filter(q => isEssayQuestion(q.type)).length;
      success(
        `Gemini AI (${aiResponse.model}) đã tạo đúng phần thiếu: ${genObj} câu trắc nghiệm, ${genEss} câu tự luận. Vui lòng xem trước và xác nhận lưu!`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể kết nối Gemini AI để tạo câu hỏi.';
      setAiErrorMessage(msg);
      toastError(msg);
    } finally {
      setIsGeneratingAiQuestions(false);
    }
  };

  // Handle Generate Questions (Bước 1 -> Bước 2: Preview) with strict proportional distribution
  const handleGenerateQuestions = () => {
    if (!title.trim()) {
      toastError('Vui lòng nhập tiêu đề bài tập / bài kiểm tra!');
      return;
    }

    if (activeTopics.length === 0) {
      toastError('Vui lòng chọn ít nhất một chủ đề bài học!');
      return;
    }

    if (isShortOfQuestions) {
      toastError('Ngân hàng không đủ câu hỏi theo cấu hình. Vui lòng dùng Gemini AI để tạo bổ sung hoặc giảm số câu.');
      return;
    }

    let selectedQ: Question[] = [];

    if (pickMode === 'manual') {
      if (manualSelectedQuestionIds.length === 0) {
        toastError('Vui lòng chọn ít nhất 1 câu hỏi từ danh sách thủ công!');
        return;
      }
      selectedQ = filteredPoolQuestions.filter(q => manualSelectedQuestionIds.includes(q.id));
    } else {
      const pickResult = selectQuestionsProportionally(
        activeTopics,
        requiredObjective,
        requiredEssay,
        subject,
        difficultyFilter
      );
      selectedQ = pickResult.selectedQuestions;
    }

    if (selectedQ.length === 0) {
      toastError('Không thể tạo đề do không có câu hỏi hợp lệ.');
      return;
    }

    setPreviewQuestions(buildPreviewFromQuestions(selectedQ));
    setCurrentStep(2);
    success(`Đã tạo thành công đề thi thử nghiệm gồm ${selectedQ.length} câu hỏi.`);
  };

  // Swap question in preview with an alternative from bank
  const handleSwapQuestion = (indexToSwap: number) => {
    const currentItem = previewQuestions[indexToSwap];
    const isCurrentObj = isObjectiveQuestion(currentItem.question.type);

    // Candidates of same category that are not currently in preview
    const existingIds = new Set(previewQuestions.map(p => p.question.id));
    const candidates = filteredPoolQuestions.filter(q => {
      if (existingIds.has(q.id)) return false;
      return isCurrentObj ? isObjectiveQuestion(q.type) : isEssayQuestion(q.type);
    });

    if (candidates.length === 0) {
      warning('Không còn câu hỏi thay thế nào khác thuộc chủ đề và dạng này trong ngân hàng.');
      return;
    }

    const randomPick = candidates[Math.floor(Math.random() * candidates.length)];
    const updated = [...previewQuestions];
    updated[indexToSwap] = {
      ...updated[indexToSwap],
      question: randomPick
    };
    setPreviewQuestions(updated);
    info('Đã đổi sang câu hỏi khác từ ngân hàng câu hỏi.');
  };

  // Remove question from preview
  const handleRemoveQuestion = (indexToRemove: number) => {
    if (previewQuestions.length <= 1) {
      toastError('Đề bài phải có ít nhất 1 câu hỏi.');
      return;
    }
    const updated = previewQuestions.filter((_, idx) => idx !== indexToRemove);
    setPreviewQuestions(updated);
  };

  // Update points of a question
  const handleUpdatePoints = (index: number, newPoints: number) => {
    const updated = [...previewQuestions];
    updated[index].points = Math.max(0, newPoints);
    setPreviewQuestions(updated);
  };

  // Calculate total preview points
  const totalPreviewPoints = useMemo(() => {
    return Number(previewQuestions.reduce((acc, curr) => acc + (curr.points || 0), 0).toFixed(2));
  }, [previewQuestions]);

  // Execute assignment publish or draft save
  const handleExecuteSave = async (saveStatus: 'published' | 'draft') => {
    if (previewQuestions.length === 0) {
      toastError('Đề bài chưa có câu hỏi nào.');
      return;
    }

    setIsSubmitting(true);
    const targetClasses = classes.filter(c => selectedClassIds.includes(c.id));
    const targetClassNames = targetClasses.map(c => c.name.split(' - ')[0]).join(', ');

    const questionListSnapshot: Question[] = previewQuestions.map(p => p.question);

    const newAssignments: Assignment[] = targetClasses.map((tClass, idx) => ({
      id: `asg-${Date.now()}-${idx}`,
      classId: tClass.id,
      className: tClass.name.split(' - ')[0],
      title: title.trim(),
      subject,
      description: `${extraInstructions ? extraInstructions + '\n\n' : ''}Chủ đề bài học: ${
        activeTopics.map(t => t.title).join('; ') || 'Tổng hợp'
      }. Đề bài gồm ${previewQuestions.length} câu hỏi (${
        questionListSnapshot.some(q => q.tags?.includes('Gemini AI'))
          ? 'có câu hỏi biên soạn bởi Gemini AI'
          : 'lấy từ ngân hàng câu hỏi SmartClass'
      }).`,
      createdAt: new Date().toISOString(),
      dueDate: `${dueDate}T${dueTime}:00Z`,
      maxScore,
      status: saveStatus,
      targetType: 'all',
      totalSubmissions: 0,
      gradedCount: 0,
      // Metadata
      topicId: activeTopic?.id,
      topicIds: selectedTopicIds,
      topicTitle: activeTopics.map(t => t.title).join('; '),
      topicContentSnippet: activeTopics.map(t => t.content).join('\n---\n').slice(0, 300),
      activityType,
      questionFormat,
      objectiveCount: previewQuestions.filter(p => isObjectiveQuestion(p.question.type)).length,
      essayCount: previewQuestions.filter(p => isEssayQuestion(p.question.type)).length,
      durationMinutes: activityType === 'exam' ? durationMinutes : undefined,
      questions: questionListSnapshot,
      extraInstructions,
      shuffleQuestions,
      showAnswersAfterSubmission
    }));

    // Save to assignments list
    const currentAssignments = StorageService.getAssignments();
    StorageService.setAssignments([...newAssignments, ...currentAssignments]);

    if (currentUser) {
      await Promise.all(
        newAssignments.map(a => AssignmentApi.createAssignment(currentUser, a).catch(() => null))
      );
    }

    // If activityType is exam, also sync into Quizzes collection for each class
    if (activityType === 'exam') {
      const newQuizzes: Quiz[] = targetClasses.map((tClass, idx) => ({
        id: `quiz-${Date.now()}-${idx}`,
        classId: tClass.id,
        className: tClass.name.split(' - ')[0],
        title: title.trim(),
        subject,
        durationMinutes,
        openDate: new Date().toISOString(),
        closeDate: `${dueDate}T${dueTime}:00Z`,
        shuffleQuestions,
        shuffleOptions: true,
        status: saveStatus === 'published' ? 'open' : 'upcoming',
        questions: questionListSnapshot,
        submissionsCount: 0
      }));
      const quizzes = StorageService.getQuizzes();
      StorageService.setQuizzes([...newQuizzes, ...quizzes]);
    }

    // Add Audit Log
    StorageService.addAuditLog({
      userName: currentUser?.name || 'Cô Trần Thị Mai Phương',
      userRole: currentUser?.role || 'TEACHER',
      action: saveStatus === 'published' ? 'Giao bài tập từ ngân hàng' : 'Lưu nháp đề bài từ ngân hàng',
      entity: 'Assignment',
      entityId: newAssignments[0]?.id || `asg-${Date.now()}`,
      details: `${saveStatus === 'published' ? 'Giao' : 'Lưu nháp'} bài "${title.trim()}" (${
        previewQuestions.length
      } câu) cho ${targetClasses.length} lớp: ${targetClassNames}`
    });

    // Add notification
    StorageService.addNotification({
      userId: 'usr-student-1',
      title: `${activityType === 'homework' ? 'Bài tập mới' : 'Bài kiểm tra mới'}: ${title.trim()}`,
      message: `Giáo viên đã giao bài tập môn ${subject} cho các lớp ${targetClassNames}. Hạn nộp: ${dueDate} ${dueTime}.`,
      link: '/student/assignments',
      type: 'assignment',
      read: false
    });

    setIsSubmitting(false);
    setIsConfirmModalOpen(false);

    if (saveStatus === 'published') {
      success(`Đã giao bài "${title.trim()}" cho ${targetClasses.length} lớp (${targetClassNames}) thành công!`);
    } else {
      success(`Đã lưu nháp đề bài "${title.trim()}" cho ${targetClasses.length} lớp (${targetClassNames}) thành công!`);
    }

    navigate('/teacher/assignments');
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12 text-[#F4F7FF]">
      {/* Top Header */}
      <div>
        <button
          type="button"
          onClick={() => (currentStep === 2 ? setCurrentStep(1) : navigate('/teacher/assignments'))}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A9BCD5] hover:text-[#00D9FF] transition-colors mb-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{currentStep === 2 ? 'Quay lại cấu hình đề' : 'Quay lại danh sách bài tập'}</span>
        </button>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
              {currentStep === 1
                ? 'Ra Bài Tập Về Nhà / Bài Kiểm Tra Từ Ngân Hàng Câu Hỏi'
                : 'Xem Trước & Hoàn Thiện Đề Bài'}
            </h1>
            <p className="text-xs text-[#A9BCD5] mt-1">
              {currentStep === 1
                ? 'Lựa chọn chủ đề bài học (Màn 111), thiết lập dạng câu, số lượng và tạo đề thi tự động'
                : 'Kiểm tra nội dung câu hỏi, điều chỉnh điểm số, đổi câu hỏi và hoàn tất giao bài'}
            </p>
          </div>

          {/* Stepper indicator */}
          <div className="flex items-center gap-2 self-start sm:self-auto bg-[#081A35] border border-[#245078] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className={`px-3 py-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                currentStep === 1
                  ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-bold'
                  : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
              }`}
            >
              1. Cấu hình đề
            </button>
            <span className="text-[#245078]">→</span>
            <button
              type="button"
              onClick={() => previewQuestions.length > 0 && setCurrentStep(2)}
              disabled={previewQuestions.length === 0}
              className={`px-3 py-1.5 transition-colors whitespace-nowrap ${
                currentStep === 2
                  ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-bold'
                  : previewQuestions.length > 0
                  ? 'text-[#A9BCD5] hover:text-[#F4F7FF] cursor-pointer'
                  : 'text-[#A9BCD5]/40 opacity-50 cursor-not-allowed'
              }`}
            >
              2. Xem trước đề ({previewQuestions.length} câu)
            </button>
          </div>
        </div>
      </div>

      {/* Auto Reset Notice Banner */}
      {resetNotice && (
        <div className="p-3.5 bg-[#F5E900]/10 border border-[#F5E900]/40 text-[#F5E900] text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-[#F5E900] shrink-0 mt-0.5" />
          <div className="flex-1 font-medium">{resetNotice}</div>
        </div>
      )}

      {/* STEP 1: CẤU HÌNH ĐỀ & CHỌN CHỦ ĐỀ */}
      {currentStep === 1 && (
        <div className="space-y-6">
          {/* Card 1: Thông tin cơ bản & Chủ đề bài học */}
          <div className="cyber-panel p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#245078] pb-3">
              <span className="text-xs font-cyber font-bold text-[#00D9FF] uppercase tracking-wider flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#00D9FF]" />
                <span>1. Thông Tin Hoạt Động &amp; Ngữ Cảnh Bài Học</span>
              </span>

              {/* Activity Type Segmented Switcher */}
              <div className="flex items-center gap-1 bg-[#081A35] border border-[#245078] p-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setActivityType('homework')}
                  className={`px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                    activityType === 'homework'
                      ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E]'
                      : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
                  }`}
                >
                  Bài tập về nhà
                </button>
                <button
                  type="button"
                  onClick={() => setActivityType('exam')}
                  className={`px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                    activityType === 'exam'
                      ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E]'
                      : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
                  }`}
                >
                  Bài kiểm tra
                </button>
              </div>
            </div>

            {/* Class & Subject */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Lớp nhận bài */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#F4F7FF]">
                    Lớp nhận bài <span className="text-[#FF4D9D]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleAllClasses}
                    className="text-[11px] font-bold text-[#00D9FF] hover:text-[#33E3FF] transition-colors cursor-pointer"
                  >
                    {selectedClassIds.length === classes.length ? 'Bỏ chọn bớt' : 'Chọn tất cả các lớp'}
                  </button>
                </div>

                {/* Combobox Trigger Box */}
                <div
                  onClick={() => setIsClassDropdownOpen(prev => !prev)}
                  className="w-full min-h-[42px] px-3 py-1.5 bg-[#081A35] border border-[#245078] hover:border-[#00D9FF] cursor-pointer flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-1.5 flex-1">
                    {selectedClassIds.length === 0 ? (
                      <span className="text-[#A9BCD5]/50 text-xs">Bấm để chọn lớp nhận bài...</span>
                    ) : (
                      selectedClassIds.map(cId => {
                        const cls = classes.find(c => c.id === cId);
                        return (
                          <span
                            key={cId}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#00D9FF]/15 border border-[#00D9FF]/45 text-[#00D9FF] text-xs font-bold"
                          >
                            <span>{cls ? cls.name.split(' - ')[0] : cId}</span>
                            {selectedClassIds.length > 1 && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  handleToggleClass(cId);
                                }}
                                className="text-[#00D9FF] hover:text-white p-0.5"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        );
                      })
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[#A9BCD5] shrink-0">
                    <span className="text-[10px] bg-[#102746] border border-[#245078] px-2 py-0.5 font-mono font-bold text-[#00D9FF]">
                      {selectedClassIds.length}/{classes.length} lớp
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${isClassDropdownOpen ? 'rotate-180 text-[#00D9FF]' : ''}`}
                    />
                  </div>
                </div>

                {/* Dropdown Menu */}
                {isClassDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setIsClassDropdownOpen(false)}
                    />
                    <div className="absolute top-full left-0 right-0 mt-1.5 z-40 bg-[#0D2240] shadow-2xl border border-[#00D9FF]/50 max-h-64 overflow-y-auto p-1.5 space-y-1 text-xs">
                      {classes.map(c => {
                        const isSelected = selectedClassIds.includes(c.id);
                        return (
                          <div
                            key={c.id}
                            onClick={() => handleToggleClass(c.id)}
                            className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-[#00D9FF]/15 text-[#F4F7FF] font-semibold'
                                : 'hover:bg-[#16365B] text-[#A9BCD5]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                                  isSelected
                                    ? 'border-[#00D9FF] bg-[#00D9FF] text-[#06152E]'
                                    : 'border-[#245078]'
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <div>
                                <div className="font-semibold text-[#F4F7FF]">{c.name}</div>
                                <div className="text-[10px] text-[#A9BCD5]">
                                  {c.studentCount || 35} học sinh {c.room ? `• Phòng ${c.room}` : ''}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                  Môn học <span className="text-[#FF4D9D]">*</span>
                </label>
                <select
                  value={subject}
                  onChange={e => {
                    setSubject(e.target.value);
                    setTopicSearchTerm('');
                  }}
                  className="w-full px-3 py-2.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                >
                  {availableSubjects.map(sub => (
                    <option key={sub} value={sub} className="bg-[#0D2240]">
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 4.1 Những chủ đề thuộc môn {subject} */}
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="text-xs font-semibold text-[#F4F7FF] flex items-center gap-1.5 flex-wrap">
                  <span>
                    Những chủ đề thuộc môn{' '}
                    <span className="text-[#00D9FF] font-bold">{subject}</span>
                  </span>
                  <span className="text-[#FF4D9D]">*</span>
                </label>
                <div className="flex items-center gap-3">
                  {groupedTopics.past.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSelectAllPastTopics}
                      className="text-[11px] font-bold text-[#C79BFF] hover:text-[#F4F7FF] transition-colors cursor-pointer"
                    >
                      + Chọn tất cả buổi trước
                    </button>
                  )}
                  <Link
                    to="/teacher/topics"
                    target="_blank"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00D9FF] hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Quản lý chủ đề (Màn 111)</span>
                  </Link>
                </div>
              </div>

              {relevantTopics.length === 0 ? (
                <div className="p-3.5 bg-[#F5E900]/10 border border-[#F5E900]/45 text-xs text-[#F4F7FF] flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#F5E900] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-[#F5E900]">
                      Chưa có chủ đề nào thuộc môn {subject} cho các lớp đã chọn ({classes.filter(c => selectedClassIds.includes(c.id)).map(c => c.name.split(' - ')[0]).join(', ')}).
                    </p>
                    <p className="text-[11px] mt-0.5 text-[#A9BCD5]">
                      Vui lòng mở Màn hình 111 để thêm chủ đề bài học cho môn {subject} trước khi tạo đề từ ngân hàng.
                    </p>
                    <Link
                      to="/teacher/topics"
                      className="mt-2 inline-flex items-center gap-1 px-3 py-1 bg-[#F5E900] text-[#06152E] text-xs font-bold hover:bg-[#FFF540]"
                    >
                      <Plus className="w-3 h-3" /> Tạo chủ đề mới (Màn 111)
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="relative">
                  {/* Combobox Trigger Box */}
                  <div
                    onClick={() => setIsTopicDropdownOpen(prev => !prev)}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#081A35] border border-[#245078] hover:border-[#00D9FF] cursor-pointer flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 flex-1">
                      {selectedTopicIds.length === 0 ? (
                        <span className="text-[#A9BCD5]/50 text-xs">
                          Bấm để chọn những chủ đề thuộc môn {subject}...
                        </span>
                      ) : (
                        activeTopics.map(t => (
                          <span
                            key={t.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#00D9FF]/15 border border-[#00D9FF]/45 text-[#00D9FF] text-xs font-medium"
                          >
                            <span className="max-w-[200px] truncate">{t.title}</span>
                            <span className="text-[10px] text-[#A9BCD5] font-mono">
                              ({t.period || t.sessionDate})
                            </span>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleToggleTopic(t.id);
                              }}
                              className="text-[#00D9FF] hover:text-white p-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[#A9BCD5] shrink-0">
                      <span className="text-[10px] bg-[#102746] border border-[#245078] px-1.5 py-0.5 font-mono font-bold text-[#00D9FF]">
                        {selectedTopicIds.length}/{relevantTopics.length}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${isTopicDropdownOpen ? 'rotate-180 text-[#00D9FF]' : ''}`}
                      />
                    </div>
                  </div>

                  {/* Combobox Dropdown Menu */}
                  {isTopicDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setIsTopicDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-1.5 z-40 bg-[#0D2240] shadow-2xl border border-[#00D9FF]/50 max-h-72 overflow-y-auto p-2 space-y-2 text-xs">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-[#00D9FF]/70 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={topicSearchTerm}
                            onChange={e => setTopicSearchTerm(e.target.value)}
                            placeholder={`Tìm kiếm những chủ đề thuộc môn ${subject}...`}
                            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] outline-none"
                            onClick={e => e.stopPropagation()}
                          />
                        </div>

                        {groupedTopics.current.length > 0 && (
                          <div className="space-y-1">
                            <div className="px-2 py-1 text-[10px] font-cyber font-bold uppercase tracking-wider text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/30">
                              Buổi học hiện tại / Gần nhất
                            </div>
                            {groupedTopics.current
                              .filter(
                                t =>
                                  !topicSearchTerm ||
                                  t.title.toLowerCase().includes(topicSearchTerm.toLowerCase()) ||
                                  t.content.toLowerCase().includes(topicSearchTerm.toLowerCase())
                              )
                              .map(t => {
                                const isSelected = selectedTopicIds.includes(t.id);
                                const qCount = StorageService.getQuestionsForTopic(t.id, subject).filter(
                                  isQuestionEligible
                                ).length;

                                return (
                                  <div
                                    key={t.id}
                                    onClick={() => handleToggleTopic(t.id)}
                                    className={`px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                      isSelected
                                        ? 'bg-[#00D9FF]/15 text-[#F4F7FF] font-semibold'
                                        : 'hover:bg-[#16365B] text-[#A9BCD5]'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 truncate flex-1">
                                      <div
                                        className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                                          isSelected
                                            ? 'border-[#00D9FF] bg-[#00D9FF] text-[#06152E]'
                                            : 'border-[#245078]'
                                        }`}
                                      >
                                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                      </div>
                                      <div className="truncate">
                                        <div className="truncate font-medium text-[#F4F7FF]">{t.title}</div>
                                        <div className="text-[10px] text-[#A9BCD5]">
                                          {t.period ? `${t.period} • ` : ''}
                                          {t.sessionDate}
                                        </div>
                                      </div>
                                    </div>
                                    <span className="text-[10px] bg-[#102746] border border-[#245078] text-[#00D9FF] px-2 py-0.5 font-bold shrink-0">
                                      {qCount} câu
                                    </span>
                                  </div>
                                );
                              })}
                          </div>
                        )}

                        {groupedTopics.past.length > 0 && (
                          <div className="space-y-1 pt-1 border-t border-[#245078]">
                            <div className="px-2 py-1 text-[10px] font-cyber font-bold uppercase tracking-wider text-[#A9BCD5] bg-[#102746] flex items-center justify-between">
                              <span>Các buổi học trước đó có liên quan</span>
                              <span className="text-[9px] text-[#00D9FF]">Có thể chọn nhiều</span>
                            </div>
                            {groupedTopics.past
                              .filter(
                                t =>
                                  !topicSearchTerm ||
                                  t.title.toLowerCase().includes(topicSearchTerm.toLowerCase()) ||
                                  t.content.toLowerCase().includes(topicSearchTerm.toLowerCase())
                              )
                              .map(t => {
                                const isSelected = selectedTopicIds.includes(t.id);
                                const qCount = StorageService.getQuestionsForTopic(t.id, subject).filter(
                                  isQuestionEligible
                                ).length;

                                return (
                                  <div
                                    key={t.id}
                                    onClick={() => handleToggleTopic(t.id)}
                                    className={`px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                      isSelected
                                        ? 'bg-[#00D9FF]/15 text-[#F4F7FF] font-semibold'
                                        : 'hover:bg-[#16365B] text-[#A9BCD5]'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 truncate flex-1">
                                      <div
                                        className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                                          isSelected
                                            ? 'border-[#00D9FF] bg-[#00D9FF] text-[#06152E]'
                                            : 'border-[#245078]'
                                        }`}
                                      >
                                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                      </div>
                                      <div className="truncate">
                                        <div className="truncate font-medium text-[#F4F7FF]">{t.title}</div>
                                        <div className="text-[10px] text-[#A9BCD5]">
                                          {t.period ? `${t.period} • ` : ''}
                                          {t.sessionDate}
                                        </div>
                                      </div>
                                    </div>
                                    <span className="text-[10px] bg-[#102746] border border-[#245078] text-[#00D9FF] px-2 py-0.5 font-bold shrink-0">
                                      {qCount} câu
                                    </span>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Aggregated proportional topic summary badge */}
              {activeTopics.length > 0 && (
                <div className="p-3.5 bg-[#102746] border border-[#245078] text-xs space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#F4F7FF]">
                        {activeTopics.length === 1
                          ? `100% câu hỏi thuộc chủ đề: ${activeTopics[0].title}`
                          : `Phân bổ đều ${activeTopics.length} chủ đề (${Math.round(100 / activeTopics.length)}% / chủ đề)`}
                      </span>
                      <div className="text-[11px] text-[#A9BCD5] mt-0.5">
                        Hệ thống tự động chia tỷ lệ đồng đều từng chủ đề cho cả câu trắc nghiệm và tự luận
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-auto shrink-0 flex-wrap">
                      <span className="px-2.5 py-1 bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/40 font-bold text-[11px]">
                        {availableObjectiveCount} trắc nghiệm
                      </span>
                      <span className="px-2.5 py-1 bg-[#A45CFF]/15 text-[#C79BFF] border border-[#A45CFF]/40 font-bold text-[11px]">
                        {availableEssayCount} tự luận
                      </span>
                      <span className="px-2.5 py-1 bg-[#081A35] text-[#F4F7FF] border border-[#245078] font-bold text-[11px]">
                        Tổng: {topicPoolQuestions.length} câu khả dụng
                      </span>
                    </div>
                  </div>

                  {/* Per-topic proportional quota breakdown */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#245078]/70">
                    {proportionalAllocations.map(alloc => (
                      <div
                        key={alloc.topic.id}
                        className="px-2.5 py-2 bg-[#081A35] border border-[#245078] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 bg-[#00D9FF]/15 border border-[#00D9FF]/40 text-[#00D9FF] font-mono font-bold text-[10px] shrink-0">
                              {alloc.sharePercent}%
                            </span>
                            <span className="text-[11px] font-semibold text-[#F4F7FF] truncate">
                              {alloc.topic.title}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#A9BCD5] mt-1 font-mono">
                            {requiredObjective > 0 && (
                              <span className={alloc.missingObjective > 0 ? 'text-[#FF7AB8]' : 'text-[#18D9A0]'}>
                                TN: {alloc.objectiveQuota} (Có {alloc.availableObjective})
                              </span>
                            )}
                            {requiredObjective > 0 && requiredEssay > 0 && <span className="mx-1.5">•</span>}
                            {requiredEssay > 0 && (
                              <span className={alloc.missingEssay > 0 ? 'text-[#FF7AB8]' : 'text-[#18D9A0]'}>
                                TL: {alloc.essayQuota} (Có {alloc.availableEssay})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {topicPoolQuestions.length === 0 && (
                    <div className="mt-2 pt-2 border-t border-[#245078] flex items-center justify-between text-[#FF7AB8] text-[11px] font-medium">
                      <span>Các chủ đề đã chọn chưa có câu hỏi đủ điều kiện trong ngân hàng câu hỏi.</span>
                      <Link
                        to="/teacher/question-bank"
                        className="text-[#00D9FF] hover:underline font-bold inline-flex items-center gap-1"
                      >
                        Thêm câu hỏi ngay <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Title input */}
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                Tiêu đề bài tập / bài kiểm tra <span className="text-[#FF4D9D]">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="VD: Bài tập về nhà: Phép nhân và chia phân số"
                className="w-full px-3.5 py-2.5 text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] outline-none"
              />
            </div>
          </div>

          {/* Card 2: Cấu hình Dạng bài & Số câu hỏi */}
          <div className="cyber-panel p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#245078] pb-3">
              <span className="text-xs font-cyber font-bold text-[#00D9FF] uppercase tracking-wider flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#00D9FF]" />
                <span>2. Dạng Bài &amp; Số Lượng Câu Hỏi</span>
              </span>

              <div className="flex items-center gap-1.5 text-xs text-[#A9BCD5]">
                <span className="text-[11px] font-medium">Mức độ nhận thức:</span>
                <select
                  value={difficultyFilter}
                  onChange={e => setDifficultyFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] outline-none font-medium"
                >
                  <option value="all" className="bg-[#0D2240]">Tất cả mức độ</option>
                  <option value="Dễ" className="bg-[#0D2240]">Nhận biết (Dễ)</option>
                  <option value="Trung bình" className="bg-[#0D2240]">Thông hiểu (Trung bình)</option>
                  <option value="Khó" className="bg-[#0D2240]">Vận dụng / Vận dụng cao (Khó)</option>
                </select>
              </div>
            </div>

            {/* 4.2 Combobox Chọn dạng bài */}
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                Chọn dạng bài <span className="text-[#FF4D9D]">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setQuestionFormat('mixed')}
                  className={`p-3 border text-left transition-all cursor-pointer ${
                    questionFormat === 'mixed'
                      ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#F4F7FF] shadow-[0_0_12px_rgba(0,217,255,0.2)]'
                      : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5]'
                  }`}
                >
                  <div className="font-bold text-xs flex items-center justify-between text-[#F4F7FF]">
                    <span>Trắc nghiệm và tự luận</span>
                    {questionFormat === 'mixed' && <CheckCircle2 className="w-4 h-4 text-[#00D9FF]" />}
                  </div>
                  <p className="text-[11px] text-[#A9BCD5] mt-1">
                    Kết hợp 2 dạng câu hỏi trong cùng một đề
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setQuestionFormat('objective')}
                  className={`p-3 border text-left transition-all cursor-pointer ${
                    questionFormat === 'objective'
                      ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#F4F7FF] shadow-[0_0_12px_rgba(0,217,255,0.2)]'
                      : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5]'
                  }`}
                >
                  <div className="font-bold text-xs flex items-center justify-between text-[#F4F7FF]">
                    <span>Trắc nghiệm</span>
                    {questionFormat === 'objective' && <CheckCircle2 className="w-4 h-4 text-[#00D9FF]" />}
                  </div>
                  <p className="text-[11px] text-[#A9BCD5] mt-1">
                    Toàn bộ câu hỏi trắc nghiệm (1–20 câu)
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setQuestionFormat('essay')}
                  className={`p-3 border text-left transition-all cursor-pointer ${
                    questionFormat === 'essay'
                      ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#F4F7FF] shadow-[0_0_12px_rgba(0,217,255,0.2)]'
                      : 'border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#A9BCD5]'
                  }`}
                >
                  <div className="font-bold text-xs flex items-center justify-between text-[#F4F7FF]">
                    <span>Tự luận</span>
                    {questionFormat === 'essay' && <CheckCircle2 className="w-4 h-4 text-[#00D9FF]" />}
                  </div>
                  <p className="text-[11px] text-[#A9BCD5] mt-1">
                    Toàn bộ câu hỏi tự luận / giải bài toán
                  </p>
                </button>
              </div>
            </div>

            {/* 4.3 Chọn số câu */}
            <div className="p-4 bg-[#102746] border border-[#245078] space-y-4">
              <div className="text-xs font-semibold text-[#F4F7FF]">
                Cấu hình số lượng câu hỏi khả dụng theo ngân hàng:
              </div>

              {questionFormat === 'mixed' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-[#F4F7FF]">Số câu Trắc nghiệm (1–20)</label>
                      <span className="text-[11px] font-bold text-[#00D9FF] font-mono">
                        Có: {availableObjectiveCount} / Cần: {objectiveCount}
                      </span>
                    </div>
                    <select
                      value={objectiveCount}
                      onChange={e => setObjectiveCount(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none font-semibold"
                    >
                      {Array.from({ length: 20 }, (_, i) => i + 1).map(num => (
                        <option key={num} value={num} className="bg-[#0D2240]">
                          {num} câu trắc nghiệm
                        </option>
                      ))}
                    </select>
                    {objectiveCount > availableObjectiveCount && (
                      <div className="text-[11px] text-[#FF7AB8] font-semibold mt-1.5 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#FF4D9D] shrink-0" />
                        <span>Thiếu {objectiveCount - availableObjectiveCount} câu trắc nghiệm!</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-[#F4F7FF]">Số câu Tự luận (1–10)</label>
                      <span className="text-[11px] font-bold text-[#00D9FF] font-mono">
                        Có: {availableEssayCount} / Cần: {essayCount}
                      </span>
                    </div>
                    <select
                      value={essayCount}
                      onChange={e => setEssayCount(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none font-semibold"
                    >
                      {Array.from({ length: 10 }, (_, i) => i + 1).map(num => (
                        <option key={num} value={num} className="bg-[#0D2240]">
                          {num} câu tự luận
                        </option>
                      ))}
                    </select>
                    {essayCount > availableEssayCount && (
                      <div className="text-[11px] text-[#FF7AB8] font-semibold mt-1.5 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#FF4D9D] shrink-0" />
                        <span>Thiếu {essayCount - availableEssayCount} câu tự luận!</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {questionFormat === 'objective' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-[#F4F7FF]">Số câu Trắc nghiệm (1–20)</label>
                    <span className="text-[11px] font-bold text-[#00D9FF] font-mono">
                      Có: {availableObjectiveCount} / Cần: {objectiveCount}
                    </span>
                  </div>
                  <select
                    value={objectiveCount}
                    onChange={e => setObjectiveCount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none font-semibold"
                  >
                    {Array.from({ length: 20 }, (_, i) => i + 1).map(num => (
                      <option key={num} value={num} className="bg-[#0D2240]">
                        {num} câu trắc nghiệm
                      </option>
                    ))}
                  </select>
                  {objectiveCount > availableObjectiveCount && (
                    <div className="text-[11px] text-[#FF7AB8] font-semibold mt-1.5 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#FF4D9D] shrink-0" />
                      <span>Thiếu {objectiveCount - availableObjectiveCount} câu trắc nghiệm!</span>
                    </div>
                  )}
                </div>
              )}

              {questionFormat === 'essay' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-[#F4F7FF]">Số câu Tự luận (1–10)</label>
                    <span className="text-[11px] font-bold text-[#00D9FF] font-mono">
                      Có: {availableEssayCount} / Cần: {essayCount}
                    </span>
                  </div>
                  <select
                    value={essayCount}
                    onChange={e => setEssayCount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none font-semibold"
                  >
                    {Array.from({ length: 10 }, (_, i) => i + 1).map(num => (
                      <option key={num} value={num} className="bg-[#0D2240]">
                        {num} câu tự luận
                      </option>
                    ))}
                  </select>
                  {essayCount > availableEssayCount && (
                    <div className="text-[11px] text-[#FF7AB8] font-semibold mt-1.5 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#FF4D9D] shrink-0" />
                      <span>Thiếu {essayCount - availableEssayCount} câu tự luận!</span>
                    </div>
                  )}
                </div>
              )}

              <div className="p-3.5 sm:p-4 bg-[#081A35] border border-[#00D9FF]/50 text-[#F4F7FF] space-y-3 shadow-[0_0_16px_rgba(0,217,255,0.12)]">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" />
                    <p className="text-xs text-[#A9BCD5] leading-relaxed font-normal">
                      {needsTopicAiTopUp
                        ? `Một hoặc nhiều chủ đề chưa đủ số câu theo tỷ lệ phân bổ đều (${
                            activeTopics.length > 0 ? Math.round(100 / activeTopics.length) : 100
                          }%/chủ đề). Bấm để Gemini AI (${activeAiModel}) biên soạn bổ sung đúng phần còn thiếu hoặc tạo nguyên đề mới.`
                        : `Bạn có thể yêu cầu Gemini AI (${activeAiModel}) biên soạn trực tiếp bộ câu hỏi trắc nghiệm & tự luận mới chia đều ${
                            activeTopics.length > 0 ? Math.round(100 / activeTopics.length) : 100
                          }% cho mỗi chủ đề đã chọn và mở xem trước ngay.`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {needsTopicAiTopUp && (
                      <button
                        type="button"
                        onClick={() => handleAutoGenerateQuestions(false, false)}
                        disabled={isGeneratingAiQuestions || activeTopics.length === 0}
                        className="px-3 py-2 border border-[#00D9FF]/60 bg-[#0D2240] hover:bg-[#16365B] text-[#00D9FF] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
                      >
                        <Sparkles className={`w-3.5 h-3.5 ${isGeneratingAiQuestions ? 'animate-spin' : ''}`} />
                        <span>{isGeneratingAiQuestions ? 'Đang biên soạn...' : 'Bổ Sung Câu Thiếu'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAutoGenerateQuestions(true, true)}
                      disabled={isGeneratingAiQuestions || activeTopics.length === 0}
                      className="px-3.5 py-2 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all cyber-clip-sm"
                    >
                      <Sparkles className={`w-3.5 h-3.5 ${isGeneratingAiQuestions ? 'animate-spin' : ''}`} />
                      <span>
                        {isGeneratingAiQuestions
                          ? 'Gemini AI đang biên soạn đề...'
                          : 'Gemini AI Tạo Đề & Xem Trước'}
                      </span>
                    </button>
                  </div>
                </div>

                {aiErrorMessage && (
                  <div className="p-2.5 bg-[#FF4D9D]/10 border border-[#FF4D9D]/50 text-[#FF7AB8] text-[11px] flex items-start gap-2 leading-relaxed">
                    <AlertCircle className="w-4 h-4 text-[#FF4D9D] shrink-0 mt-0.5" />
                    <span className="flex-1">{aiErrorMessage}</span>
                    <button
                      type="button"
                      onClick={() => setAiErrorMessage(null)}
                      className="text-[#FF7AB8] hover:text-white cursor-pointer"
                      aria-label="Đóng thông báo lỗi"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 4.4 Yêu cầu thêm */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#F4F7FF]">
                  Yêu cầu thêm của giáo viên <span className="text-[#A9BCD5] font-normal">(không bắt buộc)</span>
                </label>
                <span className="text-[11px] text-[#A9BCD5] font-mono">{extraInstructions.length} / 1.000 ký tự</span>
              </div>
              <textarea
                rows={3}
                maxLength={1000}
                value={extraInstructions}
                onChange={e => setExtraInstructions(e.target.value)}
                placeholder="Ghi chú thêm: Yêu cầu trình bày các bước giải chi tiết, không dùng máy tính cầm tay, lưu ý vẽ hình bằng thước thẳng..."
                className="w-full p-3 text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] outline-none leading-relaxed"
              />
            </div>
          </div>

          {/* Card 3: Thiết lập hạn nộp & Thang điểm */}
          <div className="cyber-panel p-6 space-y-4">
            <span className="text-xs font-cyber font-bold text-[#00D9FF] uppercase tracking-wider flex items-center gap-2 border-b border-[#245078] pb-3">
              <Clock className="w-4 h-4 text-[#00D9FF]" />
              <span>3. Thiết Lập Thời Gian &amp; Điểm Số</span>
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                  Hạn nộp bài <span className="text-[#FF4D9D]">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">Giờ hết hạn</label>
                <input
                  type="time"
                  required
                  value={dueTime}
                  onChange={e => setDueTime(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                  {activityType === 'exam' ? 'Thời gian làm bài (phút)' : 'Thang điểm tối đa'}
                </label>
                {activityType === 'exam' ? (
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={durationMinutes}
                    onChange={e => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none font-mono"
                  />
                ) : (
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={maxScore}
                    onChange={e => setMaxScore(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none font-mono"
                  />
                )}
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-6 text-xs text-[#A9BCD5]">
              <label className="inline-flex items-center gap-2 cursor-pointer hover:text-[#F4F7FF]">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={e => setShuffleQuestions(e.target.checked)}
                  className="accent-[#00D9FF] w-4 h-4"
                />
                <span>Xáo trộn thứ tự câu hỏi khi học sinh làm bài</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer hover:text-[#F4F7FF]">
                <input
                  type="checkbox"
                  checked={showAnswersAfterSubmission}
                  onChange={e => setShowAnswersAfterSubmission(e.target.checked)}
                  className="accent-[#00D9FF] w-4 h-4"
                />
                <span>Hiển thị đáp án và lời giải chi tiết sau khi nộp</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/teacher/assignments')}
              className="px-5 py-2.5 border border-[#245078] bg-[#0D2240] hover:bg-[#16365B] text-[#F4F7FF] text-xs font-semibold transition-colors cursor-pointer"
            >
              Hủy bỏ
            </button>

            <button
              type="button"
              disabled={isShortOfQuestions || activeTopics.length === 0}
              onClick={handleGenerateQuestions}
              className="flex items-center gap-2 px-5 py-2.5 border border-[#00D9FF]/60 bg-[#0D2240] hover:bg-[#16365B] text-[#00D9FF] text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Layers className="w-4 h-4" />
              <span>Lấy Từ Ngân Hàng Có Sẵn</span>
            </button>

            <button
              type="button"
              disabled={isGeneratingAiQuestions || activeTopics.length === 0}
              onClick={() => handleAutoGenerateQuestions(true, true)}
              className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] text-xs font-bold shadow-[0_0_16px_rgba(0,217,255,0.28)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed cyber-clip-sm"
            >
              <Sparkles className={`w-4 h-4 ${isGeneratingAiQuestions ? 'animate-spin' : ''}`} />
              <span>
                {isGeneratingAiQuestions
                  ? 'Gemini AI đang biên soạn đề...'
                  : 'Tạo Đề Bằng Gemini AI & Xem Trước'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: MÀN HÌNH XEM TRƯỚC (PREVIEW) & CHỈNH SỬA ĐỀ */}
      {currentStep === 2 && (
        <div className="space-y-6">
          <div className="cyber-panel p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 text-[11px] font-cyber font-bold bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/40">
                  {activityType === 'homework' ? 'Bài tập về nhà' : 'Bài kiểm tra'}
                </span>
                <span className="text-[#245078]">•</span>
                <span className="font-semibold text-xs text-[#F4F7FF]">
                  Lớp {classes.filter(c => selectedClassIds.includes(c.id)).map(c => c.name.split(' - ')[0]).join(', ')}
                </span>
                <span className="text-[#245078]">•</span>
                <span className="font-semibold text-xs text-[#00D9FF]">Môn {subject}</span>
              </div>
              <h2 className="text-lg font-cyber font-bold text-[#F4F7FF] mt-1.5">{title}</h2>
              <p className="text-xs text-[#A9BCD5] mt-0.5">
                Chủ đề: <strong className="text-[#F4F7FF]">{activeTopics.map(t => t.title).join('; ')}</strong> | Hạn nộp:{' '}
                {dueDate} ({dueTime})
              </p>
            </div>

            <div className="flex items-center gap-4 bg-[#102746] px-4 py-2.5 border border-[#245078] shrink-0">
              <div className="text-center">
                <span className="block text-[11px] text-[#A9BCD5] font-medium">Tổng số câu</span>
                <span className="font-cyber font-bold text-sm text-[#F4F7FF] tabular-nums">
                  {previewQuestions.length} câu
                </span>
              </div>
              <div className="w-px h-8 bg-[#245078]" />
              <div className="text-center">
                <span className="block text-[11px] text-[#A9BCD5] font-medium">Tổng điểm đề</span>
                <span
                  className={`font-cyber font-bold text-sm tabular-nums ${
                    Math.abs(totalPreviewPoints - maxScore) < 0.01 ? 'text-[#18D9A0]' : 'text-[#F5E900]'
                  }`}
                >
                  {totalPreviewPoints} / {maxScore} đ
                </span>
              </div>
            </div>
          </div>

          {aiWarnings.length > 0 && (
            <div className="p-3 bg-[#F5E900]/10 border border-[#F5E900]/45 text-[#F4F7FF] text-xs space-y-1">
              <div className="font-bold text-[#F5E900] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Lưu ý kiểm định chất lượng đề AI:</span>
              </div>
              <ul className="list-disc pl-5 text-[11px] text-[#A9BCD5] space-y-0.5">
                {aiWarnings.map((w, wi) => (
                  <li key={wi}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {aiErrorMessage && (
            <div className="p-3 bg-[#FF4D9D]/10 border border-[#FF4D9D]/50 text-[#FF7AB8] text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#FF4D9D] shrink-0 mt-0.5" />
              <span className="flex-1">{aiErrorMessage}</span>
              <button
                type="button"
                onClick={() => setAiErrorMessage(null)}
                className="text-[#FF7AB8] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="space-y-4">
            {previewQuestions.map((item, index) => {
              const q = item.question;
              const isObj = isObjectiveQuestion(q.type);
              const isEditing = editingPreviewIndex === index;
              const isSavedToBank = savedToBankSet.has(q.id);

              return (
                <div
                  key={q.id + index}
                  className={`cyber-panel p-5 space-y-3 transition-colors ${
                    isEditing ? 'border-[#00D9FF]' : 'hover:border-[#00D9FF]/50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="w-6 h-6 bg-[#00D9FF] text-[#06152E] flex items-center justify-center font-cyber font-bold text-xs">
                        {index + 1}
                      </span>
                      <span className="font-semibold text-xs text-[#F4F7FF]">
                        {isObj ? 'Trắc nghiệm' : 'Tự luận'}
                      </span>
                      {q.topic && (
                        <span className="text-[11px] text-[#00D9FF] bg-[#00D9FF]/10 border border-[#00D9FF]/35 px-2 py-0.5 font-semibold max-w-[240px] truncate">
                          {q.topic}
                        </span>
                      )}
                      {q.tags?.includes('Gemini AI') && (
                        <span className="text-[11px] text-[#C79BFF] bg-[#A45CFF]/15 border border-[#A45CFF]/40 px-2 py-0.5 font-semibold inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          Gemini AI ({q.tags.find(t => t.startsWith('gemini-')) || activeAiModel})
                        </span>
                      )}
                      <span className="text-[11px] text-[#A9BCD5] bg-[#102746] border border-[#245078] px-2 py-0.5">
                        Độ khó: {q.cognitiveLevel || q.difficulty}
                      </span>
                      {isSavedToBank && (
                        <span className="text-[10px] text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/40 px-1.5 py-0.5 font-bold">
                          Đã lưu ngân hàng
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5 bg-[#081A35] px-2 py-1 border border-[#245078]">
                        <span className="text-[11px] text-[#A9BCD5]">Điểm:</span>
                        <input
                          type="number"
                          step={0.25}
                          min={0.1}
                          max={100}
                          value={item.points}
                          onChange={e => handleUpdatePoints(index, Number(e.target.value))}
                          className="w-12 text-center text-xs font-bold text-[#00D9FF] bg-[#102746] border border-[#245078] outline-none font-mono"
                        />
                        <span className="text-[11px] text-[#A9BCD5]">đ</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setEditingPreviewIndex(isEditing ? null : index)}
                        className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                          isEditing
                            ? 'bg-[#00D9FF] text-[#06152E] border-[#00D9FF] font-bold'
                            : 'text-[#F4F7FF] hover:bg-[#16365B] border-[#245078]'
                        }`}
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{isEditing ? 'Xong' : 'Sửa'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSwapQuestion(index)}
                        title="Đổi câu hỏi khác từ ngân hàng"
                        className="flex items-center gap-1 px-2.5 py-1 text-xs text-[#00D9FF] hover:bg-[#16365B] border border-[#00D9FF]/45 font-medium transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Đổi câu</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveQuestion(index)}
                        title="Bỏ câu này"
                        className="p-1.5 text-[#A9BCD5] hover:text-[#FF4D9D] hover:bg-[#FF4D9D]/15 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-3 pl-8 pt-1">
                      <div>
                        <label className="block text-[11px] text-[#A9BCD5] mb-1">
                          Nội dung câu hỏi (hỗ trợ công thức LaTeX $...$)
                        </label>
                        <textarea
                          rows={3}
                          value={q.prompt}
                          onChange={e => handleUpdatePreviewQuestion(index, { prompt: e.target.value })}
                          className="w-full p-2.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                        />
                      </div>

                      {isObj && q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, optIdx) => {
                            const letter = String.fromCharCode(65 + optIdx);
                            const isCorrect = isOptionCorrect(optIdx, q.correctAnswer);
                            return (
                              <div key={optIdx} className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdatePreviewQuestion(index, { correctAnswer: String(optIdx) })
                                  }
                                  title="Chọn làm đáp án đúng"
                                  className={`w-6 h-6 text-[11px] font-bold shrink-0 border cursor-pointer ${
                                    isCorrect
                                      ? 'bg-[#18D9A0] text-[#06152E] border-[#18D9A0]'
                                      : 'bg-[#081A35] text-[#A9BCD5] border-[#245078]'
                                  }`}
                                >
                                  {letter}
                                </button>
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={e => handleUpdatePreviewOption(index, optIdx, e.target.value)}
                                  className="flex-1 px-2 py-1.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {!isObj && (
                        <div>
                          <label className="block text-[11px] text-[#A9BCD5] mb-1">Đáp án chuẩn</label>
                          <input
                            type="text"
                            value={String(q.correctAnswer || '')}
                            onChange={e =>
                              handleUpdatePreviewQuestion(index, { correctAnswer: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] text-[#A9BCD5] mb-1">
                          Lời giải chi tiết / Hướng dẫn chấm
                        </label>
                        <textarea
                          rows={3}
                          value={q.explanation || ''}
                          onChange={e =>
                            handleUpdatePreviewQuestion(index, { explanation: e.target.value })
                          }
                          className="w-full p-2.5 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="text-xs text-[#F4F7FF] font-medium leading-relaxed whitespace-pre-wrap pl-8">
                        <MathText text={q.prompt} />
                      </div>

                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-8 pt-1">
                          {q.options.map((opt, optIdx) => {
                            const letter = String.fromCharCode(65 + optIdx);
                            const isCorrect = isOptionCorrect(optIdx, q.correctAnswer);

                            return (
                              <div
                                key={optIdx}
                                className={`p-2.5 border text-xs flex items-center gap-2 ${
                                  isCorrect
                                    ? 'border-[#18D9A0]/60 bg-[#18D9A0]/15 text-[#F4F7FF] font-semibold'
                                    : 'border-[#245078] bg-[#102746] text-[#A9BCD5]'
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 flex items-center justify-center font-bold text-[11px] shrink-0 ${
                                    isCorrect
                                      ? 'bg-[#18D9A0] text-[#06152E]'
                                      : 'bg-[#081A35] text-[#A9BCD5] border border-[#245078]'
                                  }`}
                                >
                                  {letter}
                                </span>
                                <span className="flex-1">
                                  <MathText text={opt} />
                                </span>
                                {isCorrect && (
                                  <span className="text-[10px] font-bold text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/40 px-1.5 py-0.5 shrink-0">
                                    Đáp án đúng
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {!isObj && q.correctAnswer && (
                        <div className="ml-8 p-2 bg-[#18D9A0]/10 border border-[#18D9A0]/35 text-[11px] text-[#F4F7FF]">
                          <span className="font-bold text-[#18D9A0]">Đáp án chuẩn:</span>{' '}
                          <MathText text={String(q.correctAnswer)} />
                        </div>
                      )}

                      {q.explanation && (
                        <div className="ml-8 p-2.5 bg-[#081A35] border border-[#245078] text-[11px] text-[#A9BCD5] leading-relaxed whitespace-pre-wrap">
                          <span className="font-bold text-[#00D9FF]">Lời giải / Hướng dẫn chấm:</span>{' '}
                          <MathText text={q.explanation} />
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="bg-[#0A2042]/95 border border-[#00D9FF]/50 p-4 shadow-[0_0_24px_rgba(0,217,255,0.16)] flex flex-col lg:flex-row items-center justify-between gap-3 sticky bottom-4 z-20">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="px-4 py-2 border border-[#245078] bg-[#0D2240] hover:bg-[#16365B] text-[#F4F7FF] text-xs font-semibold cursor-pointer"
              >
                ← Quay lại chỉnh cấu hình
              </button>

              <button
                type="button"
                disabled={isGeneratingAiQuestions}
                onClick={() => handleAutoGenerateQuestions(true, true)}
                className="flex items-center gap-1.5 px-3.5 py-2 border border-[#A45CFF]/55 bg-[#A45CFF]/15 hover:bg-[#A45CFF]/25 text-[#C79BFF] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Sparkles className={`w-3.5 h-3.5 ${isGeneratingAiQuestions ? 'animate-spin' : ''}`} />
                <span>{isGeneratingAiQuestions ? 'Gemini AI đang biên soạn đề...' : 'Tạo Lại Đề AI'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const count = handleSaveQuestionsToBank(previewQuestions.map(p => p.question));
                  if (count > 0) {
                    success(`Đã lưu ${count} câu hỏi mới vào Ngân hàng câu hỏi!`);
                  } else {
                    info('Tất cả câu hỏi trong đề này đã có sẵn trong Ngân hàng câu hỏi.');
                  }
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 border border-[#18D9A0]/55 bg-[#18D9A0]/15 hover:bg-[#18D9A0]/25 text-[#18D9A0] text-xs font-bold transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Lưu Vào Ngân Hàng</span>
              </button>

              <button
                type="button"
                onClick={() => handleExecuteSave('draft')}
                className="flex items-center gap-1.5 px-4 py-2 border border-[#00D9FF]/50 bg-[#0D2240] hover:bg-[#16365B] text-[#F4F7FF] text-xs font-bold transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Lưu Bản Nháp</span>
              </button>

              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(true)}
                className="flex items-center gap-1.5 px-6 py-2 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] text-xs font-bold shadow-[0_0_16px_rgba(0,217,255,0.3)] transition-colors cursor-pointer cyber-clip-sm"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Xác Nhận &amp; Giao Bài</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal Before Publishing */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#030A1A]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="cyber-panel w-full max-w-md overflow-hidden">
            <div className="p-6 space-y-4">
              <div className="w-12 h-12 bg-[#00D9FF]/15 border border-[#00D9FF]/50 text-[#00D9FF] flex items-center justify-center mx-auto">
                <Send className="w-6 h-6" />
              </div>

              <div className="text-center">
                <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">Xác Nhận Giao Bài Tập</h3>
                <p className="text-xs text-[#A9BCD5] mt-1">
                  Bài tập sẽ được phát hành tới tất cả học sinh trong lớp học.
                </p>
              </div>

              <div className="p-3.5 bg-[#081A35] border border-[#245078] text-xs space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-[#A9BCD5]">Tên bài:</span>
                  <span className="font-bold text-[#F4F7FF] text-right">{title}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#A9BCD5]">Lớp nhận:</span>
                  <span className="font-bold text-[#F4F7FF] text-right">
                    {classes.filter(c => selectedClassIds.includes(c.id)).map(c => c.name.split(' - ')[0]).join(', ')} ({selectedClassIds.length} lớp)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#A9BCD5]">Môn học:</span>
                  <span className="font-bold text-[#00D9FF]">{subject}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#A9BCD5]">Số câu hỏi:</span>
                  <span className="font-bold text-[#F4F7FF]">
                    {previewQuestions.length} câu (Thang {maxScore} đ)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#A9BCD5]">Hạn nộp bài:</span>
                  <span className="font-bold text-[#FF7AB8] font-mono">
                    {dueDate} lúc {dueTime}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsConfirmModalOpen(false)}
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 border border-[#245078] bg-[#102746] hover:bg-[#16365B] text-[#F4F7FF] text-xs font-semibold cursor-pointer"
                >
                  Quay lại
                </button>

                <button
                  type="button"
                  onClick={() => handleExecuteSave('published')}
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 cyber-clip-sm"
                >
                  {isSubmitting ? (
                    <div className="w-4 h-4 border-2 border-[#06152E] border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span>Giao Bài Ngay</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Preview & Confirm Modal for "Bổ sung câu thiếu" (never overwrites existing bank) */}
      {pendingTopUpQuestions && (
        <div className="fixed inset-0 z-50 bg-[#030A1A]/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="cyber-panel w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-[#245078] flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-cyber font-bold text-[#F4F7FF] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#00D9FF]" />
                  <span>Xem Trước &amp; Xác Nhận Lưu Câu Hỏi Bổ Sung</span>
                </h3>
                <p className="text-xs text-[#A9BCD5] mt-1">
                  Đã tạo{' '}
                  <strong className="text-[#00D9FF]">
                    {pendingTopUpQuestions.filter(q => isObjectiveQuestion(q.type)).length} trắc nghiệm
                  </strong>{' '}
                  &amp;{' '}
                  <strong className="text-[#18D9A0]">
                    {pendingTopUpQuestions.filter(q => isEssayQuestion(q.type)).length} tự luận
                  </strong>{' '}
                  ({activeAiModel}). Các câu hỏi cũ trong ngân hàng được giữ nguyên.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingTopUpQuestions(null);
                  setEditingTopUpIndex(null);
                }}
                className="p-1.5 text-[#A9BCD5] hover:text-white cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {pendingTopUpWarnings.length > 0 && (
                <div className="p-3 bg-[#F5E900]/10 border border-[#F5E900]/45 text-[11px] text-[#F4F7FF] space-y-1">
                  <div className="font-bold text-[#F5E900] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Lưu ý kiểm định:</span>
                  </div>
                  <ul className="list-disc pl-5 text-[#A9BCD5] space-y-0.5">
                    {pendingTopUpWarnings.map((w, wi) => (
                      <li key={wi}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {pendingTopUpQuestions.map((q, idx) => {
                const isObj = isObjectiveQuestion(q.type);
                const isEditing = editingTopUpIndex === idx;
                return (
                  <div key={q.id} className="p-4 bg-[#081A35] border border-[#245078] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 bg-[#00D9FF] text-[#06152E] text-[11px] font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-bold text-[#F4F7FF]">
                          {isObj ? 'Trắc nghiệm' : 'Tự luận'}
                        </span>
                        <span className="text-[10px] text-[#A9BCD5] border border-[#245078] px-1.5 py-0.5">
                          {q.cognitiveLevel || q.difficulty}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingTopUpIndex(isEditing ? null : idx)}
                          className="px-2 py-1 text-[11px] border border-[#245078] hover:border-[#00D9FF] text-[#F4F7FF] cursor-pointer flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{isEditing ? 'Xong' : 'Sửa'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingTopUpQuestions(prev =>
                              prev ? prev.filter((_, i) => i !== idx) : null
                            )
                          }
                          className="p-1 text-[#A9BCD5] hover:text-[#FF4D9D] cursor-pointer"
                          title="Bỏ câu này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={q.prompt}
                          onChange={e =>
                            setPendingTopUpQuestions(prev =>
                              prev
                                ? prev.map((it, i) =>
                                    i === idx ? { ...it, prompt: e.target.value } : it
                                  )
                                : null
                            )
                          }
                          className="w-full p-2 text-xs bg-[#0D2240] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                        />
                        <input
                          type="text"
                          value={String(q.correctAnswer || '')}
                          onChange={e =>
                            setPendingTopUpQuestions(prev =>
                              prev
                                ? prev.map((it, i) =>
                                    i === idx ? { ...it, correctAnswer: e.target.value } : it
                                  )
                                : null
                            )
                          }
                          placeholder="Đáp án chuẩn"
                          className="w-full px-2 py-1.5 text-xs bg-[#0D2240] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                        />
                        <textarea
                          rows={2}
                          value={q.explanation || ''}
                          onChange={e =>
                            setPendingTopUpQuestions(prev =>
                              prev
                                ? prev.map((it, i) =>
                                    i === idx ? { ...it, explanation: e.target.value } : it
                                  )
                                : null
                            )
                          }
                          placeholder="Lời giải / Hướng dẫn chấm"
                          className="w-full p-2 text-xs bg-[#0D2240] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] outline-none"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="text-xs text-[#F4F7FF] leading-relaxed whitespace-pre-wrap">
                          <MathText text={q.prompt} />
                        </div>
                        {q.options && q.options.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {q.options.map((opt, optIdx) => (
                              <div
                                key={optIdx}
                                className={`px-2 py-1.5 text-[11px] border ${
                                  isOptionCorrect(optIdx, q.correctAnswer)
                                    ? 'border-[#18D9A0]/60 bg-[#18D9A0]/15 text-[#F4F7FF]'
                                    : 'border-[#245078] bg-[#0D2240] text-[#A9BCD5]'
                                }`}
                              >
                                <strong className="mr-1">{String.fromCharCode(65 + optIdx)}.</strong>
                                <MathText text={opt} />
                              </div>
                            ))}
                          </div>
                        )}
                        {!isObj && q.correctAnswer && (
                          <div className="text-[11px] text-[#18D9A0]">
                            <strong>Đáp án:</strong> <MathText text={String(q.correctAnswer)} />
                          </div>
                        )}
                        {q.explanation && (
                          <div className="text-[11px] text-[#A9BCD5] whitespace-pre-wrap border-t border-[#245078]/60 pt-1.5">
                            <strong className="text-[#00D9FF]">Lời giải:</strong>{' '}
                            <MathText text={q.explanation} />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-4 border-t border-[#245078] bg-[#0A2042] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setPendingTopUpQuestions(null);
                  setEditingTopUpIndex(null);
                }}
                className="px-4 py-2 border border-[#245078] bg-[#0D2240] hover:bg-[#16365B] text-[#F4F7FF] text-xs font-semibold cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={pendingTopUpQuestions.length === 0}
                onClick={() => {
                  const savedCount = handleSaveQuestionsToBank(pendingTopUpQuestions);
                  setPendingTopUpQuestions(null);
                  setEditingTopUpIndex(null);
                  success(`Đã lưu bổ sung ${savedCount} câu hỏi mới vào ngân hàng (giữ nguyên dữ liệu cũ)!`);
                }}
                className="px-5 py-2 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] text-xs font-bold cursor-pointer disabled:opacity-50 cyber-clip-sm flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Xác Nhận Lưu ({pendingTopUpQuestions.length} câu)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
