import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import PDFDocument from 'pdfkit';
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  TextRun,
} from 'docx';
import type { Assignment, Submission, SubmissionFile } from '../src/types';
import {
  UPLOADS_ROOT,
  CANONICAL_MIME_BY_EXT,
  resolveConfinedPath,
  sanitizeIdSegment,
} from './submissionFileStorage';

export const DEMO_LABEL = 'Bài làm mẫu – Dữ liệu demo';

export const DEMO_SUBMISSION_IDS = new Set<string>([
  'sub-01', 'sub-02', 'sub-03', 'sub-04', 'sub-04-a1', 'sub-05', 'sub-06',
  'sub-07', 'sub-08', 'sub-09', 'sub-10', 'sub-11', 'sub-12', 'sub-13',
  'sub-14', 'sub-15', 'sub-16', 'sub-19', 'sub-20', 'sub-21', 'sub-22',
]);

const FONT_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

const JPG_ASSET_MAP: Record<string, string> = {
  'sub-03': 'src/assets/images/hinh_hoc_van_an_60deg_1798204608703.jpg',
  'sub-09': 'src/assets/images/hinh_hoc_thu_trang_angle_1798204609436.jpg',
  'sub-10': 'src/assets/images/hinh_hoc_minh_khoi_angle_1798204608030.jpg',
};

function getTopicWorkedLines(asg: Assignment): string[] {
  switch (asg.id) {
    case 'asg-01':
      return [
        '1. Tính tổng hai phân số: 2/3 + 5/6 = 4/6 + 5/6 = 9/6 = 3/2.',
        '2. Tính hiệu phân số: 7/4 - 5/6 = 21/12 - 10/12 = 11/12.',
        '3. Tính nhanh biểu thức: (3/5 + 1/4) + (2/5 + 3/4) = (3/5 + 2/5) + (1/4 + 3/4) = 1 + 1 = 2.',
        '4. Nhận xét: Quy đồng mẫu số chung bằng BCNN giúp phép tính ngắn gọn và ít sai sót.',
      ];
    case 'asg-02':
      return [
        '1. Vẽ tia Ox nằm ngang, đặt thước đo góc có tâm trùng đỉnh O và vạch 0° trùng tia Ox.',
        '2. Đánh dấu điểm tại vạch 60°, vẽ tia Oy đi qua điểm đó ta được góc xOy = 60°.',
        '3. Xác định tia phân giác Oz nằm giữa Ox và Oy sao cho góc xOz = góc zOy = 60° / 2 = 30°.',
        '4. Kết luận: Tia Oz chia góc xOy thành hai góc kề nhau bằng nhau, mỗi góc bằng 30°.',
      ];
    case 'asg-03':
      return [
        '1. Mục tiêu: Chế tạo thước đo đa năng kết hợp thước thẳng (cm) và thước đo góc (0° – 180°).',
        '2. Vật liệu: Bìa cứng tái chế, mica trong suốt, bút lông dầu, đinh tán xoay tại tâm O.',
        '3. Kết quả thử nghiệm: Đo chính xác góc 30°, 45°, 60°, 90° và 120° với sai số dưới 1°.',
        '4. Kết luận: Sản phẩm gọn nhẹ, dễ dùng trong giờ học Hình học lớp 6.',
      ];
    case 'asg-04':
      return [
        '1. Công thức tốc độ: v = s / t (trong đó s là quãng đường, t là thời gian).',
        '2. Ví dụ 1: s = 12 km, t = 0,5 giờ => v = 12 / 0,5 = 24 km/h (≈ 6,67 m/s).',
        '3. Đồ thị quãng đường – thời gian của chuyển động đều là một đường thẳng đi qua gốc tọa độ.',
        '4. Độ dốc càng lớn thì tốc độ chuyển động của vật càng lớn.',
      ];
    case 'asg-05':
      return [
        '1. Mở đoạn: Giới thiệu vai trò của tiếng cười trào phúng trong văn học phê phán thói hư tật xấu.',
        '2. Thân đoạn: Tiếng cười vừa hài hước nhẹ nhàng vừa sắc sảo, giúp người đọc tự nhìn lại mình.',
        '3. Dẫn chứng: Tác phẩm văn học dân gian và trào phúng trung đại/hiện đại Việt Nam.',
        '4. Kết đoạn: Giá trị nhân văn sâu sắc của tiếng cười nhằm xây dựng lối sống trung thực, tích cực.',
      ];
    case 'asg-06':
      return [
        '1. Phân tích thừa số nguyên tố: 24 = 2^3 × 3; 36 = 2^2 × 3^2.',
        '2. ƯCLN(24, 36) = 2^2 × 3 = 12.',
        '3. BCNN(24, 36) = 2^3 × 3^2 = 72.',
        '4. Kiểm tra: ƯCLN(24, 36) × BCNN(24, 36) = 12 × 72 = 864 = 24 × 36 (Đúng).',
      ];
    default:
      return [
        'Nội dung bài làm mẫu được tạo phục vụ trình diễn chức năng xem trước và tải xuống.',
        'Tất cả dữ liệu đều được gắn nhãn rõ ràng là dữ liệu demo.',
      ];
  }
}

function generatePdfBuffer(asg: Assignment, sub: Submission, fileName: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const hasRegular = fs.existsSync(FONT_REGULAR);
    const hasBold = fs.existsSync(FONT_BOLD);
    if (hasRegular) doc.registerFont('VN', FONT_REGULAR);
    if (hasBold) doc.registerFont('VN-Bold', FONT_BOLD);
    const fontRegular = hasRegular ? 'VN' : 'Helvetica';
    const fontBold = hasBold ? 'VN-Bold' : 'Helvetica-Bold';

    // Banner
    doc.rect(48, 44, 499, 34).fill('#0D2240');
    doc.fillColor('#00D9FF').font(fontBold).fontSize(12).text(
      `★ ${DEMO_LABEL.toUpperCase()}`,
      60,
      54
    );

    doc.fillColor('#0F172A').font(fontBold).fontSize(16).text(
      asg.title,
      48,
      96,
      { width: 499 }
    );
    doc.moveDown(0.5);

    doc.font(fontRegular).fontSize(10.5).fillColor('#334155');
    doc.text(`Môn học: ${asg.subject}   |   Lớp: ${asg.className}`);
    doc.text(`Học sinh: ${sub.studentName} (${sub.studentCode})   |   Lần nộp: ${sub.attemptNumber || 1}`);
    doc.text(`Tên tệp gốc: ${fileName}`);
    doc.text(`Thời gian nộp (mẫu): ${sub.submittedAt.replace('T', ' ').slice(0, 19)}`);

    doc.moveDown(0.8);
    doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#CBD5E1').lineWidth(1).stroke();
    doc.moveDown(0.8);

    // Student text content
    doc.font(fontBold).fontSize(12).fillColor('#0F172A').text('I. Nội dung bài làm trình bày');
    doc.moveDown(0.35);
    doc.font(fontRegular).fontSize(11).fillColor('#1E293B').text(
      sub.content || '(Bài làm mẫu đính kèm)',
      { width: 499, lineGap: 4 }
    );

    doc.moveDown(0.9);
    doc.font(fontBold).fontSize(12).fillColor('#0F172A').text('II. Hướng dẫn & lời giải chi tiết (minh họa)');
    doc.moveDown(0.35);
    doc.font(fontRegular).fontSize(10.5).fillColor('#1E293B');
    for (const line of getTopicWorkedLines(asg)) {
      doc.text(line, { width: 499, lineGap: 3 });
      doc.moveDown(0.25);
    }

    // Draw topic-specific vector diagrams
    if (asg.id === 'asg-02') {
      const oy = Math.min(doc.y + 150, 680);
      const ox = 150;
      const len = 180;
      const rad60 = (60 * Math.PI) / 180;
      const rad30 = (30 * Math.PI) / 180;

      doc.save();
      doc.strokeColor('#0F3A7D').lineWidth(2);
      // Ray Ox
      doc.moveTo(ox, oy).lineTo(ox + len, oy).stroke();
      // Ray Oy (60 deg)
      doc.moveTo(ox, oy).lineTo(ox + len * Math.cos(rad60), oy - len * Math.sin(rad60)).stroke();
      // Bisector Oz (30 deg, dashed red)
      doc.strokeColor('#DC2626').lineWidth(1.6).dash(6, { space: 4 });
      doc.moveTo(ox, oy).lineTo(ox + len * Math.cos(rad30), oy - len * Math.sin(rad30)).stroke();
      doc.undash();

      // Arcs
      doc.strokeColor('#0F172A').lineWidth(1);
      doc.path(`M ${ox + 50} ${oy} A 50 50 0 0 0 ${ox + 50 * Math.cos(rad30)} ${oy - 50 * Math.sin(rad30)}`).stroke();
      doc.path(`M ${ox + 75} ${oy} A 75 75 0 0 0 ${ox + 75 * Math.cos(rad60)} ${oy - 75 * Math.sin(rad60)}`).stroke();

      doc.font(fontBold).fontSize(11).fillColor('#0F172A');
      doc.text('O', ox - 16, oy - 4);
      doc.text('x', ox + len + 6, oy - 6);
      doc.text('y', ox + len * Math.cos(rad60) + 6, oy - len * Math.sin(rad60) - 8);
      doc.fillColor('#DC2626').text('z (tia phân giác)', ox + len * Math.cos(rad30) + 8, oy - len * Math.sin(rad30) - 6);
      doc.fillColor('#0F172A').font(fontRegular).fontSize(10);
      doc.text('30°', ox + 56, oy - 22);
      doc.text('30°', ox + 36, oy - 44);
      doc.text('∠xOy = 60°', ox + 84, oy - 72);
      doc.restore();
    } else if (asg.id === 'asg-04') {
      const originX = 110;
      const originY = Math.min(doc.y + 150, 690);
      doc.save();
      // Axes
      doc.strokeColor('#0F172A').lineWidth(1.5);
      doc.moveTo(originX, originY).lineTo(originX + 260, originY).stroke(); // t axis
      doc.moveTo(originX, originY).lineTo(originX, originY - 120).stroke(); // s axis
      // Grid line
      doc.strokeColor('#0284C7').lineWidth(2);
      doc.moveTo(originX, originY).lineTo(originX + 220, originY - 100).stroke();
      doc.font(fontBold).fontSize(10).fillColor('#0F172A');
      doc.text('s (km)', originX - 42, originY - 126);
      doc.text('t (giờ)', originX + 266, originY - 6);
      doc.text('O', originX - 14, originY + 2);
      doc.font(fontRegular).fontSize(9.5).fillColor('#0284C7');
      doc.text('Đồ thị chuyển động đều (v = 24 km/h)', originX + 90, originY - 82);
      doc.restore();
    } else if (asg.id === 'asg-03') {
      const cx = 290;
      const cy = Math.min(doc.y + 135, 690);
      doc.save();
      doc.strokeColor('#0F3A7D').lineWidth(2);
      doc.path(`M ${cx - 100} ${cy} A 100 100 0 0 1 ${cx + 100} ${cy} Z`).stroke();
      doc.font(fontRegular).fontSize(9.5).fillColor('#334155');
      doc.text('0°', cx + 105, cy - 6);
      doc.text('90°', cx - 10, cy - 116);
      doc.text('180°', cx - 128, cy - 6);
      doc.text('Mô hình thước đo góc đa năng (tâm O)', cx - 96, cy + 12);
      doc.restore();
    }

    // Footer disclaimer
    doc.font(fontRegular).fontSize(9).fillColor('#64748B').text(
      `${DEMO_LABEL} — Tài liệu minh họa tự động cho môi trường thử nghiệm Smart Class 4.0.`,
      48,
      780,
      { width: 499, align: 'center' }
    );

    doc.end();
  });
}

async function generateDocxBuffer(asg: Assignment, sub: Submission, fileName: string): Promise<Buffer> {
  const worked = getTopicWorkedLines(asg);
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            shading: { type: ShadingType.CLEAR, fill: '0D2240', color: 'auto' },
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: `  ★ ${DEMO_LABEL.toUpperCase()}  `,
                bold: true,
                color: '00D9FF',
                size: 24,
              }),
            ],
          }),
          new Paragraph({
            text: asg.title,
            heading: HeadingLevel.HEADING_1,
            spacing: { after: 120 },
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({ text: 'Môn học: ', bold: true }),
              new TextRun(`${asg.subject}   |   `),
              new TextRun({ text: 'Lớp: ', bold: true }),
              new TextRun(asg.className),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({ text: 'Học sinh: ', bold: true }),
              new TextRun(`${sub.studentName} (${sub.studentCode})   |   `),
              new TextRun({ text: 'Tên tệp gốc: ', bold: true }),
              new TextRun(fileName),
            ],
          }),
          new Paragraph({
            text: 'I. Nội dung bài làm trình bày',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 100 },
          }),
          new Paragraph({
            text: sub.content || '(Bài làm mẫu đính kèm)',
            spacing: { after: 160 },
          }),
          new Paragraph({
            text: 'II. Nội dung chi tiết minh họa',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 120, after: 100 },
          }),
          ...worked.map(line => new Paragraph({ text: line, spacing: { after: 100 } })),
          new Paragraph({
            spacing: { before: 260 },
            children: [
              new TextRun({
                text: `${DEMO_LABEL} — Tệp DOCX minh họa phục vụ kiểm thử xem/tải bài nộp trong Smart Class 4.0.`,
                italics: true,
                color: '64748B',
                size: 18,
              }),
            ],
          }),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

function generateDemoMp4(outPath: string, title: string, studentName: string): void {
  const safeTitle = title.replace(/[:'\\]/g, ' ').slice(0, 56);
  const safeStudent = studentName.replace(/[:'\\]/g, ' ').slice(0, 40);
  const filter = [
    `drawbox=x=60:y=60:w=1160:h=600:color=#00D9FF@0.35:t=3`,
    `drawtext=fontfile=${FONT_BOLD}:text='BAI LAM MAU - DU LIEU DEMO':fontcolor=#00D9FF:fontsize=30:x=(w-text_w)/2:y=150`,
    `drawtext=fontfile=${FONT_BOLD}:text='${safeTitle}':fontcolor=#F4F7FF:fontsize=34:x=(w-text_w)/2:y=290`,
    `drawtext=fontfile=${FONT_REGULAR}:text='Hoc sinh\\: ${safeStudent}':fontcolor=#A9BCD5:fontsize=24:x=(w-text_w)/2:y=380`,
    `drawtext=fontfile=${FONT_REGULAR}:text='Smart Class 4.0 - Video thuyet minh STEM mau (4 giay)':fontcolor=#18D9A0:fontsize=22:x=(w-text_w)/2:y=480`,
  ].join(',');

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-f', 'lavfi',
      '-i', 'color=c=#081A35:s=1280x720:d=4:r=24',
      '-vf', filter,
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      outPath,
    ],
    { stdio: 'pipe' }
  );
}

export async function runSeedDemoSubmissionFiles(): Promise<{
  createdCount: number;
  updatedCount: number;
  files: Array<{ fileId: string; fileName: string; ext: string; sizeBytes: number }>;
}> {
  const dbPath = path.resolve(process.cwd(), '.data', 'assignments-db.json');
  if (!fs.existsSync(dbPath)) {
    throw new Error('Không tìm thấy tệp cơ sở dữ liệu .data/assignments-db.json');
  }
  const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  const submissions: Submission[] = db.submissions || [];
  const assignments: Assignment[] = db.assignments || [];
  const submissionFiles: SubmissionFile[] = db.submission_files || [];

  let createdCount = 0;
  let updatedCount = 0;
  const results: Array<{ fileId: string; fileName: string; ext: string; sizeBytes: number }> = [];

  for (const fileRec of submissionFiles) {
    // STRICTLY only process known seeded demo submissions; never fabricate real student files!
    if (!DEMO_SUBMISSION_IDS.has(fileRec.submissionId)) {
      continue;
    }

    const sub = submissions.find(s => s.id === fileRec.submissionId);
    if (!sub) continue;
    const asg = assignments.find(a => a.id === sub.assignmentId);
    if (!asg) continue;

    const ext = path.extname(fileRec.fileName).toLowerCase();
    const safeAsg = sanitizeIdSegment(asg.id);
    const safeStu = sanitizeIdSegment(sub.studentId);
    const safeSub = sanitizeIdSegment(sub.id);
    const safeFile = sanitizeIdSegment(fileRec.id);
    const relPath = path.join(safeAsg, safeStu, safeSub, `${safeFile}${ext}`);
    const absPath = resolveConfinedPath(UPLOADS_ROOT, relPath);
    if (!absPath) continue;

    fs.mkdirSync(path.dirname(absPath), { recursive: true });

    let sizeBytes = 0;
    if (!fs.existsSync(absPath) || fs.statSync(absPath).size === 0) {
      if (ext === '.jpg' || ext === '.jpeg') {
        const assetRel = JPG_ASSET_MAP[sub.id];
        if (assetRel && fs.existsSync(path.resolve(process.cwd(), assetRel))) {
          fs.copyFileSync(path.resolve(process.cwd(), assetRel), absPath);
        } else {
          // Fallback valid generated JPEG via ImageMagick if unexpected demo id
          execFileSync('convert', [
            '-size', '960x640', 'xc:#F8FAFC',
            '-fill', '#0D2240', '-pointsize', '26',
            '-annotate', '+60+80', DEMO_LABEL,
            absPath,
          ]);
        }
      } else if (ext === '.pdf') {
        const buf = await generatePdfBuffer(asg, sub, fileRec.fileName);
        fs.writeFileSync(absPath, buf);
      } else if (ext === '.docx') {
        const buf = await generateDocxBuffer(asg, sub, fileRec.fileName);
        fs.writeFileSync(absPath, buf);
      } else if (ext === '.mp4') {
        generateDemoMp4(absPath, asg.title, sub.studentName);
      } else {
        continue;
      }
      createdCount++;
    }

    sizeBytes = fs.statSync(absPath).size;
    const baseApi = `/api/assignments/${encodeURIComponent(asg.id)}/submissions/${encodeURIComponent(
      sub.id
    )}/files/${encodeURIComponent(fileRec.id)}`;

    const expectedStoragePath = path.posix.join('submissions', safeAsg, safeStu, safeSub, `${safeFile}${ext}`);
    const expectedMime = CANONICAL_MIME_BY_EXT[ext] || fileRec.mimeType || 'application/octet-stream';

    const isAlreadyUpToDate =
      fileRec.storagePath === expectedStoragePath &&
      fileRec.fileSizeBytes === sizeBytes &&
      fileRec.mimeType === expectedMime &&
      fileRec.url === `${baseApi}/download` &&
      fileRec.downloadUrl === `${baseApi}/download` &&
      fileRec.previewUrl === `${baseApi}/preview` &&
      fileRec.available === true &&
      fileRec.isDemo === true &&
      fileRec.demoLabel === DEMO_LABEL;

    if (!isAlreadyUpToDate) {
      fileRec.assignmentId = asg.id;
      fileRec.studentId = sub.studentId;
      fileRec.originalName = fileRec.originalName || fileRec.fileName;
      fileRec.extension = ext;
      fileRec.storagePath = expectedStoragePath;
      fileRec.fileSizeBytes = sizeBytes;
      fileRec.mimeType = expectedMime;
      fileRec.url = `${baseApi}/download`;
      fileRec.downloadUrl = `${baseApi}/download`;
      fileRec.previewUrl = `${baseApi}/preview`;
      fileRec.available = true;
      fileRec.isDemo = true;
      fileRec.demoLabel = DEMO_LABEL;
      updatedCount++;
    }

    results.push({
      fileId: fileRec.id,
      fileName: fileRec.fileName,
      ext,
      sizeBytes,
    });
  }

  if (updatedCount > 0) {
    const tmpPath = `${dbPath}.tmp-${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpPath, dbPath);
  }

  return { createdCount, updatedCount, files: results };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSeedDemoSubmissionFiles()
    .then(res => {
      console.log(`SEEDED DEMO FILES: created=${res.createdCount}, updated=${res.updatedCount}`);
      for (const f of res.files) {
        console.log(`  ✓ ${f.fileName} (${f.ext}, ${f.sizeBytes} bytes)`);
      }
    })
    .catch(err => {
      console.error('Failed seeding demo files:', err);
      process.exit(1);
    });
}
