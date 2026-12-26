import type {
  AssignmentDetailBundle,
  AssignmentListItemDTO
} from '../../../services/assignmentApi';
import type {
  Assignment,
  AssignmentExtension,
  GradeEntry,
  Submission
} from '../../../types';

export type EffectiveAssignmentStatus =
  | 'receiving'
  | 'overdue'
  | 'closed'
  | 'draft'
  | 'scheduled'
  | 'archived'
  | 'deleted';

export type AssignmentFilterStatus =
  | 'all'
  | 'receiving'
  | 'overdue'
  | 'closed'
  | 'draft'
  | 'scheduled'
  | 'archived';

export type AssignmentSubmissionFilter =
  | 'all'
  | 'has_unsubmitted'
  | 'has_ungraded'
  | 'has_late';

export type AssignmentSortOption =
  | 'due_asc'
  | 'created_desc'
  | 'title_asc'
  | 'progress_desc';

export type DetailMainTabKey =
  | 'overview'
  | 'submissions'
  | 'grading'
  | 'analytics'
  | 'reminders'
  | 'history';

export type SubmissionTabKey =
  | 'all'
  | 'submitted'
  | 'unsubmitted'
  | 'late'
  | 'ungraded'
  | 'graded'
  | 'needs_revision';

export interface SubmissionRosterItem {
  studentId: string;
  studentName: string;
  studentCode: string;
  submission?: Submission; // effective submission
  attempts: Submission[]; // all attempts sorted newest first
  attemptCount: number;
  gradeEntry?: GradeEntry;
  individualExtension?: AssignmentExtension;
  hasSubmitted: boolean;
  isGraded: boolean; // graded & published (or marked graded)
  isDraftGrade: boolean; // grade saved as draft (gradePublished === false)
  isPendingGrade: boolean;
  isNeedsRevision: boolean;
  isLate: boolean;
  isUnsubmitted: boolean;
  recentlyReminded: boolean;
}

export function getStatusDisplay(status: EffectiveAssignmentStatus | string): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'receiving':
      return {
        label: 'Đang nhận bài',
        badgeClass: 'bg-[#18D9A0]/15 text-[#18D9A0] border-[#18D9A0]/40',
        dotClass: 'bg-[#18D9A0]'
      };
    case 'overdue':
      return {
        label: 'Quá hạn',
        badgeClass: 'bg-[#FF4D9D]/15 text-[#FF6BB0] border-[#FF4D9D]/45',
        dotClass: 'bg-[#FF4D9D]'
      };
    case 'closed':
      return {
        label: 'Đã đóng',
        badgeClass: 'bg-[#96A3B8]/15 text-[#A9BCD5] border-[#96A3B8]/35',
        dotClass: 'bg-[#A9BCD5]'
      };
    case 'scheduled':
      return {
        label: 'Đã lên lịch',
        badgeClass: 'bg-[#367CFF]/15 text-[#65BFFF] border-[#367CFF]/45',
        dotClass: 'bg-[#65BFFF]'
      };
    case 'archived':
      return {
        label: 'Lưu trữ',
        badgeClass: 'bg-[#A45CFF]/15 text-[#C79BFF] border-[#A45CFF]/40',
        dotClass: 'bg-[#C79BFF]'
      };
    case 'draft':
    default:
      return {
        label: 'Bản nháp',
        badgeClass: 'bg-[#F5E900]/15 text-[#F5E900] border-[#F5E900]/40',
        dotClass: 'bg-[#F5E900]'
      };
  }
}

export function buildDetailRoster(bundle: AssignmentDetailBundle): SubmissionRosterItem[] {
  const { assignment, enrolledStudents, submissions, grades, extensions, reminders } = bundle;
  const dueMs = new Date(assignment.dueDate).getTime();

  // Group submissions by studentId
  const subsByStudent = new Map<string, Submission[]>();
  for (const s of submissions) {
    const list = subsByStudent.get(s.studentId) || [];
    list.push(s);
    subsByStudent.set(s.studentId, list);
  }

  // Individual extensions (latest per student)
  const extByStudent = new Map<string, AssignmentExtension>();
  for (const ext of extensions) {
    if (ext.scope === 'individual' && ext.studentId && !extByStudent.has(ext.studentId)) {
      extByStudent.set(ext.studentId, ext);
    }
  }

  // Reminders in last 30 mins
  const nowMs = Date.now();
  const cooldownMs = 30 * 60 * 1000;
  const recentlyRemindedSet = new Set<string>();
  for (const r of reminders) {
    if (nowMs - new Date(r.sentAt).getTime() < cooldownMs) {
      r.recipientIds.forEach(id => recentlyRemindedSet.add(id));
    }
  }

  // Grade map by submissionId
  const gradeBySubId = new Map<string, GradeEntry>(grades.map(g => [g.submissionId, g]));

  const buildItem = (
    studentId: string,
    studentName: string,
    studentCode: string
  ): SubmissionRosterItem => {
    const attempts = (subsByStudent.get(studentId) || []).slice().sort((a, b) => {
      const attDiff = (b.attemptNumber || 1) - (a.attemptNumber || 1);
      if (attDiff !== 0) return attDiff;
      return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
    });

    let effective: Submission | undefined;
    if (attempts.length > 0) {
      if (assignment.effectiveSubmissionRule === 'highest') {
        effective = attempts.reduce((best, curr) =>
          (curr.score ?? -1) > (best.score ?? -1) ? curr : best
        );
      } else {
        effective = attempts.find(a => a.isEffective) || attempts[0];
      }
    }

    const indivExt = extByStudent.get(studentId);
    const effectiveDueMs = indivExt ? new Date(indivExt.newDueDate).getTime() : dueMs;

    const hasSubmitted = Boolean(effective);
    const gradeEntry = effective ? gradeBySubId.get(effective.id) : undefined;
    const isNeedsRevision = effective?.status === 'needs_revision';
    const isDraftGrade =
      Boolean(effective) &&
      !isNeedsRevision &&
      (effective?.gradePublished === false || gradeEntry?.isPublished === false) &&
      effective?.score !== undefined;
    const isGraded = Boolean(effective) && effective?.status === 'graded' && !isDraftGrade;
    const isPendingGrade =
      Boolean(effective) && !isGraded && !isNeedsRevision;

    const subMs = effective ? new Date(effective.submittedAt).getTime() : 0;
    const isLate =
      effective?.status === 'late' ||
      (Boolean(effective) && !Number.isNaN(effectiveDueMs) && !Number.isNaN(subMs) && subMs > effectiveDueMs);

    return {
      studentId,
      studentName,
      studentCode,
      submission: effective,
      attempts,
      attemptCount: attempts.length,
      gradeEntry,
      individualExtension: indivExt,
      hasSubmitted,
      isGraded,
      isDraftGrade,
      isPendingGrade,
      isNeedsRevision,
      isLate,
      isUnsubmitted: !hasSubmitted,
      recentlyReminded: recentlyRemindedSet.has(studentId)
    };
  };

  const roster: SubmissionRosterItem[] = enrolledStudents.map(e =>
    buildItem(e.studentId, e.studentName, e.studentCode)
  );
  const existingIds = new Set(roster.map(r => r.studentId));
  for (const [stuId, list] of subsByStudent.entries()) {
    if (!existingIds.has(stuId) && list[0]) {
      roster.push(buildItem(stuId, list[0].studentName, list[0].studentCode));
    }
  }

  // Sort: needs_revision & pending_grade first, then unsubmitted, then graded
  roster.sort((a, b) => {
    const rank = (item: SubmissionRosterItem) => {
      if (item.isNeedsRevision) return 0;
      if (item.isPendingGrade && item.isLate) return 1;
      if (item.isPendingGrade) return 2;
      if (item.isDraftGrade) return 3;
      if (item.isUnsubmitted) return 4;
      return 5;
    };
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    return a.studentCode.localeCompare(b.studentCode);
  });

  return roster;
}

export function formatDateTimeVN(isoString?: string): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function formatDateOnlyVN(isoString?: string): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString.split('T')[0];
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function toDateTimeLocalValue(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(date.getTime())) {
    return toDateTimeLocalValue(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString());
  }
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

function triggerCsvDownload(csvBody: string, filename: string): void {
  const csvContent = '\uFEFF' + csvBody;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportDetailBundleCsv(bundle: AssignmentDetailBundle): void {
  const roster = buildDetailRoster(bundle);
  const { assignment: asg, analytics } = bundle;

  const headers = [
    'Mã học sinh',
    'Họ và tên',
    'Lớp',
    'Lần nộp',
    'Trạng thái nộp',
    'Trạng thái chấm',
    'Công bố điểm',
    'Thời gian nộp',
    'Gia hạn riêng',
    'Tệp đính kèm',
    `Điểm (Thang ${asg.maxScore})`,
    'Nhận xét giáo viên'
  ];

  const rows = roster.map(item => {
    const submitLabel = item.isUnsubmitted
      ? 'Chưa nộp'
      : item.isLate
      ? 'Nộp muộn'
      : 'Đúng hạn';
    const gradeLabel = item.isUnsubmitted
      ? 'Chưa có bài'
      : item.isNeedsRevision
      ? 'Cần làm lại'
      : item.isDraftGrade
      ? 'Nháp điểm'
      : item.isGraded
      ? 'Đã chấm'
      : 'Chờ chấm';

    return [
      escapeCsvCell(item.studentCode),
      escapeCsvCell(item.studentName),
      escapeCsvCell(asg.className),
      escapeCsvCell(item.attemptCount > 0 ? `Lần ${item.submission?.attemptNumber || 1}/${item.attemptCount}` : '0'),
      escapeCsvCell(submitLabel),
      escapeCsvCell(gradeLabel),
      escapeCsvCell(item.isGraded ? 'Đã công bố' : item.isDraftGrade ? 'Chưa công bố' : '—'),
      escapeCsvCell(item.submission ? formatDateTimeVN(item.submission.submittedAt) : ''),
      escapeCsvCell(item.individualExtension ? formatDateTimeVN(item.individualExtension.newDueDate) : ''),
      escapeCsvCell(item.submission?.attachmentName || ''),
      escapeCsvCell(item.submission?.score !== undefined ? item.submission.score : ''),
      escapeCsvCell(item.submission?.feedback || '')
    ].join(',');
  });

  const summaryRows = [
    [escapeCsvCell('BÁO CÁO BÀI TẬP'), escapeCsvCell(`${asg.code || asg.id} - ${asg.title}`)].join(','),
    [escapeCsvCell('Môn học / Lớp'), escapeCsvCell(`${asg.subject} - Lớp ${asg.className}`)].join(','),
    [escapeCsvCell('Hạn nộp'), escapeCsvCell(formatDateTimeVN(asg.dueDate))].join(','),
    [
      escapeCsvCell('Tổng kết'),
      escapeCsvCell(
        `Đã nộp ${analytics.submittedCount}/${analytics.totalTargetStudents} (${analytics.completionRatePercent}%), Đã chấm ${analytics.gradedCount}, Chờ chấm ${analytics.pendingGradeCount}, Điểm TB ${analytics.avgScore ?? '—'}`
      )
    ].join(','),
    ''
  ];

  const safeSlug = asg.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);

  triggerCsvDownload(
    [...summaryRows, headers.map(escapeCsvCell).join(','), ...rows].join('\r\n'),
    `bao-cao-${safeSlug || asg.id}.csv`
  );
}

export function exportBulkAssignmentsCsv(items: AssignmentListItemDTO[]): void {
  const headers = [
    'Mã bài',
    'Tiêu đề bài tập',
    'Môn học',
    'Lớp',
    'Trạng thái',
    'Hạn nộp',
    'Tổng học sinh',
    'Đã nộp',
    'Nộp muộn',
    'Chờ chấm',
    'Tỷ lệ hoàn thành (%)',
    'Điểm trung bình'
  ];

  const rows = items.map(({ assignment: asg, analytics, effectiveStatus }) =>
    [
      escapeCsvCell(asg.code || asg.id),
      escapeCsvCell(asg.title),
      escapeCsvCell(asg.subject),
      escapeCsvCell(asg.className),
      escapeCsvCell(getStatusDisplay(effectiveStatus).label),
      escapeCsvCell(formatDateTimeVN(asg.dueDate)),
      escapeCsvCell(analytics.totalTargetStudents),
      escapeCsvCell(analytics.submittedCount),
      escapeCsvCell(analytics.lateCount),
      escapeCsvCell(analytics.pendingGradeCount),
      escapeCsvCell(analytics.completionRatePercent),
      escapeCsvCell(analytics.avgScore ?? '—')
    ].join(',')
  );

  const dateTag = new Date().toISOString().split('T')[0];
  triggerCsvDownload(
    [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n'),
    `danh-sach-bai-tap-${dateTag}.csv`
  );
}

export function getAssignmentCanEdit(asg: Assignment): boolean {
  return asg.status !== 'archived' && !asg.deletedAt;
}
