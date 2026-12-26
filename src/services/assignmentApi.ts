import type {
  Assignment,
  AssignmentAnalytics,
  AssignmentEvent,
  AssignmentExtension,
  AssignmentQuestionItem,
  AssignmentReminder,
  ClassEnrollment,
  GradeEntry,
  GradeRevision,
  Submission,
  SubmissionAnswer,
  SubmissionFile,
  User
} from '../types';

export interface AssignmentListItemDTO {
  assignment: Assignment;
  analytics: AssignmentAnalytics;
  effectiveStatus: 'receiving' | 'overdue' | 'closed' | 'draft' | 'scheduled' | 'archived' | 'deleted';
}

export interface AssignmentListKPIs {
  totalAssignments: number;
  receivingCount: number;
  closedCount: number;
  overdueIncompleteCount: number;
  pendingGradeSubmissions: number;
  avgCompletionRate: number;
  studentsNeedingReminder: number;
}

export interface AssignmentListResponse {
  items: AssignmentListItemDTO[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
  kpis: AssignmentListKPIs;
  allowedClassIds: string[];
  userScopeLabel: string;
}

export interface AssignmentDetailBundle {
  assignment: Assignment;
  effectiveStatus: string;
  questions: AssignmentQuestionItem[];
  submissions: Submission[];
  submissionAnswers: SubmissionAnswer[];
  submissionFiles: SubmissionFile[];
  grades: GradeEntry[];
  gradeRevisions: GradeRevision[];
  extensions: AssignmentExtension[];
  reminders: AssignmentReminder[];
  events: AssignmentEvent[];
  enrolledStudents: ClassEnrollment[];
  analytics: AssignmentAnalytics;
}

export class AssignmentApiError extends Error {
  status: number;
  field?: string;
  code?: string;

  constructor(message: string, status = 400, field?: string, code?: string) {
    super(message);
    this.name = 'AssignmentApiError';
    this.status = status;
    this.field = field;
    this.code = code;
  }
}

// Keep signed session token strictly in memory (never localStorage/sessionStorage)
let memoryToken: string | null = null;
let memoryUserId: string | null = null;

async function ensureSessionToken(user: User | null): Promise<string> {
  if (!user) {
    throw new AssignmentApiError('Vui lòng đăng nhập để tiếp tục.', 401);
  }
  if (memoryToken && memoryUserId === user.id) {
    return memoryToken;
  }
  const resp = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: user.id,
      email: user.email,
      name: user.name
    })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.token) {
    throw new AssignmentApiError(
      data.error || 'Không thể thiết lập phiên làm việc với máy chủ.',
      resp.status
    );
  }
  memoryToken = data.token as string;
  memoryUserId = user.id;
  return memoryToken;
}

export function clearMemorySession(): void {
  memoryToken = null;
  memoryUserId = null;
}

async function apiFetch<T>(
  user: User | null,
  url: string,
  init: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const token = await ensureSessionToken(user);
  const resp = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`
    }
  });

  if (resp.status === 401 && retryOn401) {
    memoryToken = null;
    memoryUserId = null;
    return apiFetch<T>(user, url, init, false);
  }

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new AssignmentApiError(
      data.error || 'Đã xảy ra lỗi khi xử lý yêu cầu.',
      resp.status,
      data.field,
      data.code
    );
  }
  return data as T;
}

export const AssignmentApi = {
  listAssignments(
    user: User | null,
    params: {
      q?: string;
      classId?: string;
      subject?: string;
      topicId?: string;
      status?: string;
      assignedFrom?: string;
      dueTo?: string;
      submissionFilter?: string;
      sortBy?: string;
      page?: number;
      pageSize?: number;
    }
  ): Promise<AssignmentListResponse> {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        search.set(k, String(v));
      }
    });
    return apiFetch<AssignmentListResponse>(user, `/api/assignments?${search.toString()}`);
  },

  getDetail(user: User | null, assignmentId: string): Promise<AssignmentDetailBundle> {
    return apiFetch<AssignmentDetailBundle>(user, `/api/assignments/${assignmentId}/detail`);
  },

  createAssignment(user: User | null, payload: Partial<Assignment>): Promise<{ assignment: Assignment }> {
    return apiFetch<{ assignment: Assignment }>(user, '/api/assignments', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  updateAssignment(
    user: User | null,
    assignmentId: string,
    payload: Partial<Assignment>
  ): Promise<{ assignment: Assignment }> {
    return apiFetch<{ assignment: Assignment }>(user, `/api/assignments/${assignmentId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },

  duplicateAssignment(
    user: User | null,
    assignmentId: string,
    payload: {
      targetClassId: string;
      title: string;
      scheduledAt?: string;
      dueDate: string;
    }
  ): Promise<{ assignment: Assignment }> {
    return apiFetch<{ assignment: Assignment }>(
      user,
      `/api/assignments/${assignmentId}/duplicate`,
      {
        method: 'POST',
        body: JSON.stringify(payload)
      }
    );
  },

  extendAssignment(
    user: User | null,
    assignmentId: string,
    payload: {
      scope: 'class' | 'individual';
      studentId?: string;
      newDueDate: string;
      reason: string;
      reopenIfClosed?: boolean;
    }
  ): Promise<{ assignment: Assignment; extension: AssignmentExtension }> {
    return apiFetch<{ assignment: Assignment; extension: AssignmentExtension }>(
      user,
      `/api/assignments/${assignmentId}/extend`,
      {
        method: 'POST',
        body: JSON.stringify(payload)
      }
    );
  },

  transitionStatus(
    user: User | null,
    assignmentId: string,
    action: 'close' | 'reopen' | 'publish' | 'archive' | 'restore'
  ): Promise<{ assignment: Assignment }> {
    return apiFetch<{ assignment: Assignment }>(user, `/api/assignments/${assignmentId}/status`, {
      method: 'POST',
      body: JSON.stringify({ action })
    });
  },

  deleteAssignment(
    user: User | null,
    assignmentId: string
  ): Promise<{ mode: 'soft_deleted' | 'hard_deleted'; assignmentId: string }> {
    return apiFetch<{ mode: 'soft_deleted' | 'hard_deleted'; assignmentId: string }>(
      user,
      `/api/assignments/${assignmentId}`,
      { method: 'DELETE' }
    );
  },

  bulkAction(
    user: User | null,
    assignmentIds: string[],
    action: 'close' | 'archive'
  ): Promise<{
    succeededIds: string[];
    failedItems: { id: string; title: string; reason: string }[];
  }> {
    return apiFetch(user, '/api/assignments/bulk', {
      method: 'POST',
      body: JSON.stringify({ assignmentIds, action })
    });
  },

  autoGradeSubmission(
    user: User | null,
    assignmentId: string,
    submissionId: string
  ): Promise<{
    submission: Submission;
    autoGradedScore: number;
    correctCount: number;
    totalObjective: number;
    answers: SubmissionAnswer[];
  }> {
    return apiFetch(user, `/api/assignments/${assignmentId}/submissions/${submissionId}/auto-grade`, {
      method: 'POST'
    });
  },

  gradeSubmission(
    user: User | null,
    assignmentId: string,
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
  ): Promise<{ submission: Submission; grade?: GradeEntry }> {
    return apiFetch(user, `/api/assignments/${assignmentId}/submissions/${submissionId}/grade`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  sendReminder(
    user: User | null,
    assignmentId: string,
    payload: {
      recipientIds: string[];
      message: string;
      channel?: 'in_app' | 'email_and_app';
    }
  ): Promise<{
    reminder: AssignmentReminder;
    skippedCount: number;
    skippedNames: string[];
  }> {
    return apiFetch(user, `/api/assignments/${assignmentId}/remind`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  uploadSubmissionFile(
    user: User | null,
    assignmentId: string,
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<{
    id: string;
    fileName: string;
    originalName: string;
    extension: string;
    fileSizeBytes: number;
    mimeType: string;
    assignmentId: string;
    studentId: string;
    uploadedAt: string;
  }> {
    return new Promise(async (resolve, reject) => {
      try {
        const token = await ensureSessionToken(user);
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `/api/assignments/${encodeURIComponent(assignmentId)}/files/upload`);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
        xhr.setRequestHeader('X-File-Mime', file.type || 'application/octet-stream');

        xhr.upload.onprogress = evt => {
          if (evt.lengthComputable && onProgress) {
            onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
          }
        };

        xhr.onload = () => {
          let data: Record<string, any> = {};
          try {
            data = JSON.parse(xhr.responseText || '{}');
          } catch {
            data = {};
          }
          if (xhr.status >= 200 && xhr.status < 300 && data.file) {
            if (onProgress) onProgress(100);
            resolve(data.file);
          } else {
            reject(
              new AssignmentApiError(
                data.error || `Không thể tải tệp "${file.name}" lên máy chủ (HTTP ${xhr.status}).`,
                xhr.status,
                undefined,
                data.code
              )
            );
          }
        };

        xhr.onerror = () => {
          reject(
            new AssignmentApiError(
              `Lỗi kết nối mạng khi tải tệp "${file.name}". Vui lòng thử lại.`,
              0
            )
          );
        };

        xhr.send(file);
      } catch (err) {
        reject(
          err instanceof Error
            ? err
            : new AssignmentApiError('Không thể bắt đầu tải tệp lên máy chủ.')
        );
      }
    });
  },

  deleteStagedFile(
    user: User | null,
    assignmentId: string,
    fileId: string
  ): Promise<{ ok: boolean }> {
    return apiFetch(
      user,
      `/api/assignments/${encodeURIComponent(assignmentId)}/files/staged/${encodeURIComponent(fileId)}`,
      { method: 'DELETE' }
    );
  },

  async fetchSubmissionFileBlob(
    user: User | null,
    url: string
  ): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
    const token = await ensureSessionToken(user);
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!resp.ok) {
      let msg = 'Không thể tải tệp đính kèm.';
      let code: string | undefined;
      try {
        const data = await resp.json();
        if (data?.error) msg = data.error;
        if (data?.code) code = data.code;
      } catch {
        // non-JSON error
      }
      if (resp.status === 404 && !code) {
        msg = 'Tệp không còn khả dụng';
      }
      throw new AssignmentApiError(msg, resp.status, undefined, code);
    }
    const mimeType = (resp.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (mimeType === 'text/html' || mimeType === 'application/xhtml+xml') {
      throw new AssignmentApiError(
        'Máy chủ trả về trang HTML thay vì tệp đính kèm hợp lệ. Vui lòng thử lại hoặc đăng nhập lại.',
        502,
        undefined,
        'INVALID_MIME_HTML'
      );
    }
    const blob = await resp.blob();
    if (!blob || blob.size === 0) {
      throw new AssignmentApiError('Tệp nhận được đang rỗng hoặc bị lỗi.', 500);
    }
    const headerName = resp.headers.get('X-Original-Filename');
    let fileName = 'tai-lieu';
    if (headerName) {
      try {
        fileName = decodeURIComponent(headerName);
      } catch {
        fileName = headerName;
      }
    }
    return {
      blob,
      fileName,
      mimeType: mimeType || blob.type || 'application/octet-stream'
    };
  },

  fetchSubmissionFilePreviewPages(
    user: User | null,
    previewUrl: string
  ): Promise<
    | { type: 'pdf_images'; pageCount: number; truncated: boolean; pages: string[] }
    | { type: 'docx_text'; paragraphs: Array<{ text: string; isBold: boolean }> }
  > {
    const pagesUrl = previewUrl.endsWith('/preview')
      ? `${previewUrl.slice(0, -'/preview'.length)}/preview-pages`
      : `${previewUrl}/preview-pages`;
    return apiFetch(user, pagesUrl, { method: 'GET' });
  },

  async downloadSubmissionFile(
    user: User | null,
    file: Pick<SubmissionFile, 'fileName' | 'originalName' | 'downloadUrl' | 'available'>
  ): Promise<string> {
    if (file.available === false || !file.downloadUrl) {
      throw new AssignmentApiError('Tệp không còn khả dụng', 404, undefined, 'FILE_UNAVAILABLE');
    }
    const { blob, fileName } = await AssignmentApi.fetchSubmissionFileBlob(
      user,
      file.downloadUrl
    );
    const downloadName = file.originalName || file.fileName || fileName;
    const objectUrl = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = downloadName;
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return downloadName;
    } finally {
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 2500);
    }
  },

  async exportSubmissionWord(
    user: User | null,
    assignmentId: string,
    submissionId: string,
    fallbackName = 'BaiLam_HocSinh.docx'
  ): Promise<string> {
    const url = `/api/assignments/${encodeURIComponent(
      assignmentId
    )}/submissions/${encodeURIComponent(submissionId)}/export-word`;
    const { blob, fileName } = await AssignmentApi.fetchSubmissionFileBlob(user, url);
    const wordMime =
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const typedBlob =
      blob.type === wordMime ? blob : new Blob([blob], { type: wordMime });
    const downloadName = fileName && fileName !== 'tai-lieu' ? fileName : fallbackName;
    const objectUrl = URL.createObjectURL(typedBlob);
    try {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = downloadName;
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return downloadName;
    } finally {
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 2500);
    }
  },

  async exportAllSubmissionsWord(
    user: User | null,
    assignmentId: string,
    mode: 'combined' | 'zip'
  ): Promise<string> {
    const url = `/api/assignments/${encodeURIComponent(
      assignmentId
    )}/export-all-word?mode=${mode}`;
    const { blob, fileName } = await AssignmentApi.fetchSubmissionFileBlob(user, url);
    const expectedMime =
      mode === 'zip'
        ? 'application/zip'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const typedBlob =
      blob.type === expectedMime ? blob : new Blob([blob], { type: expectedMime });
    const fallbackName =
      mode === 'zip' ? 'ToanBoBaiLam.zip' : 'ToanBoBaiLam.docx';
    const downloadName = fileName && fileName !== 'tai-lieu' ? fileName : fallbackName;
    const objectUrl = URL.createObjectURL(typedBlob);
    try {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = downloadName;
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return downloadName;
    } finally {
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 2500);
    }
  },

  submitAssignment(
    user: User | null,
    assignmentId: string,
    payload: { content: string; uploadedFileIds?: string[] }
  ): Promise<{ submission: Submission; files: SubmissionFile[] }> {
    return apiFetch(user, `/api/assignments/${assignmentId}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  recordExported(user: User | null, assignmentId: string): Promise<{ ok: boolean }> {
    return apiFetch(user, `/api/assignments/${assignmentId}/exported`, { method: 'POST' });
  }
};
