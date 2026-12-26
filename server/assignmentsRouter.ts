import fs from 'node:fs';
import express, { Request, Response, NextFunction } from 'express';
import {
  Assignment,
  AssignmentEvent,
  AssignmentExtension,
  AssignmentQuestionItem,
  AssignmentReminder,
  GradeEntry,
  GradeRevision,
  Role,
  StagedSubmissionFile,
  Submission,
  SubmissionAnswer,
  SubmissionFile
} from '../src/types';
import {
  ServerUserRecord,
  canUserAccessAssignment,
  computeServerAssignmentAnalytics,
  getEffectiveSubmissionsForAssignment,
  loadAssignmentsDb,
  saveAssignmentsDb,
  signSessionToken,
  verifySessionToken
} from './assignmentsDb';
import {
  CANONICAL_MIME_BY_EXT,
  MAX_FILES_PER_SUBMISSION,
  MAX_UPLOAD_SIZE_BYTES,
  buildContentDisposition,
  decorateSubmissionFile,
  deleteStagedFileIfPresent,
  promoteStagedFileToSubmission,
  resolveSubmissionFileAbsolutePath,
  sanitizeDisplayFileName,
  saveStagedSubmissionFile,
  validateExtensionAndMime,
  verifyFileMagicBytes
} from './submissionFileStorage';
import {
  WORD_MIME,
  ZIP_MIME,
  extractDocxParagraphs,
  generateAllSubmissionsCombinedWordBuffer,
  generateAllSubmissionsZipBuffer,
  generateSingleSubmissionWordBuffer,
  renderPdfToPngBuffers
} from './submissionWordExporter';
import { SEED_CLASSES } from '../src/data/seedData';

interface AuthedRequest extends Request {
  authUser?: ServerUserRecord;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Phiên đăng nhập chưa được xác thực (thiếu Bearer token).' });
    return;
  }

  const db = loadAssignmentsDb();
  const user = verifySessionToken(token, db.users);
  if (!user) {
    res.status(401).json({ error: 'Token phiên làm việc không hợp lệ hoặc đã hết hạn.' });
    return;
  }

  req.authUser = user;
  next();
}

function requireRole(roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({
        error: 'Bạn không có quyền thực hiện thao tác này theo phân quyền hệ thống.'
      });
      return;
    }
    next();
  };
}

function getEffectiveAssignmentStatus(asg: Assignment, nowMs = Date.now()): string {
  if (asg.deletedAt) return 'deleted';
  if (asg.status === 'archived') return 'archived';
  if (asg.status === 'draft') return 'draft';
  if (asg.status === 'scheduled') {
    if (asg.scheduledAt && new Date(asg.scheduledAt).getTime() <= nowMs) {
      return new Date(asg.dueDate).getTime() < nowMs ? 'overdue' : 'receiving';
    }
    return 'scheduled';
  }
  if (asg.status === 'closed') return 'closed';
  const dueMs = new Date(asg.dueDate).getTime();
  if (!Number.isNaN(dueMs) && dueMs < nowMs) return 'overdue';
  return 'receiving';
}

function pushEvent(
  db: ReturnType<typeof loadAssignmentsDb>,
  evt: Omit<AssignmentEvent, 'id' | 'createdAt'>
) {
  db.assignment_events.unshift({
    ...evt,
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString()
  });
}

function recalculateAssignmentSummary(
  asg: Assignment,
  db: ReturnType<typeof loadAssignmentsDb>
): Assignment {
  const effectiveMap = getEffectiveSubmissionsForAssignment(asg, db.submissions);
  const effectiveSubs = Array.from(effectiveMap.values());
  const gradedCount = effectiveSubs.filter(s => s.status === 'graded').length;
  return {
    ...asg,
    totalSubmissions: effectiveSubs.length,
    gradedCount
  };
}

export function createAssignmentsRouter(): express.Router {
  const router = express.Router();

  // Issue server-signed session token verified against server directory (never trust client-sent role)
  router.post('/auth/session', (req: Request, res: Response) => {
    const { userId, email, name } = (req.body || {}) as {
      userId?: string;
      email?: string;
      name?: string;
    };

    const db = loadAssignmentsDb();
    let matched =
      (userId && db.users.find(u => u.id === userId)) ||
      (email && db.users.find(u => u.email.toLowerCase() === email.trim().toLowerCase())) ||
      null;

    // For newly registered Firebase/Google users not in static seed directory:
    // Assign safe default role 'TEACHER' (never ADMIN) for assigned preview classes
    if (!matched && email) {
      const normalizedEmail = email.trim().toLowerCase();
      const newRec: ServerUserRecord = {
        id: userId || `usr-${Date.now()}`,
        email: normalizedEmail,
        name: (name || normalizedEmail.split('@')[0] || 'Giáo viên Smart Class').trim(),
        role: 'TEACHER',
        assignedClassIds: ['class-6a1', 'class-7b1', 'class-9a1']
      };
      db.users.push(newRec);
      saveAssignmentsDb(db);
      matched = newRec;
    }

    if (!matched) {
      res.status(401).json({ error: 'Không tìm thấy tài khoản hợp lệ trên máy chủ.' });
      return;
    }

    const token = signSessionToken(matched);
    res.json({
      token,
      user: matched
    });
  });

  // List assignments with RBAC filtering, search, multi-filters, sorting, pagination & filtered KPIs
  router.get('/assignments', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const db = loadAssignmentsDb();
    const nowMs = Date.now();

    const {
      q = '',
      classId = 'all',
      subject = 'all',
      topicId = 'all',
      status = 'all',
      assignedFrom = '',
      dueTo = '',
      submissionFilter = 'all',
      sortBy = 'due_asc',
      page = '1',
      pageSize = '10'
    } = req.query as Record<string, string>;

    // 1. Server-side RBAC scope check
    const scopedAssignments = db.assignments.filter(asg => canUserAccessAssignment(user, asg));

    // 2. Apply query filters
    const queryLower = q.trim().toLowerCase();
    const fromMs = assignedFrom ? new Date(`${assignedFrom}T00:00:00`).getTime() : null;
    const toMs = dueTo ? new Date(`${dueTo}T23:59:59.999`).getTime() : null;

    const enriched = scopedAssignments
      .map(asg => {
        const synced = recalculateAssignmentSummary(asg, db);
        const analytics = computeServerAssignmentAnalytics(synced, db);
        const effectiveStatus = getEffectiveAssignmentStatus(synced, nowMs);
        return {
          assignment: synced,
          analytics,
          effectiveStatus
        };
      })
      .filter(item => {
        const { assignment: asg, analytics, effectiveStatus } = item;
        if (queryLower) {
          const matchText =
            asg.title.toLowerCase().includes(queryLower) ||
            (asg.code || '').toLowerCase().includes(queryLower) ||
            asg.subject.toLowerCase().includes(queryLower) ||
            asg.className.toLowerCase().includes(queryLower);
          if (!matchText) return false;
        }
        if (classId !== 'all' && asg.classId !== classId) return false;
        if (subject !== 'all' && asg.subject.toLowerCase() !== subject.toLowerCase()) return false;
        if (topicId !== 'all' && asg.topicId !== topicId) return false;

        if (status === 'all') {
          // By default exclude archived unless explicitly requested
          if (effectiveStatus === 'archived') return false;
        } else if (status === 'receiving') {
          if (effectiveStatus !== 'receiving') return false;
        } else if (status === 'overdue') {
          if (effectiveStatus !== 'overdue') return false;
        } else if (status !== effectiveStatus) {
          return false;
        }

        const createdMs = new Date(asg.createdAt).getTime();
        const dueMs = new Date(asg.dueDate).getTime();
        if (fromMs && !Number.isNaN(fromMs) && toMs && !Number.isNaN(toMs)) {
          const dueInRange = dueMs >= fromMs && dueMs <= toMs;
          const createdInRange = createdMs >= fromMs && createdMs <= toMs;
          if (!dueInRange && !createdInRange) return false;
        } else if (fromMs && !Number.isNaN(fromMs)) {
          if (createdMs < fromMs && dueMs < fromMs) return false;
        } else if (toMs && !Number.isNaN(toMs)) {
          if (dueMs > toMs) return false;
        }

        if (submissionFilter === 'has_unsubmitted' && analytics.unsubmittedCount === 0) {
          return false;
        }
        if (submissionFilter === 'has_ungraded' && analytics.pendingGradeCount === 0) {
          return false;
        }
        if (submissionFilter === 'has_late' && analytics.lateCount === 0) {
          return false;
        }
        return true;
      });

    // 3. Compute KPIs strictly over the filtered scope!
    let receivingCount = 0;
    let closedCount = 0;
    let overdueIncompleteCount = 0;
    let pendingGradeSubmissions = 0;
    let studentsNeedingReminder = 0;
    let completionRateSum = 0;

    for (const item of enriched) {
      if (item.effectiveStatus === 'receiving') receivingCount += 1;
      if (item.effectiveStatus === 'closed') closedCount += 1;
      if (
        item.effectiveStatus === 'overdue' &&
        item.analytics.unsubmittedCount > 0
      ) {
        overdueIncompleteCount += 1;
      }
      pendingGradeSubmissions += item.analytics.pendingGradeCount;
      if (item.effectiveStatus === 'receiving' || item.effectiveStatus === 'overdue') {
        studentsNeedingReminder += item.analytics.unsubmittedCount;
      }
      completionRateSum += item.analytics.completionRatePercent;
    }

    const avgCompletionRate =
      enriched.length > 0 ? Math.round(completionRateSum / enriched.length) : 0;

    // 4. Sort
    enriched.sort((a, b) => {
      if (sortBy === 'due_asc') {
        return new Date(a.assignment.dueDate).getTime() - new Date(b.assignment.dueDate).getTime();
      }
      if (sortBy === 'created_desc') {
        return new Date(b.assignment.createdAt).getTime() - new Date(a.assignment.createdAt).getTime();
      }
      if (sortBy === 'title_asc') {
        return a.assignment.title.localeCompare(b.assignment.title, 'vi');
      }
      if (sortBy === 'progress_desc') {
        return b.analytics.completionRatePercent - a.analytics.completionRatePercent;
      }
      return 0;
    });

    // 5. Paginate
    const pNum = Math.max(1, Number(page) || 1);
    const pSize = Math.min(50, Math.max(1, Number(pageSize) || 10));
    const totalFiltered = enriched.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pSize));
    const startIdx = (pNum - 1) * pSize;
    const items = enriched.slice(startIdx, startIdx + pSize);

    // Scope classes available to this user
    const allowedClasses =
      user.role === 'ADMIN'
        ? SEED_CLASSES
        : SEED_CLASSES.filter(c => user.assignedClassIds.includes(c.id));

    res.json({
      items,
      pagination: {
        page: pNum,
        pageSize: pSize,
        totalItems: totalFiltered,
        totalPages
      },
      kpis: {
        totalAssignments: totalFiltered,
        receivingCount,
        closedCount,
        overdueIncompleteCount,
        pendingGradeSubmissions,
        avgCompletionRate,
        studentsNeedingReminder
      },
      allowedClassIds: allowedClasses.map(c => c.id),
      userScopeLabel:
        user.role === 'ADMIN'
          ? 'Toàn trường (Quản trị viên)'
          : `Lớp được phân công: ${allowedClasses.map(c => c.name.split(' - ')[0]).join(', ')}`
    });
  });

  // Get full detail bundle for an assignment (all 6 tabs)
  router.get('/assignments/:id/detail', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const db = loadAssignmentsDb();
    const asg = db.assignments.find(a => a.id === req.params.id);
    if (!asg) {
      res.status(404).json({ error: 'Không tìm thấy bài tập yêu cầu.' });
      return;
    }

    if (!canUserAccessAssignment(user, asg)) {
      res.status(403).json({
        error: 'Bạn không có quyền truy cập bài tập của lớp này.'
      });
      return;
    }

    const questions = db.assignment_questions
      .filter(q => q.assignmentId === asg.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    let submissions = db.submissions.filter(s => s.assignmentId === asg.id);
    let grades = db.grades.filter(g => g.assignmentId === asg.id);

    // Student / Parent PII & unpublished grade protection
    if (user.role === 'STUDENT') {
      submissions = submissions
        .filter(s => s.studentId === user.studentId)
        .map(s =>
          s.gradePublished === false
            ? {
                ...s,
                score: undefined,
                feedback: undefined,
                autoGradedScore: undefined,
                manualScore: undefined,
                status: 'pending_grade' as const
              }
            : s
        );
      grades = grades.filter(g => g.studentId === user.studentId && g.isPublished);
    } else if (user.role === 'PARENT') {
      const linked = new Set(user.linkedStudentIds || []);
      submissions = submissions
        .filter(s => linked.has(s.studentId))
        .map(s =>
          s.gradePublished === false
            ? {
                ...s,
                score: undefined,
                feedback: undefined,
                autoGradedScore: undefined,
                manualScore: undefined,
                status: 'pending_grade' as const
              }
            : s
        );
      grades = grades.filter(g => linked.has(g.studentId) && g.isPublished);
    }

    const subIds = new Set(submissions.map(s => s.id));
    const submissionAnswers = db.submission_answers.filter(a => subIds.has(a.submissionId));
    const submissionFiles = db.submission_files
      .filter(f => subIds.has(f.submissionId))
      .map(f => decorateSubmissionFile(f, asg.id));
    const extensions = db.assignment_extensions
      .filter(e => e.assignmentId === asg.id)
      .sort((a, b) => new Date(b.grantedAt).getTime() - new Date(a.grantedAt).getTime());
    const gradeRevisions = db.grade_revisions
      .filter(r => r.assignmentId === asg.id)
      .sort((a, b) => new Date(b.revisedAt).getTime() - new Date(a.revisedAt).getTime());
    const reminders = db.reminders
      .filter(r => r.assignmentId === asg.id)
      .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime());
    const events = db.assignment_events
      .filter(e => e.assignmentId === asg.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const enrolledStudents = db.class_enrollments.filter(
      e => e.classId === asg.classId && e.status === 'active'
    );

    const syncedAsg = recalculateAssignmentSummary(asg, db);
    const analytics = computeServerAssignmentAnalytics(syncedAsg, db);

    res.json({
      assignment: syncedAsg,
      effectiveStatus: getEffectiveAssignmentStatus(syncedAsg),
      questions,
      submissions,
      submissionAnswers,
      submissionFiles,
      grades,
      gradeRevisions,
      extensions,
      reminders,
      events,
      enrolledStudents,
      analytics
    });
  });

  // Create assignment (also syncs assignments created from AssignmentCreatePage / CreateFromBank)
  router.post(
    '/assignments',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const body = req.body as Partial<Assignment>;

      if (!body.title?.trim() || !body.classId || !body.subject) {
        res.status(400).json({ error: 'Thiếu thông tin bắt buộc: tiêu đề, lớp học hoặc môn học.' });
        return;
      }

      if (user.role === 'TEACHER' && !user.assignedClassIds.includes(body.classId)) {
        res.status(403).json({ error: 'Bạn không được phân công giảng dạy lớp học này.' });
        return;
      }

      const id = body.id || `asg-${Date.now()}`;
      if (db.assignments.some(a => a.id === id)) {
        res.status(200).json({ assignment: db.assignments.find(a => a.id === id) });
        return;
      }

      const code =
        body.code ||
        `ASG-2026-${String(db.assignments.length + 1).padStart(3, '0')}`;

      const newAsg: Assignment = {
        id,
        code,
        classId: body.classId,
        className: body.className || body.classId.replace('class-', '').toUpperCase(),
        teacherId: user.id,
        createdBy: user.name,
        title: body.title.trim(),
        subject: body.subject,
        description: body.description?.trim() || '',
        instructions: body.instructions || body.extraInstructions || '',
        createdAt: body.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        scheduledAt: body.scheduledAt,
        dueDate: body.dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        maxScore: Number(body.maxScore) || 10,
        status: body.status || 'published',
        deletedAt: null,
        targetType: body.targetType || 'all',
        targetGroup: body.targetGroup,
        allowLateSubmission: body.allowLateSubmission ?? true,
        allowResubmission: body.allowResubmission ?? true,
        maxAttempts: body.maxAttempts ?? 2,
        effectiveSubmissionRule: body.effectiveSubmissionRule ?? 'latest',
        gradePublished: body.gradePublished ?? true,
        activityType: body.activityType || 'homework',
        topicId: body.topicId,
        topicIds: body.topicIds,
        topicTitle: body.topicTitle,
        durationMinutes: body.durationMinutes,
        totalSubmissions: 0,
        gradedCount: 0
      };

      db.assignments.unshift(newAsg);
      db.assignment_targets.push({
        id: `tgt-${newAsg.id}`,
        assignmentId: newAsg.id,
        targetType: newAsg.targetType === 'group' ? 'group' : 'class',
        classId: newAsg.classId,
        groupName: newAsg.targetGroup,
        createdAt: newAsg.createdAt
      });

      if (Array.isArray(body.questions) && body.questions.length > 0) {
        const perPoint = Number((newAsg.maxScore / body.questions.length).toFixed(2));
        body.questions.forEach((q, idx) => {
          db.assignment_questions.push({
            id: `aq-${newAsg.id}-${idx + 1}`,
            assignmentId: newAsg.id,
            questionId: q.id,
            orderIndex: idx + 1,
            points: perPoint,
            prompt: q.prompt,
            type: q.type,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            cognitiveLevel: q.cognitiveLevel || q.difficulty
          });
        });
      }

      pushEvent(db, {
        assignmentId: newAsg.id,
        type: newAsg.status === 'scheduled' ? 'scheduled' : 'created',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: `Tạo bài tập "${newAsg.title}" (${newAsg.code}) cho lớp ${newAsg.className}`
      });

      saveAssignmentsDb(db);
      res.status(201).json({ assignment: newAsg });
    }
  );

  // Update assignment (when eligible)
  router.patch(
    '/assignments/:id',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const idx = db.assignments.findIndex(a => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Không tìm thấy bài tập.' });
        return;
      }

      const existing = db.assignments[idx];
      if (!canUserAccessAssignment(user, existing)) {
        res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa bài tập lớp này.' });
        return;
      }

      if (existing.status === 'archived' || existing.deletedAt) {
        res.status(400).json({ error: 'Bài tập đang lưu trữ hoặc đã xóa, cần khôi phục trước khi sửa.' });
        return;
      }

      const {
        title,
        description,
        instructions,
        dueDate,
        allowLateSubmission,
        allowResubmission,
        maxAttempts,
        effectiveSubmissionRule
      } = req.body as Partial<Assignment>;

      if (title !== undefined && !title.trim()) {
        res.status(400).json({ error: 'Tiêu đề bài tập không được để trống.', field: 'title' });
        return;
      }
      if (dueDate !== undefined && Number.isNaN(new Date(dueDate).getTime())) {
        res.status(400).json({ error: 'Hạn nộp không hợp lệ.', field: 'dueDate' });
        return;
      }

      const updated: Assignment = {
        ...existing,
        title: title !== undefined ? title.trim() : existing.title,
        description: description !== undefined ? description.trim() : existing.description,
        instructions: instructions !== undefined ? instructions.trim() : existing.instructions,
        dueDate: dueDate !== undefined ? dueDate : existing.dueDate,
        allowLateSubmission:
          allowLateSubmission !== undefined ? allowLateSubmission : existing.allowLateSubmission,
        allowResubmission:
          allowResubmission !== undefined ? allowResubmission : existing.allowResubmission,
        maxAttempts:
          maxAttempts !== undefined ? Math.max(1, Math.min(10, Number(maxAttempts))) : existing.maxAttempts,
        effectiveSubmissionRule:
          effectiveSubmissionRule !== undefined
            ? effectiveSubmissionRule
            : existing.effectiveSubmissionRule,
        updatedAt: new Date().toISOString()
      };

      db.assignments[idx] = updated;
      pushEvent(db, {
        assignmentId: updated.id,
        type: 'updated',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: `Cập nhật thông tin và cấu hình nộp bài "${updated.title}"`
      });
      saveAssignmentsDb(db);
      res.json({ assignment: updated });
    }
  );

  // Duplicate assignment to target class with schedule & duplicate check
  router.post(
    '/assignments/:id/duplicate',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const source = db.assignments.find(a => a.id === req.params.id);
      if (!source || !canUserAccessAssignment(user, source)) {
        res.status(404).json({ error: 'Không tìm thấy bài tập gốc hoặc không đủ quyền.' });
        return;
      }

      const {
        targetClassId = source.classId,
        title = `${source.title} (Bản sao)`,
        scheduledAt,
        dueDate
      } = (req.body || {}) as {
        targetClassId?: string;
        title?: string;
        scheduledAt?: string;
        dueDate?: string;
      };

      if (user.role === 'TEACHER' && !user.assignedClassIds.includes(targetClassId)) {
        res.status(403).json({
          error: 'Bạn không được phân công giảng dạy lớp đích đã chọn.',
          field: 'targetClassId'
        });
        return;
      }

      const cleanTitle = title.trim();
      if (!cleanTitle) {
        res.status(400).json({ error: 'Vui lòng nhập tiêu đề cho bản sao.', field: 'title' });
        return;
      }

      // Duplicate title check in target class
      const duplicateExists = db.assignments.some(
        a =>
          !a.deletedAt &&
          a.classId === targetClassId &&
          a.title.trim().toLowerCase() === cleanTitle.toLowerCase()
      );
      if (duplicateExists) {
        res.status(409).json({
          error: 'Lớp đích đã có bài tập trùng tiêu đề này. Vui lòng đổi tên khác.',
          field: 'title'
        });
        return;
      }

      const dueMs = dueDate ? new Date(dueDate).getTime() : Date.now() + 7 * 86400000;
      const schedMs = scheduledAt ? new Date(scheduledAt).getTime() : null;
      if (Number.isNaN(dueMs) || (schedMs && dueMs <= schedMs)) {
        res.status(400).json({
          error: 'Hạn nộp phải hợp lệ và sau thời gian mở giao bài.',
          field: 'dueDate'
        });
        return;
      }

      const targetClass = SEED_CLASSES.find(c => c.id === targetClassId);
      const nextCode = `ASG-2026-${String(db.assignments.length + 1).padStart(3, '0')}`;
      const newStatus = schedMs && schedMs > Date.now() ? 'scheduled' : 'published';

      const cloned: Assignment = {
        ...source,
        id: `asg-${Date.now()}`,
        code: nextCode,
        classId: targetClassId,
        className: targetClass ? targetClass.name.split(' - ')[0].replace(/^Lớp\s*/i, '') : source.className,
        teacherId: user.id,
        createdBy: user.name,
        title: cleanTitle,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        scheduledAt: schedMs ? new Date(schedMs).toISOString() : undefined,
        dueDate: new Date(dueMs).toISOString(),
        status: newStatus,
        deletedAt: null,
        totalSubmissions: 0,
        gradedCount: 0
      };

      db.assignments.unshift(cloned);

      // Copy questions
      const sourceQuestions = db.assignment_questions.filter(q => q.assignmentId === source.id);
      for (const sq of sourceQuestions) {
        db.assignment_questions.push({
          ...sq,
          id: `aq-${cloned.id}-${sq.orderIndex}`,
          assignmentId: cloned.id
        });
      }

      pushEvent(db, {
        assignmentId: cloned.id,
        type: 'duplicated',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: `Sao chép từ "${source.title}" sang lớp ${cloned.className}`
      });

      saveAssignmentsDb(db);
      res.status(201).json({ assignment: cloned });
    }
  );

  // Extend deadline (Class-wide OR Individual student without touching class dueDate)
  router.post(
    '/assignments/:id/extend',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const idx = db.assignments.findIndex(a => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Không tìm thấy bài tập.' });
        return;
      }

      const asg = db.assignments[idx];
      if (!canUserAccessAssignment(user, asg)) {
        res.status(403).json({ error: 'Không có quyền gia hạn bài tập lớp này.' });
        return;
      }

      const { scope = 'class', studentId, newDueDate, reason, reopenIfClosed } = (req.body || {}) as {
        scope?: 'class' | 'individual';
        studentId?: string;
        newDueDate?: string;
        reason?: string;
        reopenIfClosed?: boolean;
      };

      if (!newDueDate || Number.isNaN(new Date(newDueDate).getTime())) {
        res.status(400).json({ error: 'Vui lòng chọn ngày giờ gia hạn hợp lệ.', field: 'newDueDate' });
        return;
      }

      const newDueMs = new Date(newDueDate).getTime();
      if (newDueMs <= Date.now()) {
        res.status(400).json({
          error: 'Thời hạn mới phải lớn hơn thời điểm hiện tại.',
          field: 'newDueDate'
        });
        return;
      }

      if (!reason || reason.trim().length < 4) {
        res.status(400).json({
          error: 'Vui lòng nhập lý do gia hạn (tối thiểu 4 ký tự).',
          field: 'reason'
        });
        return;
      }

      if (scope === 'individual') {
        if (!studentId) {
          res.status(400).json({ error: 'Vui lòng chọn học sinh cần gia hạn riêng.', field: 'studentId' });
          return;
        }
        const stu = db.class_enrollments.find(
          e => e.classId === asg.classId && e.studentId === studentId
        );
        if (!stu) {
          res.status(404).json({ error: 'Học sinh không thuộc lớp của bài tập này.' });
          return;
        }

        const ext: AssignmentExtension = {
          id: `ext-${Date.now()}`,
          assignmentId: asg.id,
          scope: 'individual',
          studentId: stu.studentId,
          studentName: stu.studentName,
          previousDueDate: asg.dueDate,
          newDueDate: new Date(newDueMs).toISOString(),
          reason: reason.trim(),
          grantedBy: user.name,
          grantedById: user.id,
          grantedAt: new Date().toISOString()
        };
        db.assignment_extensions.unshift(ext);

        pushEvent(db, {
          assignmentId: asg.id,
          type: 'extended_individual',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          details: `Gia hạn riêng cho ${stu.studentName} (${stu.studentCode}) — Lý do: ${ext.reason}`,
          beforeVal: asg.dueDate,
          afterVal: ext.newDueDate
        });

        saveAssignmentsDb(db);
        res.json({ assignment: asg, extension: ext });
        return;
      }

      // Class-wide extension
      const previousDue = asg.dueDate;
      const updated: Assignment = {
        ...asg,
        dueDate: new Date(newDueMs).toISOString(),
        status: reopenIfClosed && asg.status === 'closed' ? 'published' : asg.status,
        updatedAt: new Date().toISOString()
      };
      db.assignments[idx] = updated;

      const ext: AssignmentExtension = {
        id: `ext-${Date.now()}`,
        assignmentId: asg.id,
        scope: 'class',
        previousDueDate: previousDue,
        newDueDate: updated.dueDate,
        reason: reason.trim(),
        grantedBy: user.name,
        grantedById: user.id,
        grantedAt: new Date().toISOString()
      };
      db.assignment_extensions.unshift(ext);

      pushEvent(db, {
        assignmentId: asg.id,
        type: 'extended_class',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: `Gia hạn cả lớp — Lý do: ${ext.reason}`,
        beforeVal: previousDue,
        afterVal: updated.dueDate
      });

      saveAssignmentsDb(db);
      res.json({ assignment: updated, extension: ext });
    }
  );

  // Lifecycle transition: close / reopen / publish / archive / restore
  router.post(
    '/assignments/:id/status',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const idx = db.assignments.findIndex(a => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Không tìm thấy bài tập.' });
        return;
      }

      const asg = db.assignments[idx];
      if (!canUserAccessAssignment(user, asg)) {
        res.status(403).json({ error: 'Không đủ quyền thay đổi trạng thái bài tập này.' });
        return;
      }

      const { action } = (req.body || {}) as {
        action?: 'close' | 'reopen' | 'publish' | 'archive' | 'restore';
      };

      const prevStatus = asg.status;
      let nextStatus: Assignment['status'] = asg.status;
      let eventType: AssignmentEvent['type'] = 'updated';
      let detailMsg = '';

      switch (action) {
        case 'close':
          nextStatus = 'closed';
          eventType = 'closed';
          detailMsg = 'Đóng nhận bài tập (ngừng nhận bài mới từ học sinh)';
          break;
        case 'reopen':
        case 'publish':
          nextStatus = 'published';
          eventType = action === 'publish' ? 'published' : 'reopened';
          detailMsg =
            action === 'publish'
              ? 'Phát hành bài tập sang trạng thái Đang nhận bài'
              : 'Mở lại trạng thái nhận bài cho học sinh';
          break;
        case 'archive':
          nextStatus = 'archived';
          eventType = 'archived';
          detailMsg = 'Chuyển bài tập vào kho Lưu trữ';
          break;
        case 'restore':
          nextStatus = 'closed';
          eventType = 'restored';
          detailMsg = 'Khôi phục bài tập từ Lưu trữ (trạng thái Đã đóng để kiểm tra trước khi mở)';
          break;
        default:
          res.status(400).json({ error: 'Hành động trạng thái không hợp lệ.' });
          return;
      }

      db.assignments[idx] = {
        ...asg,
        status: nextStatus,
        deletedAt: null,
        updatedAt: new Date().toISOString()
      };

      pushEvent(db, {
        assignmentId: asg.id,
        type: eventType,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: detailMsg,
        beforeVal: prevStatus,
        afterVal: nextStatus
      });

      saveAssignmentsDb(db);
      res.json({ assignment: db.assignments[idx] });
    }
  );

  // Conditional Delete (prevents hard deleting assignments with submissions or grades)
  router.delete(
    '/assignments/:id',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const idx = db.assignments.findIndex(a => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Không tìm thấy bài tập.' });
        return;
      }

      const asg = db.assignments[idx];
      if (!canUserAccessAssignment(user, asg)) {
        res.status(403).json({ error: 'Không có quyền xóa bài tập này.' });
        return;
      }

      const subCount = db.submissions.filter(s => s.assignmentId === asg.id).length;
      const gradeCount = db.grades.filter(g => g.assignmentId === asg.id).length;

      if (subCount > 0 || gradeCount > 0) {
        if (user.role !== 'ADMIN') {
          res.status(409).json({
            error: `Không thể xóa cứng bài tập đã có ${subCount} lượt nộp và ${gradeCount} điểm số. Vui lòng chuyển sang "Lưu trữ" để bảo toàn dữ liệu học sinh.`,
            code: 'HAS_SUBMISSIONS_OR_GRADES',
            subCount,
            gradeCount
          });
          return;
        }
        // Admin performs soft-delete only (preserving relational history)
        db.assignments[idx] = {
          ...asg,
          deletedAt: new Date().toISOString(),
          status: 'archived',
          updatedAt: new Date().toISOString()
        };
        pushEvent(db, {
          assignmentId: asg.id,
          type: 'soft_deleted',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          details: `Admin xóa mềm bài tập (đang có ${subCount} lượt nộp, bảo toàn dữ liệu kiểm toán)`
        });
        saveAssignmentsDb(db);
        res.json({ mode: 'soft_deleted', assignmentId: asg.id });
        return;
      }

      // Safe to remove empty draft/unsubmitted assignment
      db.assignments.splice(idx, 1);
      db.assignment_targets = db.assignment_targets.filter(t => t.assignmentId !== asg.id);
      db.assignment_questions = db.assignment_questions.filter(q => q.assignmentId !== asg.id);
      saveAssignmentsDb(db);
      res.json({ mode: 'hard_deleted', assignmentId: asg.id });
    }
  );

  // Bulk actions (close / archive) with partial failure handling
  router.post(
    '/assignments/bulk',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const { assignmentIds = [], action } = (req.body || {}) as {
        assignmentIds?: string[];
        action?: 'close' | 'archive';
      };

      if (!Array.isArray(assignmentIds) || assignmentIds.length === 0) {
        res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 bài tập.' });
        return;
      }
      if (action !== 'close' && action !== 'archive') {
        res.status(400).json({ error: 'Thao tác hàng loạt không hợp lệ.' });
        return;
      }

      const succeededIds: string[] = [];
      const failedItems: { id: string; title: string; reason: string }[] = [];

      for (const id of assignmentIds) {
        const idx = db.assignments.findIndex(a => a.id === id);
        if (idx === -1) {
          failedItems.push({ id, title: id, reason: 'Không tìm thấy bài tập' });
          continue;
        }
        const asg = db.assignments[idx];
        if (!canUserAccessAssignment(user, asg)) {
          failedItems.push({ id, title: asg.title, reason: 'Không có quyền thao tác lớp này' });
          continue;
        }
        if (action === 'close' && asg.status === 'draft') {
          failedItems.push({ id, title: asg.title, reason: 'Bản nháp chưa phát hành nên không thể đóng nhận' });
          continue;
        }
        if (action === 'close' && asg.status === 'closed') {
          failedItems.push({ id, title: asg.title, reason: 'Bài tập đã ở trạng thái đóng nhận' });
          continue;
        }

        const nextStatus = action === 'close' ? 'closed' : 'archived';
        db.assignments[idx] = {
          ...asg,
          status: nextStatus,
          updatedAt: new Date().toISOString()
        };
        pushEvent(db, {
          assignmentId: asg.id,
          type: action === 'close' ? 'closed' : 'archived',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          details:
            action === 'close'
              ? 'Đóng nhận bài tập (thao tác hàng loạt)'
              : 'Lưu trữ bài tập (thao tác hàng loạt)'
        });
        succeededIds.push(id);
      }

      if (succeededIds.length > 0) {
        saveAssignmentsDb(db);
      }

      res.json({ succeededIds, failedItems });
    }
  );

  // Auto-grade objective answers for a submission
  router.post(
    '/assignments/:id/submissions/:subId/auto-grade',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const asg = db.assignments.find(a => a.id === req.params.id);
      if (!asg || !canUserAccessAssignment(user, asg)) {
        res.status(403).json({ error: 'Không có quyền chấm bài tập này.' });
        return;
      }

      const subIdx = db.submissions.findIndex(
        s => s.id === req.params.subId && s.assignmentId === asg.id
      );
      if (subIdx === -1) {
        res.status(404).json({ error: 'Không tìm thấy lượt nộp bài.' });
        return;
      }

      const questions = db.assignment_questions.filter(q => q.assignmentId === asg.id);
      const objectiveQuestions = questions.filter(
        q => q.type !== 'essay' && q.type !== 'passage' && q.correctAnswer !== undefined
      );

      if (objectiveQuestions.length === 0) {
        res.status(400).json({ error: 'Bài tập này chưa có câu hỏi trắc nghiệm có đáp án để chấm tự động.' });
        return;
      }

      let totalAutoPoints = 0;
      let correctCount = 0;

      for (const q of objectiveQuestions) {
        const ansIdx = db.submission_answers.findIndex(
          a => a.submissionId === req.params.subId && a.questionId === q.id
        );
        if (ansIdx === -1) continue;
        const ans = db.submission_answers[ansIdx];
        const isCorrect =
          String(ans.answerValue).trim().toUpperCase() ===
          String(q.correctAnswer).trim().toUpperCase();
        const pts = isCorrect ? q.points : 0;
        if (isCorrect) correctCount += 1;
        totalAutoPoints += pts;
        db.submission_answers[ansIdx] = {
          ...ans,
          isCorrect,
          autoPoints: pts
        };
      }

      totalAutoPoints = Number(totalAutoPoints.toFixed(2));
      const currentSub = db.submissions[subIdx];
      const manualPart = currentSub.manualScore ?? 0;
      const hasEssay = questions.some(q => q.type === 'essay' || q.type === 'passage');

      db.submissions[subIdx] = {
        ...currentSub,
        autoGradedScore: totalAutoPoints,
        score: hasEssay ? Number((totalAutoPoints + manualPart).toFixed(2)) : totalAutoPoints
      };

      pushEvent(db, {
        assignmentId: asg.id,
        type: 'auto_graded',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: `Chấm tự động phần trắc nghiệm cho ${currentSub.studentName}: đúng ${correctCount}/${objectiveQuestions.length} câu (${totalAutoPoints} điểm)`
      });

      saveAssignmentsDb(db);
      res.json({
        submission: db.submissions[subIdx],
        autoGradedScore: totalAutoPoints,
        correctCount,
        totalObjective: objectiveQuestions.length,
        answers: db.submission_answers.filter(a => a.submissionId === req.params.subId)
      });
    }
  );

  // Grade submission: save draft / publish / request revision / revise published grade with mandatory reason
  router.post(
    '/assignments/:id/submissions/:subId/grade',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const asgIdx = db.assignments.findIndex(a => a.id === req.params.id);
      if (asgIdx === -1) {
        res.status(404).json({ error: 'Không tìm thấy bài tập.' });
        return;
      }

      const asg = db.assignments[asgIdx];
      if (!canUserAccessAssignment(user, asg)) {
        res.status(403).json({ error: 'Không có quyền chấm điểm lớp này.' });
        return;
      }

      const subIdx = db.submissions.findIndex(
        s => s.id === req.params.subId && s.assignmentId === asg.id
      );
      if (subIdx === -1) {
        res.status(404).json({ error: 'Không tìm thấy bài nộp.' });
        return;
      }

      const sub = db.submissions[subIdx];
      const {
        mode = 'publish',
        score,
        autoGradedScore,
        manualScore,
        rubricScores,
        feedback = '',
        revisionReason = ''
      } = (req.body || {}) as {
        mode?: 'save_draft' | 'publish' | 'request_revision' | 'revise_published';
        score?: number;
        autoGradedScore?: number;
        manualScore?: number;
        rubricScores?: GradeEntry['rubricScores'];
        feedback?: string;
        revisionReason?: string;
      };

      const nowIso = new Date().toISOString();

      if (mode === 'request_revision') {
        if (!feedback.trim()) {
          res.status(400).json({
            error: 'Vui lòng ghi rõ lý do hoặc hướng dẫn yêu cầu học sinh làm lại.',
            field: 'feedback'
          });
          return;
        }
        db.submissions[subIdx] = {
          ...sub,
          status: 'needs_revision',
          feedback: feedback.trim(),
          gradePublished: false,
          gradedBy: user.name,
          gradedAt: nowIso
        };
        pushEvent(db, {
          assignmentId: asg.id,
          type: 'revision_requested',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          details: `Yêu cầu ${sub.studentName} làm lại bài: ${feedback.trim()}`
        });
        db.assignments[asgIdx] = recalculateAssignmentSummary(asg, db);
        saveAssignmentsDb(db);
        res.json({ submission: db.submissions[subIdx] });
        return;
      }

      const numericScore = Number(score);
      if (Number.isNaN(numericScore) || numericScore < 0 || numericScore > asg.maxScore) {
        res.status(400).json({
          error: `Điểm số phải nằm trong khoảng từ 0 đến ${asg.maxScore}.`,
          field: 'score'
        });
        return;
      }

      const existingGradeIdx = db.grades.findIndex(g => g.submissionId === sub.id);
      const existingGrade = existingGradeIdx >= 0 ? db.grades[existingGradeIdx] : null;
      const isAlreadyPublished = Boolean(existingGrade?.isPublished || sub.gradePublished);

      if (isAlreadyPublished && (mode === 'revise_published' || mode === 'publish')) {
        const changedScore = existingGrade ? existingGrade.score !== numericScore : sub.score !== numericScore;
        if (changedScore && (!revisionReason || revisionReason.trim().length < 4)) {
          res.status(400).json({
            error: 'Điểm đã công bố: bắt buộc nhập lý do sửa điểm (tối thiểu 4 ký tự).',
            field: 'revisionReason'
          });
          return;
        }

        if (changedScore && existingGrade) {
          const rev: GradeRevision = {
            id: `rev-${Date.now()}`,
            gradeId: existingGrade.id,
            assignmentId: asg.id,
            submissionId: sub.id,
            studentId: sub.studentId,
            studentName: sub.studentName,
            previousScore: existingGrade.score,
            newScore: numericScore,
            previousFeedback: existingGrade.feedback,
            newFeedback: feedback.trim(),
            reason: revisionReason.trim(),
            revisedBy: user.name,
            revisedById: user.id,
            revisedAt: nowIso
          };
          db.grade_revisions.unshift(rev);

          pushEvent(db, {
            assignmentId: asg.id,
            type: 'grade_revised',
            actorId: user.id,
            actorName: user.name,
            actorRole: user.role,
            details: `Sửa điểm ${sub.studentName} (${rev.previousScore} → ${rev.newScore}) — Lý do: ${rev.reason}`,
            beforeVal: String(rev.previousScore),
            afterVal: String(rev.newScore)
          });
        }
      }

      const shouldPublish = mode === 'publish' || mode === 'revise_published';
      const nextSubStatus: Submission['status'] = shouldPublish ? 'graded' : 'pending_grade';

      db.submissions[subIdx] = {
        ...sub,
        score: numericScore,
        autoGradedScore: autoGradedScore ?? sub.autoGradedScore,
        manualScore: manualScore ?? sub.manualScore,
        feedback: feedback.trim(),
        gradePublished: shouldPublish,
        publishedAt: shouldPublish ? nowIso : sub.publishedAt,
        gradedBy: user.name,
        gradedAt: nowIso,
        status: nextSubStatus
      };

      const nextGrade: GradeEntry = {
        id: existingGrade?.id || `grd-${sub.id}`,
        assignmentId: asg.id,
        submissionId: sub.id,
        studentId: sub.studentId,
        score: numericScore,
        autoGradedScore: autoGradedScore ?? sub.autoGradedScore,
        manualScore: manualScore ?? sub.manualScore,
        rubricScores: rubricScores ?? existingGrade?.rubricScores,
        feedback: feedback.trim(),
        isPublished: shouldPublish,
        gradedBy: user.name,
        gradedById: user.id,
        gradedAt: nowIso,
        publishedAt: shouldPublish ? nowIso : undefined
      };

      if (existingGradeIdx >= 0) {
        db.grades[existingGradeIdx] = nextGrade;
      } else {
        db.grades.unshift(nextGrade);
      }

      if (!isAlreadyPublished) {
        pushEvent(db, {
          assignmentId: asg.id,
          type: shouldPublish ? 'grade_published' : 'grade_draft_saved',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          details: shouldPublish
            ? `Chấm & công bố ${numericScore}/${asg.maxScore} điểm cho ${sub.studentName}`
            : `Lưu nháp điểm ${numericScore}/${asg.maxScore} cho ${sub.studentName} (chưa công bố)`
        });
      }

      db.assignments[asgIdx] = recalculateAssignmentSummary(asg, db);
      saveAssignmentsDb(db);

      res.json({
        submission: db.submissions[subIdx],
        grade: nextGrade
      });
    }
  );

  // Send reminder with 30-minute duplicate guard
  router.post(
    '/assignments/:id/remind',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const asg = db.assignments.find(a => a.id === req.params.id);
      if (!asg || !canUserAccessAssignment(user, asg)) {
        res.status(403).json({ error: 'Không có quyền gửi nhắc nhở cho bài tập này.' });
        return;
      }

      const {
        recipientIds = [],
        message = '',
        channel = 'in_app'
      } = (req.body || {}) as {
        recipientIds?: string[];
        message?: string;
        channel?: 'in_app' | 'email_and_app';
      };

      if (!Array.isArray(recipientIds) || recipientIds.length === 0) {
        res.status(400).json({ error: 'Vui lòng chọn ít nhất một học sinh nhận nhắc nhở.', field: 'recipientIds' });
        return;
      }
      if (!message.trim() || message.trim().length < 6) {
        res.status(400).json({ error: 'Nội dung nhắc nhở phải dài tối thiểu 6 ký tự.', field: 'message' });
        return;
      }

      // 30-minute duplicate prevention per (assignmentId, studentId)
      const cooldownMs = 30 * 60 * 1000;
      const nowMs = Date.now();
      const recentlyReminded = new Set<string>();
      for (const rem of db.reminders) {
        if (rem.assignmentId !== asg.id) continue;
        if (nowMs - new Date(rem.sentAt).getTime() < cooldownMs) {
          rem.recipientIds.forEach(rid => recentlyReminded.add(rid));
        }
      }

      const enrolled = db.class_enrollments.filter(e => e.classId === asg.classId);
      const validRecipients: string[] = [];
      const validNames: string[] = [];
      const skippedNames: string[] = [];

      for (const rid of recipientIds) {
        const stu = enrolled.find(e => e.studentId === rid);
        if (!stu) continue;
        if (recentlyReminded.has(rid)) {
          skippedNames.push(stu.studentName);
        } else {
          validRecipients.push(stu.studentId);
          validNames.push(stu.studentName);
        }
      }

      if (validRecipients.length === 0) {
        res.status(429).json({
          error: `Chống gửi trùng: Tất cả học sinh đã chọn (${skippedNames.join(', ')}) vừa được nhắc trong vòng 30 phút qua.`
        });
        return;
      }

      const reminder: AssignmentReminder = {
        id: `rem-${Date.now()}`,
        assignmentId: asg.id,
        recipientIds: validRecipients,
        recipientNames: validNames,
        message: message.trim(),
        channel,
        sentBy: user.name,
        sentById: user.id,
        sentAt: new Date(nowMs).toISOString(),
        dedupeKey: `${asg.id}:${validRecipients.slice().sort().join(',')}:${Math.floor(nowMs / cooldownMs)}`
      };

      db.reminders.unshift(reminder);
      pushEvent(db, {
        assignmentId: asg.id,
        type: 'reminder_sent',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: `Gửi nhắc nộp bài tới ${validRecipients.length} học sinh (${validNames.slice(0, 3).join(', ')}${validNames.length > 3 ? '...' : ''})`
      });

      saveAssignmentsDb(db);
      res.status(201).json({
        reminder,
        skippedCount: skippedNames.length,
        skippedNames
      });
    }
  );

  // Upload a real student submission file (binary body) into isolated staging storage
  router.post(
    '/assignments/:id/files/upload',
    requireAuth,
    requireRole(['STUDENT', 'ADMIN']),
    express.raw({ type: '*/*', limit: MAX_UPLOAD_SIZE_BYTES + 1024 }),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const asg = db.assignments.find(a => a.id === req.params.id);
      if (!asg || asg.deletedAt) {
        res.status(404).json({ error: 'Không tìm thấy bài tập.' });
        return;
      }
      if (asg.status !== 'published') {
        res.status(400).json({ error: 'Bài tập hiện đã đóng hoặc chưa mở nhận bài.' });
        return;
      }

      const studentId = user.studentId || (user.role === 'ADMIN' ? 'admin-upload' : 'stu-01');
      if (user.role === 'STUDENT') {
        const enrolled = db.class_enrollments.find(
          e => e.classId === asg.classId && e.studentId === studentId && e.status === 'active'
        );
        if (!enrolled) {
          res.status(403).json({ error: 'Bạn không thuộc lớp được giao bài tập này.' });
          return;
        }
      }

      const rawNameHeader = String(req.headers['x-file-name'] || '');
      let decodedName = rawNameHeader;
      try {
        decodedName = decodeURIComponent(rawNameHeader);
      } catch {
        // leave as raw if not URI-encoded
      }
      const originalName = sanitizeDisplayFileName(decodedName);
      const claimedMime = String(req.headers['x-file-mime'] || req.headers['content-type'] || '');

      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length === 0) {
        res.status(400).json({ error: 'Tệp tải lên đang rỗng hoặc không đọc được dữ liệu.' });
        return;
      }
      if (buf.length > MAX_UPLOAD_SIZE_BYTES) {
        res.status(413).json({
          error: `Dung lượng tệp vượt quá giới hạn tối đa ${Math.round(MAX_UPLOAD_SIZE_BYTES / (1024 * 1024))} MB.`
        });
        return;
      }

      const extCheck = validateExtensionAndMime(originalName, claimedMime);
      if (!extCheck.ok) {
        res.status(400).json({ error: extCheck.error });
        return;
      }

      const magicCheck = verifyFileMagicBytes(buf, extCheck.ext);
      if (!magicCheck.ok) {
        res.status(400).json({ error: magicCheck.error });
        return;
      }

      try {
        const saved = saveStagedSubmissionFile({
          assignmentId: asg.id,
          studentId,
          originalName,
          ext: extCheck.ext,
          buffer: buf
        });

        const staged: StagedSubmissionFile = {
          id: saved.fileId,
          fileName: originalName,
          originalName,
          extension: extCheck.ext,
          storagePath: saved.storagePath,
          fileSizeBytes: buf.length,
          mimeType: extCheck.canonicalMime,
          assignmentId: asg.id,
          studentId,
          uploadedAt: new Date().toISOString()
        };

        if (!Array.isArray(db.staged_submission_files)) {
          db.staged_submission_files = [];
        }
        db.staged_submission_files.unshift(staged);
        saveAssignmentsDb(db);

        res.status(201).json({
          file: {
            id: staged.id,
            fileName: staged.fileName,
            originalName: staged.originalName,
            extension: staged.extension,
            fileSizeBytes: staged.fileSizeBytes,
            mimeType: staged.mimeType,
            assignmentId: staged.assignmentId,
            studentId: staged.studentId,
            uploadedAt: staged.uploadedAt
          }
        });
      } catch (err) {
        console.error('[Upload] Failed saving staged file:', err);
        res.status(500).json({ error: 'Không thể lưu tệp lên máy chủ. Vui lòng thử lại.' });
      }
    }
  );

  // Remove a staged file before submitting (strict owner check)
  router.delete(
    '/assignments/:id/files/staged/:fileId',
    requireAuth,
    requireRole(['STUDENT', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      if (!Array.isArray(db.staged_submission_files)) {
        res.json({ ok: true });
        return;
      }
      const idx = db.staged_submission_files.findIndex(
        f => f.id === req.params.fileId && f.assignmentId === req.params.id
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Không tìm thấy tệp tạm.' });
        return;
      }
      const target = db.staged_submission_files[idx];
      const studentId = user.studentId || 'stu-01';
      if (user.role === 'STUDENT' && target.studentId !== studentId) {
        res.status(403).json({ error: 'Bạn không có quyền xóa tệp của học sinh khác.' });
        return;
      }
      deleteStagedFileIfPresent(target.storagePath);
      db.staged_submission_files.splice(idx, 1);
      saveAssignmentsDb(db);
      res.json({ ok: true });
    }
  );

  // Shared RBAC & disk locator for a real submission file
  const authorizeAndLocateSubmissionFile = (
    req: AuthedRequest,
    res: Response
  ): { fileRec: SubmissionFile; absPath: string } | null => {
    const user = req.authUser!;
    const db = loadAssignmentsDb();
    const asg = db.assignments.find(a => a.id === req.params.id);
    if (!asg) {
      res.status(404).json({ error: 'Không tìm thấy bài tập.', code: 'ASSIGNMENT_NOT_FOUND' });
      return null;
    }

    const sub = db.submissions.find(
      s => s.id === req.params.submissionId && s.assignmentId === asg.id
    );
    if (!sub) {
      res.status(404).json({ error: 'Không tìm thấy bài nộp.', code: 'SUBMISSION_NOT_FOUND' });
      return null;
    }

    // Strict server-side authorization
    if (user.role === 'STUDENT') {
      const myStudentId = user.studentId || 'stu-01';
      if (sub.studentId !== myStudentId) {
        res.status(403).json({ error: 'Học sinh chỉ được phép truy cập tệp trong bài nộp của chính mình.' });
        return null;
      }
    } else if (user.role === 'PARENT') {
      const linked = new Set(user.linkedStudentIds || []);
      if (!linked.has(sub.studentId)) {
        res.status(403).json({ error: 'Phụ huynh chỉ được truy cập bài nộp của con mình.' });
        return null;
      }
    } else if (user.role === 'TEACHER') {
      if (!canUserAccessAssignment(user, asg)) {
        res.status(403).json({ error: 'Giáo viên không có quyền xem tệp của lớp hoặc bài tập này.' });
        return null;
      }
    } else if (user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Bạn không có quyền truy cập tệp đính kèm này.' });
      return null;
    }

    const fileRec = db.submission_files.find(
      f => f.id === req.params.fileId && f.submissionId === sub.id
    );
    if (!fileRec) {
      res.status(404).json({ error: 'Tệp không còn khả dụng', code: 'FILE_NOT_FOUND' });
      return null;
    }

    const absPath = resolveSubmissionFileAbsolutePath(fileRec);
    if (!absPath || !fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
      res.status(404).json({ error: 'Tệp không còn khả dụng', code: 'FILE_UNAVAILABLE' });
      return null;
    }

    return { fileRec, absPath };
  };

  // Shared secure handler for preview & download of a real submission file
  const serveSubmissionFile = (
    req: AuthedRequest,
    res: Response,
    mode: 'preview' | 'download'
  ): void => {
    const located = authorizeAndLocateSubmissionFile(req, res);
    if (!located) return;
    const { fileRec, absPath } = located;

    const stat = fs.statSync(absPath);
    const displayName = sanitizeDisplayFileName(fileRec.originalName || fileRec.fileName);
    const ext = (fileRec.extension || '').toLowerCase();
    const canonicalMime =
      CANONICAL_MIME_BY_EXT[ext] || fileRec.mimeType || 'application/octet-stream';
    const isSafeInline =
      mode === 'preview' &&
      (canonicalMime === 'application/pdf' ||
        canonicalMime === 'image/jpeg' ||
        canonicalMime === 'image/png' ||
        canonicalMime === 'image/webp' ||
        canonicalMime === 'video/mp4');

    res.setHeader('Content-Type', canonicalMime);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader(
      'Content-Disposition',
      buildContentDisposition(isSafeInline ? 'inline' : 'attachment', displayName)
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Original-Filename', encodeURIComponent(displayName));

    const stream = fs.createReadStream(absPath);
    stream.on('error', err => {
      console.error('[FileServe] Stream error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Lỗi khi đọc dữ liệu tệp.' });
      } else {
        res.end();
      }
    });
    stream.pipe(res);
  };

  router.get(
    '/assignments/:id/submissions/:submissionId/files/:fileId/download',
    requireAuth,
    (req: AuthedRequest, res: Response) => serveSubmissionFile(req, res, 'download')
  );

  router.get(
    '/assignments/:id/submissions/:submissionId/files/:fileId/preview',
    requireAuth,
    (req: AuthedRequest, res: Response) => serveSubmissionFile(req, res, 'preview')
  );

  // Render PDF pages to PNG images (or extract DOCX paragraphs) for reliable cross-browser/iframe preview
  router.get(
    '/assignments/:id/submissions/:submissionId/files/:fileId/preview-pages',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const located = authorizeAndLocateSubmissionFile(req, res);
      if (!located) return;
      const { fileRec, absPath } = located;
      const ext = (fileRec.extension || '').toLowerCase();
      const mime = (CANONICAL_MIME_BY_EXT[ext] || fileRec.mimeType || '').toLowerCase();

      try {
        if (ext === '.pdf' || mime === 'application/pdf') {
          const { pages, truncated } = renderPdfToPngBuffers(absPath);
          res.setHeader('Cache-Control', 'private, no-store');
          res.json({
            type: 'pdf_images',
            pageCount: pages.length,
            truncated,
            pages: pages.map(buf => `data:image/png;base64,${buf.toString('base64')}`),
          });
          return;
        }

        if (
          ext === '.docx' ||
          mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ) {
          const buf = fs.readFileSync(absPath);
          const paragraphs = await extractDocxParagraphs(buf);
          res.setHeader('Cache-Control', 'private, no-store');
          res.json({
            type: 'docx_text',
            paragraphs,
          });
          return;
        }

        res.status(400).json({
          error: 'Định dạng tệp này không cần chuyển đổi trang xem trước.',
          code: 'UNSUPPORTED_PREVIEW_PAGES',
        });
      } catch (err) {
        console.error('[FilePreviewPages] Error rendering preview:', err);
        res.status(500).json({
          error: 'Không thể kết xuất nội dung xem trước cho tệp này. Vui lòng tải tệp về để xem.',
        });
      }
    }
  );

  const resolveTrustedOrigin = (req: Request): string => {
    const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      return envUrl;
    }
    const rawHost = (req.get('host') || '').trim();
    if (/^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost)) {
      const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const proto = forwardedProto === 'https' || req.protocol === 'https' ? 'https' : 'http';
      return `${proto}://${rawHost}`;
    }
    return '';
  };

  const collectSubmissionFilesWithLegacy = (
    db: ReturnType<typeof loadAssignmentsDb>,
    sub: Submission,
    assignmentId: string
  ): SubmissionFile[] => {
    const matched = db.submission_files
      .filter(f => f.submissionId === sub.id)
      .map(f => decorateSubmissionFile(f, assignmentId));
    if (matched.length > 0) return matched;
    if (sub.attachmentName) {
      return [
        {
          id: `legacy-${sub.id}`,
          submissionId: sub.id,
          assignmentId,
          studentId: sub.studentId,
          fileName: sub.attachmentName,
          originalName: sub.attachmentName,
          fileSizeBytes: 0,
          mimeType: 'application/octet-stream',
          url: '',
          available: false,
          uploadedAt: sub.submittedAt
        }
      ];
    }
    return [];
  };

  // Export single student submission as Word (.docx)
  router.get(
    '/assignments/:id/submissions/:submissionId/export-word',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    async (req: AuthedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        const db = loadAssignmentsDb();
        const asg = db.assignments.find(a => a.id === req.params.id);
        if (!asg) {
          res.status(404).json({ error: 'Không tìm thấy bài tập.' });
          return;
        }
        if (!canUserAccessAssignment(user, asg)) {
          res.status(403).json({ error: 'Bạn không có quyền xuất bài làm của lớp này.' });
          return;
        }
        const sub = db.submissions.find(
          s => s.id === req.params.submissionId && s.assignmentId === asg.id
        );
        if (!sub) {
          res.status(404).json({ error: 'Không tìm thấy bài nộp học sinh.' });
          return;
        }

        const files = collectSubmissionFilesWithLegacy(db, sub, asg.id);
        const baseOrigin = resolveTrustedOrigin(req);
        const { buffer, fileName } = await generateSingleSubmissionWordBuffer({
          assignment: asg,
          submission: sub,
          files,
          baseOrigin
        });

        res.setHeader('Content-Type', WORD_MIME);
        res.setHeader('Content-Length', String(buffer.length));
        res.setHeader('Content-Disposition', buildContentDisposition('attachment', fileName));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Original-Filename', encodeURIComponent(fileName));
        res.send(buffer);
      } catch (err) {
        console.error('[ExportWord] Single export error:', err);
        res.status(500).json({
          error: 'Không thể tạo tài liệu Word cho bài làm này. Vui lòng thử lại.'
        });
      }
    }
  );

  // Bulk export all submissions as a single combined Word (.docx) OR ZIP of individual .docx files
  router.get(
    '/assignments/:id/export-all-word',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    async (req: AuthedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        const db = loadAssignmentsDb();
        const asg = db.assignments.find(a => a.id === req.params.id);
        if (!asg) {
          res.status(404).json({ error: 'Không tìm thấy bài tập.' });
          return;
        }
        if (!canUserAccessAssignment(user, asg)) {
          res.status(403).json({ error: 'Bạn không có quyền xuất bài làm của lớp này.' });
          return;
        }

        const mode = req.query.mode === 'zip' ? 'zip' : 'combined';
        const submissions = db.submissions
          .filter(s => s.assignmentId === asg.id)
          .sort((a, b) => {
            const cmp = a.studentName.localeCompare(b.studentName, 'vi');
            if (cmp !== 0) return cmp;
            return (a.attemptNumber || 1) - (b.attemptNumber || 1);
          });

        if (submissions.length === 0) {
          res.status(400).json({ error: 'Chưa có bài nộp nào để xuất file Word.' });
          return;
        }

        const allFiles: SubmissionFile[] = [];
        for (const sub of submissions) {
          allFiles.push(...collectSubmissionFilesWithLegacy(db, sub, asg.id));
        }
        const baseOrigin = resolveTrustedOrigin(req);

        if (mode === 'zip') {
          const { buffer, fileName } = await generateAllSubmissionsZipBuffer({
            assignment: asg,
            submissions,
            allFiles,
            baseOrigin
          });
          res.setHeader('Content-Type', ZIP_MIME);
          res.setHeader('Content-Length', String(buffer.length));
          res.setHeader('Content-Disposition', buildContentDisposition('attachment', fileName));
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'private, no-store');
          res.setHeader('X-Original-Filename', encodeURIComponent(fileName));
          res.send(buffer);
          return;
        }

        const { buffer, fileName } = await generateAllSubmissionsCombinedWordBuffer({
          assignment: asg,
          submissions,
          allFiles,
          baseOrigin
        });
        res.setHeader('Content-Type', WORD_MIME);
        res.setHeader('Content-Length', String(buffer.length));
        res.setHeader('Content-Disposition', buildContentDisposition('attachment', fileName));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Original-Filename', encodeURIComponent(fileName));
        res.send(buffer);
      } catch (err) {
        console.error('[ExportWord] Bulk export error:', err);
        res.status(500).json({
          error: 'Không thể xuất toàn bộ bài làm. Vui lòng thử lại.'
        });
      }
    }
  );

  // Student submit / resubmit endpoint respecting business policies, individual extensions, & REAL uploaded files
  router.post(
    '/assignments/:id/submit',
    requireAuth,
    requireRole(['STUDENT', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const asgIdx = db.assignments.findIndex(a => a.id === req.params.id);
      if (asgIdx === -1) {
        res.status(404).json({ error: 'Không tìm thấy bài tập.' });
        return;
      }

      const asg = db.assignments[asgIdx];
      if (asg.status !== 'published' || asg.deletedAt) {
        res.status(400).json({ error: 'Bài tập hiện đã đóng hoặc chưa mở nhận bài.' });
        return;
      }

      const studentId = user.studentId || 'stu-01';
      const stu = db.class_enrollments.find(
        e => e.classId === asg.classId && e.studentId === studentId
      );
      if (!stu && user.role === 'STUDENT') {
        res.status(403).json({ error: 'Bạn không thuộc lớp được giao bài tập này.' });
        return;
      }

      const { content = '', uploadedFileIds = [] } = (req.body || {}) as {
        content?: string;
        uploadedFileIds?: string[];
      };

      const fileIds = Array.isArray(uploadedFileIds)
        ? Array.from(new Set(uploadedFileIds.map(String).filter(Boolean)))
        : [];
      if (fileIds.length > MAX_FILES_PER_SUBMISSION) {
        res.status(400).json({
          error: `Chỉ được đính kèm tối đa ${MAX_FILES_PER_SUBMISSION} tệp cho mỗi lần nộp.`
        });
        return;
      }

      if (!content.trim() && fileIds.length === 0) {
        res.status(400).json({
          error: 'Vui lòng nhập nội dung bài làm hoặc đính kèm ít nhất một tệp hợp lệ trước khi gửi.'
        });
        return;
      }

      // Verify all referenced staged files exist and belong to this student & assignment
      const stagedList = Array.isArray(db.staged_submission_files)
        ? db.staged_submission_files
        : [];
      const stagedToPromote: StagedSubmissionFile[] = [];
      for (const fid of fileIds) {
        const rec = stagedList.find(f => f.id === fid && f.assignmentId === asg.id);
        if (!rec) {
          res.status(400).json({
            error: 'Một trong các tệp đính kèm chưa được tải lên thành công hoặc đã hết hạn. Vui lòng chọn tệp lại.'
          });
          return;
        }
        if (user.role === 'STUDENT' && rec.studentId !== studentId) {
          res.status(403).json({ error: 'Bạn không có quyền sử dụng tệp đính kèm của học sinh khác.' });
          return;
        }
        stagedToPromote.push(rec);
      }

      const prevAttempts = db.submissions.filter(
        s => s.assignmentId === asg.id && s.studentId === studentId
      );
      const hasUnavailableLegacyFile = prevAttempts.some(prev => {
        const filesForPrev = db.submission_files.filter(f => f.submissionId === prev.id);
        return filesForPrev.some(f => !decorateSubmissionFile(f, asg.id).available);
      });

      if (prevAttempts.length > 0 && asg.allowResubmission === false && !hasUnavailableLegacyFile) {
        res.status(400).json({ error: 'Bài tập này không cho phép nộp lại.' });
        return;
      }
      const maxAtt = asg.maxAttempts || 3;
      if (prevAttempts.length >= maxAtt && !hasUnavailableLegacyFile) {
        res.status(400).json({ error: `Bạn đã dùng hết ${maxAtt} lần nộp cho bài tập này.` });
        return;
      }

      // Check individual extension vs class due date
      const individualExt = db.assignment_extensions
        .filter(e => e.assignmentId === asg.id && e.scope === 'individual' && e.studentId === studentId)
        .sort((a, b) => new Date(b.grantedAt).getTime() - new Date(a.grantedAt).getTime())[0];
      const effectiveDueMs = new Date(individualExt ? individualExt.newDueDate : asg.dueDate).getTime();
      const nowMs = Date.now();
      const isLate = !Number.isNaN(effectiveDueMs) && nowMs > effectiveDueMs;

      if (isLate && asg.allowLateSubmission === false && !hasUnavailableLegacyFile) {
        res.status(400).json({ error: 'Đã quá hạn nộp và bài tập này không cho phép nộp muộn.' });
        return;
      }

      const subId = `sub-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
      const uploadedAt = new Date(nowMs).toISOString();

      // Promote staged files atomically BEFORE finalizing submission record
      const promotedFiles: SubmissionFile[] = [];
      try {
        for (const sf of stagedToPromote) {
          const promoted = promoteStagedFileToSubmission({
            stagedRelativePath: sf.storagePath,
            assignmentId: asg.id,
            studentId,
            submissionId: subId,
            fileId: sf.id,
            ext: sf.extension
          });
          const baseApi = `/api/assignments/${encodeURIComponent(asg.id)}/submissions/${encodeURIComponent(
            subId
          )}/files/${encodeURIComponent(sf.id)}`;
          promotedFiles.push({
            id: sf.id,
            submissionId: subId,
            assignmentId: asg.id,
            studentId,
            fileName: sf.originalName,
            originalName: sf.originalName,
            extension: sf.extension,
            storagePath: promoted.storagePath,
            fileSizeBytes: promoted.fileSizeBytes,
            mimeType: sf.mimeType,
            url: `${baseApi}/download`,
            downloadUrl: `${baseApi}/download`,
            previewUrl: `${baseApi}/preview`,
            available: true,
            uploadedAt
          });
        }
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error
              ? err.message
              : 'Không thể hoàn tất lưu tệp đính kèm. Vui lòng thử nộp lại.'
        });
        return;
      }

      const attemptNumber = prevAttempts.length + 1;
      // Clear previous effective flags if rule is latest
      if (asg.effectiveSubmissionRule !== 'highest') {
        db.submissions.forEach(s => {
          if (s.assignmentId === asg.id && s.studentId === studentId) {
            s.isEffective = false;
          }
        });
      }

      const newSub: Submission = {
        id: subId,
        assignmentId: asg.id,
        studentId,
        studentName: stu?.studentName || user.name,
        studentCode: stu?.studentCode || 'HS-0001',
        attemptNumber,
        isEffective: true,
        submittedAt: uploadedAt,
        content: content.trim(),
        attachmentName: promotedFiles[0]?.originalName || undefined,
        status: isLate ? 'late' : 'submitted'
      };

      db.submissions.unshift(newSub);
      for (const pf of promotedFiles) {
        db.submission_files.unshift(pf);
      }
      if (promotedFiles.length > 0 && Array.isArray(db.staged_submission_files)) {
        const promotedIds = new Set(promotedFiles.map(f => f.id));
        db.staged_submission_files = db.staged_submission_files.filter(
          sf => !promotedIds.has(sf.id)
        );
      }

      pushEvent(db, {
        assignmentId: asg.id,
        type: attemptNumber > 1 ? 'resubmitted' : 'submitted',
        actorId: studentId,
        actorName: newSub.studentName,
        actorRole: 'STUDENT',
        details: `${newSub.studentName} ${attemptNumber > 1 ? `nộp lại (lần ${attemptNumber})` : 'nộp bài'}${
          promotedFiles.length > 0 ? ` kèm ${promotedFiles.length} tệp` : ''
        }${isLate ? ' (nộp muộn)' : ''}`
      });

      db.assignments[asgIdx] = recalculateAssignmentSummary(asg, db);
      saveAssignmentsDb(db);
      res.status(201).json({
        submission: newSub,
        files: promotedFiles.map(f => decorateSubmissionFile(f, asg.id))
      });
    }
  );

  // Record export audit event
  router.post(
    '/assignments/:id/exported',
    requireAuth,
    requireRole(['TEACHER', 'ADMIN']),
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadAssignmentsDb();
      const asg = db.assignments.find(a => a.id === req.params.id);
      if (!asg || !canUserAccessAssignment(user, asg)) {
        res.status(403).json({ error: 'Không có quyền.' });
        return;
      }
      pushEvent(db, {
        assignmentId: asg.id,
        type: 'exported',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: `Xuất báo cáo CSV tiến độ & điểm số bài tập "${asg.title}"`
      });
      saveAssignmentsDb(db);
      res.json({ ok: true });
    }
  );

  return router;
}
