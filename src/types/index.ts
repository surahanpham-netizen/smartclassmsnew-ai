export type Role = 'ADMIN' | 'TEACHER' | 'STUDENT' | 'PARENT';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  username?: string;
  avatar?: string;
  phone?: string;
  gender?: 'Nam' | 'Nữ';
  dob?: string;
  address?: string;
  // Role specific links
  studentId?: string; // If STUDENT
  linkedStudentIds?: string[]; // If PARENT
  teacherId?: string; // If TEACHER
  department?: string;
  createdAt?: string;
}

export interface RegisterUserData {
  fullName: string;
  email: string;
  username: string;
  password: string;
  phone?: string;
  role: 'TEACHER' | 'STUDENT' | 'PARENT';
}

export interface School {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  principal: string;
  academicYear: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface ClassRoom {
  id: string;
  name: string;
  gradeLevel: number; // 6, 7, 8, 9, 10, 11, 12
  academicYear: string;
  homeroomTeacherId: string;
  homeroomTeacherName: string;
  room: string;
  subject?: string;
  color?: string;
  code: string; // Join code
  description?: string;
  studentCount: number;
  attendanceRate: number; // e.g., 96.5%
  pendingAssignmentsCount: number;
  alertCount: number;
  status: 'active' | 'archived';
}

export interface Student {
  id: string;
  studentCode: string; // e.g. HS-0012
  name: string;
  gender: 'Nam' | 'Nữ';
  dob: string;
  classId: string;
  className: string;
  team: string; // Tổ 1, Tổ 2, Tổ 3, Tổ 4
  avatar: string;
  email: string;
  phone?: string;
  parentName?: string;
  parentPhone?: string;
  parentRelationship?: string; // Bố, Mẹ, Người giám hộ
  parentEmail?: string;
  parentJob?: string;
  parentNotes?: string;
  address?: string;
  attendanceRate: number; // %
  gpa: number; // 0 - 10
  conduct: 'Tốt' | 'Khá' | 'Trung bình' | 'Yếu';
  rank: number;
  status: 'studying' | 'transferred' | 'suspended';
  notes?: string;
}

export interface AttendanceRecord {
  id: string;
  classId: string;
  date: string; // YYYY-MM-DD
  period: string; // "Tiết 1-2", "Buổi sáng", "Buổi chiều"
  teacherId: string;
  savedAt?: string;
  items: {
    studentId: string;
    studentName: string;
    studentCode: string;
    status: 'present' | 'absent_excused' | 'absent_unexcused' | 'late' | 'early_leave';
    reason?: string;
    note?: string;
  }[];
}

export interface ScheduleItem {
  id: string;
  classId: string;
  className: string;
  dayOfWeek: 2 | 3 | 4 | 5 | 6 | 7; // Thứ 2 - Thứ 7
  period: number; // 1 -> 10
  time: string; // "07:30 - 08:15"
  subject: string;
  teacherName: string;
  room: string;
}

export interface LessonTopic {
  id: string;
  classId: string;
  className: string;
  subject: string;
  academicYear: string;
  title: string;
  content: string;
  sessionDate: string; // YYYY-MM-DD
  period?: string; // "Tiết 1-2", "Buổi sáng", "Buổi chiều"...
  status: 'draft' | 'ready' | 'archived';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  questionIds?: string[];
}

export interface Assignment {
  id: string;
  code?: string;
  classId: string;
  className: string;
  teacherId?: string;
  createdBy?: string;
  title: string;
  subject: string;
  description: string;
  instructions?: string;
  createdAt: string;
  updatedAt?: string;
  scheduledAt?: string;
  dueDate: string;
  maxScore: number;
  status: 'published' | 'draft' | 'scheduled' | 'closed' | 'archived';
  deletedAt?: string | null;
  targetType: 'all' | 'group' | 'individual';
  targetGroup?: string;
  attachmentUrl?: string;
  attachmentNames?: string[];
  totalSubmissions?: number;
  gradedCount?: number;
  // Submission & Grading Policies
  allowLateSubmission?: boolean;
  allowResubmission?: boolean;
  maxAttempts?: number;
  effectiveSubmissionRule?: 'latest' | 'highest';
  gradePublished?: boolean;
  rubric?: {
    id: string;
    label: string;
    maxPoints: number;
    description?: string;
  }[];
  // Module Giao bài tập từ ngân hàng & chủ đề (Màn 111)
  topicId?: string;
  topicIds?: string[];
  topicTitle?: string;
  topicContentSnippet?: string;
  activityType?: 'homework' | 'exam'; // Bài tập về nhà | Bài kiểm tra
  questionFormat?: 'mixed' | 'objective' | 'essay'; // Trắc nghiệm và tự luận | Trắc nghiệm | Tự luận
  objectiveCount?: number;
  essayCount?: number;
  durationMinutes?: number;
  questions?: Question[];
  extraInstructions?: string;
  shuffleQuestions?: boolean;
  showAnswersAfterSubmission?: boolean;
}

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  attemptNumber?: number;
  isEffective?: boolean;
  submittedAt: string;
  content: string;
  attachmentName?: string;
  score?: number;
  autoGradedScore?: number;
  manualScore?: number;
  gradePublished?: boolean;
  publishedAt?: string;
  revisionReason?: string;
  feedback?: string;
  gradedBy?: string;
  gradedAt?: string;
  status: 'submitted' | 'late' | 'pending_grade' | 'graded' | 'needs_revision';
}

export * from './assignmentDomain';
export * from './quizDomain';

export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'matching'
  | 'ordering'
  | 'fill_blank'
  | 'short_answer'
  | 'essay'
  | 'passage';

export interface MatchingPair {
  left: string;
  right: string;
}

export interface Question {
  id: string;
  subject: string;
  gradeLevel: number;
  topic: string;
  topicId?: string;
  type: QuestionType;
  prompt: string;
  options?: string[]; // For single/multiple/true_false/ordering
  matchingPairs?: MatchingPair[]; // For matching
  passageText?: string; // For passage / scenario
  correctAnswer: string | string[]; // string or indices
  explanation?: string;
  difficulty: 'Nhận biết' | 'Thông hiểu' | 'Vận dụng' | 'Vận dụng cao' | 'Dễ' | 'Trung bình' | 'Khó';
  cognitiveLevel?: 'Nhận biết' | 'Thông hiểu' | 'Vận dụng' | 'Vận dụng cao';
  tags?: string[];
  sourceCitation?: string;
  needsTeacherReview?: boolean;
  status?: 'approved' | 'pending' | 'draft' | 'needs_review';
}

export interface Quiz {
  id: string;
  classId: string;
  className: string;
  title: string;
  subject: string;
  durationMinutes: number;
  openDate: string;
  closeDate: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  status: 'open' | 'upcoming' | 'closed';
  questions: Question[];
  submissionsCount?: number;
  avgScore?: number;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  studentId: string;
  studentName: string;
  startedAt: string;
  submittedAt: string;
  answers: Record<string, any>;
  score: number;
  maxScore: number;
  feedback?: string;
}

export interface LearningResource {
  id: string;
  title: string;
  gradeLevel: number;
  subject: string;
  chapter: string;
  lesson: string;
  fileType: 'pdf' | 'docx' | 'pptx' | 'video' | 'link' | 'image';
  fileSize?: string;
  url: string;
  uploadedBy: string;
  uploadedAt: string;
  isFavorite?: boolean;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  classId: string;
  subject: string;
  regularGrades: number[]; // Điểm thường xuyên (hệ số 1)
  midtermGrade?: number; // Giữa kỳ (hệ số 2)
  finalGrade?: number; // Cuối kỳ (hệ số 3)
  averageGrade: number;
  notes?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface BehaviorLog {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  type: 'positive' | 'negative';
  category: string; // Phát biểu, Giúp đỡ, Tiến bộ, Nói chuyện, Quên bài, Đi muộn
  points: number; // +5, +10, -5
  description: string;
  date: string;
  recordedBy: string;
}

export interface StudentReward {
  id: string;
  studentId: string;
  studentName: string;
  badgeTitle: string;
  badgeIcon: string;
  category: 'chăm_chỉ' | 'tiến_bộ' | 'chuyên_cần' | 'ngôi_sao_tuần';
  awardedAt: string;
  reason: string;
}

export interface SystemAlert {
  id: string;
  classId: string;
  className: string;
  studentId?: string;
  studentName?: string;
  type: 'attendance_risk' | 'low_grade' | 'missing_homework' | 'behavior_issue';
  level: 'info' | 'warning' | 'critical';
  title: string;
  description: string;
  status: 'new' | 'reviewed' | 'in_progress' | 'resolved';
  createdAt: string;
  updatedAt: string;
}

export interface ClassroomAnnouncement {
  id: string;
  classId: string; // 'all' or specific classId
  className: string;
  title: string;
  content: string;
  priority: 'normal' | 'important' | 'urgent';
  targetAudience: 'all' | 'students' | 'parents';
  senderName: string;
  senderRole: string;
  createdAt: string;
  attachments?: string[];
  readCount?: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  link: string;
  type: 'assignment' | 'attendance' | 'alert' | 'grade' | 'announcement';
  read: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  timestamp: string;
  userName: string;
  userRole: Role;
  action: string;
  entity: string;
  entityId: string;
  details: string;
  beforeVal?: string;
  afterVal?: string;
}

export interface ParentChatMessage {
  id: string;
  parentId: string;
  parentName: string;
  teacherId: string;
  teacherName: string;
  studentId: string;
  studentName: string;
  sender: 'parent' | 'teacher';
  message: string;
  timestamp: string;
  read: boolean;
}
