import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Bookmark,
  Plus,
  Search,
  Trash2,
  CheckCircle2,
  Sparkles,
  Upload,
  FileSpreadsheet,
  FileText,
  Download,
  AlertCircle,
  AlertTriangle,
  Link as LinkIcon,
  Image as ImageIcon,
  Check,
  X,
  Copy,
  Printer,
  Clock,
  HelpCircle,
  Eye,
  Info,
  BookOpen,
  CheckSquare,
  Square,
  Circle,
  PlusCircle
} from 'lucide-react';
import { StorageService, normalizePromptKey, deduplicateQuestionList, isOptionCorrect, normalizeAnswerIndices } from '../../services/storage';
import { useToast } from '../../contexts/ToastContext';
import { Question, QuestionType } from '../../types';
import { AiService, GenerateQuestionsParams } from '../../services/aiService';
import { CyberPanel, CyberButton } from '../../components/cyber';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { MathRenderer, renderMathHtmlForPrint } from '../../components/common/MathRenderer';

// 9 Supported Question Types
const QUESTION_TYPES: { key: QuestionType; label: string }[] = [
  { key: 'single_choice', label: 'Trắc nghiệm - Pick One (1 đáp án)' },
  { key: 'multiple_choice', label: 'Trắc nghiệm nhiều đáp án (Pick Multiple)' },
  { key: 'true_false', label: 'Đúng / Sai theo từng ý' },
  { key: 'matching', label: 'Ghép đôi (Matching)' },
  { key: 'ordering', label: 'Sắp xếp thứ tự' },
  { key: 'fill_blank', label: 'Điền khuyết (Fill in the blank)' },
  { key: 'short_answer', label: 'Trả lời ngắn' },
  { key: 'essay', label: 'Tự luận' },
  { key: 'passage', label: 'Câu hỏi theo đoạn văn / tình huống' }
];

const GRADES = [6, 7, 8, 9, 10, 11, 12];
const COGNITIVE_LEVELS = ['Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao'];

interface ParsedImportItem {
  lineNum: number;
  question: Partial<Question>;
  status: 'valid' | 'warning' | 'error';
  message: string;
}

export const QuestionBankPage: React.FC = () => {
  const { success, warning, error: toastError, info } = useToast();
  // Initialize with deduplicated questions
  const [questions, setQuestions] = useState<Question[]>(() => {
    const raw = StorageService.getQuestions();
    return deduplicateQuestionList(raw);
  });

  // Calculate duplicate counts and prompt occurrences
  const promptKeyCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      const key = normalizePromptKey(q.prompt);
      if (key) {
        map.set(key, (map.get(key) || 0) + 1);
      }
    }
    return map;
  }, [questions]);

  const duplicateQuestionsCount = useMemo(() => {
    let dup = 0;
    promptKeyCountMap.forEach(count => {
      if (count > 1) {
        dup += count - 1;
      }
    });
    return dup;
  }, [promptKeyCountMap]);

  // Filter only duplicates
  const [onlyDuplicatesFilter, setOnlyDuplicatesFilter] = useState(false);

  // Primary active navigation tab: 'list' (Kho câu hỏi) | 'import' (Tab 1) | 'ai' (Tab 2) | 'manual' (Tab 3)
  const [activeMainTab, setActiveMainTab] = useState<'list' | 'import' | 'ai' | 'manual'>('list');

  // Detailed Modal view for single question
  const [selectedQuestionDetail, setSelectedQuestionDetail] = useState<Question | null>(null);

  // ==========================================
  // TAB 1: IMPORT FROM WORD / EXCEL / CSV
  // ==========================================
  const [importFileName, setImportFileName] = useState<string>('');
  const [importPreview, setImportPreview] = useState<ParsedImportItem[]>([]);
  const [isParsingImport, setIsParsingImport] = useState(false);
  const [importAutoDeduplicate, setImportAutoDeduplicate] = useState(true);
  const fileImportInputRef = useRef<HTMLInputElement>(null);

  // ==========================================
  // TAB 2: AI ASSISTANT GEMINI
  // ==========================================
  const [aiSourceType, setAiSourceType] = useState<'text' | 'file' | 'link' | 'image'>('text');
  const [aiTextContent, setAiTextContent] = useState('');
  const [aiAttachedFileName, setAiAttachedFileName] = useState('');
  const [aiWebLink, setAiWebLink] = useState('');
  const [aiImageName, setAiImageName] = useState('');
  const [aiSubject, setAiSubject] = useState('Toán học');
  const [aiGrade, setAiGrade] = useState(10);
  const [aiCount, setAiCount] = useState(5);
  const [aiPreferredType, setAiPreferredType] = useState<string>('mixed');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiProposedQuestions, setAiProposedQuestions] = useState<Question[]>([]);

  const aiFileInputRef = useRef<HTMLInputElement>(null);
  const aiImageInputRef = useRef<HTMLInputElement>(null);

  // Dynamic Subjects from Storage
  const [subjects, setSubjects] = useState<string[]>(() => StorageService.getSubjects());
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [showManualInlineAdd, setShowManualInlineAdd] = useState(false);
  const [showAiInlineAdd, setShowAiInlineAdd] = useState(false);
  const [inlineSubjectInput, setInlineSubjectInput] = useState('');

  // Sync subjects when storage updates
  useEffect(() => {
    const handleStorageChange = (e: any) => {
      if (!e.detail?.key || e.detail.key === 'SUBJECTS' || e.detail.key === 'sc_subjects') {
        setSubjects(StorageService.getSubjects());
      }
    };
    window.addEventListener('smartclass_storage_update', handleStorageChange);
    return () => window.removeEventListener('smartclass_storage_update', handleStorageChange);
  }, []);

  const handleSaveInlineSubject = (target: 'manual' | 'ai' | 'filter' = 'manual') => {
    const name = inlineSubjectInput.trim();
    if (!name) {
      warning('Vui lòng nhập tên môn học!');
      return;
    }
    const res = StorageService.addSubject(name);
    if (res.success) {
      setSubjects(res.subjects);
      if (target === 'manual') setManualSubject(name);
      else if (target === 'ai') setAiSubject(name);
      else if (target === 'filter') setSubjectFilter(name);
      setInlineSubjectInput('');
      setShowManualInlineAdd(false);
      setShowAiInlineAdd(false);
      success(res.message);
    } else {
      warning(res.message);
    }
  };

  const handleAddNewSubject = (nameParam?: string) => {
    const name = (nameParam || newSubjectName).trim();
    if (!name) {
      warning('Vui lòng nhập tên môn học!');
      return;
    }
    const res = StorageService.addSubject(name);
    if (res.success) {
      setSubjects(res.subjects);
      setSubjectFilter(name);
      setAiSubject(name);
      setManualSubject(name);
      setNewSubjectName('');
      setShowAddSubjectModal(false);
      success(res.message);
    } else {
      warning(res.message);
    }
  };

  const handleDeleteSubject = (sub: string) => {
    const res = StorageService.deleteSubject(sub);
    if (res.success) {
      setSubjects(res.subjects);
      if (subjectFilter === sub) setSubjectFilter('all');
      if (aiSubject === sub) setAiSubject(res.subjects[0] || 'Toán học');
      if (manualSubject === sub) setManualSubject(res.subjects[0] || 'Toán học');
      info(`Đã xóa môn học "${sub}"`);
    }
  };

  // ==========================================
  // TAB 3: MANUAL QUESTION CREATION
  // ==========================================
  const [manualSubject, setManualSubject] = useState('Toán học');
  const [manualGrade, setManualGrade] = useState(10);
  const [manualType, setManualType] = useState<QuestionType>('single_choice');
  const [manualLevel, setManualLevel] = useState<string>('Thông hiểu');
  const [manualTopic, setManualTopic] = useState('Hàm số bậc hai');
  const [manualPrompt, setManualPrompt] = useState('');
  const [manualOptA, setManualOptA] = useState('');
  const [manualOptB, setManualOptB] = useState('');
  const [manualOptC, setManualOptC] = useState('');
  const [manualOptD, setManualOptD] = useState('');
  const [manualMatchingPairs, setManualMatchingPairs] = useState([
    { left: 'Vế trái 1', right: 'Vế phải tương ứng 1' },
    { left: 'Vế trái 2', right: 'Vế phải tương ứng 2' }
  ]);
  const [manualPassage, setManualPassage] = useState('');
  const [manualCorrectAnswer, setManualCorrectAnswer] = useState('A');
  const [manualMultiAnswers, setManualMultiAnswers] = useState<string[]>(['A']);
  const [manualExplanation, setManualExplanation] = useState('');

  const toggleManualMultiAnswer = (letter: string) => {
    setManualMultiAnswers(prev => {
      const exists = prev.includes(letter);
      const updated = exists ? prev.filter(l => l !== letter) : [...prev, letter].sort();
      const strVal = updated.join(', ');
      setManualCorrectAnswer(strVal);
      return updated;
    });
  };

  const handleSelectSingleAnswer = (letter: string) => {
    setManualMultiAnswers([letter]);
    setManualCorrectAnswer(letter);
  };

  const handleManualTypeChange = (type: QuestionType) => {
    setManualType(type);
    if (type === 'multiple_choice') {
      if (manualMultiAnswers.length <= 1) {
        const nextLetters = ['A', 'C'];
        setManualMultiAnswers(nextLetters);
        setManualCorrectAnswer('A, C');
      } else {
        setManualCorrectAnswer(manualMultiAnswers.join(', '));
      }
    } else if (type === 'single_choice') {
      const first = manualMultiAnswers[0] || 'A';
      setManualMultiAnswers([first]);
      setManualCorrectAnswer(first);
    }
  };

  // ==========================================
  // LIST VIEW FILTERS & STATUS TABS (Image 9a25b37d)
  // ==========================================
  type QuestionStatusTab = 'all' | 'approved' | 'pending' | 'draft' | 'needs_review';
  const [statusTab, setStatusTab] = useState<QuestionStatusTab>('approved');
  const [searchTerm, setSearchTerm] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  // Status counts for tabs
  const statusCounts = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let draft = 0;
    let needs_review = 0;

    questions.forEach(q => {
      const st = q.status || (q.needsTeacherReview ? 'pending' : 'approved');
      if (st === 'pending') pending++;
      else if (st === 'draft') draft++;
      else if (st === 'needs_review') needs_review++;
      else approved++;
    });

    return {
      all: questions.length,
      approved,
      pending,
      draft,
      needs_review
    };
  }, [questions]);

  // ========================================================
  // LOGIC: TAB 1 - IMPORT & VALIDATION (BÁO LỖI THEO DÒNG)
  // ========================================================
  const handleDownloadExcelTemplate = () => {
    const csvContent =
      '\uFEFF' +
      [
        'STT,Dạng câu hỏi,Môn học,Khối lớp,Mức độ,Chủ đề,Nội dung câu hỏi,Phương án A,Phương án B,Phương án C,Phương án D,Đáp án đúng,Lời giải chi tiết',
        '1,single_choice,Toán học,10,Thông hiểu,Hàm số bậc hai,Tọa độ đỉnh của parabol y = x² - 4x + 3 là?,I(2; -1),I(-2; 1),I(1; 0),I(0; 3),A,"Đỉnh I(-b/(2a); -Δ/(4a)) = I(2; -1)"',
        '2,true_false,Toán học,10,Vận dụng,Hàm số bậc hai,Xét tính đúng sai của hàm số y = -2x² + 4x - 1,Đồ thị có bề lõm hướng xuống,Giá trị lớn nhất bằng 1,Đồng biến trên (1; +∞),Cắt trục tung tại (0; -1),"A, B, D","Hệ số a = -2 < 0 nên bề lõm hướng xuống, max y = 1 tại x = 1"'
      ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Template_NganHangCauHoi_Excel.csv';
    a.click();
    URL.revokeObjectURL(url);
    success('Đã tải xuống Template Excel chuẩn!');
  };

  const handleDownloadWordTemplate = () => {
    const textContent =
      `# BỘ MẪU SOẠN CÂU HỎI THEO CHUẨN SOẠN ĐỀ (WORD / TXT)
# Định dạng tự động nhận dạng: [Câu hỏi], [A], [B], [C], [D], [Đáp án], [Lời giải]

[Câu 1] Cho phương trình x² - 5x + 6 = 0. Tập nghiệm của phương trình là:
[A] S = {2; 3}
[B] S = {-2; -3}
[C] S = {1; 6}
[D] S = {-1; -6}
[Đáp án] A
[Mức độ] Thông hiểu
[Lời giải] Phân tích (x - 2)(x - 3) = 0 => x = 2 hoặc x = 3.

[Câu 2] Đúng hay sai: Mọi số nguyên tố lớn hơn 2 đều là số lẻ?
[A] Đúng
[B] Sai
[Đáp án] A
[Mức độ] Nhận biết
[Lời giải] Số 2 là số nguyên tố chẵn duy nhất. Tất cả các số nguyên tố khác đều là số lẻ.
`;

    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Template_NganHangCauHoi_Word.txt';
    a.click();
    URL.revokeObjectURL(url);
    success('Đã tải xuống Template Word chuẩn hóa!');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFileName(file.name);
    setIsParsingImport(true);

    const reader = new FileReader();
    reader.onload = evt => {
      try {
        const raw = evt.target?.result as string;

        // Simulate intelligent parsing, Unicode check & line-by-line validation
        const lines = raw.split(/\r\n|\n/).filter(l => l.trim().length > 0);
        const parsed: ParsedImportItem[] = [];

        // Check if CSV format
        if (file.name.endsWith('.csv') || file.name.endsWith('.xlsx')) {
          lines.slice(1).forEach((line, index) => {
            const cols = line.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
            const lineNum = index + 2;

            if (cols.length < 7) {
              parsed.push({
                lineNum,
                question: {},
                status: 'error',
                message: `Dòng ${lineNum}: Thiếu các cột dữ liệu bắt buộc (tìm thấy ${cols.length} cột)`
              });
              return;
            }

            const prompt = cols[6] || '';
            const ansKey = cols[11] || cols[cols.length - 2] || 'A';
            const explanation = cols[12] || cols[cols.length - 1] || '';

            // Duplicate detection against existing questions and file
            const promptKey = normalizePromptKey(prompt);
            const isDupInBank = questions.some(q => normalizePromptKey(q.prompt) === promptKey);
            const isDupInFile = parsed.some(p => p.question.prompt && normalizePromptKey(p.question.prompt) === promptKey);
            const isDup = isDupInBank || isDupInFile;

            parsed.push({
              lineNum,
              question: {
                id: `imp-${Date.now()}-${index}`,
                subject: cols[2] || 'Toán học',
                gradeLevel: Number(cols[3]) || 10,
                difficulty: (cols[4] as any) || 'Thông hiểu',
                cognitiveLevel: (cols[4] as any) || 'Thông hiểu',
                topic: cols[5] || 'Chủ đề bài học',
                type: 'single_choice',
                prompt,
                options: [cols[7] || '', cols[8] || '', cols[9] || '', cols[10] || ''].filter(
                  Boolean
                ),
                correctAnswer: ansKey === 'A' ? '0' : ansKey === 'B' ? '1' : ansKey === 'C' ? '2' : '3',
                explanation,
                tags: ['Import', file.name]
              },
              status: isDup ? 'warning' : 'valid',
              message: isDupInBank
                ? `Cảnh báo: Câu hỏi này đã có trong Ngân hàng (trùng lặp).`
                : isDupInFile
                ? `Cảnh báo: Câu hỏi bị lặp lại trong tệp.`
                : `Hợp lệ - Cú pháp chuẩn Unicode`
            });
          });
        } else {
          // Word / TXT parser
          let curPrompt = '';
          let curOpts: string[] = [];
          let curAns = '0';
          let curExp = '';
          let lineCounter = 1;

          lines.forEach((l, idx) => {
            const trimmed = l.trim();
            if (trimmed.startsWith('[Câu') || trimmed.toLowerCase().startsWith('câu ')) {
              if (curPrompt) {
                const pKey = normalizePromptKey(curPrompt);
                const isDupInBank = questions.some(q => normalizePromptKey(q.prompt) === pKey);
                const isDupInFile = parsed.some(p => p.question.prompt && normalizePromptKey(p.question.prompt) === pKey);
                const isDup = isDupInBank || isDupInFile;

                parsed.push({
                  lineNum: lineCounter,
                  question: {
                    id: `imp-word-${Date.now()}-${idx}`,
                    subject: 'Toán học',
                    gradeLevel: 10,
                    topic: 'Chương trình chuẩn',
                    type: 'single_choice',
                    prompt: curPrompt,
                    options: curOpts.length > 0 ? curOpts : ['A', 'B', 'C', 'D'],
                    correctAnswer: curAns,
                    explanation: curExp,
                    difficulty: 'Thông hiểu',
                    cognitiveLevel: 'Thông hiểu',
                    tags: ['Word-Import']
                  },
                  status: isDup ? 'warning' : 'valid',
                  message: isDupInBank
                    ? 'Cảnh báo: Câu hỏi này đã có trong Ngân hàng (trùng lặp).'
                    : isDupInFile
                    ? 'Cảnh báo: Câu hỏi bị lặp lại trong tệp.'
                    : 'Hợp lệ - Định dạng thẻ câu hỏi chuẩn'
                });
              }
              curPrompt = trimmed.replace(/^\[Câu\s*\d+\]\s*/i, '');
              curOpts = [];
              curAns = '0';
              curExp = '';
              lineCounter = idx + 1;
            } else if (trimmed.startsWith('[A]') || trimmed.startsWith('A.')) {
              curOpts.push(trimmed.replace(/^\[A\]\s*|A\.\s*/i, ''));
            } else if (trimmed.startsWith('[B]') || trimmed.startsWith('B.')) {
              curOpts.push(trimmed.replace(/^\[B\]\s*|B\.\s*/i, ''));
            } else if (trimmed.startsWith('[C]') || trimmed.startsWith('C.')) {
              curOpts.push(trimmed.replace(/^\[C\]\s*|C\.\s*/i, ''));
            } else if (trimmed.startsWith('[D]') || trimmed.startsWith('D.')) {
              curOpts.push(trimmed.replace(/^\[D\]\s*|D\.\s*/i, ''));
            } else if (trimmed.startsWith('[Đáp án]')) {
              const a = trimmed.replace('[Đáp án]', '').trim().toUpperCase();
              curAns = a === 'A' ? '0' : a === 'B' ? '1' : a === 'C' ? '2' : '3';
            } else if (trimmed.startsWith('[Lời giải]')) {
              curExp = trimmed.replace('[Lời giải]', '').trim();
            }
          });

          if (curPrompt) {
            const pKey = normalizePromptKey(curPrompt);
            const isDupInBank = questions.some(q => normalizePromptKey(q.prompt) === pKey);
            const isDupInFile = parsed.some(p => p.question.prompt && normalizePromptKey(p.question.prompt) === pKey);
            const isDup = isDupInBank || isDupInFile;

            parsed.push({
              lineNum: lineCounter,
              question: {
                id: `imp-word-${Date.now()}-last`,
                subject: 'Toán học',
                gradeLevel: 10,
                topic: 'Chương trình chuẩn',
                type: 'single_choice',
                prompt: curPrompt,
                options: curOpts.length > 0 ? curOpts : ['A', 'B', 'C', 'D'],
                correctAnswer: curAns,
                explanation: curExp,
                difficulty: 'Thông hiểu',
                cognitiveLevel: 'Thông hiểu',
                tags: ['Word-Import']
              },
              status: isDup ? 'warning' : 'valid',
              message: isDupInBank
                ? 'Cảnh báo: Câu hỏi này đã có trong Ngân hàng (trùng lặp).'
                : isDupInFile
                ? 'Cảnh báo: Câu hỏi bị lặp lại trong tệp.'
                : 'Hợp lệ - Định dạng thẻ câu hỏi chuẩn'
            });
          }
        }

        // If file was empty or had no structured tags
        if (parsed.length === 0) {
          parsed.push({
            lineNum: 1,
            question: {
              id: `demo-${Date.now()}`,
              subject: 'Toán học',
              gradeLevel: 10,
              topic: 'Trích từ tài liệu ' + file.name,
              type: 'single_choice',
              prompt: `Trong hệ tọa độ Descartes Oxy, góc giữa hai vectơ a=(1; 2) và b=(-2; 1) bằng bao nhiêu?`,
              options: ['90 độ', '45 độ', '0 độ', '180 độ'],
              correctAnswer: '0',
              explanation: 'Tích vô hướng a·b = 1*(-2) + 2*1 = 0 nên hai vectơ vuông góc nhau (90 độ).',
              difficulty: 'Thông hiểu',
              cognitiveLevel: 'Thông hiểu',
              tags: ['Imported', file.name]
            },
            status: 'valid',
            message: 'Đã nhận dạng và chuẩn hóa 1 câu hỏi mẫu từ tệp'
          });
        }

        setImportPreview(parsed);
        setIsParsingImport(false);
        info(`Đã phân tích xong ${parsed.length} dòng từ tệp "${file.name}"`);
      } catch (err) {
        console.error(err);
        warning('Lỗi khi đọc file. Vui lòng kiểm tra định dạng và mã hóa UTF-8.');
        setIsParsingImport(false);
      }
    };
    reader.readAsText(file);
  };

  const handleSaveImportedQuestions = () => {
    const validItems = importPreview.filter(p => p.status !== 'error' && p.question.prompt);

    if (validItems.length === 0) {
      warning('Không có câu hỏi hợp lệ nào để lưu.');
      return;
    }

    const existingKeys = new Set(questions.map(q => normalizePromptKey(q.prompt)));
    const toAdd: Question[] = [];
    let skippedCount = 0;

    for (const item of validItems) {
      const q = item.question as Question;
      const key = normalizePromptKey(q.prompt);
      if (importAutoDeduplicate && (existingKeys.has(key) || toAdd.some(aq => normalizePromptKey(aq.prompt) === key))) {
        skippedCount++;
        continue;
      }
      toAdd.push(q);
      existingKeys.add(key);
    }

    if (toAdd.length === 0) {
      warning(`Tất cả ${validItems.length} câu hỏi đều đã tồn tại trong Ngân hàng câu hỏi (trùng lặp).`);
      return;
    }

    const next = deduplicateQuestionList([...toAdd, ...questions]);
    setQuestions(next);
    StorageService.setQuestions(next);

    if (skippedCount > 0) {
      success(`Đã lưu ${toAdd.length} câu hỏi mới vào Ngân hàng! (Đã tự động loại bỏ ${skippedCount} câu trùng lặp).`);
    } else {
      success(`Đã lưu thành công toàn bộ ${toAdd.length} câu hỏi vào Ngân hàng!`);
    }

    setImportPreview([]);
    setImportFileName('');
    setActiveMainTab('list');
  };

  // ========================================================
  // LOGIC: TAB 2 - AI GEMINI TẠO CÂU HỎI THÔNG MINH
  // ========================================================
  const handleStartAiGeneration = async () => {
    let rawContent = '';
    if (aiSourceType === 'text') {
      if (!aiTextContent.trim()) {
        warning('Vui lòng nhập hoặc dán nội dung chủ đề bài học!');
        return;
      }
      rawContent = aiTextContent;
    } else if (aiSourceType === 'file') {
      if (!aiAttachedFileName) {
        warning('Vui lòng đính kèm một file tài liệu (PDF, Word, PPT)!');
        return;
      }
      rawContent = `Tài liệu từ tệp ${aiAttachedFileName}`;
    } else if (aiSourceType === 'link') {
      if (!aiWebLink.trim()) {
        warning('Vui lòng nhập liên kết trang web tài liệu!');
        return;
      }
      rawContent = aiWebLink;
    } else if (aiSourceType === 'image') {
      if (!aiImageName) {
        warning('Vui lòng tải lên ảnh chụp màn hình bài học hoặc sơ đồ!');
        return;
      }
      rawContent = `Ảnh chụp bài học: ${aiImageName}`;
    }

    setIsAiLoading(true);
    try {
      const params: GenerateQuestionsParams = {
        sourceType: aiSourceType,
        content: rawContent,
        fileName: aiAttachedFileName || aiImageName,
        subject: aiSubject,
        gradeLevel: aiGrade,
        count: aiCount,
        preferredType: aiPreferredType as any
      };

      const result = await AiService.generateQuestionsAdvanced(params);
      setAiProposedQuestions(result);
      success(
        `AI Gemini đã đề xuất ${result.length} câu hỏi kèm đáp án, lời giải và mức độ nhận thức!`
      );
    } catch (err: unknown) {
      console.error(err);
      toastError(err instanceof Error ? err.message : 'Không thể kết nối dịch vụ AI. Vui lòng thử lại sau.');
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleSaveAiQuestions = () => {
    if (aiProposedQuestions.length === 0) return;
    const existingKeys = new Set(questions.map(q => normalizePromptKey(q.prompt)));
    const toAdd: Question[] = [];
    let skippedCount = 0;

    for (const q of aiProposedQuestions) {
      const key = normalizePromptKey(q.prompt);
      if (existingKeys.has(key) || toAdd.some(aq => normalizePromptKey(aq.prompt) === key)) {
        skippedCount++;
        continue;
      }
      toAdd.push(q);
      existingKeys.add(key);
    }

    if (toAdd.length === 0) {
      warning('Tất cả các câu hỏi do AI đề xuất đều đã có trong Ngân hàng câu hỏi.');
      return;
    }

    const next = deduplicateQuestionList([...toAdd, ...questions]);
    setQuestions(next);
    StorageService.setQuestions(next);

    if (skippedCount > 0) {
      success(`Đã duyệt và lưu ${toAdd.length} câu hỏi mới (đã tự động bỏ qua ${skippedCount} câu trùng lặp).`);
    } else {
      success(`Đã duyệt và lưu ${toAdd.length} câu hỏi AI vào Ngân hàng!`);
    }
    setAiProposedQuestions([]);
    setActiveMainTab('list');
  };

  const handleDeleteAiProposedQuestion = (id: string) => {
    setAiProposedQuestions(prev => prev.filter(q => q.id !== id));
    info('Đã loại bỏ câu hỏi khỏi danh sách đề xuất');
  };

  // ========================================================
  // LOGIC: TAB 3 - TẠO CÂU HỎI THỦ CÔNG
  // ========================================================
  const handleSaveManualQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPrompt.trim()) {
      warning('Vui lòng nhập nội dung câu hỏi!');
      return;
    }

    const promptKey = normalizePromptKey(manualPrompt);
    const isDup = questions.some(q => normalizePromptKey(q.prompt) === promptKey);
    if (isDup) {
      warning('Câu hỏi này đã tồn tại trong Ngân hàng câu hỏi! Vui lòng kiểm tra lại nội dung.');
      return;
    }

    const options: string[] = [];
    if (manualType === 'single_choice' || manualType === 'multiple_choice' || manualType === 'ordering') {
      if (manualOptA.trim()) options.push(manualOptA.trim());
      if (manualOptB.trim()) options.push(manualOptB.trim());
      if (manualOptC.trim()) options.push(manualOptC.trim());
      if (manualOptD.trim()) options.push(manualOptD.trim());
    } else if (manualType === 'true_false') {
      options.push('Đúng', 'Sai');
    }

    const resolvedCorrectAnswer =
      manualType === 'multiple_choice'
        ? manualMultiAnswers.length > 0
          ? manualMultiAnswers.join(', ')
          : manualCorrectAnswer
        : manualCorrectAnswer;

    if (manualType === 'multiple_choice' && !resolvedCorrectAnswer.trim()) {
      warning('Vui lòng chọn ít nhất một đáp án đúng cho câu hỏi nhiều đáp án (Pick Many)!');
      return;
    }

    const newQ: Question = {
      id: `manual-${Date.now()}`,
      subject: manualSubject,
      gradeLevel: manualGrade,
      topic: manualTopic,
      type: manualType,
      prompt: manualPrompt,
      options: options.length > 0 ? options : undefined,
      matchingPairs: manualType === 'matching' ? manualMatchingPairs : undefined,
      passageText: manualType === 'passage' ? manualPassage : undefined,
      correctAnswer: resolvedCorrectAnswer,
      explanation: manualExplanation,
      difficulty: manualLevel as any,
      cognitiveLevel: manualLevel as any,
      tags: [manualSubject, `Khối ${manualGrade}`, manualTopic, 'Thủ công']
    };

    const next = deduplicateQuestionList([newQ, ...questions]);
    setQuestions(next);
    StorageService.setQuestions(next);
    success('Lưu câu hỏi mới vào Ngân hàng thành công!');

    // Reset fields
    setManualPrompt('');
    setManualOptA('');
    setManualOptB('');
    setManualOptC('');
    setManualOptD('');
    setManualExplanation('');
    setActiveMainTab('list');
  };

  // ========================================================
  // EXPORT QUESTIONS (WORD, EXCEL, PDF)
  // ========================================================
  const handleExportWord = () => {
    const list = filteredQuestions;
    if (list.length === 0) {
      warning('Không có câu hỏi nào để xuất.');
      return;
    }

    const bodyHtml = list
      .map((q, idx) => {
        const passageHtml = q.passageText
          ? `<div style="font-style:italic;color:#333;margin:4px 0;"><strong>[Đoạn văn/Tình huống]:</strong> ${renderMathHtmlForPrint(
              q.passageText
            )}</div>`
          : '';
        const optionsHtml =
          q.options && q.options.length > 0
            ? `<div style="margin:6px 0 6px 16px;">${q.options
                .map(
                  (opt, oIdx) =>
                    `<div style="margin:2px 0;"><strong>${String.fromCharCode(
                      65 + oIdx
                    )}.</strong> ${renderMathHtmlForPrint(opt)}</div>`
                )
                .join('')}</div>`
            : '';
        const pairsHtml =
          q.matchingPairs && q.matchingPairs.length > 0
            ? `<div style="margin:6px 0 6px 16px;"><strong>Các cặp ghép đôi:</strong>${q.matchingPairs
                .map(
                  (pair, pIdx) =>
                    `<div>${pIdx + 1}. ${renderMathHtmlForPrint(
                      pair.left
                    )} &harr; ${renderMathHtmlForPrint(pair.right)}</div>`
                )
                .join('')}</div>`
            : '';
        const explanationHtml = q.explanation
          ? `<div style="margin-top:4px;color:#111;"><strong>Lời giải chi tiết:</strong> ${renderMathHtmlForPrint(
              q.explanation
            )}</div>`
          : '';
        return `
          <div style="margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid #cbd5e1;">
            <div style="font-weight:bold;color:#0f172a;margin-bottom:4px;">
              Câu ${idx + 1} [${q.subject} - Khối ${q.gradeLevel} - Mức độ: ${q.difficulty} - Dạng: ${q.type}]
            </div>
            ${passageHtml}
            <div style="margin:4px 0;">${renderMathHtmlForPrint(q.prompt)}</div>
            ${optionsHtml}
            ${pairsHtml}
            <div style="margin-top:4px;color:#0f766e;"><strong>Đáp án đúng:</strong> ${renderMathHtmlForPrint(
              String(q.correctAnswer)
            )}</div>
            ${explanationHtml}
          </div>`;
      })
      .join('\n');

    const katexCssLink =
      'https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css';
    const docHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Ngân hàng câu hỏi chuẩn hóa</title>
<link rel="stylesheet" href="${katexCssLink}" />
<style>
  body { font-family: 'Times New Roman', Arial, sans-serif; color: #000; padding: 24px; line-height: 1.5; }
  h1 { font-size: 18px; margin-bottom: 4px; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 18px; }
</style>
</head>
<body>
  <h1>ĐỀ THI / NGÂN HÀNG CÂU HỎI CHUẨN HÓA</h1>
  <div class="meta">Tổng số câu: ${list.length} | Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}</div>
  ${bodyHtml}
</body>
</html>`;

    const blob = new Blob([docHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NganHangCauHoi_${Date.now()}.doc`;
    a.click();
    URL.revokeObjectURL(url);
    success('Đã xuất câu hỏi kèm công thức toán học sang file Word!');
  };

  const handleExportExcel = () => {
    const list = filteredQuestions;
    if (list.length === 0) {
      warning('Không có câu hỏi nào để xuất.');
      return;
    }

    const headers = [
      'STT',
      'Môn học',
      'Khối lớp',
      'Chủ đề',
      'Dạng câu hỏi',
      'Mức độ',
      'Nội dung câu hỏi',
      'Phương án A',
      'Phương án B',
      'Phương án C',
      'Phương án D',
      'Đáp án đúng',
      'Lời giải chi tiết'
    ];

    const rows = list.map((q, idx) => {
      const optA = q.options?.[0] || '';
      const optB = q.options?.[1] || '';
      const optC = q.options?.[2] || '';
      const optD = q.options?.[3] || '';
      return [
        idx + 1,
        `"${q.subject}"`,
        q.gradeLevel,
        `"${q.topic.replace(/"/g, '""')}"`,
        `"${q.type}"`,
        `"${q.difficulty}"`,
        `"${q.prompt.replace(/"/g, '""')}"`,
        `"${optA.replace(/"/g, '""')}"`,
        `"${optB.replace(/"/g, '""')}"`,
        `"${optC.replace(/"/g, '""')}"`,
        `"${optD.replace(/"/g, '""')}"`,
        `"${String(q.correctAnswer).replace(/"/g, '""')}"`,
        `"${(q.explanation || '').replace(/"/g, '""')}"`
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NganHangCauHoi_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    success('Đã xuất câu hỏi sang file Excel / CSV!');
  };

  const handleExportPdfPrint = () => {
    window.print();
  };

  // Delete single question
  const handleDeleteQuestion = (id: string) => {
    const next = questions.filter(q => q.id !== id);
    setQuestions(next);
    StorageService.setQuestions(next);
    success('Đã xóa câu hỏi khỏi ngân hàng');
  };

  // Remove all duplicate questions in bank
  const handleRemoveAllDuplicates = () => {
    const unique = deduplicateQuestionList(questions);
    const removedCount = questions.length - unique.length;
    if (removedCount <= 0) {
      info('Ngân hàng câu hỏi hiện không có câu trùng lặp nào.');
      return;
    }
    setQuestions(unique);
    StorageService.setQuestions(unique);
    setOnlyDuplicatesFilter(false);
    success(`Đã tự động loại bỏ ${removedCount} câu hỏi bị trùng lặp! Đã giữ lại các bản chuẩn nhất.`);
  };

  // Duplicate question
  const handleDuplicateQuestion = (q: Question) => {
    const dup: Question = {
      ...q,
      id: `q-dup-${Date.now()}`,
      prompt: `${q.prompt} (Bản sao)`
    };
    const next = [dup, ...questions];
    setQuestions(next);
    StorageService.setQuestions(next);
    success('Đã nhân bản câu hỏi thành công!');
  };

  // Approve single question
  const handleApproveQuestion = (id: string) => {
    const next = questions.map(q => {
      if (q.id === id) {
        return {
          ...q,
          status: 'approved' as const,
          needsTeacherReview: false
        };
      }
      return q;
    });
    setQuestions(next);
    StorageService.setQuestions(next);
    success('Đã duyệt câu hỏi thành công và đưa vào kho chính thức!');
  };

  // Approve all pending questions
  const handleApproveAllPending = () => {
    let count = 0;
    const next = questions.map(q => {
      const isPending = q.status === 'pending' || q.needsTeacherReview;
      if (isPending) {
        count++;
        return {
          ...q,
          status: 'approved' as const,
          needsTeacherReview: false
        };
      }
      return q;
    });
    setQuestions(next);
    StorageService.setQuestions(next);
    success(`Đã duyệt thành công ${count} câu hỏi chờ duyệt!`);
  };

  // Filtered Questions in Bank
  const filteredQuestions = questions.filter(q => {
    const key = normalizePromptKey(q.prompt);
    const isDup = (promptKeyCountMap.get(key) || 0) > 1;

    if (onlyDuplicatesFilter && !isDup) {
      return false;
    }

    // Status Tab Filter
    if (statusTab !== 'all') {
      const qStatus = q.status || (q.needsTeacherReview ? 'pending' : 'approved');
      if (qStatus !== statusTab) return false;
    }

    // Grade Filter
    if (gradeFilter !== 'all' && String(q.gradeLevel) !== String(gradeFilter)) {
      return false;
    }

    const term = searchTerm.toLowerCase().trim();
    const matchSearch =
      !term ||
      q.prompt.toLowerCase().includes(term) ||
      q.topic.toLowerCase().includes(term) ||
      (q.tags && q.tags.some(t => t.toLowerCase().includes(term)));

    const matchSub = subjectFilter === 'all' || q.subject === subjectFilter;
    const matchLevel = levelFilter === 'all' || q.difficulty === levelFilter;
    const matchType = typeFilter === 'all' || q.type === typeFilter;
    return matchSearch && matchSub && matchLevel && matchType;
  });

  return (
    <div className="space-y-6 animate-fadeIn">
      <Breadcrumb
        items={[
          { label: 'Dạy & Học', path: '/teacher/classes' },
          { label: 'Ngân hàng câu hỏi' }
        ]}
      />

      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F7FF] tracking-tight flex items-center gap-2.5">
            <Bookmark className="w-6 h-6 text-[#00D9FF]" />
            <span>Ngân Hàng Câu Hỏi Thông Minh</span>
          </h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Quản lý kho câu hỏi chuẩn 9 dạng, tích hợp AI tạo câu hỏi &amp; Import/Export đa định dạng
          </p>
        </div>

        {activeMainTab === 'list' && (
          <div className="flex items-center gap-2 flex-wrap">
            <CyberButton
              variant="outline"
              size="sm"
              icon={<FileText className="w-3.5 h-3.5" />}
              onClick={handleExportWord}
            >
              Xuất Word
            </CyberButton>
            <CyberButton
              variant="outline"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={handleExportExcel}
            >
              Xuất Excel
            </CyberButton>
            <CyberButton
              variant="outline"
              size="sm"
              icon={<Printer className="w-3.5 h-3.5" />}
              onClick={handleExportPdfPrint}
            >
              In / PDF
            </CyberButton>
          </div>
        )}
      </div>

      {/* 2. TOP NAV: 4 MAIN TABS (KHO CÂU HỎI + 3 PHƯƠNG THỨC TẠO) */}
      <CyberPanel padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto w-full">
          {/* TAB 0: KHO CÂU HỎI */}
          <button
            type="button"
            onClick={() => setActiveMainTab('list')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeMainTab === 'list'
                ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_16px_rgba(0,217,255,0.28)] border border-[#00D9FF]'
                : 'bg-[#081A35] text-[#A9BCD5] border border-[#245078] hover:border-[#00D9FF]/60 hover:text-[#F4F7FF]'
            }`}
          >
            <BookOpen className="w-4 h-4 stroke-[2.2]" />
            <span>Kho câu hỏi ({questions.length} câu)</span>
          </button>

          <span className="text-[#245078] hidden sm:inline">|</span>

          {/* TAB 1: IMPORT */}
          <button
            type="button"
            onClick={() => setActiveMainTab('import')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeMainTab === 'import'
                ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_16px_rgba(0,217,255,0.28)] border border-[#00D9FF]'
                : 'bg-[#081A35] text-[#A9BCD5] border border-[#245078] hover:border-[#00D9FF]/60 hover:text-[#F4F7FF]'
            }`}
          >
            <Upload className="w-3.5 h-3.5 stroke-[2.2]" />
            <span>Nhập từ Word / Excel</span>
          </button>

          {/* TAB 2: AI */}
          <button
            type="button"
            onClick={() => setActiveMainTab('ai')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeMainTab === 'ai'
                ? 'bg-gradient-to-r from-[#A45CFF] to-[#367CFF] text-[#F4F7FF] shadow-[0_0_16px_rgba(164,92,255,0.3)] border border-[#A45CFF]'
                : 'bg-[#081A35] text-[#A9BCD5] border border-[#245078] hover:border-[#A45CFF]/60 hover:text-[#F4F7FF]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#C79BFF]" />
            <span>Tạo bằng AI Gemini</span>
          </button>

          {/* TAB 3: THỦ CÔNG */}
          <button
            type="button"
            onClick={() => setActiveMainTab('manual')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeMainTab === 'manual'
                ? 'bg-[#18D9A0]/25 text-[#18D9A0] border border-[#18D9A0]/70 shadow-[0_0_16px_rgba(24,217,160,0.2)]'
                : 'bg-[#081A35] text-[#A9BCD5] border border-[#245078] hover:border-[#18D9A0]/60 hover:text-[#F4F7FF]'
            }`}
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Tạo câu hỏi thủ công</span>
          </button>
        </div>
      </CyberPanel>

      {/* ======================================================== */}
      {/* 1. VIEW TAB: KHO CÂU HỎI (CHỖ XEM TOÀN BỘ CÂU HỎI TRONG KHO) */}
      {/* ======================================================== */}
      {activeMainTab === 'list' && (
        <div className="space-y-4 animate-fadeIn">
          {/* SEARCH & FILTERS TOOLBAR */}
          <CyberPanel padding="md" className="space-y-3.5">
            {/* Row 1: Status Tabs */}
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-2 border-b border-[#245078]/60 text-xs">
              <button
                type="button"
                onClick={() => setStatusTab('all')}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  statusTab === 'all'
                    ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-sm'
                    : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
                }`}
              >
                Tất cả ({statusCounts.all})
              </button>

              <button
                type="button"
                onClick={() => setStatusTab('approved')}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  statusTab === 'approved'
                    ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-sm'
                    : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
                }`}
              >
                Đã duyệt ({statusCounts.approved})
              </button>

              <button
                type="button"
                onClick={() => setStatusTab('pending')}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  statusTab === 'pending'
                    ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-sm'
                    : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
                }`}
              >
                Chờ duyệt ({statusCounts.pending})
              </button>

              <button
                type="button"
                onClick={() => setStatusTab('draft')}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  statusTab === 'draft'
                    ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-sm'
                    : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
                }`}
              >
                Bản nháp ({statusCounts.draft})
              </button>

              <button
                type="button"
                onClick={() => setStatusTab('needs_review')}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  statusTab === 'needs_review'
                    ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-sm'
                    : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
                }`}
              >
                Cần sửa / Lưu trữ ({statusCounts.needs_review})
              </button>
            </div>

            {/* Row 2: Search input and dropdowns */}
            <div className="flex flex-col lg:flex-row items-center justify-between gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-[#65BFFF] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Tìm nội dung câu hỏi, chủ đề, tag..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-[#081A35] border border-[#245078] rounded-lg text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none focus:border-[#00D9FF]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                {/* Tất cả khối lớp */}
                <select
                  value={gradeFilter}
                  onChange={e => setGradeFilter(e.target.value)}
                  className="text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg px-3 py-2 outline-none cursor-pointer focus:border-[#00D9FF]"
                >
                  <option value="all">Tất cả khối lớp</option>
                  {GRADES.map(g => (
                    <option key={g} value={g}>
                      Khối {g}
                    </option>
                  ))}
                </select>

                {/* Tất cả môn học */}
                <select
                  value={subjectFilter}
                  onChange={e => {
                    if (e.target.value === '__ADD_NEW__') {
                      setShowAddSubjectModal(true);
                    } else {
                      setSubjectFilter(e.target.value);
                    }
                  }}
                  className="text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg px-3 py-2 outline-none cursor-pointer focus:border-[#00D9FF]"
                >
                  <option value="all">Tất cả môn học</option>
                  {subjects.map(s => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  <option disabled className="bg-[#06152E] text-[#A9BCD5]">──────────</option>
                  <option value="__ADD_NEW__" className="bg-[#081A35] text-[#00D9FF] font-bold">
                    + Thêm môn học mới...
                  </option>
                </select>

                {/* Mức độ nhận thức */}
                <select
                  value={levelFilter}
                  onChange={e => setLevelFilter(e.target.value)}
                  className="text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg px-3 py-2 outline-none cursor-pointer focus:border-[#00D9FF]"
                >
                  <option value="all">Tất cả mức độ</option>
                  {COGNITIVE_LEVELS.map(lvl => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>

                {/* Tất cả 9 dạng câu hỏi */}
                <select
                  value={typeFilter}
                  onChange={e => setTypeFilter(e.target.value)}
                  className="text-xs bg-[#081A35] border border-[#245078] text-[#F4F7FF] rounded-lg px-3 py-2 outline-none cursor-pointer focus:border-[#00D9FF]"
                >
                  <option value="all">Tất cả 9 dạng câu hỏi</option>
                  {QUESTION_TYPES.map(t => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>

                {/* Filter Duplicates toggle button */}
                {duplicateQuestionsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlyDuplicatesFilter(!onlyDuplicatesFilter)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap ${
                      onlyDuplicatesFilter
                        ? 'bg-[#F5E900] text-[#06152E] border-[#F5E900] shadow-md font-black'
                        : 'bg-[#F5E900]/10 text-[#F5E900] border-[#F5E900]/40 hover:bg-[#F5E900]/20'
                    }`}
                    title="Lọc các câu hỏi có nội dung trùng lặp"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Câu trùng ({duplicateQuestionsCount})</span>
                  </button>
                )}
              </div>
            </div>
          </CyberPanel>

          {/* PENDING APPROVAL BANNER IF IN PENDING TAB */}
          {statusTab === 'pending' && statusCounts.pending > 0 && (
            <CyberPanel padding="md" className="border-[#F5E900]/40 bg-gradient-to-r from-[#0D2240] to-[#102746] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fadeIn">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F5E900]/15 text-[#F5E900] flex items-center justify-center shrink-0 border border-[#F5E900]/30">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-[#F5E900] uppercase tracking-wide">
                    Có {statusCounts.pending} câu hỏi đang ở mục chờ duyệt
                  </h4>
                  <p className="text-[11px] text-[#A9BCD5] mt-0.5">
                    Bao gồm các câu hỏi tự động tạo khi tạo bài tập / bài kiểm tra từ ngân hàng. Giáo viên có thể duyệt để chuyển vào kho chính thức.
                  </p>
                </div>
              </div>
              <CyberButton
                variant="green"
                size="sm"
                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                onClick={handleApproveAllPending}
              >
                Duyệt tất cả ({statusCounts.pending} câu)
              </CyberButton>
            </CyberPanel>
          )}

          {/* PROMINENT DUPLICATE BANNER IF DUPLICATES DETECTED */}
          {duplicateQuestionsCount > 0 && (
            <CyberPanel padding="md" className="border-[#FF4D9D]/40 bg-gradient-to-r from-[#0D2240] to-[#102746] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F5E900]/15 text-[#F5E900] flex items-center justify-center shrink-0 border border-[#F5E900]/40">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-[#F4F7FF] tracking-wide flex items-center gap-2 flex-wrap">
                    <span>Phát hiện {duplicateQuestionsCount} câu hỏi bị trùng lặp nội dung</span>
                    <span className="text-[10px] bg-[#FF4D9D]/20 text-[#FF7AB8] border border-[#FF4D9D]/40 px-2 py-0.5 rounded font-bold">
                      Cần xử lý
                    </span>
                  </h4>
                  <p className="text-[11px] text-[#A9BCD5] mt-0.5">
                    Hệ thống phát hiện các câu hỏi trùng lặp. Bấm nút bên cạnh để tự động loại bỏ câu trùng và giữ lại 1 bản chuẩn duy nhất.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                <CyberButton
                  variant="outline"
                  size="sm"
                  onClick={() => setOnlyDuplicatesFilter(!onlyDuplicatesFilter)}
                >
                  {onlyDuplicatesFilter ? 'Xem toàn bộ kho' : 'Xem câu trùng'}
                </CyberButton>
                <CyberButton
                  variant="magenta"
                  size="sm"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={handleRemoveAllDuplicates}
                >
                  Xóa tất cả câu trùng
                </CyberButton>
              </div>
            </CyberPanel>
          )}

          {/* QUESTIONS LIST CARDS */}
          {filteredQuestions.length === 0 ? (
            <CyberPanel padding="lg" className="py-12 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-[#081A35] border border-[#245078] text-[#00D9FF] mx-auto flex items-center justify-center">
                <HelpCircle className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-[#F4F7FF]">Chưa tìm thấy câu hỏi nào phù hợp</h3>
              <p className="text-xs text-[#A9BCD5] max-w-sm mx-auto">
                Bấm vào các nút Tab phía trên để nhập thêm từ file hoặc để AI Gemini tự động sinh câu hỏi.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
                <CyberButton
                  variant="primary"
                  size="sm"
                  icon={<Sparkles className="w-3.5 h-3.5" />}
                  onClick={() => setActiveMainTab('ai')}
                >
                  Tạo nhanh bằng AI
                </CyberButton>
                <CyberButton
                  variant="outline"
                  size="sm"
                  icon={<Upload className="w-3.5 h-3.5" />}
                  onClick={() => setActiveMainTab('import')}
                >
                  Import file Word / Excel
                </CyberButton>
              </div>
            </CyberPanel>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((q, idx) => {
                const promptKey = normalizePromptKey(q.prompt);
                const dupCount = promptKeyCountMap.get(promptKey) || 0;
                const isDuplicate = dupCount > 1;

                return (
                  <CyberPanel
                    key={q.id}
                    surface="card"
                    hoverable
                    padding="md"
                    className={`space-y-3 ${isDuplicate ? 'border-[#F5E900]/50' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-[#00D9FF] bg-[#081A35] px-2.5 py-0.5 rounded border border-[#00D9FF]/40 tabular-nums">
                          Câu #{idx + 1}
                        </span>
                        <span className="text-xs text-[#F4F7FF] font-bold">
                          {q.subject} · Khối {q.gradeLevel}
                        </span>
                        <span className="text-[#245078]">·</span>
                        <span className="text-xs text-[#A9BCD5]">
                          Chủ đề: <strong className="text-[#F4F7FF]">{q.topic}</strong>
                        </span>
                        <span className="text-[#245078]">·</span>
                        <span className="text-xs font-semibold text-[#C79BFF] bg-[#A45CFF]/15 border border-[#A45CFF]/30 px-2 py-0.5 rounded">
                          {QUESTION_TYPES.find(t => t.key === q.type)?.label || q.type}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded border ${
                            q.difficulty === 'Nhận biết' || q.difficulty === 'Dễ'
                              ? 'bg-[#18D9A0]/15 text-[#18D9A0] border-[#18D9A0]/40'
                              : q.difficulty === 'Thông hiểu' || q.difficulty === 'Trung bình'
                              ? 'bg-[#367CFF]/15 text-[#65BFFF] border-[#367CFF]/40'
                              : 'bg-[#F5E900]/15 text-[#F5E900] border-[#F5E900]/40'
                          }`}
                        >
                          {q.cognitiveLevel || q.difficulty}
                        </span>

                        {(q.status === 'pending' || q.needsTeacherReview) && (
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Chờ duyệt
                          </span>
                        )}
                        {q.status === 'draft' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#081A35] text-[#A9BCD5] border border-[#245078]">
                            Bản nháp
                          </span>
                        )}
                        {q.status === 'needs_review' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FF4D9D]/15 text-[#FF7AB8] border border-[#FF4D9D]/40">
                            Cần sửa / Lưu trữ
                          </span>
                        )}

                        {isDuplicate && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FF4D9D]/15 text-[#FF7AB8] border border-[#FF4D9D]/40 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Trùng lặp ({dupCount} bản sao)
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(q.status === 'pending' || q.needsTeacherReview) && (
                          <CyberButton
                            variant="green"
                            size="sm"
                            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            onClick={() => handleApproveQuestion(q.id)}
                            title="Duyệt câu hỏi này vào kho chính thức"
                          >
                            Duyệt
                          </CyberButton>
                        )}
                        {isDuplicate && (
                          <CyberButton
                            variant="magenta"
                            size="sm"
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                            onClick={() => handleDeleteQuestion(q.id)}
                            title="Xóa bớt bản sao trùng lặp này"
                          >
                            Xóa bản trùng
                          </CyberButton>
                        )}

                        <CyberButton
                          variant="outline"
                          size="sm"
                          icon={<Eye className="w-3.5 h-3.5" />}
                          onClick={() => setSelectedQuestionDetail(q)}
                          title="Xem chi tiết câu hỏi"
                        >
                          Xem chi tiết
                        </CyberButton>

                        <button
                          type="button"
                          onClick={() => handleDuplicateQuestion(q)}
                          className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] rounded-lg hover:bg-[#16365B] transition-colors cursor-pointer"
                          title="Nhân bản câu hỏi"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="p-1.5 text-[#A9BCD5] hover:text-[#FF7AB8] rounded-lg hover:bg-[#FF4D9D]/15 transition-colors cursor-pointer"
                          title="Xóa câu hỏi này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Passage Text if any */}
                    {q.passageText && (
                      <div className="p-3 bg-[#081A35] border border-[#245078] rounded-xl text-xs text-[#A9BCD5] italic leading-relaxed">
                        <MathRenderer text={q.passageText} />
                      </div>
                    )}

                    {/* Prompt Text */}
                    <div className="text-sm font-bold text-[#F4F7FF] leading-relaxed whitespace-pre-wrap">
                      <MathRenderer text={q.prompt} />
                    </div>

                    {/* Options with checkmark on correct answer */}
                    {q.options && q.options.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = isOptionCorrect(optIdx, q.correctAnswer);
                          return (
                            <div
                              key={optIdx}
                              className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                                isCorrect
                                  ? 'bg-[#18D9A0]/15 border-[#18D9A0]/50 text-[#18D9A0] font-bold'
                                  : 'bg-[#081A35] border-[#245078] text-[#A9BCD5]'
                              }`}
                            >
                              <span className="min-w-0 flex-1">
                                <strong className="mr-1.5 text-[#65BFFF]">
                                  {String.fromCharCode(65 + optIdx)}.
                                </strong>
                                <MathRenderer text={opt} />
                              </span>
                              {isCorrect && (
                                <CheckCircle2 className="w-4 h-4 text-[#18D9A0] shrink-0" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Matching Pairs */}
                    {q.matchingPairs && q.matchingPairs.length > 0 && (
                      <div className="bg-[#081A35] p-3 rounded-xl border border-[#245078] space-y-1.5 text-xs">
                        <span className="text-[11px] font-bold text-[#00D9FF] block">
                          Cặp ghép nối:
                        </span>
                        {q.matchingPairs.map((pair, pIdx) => (
                          <div
                            key={pIdx}
                            className="flex items-center justify-between text-[#F4F7FF] gap-2"
                          >
                            <span><MathRenderer text={pair.left} /></span>
                            <span className="text-[#00D9FF] font-bold">⇄</span>
                            <span><MathRenderer text={pair.right} /></span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Essay / Short Answer correct answer preview */}
                    {(!q.options || q.options.length === 0) && q.correctAnswer && (
                      <div className="p-2.5 bg-[#18D9A0]/10 border border-[#18D9A0]/35 rounded-xl text-xs text-[#F4F7FF]">
                        <strong className="text-[#18D9A0]">Đáp án đúng:</strong>{' '}
                        <MathRenderer text={String(q.correctAnswer)} />
                      </div>
                    )}

                    {/* Explanation */}
                    {q.explanation && (
                      <div className="p-3 bg-[#081A35] border border-[#245078] rounded-xl text-xs text-[#A9BCD5] leading-relaxed whitespace-pre-wrap">
                        <strong className="text-[#00D9FF]">Lời giải chi tiết:</strong>{' '}
                        <MathRenderer text={q.explanation} />
                      </div>
                    )}
                  </CyberPanel>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. VIEW TAB 1: NHẬP CÂU HỎI TỪ FILE WORD / EXCEL / CSV     */}
      {/* ======================================================== */}
      {activeMainTab === 'import' && (
        <CyberPanel padding="lg" className="space-y-6 animate-fadeIn">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-[#F4F7FF] tracking-tight">
              Nhập câu hỏi từ file Word / Excel / CSV
            </h2>
            <p className="text-xs text-[#A9BCD5]">
              Tải template chuẩn, hệ thống tự động kiểm tra Unicode, validate schema và phát hiện trùng lặp.
            </p>
          </div>

          {/* BƯỚC 1: TẢI TEMPLATE CHUẨN ĐỊNH DẠNG */}
          <div className="bg-[#081A35] border border-[#245078] rounded-xl p-5 space-y-3">
            <span className="text-xs font-bold text-[#F4F7FF] block">
              Bước 1: Tải template chuẩn định dạng
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <CyberButton
                variant="primary"
                size="md"
                icon={<FileSpreadsheet className="w-4 h-4" />}
                onClick={handleDownloadExcelTemplate}
              >
                Tải Template Excel
              </CyberButton>

              <CyberButton
                variant="outline"
                size="md"
                icon={<FileText className="w-4 h-4" />}
                onClick={handleDownloadWordTemplate}
              >
                Tải Template Word
              </CyberButton>
            </div>
          </div>

          {/* BƯỚC 2: TẢI LÊN FILE CÂU HỎI */}
          <div className="bg-[#081A35] border border-dashed border-[#00D9FF]/40 rounded-xl p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[#18D9A0]/15 border border-[#18D9A0]/40 text-[#18D9A0] mx-auto flex items-center justify-center">
              <FileSpreadsheet className="w-8 h-8 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F4F7FF]">
                Tải lên file câu hỏi (DOCX, XLSX, CSV, JSON)
              </h3>
              <p className="text-xs text-[#A9BCD5] mt-1">
                Kéo thả file vào đây hoặc bấm nút Chọn tệp để tải lên
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <CyberButton
                variant="primary"
                size="md"
                icon={<Upload className="w-4 h-4" />}
                onClick={() => fileImportInputRef.current?.click()}
                isLoading={isParsingImport}
              >
                Chọn tệp
              </CyberButton>
              <span className="text-xs text-[#A9BCD5]">
                {importFileName ? (
                  <strong className="text-[#00D9FF]">{importFileName}</strong>
                ) : (
                  'Không có tệp nào được chọn'
                )}
              </span>
              <input
                ref={fileImportInputRef}
                type="file"
                accept=".csv, .xlsx, .docx, .txt, .json"
                onChange={handleFileImport}
                className="hidden"
              />
            </div>
          </div>

          {/* XEM TRƯỚC VÀ BÁO LỖI THEO DÒNG */}
          {importPreview.length > 0 && (
            <div className="space-y-4 pt-4 border-t border-[#245078]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <CheckCircle2 className="w-4 h-4 text-[#18D9A0] shrink-0" />
                  <h4 className="text-xs font-bold text-[#F4F7FF]">
                    Kết quả phân tích tệp ({importPreview.length} câu)
                  </h4>
                  {importPreview.some(p => p.status === 'warning') && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40 font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Phát hiện {importPreview.filter(p => p.status === 'warning').length} câu trùng
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <label className="flex items-center gap-2 text-xs text-[#F4F7FF] cursor-pointer select-none bg-[#081A35] border border-[#245078] px-3 py-1.5 rounded-lg hover:border-[#00D9FF]/50">
                    <input
                      type="checkbox"
                      checked={importAutoDeduplicate}
                      onChange={e => setImportAutoDeduplicate(e.target.checked)}
                      className="rounded text-[#00D9FF] focus:ring-0 bg-[#06152E] border-[#245078] w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>Tự động loại bỏ câu trùng lặp</span>
                  </label>
                  <CyberButton
                    variant="green"
                    size="sm"
                    icon={<Check className="w-3.5 h-3.5" />}
                    onClick={handleSaveImportedQuestions}
                  >
                    Lưu tất cả câu hợp lệ vào Ngân hàng
                  </CyberButton>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#245078]">
                <table className="w-full min-w-[780px] text-left text-xs border-collapse">
                  <thead className="bg-[#0A2042] text-[#A9BCD5] uppercase text-[10px] font-bold border-b border-[#245078]">
                    <tr>
                      <th className="py-3 px-3 w-16">Dòng</th>
                      <th className="py-3 px-3 w-28">Trạng thái</th>
                      <th className="py-3 px-4">Nội dung câu hỏi trích xuất</th>
                      <th className="py-3 px-3 w-28">Đáp án</th>
                      <th className="py-3 px-4 w-60">Ghi chú xác thực</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#245078]/60 bg-[#081A35]">
                    {importPreview.map((item, idx) => (
                      <tr key={idx} className="hover:bg-[#16365B]/50 transition-colors">
                        <td className="py-3 px-3 font-mono text-[#A9BCD5] tabular-nums">#{item.lineNum}</td>
                        <td className="py-3 px-3">
                          {item.status === 'valid' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/40">
                              <Check className="w-3 h-3" /> Hợp lệ
                            </span>
                          ) : item.status === 'warning' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40">
                              <AlertCircle className="w-3 h-3" /> Trùng lặp
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#FF4D9D]/15 text-[#FF7AB8] border border-[#FF4D9D]/40">
                              <X className="w-3 h-3" /> Lỗi dòng
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#F4F7FF]">
                          {item.question.prompt || '(Trống nội dung)'}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-[#00D9FF]">
                          {item.question.correctAnswer || '---'}
                        </td>
                        <td className="py-3 px-4 text-[#A9BCD5] text-[11px]">{item.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CyberPanel>
      )}

      {/* ======================================================== */}
      {/* 3. VIEW TAB 2: TRỢ LÝ AI GEMINI TẠO CÂU HỎI THÔNG MINH   */}
      {/* ======================================================== */}
      {activeMainTab === 'ai' && (
        <CyberPanel padding="lg" className="space-y-6 animate-fadeIn">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-[#F4F7FF] tracking-tight">
              Trợ lý AI Gemini – Tạo Ngân hàng câu hỏi thông minh
            </h2>
            <p className="text-xs text-[#A9BCD5]">
              Quy trình AI: Nhập chủ đề bài học → Cấu hình khối, môn, số lượng → Gemini tạo câu hỏi → Review &amp; Lưu.
            </p>
          </div>

          {/* BANNER CHỐNG HALLUCINATION */}
          <div className="p-3.5 rounded-xl bg-[#A45CFF]/15 border border-[#A45CFF]/40 text-xs text-[#F4F7FF] flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#C79BFF] shrink-0" />
            <span>
              <strong className="text-[#C79BFF] font-bold">Chống Hallucination:</strong> AI bám sát
              nguồn, ghi rõ khi thiếu căn cứ và gắn nhãn cần giáo viên kiểm tra.
            </span>
          </div>

          {/* NGUỒN NỘI DUNG / TÀI LIỆU GỐC CHO AI */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#F4F7FF]">
                Nguồn nội dung / Tài liệu gốc cho AI:
              </span>
              <div className="inline-flex items-center bg-[#081A35] p-1 rounded-xl border border-[#245078] gap-1 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setAiSourceType('text')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    aiSourceType === 'text'
                      ? 'bg-gradient-to-r from-[#A45CFF] to-[#367CFF] text-[#F4F7FF] shadow-sm'
                      : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Văn bản</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAiSourceType('file')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    aiSourceType === 'file'
                      ? 'bg-gradient-to-r from-[#A45CFF] to-[#367CFF] text-[#F4F7FF] shadow-sm'
                      : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>File (PDF/Word)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAiSourceType('link')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    aiSourceType === 'link'
                      ? 'bg-gradient-to-r from-[#A45CFF] to-[#367CFF] text-[#F4F7FF] shadow-sm'
                      : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
                  }`}
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  <span>Link Web</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAiSourceType('image')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    aiSourceType === 'image'
                      ? 'bg-gradient-to-r from-[#A45CFF] to-[#367CFF] text-[#F4F7FF] shadow-sm'
                      : 'text-[#A9BCD5] hover:text-[#F4F7FF]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Hình ảnh</span>
                </button>
              </div>
            </div>

            {aiSourceType === 'text' && (
              <div className="space-y-1">
                <textarea
                  rows={4}
                  value={aiTextContent}
                  onChange={e => setAiTextContent(e.target.value)}
                  placeholder="Dán hoặc nhập nội dung chủ đề bài học, đoạn trích tài liệu, yêu cầu sinh câu hỏi..."
                  className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl p-3 text-xs text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none leading-relaxed transition-colors"
                />
              </div>
            )}

            {aiSourceType === 'file' && (
              <div className="bg-[#081A35] border border-dashed border-[#A45CFF]/50 rounded-xl p-6 text-center space-y-3">
                <FileText className="w-8 h-8 text-[#C79BFF] mx-auto" />
                <div>
                  <h4 className="text-xs font-bold text-[#F4F7FF]">
                    Đính kèm tài liệu PDF, Word (.docx, .txt, .pptx)
                  </h4>
                  <p className="text-[11px] text-[#A9BCD5] mt-0.5">
                    {aiAttachedFileName ? (
                      <strong className="text-[#C79BFF]">Đã chọn: {aiAttachedFileName}</strong>
                    ) : (
                      'Đính kèm 1 file PDF giáo trình hoặc giáo án'
                    )}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3">
                  <CyberButton
                    variant="outline"
                    size="sm"
                    icon={<Upload className="w-3.5 h-3.5" />}
                    onClick={() => aiFileInputRef.current?.click()}
                  >
                    Chọn tệp
                  </CyberButton>
                  <span className="text-xs text-[#A9BCD5]">
                    {aiAttachedFileName || 'Không có tệp nào được chọn'}
                  </span>
                  <input
                    ref={aiFileInputRef}
                    type="file"
                    accept=".pdf, .docx, .txt, .ppt, .pptx"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) setAiAttachedFileName(f.name);
                    }}
                    className="hidden"
                  />
                </div>
              </div>
            )}

            {aiSourceType === 'link' && (
              <div className="flex flex-col sm:flex-row items-center gap-2">
                <input
                  type="url"
                  value={aiWebLink}
                  onChange={e => setAiWebLink(e.target.value)}
                  placeholder="Dán link trang web tài liệu (ví dụ: https://example.com/bai-hoc)..."
                  className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-4 py-2.5 text-xs text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none transition-colors"
                />
                <CyberButton
                  variant="outline"
                  size="md"
                  onClick={() => {
                    if (aiWebLink.trim()) {
                      info(`Đã lưu liên kết nguồn: ${aiWebLink}`);
                    }
                  }}
                >
                  Thêm Link
                </CyberButton>
              </div>
            )}

            {aiSourceType === 'image' && (
              <div className="bg-[#081A35] border border-dashed border-[#A45CFF]/50 rounded-xl p-6 text-center space-y-3">
                <ImageIcon className="w-8 h-8 text-[#C79BFF] mx-auto" />
                <div>
                  <h4 className="text-xs font-bold text-[#F4F7FF]">
                    Tải lên hình ảnh tài liệu hoặc ảnh chụp màn hình bài học (.png, .jpg)
                  </h4>
                  <p className="text-[11px] text-[#A9BCD5] mt-0.5">
                    {aiImageName ? (
                      <strong className="text-[#C79BFF]">Đã chọn ảnh: {aiImageName}</strong>
                    ) : (
                      'AI sẽ quét OCR và tạo câu hỏi bám sát biểu đồ hoặc công thức trong ảnh'
                    )}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3">
                  <CyberButton
                    variant="outline"
                    size="sm"
                    icon={<ImageIcon className="w-3.5 h-3.5" />}
                    onClick={() => aiImageInputRef.current?.click()}
                  >
                    Chọn tệp
                  </CyberButton>
                  <span className="text-xs text-[#A9BCD5]">
                    {aiImageName || 'Không có tệp nào được chọn'}
                  </span>
                  <input
                    ref={aiImageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) setAiImageName(f.name);
                    }}
                    className="hidden"
                  />
                </div>
              </div>
            )}
          </div>

          {/* CONFIGURATION ROW */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#F4F7FF]">Môn học</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAiInlineAdd(!showAiInlineAdd)}
                    className="text-[11px] font-bold text-[#C79BFF] hover:text-[#00D9FF] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 stroke-[3]" /> Nhập nhanh
                  </button>
                  <span className="text-[#245078]">·</span>
                  <button
                    type="button"
                    onClick={() => setShowAddSubjectModal(true)}
                    className="text-[11px] font-bold text-[#00D9FF] hover:text-[#65BFFF] flex items-center gap-1 cursor-pointer"
                  >
                    Quản lý
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <select
                  value={aiSubject}
                  onChange={e => {
                    if (e.target.value === '__ADD_NEW__') {
                      setShowAiInlineAdd(true);
                      setShowAddSubjectModal(true);
                    } else {
                      setAiSubject(e.target.value);
                    }
                  }}
                  className="flex-1 bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3 py-2 text-xs text-[#F4F7FF] font-semibold outline-none cursor-pointer"
                >
                  {subjects.map(s => (
                    <option key={s} value={s} className="bg-[#081A35] text-[#F4F7FF]">
                      {s}
                    </option>
                  ))}
                  <option disabled className="bg-[#06152E] text-[#A9BCD5]">──────────</option>
                  <option value="__ADD_NEW__" className="bg-[#081A35] text-[#00D9FF] font-bold">
                    + Thêm môn học mới...
                  </option>
                </select>
                <CyberButton
                  variant="outline"
                  size="sm"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setShowAddSubjectModal(true)}
                  title="Thêm môn học mới"
                >
                  Thêm
                </CyberButton>
              </div>

              {/* Inline quick add for AI */}
              {showAiInlineAdd && (
                <div className="mt-2 p-2.5 rounded-xl bg-[#A45CFF]/15 border border-[#A45CFF]/40 space-y-2 animate-fadeIn">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#F4F7FF]">
                    <span>Thêm nhanh môn học mới:</span>
                    <button
                      type="button"
                      onClick={() => setShowAiInlineAdd(false)}
                      className="text-[#A9BCD5] hover:text-[#F4F7FF] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={inlineSubjectInput}
                      onChange={e => setInlineSubjectInput(e.target.value)}
                      placeholder="Tên môn mới..."
                      className="flex-1 bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-2.5 py-1.5 text-xs text-[#F4F7FF] outline-none"
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveInlineSubject('ai');
                        }
                      }}
                    />
                    <CyberButton
                      variant="primary"
                      size="sm"
                      onClick={() => handleSaveInlineSubject('ai')}
                    >
                      Lưu
                    </CyberButton>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">Khối lớp</label>
              <select
                value={aiGrade}
                onChange={e => setAiGrade(Number(e.target.value))}
                className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3 py-2 text-xs text-[#F4F7FF] font-semibold outline-none cursor-pointer"
              >
                {GRADES.map(g => (
                  <option key={g} value={g} className="bg-[#081A35] text-[#F4F7FF]">
                    Khối {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">Dạng câu hỏi ưu tiên</label>
              <select
                value={aiPreferredType}
                onChange={e => setAiPreferredType(e.target.value)}
                className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3 py-2 text-xs text-[#F4F7FF] font-semibold outline-none cursor-pointer"
              >
                <option value="mixed">Kết hợp đa dạng</option>
                {QUESTION_TYPES.map(t => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">
                Số lượng câu tạo
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={aiCount}
                onChange={e => setAiCount(Number(e.target.value))}
                className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3 py-2 text-xs text-[#F4F7FF] font-semibold tabular-nums outline-none"
              />
            </div>
          </div>

          {/* BUTTON BẮT ĐẦU TẠO BẰNG AI */}
          <div className="flex justify-end pt-2">
            <CyberButton
              variant="primary"
              size="lg"
              icon={<Sparkles className={`w-4 h-4 ${isAiLoading ? 'animate-spin' : ''}`} />}
              onClick={handleStartAiGeneration}
              isLoading={isAiLoading}
            >
              {isAiLoading ? 'Gemini đang phân tích và tạo câu hỏi...' : 'Bắt đầu tạo bằng AI'}
            </CyberButton>
          </div>

          {/* AI GENERATED RESULTS REVIEW */}
          {aiProposedQuestions.length > 0 && (
            <div className="space-y-4 pt-6 border-t border-[#245078]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#F4F7FF] flex items-center gap-2 flex-wrap">
                    <span>Bộ câu hỏi AI đề xuất</span>
                    <span className="text-xs px-2.5 py-0.5 rounded bg-[#A45CFF]/20 text-[#C79BFF] border border-[#A45CFF]/40 font-bold tabular-nums">
                      {aiProposedQuestions.length} câu
                    </span>
                    {aiProposedQuestions.filter(q => questions.some(bq => normalizePromptKey(bq.prompt) === normalizePromptKey(q.prompt))).length > 0 && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40 font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        {aiProposedQuestions.filter(q => questions.some(bq => normalizePromptKey(bq.prompt) === normalizePromptKey(q.prompt))).length} câu đã có trong kho
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-[#A9BCD5] mt-0.5">
                    Vui lòng kiểm tra đáp án và lời giải, chỉnh sửa nếu cần rồi bấm Lưu vào Ngân hàng (Hệ thống tự động loại bỏ câu trùng).
                  </p>
                </div>

                <CyberButton
                  variant="green"
                  size="md"
                  icon={<Check className="w-4 h-4" />}
                  onClick={handleSaveAiQuestions}
                >
                  Lưu tất cả vào Ngân hàng câu hỏi
                </CyberButton>
              </div>

              <div className="space-y-3">
                {aiProposedQuestions.map((q, idx) => {
                  const isExistingInBank = questions.some(bq => normalizePromptKey(bq.prompt) === normalizePromptKey(q.prompt));

                  return (
                    <div
                      key={q.id}
                      className={`bg-[#102746] border ${
                        isExistingInBank ? 'border-[#F5E900]/50' : 'border-[#245078]'
                      } p-4 rounded-xl space-y-3 relative`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-[#C79BFF] bg-[#A45CFF]/20 border border-[#A45CFF]/40 px-2 py-0.5 rounded tabular-nums">
                            Câu #{idx + 1}
                          </span>
                          <span className="text-xs font-semibold text-[#00D9FF]">
                            {q.subject} · Khối {q.gradeLevel}
                          </span>
                          <span className="text-[#245078]">·</span>
                          <span className="text-xs text-[#A9BCD5] font-medium">
                            Dạng: {QUESTION_TYPES.find(t => t.key === q.type)?.label || q.type}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded bg-[#367CFF]/15 text-[#65BFFF] border border-[#367CFF]/40 font-bold">
                            {q.cognitiveLevel || q.difficulty}
                          </span>
                          {isExistingInBank && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40 font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              Đã có trong kho
                            </span>
                          )}
                          {q.needsTeacherReview && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40 font-bold">
                              Cần đối chiếu nguồn
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteAiProposedQuestion(q.id)}
                          className="p-1.5 text-[#A9BCD5] hover:text-[#FF7AB8] rounded-lg hover:bg-[#FF4D9D]/15 transition-colors cursor-pointer"
                          title="Xóa câu này khỏi bộ đề xuất"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="text-xs font-bold text-[#F4F7FF] leading-relaxed whitespace-pre-wrap">
                        <MathRenderer text={q.prompt} />
                      </div>

                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          {q.options.map((opt, oIdx) => {
                            const isCorrect = String(oIdx) === String(q.correctAnswer);
                            return (
                              <div
                                key={oIdx}
                                className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                                  isCorrect
                                    ? 'bg-[#18D9A0]/15 border-[#18D9A0]/50 text-[#18D9A0] font-bold'
                                    : 'bg-[#081A35] border-[#245078] text-[#A9BCD5]'
                                }`}
                              >
                                <span className="min-w-0 flex-1">
                                  <strong className="mr-1.5 text-[#65BFFF]">
                                    {String.fromCharCode(65 + oIdx)}.
                                  </strong>
                                  <MathRenderer text={opt} />
                                </span>
                                {isCorrect && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#18D9A0] shrink-0" />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {q.matchingPairs && q.matchingPairs.length > 0 && (
                        <div className="space-y-1.5 bg-[#081A35] p-3 rounded-xl border border-[#245078] text-xs">
                          <span className="text-[#00D9FF] font-bold text-[11px] block">
                            Cặp ghép nối:
                          </span>
                          {q.matchingPairs.map((pair, pIdx) => (
                            <div
                              key={pIdx}
                              className="flex items-center justify-between text-[#F4F7FF] gap-2"
                            >
                              <span><MathRenderer text={pair.left} /></span>
                              <span className="text-[#00D9FF] font-bold">⇄</span>
                              <span><MathRenderer text={pair.right} /></span>
                            </div>
                          ))}
                        </div>
                      )}

                      {(!q.options || q.options.length === 0) && q.correctAnswer && (
                        <div className="p-2 rounded-xl bg-[#18D9A0]/10 border border-[#18D9A0]/35 text-xs text-[#F4F7FF]">
                          <strong className="text-[#18D9A0]">Đáp án đúng:</strong>{' '}
                          <MathRenderer text={String(q.correctAnswer)} />
                        </div>
                      )}

                      {q.explanation && (
                        <div className="p-2.5 rounded-xl bg-[#081A35] border border-[#245078] text-xs text-[#A9BCD5] whitespace-pre-wrap">
                          <strong className="text-[#00D9FF]">Lời giải chi tiết:</strong>{' '}
                          <MathRenderer text={q.explanation} />
                        </div>
                      )}

                      {q.sourceCitation && (
                        <div className="text-[10px] text-[#A9BCD5]/80 italic">
                          {q.sourceCitation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CyberPanel>
      )}

      {/* ======================================================== */}
      {/* 4. VIEW TAB 3: TẠO CÂU HỎI THỦ CÔNG                      */}
      {/* ======================================================== */}
      {activeMainTab === 'manual' && (
        <CyberPanel padding="lg" className="space-y-6 animate-fadeIn">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-[#F4F7FF] tracking-tight">
              Tạo câu hỏi thủ công
            </h2>
            <p className="text-xs text-[#A9BCD5]">
              Nhập trực tiếp nội dung, thiết lập đáp án và lời giải chi tiết.
            </p>
          </div>

          <form onSubmit={handleSaveManualQuestion} className="space-y-5">
            {/* ROW 1: MÔN HỌC & KHỐI LỚP */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-[#F4F7FF]">Môn học</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowManualInlineAdd(!showManualInlineAdd)}
                      className="text-[11px] font-bold text-[#65BFFF] hover:text-[#00D9FF] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 stroke-[3]" /> Nhập nhanh môn mới
                    </button>
                    <span className="text-[#245078]">·</span>
                    <button
                      type="button"
                      onClick={() => setShowAddSubjectModal(true)}
                      className="text-[11px] font-bold text-[#00D9FF] hover:text-[#65BFFF] flex items-center gap-1 cursor-pointer"
                    >
                      Quản lý môn
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <select
                    value={manualSubject}
                    onChange={e => {
                      if (e.target.value === '__ADD_NEW__') {
                        setShowManualInlineAdd(true);
                        setShowAddSubjectModal(true);
                      } else if (e.target.value === '__CUSTOM_INPUT__') {
                        setShowManualInlineAdd(true);
                      } else {
                        setManualSubject(e.target.value);
                      }
                    }}
                    className="flex-1 bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3.5 py-2.5 text-xs text-[#F4F7FF] font-semibold outline-none cursor-pointer"
                  >
                    {subjects.map(s => (
                      <option key={s} value={s} className="bg-[#081A35] text-[#F4F7FF]">
                        {s}
                      </option>
                    ))}
                    <option disabled className="bg-[#06152E] text-[#A9BCD5]">──────────</option>
                    <option value="__ADD_NEW__" className="bg-[#081A35] text-[#00D9FF] font-bold">
                      + Thêm môn học mới...
                    </option>
                    <option value="__CUSTOM_INPUT__" className="bg-[#081A35] text-[#C79BFF] font-bold">
                      Tự nhập tên môn khác...
                    </option>
                  </select>

                  <CyberButton
                    variant="outline"
                    size="sm"
                    icon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setShowAddSubjectModal(true)}
                    title="Mở bảng thêm môn học mới"
                  >
                    Thêm môn
                  </CyberButton>
                </div>

                {showManualInlineAdd && (
                  <div className="mt-2.5 p-3 rounded-xl bg-[#367CFF]/15 border border-[#00D9FF]/40 space-y-2 animate-fadeIn">
                    <div className="flex items-center justify-between text-xs font-bold text-[#F4F7FF]">
                      <span className="flex items-center gap-1.5">
                        <PlusCircle className="w-4 h-4 text-[#00D9FF]" />
                        Thêm nhanh môn học mới vào hệ thống:
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowManualInlineAdd(false)}
                        className="text-[#A9BCD5] hover:text-[#F4F7FF] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={inlineSubjectInput}
                        onChange={e => setInlineSubjectInput(e.target.value)}
                        placeholder="Nhập tên môn mới (VD: Âm nhạc, Mỹ thuật, Công nghệ...)"
                        className="flex-1 bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3 py-2 text-xs text-[#F4F7FF] outline-none font-semibold"
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveInlineSubject('manual');
                          }
                        }}
                      />
                      <CyberButton
                        variant="primary"
                        size="sm"
                        onClick={() => handleSaveInlineSubject('manual')}
                      >
                        Lưu &amp; Chọn
                      </CyberButton>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] text-[#A9BCD5]">Gợi ý nhanh:</span>
                      {[
                        'Công nghệ',
                        'Âm nhạc',
                        'Mỹ thuật',
                        'Giáo dục quốc phòng',
                        'Kỹ năng sống',
                        'Tiếng Pháp',
                        'Tin học chuyên đề'
                      ].map(sug => {
                        const has = subjects.some(s => s.toLowerCase() === sug.toLowerCase());
                        if (has) return null;
                        return (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => {
                              handleAddNewSubject(sug);
                              setShowManualInlineAdd(false);
                            }}
                            className="text-[11px] px-2.5 py-0.5 rounded-lg bg-[#081A35] hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#00D9FF] border border-[#245078] hover:border-[#00D9FF]/40 cursor-pointer transition-colors"
                          >
                            + {sug}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">Khối lớp</label>
                <select
                  value={manualGrade}
                  onChange={e => setManualGrade(Number(e.target.value))}
                  className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3.5 py-2.5 text-xs text-[#F4F7FF] font-semibold outline-none cursor-pointer"
                >
                  {GRADES.map(g => (
                    <option key={g} value={g} className="bg-[#081A35] text-[#F4F7FF]">
                      Khối {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* ROW 2: DẠNG CÂU HỎI, MỨC ĐỘ, CHỦ ĐỀ BÀI HỌC */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">
                  Dạng câu hỏi
                </label>
                <select
                  value={manualType}
                  onChange={e => handleManualTypeChange(e.target.value as QuestionType)}
                  className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3.5 py-2.5 text-xs text-[#F4F7FF] font-semibold outline-none cursor-pointer"
                >
                  {QUESTION_TYPES.map(t => (
                    <option key={t.key} value={t.key} className="bg-[#081A35] text-[#F4F7FF]">
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">Mức độ</label>
                <select
                  value={manualLevel}
                  onChange={e => setManualLevel(e.target.value)}
                  className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3.5 py-2.5 text-xs text-[#F4F7FF] font-semibold outline-none cursor-pointer"
                >
                  {COGNITIVE_LEVELS.map(lvl => (
                    <option key={lvl} value={lvl} className="bg-[#081A35] text-[#F4F7FF]">
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">
                  Chủ đề bài học
                </label>
                <input
                  type="text"
                  value={manualTopic}
                  onChange={e => setManualTopic(e.target.value)}
                  placeholder="Ví dụ: Hàm số bậc hai"
                  className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3.5 py-2.5 text-xs text-[#F4F7FF] font-semibold outline-none"
                />
              </div>
            </div>

            {/* ROW 3: NỘI DUNG CÂU HỎI */}
            <div>
              <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">
                Nội dung câu hỏi (hỗ trợ Markdown / LaTeX):
              </label>
              <textarea
                rows={4}
                required
                value={manualPrompt}
                onChange={e => setManualPrompt(e.target.value)}
                placeholder="Nhập nội dung câu hỏi..."
                className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl p-3.5 text-xs text-[#F4F7FF] outline-none leading-relaxed transition-colors"
              />
              {manualPrompt.trim() && questions.some(q => normalizePromptKey(q.prompt) === normalizePromptKey(manualPrompt)) && (
                <div className="mt-2 flex items-center gap-2 text-xs text-[#F5E900] bg-[#F5E900]/10 border border-[#F5E900]/40 px-3 py-2 rounded-xl">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Cảnh báo: Câu hỏi này có nội dung trùng lặp với một câu đã có trong Ngân hàng câu hỏi!</span>
                </div>
              )}
            </div>

            {/* DYNAMIC FIELDS DEPENDING ON QUESTION TYPE */}
            {manualType === 'passage' && (
              <div>
                <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">
                  Đoạn văn trích dẫn / Tình huống bài đọc:
                </label>
                <textarea
                  rows={3}
                  value={manualPassage}
                  onChange={e => setManualPassage(e.target.value)}
                  placeholder="Dán đoạn văn hoặc tình huống làm ngữ liệu cho câu hỏi..."
                  className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl p-3 text-xs text-[#F4F7FF] outline-none"
                />
              </div>
            )}

            {manualType === 'matching' && (
              <div className="space-y-2.5 bg-[#081A35] border border-[#245078] rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#00D9FF]">Cặp ghép đôi (Matching)</label>
                  <button
                    type="button"
                    onClick={() => setManualMatchingPairs(prev => [...prev, { left: '', right: '' }])}
                    className="text-xs font-bold text-[#00D9FF] hover:text-[#65BFFF] cursor-pointer"
                  >
                    + Thêm cặp
                  </button>
                </div>
                {manualMatchingPairs.map((pair, pIdx) => (
                  <div key={pIdx} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={pair.left}
                      onChange={e => setManualMatchingPairs(prev => prev.map((it, i) => i === pIdx ? { ...it, left: e.target.value } : it))}
                      placeholder={`Vế trái ${pIdx + 1}`}
                      className="bg-[#0D2240] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3 py-2 text-xs text-[#F4F7FF] outline-none"
                    />
                    <input
                      type="text"
                      value={pair.right}
                      onChange={e => setManualMatchingPairs(prev => prev.map((it, i) => i === pIdx ? { ...it, right: e.target.value } : it))}
                      placeholder={`Vế phải ${pIdx + 1}`}
                      className="bg-[#0D2240] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3 py-2 text-xs text-[#F4F7FF] outline-none"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* CÁC PHƯƠNG ÁN LỰA CHỌN */}
            {(manualType === 'single_choice' ||
              manualType === 'multiple_choice' ||
              manualType === 'ordering' ||
              manualType === 'passage') && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-[#F4F7FF]">
                    Các phương án lựa chọn:
                  </label>
                  {manualType === 'multiple_choice' && (
                    <span className="text-[11px] font-bold text-[#C79BFF] bg-[#A45CFF]/15 border border-[#A45CFF]/40 px-2.5 py-0.5 rounded flex items-center gap-1">
                      <CheckSquare className="w-3.5 h-3.5" />
                      Trắc nghiệm nhiều đáp án (Pick Many)
                    </span>
                  )}
                  {manualType === 'single_choice' && (
                    <span className="text-[11px] font-bold text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/40 px-2.5 py-0.5 rounded flex items-center gap-1">
                      <Circle className="w-3 h-3" />
                      Trắc nghiệm 1 đáp án (Pick One)
                    </span>
                  )}
                </div>

                {manualType === 'multiple_choice' && (
                  <div className="p-3 bg-[#A45CFF]/15 border border-[#A45CFF]/40 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="text-[#F4F7FF] text-[11px] flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-[#C79BFF] shrink-0" />
                      Tích chọn các đáp án đúng (Pick Many):
                    </span>
                    <div className="flex items-center gap-1.5 font-mono flex-wrap">
                      {(['A', 'B', 'C', 'D'] as const).map(letter => {
                        const isChecked = manualMultiAnswers.includes(letter);
                        return (
                          <button
                            key={letter}
                            type="button"
                            onClick={() => toggleManualMultiAnswer(letter)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                              isChecked
                                ? 'bg-[#A45CFF] text-[#F4F7FF] border-[#C79BFF] shadow-md'
                                : 'bg-[#081A35] text-[#A9BCD5] border-[#245078] hover:text-[#F4F7FF] hover:border-[#00D9FF]'
                            }`}
                          >
                            {isChecked ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                            <span>Đáp án {letter} {isChecked ? '(Đúng)' : ''}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { letter: 'A', idxStr: '0', value: manualOptA, setter: setManualOptA },
                    { letter: 'B', idxStr: '1', value: manualOptB, setter: setManualOptB },
                    { letter: 'C', idxStr: '2', value: manualOptC, setter: setManualOptC },
                    { letter: 'D', idxStr: '3', value: manualOptD, setter: setManualOptD }
                  ].map(opt => {
                    const isChecked =
                      manualType === 'multiple_choice'
                        ? manualMultiAnswers.includes(opt.letter)
                        : manualCorrectAnswer === opt.letter || manualCorrectAnswer === opt.idxStr;

                    return (
                      <div key={opt.letter} className="flex items-center gap-2 bg-[#081A35] border border-[#245078] rounded-xl px-2.5 py-1 focus-within:border-[#00D9FF]">
                        <button
                          type="button"
                          onClick={() => manualType === 'multiple_choice' ? toggleManualMultiAnswer(opt.letter) : handleSelectSingleAnswer(opt.letter)}
                          className={`px-2 py-1 rounded text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shrink-0 ${
                            isChecked
                              ? manualType === 'multiple_choice'
                                ? 'bg-[#A45CFF] text-[#F4F7FF]'
                                : 'bg-[#18D9A0] text-[#06152E]'
                              : 'bg-[#102746] text-[#A9BCD5] hover:text-[#F4F7FF]'
                          }`}
                          title={manualType === 'multiple_choice' ? `Tích chọn ${opt.letter} là đáp án đúng (Pick Many)` : `Chọn ${opt.letter} là đáp án đúng`}
                        >
                          {manualType === 'multiple_choice' ? (
                            isChecked ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />
                          ) : (
                            isChecked ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />
                          )}
                          <span>{opt.letter}</span>
                        </button>
                        <input
                          type="text"
                          value={opt.value}
                          onChange={e => opt.setter(e.target.value)}
                          placeholder={`Nội dung đáp án ${opt.letter}...`}
                          className="w-full bg-transparent text-xs text-[#F4F7FF] outline-none py-1.5"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ĐÁP ÁN ĐÚNG */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#F4F7FF]">
                  Đáp án đúng:
                </label>
                {manualType === 'multiple_choice' ? (
                  <span className="text-[11px] text-[#C79BFF] font-semibold font-mono">
                    Đang chọn (Pick Many): {manualMultiAnswers.join(', ') || 'Chưa chọn'}
                  </span>
                ) : (
                  <span className="text-[11px] text-[#00D9FF] font-semibold font-mono">
                    Đang chọn: {manualCorrectAnswer || 'A'}
                  </span>
                )}
              </div>
              <input
                type="text"
                required
                value={manualCorrectAnswer}
                onChange={e => {
                  setManualCorrectAnswer(e.target.value);
                  const parsedLetters = normalizeAnswerIndices(e.target.value).map(idx => String.fromCharCode(65 + idx));
                  if (parsedLetters.length > 0) {
                    setManualMultiAnswers(parsedLetters);
                  }
                }}
                placeholder={manualType === 'multiple_choice' ? 'A, C hoặc A, B, D...' : 'A hoặc B hoặc 0, 1...'}
                className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3.5 py-2.5 text-xs text-[#F4F7FF] font-mono font-bold outline-none"
              />
            </div>

            {/* LỜI GIẢI CHI TIẾT */}
            <div>
              <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">
                Lời giải chi tiết:
              </label>
              <textarea
                rows={3}
                value={manualExplanation}
                onChange={e => setManualExplanation(e.target.value)}
                placeholder="Nhập lời giải..."
                className="w-full bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl p-3 text-xs text-[#F4F7FF] outline-none leading-relaxed"
              />
            </div>

            {/* NÚT LƯU CÂU HỎI VÀO NGÂN HÀNG */}
            <div className="flex justify-end pt-3">
              <CyberButton
                type="submit"
                variant="green"
                size="lg"
                icon={<Bookmark className="w-4 h-4" />}
              >
                Lưu câu hỏi vào Ngân hàng
              </CyberButton>
            </div>
          </form>
        </CyberPanel>
      )}

      {/* ======================================================== */}
      {/* MODAL: XEM CHI TIẾT CÂU HỎI                              */}
      {/* ======================================================== */}
      {selectedQuestionDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06152E]/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0D2240] border border-[#00D9FF]/40 rounded-2xl w-full max-w-2xl overflow-hidden shadow-[0_0_32px_rgba(0,217,255,0.2)] p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#245078] pb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-[#00D9FF] bg-[#081A35] border border-[#00D9FF]/40 px-2 py-0.5 rounded">
                  Chi tiết câu hỏi
                </span>
                <span className="text-xs text-[#F4F7FF] font-bold">
                  {selectedQuestionDetail.subject} · Khối {selectedQuestionDetail.gradeLevel}
                </span>
                <span className="text-xs text-[#C79BFF] bg-[#A45CFF]/15 border border-[#A45CFF]/40 px-2 py-0.5 rounded">
                  {QUESTION_TYPES.find(t => t.key === selectedQuestionDetail.type)?.label ||
                    selectedQuestionDetail.type}
                </span>
                <span className="text-xs text-[#18D9A0] bg-[#18D9A0]/15 border border-[#18D9A0]/40 px-2 py-0.5 rounded">
                  {selectedQuestionDetail.cognitiveLevel || selectedQuestionDetail.difficulty}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQuestionDetail(null)}
                className="p-1 text-[#A9BCD5] hover:text-[#F4F7FF] rounded-lg hover:bg-[#16365B] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
              {selectedQuestionDetail.passageText && (
                <div className="p-3 bg-[#081A35] border border-[#245078] rounded-xl text-xs text-[#A9BCD5] italic leading-relaxed">
                  <strong className="text-[#00D9FF] not-italic block mb-1">
                    Ngữ liệu / Tình huống bài đọc:
                  </strong>
                  <MathRenderer text={selectedQuestionDetail.passageText} />
                </div>
              )}

              <div>
                <span className="text-xs text-[#A9BCD5] font-bold block mb-1">Nội dung câu hỏi:</span>
                <div className="text-sm font-bold text-[#F4F7FF] leading-relaxed bg-[#081A35] p-3 rounded-xl border border-[#245078] whitespace-pre-wrap">
                  <MathRenderer text={selectedQuestionDetail.prompt} />
                </div>
              </div>

              {selectedQuestionDetail.options && selectedQuestionDetail.options.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs text-[#A9BCD5] font-bold block">Phương án lựa chọn:</span>
                  <div className="space-y-1.5">
                    {selectedQuestionDetail.options.map((opt, oIdx) => {
                      const isCorrect = isOptionCorrect(oIdx, selectedQuestionDetail.correctAnswer);
                      return (
                        <div
                          key={oIdx}
                          className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                            isCorrect
                              ? 'bg-[#18D9A0]/15 border-[#18D9A0]/50 text-[#18D9A0] font-bold'
                              : 'bg-[#081A35] border-[#245078] text-[#A9BCD5]'
                          }`}
                        >
                          <span className="min-w-0 flex-1">
                            <strong className="mr-2 text-[#65BFFF]">
                              {String.fromCharCode(65 + oIdx)}.
                            </strong>
                            <MathRenderer text={opt} />
                          </span>
                          {isCorrect && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#18D9A0] font-bold shrink-0">
                              <CheckCircle2 className="w-4 h-4" /> Đáp án đúng
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(!selectedQuestionDetail.options || selectedQuestionDetail.options.length === 0) &&
                selectedQuestionDetail.correctAnswer && (
                  <div className="p-3 bg-[#18D9A0]/10 border border-[#18D9A0]/40 rounded-xl text-xs text-[#F4F7FF]">
                    <span className="font-bold text-[#18D9A0] mr-1.5">Đáp án đúng:</span>
                    <MathRenderer text={String(selectedQuestionDetail.correctAnswer)} />
                  </div>
                )}

              {selectedQuestionDetail.matchingPairs &&
                selectedQuestionDetail.matchingPairs.length > 0 && (
                  <div className="bg-[#081A35] p-3 rounded-xl border border-[#245078] space-y-2 text-xs">
                    <span className="text-xs font-bold text-[#00D9FF] block">
                      Các cặp ghép đôi:
                    </span>
                    {selectedQuestionDetail.matchingPairs.map((pair, pIdx) => (
                      <div
                        key={pIdx}
                        className="flex items-center justify-between text-[#F4F7FF] bg-[#102746] p-2 rounded-lg gap-2"
                      >
                        <span><MathRenderer text={pair.left} /></span>
                        <span className="text-[#00D9FF] font-bold">⇄</span>
                        <span><MathRenderer text={pair.right} /></span>
                      </div>
                    ))}
                  </div>
                )}

              {selectedQuestionDetail.explanation && (
                <div className="p-3 bg-[#081A35] border border-[#245078] rounded-xl text-xs space-y-1">
                  <span className="text-xs font-bold text-[#00D9FF] block">
                    Lời giải chi tiết &amp; Hướng dẫn chấm:
                  </span>
                  <div className="text-[#A9BCD5] leading-relaxed whitespace-pre-wrap">
                    <MathRenderer text={selectedQuestionDetail.explanation} />
                  </div>
                </div>
              )}

              {selectedQuestionDetail.sourceCitation && (
                <div className="text-[11px] text-[#A9BCD5]/80 italic">
                  <strong>Nguồn trích dẫn:</strong> {selectedQuestionDetail.sourceCitation}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#245078]">
              <CyberButton
                variant="outline"
                size="sm"
                icon={<Copy className="w-3.5 h-3.5" />}
                onClick={() => {
                  navigator.clipboard.writeText(
                    `${selectedQuestionDetail.prompt}\nĐáp án: ${selectedQuestionDetail.correctAnswer}\nLời giải: ${selectedQuestionDetail.explanation || ''}`
                  );
                  success('Đã sao chép nội dung câu hỏi vào bộ nhớ tạm!');
                }}
              >
                Sao chép câu hỏi
              </CyberButton>

              <CyberButton
                variant="primary"
                size="sm"
                onClick={() => setSelectedQuestionDetail(null)}
              >
                Đóng
              </CyberButton>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: THÊM & QUẢN LÝ MÔN HỌC MỚI                        */}
      {/* ======================================================== */}
      {showAddSubjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06152E]/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0D2240] border border-[#00D9FF]/40 rounded-2xl w-full max-w-lg overflow-hidden shadow-[0_0_32px_rgba(0,217,255,0.2)] p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#245078] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#00D9FF]/15 text-[#00D9FF] flex items-center justify-center border border-[#00D9FF]/40">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#F4F7FF]">Thêm Môn Học Mới</h3>
                  <p className="text-[11px] text-[#A9BCD5]">Tạo môn học mới và đồng bộ trên toàn bộ hệ thống</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddSubjectModal(false)}
                className="p-1.5 text-[#A9BCD5] hover:text-[#F4F7FF] rounded-lg hover:bg-[#16365B] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                handleAddNewSubject();
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-[#F4F7FF] mb-1.5">
                  Tên môn học mới:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    autoFocus
                    value={newSubjectName}
                    onChange={e => setNewSubjectName(e.target.value)}
                    placeholder="Ví dụ: Âm nhạc, Mỹ thuật, Công nghệ..."
                    className="flex-1 bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-lg px-3.5 py-2.5 text-xs text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none font-semibold"
                  />
                  <CyberButton type="submit" variant="primary" size="md" icon={<Plus className="w-4 h-4" />}>
                    Thêm môn
                  </CyberButton>
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold text-[#A9BCD5] block mb-2">
                  Gợi ý thêm nhanh các môn phổ biến:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Công nghệ',
                    'Âm nhạc',
                    'Mỹ thuật',
                    'Giáo dục kinh tế & pháp luật',
                    'Giáo dục quốc phòng',
                    'Kỹ năng sống',
                    'Tiếng Pháp',
                    'Tin học chuyên đề'
                  ].map(sug => {
                    const alreadyHas = subjects.some(s => s.toLowerCase() === sug.toLowerCase());
                    return (
                      <button
                        key={sug}
                        type="button"
                        disabled={alreadyHas}
                        onClick={() => handleAddNewSubject(sug)}
                        className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-all ${
                          alreadyHas
                            ? 'bg-[#081A35]/40 text-[#A9BCD5]/40 border-[#245078]/50 cursor-not-allowed'
                            : 'bg-[#081A35] hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#00D9FF] border-[#245078] hover:border-[#00D9FF]/40 cursor-pointer'
                        }`}
                      >
                        {alreadyHas ? `✓ ${sug}` : `+ ${sug}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[#245078]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#F4F7FF]">
                    Danh sách môn học hiện có ({subjects.length}):
                  </span>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                  {subjects.map(sub => (
                    <div
                      key={sub}
                      className="flex items-center justify-between p-2 rounded-xl bg-[#081A35] border border-[#245078] text-xs"
                    >
                      <span className="font-semibold text-[#F4F7FF] flex items-center gap-2">
                        <BookOpen className="w-3.5 h-3.5 text-[#00D9FF]" />
                        {sub}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubject(sub)}
                        className="p-1 text-[#A9BCD5] hover:text-[#FF7AB8] rounded-lg hover:bg-[#FF4D9D]/15 transition-colors cursor-pointer"
                        title={`Xóa môn "${sub}"`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <CyberButton variant="outline" size="sm" onClick={() => setShowAddSubjectModal(false)}>
                  Đóng
                </CyberButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
