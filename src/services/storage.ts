import {
  User,
  ClassRoom,
  Student,
  AttendanceRecord,
  ScheduleItem,
  Assignment,
  Submission,
  Question,
  Quiz,
  LearningResource,
  GradeRecord,
  BehaviorLog,
  StudentReward,
  SystemAlert,
  ClassroomAnnouncement,
  NotificationItem,
  AuditLogItem,
  ParentChatMessage,
  School,
  AcademicYear,
  LessonTopic,
  QuestionType
} from '../types';
import {
  ALL_SEED_USERS,
  SEED_CLASSES,
  SEED_STUDENTS,
  SEED_SCHEDULE,
  SEED_ATTENDANCE,
  SEED_ASSIGNMENTS,
  SEED_SUBMISSIONS,
  SEED_QUESTIONS,
  SEED_QUIZZES,
  SEED_RESOURCES,
  SEED_GRADES,
  SEED_BEHAVIOR,
  SEED_REWARDS,
  SEED_ALERTS,
  SEED_ANNOUNCEMENTS,
  SEED_NOTIFICATIONS,
  SEED_AUDIT_LOGS,
  SEED_PARENT_MESSAGES,
  SEED_SCHOOL,
  SEED_ACADEMIC_YEARS,
  SEED_LESSON_TOPICS
} from '../data/seedData';

const STORAGE_KEYS = {
  CURRENT_USER: 'sc_current_user',
  USERS: 'sc_users',
  SCHOOL: 'sc_school',
  ACADEMIC_YEARS: 'sc_academic_years',
  CLASSES: 'sc_classes',
  STUDENTS: 'sc_students',
  SCHEDULE: 'sc_schedule',
  ATTENDANCE: 'sc_attendance',
  ASSIGNMENTS: 'sc_assignments',
  SUBMISSIONS: 'sc_submissions',
  QUESTIONS: 'sc_questions',
  QUIZZES: 'sc_quizzes',
  RESOURCES: 'sc_resources',
  GRADES: 'sc_grades',
  BEHAVIOR: 'sc_behavior',
  REWARDS: 'sc_rewards',
  ALERTS: 'sc_alerts',
  ANNOUNCEMENTS: 'sc_announcements',
  NOTIFICATIONS: 'sc_notifications',
  AUDIT_LOGS: 'sc_audit_logs',
  PARENT_MESSAGES: 'sc_parent_messages',
  SUBJECTS: 'sc_subjects',
  LESSON_TOPICS: 'sc_lesson_topics'
};

// Objective vs Essay Question classification
export function isObjectiveQuestion(type: QuestionType): boolean {
  return [
    'single_choice',
    'multiple_choice',
    'true_false',
    'matching',
    'ordering',
    'fill_blank',
    'short_answer'
  ].includes(type);
}

export function isEssayQuestion(type: QuestionType): boolean {
  return ['essay', 'passage'].includes(type);
}

export function isQuestionEligible(q: Question): boolean {
  if (!q || !q.prompt || !q.prompt.trim()) return false;
  // If multiple choice, must have valid options
  if (['single_choice', 'multiple_choice', 'true_false', 'ordering'].includes(q.type)) {
    if (!q.options || q.options.length < 2) return false;
  }
  // Must have an answer specified
  if (q.correctAnswer === undefined || q.correctAnswer === null || q.correctAnswer === '') {
    // If essay without answer, check if explanation or guidelines exist
    if (isEssayQuestion(q.type) && !q.explanation) return false;
    if (isObjectiveQuestion(q.type)) return false;
  }
  return true;
}

export const DEFAULT_SUBJECTS = [
  'Toán học',
  'Ngữ văn',
  'Tiếng Anh',
  'KHTN',
  'Lịch sử & Địa lý',
  'Tin học',
  'GDCD',
  'Vật lý',
  'Hóa học',
  'Sinh học'
];

export function normalizeAnswerIndices(ans: string | string[] | number | undefined): number[] {
  if (ans === undefined || ans === null) return [];
  const rawList: string[] = Array.isArray(ans) ? ans.map(String) : String(ans).split(/[,\s;/]+/);
  const result = new Set<number>();
  for (const item of rawList) {
    const trimmed = item.trim().toUpperCase();
    if (!trimmed) continue;
    // Check if letter A-Z
    const letterCode = trimmed.charCodeAt(0) - 65;
    if (letterCode >= 0 && letterCode < 26) {
      result.add(letterCode);
    } else {
      // Check numeric
      const num = parseInt(trimmed, 10);
      if (!isNaN(num)) {
        result.add(num);
      }
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export function checkAnswerCorrectness(userAns: string | string[] | undefined, correctAns: string | string[] | undefined): boolean {
  const userIndices = normalizeAnswerIndices(userAns);
  const correctIndices = normalizeAnswerIndices(correctAns);
  if (userIndices.length === 0 || correctIndices.length === 0) return false;
  if (userIndices.length !== correctIndices.length) return false;
  return userIndices.every((idx, i) => idx === correctIndices[i]);
}

export function isOptionCorrect(optIdx: number, correctAnswer: string | string[] | undefined): boolean {
  if (correctAnswer === undefined || correctAnswer === null) return false;
  const targetIndices = normalizeAnswerIndices(correctAnswer);
  return targetIndices.includes(optIdx);
}

export function normalizePromptKey(prompt: string): string {
  if (!prompt) return '';
  return prompt
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

export function deduplicateQuestionList(list: Question[]): Question[] {
  if (!Array.isArray(list)) return [];
  const map = new Map<string, Question>();
  for (const q of list) {
    if (!q || !q.prompt) continue;
    const key = normalizePromptKey(q.prompt);
    if (!key) continue;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, q);
    } else {
      // Keep the more complete record
      const existingScore = (existing.explanation ? 2 : 0) + (existing.options?.length || 0) + (existing.passageText ? 2 : 0);
      const newScore = (q.explanation ? 2 : 0) + (q.options?.length || 0) + (q.passageText ? 2 : 0);
      if (newScore > existingScore) {
        map.set(key, q);
      }
    }
  }
  return Array.from(map.values());
}

export const initializeStorage = (): void => {
  if (typeof window === 'undefined') return;

  if (!localStorage.getItem(STORAGE_KEYS.USERS)) {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(ALL_SEED_USERS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.CURRENT_USER)) {
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(ALL_SEED_USERS[1])); // Default to Teacher
  }
  if (!localStorage.getItem(STORAGE_KEYS.SCHOOL)) {
    localStorage.setItem(STORAGE_KEYS.SCHOOL, JSON.stringify(SEED_SCHOOL));
  }
  if (!localStorage.getItem(STORAGE_KEYS.ACADEMIC_YEARS)) {
    localStorage.setItem(STORAGE_KEYS.ACADEMIC_YEARS, JSON.stringify(SEED_ACADEMIC_YEARS));
  }
  const rawClasses = localStorage.getItem(STORAGE_KEYS.CLASSES);
  if (!rawClasses || JSON.parse(rawClasses).length < 4) {
    localStorage.setItem(STORAGE_KEYS.CLASSES, JSON.stringify(SEED_CLASSES));
  }
  const rawStudents = localStorage.getItem(STORAGE_KEYS.STUDENTS);
  if (!rawStudents || JSON.parse(rawStudents).length < 84) {
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(SEED_STUDENTS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.SCHEDULE)) {
    localStorage.setItem(STORAGE_KEYS.SCHEDULE, JSON.stringify(SEED_SCHEDULE));
  }
  if (!localStorage.getItem(STORAGE_KEYS.ATTENDANCE)) {
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(SEED_ATTENDANCE));
  }
  if (!localStorage.getItem(STORAGE_KEYS.ASSIGNMENTS)) {
    localStorage.setItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify(SEED_ASSIGNMENTS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.SUBMISSIONS)) {
    localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify(SEED_SUBMISSIONS));
  }
  const rawQuestions = localStorage.getItem(STORAGE_KEYS.QUESTIONS);
  if (!rawQuestions) {
    localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(deduplicateQuestionList(SEED_QUESTIONS)));
  } else {
    try {
      const parsed = JSON.parse(rawQuestions);
      const deduped = deduplicateQuestionList(parsed);
      if (deduped.length !== parsed.length) {
        localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(deduped));
      }
    } catch {
      localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(deduplicateQuestionList(SEED_QUESTIONS)));
    }
  }
  if (!localStorage.getItem(STORAGE_KEYS.QUIZZES)) {
    localStorage.setItem(STORAGE_KEYS.QUIZZES, JSON.stringify(SEED_QUIZZES));
  }
  if (!localStorage.getItem(STORAGE_KEYS.RESOURCES)) {
    localStorage.setItem(STORAGE_KEYS.RESOURCES, JSON.stringify(SEED_RESOURCES));
  }
  if (!localStorage.getItem(STORAGE_KEYS.GRADES)) {
    localStorage.setItem(STORAGE_KEYS.GRADES, JSON.stringify(SEED_GRADES));
  }
  if (!localStorage.getItem(STORAGE_KEYS.BEHAVIOR)) {
    localStorage.setItem(STORAGE_KEYS.BEHAVIOR, JSON.stringify(SEED_BEHAVIOR));
  }
  if (!localStorage.getItem(STORAGE_KEYS.REWARDS)) {
    localStorage.setItem(STORAGE_KEYS.REWARDS, JSON.stringify(SEED_REWARDS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.ALERTS)) {
    localStorage.setItem(STORAGE_KEYS.ALERTS, JSON.stringify(SEED_ALERTS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.ANNOUNCEMENTS)) {
    localStorage.setItem(STORAGE_KEYS.ANNOUNCEMENTS, JSON.stringify(SEED_ANNOUNCEMENTS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS)) {
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(SEED_NOTIFICATIONS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS)) {
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(SEED_AUDIT_LOGS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.PARENT_MESSAGES)) {
    localStorage.setItem(STORAGE_KEYS.PARENT_MESSAGES, JSON.stringify(SEED_PARENT_MESSAGES));
  }
  if (!localStorage.getItem(STORAGE_KEYS.SUBJECTS)) {
    localStorage.setItem(STORAGE_KEYS.SUBJECTS, JSON.stringify(DEFAULT_SUBJECTS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.LESSON_TOPICS)) {
    localStorage.setItem(STORAGE_KEYS.LESSON_TOPICS, JSON.stringify(SEED_LESSON_TOPICS));
  }

  // Non-destructive backfill for newly added default subject topics & questions (e.g. Vật lý, KHTN, Tiếng Anh...)
  const MULTI_SUBJECT_SEED_VERSION = '2026-11-multi-subject-topics-v1';
  if (localStorage.getItem('sc_seed_version') !== MULTI_SUBJECT_SEED_VERSION) {
    try {
      const existingTopics: LessonTopic[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.LESSON_TOPICS) || '[]');
      const existingTopicIds = new Set(existingTopics.map(t => t.id));
      const missingTopics = SEED_LESSON_TOPICS.filter(t => !existingTopicIds.has(t.id));
      if (missingTopics.length > 0) {
        localStorage.setItem(
          STORAGE_KEYS.LESSON_TOPICS,
          JSON.stringify([...existingTopics, ...missingTopics])
        );
      }

      const existingQuestions: Question[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTIONS) || '[]');
      const existingQuestionIds = new Set(existingQuestions.map(q => q.id));
      const missingQuestions = SEED_QUESTIONS.filter(q => !existingQuestionIds.has(q.id));
      if (missingQuestions.length > 0) {
        localStorage.setItem(
          STORAGE_KEYS.QUESTIONS,
          JSON.stringify(deduplicateQuestionList([...existingQuestions, ...missingQuestions]))
        );
      }

      const existingSubjects: string[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.SUBJECTS) || '[]');
      const mergedSubjects = Array.from(new Set([...DEFAULT_SUBJECTS, ...(Array.isArray(existingSubjects) ? existingSubjects : [])]));
      localStorage.setItem(STORAGE_KEYS.SUBJECTS, JSON.stringify(mergedSubjects));

      localStorage.setItem('sc_seed_version', MULTI_SUBJECT_SEED_VERSION);
    } catch {
      localStorage.setItem('sc_seed_version', MULTI_SUBJECT_SEED_VERSION);
    }
  }

  // Non-destructive backfill for rich assignment & submission states (2026-11)
  const ASSIGNMENT_SEED_VERSION = '2026-11-assignments-v2';
  if (localStorage.getItem('sc_assignments_seed_version') !== ASSIGNMENT_SEED_VERSION) {
    try {
      const existingAssignments: Assignment[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.ASSIGNMENTS) || '[]');
      const seedAsgMap = new Map(SEED_ASSIGNMENTS.map(a => [a.id, a]));
      const updatedExisting = existingAssignments.map(asg => {
        const seedMatch = seedAsgMap.get(asg.id);
        // Only refresh untouched legacy 2026-04 placeholder dates on default seed IDs
        if (seedMatch && asg.dueDate && asg.dueDate.startsWith('2026-04-')) {
          return { ...seedMatch, ...asg, dueDate: seedMatch.dueDate, createdAt: seedMatch.createdAt, activityType: asg.activityType || seedMatch.activityType };
        }
        return asg;
      });
      const existingIds = new Set(updatedExisting.map(a => a.id));
      const missingAssignments = SEED_ASSIGNMENTS.filter(a => !existingIds.has(a.id));
      localStorage.setItem(
        STORAGE_KEYS.ASSIGNMENTS,
        JSON.stringify([...updatedExisting, ...missingAssignments])
      );

      const existingSubs: Submission[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.SUBMISSIONS) || '[]');
      const existingSubIds = new Set(existingSubs.map(s => s.id));
      const missingSubs = SEED_SUBMISSIONS.filter(s => !existingSubIds.has(s.id));
      if (missingSubs.length > 0) {
        localStorage.setItem(
          STORAGE_KEYS.SUBMISSIONS,
          JSON.stringify([...existingSubs, ...missingSubs])
        );
      }

      localStorage.setItem('sc_assignments_seed_version', ASSIGNMENT_SEED_VERSION);
    } catch {
      localStorage.setItem('sc_assignments_seed_version', ASSIGNMENT_SEED_VERSION);
    }
  }
};

// Generic storage helpers
export function getItem<T>(key: keyof typeof STORAGE_KEYS, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS[key]);
    return raw ? JSON.parse(raw) : defaultValue;
  } catch (e) {
    console.error(`Error reading ${key} from storage:`, e);
    return defaultValue;
  }
}

export function setItem<T>(key: keyof typeof STORAGE_KEYS, value: T): void {
  try {
    localStorage.setItem(STORAGE_KEYS[key], JSON.stringify(value));
    // Dispatch custom event for cross-component sync
    window.dispatchEvent(new CustomEvent('smartclass_storage_update', { detail: { key } }));
  } catch (e) {
    console.error(`Error saving ${key} to storage:`, e);
  }
}

export const StorageService = {
  // Current user
  getCurrentUser: (): User => getItem<User>('CURRENT_USER', ALL_SEED_USERS[1]),
  setCurrentUser: (u: User) => setItem('CURRENT_USER', u),
  getUsers: (): User[] => getItem<User[]>('USERS', ALL_SEED_USERS),
  setUsers: (users: User[]) => setItem('USERS', users),

  // Classes
  getClasses: (): ClassRoom[] => {
    const list = getItem<ClassRoom[]>('CLASSES', SEED_CLASSES);
    const students = getItem<Student[]>('STUDENTS', SEED_STUDENTS);
    return list.map(cls => {
      const matchCount = students.filter(s => s.classId === cls.id).length;
      return {
        ...cls,
        studentCount: matchCount > 0 ? matchCount : (cls.studentCount || 0)
      };
    });
  },
  setClasses: (cls: ClassRoom[]) => setItem('CLASSES', cls),

  // Students
  getStudents: (): Student[] => getItem<Student[]>('STUDENTS', SEED_STUDENTS),
  setStudents: (stus: Student[]) => setItem('STUDENTS', stus),

  // Attendance
  getAttendance: (): AttendanceRecord[] => getItem<AttendanceRecord[]>('ATTENDANCE', SEED_ATTENDANCE),
  setAttendance: (records: AttendanceRecord[]) => setItem('ATTENDANCE', records),

  // Schedule
  getSchedule: (): ScheduleItem[] => getItem<ScheduleItem[]>('SCHEDULE', SEED_SCHEDULE),
  setSchedule: (sch: ScheduleItem[]) => setItem('SCHEDULE', sch),

  // Assignments
  getAssignments: (): Assignment[] => getItem<Assignment[]>('ASSIGNMENTS', SEED_ASSIGNMENTS),
  setAssignments: (asgs: Assignment[]) => setItem('ASSIGNMENTS', asgs),

  // Submissions
  getSubmissions: (): Submission[] => getItem<Submission[]>('SUBMISSIONS', SEED_SUBMISSIONS),
  setSubmissions: (subs: Submission[]) => setItem('SUBMISSIONS', subs),

  // Questions & Quizzes
  getQuestions: (): Question[] => {
    const raw = getItem<Question[]>('QUESTIONS', SEED_QUESTIONS);
    const deduped = deduplicateQuestionList(raw);
    if (deduped.length !== raw.length) {
      setItem('QUESTIONS', deduped);
    }
    return deduped;
  },
  setQuestions: (q: Question[]) => {
    const deduped = deduplicateQuestionList(q);
    setItem('QUESTIONS', deduped);
  },
  getQuizzes: (): Quiz[] => getItem<Quiz[]>('QUIZZES', SEED_QUIZZES),
  setQuizzes: (qz: Quiz[]) => setItem('QUIZZES', qz),

  // Resources
  getResources: (): LearningResource[] => getItem<LearningResource[]>('RESOURCES', SEED_RESOURCES),
  setResources: (res: LearningResource[]) => setItem('RESOURCES', res),

  // Grades
  getGrades: (): GradeRecord[] => getItem<GradeRecord[]>('GRADES', SEED_GRADES),
  setGrades: (g: GradeRecord[]) => setItem('GRADES', g),

  // Behavior & Rewards
  getBehavior: (): BehaviorLog[] => getItem<BehaviorLog[]>('BEHAVIOR', SEED_BEHAVIOR),
  setBehavior: (b: BehaviorLog[]) => setItem('BEHAVIOR', b),
  getRewards: (): StudentReward[] => getItem<StudentReward[]>('REWARDS', SEED_REWARDS),
  setRewards: (r: StudentReward[]) => setItem('REWARDS', r),

  // Alerts
  getAlerts: (): SystemAlert[] => getItem<SystemAlert[]>('ALERTS', SEED_ALERTS),
  setAlerts: (al: SystemAlert[]) => setItem('ALERTS', al),

  // Announcements
  getAnnouncements: (): ClassroomAnnouncement[] => getItem<ClassroomAnnouncement[]>('ANNOUNCEMENTS', SEED_ANNOUNCEMENTS),
  setAnnouncements: (an: ClassroomAnnouncement[]) => setItem('ANNOUNCEMENTS', an),

  // Notifications
  getNotifications: (): NotificationItem[] => getItem<NotificationItem[]>('NOTIFICATIONS', SEED_NOTIFICATIONS),
  setNotifications: (n: NotificationItem[]) => setItem('NOTIFICATIONS', n),
  addNotification: (notif: Omit<NotificationItem, 'id' | 'createdAt'>) => {
    const list = StorageService.getNotifications();
    const newItem: NotificationItem = {
      ...notif,
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString()
    };
    StorageService.setNotifications([newItem, ...list]);
    return newItem;
  },

  // Audit Logs
  getAuditLogs: (): AuditLogItem[] => getItem<AuditLogItem[]>('AUDIT_LOGS', SEED_AUDIT_LOGS),
  addAuditLog: (log: Omit<AuditLogItem, 'id' | 'timestamp'>) => {
    const logs = getItem<AuditLogItem[]>('AUDIT_LOGS', SEED_AUDIT_LOGS);
    const newLog: AuditLogItem = {
      ...log,
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };
    setItem('AUDIT_LOGS', [newLog, ...logs]);
  },

  // Parent Messages
  getParentMessages: (): ParentChatMessage[] => getItem<ParentChatMessage[]>('PARENT_MESSAGES', SEED_PARENT_MESSAGES),
  setParentMessages: (msgs: ParentChatMessage[]) => setItem('PARENT_MESSAGES', msgs),

  // Subjects
  getSubjects: (): string[] => {
    const stored = getItem<string[]>('SUBJECTS', DEFAULT_SUBJECTS);
    const combined = Array.from(new Set([...DEFAULT_SUBJECTS, ...(Array.isArray(stored) ? stored : [])]));
    return combined.filter(s => typeof s === 'string' && s.trim().length > 0);
  },
  setSubjects: (subjects: string[]) => {
    const cleaned = Array.from(new Set(subjects.map(s => s.trim()).filter(Boolean)));
    setItem('SUBJECTS', cleaned);
  },
  addSubject: (newSubject: string): { success: boolean; message: string; subjects: string[] } => {
    const trimmed = newSubject.trim();
    if (!trimmed) {
      return { success: false, message: 'Vui lòng nhập tên môn học!', subjects: StorageService.getSubjects() };
    }
    const current = StorageService.getSubjects();
    const exists = current.some(s => s.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      return { success: false, message: `Môn học "${trimmed}" đã tồn tại!`, subjects: current };
    }
    const updated = [...current, trimmed];
    StorageService.setSubjects(updated);
    return { success: true, message: `Đã thêm môn học "${trimmed}" thành công!`, subjects: updated };
  },
  deleteSubject: (subjectToDelete: string): { success: boolean; subjects: string[] } => {
    const current = StorageService.getSubjects();
    const updated = current.filter(s => s.toLowerCase() !== subjectToDelete.trim().toLowerCase());
    StorageService.setSubjects(updated);
    return { success: true, subjects: updated };
  },

  // Lesson Topics (Màn hình 111)
  getLessonTopics: (): LessonTopic[] => getItem<LessonTopic[]>('LESSON_TOPICS', SEED_LESSON_TOPICS),
  setLessonTopics: (topics: LessonTopic[]) => setItem('LESSON_TOPICS', topics),
  addLessonTopic: (data: Omit<LessonTopic, 'id' | 'createdAt' | 'updatedAt'>): LessonTopic => {
    const topics = StorageService.getLessonTopics();
    const newTopic: LessonTopic = {
      ...data,
      id: `topic-${Date.now()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    StorageService.setLessonTopics([newTopic, ...topics]);
    return newTopic;
  },
  updateLessonTopic: (id: string, data: Partial<LessonTopic>): LessonTopic | null => {
    const topics = StorageService.getLessonTopics();
    const index = topics.findIndex(t => t.id === id);
    if (index === -1) return null;
    const updated = {
      ...topics[index],
      ...data,
      updatedAt: new Date().toISOString()
    };
    topics[index] = updated;
    StorageService.setLessonTopics([...topics]);
    return updated;
  },
  deleteLessonTopic: (
    id: string,
    options?: { force?: boolean }
  ): { success: boolean; isUsed?: boolean; linkedCount?: number; message?: string } => {
    const assignments = StorageService.getAssignments();
    const linkedAssignments = assignments.filter(
      a => a.topicId === id || (Array.isArray(a.topicIds) && a.topicIds.includes(id))
    );
    const isUsed = linkedAssignments.length > 0;

    if (isUsed && !options?.force) {
      return {
        success: false,
        isUsed: true,
        linkedCount: linkedAssignments.length,
        message: `Chủ đề này đang được sử dụng trong ${linkedAssignments.length} bài tập đã giao. Bạn có thể chuyển sang "Lưu trữ" hoặc xác nhận gỡ liên kết để xóa vĩnh viễn.`
      };
    }

    if (isUsed && options?.force) {
      const cleanedAssignments = assignments.map(a => {
        const hasTopicId = a.topicId === id;
        const hasInTopicIds = Array.isArray(a.topicIds) && a.topicIds.includes(id);
        if (!hasTopicId && !hasInTopicIds) return a;
        const nextTopicIds = Array.isArray(a.topicIds)
          ? a.topicIds.filter(tid => tid !== id)
          : undefined;
        return {
          ...a,
          topicId: hasTopicId ? (nextTopicIds && nextTopicIds.length > 0 ? nextTopicIds[0] : undefined) : a.topicId,
          topicIds: nextTopicIds
        };
      });
      StorageService.setAssignments(cleanedAssignments);
    }

    // Clear topicId reference on questions that pointed to this deleted topic
    const allQuestions = StorageService.getQuestions();
    const hasLinkedQuestions = allQuestions.some(q => q.topicId === id);
    if (hasLinkedQuestions) {
      const cleanedQuestions = allQuestions.map(q =>
        q.topicId === id ? { ...q, topicId: undefined } : q
      );
      StorageService.setQuestions(cleanedQuestions);
    }

    const topics = StorageService.getLessonTopics();
    const next = topics.filter(t => t.id !== id);
    StorageService.setLessonTopics(next);
    return { success: true };
  },

  // Question querying by Topic
  getQuestionsForTopic: (topicIdOrTitle: string, subject?: string): Question[] => {
    const allQuestions = StorageService.getQuestions();
    const topics = StorageService.getLessonTopics();
    const topicObj = topics.find(t => t.id === topicIdOrTitle || t.title.toLowerCase() === topicIdOrTitle.toLowerCase());

    const titleNormalized = topicObj ? topicObj.title.toLowerCase().trim() : topicIdOrTitle.toLowerCase().trim();
    const topicId = topicObj?.id;
    const explicitIds = new Set(topicObj?.questionIds || []);

    return allQuestions.filter(q => {
      // Filter by subject if provided
      if (subject && q.subject && q.subject.toLowerCase() !== subject.toLowerCase()) {
        return false;
      }
      // Match explicit questionIds
      if (explicitIds.has(q.id)) return true;
      // Match topicId
      if (topicId && q.topicId === topicId) return true;
      // Match topic title / name
      if (q.topic) {
        const qTopic = q.topic.toLowerCase().trim();
        if (qTopic === titleNormalized) return true;
        if (titleNormalized.includes(qTopic) || qTopic.includes(titleNormalized)) return true;
      }
      return false;
    });
  },

  // Reset to factory seed
  resetAll: () => {
    localStorage.clear();
    initializeStorage();
    window.location.reload();
  }
};
