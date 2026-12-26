import React, { useState } from 'react';
import { Sparkles, AlertTriangle, CheckCircle2, Trash2, Edit3 } from 'lucide-react';
import type { User } from '../../types';
import type {
  QuizCognitiveLevel,
  QuizQuestionSnapshot,
  QuizQuestionType,
} from '../../types/quizDomain';
import { QUIZ_QUESTION_TYPE_LABELS } from '../../types/quizDomain';
import type { QuizMissingSlotSpec } from '../../utils/quizDistribution';
import { QuizApi } from '../../services/quizApi';
import { Modal } from '../common/Modal';
import { MathRenderer } from '../common/MathRenderer';
import { CyberButton } from '../cyber';

interface QuizAiGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  subject: string;
  gradeLevel: number;
  maxScore: number;
  missingSlots: QuizMissingSlotSpec[];
  typeCounts: Partial<Record<QuizQuestionType, number>>;
  cognitiveDistribution: Record<QuizCognitiveLevel, number>;
  topics: Array<{ id: string; title: string; content?: string }>;
  existingPrompts: string[];
  totalTargetQuestions: number;
  onApproveQuestions: (questions: QuizQuestionSnapshot[], saveToBank: boolean, mode: 'append' | 'replace') => void;
  onEditProposal?: (q: QuizQuestionSnapshot) => void;
}

export const QuizAiGeneratorModal: React.FC<QuizAiGeneratorModalProps> = ({
  isOpen,
  onClose,
  user,
  subject,
  gradeLevel,
  maxScore,
  missingSlots,
  typeCounts,
  cognitiveDistribution,
  topics,
  existingPrompts,
  totalTargetQuestions,
  onApproveQuestions,
}) => {
  const [mode, setMode] = useState<'fill_missing' | 'full_quiz' | 'prompt'>(
    missingSlots.length > 0 ? 'fill_missing' : 'prompt'
  );
  const [naturalPrompt, setNaturalPrompt] = useState('');
  const [promptCount, setPromptCount] = useState(5);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [proposals, setProposals] = useState<QuizQuestionSnapshot[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [saveToBank, setSaveToBank] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const totalMissingCount = missingSlots.reduce((s, x) => s + x.count, 0);

  const handleGenerate = async () => {
    setError(null);
    setWarnings([]);
    setIsLoading(true);
    try {
      const resp = await QuizApi.generateWithAi(user, {
        mode,
        subject,
        gradeLevel,
        naturalPrompt,
        missingSlots,
        typeCounts,
        cognitiveDistribution,
        topics,
        existingPrompts,
        totalCount: mode === 'prompt' ? promptCount : totalTargetQuestions,
        maxScore,
      });
      setModelUsed(resp.model);
      setWarnings(resp.warnings || []);
      setProposals(resp.questions || []);
      setSelectedIds(new Set((resp.questions || []).map((q) => q.id)));
      if ((resp.questions || []).length === 0) {
        setError('AI không trả về câu hỏi hợp lệ mới nào (có thể bị trùng lặp). Vui lòng thử lại.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối Gemini AI.');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirm = () => {
    const approved = proposals.filter((q) => selectedIds.has(q.id));
    if (approved.length === 0) return;
    onApproveQuestions(approved, saveToBank, mode === 'full_quiz' ? 'replace' : 'append');
    setProposals([]);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Gemini AI Hỗ Trợ Tạo Câu Hỏi Quiz (3 Chế Độ)"
      maxWidth="4xl"
    >
      <div className="space-y-4 max-h-[78vh] overflow-y-auto pr-1">
        {/* Mode Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            {
              key: 'fill_missing' as const,
              title: '1. Bổ sung câu thiếu',
              desc: totalMissingCount > 0 ? `Cần bù ${totalMissingCount} câu` : 'Đã đủ câu',
            },
            {
              key: 'full_quiz' as const,
              title: '2. AI tạo toàn bộ đề',
              desc: `Theo cấu hình (${totalTargetQuestions} câu)`,
            },
            {
              key: 'prompt' as const,
              title: '3. Tạo theo yêu cầu',
              desc: 'Mô tả bằng tiếng Việt',
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setMode(tab.key);
                setError(null);
              }}
              className={`p-3 border text-left transition-all cursor-pointer ${
                mode === tab.key
                  ? 'bg-[#00D9FF]/15 border-[#00D9FF] text-[#F4F7FF]'
                  : 'bg-[#081A35] border-[#245078] text-[#A9BCD5] hover:bg-[#102746]'
              }`}
            >
              <div className="text-xs font-bold">{tab.title}</div>
              <div className="text-[11px] opacity-80 mt-0.5">{tab.desc}</div>
            </button>
          ))}
        </div>

        {/* Mode details */}
        {mode === 'fill_missing' && (
          <div className="p-3 bg-[#081A35] border border-[#245078] text-xs space-y-2">
            {missingSlots.length === 0 ? (
              <p className="text-[#18D9A0]">Ngân hàng hiện đã đủ câu hỏi cho các chủ đề đã chọn.</p>
            ) : (
              <>
                <p className="font-semibold text-[#F4F7FF]">
                  AI sẽ CHỈ tạo chính xác các ô còn thiếu dưới đây:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {missingSlots.map((slot, i) => (
                    <span
                      key={i}
                      className="px-2 py-1 text-[11px] bg-[#102746] border border-[#00D9FF]/40 text-[#00D9FF]"
                    >
                      {slot.topicTitle.slice(0, 26)} · {QUIZ_QUESTION_TYPE_LABELS[slot.type]} · {slot.cognitiveLevel}:{' '}
                      <strong>{slot.count} câu</strong>
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {mode === 'full_quiz' && (
          <div className="p-3 bg-[#081A35] border border-[#245078] text-xs text-[#A9BCD5]">
            AI sẽ sinh toàn bộ đề <strong className="text-[#F4F7FF]">{totalTargetQuestions} câu</strong> môn{' '}
            <strong className="text-[#00D9FF]">{subject}</strong> (Khối {gradeLevel}) bám sát các chủ đề, dạng câu hỏi và mức độ đã thiết lập ở Bước 2.
          </div>
        )}

        {mode === 'prompt' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#F4F7FF]">Nhập yêu cầu tự nhiên:</label>
              <div className="flex items-center gap-2 text-xs text-[#A9BCD5]">
                <span>Số câu gợi ý:</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={promptCount}
                  onChange={(e) => setPromptCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-16 p-1 text-center font-mono bg-[#081A35] text-[#00D9FF] border border-[#245078]"
                />
              </div>
            </div>
            <textarea
              rows={3}
              value={naturalPrompt}
              onChange={(e) => setNaturalPrompt(e.target.value)}
              placeholder="Ví dụ: Tạo 10 câu trắc nghiệm Toán lớp 6 về phép nhân và chia phân số, trong đó có 4 câu vận dụng thực tế."
              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#245078] focus:border-[#00D9FF] p-2.5 outline-none"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <CyberButton
            type="button"
            variant="primary"
            size="sm"
            disabled={isLoading || (mode === 'fill_missing' && missingSlots.length === 0)}
            icon={<Sparkles className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={handleGenerate}
          >
            {isLoading ? 'Gemini AI đang biên soạn và kiểm tra...' : 'Gọi Gemini AI Tạo Câu Hỏi'}
          </CyberButton>
          {modelUsed && (
            <span className="text-[11px] font-mono text-[#A9BCD5]">
              Model thực tế: <strong className="text-[#00D9FF]">{modelUsed}</strong>
            </span>
          )}
        </div>

        {error && (
          <div className="p-3 bg-[#FF4D9D]/15 border border-[#FF4D9D]/50 text-xs text-[#FF8DC2] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {warnings.length > 0 && (
          <div className="p-3 bg-[#F5E900]/10 border border-[#F5E900]/40 text-xs text-[#F5E900] space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Cảnh báo kiểm tra tự động:
            </div>
            {warnings.map((w, idx) => (
              <div key={idx} className="text-[11px]">• {w}</div>
            ))}
          </div>
        )}

        {/* Proposals Review List */}
        {proposals.length > 0 && (
          <div className="space-y-2.5 border-t border-[#245078] pt-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-[#18D9A0]">
                Xem trước & duyệt ({selectedIds.size}/{proposals.length} câu được chọn)
              </span>
              <label className="flex items-center gap-2 text-xs text-[#F4F7FF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveToBank}
                  onChange={(e) => setSaveToBank(e.target.checked)}
                  className="accent-[#00D9FF]"
                />
                Đồng thời lưu các câu đã duyệt vào Ngân hàng câu hỏi
              </label>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {proposals.map((q, idx) => {
                const checked = selectedIds.has(q.id);
                const isEditing = editingId === q.id;
                return (
                  <div
                    key={q.id}
                    className={`p-3 border text-xs space-y-2 ${
                      checked
                        ? 'bg-[#0D2240] border-[#00D9FF]/60'
                        : 'bg-[#081A35]/60 border-[#245078]/50 opacity-65'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(q.id)}
                          className="mt-1 accent-[#00D9FF]"
                        />
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-[#00D9FF]">Câu {idx + 1}</span>
                            <span className="text-[10px] px-1.5 py-0.5 bg-[#102746] border border-[#245078] text-[#A9BCD5]">
                              {QUIZ_QUESTION_TYPE_LABELS[q.type]}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 bg-[#A45CFF]/20 border border-[#A45CFF]/40 text-[#C79BFF]">
                              {q.cognitiveLevel}
                            </span>
                            {q.mathWarning && (
                              <span className="text-[10px] px-1.5 py-0.5 bg-[#FF4D9D]/20 text-[#FF8DC2] border border-[#FF4D9D]/40">
                                Cần kiểm tra phép tính
                              </span>
                            )}
                          </div>
                          {isEditing ? (
                            <textarea
                              rows={2}
                              value={q.prompt}
                              onChange={(e) =>
                                setProposals((prev) =>
                                  prev.map((x) => (x.id === q.id ? { ...x, prompt: e.target.value } : x))
                                )
                              }
                              className="w-full text-xs bg-[#081A35] text-[#F4F7FF] border border-[#00D9FF] p-1.5"
                            />
                          ) : (
                            <div className="text-[#F4F7FF]">
                              <MathRenderer text={q.prompt} />
                            </div>
                          )}
                        </div>
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingId(isEditing ? null : q.id)}
                          className="p-1 text-[#00D9FF] hover:bg-[#102746] cursor-pointer"
                          title="Sửa nhanh nội dung"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProposals((prev) => prev.filter((x) => x.id !== q.id));
                            setSelectedIds((prev) => {
                              const n = new Set(prev);
                              n.delete(q.id);
                              return n;
                            });
                          }}
                          className="p-1 text-[#FF4D9D] hover:bg-[#102746] cursor-pointer"
                          title="Loại bỏ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {q.options && q.options.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pl-6 text-[11px]">
                        {q.options.map((opt, oi) => {
                          const isAns = q.correctOptionIds?.includes(opt.id);
                          return (
                            <div
                              key={opt.id}
                              className={isAns ? 'text-[#18D9A0] font-semibold' : 'text-[#A9BCD5]'}
                            >
                              {String.fromCharCode(65 + oi)}. <MathRenderer text={opt.text} /> {isAns ? '✓' : ''}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {q.numericAnswer && (
                      <div className="pl-6 text-[11px] text-[#18D9A0]">
                        Đáp án số: <MathRenderer text={q.numericAnswer} />
                      </div>
                    )}
                    {q.explanation && (
                      <div className="pl-6 text-[11px] text-[#A9BCD5] italic border-t border-[#245078]/50 pt-1">
                        Lời giải: <MathRenderer text={q.explanation} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#245078]">
              <CyberButton type="button" variant="outline" size="sm" onClick={onClose}>
                Đóng (chưa lưu)
              </CyberButton>
              <CyberButton
                type="button"
                variant="green"
                size="sm"
                disabled={selectedIds.size === 0}
                icon={<CheckCircle2 className="w-4 h-4" />}
                onClick={handleConfirm}
              >
                Duyệt &amp; Đưa {selectedIds.size} Câu Vào Đề
              </CyberButton>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
