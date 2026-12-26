import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { SubmissionFile } from '../src/types';

const IS_SERVERLESS_RUNTIME = Boolean(
  process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const STORAGE_BASE = IS_SERVERLESS_RUNTIME
  ? path.join(os.tmpdir(), 'smartclass-data')
  : path.resolve(process.cwd(), '.data');

export const UPLOADS_ROOT = path.join(STORAGE_BASE, 'uploads', 'submissions');
export const STAGING_ROOT = path.join(STORAGE_BASE, 'uploads', 'staging');

export const MAX_UPLOAD_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB per file
export const MAX_FILES_PER_SUBMISSION = 10;

export const ALLOWED_EXTENSIONS: Record<string, string[]> = {
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
  '.webp': ['image/webp'],
  '.pdf': ['application/pdf'],
  '.docx': [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
  ],
  '.xlsx': [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
    'application/octet-stream',
  ],
  '.pptx': [
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
    'application/octet-stream',
  ],
};

export const CANONICAL_MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.mp4': 'video/mp4',
};

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function sanitizeDisplayFileName(raw: string): string {
  const base = path.basename(String(raw || 'file').replace(/\\/g, '/'));
  // Remove control chars, quotes, newlines that could break headers
  const cleaned = base.replace(/[\r\n\0"<>|:*?]/g, '_').trim();
  return cleaned || 'tai-lieu';
}

export function sanitizeIdSegment(raw: string): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned) {
    throw new Error('Mã định danh tệp không hợp lệ.');
  }
  return cleaned;
}

export function getFileExtension(fileName: string): string {
  return path.extname(String(fileName || '')).toLowerCase();
}

export function validateExtensionAndMime(
  fileName: string,
  claimedMime: string
): { ok: true; ext: string; canonicalMime: string } | { ok: false; error: string } {
  const ext = getFileExtension(fileName);
  const allowedMimes = ALLOWED_EXTENSIONS[ext];
  if (!allowedMimes) {
    return {
      ok: false,
      error: `Định dạng tệp "${ext || 'không xác định'}" không được hỗ trợ. Chỉ chấp nhận: JPG, JPEG, PNG, WEBP, PDF, DOCX, XLSX, PPTX.`,
    };
  }
  const normMime = String(claimedMime || '').split(';')[0].trim().toLowerCase();
  if (normMime && normMime !== 'application/octet-stream' && !allowedMimes.includes(normMime)) {
    return {
      ok: false,
      error: `Loại nội dung (${normMime}) không khớp với phần mở rộng ${ext}.`,
    };
  }
  return { ok: true, ext, canonicalMime: CANONICAL_MIME_BY_EXT[ext] };
}

/**
 * Light magic-byte signature verification so disguised executables/HTML cannot pass as images/PDF/Office docs.
 */
export function verifyFileMagicBytes(buffer: Buffer, ext: string): { ok: true } | { ok: false; error: string } {
  if (buffer.length === 0) {
    return { ok: false, error: 'Tệp tải lên đang rỗng (0 byte).' };
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return { ok: true };
    }
    return { ok: false, error: 'Nội dung tệp không phải ảnh JPEG hợp lệ.' };
  }
  if (ext === '.png') {
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buffer.length >= 8 && buffer.subarray(0, 8).equals(sig)) {
      return { ok: true };
    }
    return { ok: false, error: 'Nội dung tệp không phải ảnh PNG hợp lệ.' };
  }
  if (ext === '.webp') {
    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { ok: true };
    }
    return { ok: false, error: 'Nội dung tệp không phải ảnh WEBP hợp lệ.' };
  }
  if (ext === '.pdf') {
    if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
      return { ok: true };
    }
    return { ok: false, error: 'Nội dung tệp không phải tài liệu PDF hợp lệ.' };
  }
  if (ext === '.docx' || ext === '.xlsx' || ext === '.pptx') {
    // OOXML files are ZIP containers starting with PK\x03\x04
    if (
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
      (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
    ) {
      return { ok: true };
    }
    return { ok: false, error: `Nội dung tệp không phải tài liệu ${ext.toUpperCase()} hợp lệ.` };
  }
  return { ok: false, error: 'Định dạng tệp không được hỗ trợ.' };
}

/**
 * Resolves a relative storage path strictly confined inside the base directory.
 */
export function resolveConfinedPath(baseDir: string, relativePath: string): string | null {
  if (!relativePath || relativePath.includes('\0')) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativePath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export function saveStagedSubmissionFile(params: {
  assignmentId: string;
  studentId: string;
  originalName: string;
  ext: string;
  buffer: Buffer;
}): { fileId: string; storagePath: string; absolutePath: string } {
  const safeAsg = sanitizeIdSegment(params.assignmentId);
  const safeStu = sanitizeIdSegment(params.studentId);
  const fileId = `file-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const relativePath = path.join(safeAsg, safeStu, `${fileId}${params.ext}`);
  const absolutePath = resolveConfinedPath(STAGING_ROOT, relativePath);
  if (!absolutePath) {
    throw new Error('Đường dẫn lưu trữ tệp không hợp lệ.');
  }
  ensureDir(path.dirname(absolutePath));
  const tmpPath = `${absolutePath}.tmp-${process.pid}`;
  fs.writeFileSync(tmpPath, params.buffer);
  fs.renameSync(tmpPath, absolutePath);
  return {
    fileId,
    storagePath: path.posix.join('staging', safeAsg, safeStu, `${fileId}${params.ext}`),
    absolutePath,
  };
}

export function promoteStagedFileToSubmission(params: {
  stagedRelativePath: string;
  assignmentId: string;
  studentId: string;
  submissionId: string;
  fileId: string;
  ext: string;
}): { storagePath: string; absolutePath: string; fileSizeBytes: number } {
  const relWithoutPrefix = params.stagedRelativePath.replace(/^staging\//, '');
  const srcAbs = resolveConfinedPath(STAGING_ROOT, relWithoutPrefix);
  if (!srcAbs || !fs.existsSync(srcAbs)) {
    throw new Error('Tệp tạm tải lên không tồn tại hoặc đã hết hạn. Vui lòng chọn tệp lại.');
  }

  const safeAsg = sanitizeIdSegment(params.assignmentId);
  const safeStu = sanitizeIdSegment(params.studentId);
  const safeSub = sanitizeIdSegment(params.submissionId);
  const safeFile = sanitizeIdSegment(params.fileId);
  const destRel = path.join(safeAsg, safeStu, safeSub, `${safeFile}${params.ext}`);
  const destAbs = resolveConfinedPath(UPLOADS_ROOT, destRel);
  if (!destAbs) {
    throw new Error('Đường dẫn đích không hợp lệ.');
  }
  ensureDir(path.dirname(destAbs));
  fs.renameSync(srcAbs, destAbs);
  const stat = fs.statSync(destAbs);
  return {
    storagePath: path.posix.join('submissions', safeAsg, safeStu, safeSub, `${safeFile}${params.ext}`),
    absolutePath: destAbs,
    fileSizeBytes: stat.size,
  };
}

export function resolveSubmissionFileAbsolutePath(file: SubmissionFile): string | null {
  if (!file.storagePath) return null;
  if (file.storagePath.startsWith('submissions/')) {
    const rel = file.storagePath.slice('submissions/'.length);
    return resolveConfinedPath(UPLOADS_ROOT, rel);
  }
  if (file.storagePath.startsWith('staging/')) {
    const rel = file.storagePath.slice('staging/'.length);
    return resolveConfinedPath(STAGING_ROOT, rel);
  }
  return null;
}

export function isSubmissionFileAvailableOnDisk(file: SubmissionFile): boolean {
  const abs = resolveSubmissionFileAbsolutePath(file);
  if (!abs) return false;
  try {
    return fs.existsSync(abs) && fs.statSync(abs).isFile();
  } catch {
    return false;
  }
}

export function deleteStagedFileIfPresent(stagedRelativePath: string): void {
  if (!stagedRelativePath || !stagedRelativePath.startsWith('staging/')) return;
  const rel = stagedRelativePath.slice('staging/'.length);
  const abs = resolveConfinedPath(STAGING_ROOT, rel);
  if (abs && fs.existsSync(abs)) {
    try {
      fs.unlinkSync(abs);
    } catch {
      // ignore cleanup error
    }
  }
}

export function decorateSubmissionFile(
  file: SubmissionFile,
  assignmentId: string
): SubmissionFile {
  const available = isSubmissionFileAvailableOnDisk(file);
  const baseApi = `/api/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(
    file.submissionId
  )}/files/${encodeURIComponent(file.id)}`;
  return {
    ...file,
    assignmentId: file.assignmentId || assignmentId,
    originalName: file.originalName || file.fileName,
    extension: file.extension || getFileExtension(file.fileName),
    available,
    downloadUrl: available ? `${baseApi}/download` : undefined,
    previewUrl: available ? `${baseApi}/preview` : undefined,
    url: available ? `${baseApi}/download` : '',
  };
}

export function buildContentDisposition(
  disposition: 'attachment' | 'inline',
  fileName: string
): string {
  const safe = sanitizeDisplayFileName(fileName);
  const asciiFallback = safe.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(safe);
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
