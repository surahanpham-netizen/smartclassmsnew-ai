import { Role, Question } from './index';

export type AssignmentLifecycleStatus =
  | 'draft'
  | 'scheduled'
  | 'published'
  | 'closed'
  | 'archived';

export type SubmissionWorkflowStatus =
  | 'not_submitted'
  | 'submitted'
  | 'late'
  | 'pending_grade'
  | 'graded'
  | 'needs_revision';

export type EffectiveSubmissionRule = 'latest' | 'highest';

export interface RubricCriterion {
  id: string;
  label: string;
  maxPoints: number;
  description?: string;
}

export interface AssignmentTarget {
  id: string;
  assignmentId: string;
  targetType: 'class' | 'group' | 'individual';
  classId: string;
  groupName?: string;
  studentId?: string;
  createdAt: string;
}

export interface AssignmentQuestionItem {
  id: string;
  assignmentId: string;
  questionId: string;
  orderIndex: number;
  points: number;
  prompt: string;
  type: Question['type'];
  options?: string[];
  correctAnswer?: string | string[];
  explanation?: string;
  cognitiveLevel?: string;
}

export interface SubmissionAnswer {
  id: string;
  submissionId: string;
  assignmentId: string;
  questionId: string;
  answerValue: string | string[];
  isCorrect?: boolean;
  autoPoints?: number;
  manualPoints?: number;
}

export interface SubmissionFile {
  id: string;
  submissionId: string;
  assignmentId?: string;
  studentId?: string;
  fileName: string;
  originalName?: string;
  extension?: string;
  storagePath?: string;
  fileSizeBytes: number;
  mimeType: string;
  url: string;
  downloadUrl?: string;
  previewUrl?: string;
  available?: boolean;
  isDemo?: boolean;
  demoLabel?: string;
  uploadedAt: string;
}

export interface StagedSubmissionFile {
  id: string;
  fileName: string;
  originalName: string;
  extension: string;
  storagePath: string;
  fileSizeBytes: number;
  mimeType: string;
  assignmentId: string;
  studentId: string;
  uploadedAt: string;
}

export interface GradeRubricScore {
  criterionId: string;
  label: string;
  points: number;
  maxPoints: number;
}

export interface GradeEntry {
  id: string;
  assignmentId: string;
  submissionId: string;
  studentId: string;
  score: number;
  autoGradedScore?: number;
  manualScore?: number;
  rubricScores?: GradeRubricScore[];
  feedback: string;
  isPublished: boolean;
  gradedBy: string;
  gradedById: string;
  gradedAt: string;
  publishedAt?: string;
}

export interface GradeRevision {
  id: string;
  gradeId: string;
  assignmentId: string;
  submissionId: string;
  studentId: string;
  studentName: string;
  previousScore: number;
  newScore: number;
  previousFeedback?: string;
  newFeedback?: string;
  reason: string;
  revisedBy: string;
  revisedById: string;
  revisedAt: string;
}

export interface AssignmentExtension {
  id: string;
  assignmentId: string;
  scope: 'class' | 'individual';
  studentId?: string;
  studentName?: string;
  previousDueDate: string;
  newDueDate: string;
  reason: string;
  grantedBy: string;
  grantedById: string;
  grantedAt: string;
}

export interface AssignmentReminder {
  id: string;
  assignmentId: string;
  recipientIds: string[];
  recipientNames: string[];
  message: string;
  channel: 'in_app' | 'email_and_app';
  sentBy: string;
  sentById: string;
  sentAt: string;
  dedupeKey: string;
}

export type AssignmentEventType =
  | 'created'
  | 'updated'
  | 'scheduled'
  | 'published'
  | 'extended_class'
  | 'extended_individual'
  | 'closed'
  | 'reopened'
  | 'archived'
  | 'restored'
  | 'soft_deleted'
  | 'duplicated'
  | 'submitted'
  | 'resubmitted'
  | 'auto_graded'
  | 'grade_draft_saved'
  | 'grade_published'
  | 'revision_requested'
  | 'grade_revised'
  | 'reminder_sent'
  | 'exported';

export interface AssignmentEvent {
  id: string;
  assignmentId: string;
  type: AssignmentEventType;
  actorId: string;
  actorName: string;
  actorRole: Role;
  details: string;
  beforeVal?: string;
  afterVal?: string;
  createdAt: string;
}

export interface ClassEnrollment {
  id: string;
  classId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  status: 'active' | 'withdrawn';
  enrolledAt: string;
}

export interface AssignmentQuestionStat {
  questionId: string;
  orderIndex: number;
  prompt: string;
  type: string;
  totalAnswered: number;
  wrongCount: number;
  wrongRatePercent: number;
}

export interface AssignmentAnalytics {
  totalTargetStudents: number;
  submittedCount: number;
  onTimeCount: number;
  lateCount: number;
  unsubmittedCount: number;
  gradedCount: number;
  publishedGradeCount: number;
  pendingGradeCount: number;
  needsRevisionCount: number;
  completionRatePercent: number;
  avgScore: number | null;
  maxAchievedScore: number | null;
  minAchievedScore: number | null;
  scoreDistribution: {
    bucket: string;
    count: number;
    percent: number;
  }[];
  hardestQuestions: AssignmentQuestionStat[];
  studentsNeedingSupport: {
    studentId: string;
    studentName: string;
    studentCode: string;
    reason: string;
    score?: number;
  }[];
}
