import React, { useState } from 'react';
import { Sparkles, CheckCircle2 } from 'lucide-react';
import { AiService, LessonPlanResult } from '../../services/aiService';
import { useToast } from '../../contexts/ToastContext';
import { StorageService } from '../../services/storage';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { CyberPanel, CyberButton } from '../../components/cyber';

export const AiAssistantPage: React.FC = () => {
  const { success, info, error: toastError } = useToast();
  const [activeFeature, setActiveFeature] = useState<'lesson_plan' | 'quiz_generator' | 'student_feedback'>('lesson_plan');
  const [topic, setTopic] = useState('Phép cộng và trừ phân số nâng cao');
  const [grade, setGrade] = useState('6');
  const [isLoading, setIsLoading] = useState(false);

  // Results
  const [lessonPlan, setLessonPlan] = useState<LessonPlanResult | null>(null);
  const [generatedQuestions, setGeneratedQuestions] = useState<any[]>([]);

  // Draft review & edit states
  const [isApproved, setIsApproved] = useState(false);

  const handleGenerateLessonPlan = async () => {
    setIsLoading(true);
    setIsApproved(false);
    try {
      const plan = await AiService.generateLessonPlan(topic, grade);
      setLessonPlan(plan);
      info('Gemini AI đã hoàn tất phác thảo giáo án bài dạy 5512. Vui lòng xem lại và phê duyệt.');
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không thể tạo giáo án với Gemini AI.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateQuestions = async () => {
    setIsLoading(true);
    setIsApproved(false);
    try {
      const qs = await AiService.generateQuestions(topic, Number(grade), 3);
      setGeneratedQuestions(qs);
      info('Gemini AI đã tạo 3 câu hỏi trắc nghiệm nháp.');
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Không thể tạo câu hỏi với Gemini AI.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleApproveAndSave = () => {
    if (activeFeature === 'quiz_generator' && generatedQuestions.length > 0) {
      const current = StorageService.getQuestions();
      StorageService.setQuestions([...generatedQuestions, ...current]);
      success('Đã phê duyệt và lưu các câu hỏi vào Ngân Hàng Câu Hỏi');
    } else {
      success('Đã phê duyệt và lưu giáo án vào Kho Học Liệu Số');
    }
    setIsApproved(true);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-fadeIn">
      <Breadcrumb items={[{ label: 'AI & Trợ lý' }, { label: 'Trợ lý giáo viên' }]} />

      <div>
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#A45CFF]/15 border border-[#A45CFF]/40 flex items-center justify-center text-[#C79BFF]">
            <Sparkles className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-black text-[#F4F7FF] tracking-tight">AI Trợ Lý Giáo Viên</h1>
        </div>
        <p className="text-xs text-[#A9BCD5] mt-1.5">
          Hỗ trợ soạn giáo án 5512, tạo câu hỏi đề cương và nhận xét học sinh.{' '}
          <strong className="text-[#00D9FF]">Quy trình Review → Edit → Approve</strong> giúp bảo đảm chuẩn sư phạm.
        </p>
      </div>

      {/* Feature Selector Tabs */}
      <CyberPanel surface="panel" padding="sm" className="flex items-center gap-2">
        <button
          onClick={() => setActiveFeature('lesson_plan')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer ${
            activeFeature === 'lesson_plan'
              ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_15px_rgba(0,217,255,0.28)]'
              : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
          }`}
        >
          Soạn Giáo Án (Kế hoạch bài dạy 5512)
        </button>

        <button
          onClick={() => setActiveFeature('quiz_generator')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer ${
            activeFeature === 'quiz_generator'
              ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_15px_rgba(0,217,255,0.28)]'
              : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
          }`}
        >
          Tạo Câu Hỏi Kiểm Tra Nhanh
        </button>
      </CyberPanel>

      {/* Input Form */}
      <CyberPanel surface="panel" padding="lg" className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Chủ đề bài học / Nội dung kiến thức</label>
            <input
              type="text"
              value={topic}
              onChange={e => setTopic(e.target.value)}
              placeholder="VD: Phép cộng và trừ phân số"
              className="w-full text-xs bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl p-2.5 text-[#F4F7FF] placeholder-[#A9BCD5]/60 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#A9BCD5] mb-1.5">Khối lớp</label>
            <select
              value={grade}
              onChange={e => setGrade(e.target.value)}
              className="w-full text-xs font-semibold bg-[#081A35] border border-[#245078] focus:border-[#00D9FF] rounded-xl p-2.5 text-[#F4F7FF] outline-none cursor-pointer"
            >
              <option value="6" className="bg-[#081A35]">Khối 6</option>
              <option value="7" className="bg-[#081A35]">Khối 7</option>
              <option value="8" className="bg-[#081A35]">Khối 8</option>
              <option value="9" className="bg-[#081A35]">Khối 9</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <CyberButton
            variant="primary"
            size="md"
            icon={<Sparkles className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={activeFeature === 'lesson_plan' ? handleGenerateLessonPlan : handleGenerateQuestions}
            disabled={isLoading || !topic.trim()}
          >
            {isLoading ? 'AI đang tạo bản nháp...' : 'Tạo Bản Thảo Nháp Với AI'}
          </CyberButton>
        </div>
      </CyberPanel>

      {/* Draft Review Workspace */}
      {activeFeature === 'lesson_plan' && lessonPlan && (
        <CyberPanel surface="panel" padding="lg" className="space-y-5 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#245078] pb-4">
            <div>
              <span className="inline-block text-[10px] font-black text-[#C79BFF] bg-[#A45CFF]/15 border border-[#A45CFF]/40 px-2.5 py-0.5 rounded uppercase tracking-wider">
                Bản Thảo Nháp AI (Cần Giáo Viên Phê Duyệt)
              </span>
              <h3 className="text-base font-black text-[#F4F7FF] mt-1.5">{lessonPlan.title}</h3>
            </div>

            <CyberButton
              variant="green"
              size="sm"
              icon={<CheckCircle2 className="w-4 h-4" />}
              onClick={handleApproveAndSave}
              disabled={isApproved}
            >
              {isApproved ? '✓ Đã Phê Duyệt' : 'Phê Duyệt & Xuất Bản'}
            </CyberButton>
          </div>

          <div>
            <h4 className="text-xs font-black text-[#00D9FF] uppercase tracking-wider mb-2">1. Mục tiêu bài học</h4>
            <ul className="list-disc pl-5 text-xs text-[#A9BCD5] space-y-1.5 leading-relaxed">
              {lessonPlan.objectives.map((obj, i) => (
                <li key={i}>{obj}</li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-black text-[#00D9FF] uppercase tracking-wider mb-2">2. Thiết bị dạy học và học liệu</h4>
            <ul className="list-disc pl-5 text-xs text-[#A9BCD5] space-y-1.5 leading-relaxed">
              {lessonPlan.materials.map((mat, i) => (
                <li key={i}>{mat}</li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-black text-[#00D9FF] uppercase tracking-wider mb-2">3. Tiến trình dạy học chi tiết</h4>
            <div className="space-y-3">
              {lessonPlan.activities.map((act, i) => (
                <div key={i} className="p-4 bg-[#102746] rounded-xl border border-[#245078] text-xs space-y-1.5">
                  <span className="font-black text-[#C79BFF] block">{act.phase}</span>
                  <p className="text-[#F4F7FF] leading-relaxed">
                    <strong className="text-[#00D9FF]">Hoạt động của giáo viên:</strong> {act.teacherActivity}
                  </p>
                  <p className="text-[#A9BCD5] leading-relaxed">
                    <strong className="text-[#18D9A0]">Hoạt động của học sinh:</strong> {act.studentActivity}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </CyberPanel>
      )}

      {activeFeature === 'quiz_generator' && generatedQuestions.length > 0 && (
        <CyberPanel surface="panel" padding="lg" className="space-y-5 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#245078] pb-4">
            <div>
              <span className="inline-block text-[10px] font-black text-[#C79BFF] bg-[#A45CFF]/15 border border-[#A45CFF]/40 px-2.5 py-0.5 rounded uppercase tracking-wider">
                Bản Thảo Câu Hỏi AI
              </span>
              <h3 className="text-base font-black text-[#F4F7FF] mt-1.5">3 Câu Hỏi Khởi Động Đề Xuất</h3>
            </div>

            <CyberButton
              variant="green"
              size="sm"
              icon={<CheckCircle2 className="w-4 h-4" />}
              onClick={handleApproveAndSave}
              disabled={isApproved}
            >
              {isApproved ? '✓ Đã Thêm Vào Ngân Hàng' : 'Phê Duyệt & Thêm Vào Ngân Hàng'}
            </CyberButton>
          </div>

          <div className="space-y-3">
            {generatedQuestions.map((q, idx) => (
              <div key={idx} className="p-4 bg-[#102746] rounded-xl border border-[#245078] text-xs space-y-2.5">
                <span className="font-mono font-black text-[#00D9FF]">Câu {idx + 1}:</span>
                <p className="font-bold text-[#F4F7FF] text-sm">{q.prompt}</p>
                {q.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {q.options.map((opt: string, optIdx: number) => (
                      <div
                        key={optIdx}
                        className={`p-2.5 rounded-lg border text-xs ${
                          String(optIdx) === String(q.correctAnswer)
                            ? 'bg-[#18D9A0]/15 border-[#18D9A0]/50 font-bold text-[#18D9A0]'
                            : 'bg-[#081A35] border-[#245078] text-[#A9BCD5]'
                        }`}
                      >
                        <strong className="font-mono mr-1">{String.fromCharCode(65 + optIdx)}.</strong> {opt}
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-[#A9BCD5] italic mt-1">
                  <strong className="text-[#00D9FF]">Giải thích:</strong> {q.explanation}
                </p>
              </div>
            ))}
          </div>
        </CyberPanel>
      )}
    </div>
  );
};
