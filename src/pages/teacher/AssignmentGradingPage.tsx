import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  FileText,
  ArrowLeft,
  Download,
  Eye,
  Sparkles,
  Check,
  AlertCircle,
  Loader2,
  Image as ImageIcon,
  Film,
  FileDown,
  FolderArchive,
  ChevronDown,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { AssignmentApi } from '../../services/assignmentApi';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { Assignment, Submission, SubmissionFile } from '../../types';
import { CyberPanel, CyberButton, Breadcrumb } from '../../components/cyber';
import {
  SubmissionFilePreviewModal,
  formatFileSize,
  getPreviewKind,
} from '../../components/teacher/assignments/SubmissionFilePreviewModal';
import { formatDateTimeVN } from '../../components/teacher/assignments/assignmentHelpers';

export const AssignmentGradingPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { success, info, error: toastError } = useToast();

  const [assignment, setAssignment] = useState<Assignment | null>(() => {
    const all = StorageService.getAssignments();
    return all.find(a => a.id === id) || all[0] || null;
  });

  const [submissions, setSubmissions] = useState<Submission[]>(() => {
    const all = StorageService.getSubmissions();
    const forThis = all.filter(s => s.assignmentId === (id || assignment?.id));
    return forThis.length > 0 ? forThis : [];
  });

  const [submissionFiles, setSubmissionFiles] = useState<SubmissionFile[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [usingServerData, setUsingServerData] = useState<boolean>(false);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<SubmissionFile | null>(null);

  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>('');
  const [score, setScore] = useState<number>(9.0);
  const [feedback, setFeedback] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isExportingSingle, setIsExportingSingle] = useState<boolean>(false);
  const [isExportingBulk, setIsExportingBulk] = useState<boolean>(false);
  const [bulkMenuOpen, setBulkMenuOpen] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    const targetId = id || assignment?.id;
    if (!targetId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const detail = await AssignmentApi.getDetail(currentUser, targetId);
      setAssignment(detail.assignment);
      setSubmissions(detail.submissions);
      setSubmissionFiles(detail.submissionFiles || []);
      setUsingServerData(true);

      const first =
        detail.submissions.find(s => s.id === selectedSubmissionId) ||
        detail.submissions[0];
      if (first) {
        setSelectedSubmissionId(first.id);
        setScore(first.score ?? 8.5);
        setFeedback(first.feedback || '');
      }
    } catch {
      // Fallback to local records only when server record is unavailable
      setUsingServerData(false);
      const localAsgs = StorageService.getAssignments();
      const found = localAsgs.find(a => a.id === targetId) || localAsgs[0] || null;
      setAssignment(found);
      const localSubs = StorageService.getSubmissions().filter(
        s => s.assignmentId === found?.id
      );
      setSubmissions(localSubs);
      setSubmissionFiles([]);
      const first = localSubs[0];
      if (first) {
        setSelectedSubmissionId(first.id);
        setScore(first.score ?? 8.5);
        setFeedback(first.feedback || '');
      }
    } finally {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, currentUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedSub =
    submissions.find(s => s.id === selectedSubmissionId) || submissions[0] || null;

  const filesForSelectedSub: SubmissionFile[] = React.useMemo(() => {
    if (!selectedSub) return [];
    const matched = submissionFiles.filter(f => f.submissionId === selectedSub.id);
    if (matched.length > 0) return matched;
    if (selectedSub.attachmentName) {
      // Legacy metadata-only record with no stored file binary
      return [
        {
          id: `legacy-${selectedSub.id}`,
          submissionId: selectedSub.id,
          assignmentId: selectedSub.assignmentId,
          studentId: selectedSub.studentId,
          fileName: selectedSub.attachmentName,
          originalName: selectedSub.attachmentName,
          fileSizeBytes: 0,
          mimeType: 'application/octet-stream',
          url: '',
          available: false,
          uploadedAt: selectedSub.submittedAt,
        },
      ];
    }
    return [];
  }, [selectedSub, submissionFiles]);

  const handleSelectSub = (sub: Submission) => {
    setSelectedSubmissionId(sub.id);
    setScore(sub.score ?? 8.5);
    setFeedback(sub.feedback || '');
  };

  const handleDownloadFile = async (file: SubmissionFile) => {
    if (file.available === false || !file.downloadUrl) {
      toastError('Tệp không còn khả dụng. Học sinh cần nộp lại tệp bài làm.');
      return;
    }
    setDownloadingFileId(file.id);
    try {
      const savedName = await AssignmentApi.downloadSubmissionFile(currentUser, file);
      success(`Trình duyệt đã tiếp nhận tải xuống: ${savedName}`);
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể tải xuống tệp đính kèm.');
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleExportSingleWord = async () => {
    if (!assignment || !selectedSub) return;
    if (!usingServerData) {
      toastError('Chức năng xuất Word cần kết nối máy chủ bài tập.');
      return;
    }
    setIsExportingSingle(true);
    try {
      const savedName = await AssignmentApi.exportSubmissionWord(
        currentUser,
        assignment.id,
        selectedSub.id
      );
      success(`Đã xuất file Word: ${savedName}`);
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể xuất file Word.');
    } finally {
      setIsExportingSingle(false);
    }
  };

  const handleExportAllWord = async (mode: 'combined' | 'zip') => {
    setBulkMenuOpen(false);
    if (!assignment) return;
    if (!usingServerData) {
      toastError('Chức năng xuất toàn bộ bài làm cần kết nối máy chủ bài tập.');
      return;
    }
    if (submissions.length === 0) {
      toastError('Chưa có bài nộp nào để xuất.');
      return;
    }
    setIsExportingBulk(true);
    try {
      const savedName = await AssignmentApi.exportAllSubmissionsWord(
        currentUser,
        assignment.id,
        mode
      );
      success(
        mode === 'zip'
          ? `Đã xuất gói ZIP gồm ${submissions.length} bài làm: ${savedName}`
          : `Đã xuất toàn bộ bài làm ra file Word: ${savedName}`
      );
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể xuất toàn bộ bài làm.');
    } finally {
      setIsExportingBulk(false);
    }
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSub || !assignment) return;
    setIsSaving(true);
    try {
      if (usingServerData) {
        const res = await AssignmentApi.gradeSubmission(
          currentUser,
          assignment.id,
          selectedSub.id,
          {
            mode: 'publish',
            score,
            feedback,
          }
        );
        setSubmissions(prev =>
          prev.map(s => (s.id === selectedSub.id ? res.submission : s))
        );
      } else {
        const updated = submissions.map(s =>
          s.id === selectedSub.id
            ? {
                ...s,
                score,
                feedback,
                status: 'graded' as const,
                gradedBy: currentUser?.name || 'Cô Trần Thị Mai Phương',
                gradedAt: new Date().toISOString(),
              }
            : s
        );
        setSubmissions(updated);
        const allSubs = StorageService.getSubmissions();
        const merged = allSubs.map(s => updated.find(u => u.id === s.id) || s);
        StorageService.setSubmissions(merged);
      }

      StorageService.addAuditLog({
        userName: currentUser?.name || 'Cô Trần Thị Mai Phương',
        userRole: currentUser?.role || 'TEACHER',
        action: 'Chấm điểm bài tập',
        entity: 'Submission',
        entityId: selectedSub.id,
        details: `Chấm ${score} điểm cho học sinh ${selectedSub.studentName}`,
      });

      success(`Đã lưu điểm ${score} cho học sinh ${selectedSub.studentName}`);
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Không thể lưu điểm bài làm.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAiFeedback = () => {
    if (score >= 9.0) {
      setFeedback(
        'Bài làm xuất sắc! Tư duy logic sáng tạo, lập luận chặt chẽ và không có lỗi tính toán. Tiếp tục phát huy nhé!'
      );
    } else if (score >= 7.0) {
      setFeedback(
        'Bài làm khá tốt, nắm vững phương pháp giải. Em lưu ý kiểm tra lại bước quy đồng và rút gọn phân số ở câu cuối để đạt điểm tối đa.'
      );
    } else {
      setFeedback(
        'Em đã cố gắng làm bài. Tuy nhiên còn một số bước nhầm lẫn về dấu và phép nhân chia. Em nên xem lại ví dụ mẫu trong SGK trang 45 hoặc hỏi cô thêm vào giờ tự học nhé.'
      );
    }
    info('AI đã gợi ý lời nhận xét sư phạm phù hợp với điểm số');
  };

  if (!assignment && !isLoading) {
    return (
      <CyberPanel className="text-center py-16 text-xs text-[#A9BCD5]">
        Không tìm thấy bài tập cần chấm.
      </CyberPanel>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <Breadcrumb
        items={[
          { label: 'Danh sách bài tập', path: '/teacher/assignments' },
          { label: 'Chấm bài tập' },
        ]}
      />

      {/* Header */}
      <div>
        <button
          type="button"
          onClick={() => navigate('/teacher/assignments')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A9BCD5] hover:text-[#00D9FF] transition-colors mb-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách bài tập
        </button>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            {assignment && (
              <>
                <span className="text-[10px] font-cyber font-bold text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/40 px-2 py-0.5 uppercase">
                  Lớp {assignment.className} · {assignment.subject}
                </span>
                <h1 className="text-xl sm:text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight mt-1.5">
                  {assignment.title}
                </h1>
              </>
            )}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="text-xs text-[#A9BCD5] sm:text-right">
              Đã chấm:{' '}
              <strong className="text-[#18D9A0] font-bold font-mono">
                {submissions.filter(s => s.status === 'graded').length}
              </strong>{' '}
              / {submissions.length} bài
            </div>
            {assignment && (
              <div className="relative">
                <button
                  type="button"
                  disabled={isExportingBulk || submissions.length === 0}
                  onClick={() => setBulkMenuOpen(open => !open)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-sm bg-[#102746] border border-[#00D9FF]/50 text-[#00D9FF] hover:bg-[#00D9FF]/15 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isExportingBulk ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FolderArchive className="w-3.5 h-3.5" />
                  )}
                  {isExportingBulk ? 'Đang xuất...' : 'Xuất toàn bộ bài làm'}
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {bulkMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setBulkMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1.5 w-64 z-30 rounded-lg bg-[#0B1724] border border-[#00D9FF]/50 shadow-[0_12px_32px_rgba(0,0,0,0.65)] overflow-hidden py-1">
                      <button
                        type="button"
                        onClick={() => handleExportAllWord('combined')}
                        className="w-full flex items-start gap-2.5 px-3.5 py-2.5 text-left text-xs text-[#F4F7FF] hover:bg-[#102746] cursor-pointer"
                      >
                        <FileDown className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block">Gộp thành 1 file Word (.docx)</span>
                          <span className="text-[11px] text-[#A9BCD5]">
                            Mỗi học sinh bắt đầu ở trang mới
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportAllWord('zip')}
                        className="w-full flex items-start gap-2.5 px-3.5 py-2.5 text-left text-xs text-[#F4F7FF] hover:bg-[#102746] cursor-pointer border-t border-[#245078]/60"
                      >
                        <FolderArchive className="w-4 h-4 text-[#18D9A0] shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block">Từng file Word riêng (.zip)</span>
                          <span className="text-[11px] text-[#A9BCD5]">
                            Đóng gói riêng mỗi học sinh 1 tệp
                          </span>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {isLoading ? (
        <CyberPanel className="py-16 flex items-center justify-center gap-2 text-xs text-[#A9BCD5]">
          <Loader2 className="w-5 h-5 animate-spin text-[#00D9FF]" />
          <span>Đang tải danh sách bài nộp và tệp đính kèm...</span>
        </CyberPanel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <CyberPanel padding="sm">
            <h3 className="text-xs font-cyber font-bold text-[#A9BCD5] uppercase tracking-wider mb-3">
              Danh Sách Bài Nộp ({submissions.length})
            </h3>

            <div className="space-y-2">
              {submissions.map(sub => {
                const isSelected = sub.id === selectedSub?.id;
                const subFiles = submissionFiles.filter(f => f.submissionId === sub.id);
                const availCount = subFiles.filter(f => f.available !== false).length;
                const unavailCount = subFiles.filter(f => f.available === false).length;
                return (
                  <div
                    key={sub.id}
                    onClick={() => handleSelectSub(sub)}
                    className={`p-3 border text-xs cursor-pointer transition-all ${
                      isSelected
                        ? 'border-[#00D9FF] bg-[#00D9FF]/15 shadow-[0_0_12px_rgba(0,217,255,0.18)]'
                        : 'border-[#245078] bg-[#102746] hover:border-[#00D9FF]/50 hover:bg-[#16365B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#F4F7FF] truncate">{sub.studentName}</span>
                      {sub.status === 'graded' ? (
                        <span className="font-mono font-bold text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/40 px-1.5 py-0.5 shrink-0">
                          {sub.score}đ
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-[#F5E900] bg-[#F5E900]/15 border border-[#F5E900]/40 px-1.5 py-0.5 shrink-0">
                          Chưa chấm
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1 text-[10px] text-[#A9BCD5] font-mono">
                      <span>Nộp: {sub.submittedAt.split('T')[0]}</span>
                      {availCount > 0 ? (
                        <span className="text-[#00D9FF]">{availCount} tệp</span>
                      ) : unavailCount > 0 ? (
                        <span className="text-[#FF6BB0]">Thiếu tệp</span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
              {submissions.length === 0 && (
                <p className="text-xs text-[#96A3B8] py-8 text-center">
                  Chưa có học sinh nào nộp bài tập này.
                </p>
              )}
            </div>
          </CyberPanel>

          {/* Right: Submission details & Grading Form */}
          <div className="lg:col-span-2 space-y-6">
            {selectedSub ? (
              <CyberPanel padding="lg" className="space-y-6">
                <div className="flex items-center justify-between border-b border-[#245078] pb-4 gap-3 flex-wrap">
                  <div>
                    <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">
                      {selectedSub.studentName}
                    </h3>
                    <p className="text-xs text-[#A9BCD5] font-mono mt-0.5">
                      Mã HS: {selectedSub.studentCode} · Nộp lúc:{' '}
                      {formatDateTimeVN(selectedSub.submittedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={isExportingSingle}
                      onClick={handleExportSingleWord}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold border border-[#00D9FF]/50 bg-[#00D9FF]/15 text-[#F4F7FF] hover:bg-[#00D9FF]/25 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isExportingSingle ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00D9FF]" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5 text-[#00D9FF]" />
                      )}
                      {isExportingSingle ? 'Đang tạo Word...' : 'Xuất bài làm Word'}
                    </button>
                    <span
                      className={`px-2.5 py-1 text-xs font-bold border ${
                        selectedSub.status === 'graded'
                          ? 'bg-[#18D9A0]/15 border-[#18D9A0]/45 text-[#18D9A0]'
                          : 'bg-[#F5E900]/15 border-[#F5E900]/45 text-[#F5E900]'
                      }`}
                    >
                      {selectedSub.status === 'graded' ? '✓ Đã chấm điểm' : 'Đang chờ chấm'}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-xs font-cyber font-semibold text-[#A9BCD5] uppercase tracking-wider block mb-2">
                    Nội dung bài làm của học sinh:
                  </span>
                  <div className="p-4 bg-[#081A35] border border-[#245078] text-xs text-[#F4F7FF] leading-relaxed whitespace-pre-line">
                    {selectedSub.content || '(Học sinh chỉ đính kèm tệp bài làm)'}
                  </div>

                  {filesForSelectedSub.length > 0 && (
                    <div className="mt-4 space-y-2.5">
                      <span className="text-[11px] font-cyber font-semibold text-[#A9BCD5] uppercase tracking-wider block">
                        Tệp đính kèm ({filesForSelectedSub.length})
                      </span>
                      {filesForSelectedSub.map(file => {
                        const isAvailable = file.available !== false && Boolean(file.downloadUrl);
                        const previewKind = getPreviewKind(file);
                        const isDownloading = downloadingFileId === file.id;
                        const displayName = file.originalName || file.fileName;

                        return (
                          <div
                            key={file.id}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 border text-xs ${
                              isAvailable
                                ? 'bg-[#102746] border-[#00D9FF]/45'
                                : 'bg-[#1A1326] border-[#FF4D9D]/40'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {previewKind === 'image' ? (
                                <ImageIcon
                                  className={`w-4 h-4 shrink-0 ${
                                    isAvailable ? 'text-[#00D9FF]' : 'text-[#FF6BB0]'
                                  }`}
                                />
                              ) : previewKind === 'video' ? (
                                <Film
                                  className={`w-4 h-4 shrink-0 ${
                                    isAvailable ? 'text-[#00D9FF]' : 'text-[#FF6BB0]'
                                  }`}
                                />
                              ) : (
                                <FileText
                                  className={`w-4 h-4 shrink-0 ${
                                    isAvailable ? 'text-[#00D9FF]' : 'text-[#FF6BB0]'
                                  }`}
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[#F4F7FF] font-medium truncate">
                                    {displayName}
                                  </span>
                                  {isAvailable && file.isDemo && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold bg-[#F5E900]/15 border border-[#F5E900]/40 text-[#F5E900] shrink-0">
                                      {file.demoLabel || 'Bài làm mẫu – Dữ liệu demo'}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-[#A9BCD5] font-mono">
                                  {isAvailable
                                    ? `${formatFileSize(file.fileSizeBytes)} · ${file.mimeType}`
                                    : 'Tệp không còn khả dụng'}
                                </span>
                              </div>
                            </div>

                            {isAvailable ? (
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(file)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#00D9FF]/50 bg-[#081A35] text-[#00D9FF] hover:bg-[#00D9FF]/15 text-xs font-semibold cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Xem trước
                                </button>
                                <button
                                  type="button"
                                  disabled={isExportingSingle}
                                  onClick={handleExportSingleWord}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#00D9FF] text-[#06111D] hover:bg-[#33E3FF] text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  {isExportingSingle ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <FileDown className="w-3.5 h-3.5" />
                                  )}
                                  Xuất Word (.docx)
                                </button>
                                <button
                                  type="button"
                                  disabled={isDownloading}
                                  onClick={() => handleDownloadFile(file)}
                                  title={`Tải tệp gốc (${displayName})`}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#00D9FF]/15 border border-[#00D9FF]/50 text-[#F4F7FF] hover:bg-[#00D9FF]/25 text-xs font-semibold cursor-pointer disabled:opacity-60"
                                >
                                  {isDownloading ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00D9FF]" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5 text-[#00D9FF]" />
                                  )}
                                  Tải gốc
                                </button>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-[#FF4D9D]/15 border border-[#FF4D9D]/40 text-[#FF6BB0] shrink-0">
                                <AlertCircle className="w-3.5 h-3.5" />
                                Tệp không còn khả dụng
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleSaveGrade}
                  className="pt-4 border-t border-[#245078] space-y-4"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h4 className="text-sm font-cyber font-bold text-[#F4F7FF]">
                      Nhập Điểm &amp; Nhận Xét
                    </h4>
                    <CyberButton
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={<Sparkles className="w-3.5 h-3.5 text-[#00D9FF]" />}
                      onClick={handleAiFeedback}
                    >
                      AI gợi ý nhận xét
                    </CyberButton>
                  </div>

                  <div className="w-44">
                    <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                      Điểm số (Thang {assignment?.maxScore || 10})
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max={assignment?.maxScore || 10}
                      required
                      value={score}
                      onChange={e => setScore(Number(e.target.value))}
                      className="w-full text-base font-bold font-mono text-[#00D9FF] bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-sm p-2.5 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#F4F7FF] mb-1.5">
                      Lời nhận xét của giáo viên
                    </label>
                    <textarea
                      rows={3}
                      value={feedback}
                      onChange={e => setFeedback(e.target.value)}
                      placeholder="Ghi nhận xét chi tiết, khen ngợi hoặc hướng dẫn học sinh sửa bài..."
                      className="w-full text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] rounded-sm p-3 outline-none"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <CyberButton
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={isSaving}
                      icon={<Check className="w-4 h-4" />}
                    >
                      {isSaving ? 'Đang lưu...' : 'Lưu & Trả Điểm Bài Làm'}
                    </CyberButton>
                  </div>
                </form>
              </CyberPanel>
            ) : (
              <CyberPanel className="text-center py-20 text-xs text-[#A9BCD5]">
                Chọn một học sinh từ danh sách bên trái để chấm bài
              </CyberPanel>
            )}
          </div>
        </div>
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
