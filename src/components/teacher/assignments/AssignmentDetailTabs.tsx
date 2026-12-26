import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Send,
  Save,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  BellRing,
  History,
  FileText,
  Clock,
  ShieldAlert,
  ArrowRight
} from 'lucide-react';
import type { AssignmentDetailBundle } from '../../../services/assignmentApi';
import type { GradeEntry } from '../../../types';
import { MathRenderer } from '../../common/MathRenderer';
import { SubmissionRosterItem, formatDateTimeVN } from './assignmentHelpers';

/* ==================== TAB 3: EMBEDDED GRADING WORKBENCH ==================== */
export interface EmbeddedGradingTabProps {
  bundle: AssignmentDetailBundle;
  roster: SubmissionRosterItem[];
  activeStudentId: string;
  onSelectStudent: (studentId: string) => void;
  isSubmitting: boolean;
  onAutoGrade: (submissionId: string) => Promise<void>;
  onSubmitGrade: (
    submissionId: string,
    payload: {
      mode: 'save_draft' | 'publish' | 'request_revision' | 'revise_published';
      score?: number;
      autoGradedScore?: number;
      manualScore?: number;
      rubricScores?: GradeEntry['rubricScores'];
      feedback?: string;
      revisionReason?: string;
    }
  ) => Promise<void>;
}

export const EmbeddedGradingTab: React.FC<EmbeddedGradingTabProps> = ({
  bundle,
  roster,
  activeStudentId,
  onSelectStudent,
  isSubmitting,
  onAutoGrade,
  onSubmitGrade
}) => {
  const { assignment, questions, submissionAnswers } = bundle;
  const submittedRoster = useMemo(() => roster.filter(r => r.hasSubmitted && r.submission), [roster]);

  const currentIdx = Math.max(
    0,
    submittedRoster.findIndex(r => r.studentId === activeStudentId)
  );
  const currentItem = submittedRoster[currentIdx] || submittedRoster[0] || null;
  const sub = currentItem?.submission || null;

  const [score, setScore] = useState<number>(8);
  const [feedback, setFeedback] = useState<string>('');
  const [revisionReason, setRevisionReason] = useState<string>('');
  const [rubricMap, setRubricMap] = useState<Record<string, number>>({});
  const [formError, setFormError] = useState<string>('');

  useEffect(() => {
    setFormError('');
    setRevisionReason('');
    if (!currentItem || !sub) return;
    const initialScore =
      sub.score !== undefined
        ? sub.score
        : sub.autoGradedScore !== undefined
        ? sub.autoGradedScore
        : Math.min(assignment.maxScore, 8);
    setScore(initialScore);
    setFeedback(sub.feedback || '');

    const initRubric: Record<string, number> = {};
    if (assignment.rubric && assignment.rubric.length > 0) {
      const existingRubric = currentItem.gradeEntry?.rubricScores;
      assignment.rubric.forEach(c => {
        const matched = existingRubric?.find(er => er.criterionId === c.id);
        initRubric[c.id] = matched ? matched.points : Math.min(c.maxPoints, Math.round(c.maxPoints * 0.8));
      });
    }
    setRubricMap(initRubric);
  }, [currentItem?.studentId, sub?.id, sub?.score, sub?.autoGradedScore, assignment.maxScore, assignment.rubric]);

  if (submittedRoster.length === 0 || !currentItem || !sub) {
    return (
      <div className="rounded-xl border border-dashed border-[#245078] bg-[#06111D]/60 py-12 px-6 text-center">
        <FileText className="w-10 h-10 text-[#245078] mx-auto mb-2.5" />
        <p className="text-sm font-semibold text-[#F4F7FF]">Chưa có bài nộp nào để chấm</p>
        <p className="text-xs text-[#96A3B8] mt-1">
          Học sinh chưa gửi bài làm. Bạn có thể chuyển sang tab Nhắc nhở để gửi thông báo tới lớp.
        </p>
      </div>
    );
  }

  const objectiveQuestions = questions.filter(
    q => q.type !== 'essay' && q.type !== 'passage' && q.correctAnswer !== undefined
  );
  const subAnswers = submissionAnswers.filter(a => a.submissionId === sub.id);
  const wasPublished = sub.status === 'graded' && sub.gradePublished !== false;
  const publishedScoreChanged = wasPublished && Number(score) !== Number(sub.score ?? 0);

  const handleRubricChange = (criterionId: string, maxPoints: number, val: number) => {
    const clamped = Math.max(0, Math.min(maxPoints, Number(val) || 0));
    const next = { ...rubricMap, [criterionId]: clamped };
    setRubricMap(next);
    if (assignment.rubric && assignment.rubric.length > 0) {
      const sum = assignment.rubric.reduce((acc, c) => acc + (next[c.id] ?? 0), 0);
      setScore(Math.min(assignment.maxScore, Number(sum.toFixed(2))));
    }
  };

  const handleAction = async (
    mode: 'save_draft' | 'publish' | 'request_revision' | 'revise_published'
  ) => {
    setFormError('');
    if (mode !== 'request_revision') {
      if (Number.isNaN(score) || score < 0 || score > assignment.maxScore) {
        setFormError(`Điểm phải nằm trong khoảng 0 đến ${assignment.maxScore}.`);
        return;
      }
    }
    if (mode === 'request_revision' && !feedback.trim()) {
      setFormError('Vui lòng nhập nhận xét hướng dẫn học sinh những điểm cần làm lại.');
      return;
    }
    if (wasPublished && mode === 'revise_published' && revisionReason.trim().length < 3) {
      setFormError('Sửa điểm đã công bố bắt buộc phải ghi rõ lý do (tối thiểu 3 ký tự).');
      return;
    }

    const rubricScores =
      assignment.rubric?.map(c => ({
        criterionId: c.id,
        label: c.label,
        points: rubricMap[c.id] ?? 0,
        maxPoints: c.maxPoints
      })) || undefined;

    await onSubmitGrade(sub.id, {
      mode,
      score: Number(score),
      autoGradedScore: sub.autoGradedScore,
      manualScore:
        sub.autoGradedScore !== undefined
          ? Math.max(0, Number((score - sub.autoGradedScore).toFixed(2)))
          : Number(score),
      rubricScores,
      feedback: feedback.trim(),
      revisionReason: revisionReason.trim() || undefined
    });
  };

  const suggestFeedback = () => {
    const ratio = score / (assignment.maxScore || 10);
    if (ratio >= 0.9) {
      setFeedback('Bài làm xuất sắc! Nắm vững trọng tâm kiến thức, trình bày logic và chính xác.');
    } else if (ratio >= 0.75) {
      setFeedback('Bài làm khá tốt. Rà soát thêm bước giải cuối cùng để đạt điểm tuyệt đối.');
    } else {
      setFeedback('Cần ôn lại công thức cơ bản và trình bày rõ ràng từng bước biến đổi hơn nhé.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Student Switcher */}
      <div className="rounded-xl bg-[#081523] border border-[#245078]/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <select
            aria-label="Chọn học sinh cần chấm bài"
            value={currentItem.studentId}
            onChange={e => onSelectStudent(e.target.value)}
            className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0B1724] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none cursor-pointer"
          >
            {submittedRoster.map((item, idx) => (
              <option key={item.studentId} value={item.studentId}>
                #{idx + 1} · {item.studentName} ({item.studentCode}) —{' '}
                {item.isDraftGrade
                  ? `Nháp: ${item.submission?.score}`
                  : item.isGraded
                  ? `Đã công bố: ${item.submission?.score}`
                  : item.isNeedsRevision
                  ? 'Cần làm lại'
                  : 'Chờ chấm'}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={currentIdx <= 0}
              onClick={() => onSelectStudent(submittedRoster[currentIdx - 1].studentId)}
              aria-label="Học sinh trước"
              className="p-2 rounded-lg bg-[#0B1724] border border-[#245078] text-[#A9BCD5] hover:text-[#F4F7FF] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={currentIdx >= submittedRoster.length - 1}
              onClick={() => onSelectStudent(submittedRoster[currentIdx + 1].studentId)}
              aria-label="Học sinh tiếp theo"
              className="p-2 rounded-lg bg-[#0B1724] border border-[#245078] text-[#A9BCD5] hover:text-[#F4F7FF] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] shrink-0">
          {currentItem.isDraftGrade && (
            <span className="px-2 py-1 rounded-md bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/40 font-semibold">
              Nháp điểm (Ẩn với HS/PH)
            </span>
          )}
          {wasPublished && (
            <span className="px-2 py-1 rounded-md bg-[#18D9A0]/15 text-[#18D9A0] border border-[#18D9A0]/40 font-semibold">
              Đã công bố: {sub.score}/{assignment.maxScore}
            </span>
          )}
          {currentItem.isNeedsRevision && (
            <span className="px-2 py-1 rounded-md bg-[#FF4D9D]/15 text-[#FF6BB0] border border-[#FF4D9D]/40 font-semibold">
              Đang yêu cầu làm lại
            </span>
          )}
        </div>
      </div>

      {/* Submission Content + Auto-grade Objective Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-xl bg-[#06111D] border border-[#245078]/75 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#96A3B8]">
              <span className="font-semibold text-[#20DDF2]">
                Bài làm học sinh (Lần {sub.attemptNumber || 1})
              </span>
              <span className="font-tech tabular-nums">
                Nộp: {formatDateTimeVN(sub.submittedAt)}
              </span>
            </div>
            <p className="text-xs text-[#F4F7FF] leading-relaxed whitespace-pre-line">
              {sub.content}
            </p>
            {sub.attachmentName && (
              <div className="pt-2 border-t border-[#245078]/50 text-[11px] text-[#65BFFF] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Tệp đính kèm: {sub.attachmentName}</span>
              </div>
            )}
          </div>

          {objectiveQuestions.length > 0 && (
            <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-cyber font-bold text-[#F4F7FF]">
                    Phần trắc nghiệm ({objectiveQuestions.length} câu)
                  </h4>
                  {sub.autoGradedScore !== undefined && (
                    <p className="text-[11px] text-[#18D9A0] font-tech mt-0.5 tabular-nums">
                      Điểm tự động: {sub.autoGradedScore} điểm
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onAutoGrade(sub.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#102746] hover:bg-[#16365B] text-[#20DDF2] border border-[#20DDF2]/50 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Chấm trắc nghiệm tự động</span>
                </button>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {objectiveQuestions.map(q => {
                  const ans = subAnswers.find(a => a.questionId === q.id);
                  const studentVal = ans ? String(ans.answerValue) : '—';
                  const isCorrect =
                    ans?.isCorrect ??
                    (ans
                      ? studentVal.trim().toUpperCase() === String(q.correctAnswer).trim().toUpperCase()
                      : false);

                  return (
                    <div
                      key={q.id}
                      className="rounded-lg bg-[#06111D] border border-[#245078]/60 p-2.5 text-xs flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[#F4F7FF] font-medium">
                          <span className="text-[#20DDF2] font-tech mr-1">Câu {q.orderIndex}:</span>
                          <MathRenderer text={q.prompt} />
                        </p>
                        <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[#96A3B8]">
                          <span>
                            HS chọn: <strong className="text-[#F4F7FF]"><MathRenderer text={studentVal} /></strong>
                          </span>
                          <span>
                            Đáp án đúng:{' '}
                            <strong className="text-[#18D9A0]"><MathRenderer text={String(q.correctAnswer)} /></strong>
                          </span>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          ans
                            ? isCorrect
                              ? 'bg-[#18D9A0]/15 text-[#18D9A0]'
                              : 'bg-[#FF4D9D]/15 text-[#FF6BB0]'
                            : 'bg-[#96A3B8]/15 text-[#96A3B8]'
                        }`}
                      >
                        {ans ? (isCorrect ? `+${q.points}đ` : '0đ') : 'Chưa trả lời'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Rubric + Score + Feedback + Publish Controls */}
        <div className="lg:col-span-5 rounded-xl bg-[#0D1E32] border border-[#245078]/85 p-4 space-y-3.5">
          {assignment.rubric && assignment.rubric.length > 0 && (
            <div className="space-y-2 pb-3 border-b border-[#245078]/60">
              <span className="text-[11px] font-cyber font-bold uppercase tracking-wider text-[#A9BCD5]">
                Bảng tiêu chí chấm (Rubric)
              </span>
              {assignment.rubric.map(c => (
                <div key={c.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#F4F7FF] truncate pr-2">{c.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={c.maxPoints}
                        step="0.25"
                        value={rubricMap[c.id] ?? 0}
                        onChange={e => handleRubricChange(c.id, c.maxPoints, Number(e.target.value))}
                        className="w-14 px-1.5 py-0.5 rounded bg-[#06111D] border border-[#245078] text-center font-tech font-bold text-[#20DDF2] tabular-nums"
                      />
                      <span className="text-[#96A3B8] font-tech">/ {c.maxPoints}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="embedded-score" className="text-xs font-semibold text-[#F4F7FF]">
                Tổng điểm (0 – {assignment.maxScore})
              </label>
              <div className="flex items-center gap-1">
                {[7.5, 8.5, 9, 10]
                  .filter(v => v <= assignment.maxScore)
                  .map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setScore(preset)}
                      className={`px-2 py-0.5 rounded text-[10px] font-tech font-bold border cursor-pointer ${
                        score === preset
                          ? 'bg-[#20DDF2] text-[#06111D] border-[#20DDF2]'
                          : 'bg-[#06111D] text-[#A9BCD5] border-[#245078]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
              </div>
            </div>
            <input
              id="embedded-score"
              type="number"
              min={0}
              max={assignment.maxScore}
              step="0.25"
              value={score}
              onChange={e => setScore(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg text-base font-tech font-bold text-[#20DDF2] bg-[#06111D] border border-[#245078] focus:border-[#20DDF2] outline-none tabular-nums"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="embedded-feedback" className="text-xs font-semibold text-[#F4F7FF]">
                Nhận xét gửi học sinh
              </label>
              <button
                type="button"
                onClick={suggestFeedback}
                className="text-[11px] font-semibold text-[#20DDF2] hover:underline cursor-pointer"
              >
                Gợi ý nhanh
              </button>
            </div>
            <textarea
              id="embedded-feedback"
              rows={3}
              value={feedback}
              onChange={e => setFeedback(e.target.value)}
              placeholder="Nhận xét chi tiết bài làm hoặc hướng dẫn chỉnh sửa..."
              className="w-full px-3 py-2 rounded-lg text-xs bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            />
          </div>

          {wasPublished && (
            <div className="rounded-lg bg-[#F5E900]/8 border border-[#F5E900]/35 p-2.5 space-y-1.5">
              <label
                htmlFor="embedded-revision-reason"
                className="block text-[11px] font-semibold text-[#F5E900]"
              >
                Lý do sửa điểm đã công bố {publishedScoreChanged ? '(Bắt buộc *)' : '(Nếu đổi điểm)'}
              </label>
              <input
                id="embedded-revision-reason"
                type="text"
                value={revisionReason}
                onChange={e => setRevisionReason(e.target.value)}
                placeholder="VD: Cộng bổ sung 0.5 điểm phần trình bày bước giải..."
                className="w-full px-2.5 py-1.5 rounded bg-[#06111D] text-xs text-[#F4F7FF] border border-[#245078] focus:border-[#F5E900] outline-none"
              />
            </div>
          )}

          {formError && (
            <p className="text-xs text-[#FF6BB0] bg-[#FF4D9D]/10 border border-[#FF4D9D]/35 rounded-lg px-2.5 py-1.5">
              {formError}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1">
            {wasPublished ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleAction('revise_published')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#20DDF2] hover:bg-[#3CE7FA] text-[#06111D] cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Cập nhật điểm đã công bố</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleAction('publish')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#18D9A0] hover:bg-[#2CE8B0] text-[#06111D] cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>Công bố &amp; trả bài</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              {!wasPublished && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleAction('save_draft')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#102746] hover:bg-[#16365B] text-[#F5E900] border border-[#F5E900]/40 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu nháp điểm</span>
                </button>
              )}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleAction('request_revision')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#102746] hover:bg-[#FF4D9D]/15 text-[#FF6BB0] border border-[#FF4D9D]/40 cursor-pointer disabled:opacity-50 ${
                  wasPublished ? 'col-span-2' : ''
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Yêu cầu làm lại</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== TAB 4: ANALYTICS & INSIGHTS ==================== */
export interface AnalyticsTabProps {
  bundle: AssignmentDetailBundle;
  onQuickRemindStudent: (studentId: string) => void;
}

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({ bundle, onQuickRemindStudent }) => {
  const { analytics, assignment } = bundle;
  const maxBucketCount = Math.max(1, ...analytics.scoreDistribution.map(b => b.count));

  return (
    <div className="space-y-5">
      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-3.5">
          <span className="text-[11px] text-[#96A3B8] block">Tỷ lệ hoàn thành</span>
          <span className="text-xl font-cyber font-bold text-[#18D9A0] tabular-nums mt-1 block">
            {analytics.completionRatePercent}%
          </span>
          <span className="text-[11px] text-[#A9BCD5] tabular-nums">
            {analytics.submittedCount}/{analytics.totalTargetStudents} học sinh
          </span>
        </div>

        <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-3.5">
          <span className="text-[11px] text-[#96A3B8] block">Đúng hạn / Nộp muộn</span>
          <span className="text-xl font-cyber font-bold text-[#20DDF2] tabular-nums mt-1 block">
            {analytics.onTimeCount} / {analytics.lateCount}
          </span>
          <span className="text-[11px] text-[#A9BCD5] tabular-nums">
            {analytics.unsubmittedCount} học sinh chưa nộp
          </span>
        </div>

        <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-3.5">
          <span className="text-[11px] text-[#96A3B8] block">Điểm trung bình</span>
          <span className="text-xl font-cyber font-bold text-[#F5E900] tabular-nums mt-1 block">
            {analytics.avgScore !== null ? `${analytics.avgScore}/${assignment.maxScore}` : '—'}
          </span>
          <span className="text-[11px] text-[#A9BCD5] tabular-nums">
            {analytics.gradedCount} bài đã có điểm
          </span>
        </div>

        <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-3.5">
          <span className="text-[11px] text-[#96A3B8] block">Cao nhất / Thấp nhất</span>
          <span className="text-xl font-cyber font-bold text-[#F4F7FF] tabular-nums mt-1 block">
            {analytics.maxAchievedScore !== null ? analytics.maxAchievedScore : '—'} /{' '}
            {analytics.minAchievedScore !== null ? analytics.minAchievedScore : '—'}
          </span>
          <span className="text-[11px] text-[#A9BCD5] tabular-nums">
            {analytics.needsRevisionCount} bài cần làm lại
          </span>
        </div>
      </div>

      {/* Score Distribution Chart */}
      <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#20DDF2]" />
          <h4 className="text-xs font-cyber font-bold uppercase tracking-wider text-[#F4F7FF]">
            Phân bố phổ điểm
          </h4>
        </div>

        <div className="space-y-2.5">
          {analytics.scoreDistribution.map(bucket => {
            const widthPct = Math.round((bucket.count / maxBucketCount) * 100);
            return (
              <div key={bucket.bucket} className="grid grid-cols-12 items-center gap-2 text-xs">
                <span className="col-span-2 font-tech font-semibold text-[#A9BCD5] tabular-nums">
                  {bucket.bucket} đ
                </span>
                <div className="col-span-8 h-5 rounded-md bg-[#06111D] border border-[#245078]/50 overflow-hidden p-0.5">
                  <div
                    className="h-full rounded-sm bg-gradient-to-r from-[#20DDF2] to-[#367CFF] transition-all duration-300"
                    style={{ width: `${bucket.count > 0 ? Math.max(6, widthPct) : 0}%` }}
                  />
                </div>
                <span className="col-span-2 text-right font-tech text-[#F4F7FF] tabular-nums">
                  {bucket.count} HS ({bucket.percent}%)
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Hardest Questions & Students Needing Support */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-4 space-y-3">
          <h4 className="text-xs font-cyber font-bold uppercase tracking-wider text-[#F4F7FF]">
            Câu hỏi tỷ lệ sai cao nhất
          </h4>
          {analytics.hardestQuestions.length === 0 ? (
            <p className="text-xs text-[#96A3B8]">
              Chưa đủ dữ liệu trả lời trắc nghiệm cho bài tập này.
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics.hardestQuestions.map(q => (
                <div
                  key={q.questionId}
                  className="rounded-lg bg-[#06111D] border border-[#245078]/60 p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <span className="text-[#F4F7FF] font-medium line-clamp-2">
                      <strong className="text-[#20DDF2] mr-1">Câu {q.orderIndex}:</strong>
                      {q.prompt}
                    </span>
                    <span className="font-tech font-bold text-[#FF6BB0] shrink-0 tabular-nums">
                      {q.wrongRatePercent}% sai
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#0B1724] overflow-hidden">
                    <div
                      className="h-full bg-[#FF4D9D]"
                      style={{ width: `${q.wrongRatePercent}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#96A3B8] tabular-nums">
                    {q.wrongCount}/{q.totalAnswered} lượt trả lời sai
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl bg-[#081523] border border-[#245078]/75 p-4 space-y-3">
          <h4 className="text-xs font-cyber font-bold uppercase tracking-wider text-[#F4F7FF]">
            Học sinh cần hỗ trợ / nhắc nhở ({analytics.studentsNeedingSupport.length})
          </h4>
          {analytics.studentsNeedingSupport.length === 0 ? (
            <p className="text-xs text-[#18D9A0]">
              Tuyệt vời! Tất cả học sinh đều đã hoàn thành tốt bài tập này.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {analytics.studentsNeedingSupport.map(stu => (
                <div
                  key={stu.studentId}
                  className="rounded-lg bg-[#06111D] border border-[#245078]/60 p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#F4F7FF] truncate">
                      {stu.studentName}{' '}
                      <span className="font-tech text-[11px] text-[#96A3B8]">
                        ({stu.studentCode})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#FF6BB0] mt-0.5">{stu.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickRemindStudent(stu.studentId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#16365B] text-[#F5E900] border border-[#F5E900]/35 shrink-0 cursor-pointer"
                  >
                    <BellRing className="w-3 h-3" />
                    <span>Nhắc</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ==================== TAB 5: REMINDERS ==================== */
export interface RemindersTabProps {
  bundle: AssignmentDetailBundle;
  roster: SubmissionRosterItem[];
  isSubmitting: boolean;
  onSendReminder: (
    recipientIds: string[],
    message: string,
    channel: 'in_app' | 'email_and_app'
  ) => Promise<void>;
}

export const RemindersTab: React.FC<RemindersTabProps> = ({
  bundle,
  roster,
  isSubmitting,
  onSendReminder
}) => {
  const { assignment, reminders } = bundle;
  const unsubmittedIds = useMemo(
    () => roster.filter(r => r.isUnsubmitted && !r.recentlyReminded).map(r => r.studentId),
    [roster]
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(unsubmittedIds);
  const [channel, setChannel] = useState<'in_app' | 'email_and_app'>('in_app');
  const [message, setMessage] = useState(
    `Nhắc nhở lớp ${assignment.className}: Em vui lòng hoàn thành và nộp bài "${assignment.title}" trước hạn ${formatDateTimeVN(
      assignment.dueDate
    )}.`
  );
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setSelectedIds(unsubmittedIds);
    setMessage(
      `Nhắc nhở lớp ${assignment.className}: Em vui lòng hoàn thành và nộp bài "${assignment.title}" trước hạn ${formatDateTimeVN(
        assignment.dueDate
      )}.`
    );
  }, [assignment.id]);

  const toggleStudent = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]));
  };

  const selectUnsubmitted = () => {
    setSelectedIds(roster.filter(r => r.isUnsubmitted).map(r => r.studentId));
  };

  const selectLateOrRevision = () => {
    setSelectedIds(roster.filter(r => r.isLate || r.isNeedsRevision).map(r => r.studentId));
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (selectedIds.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 học sinh nhận nhắc nhở.');
      return;
    }
    if (message.trim().length < 6) {
      setErrorMsg('Nội dung nhắc nhở phải dài tối thiểu 6 ký tự.');
      return;
    }
    await onSendReminder(selectedIds, message.trim(), channel);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <form
        onSubmit={handleSend}
        className="lg:col-span-7 rounded-xl bg-[#081523] border border-[#245078]/80 p-4 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-cyber font-bold uppercase tracking-wider text-[#F4F7FF]">
            Gửi nhắc nhở nộp bài
          </h4>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={selectUnsubmitted}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#16365B] text-[#20DDF2] border border-[#245078] cursor-pointer"
            >
              Chưa nộp ({roster.filter(r => r.isUnsubmitted).length})
            </button>
            <button
              type="button"
              onClick={selectLateOrRevision}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#102746] hover:bg-[#16365B] text-[#FF6BB0] border border-[#245078] cursor-pointer"
            >
              Muộn / Làm lại ({roster.filter(r => r.isLate || r.isNeedsRevision).length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#06111D] text-[#96A3B8] border border-[#245078] cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
        </div>

        {/* Recipient Checklist */}
        <div className="max-h-48 overflow-y-auto rounded-lg bg-[#06111D] border border-[#245078]/60 divide-y divide-[#245078]/40">
          {roster.map(item => {
            const checked = selectedIds.includes(item.studentId);
            return (
              <label
                key={item.studentId}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[#0B1724] cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleStudent(item.studentId)}
                    className="w-3.5 h-3.5 accent-[#20DDF2] shrink-0"
                  />
                  <span className="text-[#F4F7FF] font-medium truncate">{item.studentName}</span>
                  <span className="font-tech text-[10px] text-[#96A3B8]">{item.studentCode}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.recentlyReminded && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#F5E900]/15 text-[#F5E900] border border-[#F5E900]/35">
                      Vừa nhắc (&lt;30p)
                    </span>
                  )}
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      item.isUnsubmitted
                        ? 'text-[#FF6BB0] bg-[#FF4D9D]/12'
                        : item.isNeedsRevision
                        ? 'text-[#F5E900] bg-[#F5E900]/12'
                        : 'text-[#18D9A0] bg-[#18D9A0]/12'
                    }`}
                  >
                    {item.isUnsubmitted
                      ? 'Chưa nộp'
                      : item.isNeedsRevision
                      ? 'Cần làm lại'
                      : 'Đã nộp'}
                  </span>
                </div>
              </label>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="remind-channel" className="block text-[11px] font-semibold text-[#A9BCD5] mb-1">
              Kênh gửi
            </label>
            <select
              id="remind-channel"
              value={channel}
              onChange={e => setChannel(e.target.value as 'in_app' | 'email_and_app')}
              className="w-full px-3 py-2 rounded-lg text-xs bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
            >
              <option value="in_app">Thông báo trong hệ thống</option>
              <option value="email_and_app">Thông báo hệ thống + Email phụ huynh</option>
            </select>
          </div>
          <div className="flex items-end text-[11px] text-[#96A3B8] pb-2">
            Đã chọn <strong className="text-[#20DDF2] mx-1 tabular-nums">{selectedIds.length}</strong> học sinh
            (chống gửi trùng trong 30 phút)
          </div>
        </div>

        <div>
          <label htmlFor="remind-message" className="block text-[11px] font-semibold text-[#A9BCD5] mb-1">
            Nội dung tin nhắn nhắc nhở
          </label>
          <textarea
            id="remind-message"
            rows={3}
            value={message}
            onChange={e => setMessage(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-xs bg-[#06111D] text-[#F4F7FF] border border-[#245078] focus:border-[#20DDF2] outline-none"
          />
        </div>

        {errorMsg && (
          <p className="text-xs text-[#FF6BB0] bg-[#FF4D9D]/10 border border-[#FF4D9D]/35 rounded-lg px-2.5 py-1.5">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-bold bg-[#F5E900] hover:bg-[#FFF44F] text-[#06111D] cursor-pointer disabled:opacity-50"
        >
          <BellRing className="w-4 h-4" />
          <span>{isSubmitting ? 'Đang gửi nhắc nhở...' : `Gửi nhắc nhở (${selectedIds.length} HS)`}</span>
        </button>
      </form>

      {/* Reminder History */}
      <div className="lg:col-span-5 rounded-xl bg-[#081523] border border-[#245078]/80 p-4 space-y-3">
        <h4 className="text-xs font-cyber font-bold uppercase tracking-wider text-[#F4F7FF]">
          Lịch sử đã gửi ({reminders.length})
        </h4>
        {reminders.length === 0 ? (
          <p className="text-xs text-[#96A3B8]">Chưa có lượt nhắc nhở nào được gửi cho bài tập này.</p>
        ) : (
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {reminders.map(rem => (
              <div
                key={rem.id}
                className="rounded-lg bg-[#06111D] border border-[#245078]/60 p-3 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#96A3B8]">
                  <span className="font-semibold text-[#20DDF2]">{rem.sentBy}</span>
                  <span className="font-tech tabular-nums">{formatDateTimeVN(rem.sentAt)}</span>
                </div>
                <p className="text-[#F4F7FF] leading-relaxed">{rem.message}</p>
                <div className="text-[11px] text-[#A9BCD5]">
                  Gửi tới ({rem.recipientNames.length}): {rem.recipientNames.join(', ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== TAB 6: AUDIT HISTORY ==================== */
export interface HistoryTabProps {
  bundle: AssignmentDetailBundle;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({ bundle }) => {
  const [filterType, setFilterType] = useState<'all' | 'extension' | 'grade' | 'reminder' | 'lifecycle'>('all');

  const timelineItems = useMemo(() => {
    const items: {
      id: string;
      category: 'extension' | 'grade' | 'reminder' | 'lifecycle';
      timestamp: string;
      actor: string;
      title: string;
      details: string;
      beforeVal?: string;
      afterVal?: string;
    }[] = [];

    for (const evt of bundle.events) {
      let category: 'extension' | 'grade' | 'reminder' | 'lifecycle' = 'lifecycle';
      if (evt.type.startsWith('extended')) category = 'extension';
      else if (evt.type.includes('grade') || evt.type.includes('revision')) category = 'grade';
      else if (evt.type === 'reminder_sent') category = 'reminder';

      items.push({
        id: evt.id,
        category,
        timestamp: evt.createdAt,
        actor: `${evt.actorName} (${evt.actorRole})`,
        title: evt.type,
        details: evt.details,
        beforeVal: evt.beforeVal,
        afterVal: evt.afterVal
      });
    }

    for (const rev of bundle.gradeRevisions) {
      items.push({
        id: `rev-ui-${rev.id}`,
        category: 'grade',
        timestamp: rev.revisedAt,
        actor: rev.revisedBy,
        title: 'Sửa điểm đã công bố',
        details: `Học sinh ${rev.studentName} — Lý do: ${rev.reason}`,
        beforeVal: `${rev.previousScore}đ`,
        afterVal: `${rev.newScore}đ`
      });
    }

    items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return items.filter(i => filterType === 'all' || i.category === filterType);
  }, [bundle.events, bundle.gradeRevisions, filterType]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#20DDF2]" />
          <h4 className="text-xs font-cyber font-bold uppercase tracking-wider text-[#F4F7FF]">
            Nhật ký thay đổi &amp; kiểm toán ({timelineItems.length})
          </h4>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'all', label: 'Tất cả' },
            { key: 'extension', label: 'Gia hạn' },
            { key: 'grade', label: 'Chấm / Sửa điểm' },
            { key: 'reminder', label: 'Nhắc nhở' },
            { key: 'lifecycle', label: 'Trạng thái' }
          ].map(chip => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilterType(chip.key as typeof filterType)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                filterType === chip.key
                  ? 'bg-[#20DDF2] text-[#06111D]'
                  : 'bg-[#081523] text-[#A9BCD5] border border-[#245078]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {timelineItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#245078] bg-[#06111D]/60 py-10 text-center text-xs text-[#96A3B8]">
          Chưa có sự kiện nào trong mục này.
        </div>
      ) : (
        <div className="space-y-2.5">
          {timelineItems.map(item => {
            const badgeColor =
              item.category === 'extension'
                ? 'border-[#20DDF2]/40 text-[#20DDF2]'
                : item.category === 'grade'
                ? 'border-[#18D9A0]/40 text-[#18D9A0]'
                : item.category === 'reminder'
                ? 'border-[#F5E900]/40 text-[#F5E900]'
                : 'border-[#A45CFF]/40 text-[#C79BFF]';

            return (
              <div
                key={item.id}
                className="rounded-xl bg-[#081523] border border-[#245078]/70 p-3.5 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border bg-[#06111D] ${badgeColor}`}>
                      {item.category === 'extension'
                        ? 'Gia hạn'
                        : item.category === 'grade'
                        ? 'Điểm số'
                        : item.category === 'reminder'
                        ? 'Nhắc nhở'
                        : 'Vòng đời'}
                    </span>
                    <span className="font-semibold text-[#F4F7FF]">{item.actor}</span>
                  </div>
                  <span className="font-tech text-[11px] text-[#96A3B8] tabular-nums flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatDateTimeVN(item.timestamp)}
                  </span>
                </div>

                <p className="text-[#A9BCD5] leading-relaxed">{item.details}</p>

                {item.beforeVal && item.afterVal && (
                  <div className="inline-flex items-center gap-2 text-[11px] font-tech bg-[#06111D] border border-[#245078]/50 px-2.5 py-1 rounded">
                    <span className="text-[#96A3B8]">
                      {item.beforeVal.includes('T') ? formatDateTimeVN(item.beforeVal) : item.beforeVal}
                    </span>
                    <ArrowRight className="w-3 h-3 text-[#20DDF2]" />
                    <span className="text-[#18D9A0] font-bold">
                      {item.afterVal.includes('T') ? formatDateTimeVN(item.afterVal) : item.afterVal}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
