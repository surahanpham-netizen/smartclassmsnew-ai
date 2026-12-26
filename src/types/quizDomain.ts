export type QuizLifecycleStatus =
  | 'draft'
  | 'scheduled'
  | 'live'
  | 'ended'
  | 'archived';

export type QuizQuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'numeric'
  | 'matching'
  | 'ordering'
  | 'short_answer'
  | 'essay';

export type QuizCognitiveLevel =
  | 'Nhận biết'
  | 'Thông hiểu'
  | 'Vận dụng'
  | 'Vận dụng cao';

export const QUIZ_QUESTION_TYPE_LABELS: Record<QuizQuestionType, string> = {
  single_choice: 'Trắc nghiệm 1 đáp án',
  multiple_choice: 'Trắc nghiệm nhiều đáp án',
  true_false: 'Đúng / Sai (mệnh đề)',
  fill_blank: 'Điền vào chỗ trống',
  numeric: 'Điền kết quả số',
  matching: 'Nối cặp tương ứng',
  ordering: 'Sắp xếp thứ tự',
  short_answer: 'Trả lời ngắn',
  essay: 'Tự luận',
};

export const QUIZ_COGNITIVE_LEVELS: QuizCognitiveLevel[] = [
  'Nhận biết',
  'Thông hiểu',
  'Vận dụng',
  'Vận dụng cao',
];

export const QUIZ_STATUS_LABELS: Record<QuizLifecycleStatus, string> = {
  draft: 'Bản nháp',
  scheduled: 'Chờ phát hành',
  live: 'Đang diễn ra',
  ended: 'Đã kết thúc',
  archived: 'Đã lưu trữ',
};

export interface QuizChoiceOption {
  id: string;
  text: string;
}

export interface QuizTrueFalseStatement {
  id: string;
  text: string;
  isTrue?: boolean; // Stripped for students before reveal
}

export interface QuizMatchingPair {
  id: string;
  left: string;
  right: string; // Stripped from lookup map for students; rightOptions sent separately
}

export interface QuizOrderingItem {
  id: string;
  text: string;
}

export interface QuizQuestionSnapshot {
  id: string;
  sourceQuestionId?: string; // Reference to bank question; editing quiz copy never mutates bank
  quizId: string;
  version: number;
  orderIndex: number;
  type: QuizQuestionType;
  topicId?: string;
  topic: string;
  cognitiveLevel: QuizCognitiveLevel;
  prompt: string;
  points: number;
  // Option-based types (single_choice, multiple_choice)
  options?: QuizChoiceOption[];
  correctOptionIds?: string[];
  multiChoiceGrading?: 'all_or_nothing' | 'partial';
  // True/False statements
  statements?: QuizTrueFalseStatement[];
  // Fill blank / short answer
  acceptedAnswers?: string[];
  caseSensitive?: boolean;
  // Numeric
  numericAnswer?: string; // Supports integer, decimal, fraction (e.g. "1/2", "0,5")
  numericTolerance?: number;
  // Matching
  matchingPairs?: QuizMatchingPair[];
  matchingRightChoices?: { id: string; text: string }[]; // Shuffled right column for students
  // Ordering
  orderingItems?: QuizOrderingItem[];
  correctOrderIds?: string[];
  // Essay
  rubric?: string;
  sampleAnswer?: string;
  // Explanation & metadata
  explanation?: string;
  mathWarning?: string;
  aiGenerated?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Public view sent to students (strips correct answers & explanations when hidden) */
export type StudentQuizQuestionDTO = Omit<
  QuizQuestionSnapshot,
  | 'correctOptionIds'
  | 'acceptedAnswers'
  | 'numericAnswer'
  | 'correctOrderIds'
  | 'sampleAnswer'
  | 'explanation'
  | 'matchingPairs'
> & {
  matchingLeftItems?: { id: string; text: string }[];
  matchingRightChoices?: { id: string; text: string }[];
  explanation?: string;
  correctOptionIds?: string[];
  acceptedAnswers?: string[];
  numericAnswer?: string;
  correctOrderIds?: string[];
  sampleAnswer?: string;
  correctPairs?: { leftId: string; rightId: string }[];
  correctBooleanMap?: Record<string, boolean>;
};

export interface QuizSettings {
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  displayMode: 'one_by_one' | 'all';
  allowBackNavigation: boolean;
  allowFlagReview: boolean;
  autoSubmitOnTimeout: boolean;
  showScoreAfterSubmit: boolean;
  showCorrectAnswers: boolean;
  showExplanations: boolean;
  allowRetry: boolean;
  maxAttempts: number;
  showLeaderboard: boolean;
  joinPasscode?: string; // Optional quiz passcode (never returned plain to students)
  hasPasscode?: boolean;
  multiChoiceGrading: 'all_or_nothing' | 'partial';
  numericToleranceDefault: number;
}

export interface QuizTopicAllocationItem {
  topicId: string;
  topicTitle: string;
  weightPercent: number;
  allocatedCount: number;
}

export interface QuizAllocationConfig {
  mode: 'even' | 'custom';
  topics: QuizTopicAllocationItem[];
  typeCounts: Partial<Record<QuizQuestionType, number>>;
  cognitiveMode: 'count' | 'percent';
  cognitiveDistribution: Record<QuizCognitiveLevel, number>;
  totalTargetQuestions: number;
  randomSeed?: number;
}

export interface QuizDefinition {
  id: string;
  code: string;
  title: string;
  description: string;
  instructions: string;
  subject: string;
  gradeLevel: number;
  topicIds: string[];
  topicTitles: string[];
  classIds: string[];
  classNames: string[];
  durationMinutes: number;
  startAt: string;
  endAt: string;
  maxScore: number;
  joinMode: 'assigned' | 'live';
  status: QuizLifecycleStatus;
  version: number;
  publishedVersion: number | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string | null;
  endedAt?: string | null;
  settings: QuizSettings;
  allocationConfig: QuizAllocationConfig;
  questionCount: number;
  // Computed summaries for management list
  submissionsCount?: number;
  avgScore?: number;
}

export interface QuizAssignmentRecord {
  id: string;
  quizId: string;
  classId: string;
  className: string;
  startAt: string;
  endAt: string;
  joinMode: 'assigned' | 'live';
  assignedById: string;
  assignedAt: string;
}

export interface QuizAnswerPayload {
  selectedOptionIds?: string[]; // single_choice / multiple_choice
  booleanMap?: Record<string, boolean>; // true_false statementId -> true/false
  textValue?: string; // fill_blank / short_answer / numeric / essay
  matchingMap?: Record<string, string>; // matching leftId -> rightId
  orderIds?: string[]; // ordering item IDs in student's order
}

export interface QuizAnswerRecord {
  id: string;
  attemptId: string;
  questionId: string;
  answer: QuizAnswerPayload;
  flaggedForReview: boolean;
  savedAt: string;
}

export interface QuizAttemptRecord {
  id: string;
  quizId: string;
  quizVersion: number;
  sessionCode?: string | null;
  studentId: string;
  studentCode: string;
  studentName: string;
  classId: string;
  className: string;
  attemptNumber: number;
  status: 'in_progress' | 'submitted' | 'timed_out' | 'graded';
  startedAt: string;
  expiresAt: string;
  submittedAt?: string | null;
  elapsedSeconds: number;
  questionOrder: string[];
  optionOrdersByQuestion: Record<string, string[]>;
  idempotencyKey?: string;
  lastSavedAt?: string;
}

export interface QuizQuestionGradingResult {
  questionId: string;
  orderIndex: number;
  type: QuizQuestionType;
  topic: string;
  cognitiveLevel: QuizCognitiveLevel;
  maxPoints: number;
  earnedPoints: number;
  status: 'correct' | 'partial' | 'wrong' | 'blank' | 'pending_manual';
  studentAnswer: QuizAnswerPayload;
  autoFeedback?: string;
  teacherComment?: string;
  aiSuggestedScore?: number;
  aiSuggestedFeedback?: string;
  manuallyGraded?: boolean;
}

export interface QuizTopicBreakdown {
  topic: string;
  totalQuestions: number;
  correctCount: number;
  blankCount: number;
  earnedPoints: number;
  maxPoints: number;
  accuracyPercent: number;
}

export interface QuizCognitiveBreakdown {
  level: QuizCognitiveLevel;
  totalQuestions: number;
  correctCount: number;
  earnedPoints: number;
  maxPoints: number;
  accuracyPercent: number;
}

export interface QuizResultRecord {
  id: string;
  quizId: string;
  quizVersion: number;
  attemptId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  classId: string;
  className: string;
  attemptNumber: number;
  totalScore: number;
  maxScore: number;
  correctCount: number;
  partialCount: number;
  wrongCount: number;
  blankCount: number;
  pendingManualCount: number;
  accuracyPercent: number;
  elapsedSeconds: number;
  submittedAt: string;
  timedOut: boolean;
  questionResults: QuizQuestionGradingResult[];
  topicBreakdown: QuizTopicBreakdown[];
  cognitiveBreakdown: QuizCognitiveBreakdown[];
  weakTopics: string[];
  aiReviewFeedback?: string;
  needsTeacherReview: boolean;
}

export interface QuizLiveParticipant {
  studentId: string;
  studentName: string;
  studentCode: string;
  className: string;
  joinedAt: string;
  answeredCount: number;
  totalQuestions: number;
  status: 'waiting' | 'in_progress' | 'submitted';
  score?: number;
  elapsedSeconds?: number;
}

export interface QuizSessionRecord {
  id: string;
  quizId: string;
  quizTitle: string;
  sessionCode: string;
  hostTeacherId: string;
  hostTeacherName: string;
  status: 'waiting' | 'active' | 'ended';
  showLeaderboard: boolean;
  createdAt: string;
  startedAt?: string | null;
  endedAt?: string | null;
  participants: QuizLiveParticipant[];
}

export interface QuizReportDTO {
  quizId: string;
  quizTitle: string;
  subject: string;
  maxScore: number;
  generatedAt: string;
  kpis: {
    assignedStudents: number;
    completedStudents: number;
    pendingStudents: number;
    completionRate: number;
    avgScore: number;
    highestScore: number;
    lowestScore: number;
    avgElapsedSeconds: number;
    pendingEssayReviews: number;
  };
  scoreDistribution: { range: string; count: number }[];
  questionStats: {
    questionId: string;
    orderIndex: number;
    prompt: string;
    type: QuizQuestionType;
    topic: string;
    cognitiveLevel: QuizCognitiveLevel;
    correctCount: number;
    partialCount: number;
    wrongCount: number;
    blankCount: number;
    wrongRatePercent: number;
    flaggedHighError: boolean;
  }[];
  topicStats: QuizTopicBreakdown[];
  cognitiveStats: QuizCognitiveBreakdown[];
  classComparison: {
    classId: string;
    className: string;
    assignedCount: number;
    completedCount: number;
    avgScore: number;
  }[];
  studentResults: QuizResultRecord[];
}
