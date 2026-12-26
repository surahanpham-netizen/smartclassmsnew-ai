import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Check, Eye } from 'lucide-react';
import type {
  QuizCognitiveLevel,
  QuizQuestionSnapshot,
  QuizQuestionType,
} from '../../types/quizDomain';
import {
  QUIZ_COGNITIVE_LEVELS,
  QUIZ_QUESTION_TYPE_LABELS,
} from '../../types/quizDomain';
import { Modal } from '../common/Modal';
import { MathRenderer } from '../common/MathRenderer';
import { CyberButton } from '../cyber';

interface QuizQuestionEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuestion: QuizQuestionSnapshot | null;
  defaultSubject?: string;
  defaultTopic?: string;
  onSave: (question: QuizQuestionSnapshot) => void;
}

const makeId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const QuizQuestionEditorModal: React.FC<QuizQuestionEditorModalProps> = ({
  isOpen,
  onClose,
  initialQuestion,
  defaultTopic = 'Tổng hợp',
  onSave,
}) => {
  const [type, setType] = useState<QuizQuestionType>('single_choice');
  const [topic, setTopic] = useState(defaultTopic);
  const [cognitiveLevel, setCognitiveLevel] = useState<QuizCognitiveLevel>('Thông hiểu');
  const [points, setPoints] = useState(1);
  const [prompt, setPrompt] = useState('');
  const [explanation, setExplanation] = useState('');
  const [showPreview, setShowPreview] = useState(true);

  const [options, setOptions] = useState<{ id: string; text: string }[]>([]);
  const [correctOptionIds, setCorrectOptionIds] = useState<string[]>([]);
  const [multiChoiceGrading, setMultiChoiceGrading] = useState<'all_or_nothing' | 'partial'>('partial');

  const [statements, setStatements] = useState<{ id: string; text: string; isTrue: boolean }[]>([]);
  const [numericAnswer, setNumericAnswer] = useState('');
  const [numericTolerance, setNumericTolerance] = useState(0);
  const [acceptedAnswersText, setAcceptedAnswersText] = useState('');
  const [matchingPairs, setMatchingPairs] = useState<{ id: string; left: string; right: string }[]>([]);
  const [orderingItems, setOrderingItems] = useState<{ id: string; text: string }[]>([]);
  const [sampleAnswer, setSampleAnswer] = useState('');
  const [rubric, setRubric] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialQuestion) {
      setType(initialQuestion.type);
      setTopic(initialQuestion.topic || defaultTopic);
      setCognitiveLevel(initialQuestion.cognitiveLevel || 'Thông hiểu');
      setPoints(initialQuestion.points || 1);
      setPrompt(initialQuestion.prompt || '');
      setExplanation(initialQuestion.explanation || '');
      setOptions(
        initialQuestion.options?.length
          ? initialQuestion.options.map((o) => ({ ...o }))
          : [
              { id: makeId('opt'), text: '' },
              { id: makeId('opt'), text: '' },
              { id: makeId('opt'), text: '' },
              { id: makeId('opt'), text: '' },
            ]
      );
      setCorrectOptionIds(initialQuestion.correctOptionIds || []);
      setMultiChoiceGrading(initialQuestion.multiChoiceGrading || 'partial');
      setStatements(
        initialQuestion.statements?.length
          ? initialQuestion.statements.map((s) => ({ id: s.id, text: s.text, isTrue: Boolean(s.isTrue) }))
          : [
              { id: makeId('tf'), text: '', isTrue: true },
              { id: makeId('tf'), text: '', isTrue: false },
            ]
      );
      setNumericAnswer(initialQuestion.numericAnswer || '');
      setNumericTolerance(initialQuestion.numericTolerance || 0);
      setAcceptedAnswersText((initialQuestion.acceptedAnswers || []).join('\n'));
      setMatchingPairs(
        initialQuestion.matchingPairs?.length
          ? initialQuestion.matchingPairs.map((p) => ({ ...p }))
          : [
              { id: makeId('mp'), left: '', right: '' },
              { id: makeId('mp'), left: '', right: '' },
            ]
      );
      setOrderingItems(
        initialQuestion.orderingItems?.length
          ? initialQuestion.orderingItems.map((o) => ({ ...o }))
          : [
              { id: makeId('ord'), text: '' },
              { id: makeId('ord'), text: '' },
              { id: makeId('ord'), text: '' },
            ]
      );
      setSampleAnswer(initialQuestion.sampleAnswer || '');
      setRubric(initialQuestion.rubric || '');
    } else {
      const o1 = makeId('opt');
      setType('single_choice');
      setTopic(defaultTopic);
      setCognitiveLevel('Thông hiểu');
      setPoints(1);
      setPrompt('');
      setExplanation('');
      setOptions([
        { id: o1, text: '' },
        { id: makeId('opt'), text: '' },
        { id: makeId('opt'), text: '' },
        { id: makeId('opt'), text: '' },
      ]);
      setCorrectOptionIds([o1]);
      setMultiChoiceGrading('partial');
      setStatements([
        { id: makeId('tf'), text: '', isTrue: true },
        { id: makeId('tf'), text: '', isTrue: false },
      ]);
      setNumericAnswer('');
      setNumericTolerance(0);
      setAcceptedAnswersText('');
      setMatchingPairs([
        { id: makeId('mp'), left: '', right: '' },
        { id: makeId('mp'), left: '', right: '' },
      ]);
      setOrderingItems([
        { id: makeId('ord'), text: '' },
        { id: makeId('ord'), text: '' },
        { id: makeId('ord'), text: '' },
      ]);
      setSampleAnswer('');
      setRubric('');
    }
  }, [isOpen, initialQuestion, defaultTopic]);

  const handleToggleCorrectOption = (optId: string) => {
    if (type === 'single_choice') {
      setCorrectOptionIds([optId]);
    } else {
      setCorrectOptionIds((prev) =>
        prev.includes(optId) ? prev.filter((x) => x !== optId) : [...prev, optId]
      );
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    const now = new Date().toISOString();
    const base: QuizQuestionSnapshot = {
      id: initialQuestion?.id || makeId('qq'),
      sourceQuestionId: initialQuestion?.sourceQuestionId,
      quizId: initialQuestion?.quizId || 'draft',
      version: initialQuestion?.version || 1,
      orderIndex: initialQuestion?.orderIndex || 1,
      type,
      topicId: initialQuestion?.topicId,
      topic: topic.trim() || defaultTopic,
      cognitiveLevel,
      prompt: prompt.trim(),
      points: Math.max(0.25, Number(points) || 1),
      explanation: explanation.trim(),
      aiGenerated: initialQuestion?.aiGenerated,
      createdAt: initialQuestion?.createdAt || now,
      updatedAt: now,
    };

    if (type === 'single_choice' || type === 'multiple_choice') {
      const cleanOpts = options.filter((o) => o.text.trim());
      base.options = cleanOpts;
      const validIds = new Set(cleanOpts.map((o) => o.id));
      const nextCorrect = correctOptionIds.filter((id) => validIds.has(id));
      base.correctOptionIds =
        nextCorrect.length > 0 ? nextCorrect : cleanOpts[0] ? [cleanOpts[0].id] : [];
      if (type === 'single_choice') {
        base.correctOptionIds = base.correctOptionIds.slice(0, 1);
      }
      base.multiChoiceGrading = multiChoiceGrading;
    } else if (type === 'true_false') {
      base.statements = statements.filter((s) => s.text.trim());
    } else if (type === 'numeric') {
      base.numericAnswer = numericAnswer.trim();
      base.numericTolerance = Math.max(0, Number(numericTolerance) || 0);
    } else if (type === 'fill_blank' || type === 'short_answer') {
      base.acceptedAnswers = acceptedAnswersText
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
    } else if (type === 'matching') {
      base.matchingPairs = matchingPairs.filter((p) => p.left.trim() || p.right.trim());
    } else if (type === 'ordering') {
      const cleanItems = orderingItems.filter((o) => o.text.trim());
      base.orderingItems = cleanItems;
      base.correctOrderIds = cleanItems.map((o) => o.id);
    } else if (type === 'essay') {
      base.sampleAnswer = sampleAnswer.trim();
      base.rubric = rubric.trim();
    }

    onSave(base);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialQuestion ? 'Chỉnh Sửa Câu Hỏi Trong Đề (Không sửa gốc ngân hàng)' : 'Thêm Câu Hỏi Mới Vào Đề'}
      maxWidth="2xl"
    >
      <form onSubmit={handleSave} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[#A9BCD5] mb-1">Dạng câu hỏi</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as QuizQuestionType)}
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2 outline-none"
            >
              {(Object.keys(QUIZ_QUESTION_TYPE_LABELS) as QuizQuestionType[]).map((k) => (
                <option key={k} value={k} className="bg-[#0D2240]">
                  {QUIZ_QUESTION_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#A9BCD5] mb-1">Mức độ nhận thức</label>
            <select
              value={cognitiveLevel}
              onChange={(e) => setCognitiveLevel(e.target.value as QuizCognitiveLevel)}
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2 outline-none"
            >
              {QUIZ_COGNITIVE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl} className="bg-[#0D2240]">
                  {lvl}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#A9BCD5] mb-1">Điểm số</label>
            <input
              type="number"
              step="0.25"
              min="0.25"
              max="100"
              value={points}
              onChange={(e) => setPoints(Number(e.target.value))}
              className="w-full text-xs font-mono bg-[#081A35] text-[#00D9FF] border border-[#245078] focus:border-[#00D9FF] p-2 outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[#A9BCD5] mb-1">Chủ đề kiến thức</label>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2 outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-semibold text-[#A9BCD5]">
              Nội dung câu hỏi (hỗ trợ LaTeX như <code className="text-[#00D9FF]">$\frac&#123;2&#125;&#123;3&#125;$</code>) *
            </label>
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="text-[11px] text-[#00D9FF] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3 h-3" /> {showPreview ? 'Ẩn xem trước' : 'Xem công thức'}
            </button>
          </div>
          <textarea
            rows={3}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Nhập nội dung câu hỏi..."
            className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
          />
          {showPreview && prompt.trim() && (
            <div className="mt-1.5 p-2.5 bg-[#06111D] border border-[#245078]/70 text-xs text-[#F4F7FF]">
              <span className="text-[10px] uppercase text-[#00D9FF] font-bold block mb-1">Xem trước công thức:</span>
              <MathRenderer text={prompt} />
            </div>
          )}
        </div>

        {/* Type-specific editor */}
        {(type === 'single_choice' || type === 'multiple_choice') && (
          <div className="space-y-2 p-3 bg-[#102746] border border-[#245078]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-[#00D9FF]">
                {type === 'single_choice' ? 'Chọn 1 đáp án đúng (theo ID)' : 'Chọn các đáp án đúng (theo ID)'}
              </span>
              {type === 'multiple_choice' && (
                <select
                  value={multiChoiceGrading}
                  onChange={(e) => setMultiChoiceGrading(e.target.value as 'all_or_nothing' | 'partial')}
                  className="text-[11px] bg-[#081A35] text-[#F4F7FF] border border-[#245078] px-2 py-1"
                >
                  <option value="partial">Chấm điểm từng phần</option>
                  <option value="all_or_nothing">Chấm toàn phần</option>
                </select>
              )}
            </div>
            {options.map((opt, idx) => {
              const checked = correctOptionIds.includes(opt.id);
              return (
                <div key={opt.id} className="flex items-center gap-2">
                  <input
                    type={type === 'single_choice' ? 'radio' : 'checkbox'}
                    name="correctOpt"
                    checked={checked}
                    onChange={() => handleToggleCorrectOption(opt.id)}
                    className="accent-[#18D9A0] shrink-0"
                  />
                  <span className="text-[11px] font-mono text-[#65BFFF] w-5 shrink-0">
                    {String.fromCharCode(65 + idx)}.
                  </span>
                  <input
                    type="text"
                    value={opt.text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((x) => (x.id === opt.id ? { ...x, text: e.target.value } : x))
                      )
                    }
                    placeholder={`Phương án ${String.fromCharCode(65 + idx)}`}
                    className="flex-1 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-1.5 outline-none"
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setOptions((prev) => prev.filter((x) => x.id !== opt.id))}
                      className="text-[#FF4D9D] p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            <CyberButton
              type="button"
              variant="outline"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setOptions((prev) => [...prev, { id: makeId('opt'), text: '' }])}
            >
              Thêm phương án
            </CyberButton>
          </div>
        )}

        {type === 'true_false' && (
          <div className="space-y-2 p-3 bg-[#102746] border border-[#245078]">
            <span className="text-[11px] font-bold text-[#00D9FF] block">Danh sách mệnh đề Đúng / Sai</span>
            {statements.map((st, idx) => (
              <div key={st.id} className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-[#65BFFF] w-5">{idx + 1}.</span>
                <input
                  type="text"
                  value={st.text}
                  onChange={(e) =>
                    setStatements((prev) =>
                      prev.map((x) => (x.id === st.id ? { ...x, text: e.target.value } : x))
                    )
                  }
                  placeholder="Nội dung mệnh đề..."
                  className="flex-1 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-1.5 outline-none"
                />
                <select
                  value={st.isTrue ? 'true' : 'false'}
                  onChange={(e) =>
                    setStatements((prev) =>
                      prev.map((x) =>
                        x.id === st.id ? { ...x, isTrue: e.target.value === 'true' } : x
                      )
                    )
                  }
                  className="text-xs bg-[#081A35] text-[#18D9A0] border border-[#245078] p-1.5"
                >
                  <option value="true">Đúng</option>
                  <option value="false">Sai</option>
                </select>
                {statements.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setStatements((prev) => prev.filter((x) => x.id !== st.id))}
                    className="text-[#FF4D9D] p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            <CyberButton
              type="button"
              variant="outline"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setStatements((prev) => [...prev, { id: makeId('tf'), text: '', isTrue: true }])}
            >
              Thêm mệnh đề
            </CyberButton>
          </div>
        )}

        {type === 'numeric' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-[#102746] border border-[#245078]">
            <div>
              <label className="block text-[11px] font-bold text-[#00D9FF] mb-1">
                Kết quả số / phân số (VD: 1/2, 0.5, 2\frac&#123;1&#125;&#123;3&#125;)
              </label>
              <input
                type="text"
                value={numericAnswer}
                onChange={(e) => setNumericAnswer(e.target.value)}
                placeholder="VD: 5/6"
                className="w-full text-xs font-mono bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#00D9FF] mb-1">
                Sai số cho phép (±)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={numericTolerance}
                onChange={(e) => setNumericTolerance(Number(e.target.value))}
                className="w-full text-xs font-mono bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              />
            </div>
          </div>
        )}

        {(type === 'fill_blank' || type === 'short_answer') && (
          <div className="p-3 bg-[#102746] border border-[#245078]">
            <label className="block text-[11px] font-bold text-[#00D9FF] mb-1">
              Các đáp án chấp nhận (mỗi dòng 1 đáp án)
            </label>
            <textarea
              rows={3}
              value={acceptedAnswersText}
              onChange={(e) => setAcceptedAnswersText(e.target.value)}
              placeholder={'Ví dụ:\n1/2\n0,5\n0.5'}
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
            />
          </div>
        )}

        {type === 'matching' && (
          <div className="space-y-2 p-3 bg-[#102746] border border-[#245078]">
            <span className="text-[11px] font-bold text-[#00D9FF] block">Các cặp nối tương ứng (Cột A ↔ Cột B)</span>
            {matchingPairs.map((pair, idx) => (
              <div key={pair.id} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                <input
                  type="text"
                  value={pair.left}
                  onChange={(e) =>
                    setMatchingPairs((prev) =>
                      prev.map((x) => (x.id === pair.id ? { ...x, left: e.target.value } : x))
                    )
                  }
                  placeholder={`Vế trái ${idx + 1}`}
                  className="text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-1.5 outline-none"
                />
                <input
                  type="text"
                  value={pair.right}
                  onChange={(e) =>
                    setMatchingPairs((prev) =>
                      prev.map((x) => (x.id === pair.id ? { ...x, right: e.target.value } : x))
                    )
                  }
                  placeholder={`Vế phải đúng ${idx + 1}`}
                  className="text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-1.5 outline-none"
                />
                {matchingPairs.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setMatchingPairs((prev) => prev.filter((x) => x.id !== pair.id))}
                    className="text-[#FF4D9D] p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            <CyberButton
              type="button"
              variant="outline"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setMatchingPairs((prev) => [...prev, { id: makeId('mp'), left: '', right: '' }])}
            >
              Thêm cặp
            </CyberButton>
          </div>
        )}

        {type === 'ordering' && (
          <div className="space-y-2 p-3 bg-[#102746] border border-[#245078]">
            <span className="text-[11px] font-bold text-[#00D9FF] block">
              Nhập các mục theo ĐÚNG thứ tự chuẩn (hệ thống tự đảo khi học sinh làm)
            </span>
            {orderingItems.map((item, idx) => (
              <div key={item.id} className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-[#65BFFF] w-6">#{idx + 1}</span>
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) =>
                    setOrderingItems((prev) =>
                      prev.map((x) => (x.id === item.id ? { ...x, text: e.target.value } : x))
                    )
                  }
                  placeholder={`Mục thứ ${idx + 1}`}
                  className="flex-1 text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-1.5 outline-none"
                />
                {orderingItems.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOrderingItems((prev) => prev.filter((x) => x.id !== item.id))}
                    className="text-[#FF4D9D] p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            <CyberButton
              type="button"
              variant="outline"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setOrderingItems((prev) => [...prev, { id: makeId('ord'), text: '' }])}
            >
              Thêm mục
            </CyberButton>
          </div>
        )}

        {type === 'essay' && (
          <div className="space-y-2 p-3 bg-[#102746] border border-[#245078]">
            <div>
              <label className="block text-[11px] font-bold text-[#00D9FF] mb-1">Đáp án mẫu</label>
              <textarea
                rows={2}
                value={sampleAnswer}
                onChange={(e) => setSampleAnswer(e.target.value)}
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#00D9FF] mb-1">Tiêu chí chấm điểm (Rubric)</label>
              <textarea
                rows={2}
                value={rubric}
                onChange={(e) => setRubric(e.target.value)}
                className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] p-2 outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-[#A9BCD5] mb-1">Lời giải chi tiết</label>
          <textarea
            rows={2}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Hướng dẫn giải (hỗ trợ LaTeX $...$)"
            className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2 outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#245078]">
          <CyberButton type="button" variant="outline" size="sm" onClick={onClose}>
            Hủy
          </CyberButton>
          <CyberButton type="submit" variant="primary" size="sm" icon={<Check className="w-4 h-4" />}>
            Lưu câu hỏi vào đề
          </CyberButton>
        </div>
      </form>
    </Modal>
  );
};
