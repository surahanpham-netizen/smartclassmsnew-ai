import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  Assignment,
  AssignmentAnalytics,
  AssignmentEvent,
  AssignmentExtension,
  AssignmentQuestionItem,
  AssignmentQuestionStat,
  AssignmentReminder,
  AssignmentTarget,
  ClassEnrollment,
  GradeEntry,
  GradeRevision,
  Role,
  StagedSubmissionFile,
  Submission,
  SubmissionAnswer,
  SubmissionFile
} from '../src/types';
import { ALL_SEED_USERS, SEED_CLASSES, SEED_STUDENTS } from '../src/data/seedData';

export interface ServerUserRecord {
  id: string;
  email: string;
  name: string;
  role: Role;
  assignedClassIds: string[];
  studentId?: string;
  linkedStudentIds?: string[];
}

export interface AssignmentsDatabaseState {
  assignments: Assignment[];
  assignment_targets: AssignmentTarget[];
  assignment_questions: AssignmentQuestionItem[];
  submissions: Submission[];
  submission_answers: SubmissionAnswer[];
  submission_files: SubmissionFile[];
  staged_submission_files?: StagedSubmissionFile[];
  grades: GradeEntry[];
  grade_revisions: GradeRevision[];
  assignment_extensions: AssignmentExtension[];
  reminders: AssignmentReminder[];
  assignment_events: AssignmentEvent[];
  class_enrollments: ClassEnrollment[];
  users: ServerUserRecord[];
}

const IS_SERVERLESS_RUNTIME = Boolean(
  process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME
);

const DATA_DIR = IS_SERVERLESS_RUNTIME
  ? path.join(os.tmpdir(), 'smartclass-data')
  : path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'assignments-db.json');

const RUNTIME_FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    return envSecret;
  }
  if (IS_SERVERLESS_RUNTIME) {
    // Deterministic across Netlify cold starts using server-only environment material (never leaked)
    const keyMaterial =
      (process.env.GEMINI_API_KEY || '').trim() ||
      (process.env.SITE_ID || '').trim() ||
      (process.env.NETLIFY_SITE_ID || '').trim();
    if (keyMaterial) {
      return crypto
        .createHash('sha256')
        .update(`smartclass-session-v1:${keyMaterial}`)
        .digest('hex');
    }
  }
  return RUNTIME_FALLBACK_SESSION_SECRET;
}

export function signSessionToken(user: ServerUserRecord): string {
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    iat: Date.now(),
    exp: Date.now() + 24 * 60 * 60 * 1000
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  users: ServerUserRecord[]
): ServerUserRecord | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      email?: string;
      name?: string;
      role?: Role;
      exp?: number;
    };
    if (!decoded.sub || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    const matched = users.find(u => u.id === decoded.sub);
    if (matched) return matched;

    // For Firebase/Google users issued a server-signed token before a serverless cold start,
    // allow safe non-ADMIN role recovery strictly from the HMAC-verified payload.
    if (decoded.email && decoded.role && decoded.role !== 'ADMIN') {
      return {
        id: decoded.sub,
        email: decoded.email,
        name: decoded.name || decoded.email.split('@')[0] || 'Giáo viên Smart Class',
        role: decoded.role,
        assignedClassIds: ['class-6a1', 'class-7b1', 'class-9a1']
      };
    }
    return null;
  } catch {
    return null;
  }
}

function buildInitialSeedState(): AssignmentsDatabaseState {
  const users: ServerUserRecord[] = [
    {
      id: 'usr-admin-1',
      email: 'admin@smartclass.local',
      name: 'Quản trị viên Nguyễn Quốc Huy',
      role: 'ADMIN',
      assignedClassIds: SEED_CLASSES.map(c => c.id)
    },
    {
      id: 'usr-teacher-1',
      email: 'teacher@smartclass.local',
      name: 'Cô Trần Thị Mai Phương',
      role: 'TEACHER',
      assignedClassIds: ['class-6a1', 'class-7b1', 'class-9a1']
    },
    {
      id: 'usr-teacher-2',
      email: 'teacher2@smartclass.local',
      name: 'Thầy Lê Minh Tuấn',
      role: 'TEACHER',
      assignedClassIds: ['class-8a2']
    },
    {
      id: 'usr-student-1',
      email: 'student@smartclass.local',
      name: 'Nguyễn Văn An',
      role: 'STUDENT',
      assignedClassIds: ['class-6a1'],
      studentId: 'stu-01'
    },
    {
      id: 'usr-parent-1',
      email: 'parent@smartclass.local',
      name: 'Ông Nguyễn Văn Hùng',
      role: 'PARENT',
      assignedClassIds: ['class-6a1'],
      linkedStudentIds: ['stu-01', 'stu-09']
    }
  ];

  // Ensure any additional seed users are synced
  for (const su of ALL_SEED_USERS) {
    if (!users.some(u => u.id === su.id)) {
      users.push({
        id: su.id,
        email: su.email,
        name: su.name,
        role: su.role,
        assignedClassIds: su.role === 'ADMIN' ? SEED_CLASSES.map(c => c.id) : ['class-6a1'],
        studentId: su.studentId,
        linkedStudentIds: su.linkedStudentIds
      });
    }
  }

  const class_enrollments: ClassEnrollment[] = SEED_STUDENTS.filter(
    s => s.status === 'studying'
  ).map(stu => ({
    id: `enr-${stu.classId}-${stu.id}`,
    classId: stu.classId,
    studentId: stu.id,
    studentCode: stu.studentCode,
    studentName: stu.name,
    status: 'active',
    enrolledAt: '2025-09-05T07:00:00Z'
  }));

  const defaultRubric = [
    {
      id: 'rub-1',
      label: 'Độ chính xác kiến thức & lập luận',
      maxPoints: 5,
      description: 'Đúng công thức, biến đổi logic và kết luận chính xác'
    },
    {
      id: 'rub-2',
      label: 'Trình bày & phương pháp giải',
      maxPoints: 3,
      description: 'Diễn đạt mạch lạc, đủ bước trung gian'
    },
    {
      id: 'rub-3',
      label: 'Tính chủ động & mở rộng',
      maxPoints: 2,
      description: 'Nộp đúng hạn, có cách giải sáng tạo hoặc kiểm tra chéo'
    }
  ];

  const assignments: Assignment[] = [
    {
      id: 'asg-01',
      code: 'ASG-2026-001',
      classId: 'class-6a1',
      className: '6A1',
      teacherId: 'usr-teacher-1',
      createdBy: 'Cô Trần Thị Mai Phương',
      title: 'Phiếu bài tập số 4: Phép cộng và trừ phân số nâng cao',
      subject: 'Toán học',
      description:
        'Hoàn thành các bài toán trang 42 SGK và 3 bài toán đố ứng dụng thực tế trong phiếu đính kèm. Trình bày các bước giải chi tiết và kiểm tra lại kết quả trước khi nộp.',
      instructions:
        'Học sinh làm 3 câu trắc nghiệm trực tuyến và tải lên bản trình bày tự luận (PDF/ảnh chụp rõ nét).',
      createdAt: '2026-11-16T08:00:00Z',
      updatedAt: '2026-11-18T09:00:00Z',
      dueDate: '2026-11-30T23:59:00Z',
      maxScore: 10,
      status: 'published',
      deletedAt: null,
      targetType: 'all',
      attachmentNames: ['Phieu_BaiTap_So4_PhanSo_6A1.pdf'],
      allowLateSubmission: true,
      allowResubmission: true,
      maxAttempts: 3,
      effectiveSubmissionRule: 'latest',
      gradePublished: true,
      rubric: defaultRubric,
      activityType: 'homework',
      topicId: 'topic-1',
      topicTitle: 'Chủ đề 1: Phép nhân và chia phân số - Ứng dụng thực tế',
      totalSubmissions: 6,
      gradedCount: 3
    },
    {
      id: 'asg-02',
      code: 'ASG-2026-002',
      classId: 'class-6a1',
      className: '6A1',
      teacherId: 'usr-teacher-1',
      createdBy: 'Cô Trần Thị Mai Phương',
      title: 'Bài tập Hình học: Vẽ góc, phân giác góc và ứng dụng đo đạc',
      subject: 'Toán học',
      description:
        'Dùng thước đo độ vẽ chính xác các góc theo yêu cầu. Chụp ảnh bài làm rõ nét hoặc nộp file PDF đính kèm.',
      instructions: 'Ghi rõ ký hiệu số đo góc và tia phân giác trên hình vẽ.',
      createdAt: '2026-11-10T10:00:00Z',
      updatedAt: '2026-11-10T10:00:00Z',
      dueDate: '2026-11-19T17:00:00Z',
      maxScore: 10,
      status: 'published',
      deletedAt: null,
      targetType: 'all',
      attachmentNames: ['HuongDan_VeGoc_PhanGiac.pdf'],
      allowLateSubmission: true,
      allowResubmission: true,
      maxAttempts: 2,
      effectiveSubmissionRule: 'latest',
      gradePublished: true,
      rubric: defaultRubric,
      activityType: 'homework',
      topicId: 'topic-2',
      topicTitle: 'Chủ đề 2: Góc và các quan hệ góc trong hình học trực quan',
      totalSubmissions: 4,
      gradedCount: 1
    },
    {
      id: 'asg-03',
      code: 'ASG-2026-003',
      classId: 'class-6a1',
      className: '6A1',
      teacherId: 'usr-teacher-1',
      createdBy: 'Cô Trần Thị Mai Phương',
      title: 'Dự án STEM: Thiết kế thước đo đa năng bằng bìa cứng',
      subject: 'Toán học',
      description:
        'Làm việc theo nhóm tổ, quay video thuyết minh ngắn dưới 3 phút hoặc gửi bản thiết kế PDF giới thiệu sản phẩm của nhóm.',
      instructions: 'Mỗi tổ cử 1 đại diện nộp bản PDF thuyết minh kích thước & góc chia.',
      createdAt: '2026-11-18T09:00:00Z',
      updatedAt: '2026-11-18T09:00:00Z',
      dueDate: '2026-12-05T23:59:00Z',
      maxScore: 10,
      status: 'published',
      deletedAt: null,
      targetType: 'group',
      targetGroup: 'Theo tổ',
      allowLateSubmission: true,
      allowResubmission: true,
      maxAttempts: 3,
      effectiveSubmissionRule: 'highest',
      gradePublished: true,
      rubric: defaultRubric,
      activityType: 'homework',
      totalSubmissions: 2,
      gradedCount: 1
    },
    {
      id: 'asg-04',
      code: 'ASG-2026-004',
      classId: 'class-7b1',
      className: '7B1',
      teacherId: 'usr-teacher-1',
      createdBy: 'Cô Trần Thị Mai Phương',
      title: 'Kiểm tra 45 phút: Tốc độ và Đồ thị quãng đường - thời gian',
      subject: 'Vật lý',
      description:
        'Bài kiểm tra tổng hợp kiến thức chương Tốc độ gồm câu hỏi trắc nghiệm và bài tự luận vẽ đồ thị chuyển động thẳng đều.',
      instructions: 'Làm bài trực tiếp, chú ý quy đổi đơn vị m/s và km/h chính xác.',
      createdAt: '2026-11-19T07:30:00Z',
      updatedAt: '2026-11-19T07:30:00Z',
      dueDate: '2026-11-28T21:00:00Z',
      maxScore: 10,
      status: 'published',
      deletedAt: null,
      targetType: 'all',
      allowLateSubmission: false,
      allowResubmission: false,
      maxAttempts: 1,
      effectiveSubmissionRule: 'latest',
      gradePublished: true,
      rubric: defaultRubric,
      activityType: 'exam',
      durationMinutes: 45,
      totalSubmissions: 3,
      gradedCount: 1
    },
    {
      id: 'asg-05',
      code: 'ASG-2026-005',
      classId: 'class-8a2',
      className: '8A2',
      teacherId: 'usr-teacher-2',
      createdBy: 'Thầy Lê Minh Tuấn',
      title: 'Viết đoạn văn nghị luận: Tiếng cười trào phúng trong văn học dân gian',
      subject: 'Ngữ văn',
      description:
        'Phân tích nghệ thuật gây cười qua một truyện cười dân gian đã học (độ dài khoảng 250–300 chữ). Chú ý dẫn chứng cụ thể.',
      createdAt: '2026-11-17T14:00:00Z',
      updatedAt: '2026-11-17T14:00:00Z',
      dueDate: '2026-11-29T22:00:00Z',
      maxScore: 10,
      status: 'published',
      deletedAt: null,
      targetType: 'all',
      allowLateSubmission: true,
      allowResubmission: true,
      maxAttempts: 2,
      effectiveSubmissionRule: 'latest',
      gradePublished: true,
      activityType: 'homework',
      topicId: 'topic-4',
      topicTitle: 'Chủ đề 1: Phân tích nhân vật và biện pháp nghệ thuật trong truyện cười dân gian',
      totalSubmissions: 3,
      gradedCount: 1
    },
    {
      id: 'asg-06',
      code: 'ASG-2026-006',
      classId: 'class-6a1',
      className: '6A1',
      teacherId: 'usr-teacher-1',
      createdBy: 'Cô Trần Thị Mai Phương',
      title: 'Kiểm tra 15 phút: Ước chung lớn nhất và Bội chung nhỏ nhất',
      subject: 'Toán học',
      description:
        'Đợt kiểm tra nhanh cuối tuần nhằm đánh giá kỹ năng phân tích thừa số nguyên tố và tìm ƯCLN, BCNN.',
      createdAt: '2026-11-05T08:00:00Z',
      updatedAt: '2026-11-13T09:00:00Z',
      dueDate: '2026-11-12T20:00:00Z',
      maxScore: 10,
      status: 'closed',
      deletedAt: null,
      targetType: 'all',
      allowLateSubmission: false,
      allowResubmission: false,
      maxAttempts: 1,
      effectiveSubmissionRule: 'latest',
      gradePublished: true,
      activityType: 'exam',
      durationMinutes: 15,
      topicId: 'topic-3',
      topicTitle: 'Chủ đề 3: Bội chung nhỏ nhất và Ước chung lớn nhất',
      totalSubmissions: 4,
      gradedCount: 4
    },
    {
      id: 'asg-07',
      code: 'ASG-2026-007',
      classId: 'class-7b1',
      className: '7B1',
      teacherId: 'usr-teacher-1',
      createdBy: 'Cô Trần Thị Mai Phương',
      title: 'Phiếu ôn tập Chương II: Ánh sáng & Phản xạ gương phẳng',
      subject: 'Vật lý',
      description:
        'Bộ câu hỏi chuẩn bị cho tiết thực hành định luật phản xạ ánh sáng (đang soạn thảo nội dung trước khi giao).',
      createdAt: '2026-11-21T15:00:00Z',
      updatedAt: '2026-11-21T15:00:00Z',
      dueDate: '2026-12-08T23:59:00Z',
      maxScore: 10,
      status: 'draft',
      deletedAt: null,
      targetType: 'all',
      allowLateSubmission: true,
      allowResubmission: true,
      maxAttempts: 2,
      effectiveSubmissionRule: 'latest',
      gradePublished: false,
      activityType: 'homework',
      totalSubmissions: 0,
      gradedCount: 0
    },
    {
      id: 'asg-08',
      code: 'ASG-2026-008',
      classId: 'class-6a1',
      className: '6A1',
      teacherId: 'usr-teacher-1',
      createdBy: 'Cô Trần Thị Mai Phương',
      title: 'Kiểm tra giữa kỳ I (Lên lịch): Số nguyên & Hình học phẳng',
      subject: 'Toán học',
      description:
        'Đề kiểm tra tổng hợp kiến thức học kỳ I, tự động mở cho học sinh theo lịch hẹn.',
      createdAt: '2026-11-21T16:30:00Z',
      updatedAt: '2026-11-21T16:30:00Z',
      scheduledAt: '2026-11-26T07:30:00Z',
      dueDate: '2026-12-03T21:00:00Z',
      maxScore: 10,
      status: 'scheduled',
      deletedAt: null,
      targetType: 'all',
      allowLateSubmission: false,
      allowResubmission: false,
      maxAttempts: 1,
      effectiveSubmissionRule: 'latest',
      gradePublished: false,
      activityType: 'exam',
      durationMinutes: 60,
      totalSubmissions: 0,
      gradedCount: 0
    },
    {
      id: 'asg-09',
      code: 'ASG-2026-009',
      classId: 'class-6a1',
      className: '6A1',
      teacherId: 'usr-teacher-1',
      createdBy: 'Cô Trần Thị Mai Phương',
      title: 'Bài tập Tuần 1 (Lưu trữ): Tập hợp các số tự nhiên',
      subject: 'Toán học',
      description: 'Bài tập ôn tập đầu năm học đã hoàn tất chấm điểm và đưa vào kho lưu trữ.',
      createdAt: '2026-09-10T08:00:00Z',
      updatedAt: '2026-09-20T18:00:00Z',
      dueDate: '2026-09-17T23:59:00Z',
      maxScore: 10,
      status: 'archived',
      deletedAt: null,
      targetType: 'all',
      allowLateSubmission: false,
      allowResubmission: false,
      maxAttempts: 1,
      effectiveSubmissionRule: 'latest',
      gradePublished: true,
      activityType: 'homework',
      totalSubmissions: 2,
      gradedCount: 2
    }
  ];

  const assignment_targets: AssignmentTarget[] = assignments.map(a => ({
    id: `tgt-${a.id}`,
    assignmentId: a.id,
    targetType: a.targetType === 'group' ? 'group' : 'class',
    classId: a.classId,
    groupName: a.targetGroup,
    createdAt: a.createdAt
  }));

  const assignment_questions: AssignmentQuestionItem[] = [
    {
      id: 'aq-01-1',
      assignmentId: 'asg-01',
      questionId: 'q-01',
      orderIndex: 1,
      points: 2,
      prompt: 'Tính giá trị biểu thức: 2/3 + 5/6 - 1/2',
      type: 'single_choice',
      options: ['1', '4/3', '5/6', '2/3'],
      correctAnswer: '0',
      explanation: 'Quy đồng mẫu số chung là 6: 4/6 + 5/6 - 3/6 = 6/6 = 1.',
      cognitiveLevel: 'Nhận biết'
    },
    {
      id: 'aq-01-2',
      assignmentId: 'asg-01',
      questionId: 'q-02',
      orderIndex: 2,
      points: 2,
      prompt: 'Tìm x biết: x - 3/4 = 5/8',
      type: 'single_choice',
      options: ['11/8', '1/8', '8/12', '7/8'],
      correctAnswer: '0',
      explanation: 'x = 5/8 + 3/4 = 5/8 + 6/8 = 11/8.',
      cognitiveLevel: 'Thông hiểu'
    },
    {
      id: 'aq-01-3',
      assignmentId: 'asg-01',
      questionId: 'q-05',
      orderIndex: 3,
      points: 2,
      prompt: 'Một bể nước có hai vòi: vòi thứ nhất chảy 1/3 bể/giờ, vòi thứ hai chảy 1/4 bể/giờ. Trong 1 giờ cả hai vòi chảy được bao nhiêu phần bể?',
      type: 'single_choice',
      options: ['2/7 bể', '7/12 bể', '1/12 bể', '5/12 bể'],
      correctAnswer: '1',
      explanation: '1/3 + 1/4 = 4/12 + 3/12 = 7/12 bể.',
      cognitiveLevel: 'Vận dụng'
    },
    {
      id: 'aq-01-4',
      assignmentId: 'asg-01',
      questionId: 'q-06',
      orderIndex: 4,
      points: 4,
      prompt: 'Tự luận: Một mảnh đất hình chữ nhật có chiều dài 15/2 m, chiều rộng kém chiều dài 7/4 m. Tính chu vi mảnh đất đó.',
      type: 'essay',
      correctAnswer: '53/2 m (26.5 m)',
      explanation: 'Chiều rộng = 15/2 - 7/4 = 23/4 m. Chu vi = 2 × (30/4 + 23/4) = 53/2 m.',
      cognitiveLevel: 'Vận dụng'
    },
    {
      id: 'aq-04-1',
      assignmentId: 'asg-04',
      questionId: 'q-phy-1',
      orderIndex: 1,
      points: 2.5,
      prompt: 'Một xe đạp đi quãng đường 18 km trong 1,5 giờ. Tốc độ trung bình của xe là:',
      type: 'single_choice',
      options: ['10 km/h', '12 km/h', '15 km/h', '27 km/h'],
      correctAnswer: '1',
      explanation: 'v = s / t = 18 / 1,5 = 12 km/h.',
      cognitiveLevel: 'Nhận biết'
    },
    {
      id: 'aq-04-2',
      assignmentId: 'asg-04',
      questionId: 'q-phy-2',
      orderIndex: 2,
      points: 2.5,
      prompt: 'Đổi 54 km/h ra đơn vị m/s:',
      type: 'single_choice',
      options: ['10 m/s', '12 m/s', '15 m/s', '20 m/s'],
      correctAnswer: '2',
      explanation: '54 / 3,6 = 15 m/s.',
      cognitiveLevel: 'Thông hiểu'
    },
    {
      id: 'aq-04-3',
      assignmentId: 'asg-04',
      questionId: 'q-phy-3',
      orderIndex: 3,
      points: 5,
      prompt: 'Tự luận: Vẽ đồ thị quãng đường - thời gian cho chuyển động thẳng đều tốc độ 40 km/h trong 3 giờ.',
      type: 'essay',
      correctAnswer: 'Đường thẳng đi qua (0;0), (1;40), (2;80), (3;120)',
      explanation: 'Trục hoành ghi thời gian (h), trục tung ghi quãng đường (km), nối thẳng các điểm.',
      cognitiveLevel: 'Vận dụng'
    }
  ];

  const submissions: Submission[] = [
    {
      id: 'sub-01',
      assignmentId: 'asg-01',
      studentId: 'stu-01',
      studentName: 'Nguyễn Văn An',
      studentCode: 'HS-0601',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-18T14:30:00Z',
      content:
        'Thưa cô, em đã hoàn thành 3 câu trắc nghiệm và bài tự luận chu vi mảnh đất. Em đính kèm file PDF bài giải chi tiết ạ.',
      attachmentName: 'BaiTap_PhanSo_NguyenVanAn_6A1.pdf',
      score: 9.5,
      autoGradedScore: 6,
      manualScore: 3.5,
      gradePublished: true,
      publishedAt: '2026-11-19T09:15:00Z',
      feedback:
        'Bài làm rất cẩn thận, lập luận chặt chẽ, câu tự luận trình bày rõ ràng từng bước quy đồng.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-19T09:15:00Z',
      status: 'graded'
    },
    {
      id: 'sub-02',
      assignmentId: 'asg-01',
      studentId: 'stu-02',
      studentName: 'Trần Bảo Linh',
      studentCode: 'HS-0602',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-18T10:10:00Z',
      content:
        'Em gửi cô bài làm phân số nâng cao đầy đủ các bước quy đồng và rút gọn.',
      attachmentName: 'TranBaoLinh_6A1_BaiTap4.pdf',
      score: 10,
      autoGradedScore: 6,
      manualScore: 4,
      gradePublished: true,
      publishedAt: '2026-11-19T09:20:00Z',
      feedback: 'Tuyệt vời! Trình bày sạch đẹp, kết quả hoàn toàn chính xác.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-19T09:20:00Z',
      status: 'graded'
    },
    {
      id: 'sub-04-a1',
      assignmentId: 'asg-01',
      studentId: 'stu-03',
      studentName: 'Lê Hoàng Nam',
      studentCode: 'HS-0603',
      attemptNumber: 1,
      isEffective: false,
      submittedAt: '2026-11-19T18:10:00Z',
      content: 'Em nộp lần 1 nhưng câu 3 trắc nghiệm em bấm nhầm, em xin phép nộp lại ạ.',
      attachmentName: 'LeHoangNam_Lan1.pdf',
      status: 'submitted'
    },
    {
      id: 'sub-04',
      assignmentId: 'asg-01',
      studentId: 'stu-03',
      studentName: 'Lê Hoàng Nam',
      studentCode: 'HS-0603',
      attemptNumber: 2,
      isEffective: true,
      submittedAt: '2026-11-20T19:45:00Z',
      content:
        'Em đã sửa lại câu 3 và trình bày bổ sung bước tính chiều rộng ở phần tự luận.',
      attachmentName: 'LeHoangNam_PhanSo_Lan2.pdf',
      status: 'pending_grade'
    },
    {
      id: 'sub-05',
      assignmentId: 'asg-01',
      studentId: 'stu-04',
      studentName: 'Phạm Thu Trang',
      studentCode: 'HS-0604',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-19T20:15:00Z',
      content: 'Em gửi cô phiếu bài tập số 4 bản scan viết tay rõ nét ạ.',
      attachmentName: 'PhamThuTrang_Phieu4.pdf',
      score: 9.0,
      autoGradedScore: 6,
      manualScore: 3,
      gradePublished: true,
      publishedAt: '2026-11-20T08:30:00Z',
      feedback: 'Trình bày khoa học, các bước biến đổi chuẩn xác.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-20T08:30:00Z',
      status: 'graded'
    },
    {
      id: 'sub-06',
      assignmentId: 'asg-01',
      studentId: 'stu-06',
      studentName: 'Hoàng Gia Bảo',
      studentCode: 'HS-0606',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-21T09:12:00Z',
      content: 'Em đã hoàn thành tất cả các câu hỏi trong phiếu bài tập số 4.',
      attachmentName: 'HoangGiaBao_6A1.docx',
      status: 'pending_grade'
    },
    {
      id: 'sub-07',
      assignmentId: 'asg-01',
      studentId: 'stu-08',
      studentName: 'Bùi Quang Huy',
      studentCode: 'HS-0608',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-21T21:05:00Z',
      content: 'Em nộp bài tập số 4 phần cộng trừ phân số và bài toán thực tế ạ.',
      attachmentName: 'BuiQuangHuy_Bai4.pdf',
      score: 6.5,
      autoGradedScore: 4,
      manualScore: 2.5,
      gradePublished: false,
      feedback: 'Nháp: Phần tự luận chưa nhân đôi nửa chu vi, cân nhắc chấm chính thức 6.5đ.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-21T22:00:00Z',
      status: 'pending_grade'
    },
    {
      id: 'sub-03',
      assignmentId: 'asg-02',
      studentId: 'stu-01',
      studentName: 'Nguyễn Văn An',
      studentCode: 'HS-0601',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-15T16:00:00Z',
      content: 'Bài hình học em đo góc xOy = 60 độ và vẽ tia phân giác Oz bằng thước đo độ.',
      attachmentName: 'HinhHoc_VanAn.jpg',
      score: 8.5,
      gradePublished: true,
      publishedAt: '2026-11-16T10:00:00Z',
      feedback: 'Hình vẽ rõ nét, cần ghi thêm ký hiệu góc bằng nhau trên hình.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-16T10:00:00Z',
      status: 'graded'
    },
    {
      id: 'sub-08',
      assignmentId: 'asg-02',
      studentId: 'stu-02',
      studentName: 'Trần Bảo Linh',
      studentCode: 'HS-0602',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-17T18:20:00Z',
      content:
        'Em đã vẽ góc nhọn, góc tù, góc bẹt và tia phân giác kèm phần chứng minh số đo.',
      attachmentName: 'BaoLinh_VeGoc.pdf',
      status: 'submitted'
    },
    {
      id: 'sub-09',
      assignmentId: 'asg-02',
      studentId: 'stu-04',
      studentName: 'Phạm Thu Trang',
      studentCode: 'HS-0604',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-20T08:40:00Z',
      content:
        'Xin lỗi cô hôm qua nhà em mất mạng nên sáng nay em mới tải ảnh bài hình học lên được ạ.',
      attachmentName: 'ThuTrang_GocPhanGiac_Tre.jpg',
      status: 'late'
    },
    {
      id: 'sub-10',
      assignmentId: 'asg-02',
      studentId: 'stu-05',
      studentName: 'Vũ Minh Khôi',
      studentCode: 'HS-0605',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-20T14:10:00Z',
      content: 'Ảnh chụp bài hình học bị mờ góc đo, em xin phép nộp lại bản rõ hơn nếu cô mở lại.',
      attachmentName: 'MinhKhoi_HinhHoc.jpg',
      feedback: 'Ảnh chụp hơi mờ số đo trên thước, em chụp lại rõ nét giúp cô nhé.',
      status: 'needs_revision'
    },
    {
      id: 'sub-11',
      assignmentId: 'asg-03',
      studentId: 'stu-01',
      studentName: 'Nguyễn Văn An',
      studentCode: 'HS-0601',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-20T11:30:00Z',
      content:
        'Nhóm Tổ 1 nộp bản thiết kế thước đo đa năng bằng bìa cứng kèm bảng chia vạch độ.',
      attachmentName: 'To1_STEM_ThuocDoDaNang.pdf',
      score: 9.5,
      gradePublished: true,
      publishedAt: '2026-11-21T08:00:00Z',
      feedback: 'Ý tưởng sáng tạo, vạch chia độ chuẩn xác, sản phẩm hoàn thiện chắc chắn.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-21T08:00:00Z',
      status: 'graded'
    },
    {
      id: 'sub-12',
      assignmentId: 'asg-03',
      studentId: 'stu-05',
      studentName: 'Vũ Minh Khôi',
      studentCode: 'HS-0605',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-21T16:15:00Z',
      content: 'Em gửi phần thuyết minh sử dụng thước đo chiều cao cột cờ sân trường của nhóm.',
      attachmentName: 'STEM_ThuyetMinh_To1.mp4',
      status: 'submitted'
    },
    {
      id: 'sub-13',
      assignmentId: 'asg-04',
      studentId: 'stu-59',
      studentName: 'Nguyễn Gia Huy',
      studentCode: 'HS-0701',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-20T19:00:00Z',
      content: 'Em hoàn thành câu hỏi trắc nghiệm và 2 bài vẽ đồ thị s-t trên giấy ô ly.',
      attachmentName: 'GiaHuy_7B1_KiemTraVatLy.pdf',
      score: 9.25,
      autoGradedScore: 5,
      manualScore: 4.25,
      gradePublished: true,
      publishedAt: '2026-11-21T09:00:00Z',
      feedback: 'Đồ thị biểu diễn chính xác tỉ lệ, đáp án tự luận rõ ràng.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-21T09:00:00Z',
      status: 'graded'
    },
    {
      id: 'sub-14',
      assignmentId: 'asg-04',
      studentId: 'stu-60',
      studentName: 'Trần Khánh Linh',
      studentCode: 'HS-0702',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-20T20:10:00Z',
      content: 'Em gửi bài kiểm tra 45 phút môn Vật lý - Chương Tốc độ.',
      attachmentName: 'KhanhLinh_7B1_VatLy.pdf',
      status: 'submitted'
    },
    {
      id: 'sub-15',
      assignmentId: 'asg-04',
      studentId: 'stu-61',
      studentName: 'Lê Minh Khang',
      studentCode: 'HS-0703',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-21T17:40:00Z',
      content: 'Em đã hoàn thành bài kiểm tra và kiểm tra kỹ đơn vị m/s và km/h.',
      attachmentName: 'MinhKhang_7B1_VatLy.pdf',
      status: 'submitted'
    },
    {
      id: 'sub-16',
      assignmentId: 'asg-05',
      studentId: 'stu-29',
      studentName: 'Nguyễn Mai Linh',
      studentCode: 'HS-0801',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-20T15:30:00Z',
      content:
        'Bài viết phân tích truyện cười Tam đại con gà với 3 luận điểm chính về sự sĩ diện hão.',
      attachmentName: 'MaiLinh_8A2_NghiLuan.docx',
      score: 9.0,
      gradePublished: true,
      publishedAt: '2026-11-21T10:00:00Z',
      feedback: 'Văn phong mạch lạc, dẫn chứng thuyết phục.',
      gradedBy: 'Thầy Lê Minh Tuấn',
      gradedAt: '2026-11-21T10:00:00Z',
      status: 'graded'
    },
    {
      id: 'sub-19',
      assignmentId: 'asg-06',
      studentId: 'stu-01',
      studentName: 'Nguyễn Văn An',
      studentCode: 'HS-0601',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-11T19:00:00Z',
      content: 'Em đã giải trọn vẹn bài kiểm tra 15 phút tìm ƯCLN và BCNN.',
      attachmentName: 'VanAn_15p_UCLN.pdf',
      score: 9.5,
      gradePublished: true,
      publishedAt: '2026-11-13T08:00:00Z',
      feedback: 'Làm bài nhanh, phân tích thừa số nguyên tố chính xác.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-13T08:00:00Z',
      status: 'graded'
    },
    {
      id: 'sub-20',
      assignmentId: 'asg-06',
      studentId: 'stu-02',
      studentName: 'Trần Bảo Linh',
      studentCode: 'HS-0602',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-11T18:45:00Z',
      content: 'Em nộp bài kiểm tra 15 phút tìm BCNN và bài toán xếp hàng.',
      attachmentName: 'BaoLinh_15p_BCNN.pdf',
      score: 10,
      gradePublished: true,
      publishedAt: '2026-11-13T08:05:00Z',
      feedback: 'Hoàn hảo, giải thích điều kiện bài toán thực tế rất chặt chẽ.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-13T08:05:00Z',
      status: 'graded'
    },
    {
      id: 'sub-21',
      assignmentId: 'asg-06',
      studentId: 'stu-03',
      studentName: 'Lê Hoàng Nam',
      studentCode: 'HS-0603',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-12T20:30:00Z',
      content: 'Em nộp bài kiểm tra 15 phút ạ.',
      attachmentName: 'HoangNam_15p.pdf',
      score: 4.5,
      gradePublished: true,
      publishedAt: '2026-11-13T08:15:00Z',
      feedback: 'Cần ôn lại cách phân tích thừa số nguyên tố và tìm BCNN.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-13T08:15:00Z',
      status: 'graded'
    },
    {
      id: 'sub-22',
      assignmentId: 'asg-06',
      studentId: 'stu-04',
      studentName: 'Phạm Thu Trang',
      studentCode: 'HS-0604',
      attemptNumber: 1,
      isEffective: true,
      submittedAt: '2026-11-11T19:30:00Z',
      content: 'Em gửi bài kiểm tra 15 phút môn Toán.',
      attachmentName: 'ThuTrang_15p.pdf',
      score: 9.0,
      gradePublished: true,
      publishedAt: '2026-11-13T08:20:00Z',
      feedback: 'Bài làm tốt, trình bày rõ ràng.',
      gradedBy: 'Cô Trần Thị Mai Phương',
      gradedAt: '2026-11-13T08:20:00Z',
      status: 'graded'
    }
  ];

  // Objective question answers for auto-grading & wrong-question analytics
  const submission_answers: SubmissionAnswer[] = [
    // asg-01 stu-01 (3/3 right)
    { id: 'sa-1', submissionId: 'sub-01', assignmentId: 'asg-01', questionId: 'aq-01-1', answerValue: '0', isCorrect: true, autoPoints: 2 },
    { id: 'sa-2', submissionId: 'sub-01', assignmentId: 'asg-01', questionId: 'aq-01-2', answerValue: '0', isCorrect: true, autoPoints: 2 },
    { id: 'sa-3', submissionId: 'sub-01', assignmentId: 'asg-01', questionId: 'aq-01-3', answerValue: '1', isCorrect: true, autoPoints: 2 },
    // asg-01 stu-02 (3/3 right)
    { id: 'sa-4', submissionId: 'sub-02', assignmentId: 'asg-01', questionId: 'aq-01-1', answerValue: '0', isCorrect: true, autoPoints: 2 },
    { id: 'sa-5', submissionId: 'sub-02', assignmentId: 'asg-01', questionId: 'aq-01-2', answerValue: '0', isCorrect: true, autoPoints: 2 },
    { id: 'sa-6', submissionId: 'sub-02', assignmentId: 'asg-01', questionId: 'aq-01-3', answerValue: '1', isCorrect: true, autoPoints: 2 },
    // asg-01 stu-03 attempt 2 (not yet auto-graded)
    { id: 'sa-7', submissionId: 'sub-04', assignmentId: 'asg-01', questionId: 'aq-01-1', answerValue: '0' },
    { id: 'sa-8', submissionId: 'sub-04', assignmentId: 'asg-01', questionId: 'aq-01-2', answerValue: '0' },
    { id: 'sa-9', submissionId: 'sub-04', assignmentId: 'asg-01', questionId: 'aq-01-3', answerValue: '3' },
    // asg-01 stu-04 (3/3 right)
    { id: 'sa-10', submissionId: 'sub-05', assignmentId: 'asg-01', questionId: 'aq-01-1', answerValue: '0', isCorrect: true, autoPoints: 2 },
    { id: 'sa-11', submissionId: 'sub-05', assignmentId: 'asg-01', questionId: 'aq-01-2', answerValue: '0', isCorrect: true, autoPoints: 2 },
    { id: 'sa-12', submissionId: 'sub-05', assignmentId: 'asg-01', questionId: 'aq-01-3', answerValue: '1', isCorrect: true, autoPoints: 2 },
    // asg-01 stu-06 (ready for auto-grade!)
    { id: 'sa-13', submissionId: 'sub-06', assignmentId: 'asg-01', questionId: 'aq-01-1', answerValue: '0' },
    { id: 'sa-14', submissionId: 'sub-06', assignmentId: 'asg-01', questionId: 'aq-01-2', answerValue: '1' },
    { id: 'sa-15', submissionId: 'sub-06', assignmentId: 'asg-01', questionId: 'aq-01-3', answerValue: '0' },
    // asg-01 stu-08
    { id: 'sa-16', submissionId: 'sub-07', assignmentId: 'asg-01', questionId: 'aq-01-1', answerValue: '0', isCorrect: true, autoPoints: 2 },
    { id: 'sa-17', submissionId: 'sub-07', assignmentId: 'asg-01', questionId: 'aq-01-2', answerValue: '0', isCorrect: true, autoPoints: 2 },
    { id: 'sa-18', submissionId: 'sub-07', assignmentId: 'asg-01', questionId: 'aq-01-3', answerValue: '2', isCorrect: false, autoPoints: 0 },
    // asg-04 stu-60 & stu-61
    { id: 'sa-19', submissionId: 'sub-14', assignmentId: 'asg-04', questionId: 'aq-04-1', answerValue: '1' },
    { id: 'sa-20', submissionId: 'sub-14', assignmentId: 'asg-04', questionId: 'aq-04-2', answerValue: '1' },
    { id: 'sa-21', submissionId: 'sub-15', assignmentId: 'asg-04', questionId: 'aq-04-1', answerValue: '1' },
    { id: 'sa-22', submissionId: 'sub-15', assignmentId: 'asg-04', questionId: 'aq-04-2', answerValue: '2' }
  ];

  const submission_files: SubmissionFile[] = submissions
    .filter(s => Boolean(s.attachmentName))
    .map(s => ({
      id: `file-${s.id}`,
      submissionId: s.id,
      assignmentId: s.assignmentId,
      studentId: s.studentId,
      fileName: s.attachmentName!,
      originalName: s.attachmentName!,
      fileSizeBytes: 0,
      mimeType: s.attachmentName!.endsWith('.pdf')
        ? 'application/pdf'
        : s.attachmentName!.endsWith('.jpg') || s.attachmentName!.endsWith('.jpeg')
        ? 'image/jpeg'
        : s.attachmentName!.endsWith('.png')
        ? 'image/png'
        : 'application/octet-stream',
      url: '',
      available: false,
      uploadedAt: s.submittedAt
    }));

  const grades: GradeEntry[] = submissions
    .filter(s => s.score !== undefined)
    .map(s => ({
      id: `grd-${s.id}`,
      assignmentId: s.assignmentId,
      submissionId: s.id,
      studentId: s.studentId,
      score: s.score!,
      autoGradedScore: s.autoGradedScore,
      manualScore: s.manualScore,
      feedback: s.feedback || '',
      isPublished: s.gradePublished !== false,
      gradedBy: s.gradedBy || 'Cô Trần Thị Mai Phương',
      gradedById: s.assignmentId === 'asg-05' ? 'usr-teacher-2' : 'usr-teacher-1',
      gradedAt: s.gradedAt || s.submittedAt,
      publishedAt: s.gradePublished !== false ? s.publishedAt || s.gradedAt : undefined
    }));

  const grade_revisions: GradeRevision[] = [
    {
      id: 'rev-01',
      gradeId: 'grd-sub-01',
      assignmentId: 'asg-01',
      submissionId: 'sub-01',
      studentId: 'stu-01',
      studentName: 'Nguyễn Văn An',
      previousScore: 9.0,
      newScore: 9.5,
      previousFeedback: 'Bài làm tốt.',
      newFeedback:
        'Bài làm rất cẩn thận, lập luận chặt chẽ, câu tự luận trình bày rõ ràng từng bước quy đồng.',
      reason: 'Cộng 0.5 điểm cho cách giải mở rộng hợp lý ở phần tự luận.',
      revisedBy: 'Cô Trần Thị Mai Phương',
      revisedById: 'usr-teacher-1',
      revisedAt: '2026-11-19T11:05:00Z'
    }
  ];

  const assignment_extensions: AssignmentExtension[] = [
    {
      id: 'ext-01',
      assignmentId: 'asg-02',
      scope: 'individual',
      studentId: 'stu-07',
      studentName: 'Đỗ Phương Anh',
      previousDueDate: '2026-11-19T17:00:00Z',
      newDueDate: '2026-11-26T23:59:00Z',
      reason: 'Học sinh nghỉ ốm có giấy phép của phụ huynh, gia hạn riêng 1 tuần.',
      grantedBy: 'Cô Trần Thị Mai Phương',
      grantedById: 'usr-teacher-1',
      grantedAt: '2026-11-18T15:00:00Z'
    }
  ];

  const reminders: AssignmentReminder[] = [
    {
      id: 'rem-01',
      assignmentId: 'asg-02',
      recipientIds: ['stu-03', 'stu-06'],
      recipientNames: ['Lê Hoàng Nam', 'Hoàng Gia Bảo'],
      message:
        'Nhắc các em hoàn thành và nộp bài tập Hình học: Vẽ góc, phân giác góc trong hôm nay để cô chấm điểm.',
      channel: 'in_app',
      sentBy: 'Cô Trần Thị Mai Phương',
      sentById: 'usr-teacher-1',
      sentAt: '2026-11-19T10:00:00Z',
      dedupeKey: 'asg-02:initial-batch'
    }
  ];

  const assignment_events: AssignmentEvent[] = [
    {
      id: 'evt-01',
      assignmentId: 'asg-01',
      type: 'created',
      actorId: 'usr-teacher-1',
      actorName: 'Cô Trần Thị Mai Phương',
      actorRole: 'TEACHER',
      details: 'Giao bài tập "Phiếu bài tập số 4: Phép cộng và trừ phân số nâng cao" cho Lớp 6A1',
      createdAt: '2026-11-16T08:00:00Z'
    },
    {
      id: 'evt-02',
      assignmentId: 'asg-01',
      type: 'grade_published',
      actorId: 'usr-teacher-1',
      actorName: 'Cô Trần Thị Mai Phương',
      actorRole: 'TEACHER',
      details: 'Chấm và công bố điểm cho Nguyễn Văn An (9.5/10), Trần Bảo Linh (10/10)',
      createdAt: '2026-11-19T09:20:00Z'
    },
    {
      id: 'evt-03',
      assignmentId: 'asg-01',
      type: 'grade_revised',
      actorId: 'usr-teacher-1',
      actorName: 'Cô Trần Thị Mai Phương',
      actorRole: 'TEACHER',
      details: 'Điều chỉnh điểm Nguyễn Văn An (Lý do: Cộng 0.5 điểm cách giải mở rộng)',
      beforeVal: '9.0',
      afterVal: '9.5',
      createdAt: '2026-11-19T11:05:00Z'
    },
    {
      id: 'evt-04',
      assignmentId: 'asg-01',
      type: 'resubmitted',
      actorId: 'stu-03',
      actorName: 'Lê Hoàng Nam',
      actorRole: 'STUDENT',
      details: 'Học sinh nộp lại bài làm lần 2 (Lần nộp hiệu lực mới nhất)',
      createdAt: '2026-11-20T19:45:00Z'
    },
    {
      id: 'evt-05',
      assignmentId: 'asg-02',
      type: 'extended_individual',
      actorId: 'usr-teacher-1',
      actorName: 'Cô Trần Thị Mai Phương',
      actorRole: 'TEACHER',
      details: 'Gia hạn riêng cho Đỗ Phương Anh đến 26/11/2026 (Không đổi hạn chung của lớp)',
      beforeVal: '2026-11-19T17:00:00Z',
      afterVal: '2026-11-26T23:59:00Z',
      createdAt: '2026-11-18T15:00:00Z'
    },
    {
      id: 'evt-06',
      assignmentId: 'asg-02',
      type: 'revision_requested',
      actorId: 'usr-teacher-1',
      actorName: 'Cô Trần Thị Mai Phương',
      actorRole: 'TEACHER',
      details: 'Yêu cầu Vũ Minh Khôi làm lại / chụp rõ nét thước đo góc',
      createdAt: '2026-11-20T16:00:00Z'
    }
  ];

  return {
    assignments,
    assignment_targets,
    assignment_questions,
    submissions,
    submission_answers,
    submission_files,
    staged_submission_files: [],
    grades,
    grade_revisions,
    assignment_extensions,
    reminders,
    assignment_events,
    class_enrollments,
    users
  };
}

let cachedDb: AssignmentsDatabaseState | null = null;

export function loadAssignmentsDb(): AssignmentsDatabaseState {
  if (cachedDb) return cachedDb;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as AssignmentsDatabaseState;
      if (parsed && Array.isArray(parsed.assignments)) {
        if (!Array.isArray(parsed.staged_submission_files)) {
          parsed.staged_submission_files = [];
        }
        cachedDb = parsed;
        return cachedDb;
      }
    }
  } catch (err) {
    console.warn('[AssignmentsDB] Failed to read disk DB, re-seeding:', err);
  }
  cachedDb = buildInitialSeedState();
  saveAssignmentsDb(cachedDb);
  return cachedDb;
}

export function resetAssignmentsDbCache(): void {
  cachedDb = null;
}

export function saveAssignmentsDb(next: AssignmentsDatabaseState): void {
  cachedDb = next;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp-${process.pid}`;
    fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('[AssignmentsDB] Failed to write disk DB:', err);
  }
}

export function canUserAccessAssignment(user: ServerUserRecord, asg: Assignment): boolean {
  if (asg.deletedAt && user.role !== 'ADMIN') return false;
  if (user.role === 'ADMIN') return true;
  if (user.role === 'TEACHER') {
    return (
      user.assignedClassIds.includes(asg.classId) ||
      asg.teacherId === user.id
    );
  }
  if (user.role === 'STUDENT') {
    const allowedStatus = asg.status === 'published' || asg.status === 'closed';
    return allowedStatus && user.assignedClassIds.includes(asg.classId);
  }
  if (user.role === 'PARENT') {
    const allowedStatus = asg.status === 'published' || asg.status === 'closed';
    return allowedStatus && user.assignedClassIds.includes(asg.classId);
  }
  return false;
}

export function getEffectiveSubmissionsForAssignment(
  asg: Assignment,
  allSubmissions: Submission[]
): Map<string, Submission> {
  const subs = allSubmissions.filter(s => s.assignmentId === asg.id);
  const byStudent = new Map<string, Submission[]>();
  for (const s of subs) {
    const list = byStudent.get(s.studentId) || [];
    list.push(s);
    byStudent.set(s.studentId, list);
  }

  const effectiveMap = new Map<string, Submission>();
  for (const [studentId, list] of byStudent.entries()) {
    const sorted = [...list].sort((a, b) => {
      if (asg.effectiveSubmissionRule === 'highest') {
        const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
        if (scoreDiff !== 0) return scoreDiff;
      }
      const attemptDiff = (b.attemptNumber ?? 1) - (a.attemptNumber ?? 1);
      if (attemptDiff !== 0) return attemptDiff;
      return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
    });
    effectiveMap.set(studentId, sorted[0]);
  }
  return effectiveMap;
}

export function computeServerAssignmentAnalytics(
  asg: Assignment,
  db: AssignmentsDatabaseState
): AssignmentAnalytics {
  const enrolled = db.class_enrollments.filter(
    e => e.classId === asg.classId && e.status === 'active'
  );
  const effectiveMap = getEffectiveSubmissionsForAssignment(asg, db.submissions);
  const effectiveDueDefault = new Date(asg.dueDate).getTime();

  let onTimeCount = 0;
  let lateCount = 0;
  let gradedCount = 0;
  let publishedGradeCount = 0;
  let pendingGradeCount = 0;
  let needsRevisionCount = 0;
  const scores: number[] = [];
  const studentsNeedingSupport: AssignmentAnalytics['studentsNeedingSupport'] = [];

  for (const stu of enrolled) {
    const sub = effectiveMap.get(stu.studentId);
    if (!sub) {
      if (asg.status === 'published' && effectiveDueDefault < Date.now()) {
        studentsNeedingSupport.push({
          studentId: stu.studentId,
          studentName: stu.studentName,
          studentCode: stu.studentCode,
          reason: 'Chưa nộp sau hạn chung'
        });
      }
      continue;
    }

    const individualExt = db.assignment_extensions
      .filter(ex => ex.assignmentId === asg.id && ex.scope === 'individual' && ex.studentId === stu.studentId)
      .sort((a, b) => new Date(b.grantedAt).getTime() - new Date(a.grantedAt).getTime())[0];

    const stuDueMs = individualExt
      ? new Date(individualExt.newDueDate).getTime()
      : effectiveDueDefault;
    const subMs = new Date(sub.submittedAt).getTime();
    const isLate = sub.status === 'late' || (!Number.isNaN(stuDueMs) && subMs > stuDueMs);

    if (isLate) lateCount += 1;
    else onTimeCount += 1;

    if (sub.status === 'needs_revision') {
      needsRevisionCount += 1;
      studentsNeedingSupport.push({
        studentId: stu.studentId,
        studentName: stu.studentName,
        studentCode: stu.studentCode,
        reason: 'Cần làm lại bài'
      });
    } else if (sub.status === 'graded' && sub.score !== undefined) {
      gradedCount += 1;
      if (sub.gradePublished !== false) publishedGradeCount += 1;
      scores.push(sub.score);
      if (sub.score < asg.maxScore * 0.5) {
        studentsNeedingSupport.push({
          studentId: stu.studentId,
          studentName: stu.studentName,
          studentCode: stu.studentCode,
          reason: 'Điểm dưới trung bình',
          score: sub.score
        });
      }
    } else {
      pendingGradeCount += 1;
    }
  }

  const submittedCount = effectiveMap.size;
  const totalTargetStudents = Math.max(enrolled.length, submittedCount);
  const unsubmittedCount = Math.max(0, totalTargetStudents - submittedCount);
  const completionRatePercent =
    totalTargetStudents > 0 ? Math.round((submittedCount / totalTargetStudents) * 100) : 0;

  const avgScore =
    scores.length > 0
      ? Number((scores.reduce((sum, v) => sum + v, 0) / scores.length).toFixed(2))
      : null;
  const maxAchievedScore = scores.length > 0 ? Math.max(...scores) : null;
  const minAchievedScore = scores.length > 0 ? Math.min(...scores) : null;

  const bucketDefs = [
    { bucket: '0 – 4.9', min: 0, max: 4.999 },
    { bucket: '5.0 – 6.4', min: 5, max: 6.499 },
    { bucket: '6.5 – 7.9', min: 6.5, max: 7.999 },
    { bucket: '8.0 – 8.9', min: 8, max: 8.999 },
    { bucket: '9.0 – 10', min: 9, max: 100 }
  ];

  const scoreDistribution = bucketDefs.map(b => {
    const count = scores.filter(sc => sc >= b.min && sc <= b.max).length;
    return {
      bucket: b.bucket,
      count,
      percent: scores.length > 0 ? Math.round((count / scores.length) * 100) : 0
    };
  });

  // Wrong rate per question
  const questions = db.assignment_questions
    .filter(q => q.assignmentId === asg.id)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const effectiveSubIds = new Set(Array.from(effectiveMap.values()).map(s => s.id));

  const hardestQuestions: AssignmentQuestionStat[] = questions
    .filter(q => q.type !== 'essay' && q.type !== 'passage')
    .map(q => {
      const ans = db.submission_answers.filter(
        a =>
          a.assignmentId === asg.id &&
          a.questionId === q.id &&
          effectiveSubIds.has(a.submissionId)
      );
      const totalAnswered = ans.length;
      const wrongCount = ans.filter(a => {
        if (typeof a.isCorrect === 'boolean') return !a.isCorrect;
        if (q.correctAnswer === undefined) return false;
        return String(a.answerValue).trim().toUpperCase() !== String(q.correctAnswer).trim().toUpperCase();
      }).length;
      return {
        questionId: q.id,
        orderIndex: q.orderIndex,
        prompt: q.prompt,
        type: q.type,
        totalAnswered,
        wrongCount,
        wrongRatePercent:
          totalAnswered > 0 ? Math.round((wrongCount / totalAnswered) * 100) : 0
      };
    })
    .sort((a, b) => b.wrongRatePercent - a.wrongRatePercent);

  return {
    totalTargetStudents,
    submittedCount,
    onTimeCount,
    lateCount,
    unsubmittedCount,
    gradedCount,
    publishedGradeCount,
    pendingGradeCount,
    needsRevisionCount,
    completionRatePercent,
    avgScore,
    maxAchievedScore,
    minAchievedScore,
    scoreDistribution,
    hardestQuestions,
    studentsNeedingSupport: studentsNeedingSupport.slice(0, 8)
  };
}
