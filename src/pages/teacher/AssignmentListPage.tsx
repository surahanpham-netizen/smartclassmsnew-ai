import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Plus,
  Search,
  Sparkles,
  BookOpen,
  RotateCcw,
  SlidersHorizontal,
  LayoutGrid,
  Table2,
  Download,
  Lock,
  Archive,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Calendar,
  X
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import {
  AssignmentApi,
  AssignmentDetailBundle,
  AssignmentListItemDTO,
  AssignmentListKPIs
} from '../../services/assignmentApi';
import { useClass } from '../../contexts/ClassContext';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import type { Assignment, GradeEntry, Submission, SubmissionFile } from '../../types';
import { Breadcrumb } from '../../components/cyber';
import { SubmissionFilePreviewModal } from '../../components/teacher/assignments/SubmissionFilePreviewModal';
import {
  AssignmentFilterStatus,
  AssignmentSortOption,
  AssignmentSubmissionFilter,
  DetailMainTabKey,
  SubmissionRosterItem,
  SubmissionTabKey,
  buildDetailRoster,
  exportBulkAssignmentsCsv,
  exportDetailBundleCsv
} from '../../components/teacher/assignments/assignmentHelpers';
import { AssignmentStatsBar } from '../../components/teacher/assignments/AssignmentStatsBar';
import { AssignmentMasterCard } from '../../components/teacher/assignments/AssignmentMasterCard';
import { AssignmentMasterTable } from '../../components/teacher/assignments/AssignmentMasterTable';
import { AssignmentDetailPanel } from '../../components/teacher/assignments/AssignmentDetailPanel';
import {
  BulkActionConfirmModal,
  DeleteOrArchiveModal,
  DuplicateAssignmentModal,
  EditAssignmentModal,
  ExtendDeadlineModal,
  QuickGradeModal,
  ReminderModal,
  SubmissionPreviewModal,
  ToggleStatusConfirmModal
} from '../../components/teacher/assignments/AssignmentActionModals';

const EMPTY_KPIS: AssignmentListKPIs = {
  totalAssignments: 0,
  receivingCount: 0,
  closedCount: 0,
  overdueIncompleteCount: 0,
  pendingGradeSubmissions: 0,
  avgCompletionRate: 0,
  studentsNeedingReminder: 0
};

export const AssignmentListPage: React.FC = () => {
  const { classes } = useClass();
  const { currentUser } = useAuth();
  const { success, info, error: toastError } = useToast();
  const navigate = useNavigate();

  const [subjects] = useState(() => StorageService.getSubjects());
  const [topics] = useState(() => StorageService.getLessonTopics());

  // Server List State
  const [listItems, setListItems] = useState<AssignmentListItemDTO[]>([]);
  const [kpis, setKpis] = useState<AssignmentListKPIs>(EMPTY_KPIS);
  const [allowedClassIds, setAllowedClassIds] = useState<string[]>([]);
  const [userScopeLabel, setUserScopeLabel] = useState<string>('');
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 8,
    totalItems: 0,
    totalPages: 1
  });
  const [isListLoading, setIsListLoading] = useState<boolean>(true);
  const [listError, setListError] = useState<string>('');

  // Filters & View Modes
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<AssignmentFilterStatus>('all');
  const [submissionFilter, setSubmissionFilter] = useState<AssignmentSubmissionFilter>('all');
  const [assignedFrom, setAssignedFrom] = useState<string>('');
  const [dueTo, setDueTo] = useState<string>('');
  const [isDatePopoverOpen, setIsDatePopoverOpen] = useState<boolean>(false);
  const [showMoreFilters, setShowMoreFilters] = useState<boolean>(false);
  const [isListCollapsed, setIsListCollapsed] = useState<boolean>(false);
  const datePopoverRef = useRef<HTMLDivElement | null>(null);
  const [sortBy, setSortBy] = useState<AssignmentSortOption>('due_asc');
  const [page, setPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');

  // Master-Detail Selection & Tabs
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');
  const [detailBundle, setDetailBundle] = useState<AssignmentDetailBundle | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string>('');
  const [activeMainTab, setActiveMainTab] = useState<DetailMainTabKey>('submissions');
  const [activeSubmissionTab, setActiveSubmissionTab] = useState<SubmissionTabKey>('all');
  const [mobileShowDetail, setMobileShowDetail] = useState<boolean>(false);

  // Bulk checkboxes
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  // Modal States
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [editTarget, setEditTarget] = useState<Assignment | null>(null);
  const [extendTarget, setExtendTarget] = useState<{
    assignment: Assignment;
    studentId?: string;
  } | null>(null);
  const [remindTarget, setRemindTarget] = useState<{
    assignment: Assignment;
    studentIds?: string[];
  } | null>(null);
  const [statusActionTarget, setStatusActionTarget] = useState<{
    assignment: Assignment;
    action: 'close' | 'reopen' | 'publish' | 'archive' | 'restore';
    unsubmittedCount: number;
  } | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState<Assignment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    assignment: Assignment;
    submittedCount: number;
    gradedCount: number;
  } | null>(null);
  const [gradingItem, setGradingItem] = useState<SubmissionRosterItem | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    item: SubmissionRosterItem;
    submission: Submission;
  } | null>(null);
  const [previewAttachmentFile, setPreviewAttachmentFile] = useState<SubmissionFile | null>(null);
  const [bulkModal, setBulkModal] = useState<{
    action: 'close' | 'archive';
    result: {
      succeededIds: string[];
      failedItems: { id: string; title: string; reason: string }[];
    } | null;
  } | null>(null);

  // Fetch filtered list from backend API
  const fetchList = useCallback(async () => {
    if (!currentUser) return;
    setIsListLoading(true);
    setListError('');
    try {
      const res = await AssignmentApi.listAssignments(currentUser, {
        q: searchTerm.trim(),
        classId: selectedClass,
        subject: selectedSubject,
        topicId: selectedTopicId,
        status: statusFilter,
        assignedFrom,
        dueTo,
        submissionFilter,
        sortBy,
        page,
        pageSize: 8
      });
      setListItems(res.items);
      setKpis(res.kpis);
      setAllowedClassIds(res.allowedClassIds);
      setUserScopeLabel(res.userScopeLabel);
      setPagination(res.pagination);

      setSelectedAssignmentId(prev => {
        if (res.items.length === 0) return '';
        if (prev && res.items.some(i => i.assignment.id === prev)) return prev;
        return res.items[0].assignment.id;
      });
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Không thể tải danh sách bài tập.');
    } finally {
      setIsListLoading(false);
    }
  }, [
    currentUser,
    searchTerm,
    selectedClass,
    selectedSubject,
    selectedTopicId,
    statusFilter,
    assignedFrom,
    dueTo,
    submissionFilter,
    sortBy,
    page
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchList();
    }, 120);
    return () => clearTimeout(timer);
  }, [fetchList]);

  useEffect(() => {
    if (!isDatePopoverOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (datePopoverRef.current && !datePopoverRef.current.contains(e.target as Node)) {
        setIsDatePopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDatePopoverOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDatePopoverOpen]);

  // Fetch detail bundle whenever selectedAssignmentId changes
  const fetchDetail = useCallback(
    async (assignmentId: string) => {
      if (!currentUser || !assignmentId) {
        setDetailBundle(null);
        return;
      }
      setIsDetailLoading(true);
      setDetailError('');
      try {
        const bundle = await AssignmentApi.getDetail(currentUser, assignmentId);
        setDetailBundle(bundle);
      } catch (err) {
        setDetailError(
          err instanceof Error ? err.message : 'Không thể tải chi tiết bài tập.'
        );
      } finally {
        setIsDetailLoading(false);
      }
    },
    [currentUser]
  );

  useEffect(() => {
    if (selectedAssignmentId) {
      fetchDetail(selectedAssignmentId);
    } else {
      setDetailBundle(null);
    }
  }, [selectedAssignmentId, fetchDetail]);

  const refreshBoth = async (targetId?: string) => {
    await fetchList();
    const idToLoad = targetId || selectedAssignmentId;
    if (idToLoad) {
      await fetchDetail(idToLoad);
    }
  };

  // Options scoped by RBAC allowed classes
  const allowedClasses = useMemo(() => {
    if (allowedClassIds.length === 0) return classes;
    return classes.filter(c => allowedClassIds.includes(c.id));
  }, [classes, allowedClassIds]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>(subjects);
    listItems.forEach(i => {
      if (i.assignment.subject) set.add(i.assignment.subject);
    });
    return Array.from(set);
  }, [subjects, listItems]);

  const detailRoster = useMemo(
    () => (detailBundle ? buildDetailRoster(detailBundle) : []),
    [detailBundle]
  );

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    selectedSubject !== 'all' ||
    selectedClass !== 'all' ||
    selectedTopicId !== 'all' ||
    statusFilter !== 'all' ||
    submissionFilter !== 'all' ||
    assignedFrom !== '' ||
    dueTo !== '' ||
    sortBy !== 'due_asc';

  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedSubject('all');
    setSelectedClass('all');
    setSelectedTopicId('all');
    setStatusFilter('all');
    setSubmissionFilter('all');
    setAssignedFrom('');
    setDueTo('');
    setIsDatePopoverOpen(false);
    setSortBy('due_asc');
    setPage(1);
  };

  const formatShortDate = (iso: string) => {
    if (!iso) return '';
    const [, m, d] = iso.split('-');
    return d && m ? `${d}/${m}` : iso;
  };

  const dateFilterLabel = useMemo(() => {
    if (assignedFrom && dueTo) {
      return `${formatShortDate(assignedFrom)}→${formatShortDate(dueTo)}`;
    }
    if (assignedFrom) return `Từ ${formatShortDate(assignedFrom)}`;
    if (dueTo) return `Đến ${formatShortDate(dueTo)}`;
    return 'Lịch';
  }, [assignedFrom, dueTo]);

  const applyDatePreset = (preset: 'today' | 'last30' | 'this_week' | 'this_month') => {
    const now = new Date();
    const toYmd = (dt: Date) => {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    };

    if (preset === 'today') {
      const todayStr = toYmd(now);
      setAssignedFrom(todayStr);
      setDueTo(todayStr);
    } else if (preset === 'last30') {
      const past = new Date(now);
      past.setDate(now.getDate() - 30);
      setAssignedFrom(toYmd(past));
      setDueTo('');
    } else if (preset === 'this_week') {
      const startOfWeek = new Date(now);
      const day = now.getDay();
      const diffToMonday = day === 0 ? -6 : 1 - day;
      startOfWeek.setDate(now.getDate() + diffToMonday);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      setAssignedFrom(toYmd(startOfWeek));
      setDueTo(toYmd(endOfWeek));
    } else if (preset === 'this_month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setAssignedFrom(toYmd(startOfMonth));
      setDueTo(toYmd(endOfMonth));
    }
    setPage(1);
  };

  const handleSelectAssignment = (id: string) => {
    setSelectedAssignmentId(id);
    setActiveSubmissionTab('all');
    setMobileShowDetail(true);
  };

  const findItemDto = (id: string) => listItems.find(i => i.assignment.id === id);

  // Open modals cleanly (resolving assignment either from detailBundle or listItems)
  const openEditFor = (id: string) => {
    const asg =
      detailBundle?.assignment.id === id
        ? detailBundle.assignment
        : findItemDto(id)?.assignment;
    if (asg) setEditTarget(asg);
  };

  const openDuplicateFor = (id: string) => {
    const asg =
      detailBundle?.assignment.id === id
        ? detailBundle.assignment
        : findItemDto(id)?.assignment;
    if (asg) setDuplicateTarget(asg);
  };

  const openExtendFor = (id: string, studentId?: string) => {
    const asg =
      detailBundle?.assignment.id === id
        ? detailBundle.assignment
        : findItemDto(id)?.assignment;
    if (asg) setExtendTarget({ assignment: asg, studentId });
  };

  const openStatusActionFor = (
    id: string,
    action: 'close' | 'reopen' | 'publish' | 'archive' | 'restore'
  ) => {
    const dto = findItemDto(id);
    const asg = detailBundle?.assignment.id === id ? detailBundle.assignment : dto?.assignment;
    const unsubmitted =
      detailBundle?.assignment.id === id
        ? detailBundle.analytics.unsubmittedCount
        : dto?.analytics.unsubmittedCount || 0;
    if (asg) {
      setStatusActionTarget({ assignment: asg, action, unsubmittedCount: unsubmitted });
    }
  };

  const openDeleteFor = (id: string) => {
    const dto = findItemDto(id);
    const asg = detailBundle?.assignment.id === id ? detailBundle.assignment : dto?.assignment;
    const subCount =
      detailBundle?.assignment.id === id
        ? detailBundle.submissions.length
        : dto?.analytics.submittedCount || 0;
    const grCount =
      detailBundle?.assignment.id === id
        ? detailBundle.grades.length
        : dto?.analytics.gradedCount || 0;
    if (asg) {
      setDeleteTarget({ assignment: asg, submittedCount: subCount, gradedCount: grCount });
    }
  };

  // Mutation handlers
  const handleSaveEdit = async (payload: Partial<Assignment>) => {
    if (!editTarget || !currentUser) return;
    setIsMutating(true);
    try {
      await AssignmentApi.updateAssignment(currentUser, editTarget.id, payload);
      setEditTarget(null);
      success('Đã cập nhật thông tin bài tập');
      await refreshBoth(editTarget.id);
    } finally {
      setIsMutating(false);
    }
  };

  const handleSaveExtend = async (payload: {
    scope: 'class' | 'individual';
    studentId?: string;
    newDueDate: string;
    reason: string;
    reopenIfClosed: boolean;
  }) => {
    if (!extendTarget || !currentUser) return;
    setIsMutating(true);
    try {
      await AssignmentApi.extendAssignment(currentUser, extendTarget.assignment.id, payload);
      setExtendTarget(null);
      success(
        payload.scope === 'individual'
          ? 'Đã gia hạn riêng cho học sinh (hạn chung của lớp giữ nguyên)'
          : 'Đã gia hạn hạn nộp cho cả lớp thành công'
      );
      await refreshBoth(extendTarget.assignment.id);
    } finally {
      setIsMutating(false);
    }
  };

  const handleSendReminderApi = async (
    assignmentId: string,
    recipientIds: string[],
    message: string,
    channel: 'in_app' | 'email_and_app'
  ) => {
    if (!currentUser) return;
    setIsMutating(true);
    try {
      const res = await AssignmentApi.sendReminder(currentUser, assignmentId, {
        recipientIds,
        message,
        channel
      });
      setRemindTarget(null);
      if (res.skippedCount > 0) {
        success(
          `Đã gửi nhắc nhở tới ${res.reminder.recipientIds.length} học sinh (bỏ qua ${res.skippedCount} HS vừa nhận nhắc nhở trong 30 phút)`
        );
      } else {
        success(`Đã gửi nhắc nhở tới ${res.reminder.recipientIds.length} học sinh`);
      }
      await refreshBoth(assignmentId);
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể gửi nhắc nhở.');
      throw err;
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmStatusAction = async () => {
    if (!statusActionTarget || !currentUser) return;
    setIsMutating(true);
    try {
      await AssignmentApi.transitionStatus(
        currentUser,
        statusActionTarget.assignment.id,
        statusActionTarget.action
      );
      const msgs: Record<typeof statusActionTarget.action, string> = {
        close: 'Đã đóng nhận bài cho bài tập',
        reopen: 'Đã mở lại nhận bài cho học sinh',
        publish: 'Đã phát hành bài tập',
        archive: 'Đã chuyển bài tập vào kho Lưu trữ',
        restore: 'Đã khôi phục bài tập từ Lưu trữ'
      };
      success(msgs[statusActionTarget.action]);
      const id = statusActionTarget.assignment.id;
      setStatusActionTarget(null);
      await refreshBoth(id);
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmDuplicate = async (payload: {
    targetClassId: string;
    title: string;
    scheduledAt?: string;
    dueDate: string;
  }) => {
    if (!duplicateTarget || !currentUser) return;
    setIsMutating(true);
    try {
      const res = await AssignmentApi.duplicateAssignment(currentUser, duplicateTarget.id, payload);
      setDuplicateTarget(null);
      success(`Đã sao chép bài tập "${res.assignment.title}" sang lớp ${res.assignment.className}`);
      setSelectedAssignmentId(res.assignment.id);
      await fetchList();
      await fetchDetail(res.assignment.id);
    } finally {
      setIsMutating(false);
    }
  };

  const handleArchiveFromDeleteModal = async () => {
    if (!deleteTarget || !currentUser) return;
    setIsMutating(true);
    try {
      await AssignmentApi.transitionStatus(currentUser, deleteTarget.assignment.id, 'archive');
      setDeleteTarget(null);
      success('Đã lưu trữ bài tập và bảo toàn toàn bộ dữ liệu nộp bài');
      await refreshBoth();
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể lưu trữ.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !currentUser) return;
    setIsMutating(true);
    try {
      const res = await AssignmentApi.deleteAssignment(currentUser, deleteTarget.assignment.id);
      setDeleteTarget(null);
      success(
        res.mode === 'soft_deleted'
          ? 'Đã thực hiện xóa mềm bài tập (lịch sử được bảo toàn)'
          : 'Đã xóa bài tập thành công'
      );
      if (selectedAssignmentId === res.assignmentId) {
        setSelectedAssignmentId('');
      }
      await fetchList();
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể xóa bài tập.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleAutoGrade = async (submissionId: string) => {
    if (!detailBundle || !currentUser) return;
    setIsMutating(true);
    try {
      const res = await AssignmentApi.autoGradeSubmission(
        currentUser,
        detailBundle.assignment.id,
        submissionId
      );
      success(
        `Chấm tự động hoàn tất: đúng ${res.correctCount}/${res.totalObjective} câu (${res.autoGradedScore} điểm)`
      );
      await refreshBoth(detailBundle.assignment.id);
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể chấm tự động.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleSubmitGrade = async (
    submissionId: string,
    payload: {
      mode: 'save_draft' | 'publish' | 'request_revision' | 'revise_published';
      score?: number;
      autoGradedScore?: number;
      manualScore?: number;
      rubricScores?: GradeEntry['rubricScores'];
      feedback?: string;
      revisionReason?: string;
    }
  ) => {
    if (!detailBundle || !currentUser) return;
    setIsMutating(true);
    try {
      await AssignmentApi.gradeSubmission(
        currentUser,
        detailBundle.assignment.id,
        submissionId,
        payload
      );
      setGradingItem(null);
      const labels = {
        save_draft: 'Đã lưu nháp điểm (chưa công bố cho học sinh/phụ huynh)',
        publish: 'Đã chấm điểm & công bố kết quả cho học sinh',
        request_revision: 'Đã gửi yêu cầu làm lại bài tới học sinh',
        revise_published: 'Đã cập nhật điểm công bố và ghi nhật ký sửa điểm'
      };
      success(labels[payload.mode]);
      await refreshBoth(detailBundle.assignment.id);
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể lưu kết quả chấm.');
      throw err;
    } finally {
      setIsMutating(false);
    }
  };

  const handleExportReport = async () => {
    if (!detailBundle || !currentUser) return;
    exportDetailBundleCsv(detailBundle);
    await AssignmentApi.recordExported(currentUser, detailBundle.assignment.id).catch(() => {});
    success('Đã xuất báo cáo CSV bảng nộp bài & điểm số');
    await fetchDetail(detailBundle.assignment.id);
  };

  // Bulk helpers
  const toggleCheck = (id: string) => {
    setCheckedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleCheckAll = () => {
    const pageIds = listItems.map(i => i.assignment.id);
    const allChecked = pageIds.length > 0 && pageIds.every(id => checkedIds.includes(id));
    if (allChecked) {
      setCheckedIds(prev => prev.filter(id => !pageIds.includes(id)));
    } else {
      setCheckedIds(prev => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleBulkExportCsv = () => {
    const selectedDtos = listItems.filter(i => checkedIds.includes(i.assignment.id));
    if (selectedDtos.length === 0) return;
    exportBulkAssignmentsCsv(selectedDtos);
    success(`Đã xuất báo cáo CSV cho ${selectedDtos.length} bài tập đã chọn`);
  };

  const handleConfirmBulkAction = async () => {
    if (!bulkModal || !currentUser || checkedIds.length === 0) return;
    setIsMutating(true);
    try {
      const res = await AssignmentApi.bulkAction(currentUser, checkedIds, bulkModal.action);
      setBulkModal({ ...bulkModal, result: res });
      setCheckedIds([]);
      await refreshBoth();
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Thao tác hàng loạt thất bại.');
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <div className="space-y-3 pb-10">
      {/* Unified Compact Header: Breadcrumb + Scope Chip + CTA Row */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Breadcrumb
            items={[
              { label: 'Dạy & Học' },
              { label: 'Giao bài tập', path: '/teacher/assignments' },
              { label: 'Danh sách bài tập đã giao' }
            ]}
          />
          {userScopeLabel && (
            <span
              title={userScopeLabel}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0B1724] border border-[#20DDF2]/30 text-[11px] text-[#A9BCD5]"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#18D9A0] shrink-0" />
              <span>{userScopeLabel.replace(/^Lớp được phân công:\s*/i, '')}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/teacher/topics')}
            title="Quản lý chủ đề"
            aria-label="Quản lý chủ đề"
            className="inline-flex items-center justify-center p-1.5 rounded-lg text-xs font-semibold bg-[#0B1724] hover:bg-[#102746] text-[#20DDF2] border border-[#245078] hover:border-[#20DDF2]/50 transition-colors cursor-pointer shrink-0"
          >
            <BookOpen className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/teacher/assignments/create')}
            title="Giao bài thủ công"
            aria-label="Giao bài thủ công"
            className="inline-flex items-center justify-center p-1.5 rounded-lg text-xs font-semibold bg-[#0B1724] hover:bg-[#102746] text-[#65BFFF] border border-[#245078] hover:border-[#20DDF2]/50 transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/teacher/assignments/create-from-bank')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#20DDF2] hover:bg-[#3CE7FA] text-[#06111D] shadow-[0_0_14px_rgba(32,221,242,0.26)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>+ Tạo bài tập</span>
          </button>
        </div>
      </div>

      {/* Filtered-Scope KPI Dashboard */}
      <AssignmentStatsBar
        kpis={kpis}
        activeStatusFilter={statusFilter}
        onFilterSelect={nextStatus => {
          setStatusFilter(nextStatus);
          setPage(1);
        }}
        onFilterPendingGrade={() => {
          setSubmissionFilter(prev => (prev === 'has_ungraded' ? 'all' : 'has_ungraded'));
          setPage(1);
        }}
      />

      {/* Single-Row Compact Search & Filter Toolbar */}
      <div className="relative" ref={datePopoverRef}>
        <div className="rounded-xl bg-[#0B1724] border border-[#245078]/80 px-2 py-1.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto">
          <div className="relative flex-1 min-w-[130px]">
            <Search className="w-3.5 h-3.5 text-[#20DDF2]/80 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm bài, mã..."
              className="w-full pl-7 pr-2 py-1.5 rounded-lg text-xs bg-[#06111D] text-[#F4F7FF] placeholder-[#96A3B8]/60 border border-[#245078] focus:border-[#20DDF2] outline-none"
            />
          </div>

          <select
            aria-label="Lọc theo lớp học"
            value={selectedClass}
            onChange={e => {
              setSelectedClass(e.target.value);
              setPage(1);
            }}
            className="px-2 py-1.5 rounded-lg text-xs font-medium bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none cursor-pointer shrink-0"
          >
            <option value="all">Lớp</option>
            {allowedClasses.map(cls => (
              <option key={cls.id} value={cls.id}>
                {cls.name.split(' - ')[0].replace(/^Lớp\s*/i, '')}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo môn học"
            value={selectedSubject}
            onChange={e => {
              setSelectedSubject(e.target.value);
              setPage(1);
            }}
            className="px-2 py-1.5 rounded-lg text-xs font-medium bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none cursor-pointer shrink-0"
          >
            <option value="all">Môn</option>
            {subjectOptions.map(subj => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setIsDatePopoverOpen(prev => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              assignedFrom || dueTo
                ? 'bg-[#102746] text-[#20DDF2] border-[#20DDF2]/65 shadow-[0_0_12px_rgba(32,221,242,0.14)]'
                : 'bg-[#06111D] text-[#F4F7FF] border-[#245078] hover:border-[#20DDF2]/60'
            }`}
            title="Lọc theo lịch thời gian (Từ ngày – Đến ngày)"
          >
            <Calendar className="w-3.5 h-3.5 text-[#20DDF2] shrink-0" />
            <span>{dateFilterLabel}</span>
          </button>

          <div className="relative flex items-center shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#20DDF2] absolute left-2 pointer-events-none" />
            <select
              aria-label="Sắp xếp"
              value={sortBy}
              onChange={e => setSortBy(e.target.value as AssignmentSortOption)}
              className="pl-6 pr-2 py-1.5 rounded-lg text-xs font-medium bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none cursor-pointer"
            >
              <option value="due_asc">Hạn gần nhất</option>
              <option value="created_desc">Mới nhất</option>
              <option value="progress_desc">Nộp cao nhất</option>
              <option value="title_asc">Tên A→Z</option>
            </select>
          </div>

          {/* Outward Arrow Toggle: closed by default, click to expand extra filters */}
          <button
            type="button"
            onClick={() => setShowMoreFilters(prev => !prev)}
            aria-expanded={showMoreFilters}
            title={showMoreFilters ? 'Thu gọn bộ lọc' : 'Mở rộng bộ lọc (Chủ đề, Bài nộp, Chế độ xem)'}
            className={`relative inline-flex items-center justify-center p-1.5 rounded-lg border transition-colors shrink-0 cursor-pointer ${
              showMoreFilters
                ? 'bg-[#102746] text-[#20DDF2] border-[#20DDF2]/60'
                : 'bg-[#06111D] text-[#A9BCD5] hover:text-[#20DDF2] border-[#245078] hover:border-[#20DDF2]/50'
            }`}
          >
            {showMoreFilters ? (
              <ChevronLeft className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
            {!showMoreFilters && (selectedTopicId !== 'all' || submissionFilter !== 'all') && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#20DDF2] absolute -top-0.5 -right-0.5" />
            )}
          </button>

          {showMoreFilters && (
            <>
              <select
                aria-label="Lọc theo chủ đề"
                value={selectedTopicId}
                onChange={e => {
                  setSelectedTopicId(e.target.value);
                  setPage(1);
                }}
                className="px-2 py-1.5 rounded-lg text-xs font-medium bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none cursor-pointer max-w-[130px] shrink-0"
              >
                <option value="all">Chủ đề</option>
                {topics.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc theo tình trạng bài nộp"
                value={submissionFilter}
                onChange={e => {
                  setSubmissionFilter(e.target.value as AssignmentSubmissionFilter);
                  setPage(1);
                }}
                className="px-2 py-1.5 rounded-lg text-xs font-medium bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none cursor-pointer shrink-0"
              >
                <option value="all">Bài nộp</option>
                <option value="has_unsubmitted">Chưa nộp</option>
                <option value="has_ungraded">Chờ chấm</option>
                <option value="has_late">Nộp muộn</option>
              </select>

              {/* Card / Table Icon Switcher */}
              <div className="inline-flex items-center rounded-lg bg-[#06111D] border border-[#245078] p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('card')}
                  title="Hiển thị dạng thẻ"
                  aria-label="Hiển thị dạng thẻ"
                  className={`inline-flex items-center justify-center p-1.5 rounded-md cursor-pointer ${
                    viewMode === 'card'
                      ? 'bg-[#20DDF2] text-[#06111D]'
                      : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  title="Hiển thị dạng bảng"
                  aria-label="Hiển thị dạng bảng"
                  className={`inline-flex items-center justify-center p-1.5 rounded-md cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-[#20DDF2] text-[#06111D]'
                      : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              title="Đặt lại bộ lọc"
              aria-label="Đặt lại bộ lọc"
              className="inline-flex items-center justify-center p-1.5 rounded-lg text-xs font-semibold border transition-colors shrink-0 bg-[#102746] hover:bg-[#16365B] text-[#20DDF2] border-[#20DDF2]/45 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Calendar Date-Range Popover */}
        {isDatePopoverOpen && (
          <div className="absolute right-0 lg:right-52 top-full mt-2 z-40 w-[340px] rounded-xl bg-[#0B1724] border border-[#20DDF2]/55 p-3.5 shadow-[0_12px_36px_rgba(3,10,24,0.85)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#20DDF2]" />
                <span className="text-xs font-cyber font-bold text-[#F4F7FF]">
                  Lọc theo lịch thời gian
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsDatePopoverOpen(false)}
                className="p-1 rounded-md text-[#96A3B8] hover:text-[#F4F7FF] hover:bg-[#102746] cursor-pointer"
                aria-label="Đóng lịch thời gian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => applyDatePreset('last30')}
                className="px-2 py-1.5 rounded-lg text-[11px] font-medium bg-[#06111D] hover:bg-[#102746] text-[#A9BCD5] hover:text-[#20DDF2] border border-[#245078] hover:border-[#20DDF2]/50 cursor-pointer transition-colors"
              >
                Chỉ hiện trong 1 tháng
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('today')}
                className="px-2 py-1.5 rounded-lg text-[11px] font-medium bg-[#06111D] hover:bg-[#102746] text-[#A9BCD5] hover:text-[#20DDF2] border border-[#245078] hover:border-[#20DDF2]/50 cursor-pointer transition-colors"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('this_week')}
                className="px-2 py-1.5 rounded-lg text-[11px] font-medium bg-[#06111D] hover:bg-[#102746] text-[#A9BCD5] hover:text-[#20DDF2] border border-[#245078] hover:border-[#20DDF2]/50 cursor-pointer transition-colors"
              >
                Trong tuần này
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('this_month')}
                className="px-2 py-1.5 rounded-lg text-[11px] font-medium bg-[#06111D] hover:bg-[#102746] text-[#A9BCD5] hover:text-[#20DDF2] border border-[#245078] hover:border-[#20DDF2]/50 cursor-pointer transition-colors"
              >
                Trong tháng này
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#245078]/60">
              <div>
                <label className="block text-[11px] text-[#96A3B8] mb-1">Từ ngày</label>
                <input
                  type="date"
                  value={assignedFrom}
                  onChange={e => {
                    setAssignedFrom(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg text-xs bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none [color-scheme:dark]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#96A3B8] mb-1">Đến ngày</label>
                <input
                  type="date"
                  value={dueTo}
                  onChange={e => {
                    setDueTo(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg text-xs bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none [color-scheme:dark]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setAssignedFrom('');
                  setDueTo('');
                  setPage(1);
                }}
                disabled={!assignedFrom && !dueTo}
                className="text-[11px] font-medium text-[#96A3B8] hover:text-[#FF6BB0] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Xóa lọc ngày
              </button>
              <button
                type="button"
                onClick={() => setIsDatePopoverOpen(false)}
                className="px-3 py-1 rounded-lg text-xs font-bold bg-[#20DDF2] text-[#06111D] hover:bg-[#3CE7FA] cursor-pointer"
              >
                Áp dụng
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bulk Action Selection Bar */}
      {checkedIds.length > 0 && (
        <div className="rounded-xl bg-[#102746] border border-[#20DDF2]/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-[0_0_16px_rgba(32,221,242,0.16)]">
          <span className="font-semibold text-[#F4F7FF]">
            Đã chọn <strong className="text-[#20DDF2] tabular-nums">{checkedIds.length}</strong> bài tập
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBulkExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#0B1724] text-[#18D9A0] border border-[#18D9A0]/40 hover:bg-[#16365B] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV hàng loạt</span>
            </button>
            <button
              type="button"
              onClick={() => setBulkModal({ action: 'close', result: null })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#0B1724] text-[#F5E900] border border-[#F5E900]/40 hover:bg-[#16365B] cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Đóng nhận hàng loạt</span>
            </button>
            <button
              type="button"
              onClick={() => setBulkModal({ action: 'archive', result: null })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-[#0B1724] text-[#C79BFF] border border-[#A45CFF]/40 hover:bg-[#16365B] cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Lưu trữ hàng loạt</span>
            </button>
            <button
              type="button"
              onClick={() => setCheckedIds([])}
              className="px-2.5 py-1.5 rounded-lg text-[#96A3B8] hover:text-[#F4F7FF] cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {/* Error State Banner */}
      {listError && (
        <div className="rounded-xl bg-[#FF4D9D]/10 border border-[#FF4D9D]/45 p-4 flex items-center justify-between gap-3 text-xs text-[#FF6BB0]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{listError}</span>
          </div>
          <button
            type="button"
            onClick={fetchList}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1724] text-[#F4F7FF] border border-[#245078] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Thử lại
          </button>
        </div>
      )}

      {/* Main Master-Detail Workspace */}
      {isListLoading && listItems.length === 0 ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 space-y-3">
            {[1, 2, 3].map(n => (
              <div key={n} className="h-36 rounded-xl bg-[#0B1724] border border-[#245078]/60 animate-pulse" />
            ))}
          </div>
          <div className="xl:col-span-7 h-[520px] rounded-xl bg-[#0B1724] border border-[#245078]/60 animate-pulse" />
        </div>
      ) : listItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#245078] bg-[#0B1724] py-16 px-6 text-center">
          <FileText className="w-12 h-12 text-[#245078] mx-auto mb-3" />
          <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">
            Không tìm thấy bài tập phù hợp
          </h3>
          <p className="text-xs text-[#96A3B8] mt-1 max-w-md mx-auto">
            Không có bài tập nào khớp với bộ lọc hoặc quyền truy cập lớp hiện tại.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2.5">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#102746] text-[#F4F7FF] border border-[#245078] hover:border-[#20DDF2] cursor-pointer"
              >
                Đặt lại bộ lọc
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/teacher/assignments/create-from-bank')}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[#20DDF2] text-[#06111D] cursor-pointer"
            >
              + Tạo bài tập mới
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Master List (Collapsible on desktop, hidden on mobile if viewing detail) */}
          {isListCollapsed ? (
            <div className="hidden xl:flex xl:col-span-1 flex-col items-center">
              <button
                type="button"
                onClick={() => setIsListCollapsed(false)}
                title="Mở danh sách bài tập"
                aria-label="Mở danh sách bài tập"
                className="w-10 py-3 rounded-xl bg-[#0B1724] border border-[#245078] hover:border-[#20DDF2]/60 text-[#20DDF2] flex flex-col items-center gap-2 cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
                <span className="text-[10px] font-tech tabular-nums">{pagination.totalItems}</span>
              </button>
            </div>
          ) : (
            <div className={`xl:col-span-5 space-y-2.5 ${mobileShowDetail ? 'hidden xl:block' : 'block'}`}>
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-cyber font-bold uppercase tracking-wider text-[#A9BCD5]">
                    Danh sách ({pagination.totalItems})
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsListCollapsed(true)}
                    title="Thu gọn danh sách bài tập"
                    aria-label="Thu gọn danh sách bài tập"
                    className="hidden xl:inline-flex items-center justify-center p-0.5 rounded text-[#96A3B8] hover:text-[#20DDF2] hover:bg-[#102746] cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="text-[11px] text-[#96A3B8] tabular-nums">
                  {pagination.page}/{pagination.totalPages}
                </span>
              </div>

              {viewMode === 'table' ? (
                <AssignmentMasterTable
                  items={listItems}
                  selectedId={selectedAssignmentId}
                  checkedIds={checkedIds}
                  onToggleCheckAll={toggleCheckAll}
                  onToggleCheck={toggleCheck}
                  onSelect={handleSelectAssignment}
                  onEdit={openEditFor}
                  onDuplicate={openDuplicateFor}
                  onStatusAction={openStatusActionFor}
                  onDelete={openDeleteFor}
                />
              ) : (
                <div className="space-y-2.5 xl:max-h-[780px] xl:overflow-y-auto xl:pr-1">
                  {listItems.map(item => (
                    <AssignmentMasterCard
                      key={item.assignment.id}
                      item={item}
                      isSelected={item.assignment.id === selectedAssignmentId}
                      isChecked={checkedIds.includes(item.assignment.id)}
                      onToggleCheck={toggleCheck}
                      onSelect={handleSelectAssignment}
                      onEdit={openEditFor}
                      onDuplicate={openDuplicateFor}
                      onExtend={id => openExtendFor(id)}
                      onStatusAction={openStatusActionFor}
                      onDelete={openDeleteFor}
                    />
                  ))}
                </div>
              )}

              {/* Pagination Footer */}
              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1724] border border-[#245078] text-[#A9BCD5] hover:text-[#F4F7FF] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Trước
                  </button>
                  <span className="font-tech text-[#A9BCD5] tabular-nums">
                    {pagination.page} / {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPage(p => Math.min(pagination.totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1724] border border-[#245078] text-[#A9BCD5] hover:text-[#F4F7FF] disabled:opacity-40 cursor-pointer"
                  >
                    Sau <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Right Detail Panel (On mobile shows when item picked) */}
          <div className={`${isListCollapsed ? 'xl:col-span-11' : 'xl:col-span-7'} ${mobileShowDetail ? 'block' : 'hidden xl:block'}`}>
            {detailError ? (
              <div className="rounded-xl bg-[#0B1724] border border-[#FF4D9D]/45 p-6 text-center space-y-3 text-xs">
                <AlertCircle className="w-8 h-8 text-[#FF6BB0] mx-auto" />
                <p className="text-[#FF6BB0]">{detailError}</p>
                <button
                  type="button"
                  onClick={() => fetchDetail(selectedAssignmentId)}
                  className="px-4 py-2 rounded-lg bg-[#102746] text-[#F4F7FF] border border-[#245078] cursor-pointer"
                >
                  Tải lại chi tiết
                </button>
              </div>
            ) : (
              <AssignmentDetailPanel
                bundle={detailBundle}
                isLoading={isDetailLoading}
                activeMainTab={activeMainTab}
                onMainTabChange={setActiveMainTab}
                activeSubmissionTab={activeSubmissionTab}
                onSubmissionTabChange={setActiveSubmissionTab}
                isMutating={isMutating}
                onBackMobile={() => setMobileShowDetail(false)}
                onEdit={() => detailBundle && setEditTarget(detailBundle.assignment)}
                onExtendDeadline={stuId =>
                  detailBundle && openExtendFor(detailBundle.assignment.id, stuId)
                }
                onOpenRemindModal={studentIds =>
                  detailBundle &&
                  setRemindTarget({ assignment: detailBundle.assignment, studentIds })
                }
                onSendReminderDirect={async (recipientIds, msg, channel) => {
                  if (detailBundle) {
                    await handleSendReminderApi(
                      detailBundle.assignment.id,
                      recipientIds,
                      msg,
                      channel
                    );
                  }
                }}
                onStatusAction={action =>
                  detailBundle && openStatusActionFor(detailBundle.assignment.id, action)
                }
                onDuplicate={() => detailBundle && setDuplicateTarget(detailBundle.assignment)}
                onExportReport={handleExportReport}
                onDelete={() => detailBundle && openDeleteFor(detailBundle.assignment.id)}
                onOpenFullGrading={() =>
                  detailBundle &&
                  navigate(`/teacher/assignments/${detailBundle.assignment.id}/grading`)
                }
                onGradeItemModal={item => setGradingItem(item)}
                onPreviewSubmission={(item, submission) =>
                  setPreviewTarget({ item, submission })
                }
                onAutoGrade={handleAutoGrade}
                onSubmitGrade={handleSubmitGrade}
              />
            )}
          </div>
        </div>
      )}

      {/* ALL VALIDATED MODALS */}
      <EditAssignmentModal
        isOpen={Boolean(editTarget)}
        assignment={editTarget}
        isSubmitting={isMutating}
        onClose={() => setEditTarget(null)}
        onSave={handleSaveEdit}
      />

      <ExtendDeadlineModal
        isOpen={Boolean(extendTarget)}
        assignment={extendTarget?.assignment || null}
        enrolledStudents={detailBundle?.enrolledStudents || []}
        initialStudentId={extendTarget?.studentId}
        isSubmitting={isMutating}
        onClose={() => setExtendTarget(null)}
        onSave={handleSaveExtend}
      />

      <ReminderModal
        isOpen={Boolean(remindTarget)}
        assignment={remindTarget?.assignment || null}
        roster={detailRoster}
        preselectedIds={remindTarget?.studentIds}
        isSubmitting={isMutating}
        onClose={() => setRemindTarget(null)}
        onSend={async (ids, msg, channel) => {
          if (remindTarget) {
            await handleSendReminderApi(remindTarget.assignment.id, ids, msg, channel);
          }
        }}
      />

      <ToggleStatusConfirmModal
        isOpen={Boolean(statusActionTarget)}
        assignment={statusActionTarget?.assignment || null}
        action={statusActionTarget?.action || null}
        unsubmittedCount={statusActionTarget?.unsubmittedCount || 0}
        isSubmitting={isMutating}
        onClose={() => setStatusActionTarget(null)}
        onConfirm={handleConfirmStatusAction}
      />

      <DuplicateAssignmentModal
        isOpen={Boolean(duplicateTarget)}
        assignment={duplicateTarget}
        allowedClasses={allowedClasses}
        isSubmitting={isMutating}
        onClose={() => setDuplicateTarget(null)}
        onDuplicate={handleConfirmDuplicate}
      />

      <DeleteOrArchiveModal
        isOpen={Boolean(deleteTarget)}
        assignment={deleteTarget?.assignment || null}
        submittedCount={deleteTarget?.submittedCount || 0}
        gradedCount={deleteTarget?.gradedCount || 0}
        isAdmin={currentUser?.role === 'ADMIN'}
        isSubmitting={isMutating}
        onClose={() => setDeleteTarget(null)}
        onArchiveInstead={handleArchiveFromDeleteModal}
        onConfirmDelete={handleConfirmDelete}
      />

      <QuickGradeModal
        isOpen={Boolean(gradingItem)}
        assignment={detailBundle?.assignment || null}
        rosterItem={gradingItem}
        isSubmitting={isMutating}
        submissionFiles={
          gradingItem?.submission
            ? (detailBundle?.submissionFiles || []).filter(
                f => f.submissionId === gradingItem.submission!.id
              )
            : []
        }
        onClose={() => setGradingItem(null)}
        onSaveGrade={async (subId, payload) => {
          await handleSubmitGrade(subId, payload);
        }}
        onPreviewFile={file => setPreviewAttachmentFile(file)}
        onDownloadFile={async file => {
          try {
            const name = await AssignmentApi.downloadSubmissionFile(currentUser, file);
            success(`Trình duyệt đã tiếp nhận tải xuống: ${name}`);
          } catch (err) {
            toastError(err instanceof Error ? err.message : 'Không thể tải tệp đính kèm.');
          }
        }}
        onExportWord={async submissionId => {
          if (!detailBundle?.assignment) return;
          try {
            const name = await AssignmentApi.exportSubmissionWord(
              currentUser,
              detailBundle.assignment.id,
              submissionId
            );
            success(`Đã xuất file Word: ${name}`);
          } catch (err) {
            toastError(err instanceof Error ? err.message : 'Không thể xuất file Word.');
          }
        }}
      />

      <SubmissionPreviewModal
        isOpen={Boolean(previewTarget)}
        assignment={detailBundle?.assignment || null}
        rosterItem={previewTarget?.item || null}
        submission={previewTarget?.submission || null}
        submissionFiles={
          previewTarget?.submission
            ? (detailBundle?.submissionFiles || []).filter(
                f => f.submissionId === previewTarget.submission!.id
              )
            : []
        }
        onClose={() => setPreviewTarget(null)}
        onSwitchToGrade={item => setGradingItem(item)}
        onPreviewFile={file => setPreviewAttachmentFile(file)}
        onDownloadFile={async file => {
          try {
            const name = await AssignmentApi.downloadSubmissionFile(currentUser, file);
            success(`Trình duyệt đã tiếp nhận tải xuống: ${name}`);
          } catch (err) {
            toastError(err instanceof Error ? err.message : 'Không thể tải tệp đính kèm.');
          }
        }}
        onExportWord={async submissionId => {
          if (!detailBundle?.assignment) return;
          try {
            const name = await AssignmentApi.exportSubmissionWord(
              currentUser,
              detailBundle.assignment.id,
              submissionId
            );
            success(`Đã xuất file Word: ${name}`);
          } catch (err) {
            toastError(err instanceof Error ? err.message : 'Không thể xuất file Word.');
          }
        }}
      />

      <SubmissionFilePreviewModal
        isOpen={Boolean(previewAttachmentFile)}
        user={currentUser}
        file={previewAttachmentFile}
        onClose={() => setPreviewAttachmentFile(null)}
        onDownloadSuccess={name => success(`Trình duyệt đã tiếp nhận tải xuống: ${name}`)}
        onDownloadError={msg => toastError(msg)}
      />

      <BulkActionConfirmModal
        isOpen={Boolean(bulkModal)}
        action={bulkModal?.action || null}
        selectedCount={checkedIds.length}
        isSubmitting={isMutating}
        result={bulkModal?.result || null}
        onClose={() => setBulkModal(null)}
        onConfirm={handleConfirmBulkAction}
      />
    </div>
  );
};
