import React, { useCallback, useEffect, useState } from 'react';
import {
  Upload,
  CheckCircle2,
  Send,
  Clock,
  AlertCircle,
  RotateCcw,
  FileText,
  Image as ImageIcon,
  Trash2,
  Loader2,
  Eye,
  Download,
  Film,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AssignmentApi, AssignmentDetailBundle } from '../../services/assignmentApi';
import { useToast } from '../../contexts/ToastContext';
import type { Assignment, SubmissionFile } from '../../types';
import { Modal } from '../../components/common/Modal';
import { CyberPanel, CyberButton } from '../../components/cyber';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { formatDateTimeVN } from '../../components/teacher/assignments/assignmentHelpers';
import {
  SubmissionFilePreviewModal,
  formatFileSize,
  getPreviewKind,
} from '../../components/teacher/assignments/SubmissionFilePreviewModal';

const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.docx', '.xlsx', '.pptx'];
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_FILES = 10;

interface UploadingAttachmentItem {
  localId: string;
  fileName: string;
  fileSizeBytes: number;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  serverFileId?: string;
  errorMessage?: string;
}

export const StudentAssignmentsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { success, error: toastError } = useToast();

  const [bundles, setBundles] = useState<AssignmentDetailBundle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Submit Modal
  const [selectedAsg, setSelectedAsg] = useState<Assignment | null>(null);
  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<UploadingAttachmentItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Preview / Download state
  const [previewFile, setPreviewFile] = useState<SubmissionFile | null>(null);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);

  const loadStudentAssignments = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    setLoadError('');
    try {
      const listRes = await AssignmentApi.listAssignments(currentUser, { pageSize: 50 });
      const visibleItems = listRes.items.filter(
        i =>
          i.effectiveStatus !== 'draft' &&
          i.effectiveStatus !== 'scheduled' &&
          i.effectiveStatus !== 'archived'
      );
      const details = await Promise.all(
        visibleItems.map(i => AssignmentApi.getDetail(currentUser, i.assignment.id))
      );
      setBundles(details);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể tải bài tập của bạn.');
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    loadStudentAssignments();
  }, [loadStudentAssignments]);

  const handleOpenSubmit = (bundle: AssignmentDetailBundle) => {
    setSelectedAsg(bundle.assignment);
    const latest = bundle.submissions[0];
    setContent(latest?.content || '');
    setAttachments([]);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (!selectedAsg || !currentUser || fileList.length === 0) return;

    const currentValidCount = attachments.filter(a => a.status !== 'error').length;
    if (currentValidCount + fileList.length > MAX_FILES) {
      toastError(`Mỗi lần nộp chỉ được đính kèm tối đa ${MAX_FILES} tệp.`);
      return;
    }

    for (const file of fileList) {
      const ext = file.name.includes('.')
        ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
        : '';
      const localId = `loc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      if (!ACCEPTED_EXTENSIONS.includes(ext)) {
        toastError(
          `Tệp "${file.name}" không đúng định dạng. Chỉ chấp nhận: JPG, JPEG, PNG, WEBP, PDF, DOCX, XLSX, PPTX.`
        );
        continue;
      }

      if (file.size === 0) {
        toastError(`Tệp "${file.name}" đang rỗng (0 byte).`);
        continue;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        toastError(
          `Tệp "${file.name}" (${formatFileSize(file.size)}) vượt quá giới hạn 15 MB.`
        );
        continue;
      }

      setAttachments(prev => [
        ...prev,
        {
          localId,
          fileName: file.name,
          fileSizeBytes: file.size,
          progress: 1,
          status: 'uploading',
        },
      ]);

      try {
        const uploaded = await AssignmentApi.uploadSubmissionFile(
          currentUser,
          selectedAsg.id,
          file,
          pct => {
            setAttachments(prev =>
              prev.map(item =>
                item.localId === localId ? { ...item, progress: pct } : item
              )
            );
          }
        );
        setAttachments(prev =>
          prev.map(item =>
            item.localId === localId
              ? {
                  ...item,
                  progress: 100,
                  status: 'done',
                  serverFileId: uploaded.id,
                  fileName: uploaded.originalName || uploaded.fileName,
                  fileSizeBytes: uploaded.fileSizeBytes,
                }
              : item
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Tải tệp thất bại.';
        setAttachments(prev =>
          prev.map(item =>
            item.localId === localId
              ? { ...item, status: 'error', errorMessage: msg }
              : item
          )
        );
        toastError(msg);
      }
    }
  };

  const handleRemoveAttachment = async (item: UploadingAttachmentItem) => {
    setAttachments(prev => prev.filter(a => a.localId !== item.localId));
    if (item.serverFileId && selectedAsg && currentUser) {
      try {
        await AssignmentApi.deleteStagedFile(currentUser, selectedAsg.id, item.serverFileId);
      } catch {
        // ignore staged cleanup failure
      }
    }
  };

  const handleDownloadFile = async (file: SubmissionFile) => {
    if (file.available === false || !file.downloadUrl) {
      toastError('Tệp không còn khả dụng. Vui lòng nộp lại bài làm kèm tệp mới.');
      return;
    }
    setDownloadingFileId(file.id);
    try {
      const name = await AssignmentApi.downloadSubmissionFile(currentUser, file);
      success(`Trình duyệt đã tiếp nhận tải xuống: ${name}`);
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể tải tệp đính kèm.');
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleSubmitHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsg || !currentUser) return;

    const stillUploading = attachments.some(a => a.status === 'uploading');
    if (stillUploading) {
      toastError('Vui lòng chờ tất cả tệp đính kèm tải lên hoàn tất trước khi nộp bài.');
      return;
    }

    const failedCount = attachments.filter(a => a.status === 'error').length;
    if (failedCount > 0) {
      toastError('Vui lòng xóa hoặc tải lại các tệp bị lỗi trước khi gửi bài.');
      return;
    }

    const uploadedFileIds = attachments
      .filter(a => a.status === 'done' && a.serverFileId)
      .map(a => a.serverFileId!);

    if (!content.trim() && uploadedFileIds.length === 0) {
      toastError('Vui lòng nhập nội dung bài làm hoặc đính kèm ít nhất một tệp.');
      return;
    }

    setIsSubmitting(true);
    try {
      await AssignmentApi.submitAssignment(currentUser, selectedAsg.id, {
        content: content.trim(),
        uploadedFileIds,
      });
      success(
        `Đã nộp bài tập "${selectedAsg.title}" thành công${
          uploadedFileIds.length > 0 ? ` (${uploadedFileIds.length} tệp đã lưu an toàn)` : ''
        }!`
      );
      setSelectedAsg(null);
      setAttachments([]);
      await loadStudentAssignments();
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể nộp bài tập.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isAnyUploading = attachments.some(a => a.status === 'uploading');

  return (
    <div className="space-y-6 animate-fadeIn">
      <Breadcrumb
        items={[
          { label: 'Cổng Học Sinh', path: '/student/dashboard' },
          { label: 'Bài tập của tôi' },
        ]}
      />

      <div>
        <h1 className="text-2xl font-bold text-[#F4F7FF] tracking-tight">Bài Tập Của Tôi</h1>
        <p className="text-xs text-[#A9BCD5] mt-1">
          Theo dõi hạn nộp, gia hạn cá nhân, nộp bài trực tuyến kèm nhiều tệp và xem điểm sau khi giáo viên công bố
        </p>
      </div>

      {loadError && (
        <div className="p-3.5 rounded-xl bg-[#FF4D9D]/10 border border-[#FF4D9D]/40 text-xs text-[#FF6BB0] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map(n => (
            <div
              key={n}
              className="h-36 rounded-xl bg-[#0B1724] border border-[#245078]/60 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {bundles.map(bundle => {
            const asg = bundle.assignment;
            const myAttempts = bundle.submissions;
            const effectiveSub =
              myAttempts.find(s => s.isEffective) || myAttempts[0] || null;
            const effectiveFiles = effectiveSub
              ? (bundle.submissionFiles || []).filter(
                  f => f.submissionId === effectiveSub.id
                )
              : [];
            const hasUnavailableLegacyFile = effectiveFiles.some(
              f => f.available === false || !f.downloadUrl
            );
            const myExtension = bundle.extensions.find(
              e =>
                e.scope === 'individual' &&
                e.studentId === (currentUser?.studentId || 'stu-01')
            );
            const effectiveDue = myExtension ? myExtension.newDueDate : asg.dueDate;
            const isPastDue = new Date(effectiveDue).getTime() < Date.now();
            const isClosed = asg.status === 'closed';
            const canSubmit =
              !isClosed &&
              (hasUnavailableLegacyFile ||
                ((!isPastDue || asg.allowLateSubmission !== false) &&
                  (!effectiveSub ||
                    effectiveSub.status === 'needs_revision' ||
                    (asg.allowResubmission !== false &&
                      myAttempts.length < (asg.maxAttempts || 3)))));

            // Respect unpublished grade protection strictly
            const isPublishedGrade =
              effectiveSub &&
              effectiveSub.status === 'graded' &&
              effectiveSub.gradePublished !== false &&
              effectiveSub.score !== undefined;

            return (
              <CyberPanel key={asg.id} surface="card" hoverable padding="md" className="space-y-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      {asg.code && (
                        <span className="text-[10px] font-tech font-bold text-[#20DDF2] bg-[#06111D] border border-[#245078] px-2 py-0.5 rounded">
                          {asg.code}
                        </span>
                      )}
                      <span className="text-[10px] font-bold text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/40 px-2 py-0.5 rounded uppercase">
                        {asg.subject}
                      </span>
                      <span className="text-xs text-[#65BFFF] font-mono tabular-nums">
                        Hạn nộp: {formatDateTimeVN(effectiveDue)}
                      </span>
                      {myExtension && (
                        <span className="text-[10px] font-bold text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/40 px-2 py-0.5 rounded">
                          Được gia hạn riêng
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-[#F4F7FF]">{asg.title}</h3>
                  </div>

                  {isClosed ? (
                    <span className="px-3 py-1 rounded-lg text-xs font-bold bg-[#96A3B8]/15 text-[#A9BCD5] border border-[#96A3B8]/35">
                      Đã đóng nhận
                    </span>
                  ) : effectiveSub?.status === 'needs_revision' ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-[#FF4D9D]/15 text-[#FF6BB0] border border-[#FF4D9D]/40">
                      <RotateCcw className="w-3.5 h-3.5" /> Cần làm lại
                    </span>
                  ) : isPublishedGrade ? (
                    <span className="px-3 py-1 rounded-lg text-xs font-bold bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/40 tabular-nums">
                      ✓ Đã công bố: {effectiveSub.score}/{asg.maxScore} điểm
                    </span>
                  ) : effectiveSub ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-[#367CFF]/15 text-[#65BFFF] border border-[#367CFF]/40">
                      <Clock className="w-3.5 h-3.5" /> Đã nộp (Chờ công bố điểm)
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-lg text-xs font-bold bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40">
                      Chưa nộp bài
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#A9BCD5] bg-[#081A35] p-3.5 rounded-xl border border-[#245078] leading-relaxed">
                  {asg.description}
                </p>

                {effectiveFiles.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[11px] font-semibold text-[#A9BCD5] block">
                      Tệp đã đính kèm ở lần nộp gần nhất ({effectiveFiles.length}):
                    </span>
                    {effectiveFiles.map(file => {
                      const isAvail = file.available !== false && Boolean(file.downloadUrl);
                      const kind = getPreviewKind(file);
                      return (
                        <div
                          key={file.id}
                          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${
                            isAvail
                              ? 'bg-[#0D2240] border-[#00D9FF]/35'
                              : 'bg-[#1A1326] border-[#FF4D9D]/40'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            {kind === 'image' ? (
                              <ImageIcon className={`w-4 h-4 shrink-0 ${isAvail ? 'text-[#00D9FF]' : 'text-[#FF6BB0]'}`} />
                            ) : kind === 'video' ? (
                              <Film className={`w-4 h-4 shrink-0 ${isAvail ? 'text-[#00D9FF]' : 'text-[#FF6BB0]'}`} />
                            ) : (
                              <FileText className={`w-4 h-4 shrink-0 ${isAvail ? 'text-[#00D9FF]' : 'text-[#FF6BB0]'}`} />
                            )}
                            <span className="text-[#F4F7FF] truncate">
                              {file.originalName || file.fileName}
                            </span>
                            {isAvail && (
                              <span className="text-[10px] text-[#96A3B8] font-mono shrink-0">
                                ({formatFileSize(file.fileSizeBytes)})
                              </span>
                            )}
                            {isAvail && file.isDemo && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#F5E900]/15 border border-[#F5E900]/40 text-[#F5E900] shrink-0">
                                {file.demoLabel || 'Bài làm mẫu – Dữ liệu demo'}
                              </span>
                            )}
                          </div>
                          {isAvail ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewFile(file)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#081A35] border border-[#00D9FF]/40 text-[#00D9FF] hover:bg-[#00D9FF]/15 text-[11px] font-semibold cursor-pointer"
                              >
                                <Eye className="w-3 h-3" /> Xem trước
                              </button>
                              <button
                                type="button"
                                disabled={downloadingFileId === file.id}
                                onClick={() => handleDownloadFile(file)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#00D9FF]/15 border border-[#00D9FF]/40 text-[#F4F7FF] hover:bg-[#00D9FF]/25 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                              >
                                {downloadingFileId === file.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Download className="w-3 h-3" />
                                )}
                                Tải xuống
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-[#FF6BB0] shrink-0">
                              Tệp không còn khả dụng — vui lòng nộp lại
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {effectiveSub?.status === 'needs_revision' && effectiveSub.feedback && (
                  <div className="p-3.5 bg-[#FF4D9D]/10 border border-[#FF4D9D]/40 rounded-xl text-xs text-[#F4F7FF]">
                    <span className="font-bold text-[#FF6BB0] block mb-1">
                      Yêu cầu chỉnh sửa từ giáo viên:
                    </span>
                    <p className="text-[#A9BCD5]">{effectiveSub.feedback}</p>
                  </div>
                )}

                {isPublishedGrade && (
                  <div className="p-3.5 bg-[#18D9A0]/10 border border-[#18D9A0]/40 rounded-xl text-xs text-[#F4F7FF]">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold flex items-center gap-1.5 text-[#18D9A0]">
                        <CheckCircle2 className="w-4 h-4" /> Nhận xét của{' '}
                        {effectiveSub.gradedBy || 'Giáo viên'}:
                      </span>
                      <span className="font-mono font-bold text-[#18D9A0] text-sm tabular-nums">
                        {effectiveSub.score} / {asg.maxScore} điểm
                      </span>
                    </div>
                    <p className="italic text-[#A9BCD5]">
                      {effectiveSub.feedback || 'Hoàn thành tốt.'}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-[#96A3B8]">
                    Đã nộp: {myAttempts.length}/{asg.maxAttempts || 3} lần cho phép
                  </span>
                  {canSubmit && (
                    <CyberButton
                      variant={effectiveSub && !hasUnavailableLegacyFile ? 'outline' : 'primary'}
                      size="sm"
                      icon={<Upload className="w-3.5 h-3.5" />}
                      onClick={() => handleOpenSubmit(bundle)}
                    >
                      {hasUnavailableLegacyFile
                        ? 'Nộp lại kèm tệp mới'
                        : effectiveSub
                        ? 'Nộp lại bài làm'
                        : 'Nộp bài tập'}
                    </CyberButton>
                  )}
                </div>
              </CyberPanel>
            );
          })}
        </div>
      )}

      {/* Submit Homework Modal */}
      {selectedAsg && (
        <Modal
          isOpen={!!selectedAsg}
          onClose={() => !isSubmitting && setSelectedAsg(null)}
          title={`Nộp Bài: ${selectedAsg.title}`}
          maxWidth="lg"
        >
          <form onSubmit={handleSubmitHomework} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                Nội dung câu trả lời / Lời giải chi tiết
              </label>
              <textarea
                rows={4}
                value={content}
                onChange={e => setContent(e.target.value)}
                placeholder="Trình bày lời giải các bài tập hoặc ghi chú gửi thầy cô..."
                className="w-full text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] placeholder-[#A9BCD5]/60 rounded-xl p-3 outline-none focus:border-[#00D9FF] leading-relaxed"
              />
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-[#F4F7FF]">
                Đính kèm nhiều tệp bài làm (JPG, JPEG, PNG, WEBP, PDF, DOCX, XLSX, PPTX · tối đa 15 MB/tệp)
              </label>
              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.pptx"
                onChange={handleFilesSelected}
                className="w-full text-xs text-[#A9BCD5] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-[#00D9FF]/40 file:text-xs file:font-semibold file:bg-[#081A35] file:text-[#00D9FF] hover:file:bg-[#16365B] cursor-pointer"
              />

              {attachments.length > 0 && (
                <div className="space-y-2 pt-1">
                  {attachments.map(item => (
                    <div
                      key={item.localId}
                      className={`p-2.5 rounded-lg border text-xs space-y-1.5 ${
                        item.status === 'done'
                          ? 'bg-[#08222C] border-[#18D9A0]/45'
                          : item.status === 'error'
                          ? 'bg-[#261220] border-[#FF4D9D]/50'
                          : 'bg-[#081A35] border-[#00D9FF]/45'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {item.status === 'uploading' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00D9FF] shrink-0" />
                          ) : item.status === 'done' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#18D9A0] shrink-0" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-[#FF6BB0] shrink-0" />
                          )}
                          <span className="text-[#F4F7FF] truncate">{item.fileName}</span>
                          <span className="text-[10px] text-[#96A3B8] font-mono shrink-0">
                            {formatFileSize(item.fileSizeBytes)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(item)}
                          className="p-1 text-[#A9BCD5] hover:text-[#FF6BB0] cursor-pointer shrink-0"
                          title="Xóa tệp"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {item.status === 'uploading' && (
                        <div className="space-y-1">
                          <div className="w-full h-1.5 bg-[#0B1724] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#00D9FF] transition-all duration-150"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-[#00D9FF] font-mono">
                            Đang tải lên... {item.progress}%
                          </span>
                        </div>
                      )}

                      {item.status === 'done' && (
                        <span className="text-[10px] text-[#18D9A0] font-medium block">
                          ✓ Đã tải lên máy chủ an toàn (100%)
                        </span>
                      )}

                      {item.status === 'error' && (
                        <span className="text-[10px] text-[#FF6BB0] block">
                          {item.errorMessage || 'Không thể tải tệp lên.'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#245078]">
              <CyberButton
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting}
                onClick={() => setSelectedAsg(null)}
              >
                Hủy
              </CyberButton>
              <CyberButton
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSubmitting || isAnyUploading}
                icon={<Send className="w-3.5 h-3.5" />}
              >
                {isSubmitting
                  ? 'Đang nộp bài...'
                  : isAnyUploading
                  ? 'Đang tải tệp...'
                  : 'Gửi Bài Làm'}
              </CyberButton>
            </div>
          </form>
        </Modal>
      )}

      <SubmissionFilePreviewModal
        isOpen={Boolean(previewFile)}
        user={currentUser}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onDownloadSuccess={name => success(`Trình duyệt đã tiếp nhận tải xuống: ${name}`)}
        onDownloadError={msg => toastError(msg)}
      />
    </div>
  );
};
