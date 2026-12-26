import React, { useEffect, useState } from 'react';
import {
  Download,
  FileText,
  Loader2,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
  AlertCircle,
  Image as ImageIcon,
  Film,
  FileDown,
} from 'lucide-react';
import type { SubmissionFile, User } from '../../../types';
import { AssignmentApi } from '../../../services/assignmentApi';

interface SubmissionFilePreviewModalProps {
  isOpen: boolean;
  user: User | null;
  file: SubmissionFile | null;
  onClose: () => void;
  onDownloadError?: (message: string) => void;
  onDownloadSuccess?: (fileName: string) => void;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getPreviewKind(file: SubmissionFile | null): 'image' | 'pdf' | 'docx' | 'video' | 'other' {
  if (!file) return 'other';
  const mime = (file.mimeType || '').toLowerCase();
  const name = (file.originalName || file.fileName || '').toLowerCase();
  if (
    mime.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp)$/.test(name)
  ) {
    return 'image';
  }
  if (mime === 'application/pdf' || name.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    name.endsWith('.docx')
  ) {
    return 'docx';
  }
  if (mime === 'video/mp4' || name.endsWith('.mp4')) {
    return 'video';
  }
  return 'other';
}

export const SubmissionFilePreviewModal: React.FC<SubmissionFilePreviewModalProps> = ({
  isOpen,
  user,
  file,
  onClose,
  onDownloadError,
  onDownloadSuccess,
}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [pdfPages, setPdfPages] = useState<string[]>([]);
  const [pdfTruncated, setPdfTruncated] = useState(false);
  const [docxParagraphs, setDocxParagraphs] = useState<Array<{ text: string; isBold: boolean }>>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const canExportWord =
    Boolean(user && (user.role === 'TEACHER' || user.role === 'ADMIN')) &&
    Boolean(file?.assignmentId && file?.submissionId);

  const kind = getPreviewKind(file);
  const displayName = file?.originalName || file?.fileName || 'Tệp đính kèm';

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setErrorMsg('');
    setPdfPages([]);
    setPdfTruncated(false);
    setDocxParagraphs([]);

    if (!isOpen || !file) {
      setObjectUrl(null);
      return;
    }

    if (file.available === false || !file.previewUrl) {
      setObjectUrl(null);
      setErrorMsg('Tệp không còn khả dụng');
      return;
    }

    if (kind === 'other') {
      setObjectUrl(null);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);

    if (kind === 'pdf' || kind === 'docx') {
      setObjectUrl(null);
      AssignmentApi.fetchSubmissionFilePreviewPages(user, file.previewUrl)
        .then(res => {
          if (!active) return;
          if (res.type === 'pdf_images') {
            if (res.pages.length === 0) {
              setErrorMsg('Tệp PDF không có trang nào để hiển thị.');
            } else {
              setPdfPages(res.pages);
              setPdfTruncated(Boolean(res.truncated));
            }
          } else if (res.type === 'docx_text') {
            setDocxParagraphs(res.paragraphs || []);
          }
        })
        .catch(err => {
          if (!active) return;
          setErrorMsg(err instanceof Error ? err.message : 'Không thể mở tệp xem trước.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    }

    AssignmentApi.fetchSubmissionFileBlob(user, file.previewUrl)
      .then(({ blob }) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(err => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Không thể mở tệp xem trước.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, file, user, kind]);

  if (!isOpen || !file) return null;

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      const savedName = await AssignmentApi.downloadSubmissionFile(user, file);
      onDownloadSuccess?.(savedName);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể tải xuống tệp.';
      setErrorMsg(msg);
      onDownloadError?.(msg);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleExportWord = async () => {
    if (!file || !file.assignmentId || !file.submissionId) return;
    setIsExportingWord(true);
    try {
      const savedName = await AssignmentApi.exportSubmissionWord(
        user,
        file.assignmentId,
        file.submissionId
      );
      onDownloadSuccess?.(savedName);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xuất file Word.';
      setErrorMsg(msg);
      onDownloadError?.(msg);
    } finally {
      setIsExportingWord(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-[#040D1A]/90 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Xem trước ${displayName}`}
        className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-xl bg-[#0B1724] border border-[#00D9FF]/50 shadow-[0_20px_60px_rgba(0,0,0,0.75)] overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#245078] bg-[#0E2036] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {kind === 'image' ? (
              <ImageIcon className="w-5 h-5 text-[#00D9FF] shrink-0" />
            ) : kind === 'video' ? (
              <Film className="w-5 h-5 text-[#00D9FF] shrink-0" />
            ) : (
              <FileText className="w-5 h-5 text-[#00D9FF] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-[#F4F7FF] truncate">{displayName}</h3>
                {file.isDemo && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-[#F5E900]/15 border border-[#F5E900]/45 text-[#F5E900] shrink-0">
                    {file.demoLabel || 'Bài làm mẫu – Dữ liệu demo'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#A9BCD5] font-mono">
                {file.mimeType} · {formatFileSize(file.fileSizeBytes)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            {((kind === 'image' && objectUrl) || (kind === 'pdf' && pdfPages.length > 0)) && !errorMsg && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom(z => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  title="Thu nhỏ"
                  className="p-2 rounded-lg bg-[#102746] border border-[#245078] text-[#F4F7FF] hover:border-[#00D9FF] cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-mono text-[#00D9FF] w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom(z => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  title="Phóng to"
                  className="p-2 rounded-lg bg-[#102746] border border-[#245078] text-[#F4F7FF] hover:border-[#00D9FF] cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                {kind === 'image' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setRotation(r => (r - 90) % 360)}
                      title="Xoay trái 90°"
                      className="p-2 rounded-lg bg-[#102746] border border-[#245078] text-[#F4F7FF] hover:border-[#00D9FF] cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotation(r => (r + 90) % 360)}
                      title="Xoay phải 90°"
                      className="p-2 rounded-lg bg-[#102746] border border-[#245078] text-[#F4F7FF] hover:border-[#00D9FF] cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                  </>
                )}
              </>
            )}

            {canExportWord && (
              <button
                type="button"
                onClick={handleExportWord}
                disabled={isExportingWord}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00D9FF] hover:bg-[#33E3FF] text-[#06111D] text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {isExportingWord ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileDown className="w-3.5 h-3.5" />
                )}
                {isExportingWord ? 'Đang xuất Word...' : 'Xuất Word (.docx)'}
              </button>
            )}

            {file.available !== false && file.downloadUrl && (
              <button
                type="button"
                onClick={handleDownload}
                disabled={isDownloading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00D9FF]/15 border border-[#00D9FF]/50 text-[#00D9FF] hover:bg-[#00D9FF]/25 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {isDownloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Tải gốc
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ xem trước"
              className="p-2 rounded-lg text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 min-h-[380px] overflow-auto bg-[#06111D] flex items-center justify-center p-4">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-[#A9BCD5] text-xs">
              <Loader2 className="w-7 h-7 animate-spin text-[#00D9FF]" />
              <span>Đang tải nội dung tệp bảo mật...</span>
            </div>
          ) : errorMsg ? (
            <div className="max-w-md text-center space-y-3 p-6 rounded-xl bg-[#0D2240] border border-[#FF4D9D]/40">
              <AlertCircle className="w-8 h-8 text-[#FF6BB0] mx-auto" />
              <p className="text-sm font-bold text-[#F4F7FF]">{errorMsg}</p>
              <p className="text-xs text-[#A9BCD5]">
                Tệp này có thể thuộc dữ liệu cũ chưa được tải lên máy chủ hoặc bạn không có quyền truy cập.
              </p>
            </div>
          ) : kind === 'image' && objectUrl ? (
            <div className="overflow-auto w-full h-full flex items-center justify-center min-h-[420px]">
              <img
                src={objectUrl}
                alt={displayName}
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transformOrigin: 'center center',
                  transition: 'transform 160ms ease',
                }}
                className="max-w-full max-h-[72vh] object-contain rounded shadow-lg select-none"
                draggable={false}
              />
            </div>
          ) : kind === 'pdf' && pdfPages.length > 0 ? (
            <div className="w-full h-[74vh] overflow-auto flex flex-col items-center gap-4 py-2">
              {pdfPages.map((src, idx) => (
                <div key={idx} className="flex flex-col items-center gap-1.5 max-w-full">
                  <div
                    style={{ width: `${Math.round(760 * zoom)}px` }}
                    className="max-w-none bg-white rounded shadow-xl border border-[#245078]/60 overflow-hidden"
                  >
                    <img
                      src={src}
                      alt={`${displayName} - Trang ${idx + 1}`}
                      className="w-full h-auto block select-none"
                      draggable={false}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-[#A9BCD5]">
                    Trang {idx + 1} / {pdfPages.length}
                  </span>
                </div>
              ))}
              {pdfTruncated && (
                <p className="text-xs text-[#F5E900] bg-[#F5E900]/10 border border-[#F5E900]/35 px-3 py-2 rounded">
                  Đang hiển thị {pdfPages.length} trang đầu tiên. Bấm “Tải gốc” để xem toàn bộ tài liệu PDF.
                </p>
              )}
            </div>
          ) : kind === 'docx' ? (
            <div className="w-full h-[74vh] overflow-auto flex justify-center py-2">
              <div className="w-full max-w-3xl bg-white text-slate-900 rounded shadow-xl border border-[#245078]/60 p-8 sm:p-10 space-y-3 h-fit font-serif">
                {docxParagraphs.length === 0 ? (
                  <p className="text-sm text-slate-500 italic text-center py-8">
                    Tài liệu Word không chứa văn bản hiển thị. Vui lòng bấm “Tải gốc” để mở trong Microsoft Word.
                  </p>
                ) : (
                  docxParagraphs.map((p, idx) => (
                    <p
                      key={idx}
                      className={`text-[15px] leading-relaxed whitespace-pre-line ${
                        p.isBold ? 'font-bold text-slate-950' : 'text-slate-800'
                      }`}
                    >
                      {p.text}
                    </p>
                  ))
                )}
              </div>
            </div>
          ) : kind === 'video' && objectUrl ? (
            <video
              src={objectUrl}
              controls
              playsInline
              className="max-w-full max-h-[72vh] rounded border border-[#245078] bg-black shadow-lg"
            >
              Trình duyệt không hỗ trợ phát video MP4.
            </video>
          ) : (
            <div className="max-w-md text-center space-y-3 p-6 rounded-xl bg-[#0D2240] border border-[#245078]">
              <FileText className="w-10 h-10 text-[#00D9FF] mx-auto" />
              <p className="text-sm font-bold text-[#F4F7FF]">{displayName}</p>
              <p className="text-xs text-[#A9BCD5]">
                Định dạng tệp này không hỗ trợ xem trực tiếp trong trình duyệt. Vui lòng tải xuống để mở bằng ứng dụng tương ứng.
              </p>
              {file.available !== false && file.downloadUrl && (
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={isDownloading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00D9FF] text-[#06111D] font-bold text-xs hover:bg-[#33E3FF] cursor-pointer"
                >
                  {isDownloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  Tải tệp xuống máy
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
