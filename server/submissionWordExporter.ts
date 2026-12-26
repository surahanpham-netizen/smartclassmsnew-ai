import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';
import { imageSize } from 'image-size';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import type { Assignment, Submission, SubmissionFile } from '../src/types';
import { SEED_SCHOOL } from '../src/data/seedData';
import {
  CANONICAL_MIME_BY_EXT,
  getFileExtension,
  resolveSubmissionFileAbsolutePath,
  sanitizeDisplayFileName,
} from './submissionFileStorage';

export const WORD_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const ZIP_MIME = 'application/zip';

const FONT_NAME = 'Times New Roman';
const BODY_SIZE = 26; // 13pt (half-points)
const SMALL_SIZE = 22; // 11pt
const SUBTITLE_SIZE = 28; // 14pt
const TITLE_SIZE = 32; // 16pt

const MAX_IMAGE_WIDTH_PX = 550; // Fits comfortably within A4 (210mm - 45mm margins ≈ 623px @ 96dpi)
const MAX_IMAGE_HEIGHT_PX = 700;
const MAX_PDF_PAGES = 20;
const MAX_DOCX_ENTRIES = 200;
const MAX_DOCX_XML_BYTES = 10 * 1024 * 1024; // 10 MB uncompressed XML guard

const TABLE_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
} as const;

export function toSafeFileSegment(raw: string): string {
  const noDiacritics = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
  const words = noDiacritics
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'HocSinh';
  return words.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('');
}

export function buildSingleWordFileName(studentName: string, className: string): string {
  const safeStudent = toSafeFileSegment(studentName);
  const safeClass = String(className || 'Lop')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .trim() || 'Lop';
  return `BaiLam_${safeStudent}_${safeClass}.docx`;
}

export function buildBulkExportFileName(
  assignmentTitle: string,
  className: string,
  ext: 'docx' | 'zip'
): string {
  const safeTitle = toSafeFileSegment(assignmentTitle).slice(0, 42) || 'BaiTap';
  const safeClass =
    String(className || 'Lop')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '')
      .trim() || 'Lop';
  return `ToanBoBaiLam_${safeTitle}_${safeClass}.${ext}`;
}

function formatDateTimeVN(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function scaleDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth = MAX_IMAGE_WIDTH_PX,
  maxHeight = MAX_IMAGE_HEIGHT_PX
): { width: number; height: number } {
  const w = Math.max(1, naturalWidth || 800);
  const h = Math.max(1, naturalHeight || 600);
  const scale = Math.min(1, maxWidth / w, maxHeight / h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

function detectImageType(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function convertImageToPngIfNeeded(
  buffer: Buffer,
  detectedType: 'jpg' | 'png' | 'webp'
): { data: Buffer; docxType: 'jpg' | 'png' } {
  if (detectedType === 'jpg' || detectedType === 'png') {
    return { data: buffer, docxType: detectedType };
  }
  // Convert WEBP to PNG so Microsoft Word opens embedded images reliably across versions
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-webp-'));
  try {
    const src = path.join(tmpDir, 'input.webp');
    const dst = path.join(tmpDir, 'output.png');
    fs.writeFileSync(src, buffer);
    execFileSync('convert', [src, dst], { timeout: 15_000 });
    return { data: fs.readFileSync(dst), docxType: 'png' };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function buildImageParagraph(
  rawBuffer: Buffer,
  caption?: string
): (Paragraph)[] {
  const detected = detectImageType(rawBuffer);
  if (!detected) {
    return [
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: `Không thể chèn ảnh${caption ? ` (${caption})` : ''}: chữ ký nhị phân hình ảnh không hợp lệ.`,
            italics: true,
            color: 'B91C1C',
            font: FONT_NAME,
            size: SMALL_SIZE,
          }),
        ],
      }),
    ];
  }

  const { data, docxType } = convertImageToPngIfNeeded(rawBuffer, detected);
  const dims = imageSize(data);
  const target = scaleDimensions(dims.width || 800, dims.height || 600);

  const items: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: caption ? 60 : 160 },
      keepNext: Boolean(caption),
      children: [
        new ImageRun({
          type: docxType,
          data,
          transformation: {
            width: target.width,
            height: target.height,
          },
        }),
      ],
    }),
  ];

  if (caption) {
    items.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: caption,
            italics: true,
            color: '475569',
            font: FONT_NAME,
            size: SMALL_SIZE,
          }),
        ],
      })
    );
  }
  return items;
}

export function renderPdfToPngBuffers(absPdfPath: string): { pages: Buffer[]; truncated: boolean } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-pdf-'));
  try {
    const pattern = path.join(tmpDir, 'page-%03d.png');
    execFileSync(
      'gs',
      [
        '-q',
        '-dSAFER',
        '-dNOPAUSE',
        '-dBATCH',
        '-sDEVICE=png16m',
        '-r150',
        '-dTextAlphaBits=4',
        '-dGraphicsAlphaBits=4',
        '-dFirstPage=1',
        `-dLastPage=${MAX_PDF_PAGES + 1}`,
        `-sOutputFile=${pattern}`,
        absPdfPath,
      ],
      { timeout: 30_000 }
    );
    const pngFiles = fs
      .readdirSync(tmpDir)
      .filter(name => /^page-\d+\.png$/.test(name))
      .sort();
    const truncated = pngFiles.length > MAX_PDF_PAGES;
    const selected = truncated ? pngFiles.slice(0, MAX_PDF_PAGES) : pngFiles;
    const pages = selected.map(name => fs.readFileSync(path.join(tmpDir, name)));
    return { pages, truncated };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&amp;/g, '&');
}

export async function extractDocxParagraphs(
  buffer: Buffer
): Promise<Array<{ text: string; isBold: boolean }>> {
  const zip = await JSZip.loadAsync(buffer);
  const entryNames = Object.keys(zip.files);
  if (entryNames.length > MAX_DOCX_ENTRIES) {
    throw new Error('Tệp DOCX chứa quá nhiều thành phần, không thể trích xuất an toàn.');
  }
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Tệp DOCX thiếu cấu trúc word/document.xml.');
  }
  const xml = await docEntry.async('string');
  if (Buffer.byteLength(xml, 'utf8') > MAX_DOCX_XML_BYTES) {
    throw new Error('Nội dung tài liệu DOCX vượt quá giới hạn trích xuất.');
  }

  const out: Array<{ text: string; isBold: boolean }> = [];
  const pMatches = xml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>|<w:p\s*\/>/g) || [];
  for (const pXml of pMatches) {
    const isBold = /<w:b(?:\s+w:val="(?:true|1)")?\s*\/>/.test(pXml) || /<w:pStyle\s+w:val="(?:Heading|Title)/i.test(pXml);
    // Preserve tabs and line breaks inside paragraphs
    const normalized = pXml
      .replace(/<w:tab\s*\/>/g, '\t')
      .replace(/<w:br(?:\s[^>]*)?\/>/g, '\n');
    const textPieces: string[] = [];
    const tRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|\n|\t/g;
    let match: RegExpExecArray | null;
    while ((match = tRegex.exec(normalized)) !== null) {
      if (match[0] === '\n' || match[0] === '\t') {
        textPieces.push(match[0]);
      } else {
        textPieces.push(decodeXmlEntities(match[1] || ''));
      }
    }
    const text = textPieces.join('').trim();
    if (text) {
      out.push({ text, isBold });
    }
  }
  return out;
}

function makeInfoRow(label: string, value: string, boldValue = false): TableRow {
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 32, type: WidthType.PERCENTAGE },
        borders: TABLE_BORDER,
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 80, bottom: 80, left: 140, right: 140 },
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: label,
                bold: true,
                font: FONT_NAME,
                size: BODY_SIZE,
                color: '0F172A',
              }),
            ],
          }),
        ],
      }),
      new TableCell({
        width: { size: 68, type: WidthType.PERCENTAGE },
        borders: TABLE_BORDER,
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 80, bottom: 80, left: 140, right: 140 },
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: value,
                bold: boldValue,
                font: FONT_NAME,
                size: BODY_SIZE,
                color: '0F172A',
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function makeSectionHeading(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 240, after: 120 },
    border: {
      bottom: { color: '1E3A8A', space: 4, style: BorderStyle.SINGLE, size: 8 },
    },
    keepNext: true,
    children: [
      new TextRun({
        text,
        bold: true,
        font: FONT_NAME,
        size: SUBTITLE_SIZE,
        color: '1E3A8A',
      }),
    ],
  });
}

function makeWarningParagraph(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 80, after: 120 },
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FEF2F2' },
    border: {
      left: { style: BorderStyle.SINGLE, size: 18, color: 'DC2626', space: 8 },
    },
    indent: { left: 120, right: 120 },
    children: [
      new TextRun({
        text,
        italics: true,
        font: FONT_NAME,
        size: BODY_SIZE,
        color: '991B1B',
      }),
    ],
  });
}

export async function buildStudentSubmissionChildren(params: {
  assignment: Assignment;
  submission: Submission;
  files: SubmissionFile[];
  schoolName?: string;
  baseOrigin?: string;
  pageBreakBefore?: boolean;
}): Promise<Array<Paragraph | Table>> {
  const {
    assignment,
    submission,
    files,
    schoolName = SEED_SCHOOL.name || 'Trường THCS Lê Quý Đôn',
    baseOrigin = '',
    pageBreakBefore = false,
  } = params;

  const children: Array<Paragraph | Table> = [];

  // Header: School Name + Document Title (bold, centered)
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      pageBreakBefore,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: schoolName.toUpperCase(),
          bold: true,
          font: FONT_NAME,
          size: SUBTITLE_SIZE,
          color: '0F172A',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      children: [
        new TextRun({
          text: 'BÀI LÀM HỌC SINH',
          bold: true,
          font: FONT_NAME,
          size: TITLE_SIZE,
          color: '1E3A8A',
        }),
      ],
    })
  );

  // Student & Assignment Metadata Table
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        makeInfoRow('Tên bài tập', assignment.title, true),
        makeInfoRow('Môn học', assignment.subject),
        makeInfoRow('Lớp', assignment.className),
        makeInfoRow('Họ và tên học sinh', submission.studentName, true),
        makeInfoRow('Mã học sinh', submission.studentCode),
        makeInfoRow(
          'Thời gian nộp bài',
          `${formatDateTimeVN(submission.submittedAt)} (Lần ${submission.attemptNumber || 1})`
        ),
      ],
    })
  );

  // Section I: Submission Text Content
  children.push(makeSectionHeading('I. NỘI DUNG BÀI LÀM'));
  const rawContent = (submission.content || '').trim();
  if (rawContent) {
    for (const line of rawContent.split(/\r?\n/)) {
      children.push(
        new Paragraph({
          spacing: { after: 100 },
          alignment: AlignmentType.JUSTIFIED,
          children: [
            new TextRun({
              text: line,
              font: FONT_NAME,
              size: BODY_SIZE,
              color: '0F172A',
            }),
          ],
        })
      );
    }
  } else {
    children.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: '(Học sinh chỉ đính kèm tệp bài làm, không nhập nội dung văn bản.)',
            italics: true,
            font: FONT_NAME,
            size: BODY_SIZE,
            color: '475569',
          }),
        ],
      })
    );
  }

  // Section II: Attachments
  children.push(makeSectionHeading('II. TỆP ĐÍNH KÈM'));
  if (files.length === 0) {
    children.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: '(Không có tệp đính kèm.)',
            italics: true,
            font: FONT_NAME,
            size: BODY_SIZE,
            color: '475569',
          }),
        ],
      })
    );
  } else {
    for (let i = 0; i < files.length; i++) {
      const fileRec = files[i];
      const displayName = sanitizeDisplayFileName(fileRec.originalName || fileRec.fileName);
      const ext = (fileRec.extension || getFileExtension(displayName)).toLowerCase();
      const mime = CANONICAL_MIME_BY_EXT[ext] || fileRec.mimeType || 'application/octet-stream';
      const demoTag = fileRec.isDemo
        ? ` [${fileRec.demoLabel || 'Bài làm mẫu – Dữ liệu demo'}]`
        : '';

      children.push(
        new Paragraph({
          spacing: { before: i === 0 ? 60 : 180, after: 80 },
          keepNext: true,
          children: [
            new TextRun({
              text: `${i + 1}. Tệp: ${displayName}`,
              bold: true,
              font: FONT_NAME,
              size: BODY_SIZE,
              color: '0F172A',
            }),
            new TextRun({
              text: ` (${mime}${fileRec.fileSizeBytes ? ` · ${formatBytes(fileRec.fileSizeBytes)}` : ''})${demoTag}`,
              italics: true,
              font: FONT_NAME,
              size: SMALL_SIZE,
              color: '475569',
            }),
          ],
        })
      );

      const absPath = resolveSubmissionFileAbsolutePath(fileRec);
      if (!absPath || !fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
        children.push(
          makeWarningParagraph(
            `Tệp gốc "${displayName}" không còn tồn tại hoặc không còn khả dụng trên hệ thống. Hệ thống không tạo nội dung giả thay thế.`
          )
        );
        continue;
      }

      const fileStat = fs.statSync(absPath);
      if (fileStat.size === 0) {
        children.push(
          makeWarningParagraph(`Tệp gốc "${displayName}" đang rỗng (0 byte), không thể trích xuất nội dung.`)
        );
        continue;
      }

      // 1) Images: JPG, JPEG, PNG, WEBP
      if (ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp' || mime.startsWith('image/')) {
        try {
          const imgBuf = fs.readFileSync(absPath);
          children.push(
            ...buildImageParagraph(
              imgBuf,
              `Hình ${i + 1}: ${displayName}${fileRec.isDemo ? ' (Dữ liệu demo)' : ''}`
            )
          );
        } catch (err) {
          children.push(
            makeWarningParagraph(
              `Không thể chèn hình ảnh "${displayName}": ${err instanceof Error ? err.message : 'Lỗi đọc tệp ảnh'}.`
            )
          );
        }
        continue;
      }

      // 2) PDF -> render each page to sharp PNG and embed
      if (ext === '.pdf' || mime === 'application/pdf') {
        try {
          const { pages, truncated } = renderPdfToPngBuffers(absPath);
          if (pages.length === 0) {
            children.push(
              makeWarningParagraph(`Không tìm thấy trang hiển thị nào trong tệp PDF "${displayName}".`)
            );
          } else {
            for (let pIdx = 0; pIdx < pages.length; pIdx++) {
              children.push(
                ...buildImageParagraph(
                  pages[pIdx],
                  `${displayName} – Trang ${pIdx + 1}/${pages.length}${truncated ? '+' : ''}`
                )
              );
            }
            if (truncated) {
              children.push(
                new Paragraph({
                  spacing: { after: 120 },
                  children: [
                    new TextRun({
                      text: `Lưu ý: Tài liệu PDF có hơn ${MAX_PDF_PAGES} trang; bản Word hiển thị ${MAX_PDF_PAGES} trang đầu. Vui lòng tải tệp PDF gốc để xem toàn bộ.`,
                      italics: true,
                      font: FONT_NAME,
                      size: SMALL_SIZE,
                      color: '475569',
                    }),
                  ],
                })
              );
            }
          }
        } catch (err) {
          children.push(
            makeWarningParagraph(
              `Không thể chuyển đổi các trang PDF "${displayName}" thành hình ảnh: ${
                err instanceof Error ? err.message : 'Lỗi xử lý PDF'
              }.`
            )
          );
        }
        continue;
      }

      // 3) DOCX -> extract editable text paragraphs safely
      if (
        ext === '.docx' ||
        mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        try {
          const docxBuf = fs.readFileSync(absPath);
          const paras = await extractDocxParagraphs(docxBuf);
          children.push(
            new Paragraph({
              spacing: { before: 40, after: 80 },
              children: [
                new TextRun({
                  text: `Nội dung trích xuất từ tài liệu Word "${displayName}":`,
                  italics: true,
                  font: FONT_NAME,
                  size: SMALL_SIZE,
                  color: '1E3A8A',
                }),
              ],
            })
          );
          if (paras.length === 0) {
            children.push(
              new Paragraph({
                spacing: { after: 100 },
                indent: { left: 240 },
                children: [
                  new TextRun({
                    text: '(Tài liệu Word không chứa đoạn văn bản nào.)',
                    italics: true,
                    font: FONT_NAME,
                    size: BODY_SIZE,
                    color: '475569',
                  }),
                ],
              })
            );
          } else {
            for (const p of paras) {
              for (const line of p.text.split('\n')) {
                children.push(
                  new Paragraph({
                    spacing: { after: 80 },
                    indent: { left: 240 },
                    border: {
                      left: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8', space: 10 },
                    },
                    children: [
                      new TextRun({
                        text: line,
                        bold: p.isBold,
                        font: FONT_NAME,
                        size: BODY_SIZE,
                        color: '0F172A',
                      }),
                    ],
                  })
                );
              }
            }
          }
        } catch (err) {
          children.push(
            makeWarningParagraph(
              `Không thể trích xuất nội dung tệp Word "${displayName}": ${
                err instanceof Error ? err.message : 'Lỗi đọc tệp DOCX'
              }.`
            )
          );
        }
        continue;
      }

      // 4) Video & other downloadable attachments -> authorized link + metadata
      const relDownload =
        fileRec.downloadUrl ||
        `/api/assignments/${encodeURIComponent(assignment.id)}/submissions/${encodeURIComponent(
          submission.id
        )}/files/${encodeURIComponent(fileRec.id)}/download`;
      const relPreview =
        fileRec.previewUrl ||
        `/api/assignments/${encodeURIComponent(assignment.id)}/submissions/${encodeURIComponent(
          submission.id
        )}/files/${encodeURIComponent(fileRec.id)}/preview`;
      const fullDownloadUrl = baseOrigin ? `${baseOrigin}${relDownload}` : relDownload;
      const fullPreviewUrl = baseOrigin ? `${baseOrigin}${relPreview}` : relPreview;
      const isVideo = ext === '.mp4' || mime.startsWith('video/');

      children.push(
        new Paragraph({
          spacing: { after: 60 },
          indent: { left: 240 },
          children: [
            new TextRun({
              text: isVideo
                ? `Tệp video (${displayName}) — dung lượng ${formatBytes(fileStat.size)}. Vui lòng mở đường dẫn được cấp quyền dưới đây (yêu cầu đăng nhập tài khoản giáo viên/quản trị viên):`
                : `Định dạng ${ext.toUpperCase() || mime} (${displayName}) — dung lượng ${formatBytes(fileStat.size)}. Tải xuống qua đường dẫn được cấp quyền:`,
              font: FONT_NAME,
              size: BODY_SIZE,
              color: '0F172A',
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: isVideo ? 60 : 120 },
          indent: { left: 240 },
          children: [
            new TextRun({
              text: 'Đường dẫn tải xuống: ',
              bold: true,
              font: FONT_NAME,
              size: SMALL_SIZE,
              color: '0F172A',
            }),
            new ExternalHyperlink({
              link: fullDownloadUrl,
              children: [
                new TextRun({
                  text: fullDownloadUrl,
                  style: 'Hyperlink',
                  font: FONT_NAME,
                  size: SMALL_SIZE,
                }),
              ],
            }),
          ],
        })
      );

      if (isVideo) {
        children.push(
          new Paragraph({
            spacing: { after: 120 },
            indent: { left: 240 },
            children: [
              new TextRun({
                text: 'Đường dẫn xem trực tuyến: ',
                bold: true,
                font: FONT_NAME,
                size: SMALL_SIZE,
                color: '0F172A',
              }),
              new ExternalHyperlink({
                link: fullPreviewUrl,
                children: [
                  new TextRun({
                    text: fullPreviewUrl,
                    style: 'Hyperlink',
                    font: FONT_NAME,
                    size: SMALL_SIZE,
                  }),
                ],
              }),
            ],
          })
        );
      }
    }
  }

  // Section III: Score & Teacher Feedback
  children.push(makeSectionHeading('III. KẾT QUẢ CHẤM ĐIỂM & NHẬN XÉT'));
  const isGraded = submission.status === 'graded' && submission.score !== undefined;
  const maxScore = assignment.maxScore || 10;
  const scoreText = isGraded
    ? `${submission.score} / ${maxScore} điểm`
    : 'Chưa chấm điểm';
  const feedbackText =
    (submission.feedback || '').trim() ||
    (isGraded ? 'Chưa có nhận xét chi tiết.' : 'Chưa chấm điểm.');

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        makeInfoRow('Điểm số', scoreText, true),
        makeInfoRow(
          'Trạng thái chấm',
          isGraded
            ? `Đã chấm điểm${submission.gradedBy ? ` (${submission.gradedBy})` : ''}${
                submission.gradedAt ? ` – ${formatDateTimeVN(submission.gradedAt)}` : ''
              }`
            : 'Chưa chấm điểm'
        ),
        makeInfoRow('Nhận xét của giáo viên', feedbackText),
      ],
    })
  );

  return children;
}

function createA4WordDocument(children: Array<Paragraph | Table>, title: string): Document {
  return new Document({
    creator: SEED_SCHOOL.name || 'Trường THCS Lê Quý Đôn',
    title,
    styles: {
      default: {
        document: {
          run: {
            font: FONT_NAME,
            size: BODY_SIZE,
            color: '0F172A',
          },
          paragraph: {
            spacing: { line: 276 }, // ~1.15 line height
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
            },
            margin: {
              top: convertMillimetersToTwip(20),
              bottom: convertMillimetersToTwip(20),
              left: convertMillimetersToTwip(25),
              right: convertMillimetersToTwip(20),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Trang ',
                    font: FONT_NAME,
                    size: 20,
                    color: '64748B',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT_NAME,
                    size: 20,
                    color: '64748B',
                  }),
                  new TextRun({
                    text: ' / ',
                    font: FONT_NAME,
                    size: 20,
                    color: '64748B',
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    font: FONT_NAME,
                    size: 20,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

export async function generateSingleSubmissionWordBuffer(params: {
  assignment: Assignment;
  submission: Submission;
  files: SubmissionFile[];
  baseOrigin?: string;
}): Promise<{ buffer: Buffer; fileName: string }> {
  const children = await buildStudentSubmissionChildren({
    ...params,
    pageBreakBefore: false,
  });
  const doc = createA4WordDocument(
    children,
    `Bài làm - ${params.submission.studentName} - ${params.assignment.title}`
  );
  const buffer = await Packer.toBuffer(doc);
  const fileName = buildSingleWordFileName(
    params.submission.studentName,
    params.assignment.className
  );
  return { buffer, fileName };
}

export async function generateAllSubmissionsCombinedWordBuffer(params: {
  assignment: Assignment;
  submissions: Submission[];
  allFiles: SubmissionFile[];
  baseOrigin?: string;
}): Promise<{ buffer: Buffer; fileName: string }> {
  const children: Array<Paragraph | Table> = [];
  for (let i = 0; i < params.submissions.length; i++) {
    const sub = params.submissions[i];
    const subFiles = params.allFiles.filter(f => f.submissionId === sub.id);
    const block = await buildStudentSubmissionChildren({
      assignment: params.assignment,
      submission: sub,
      files: subFiles,
      baseOrigin: params.baseOrigin,
      pageBreakBefore: i > 0,
    });
    children.push(...block);
  }
  const doc = createA4WordDocument(children, `Toàn bộ bài làm - ${params.assignment.title}`);
  const buffer = await Packer.toBuffer(doc);
  const fileName = buildBulkExportFileName(
    params.assignment.title,
    params.assignment.className,
    'docx'
  );
  return { buffer, fileName };
}

export async function generateAllSubmissionsZipBuffer(params: {
  assignment: Assignment;
  submissions: Submission[];
  allFiles: SubmissionFile[];
  baseOrigin?: string;
}): Promise<{ buffer: Buffer; fileName: string; entryCount: number }> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const sub of params.submissions) {
    const subFiles = params.allFiles.filter(f => f.submissionId === sub.id);
    const { buffer, fileName } = await generateSingleSubmissionWordBuffer({
      assignment: params.assignment,
      submission: sub,
      files: subFiles,
      baseOrigin: params.baseOrigin,
    });

    let uniqueName = fileName;
    if (usedNames.has(uniqueName.toLowerCase())) {
      const base = fileName.replace(/\.docx$/i, '');
      uniqueName = `${base}_Lan${sub.attemptNumber || 1}.docx`;
      let suffix = 2;
      while (usedNames.has(uniqueName.toLowerCase())) {
        uniqueName = `${base}_${sub.studentCode}_${suffix}.docx`;
        suffix++;
      }
    }
    usedNames.add(uniqueName.toLowerCase());
    zip.file(uniqueName, buffer);
  }

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const fileName = buildBulkExportFileName(
    params.assignment.title,
    params.assignment.className,
    'zip'
  );
  return { buffer, fileName, entryCount: usedNames.size };
}
