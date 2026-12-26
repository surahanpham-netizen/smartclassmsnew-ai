import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../services/storage';
import { AssignmentApi, AssignmentDetailBundle } from '../../services/assignmentApi';
import { Breadcrumb, CyberPanel } from '../../components/cyber';
import { formatDateTimeVN } from '../../components/teacher/assignments/assignmentHelpers';

export const ParentAssignmentsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const linkedIds = currentUser?.linkedStudentIds || ['stu-01', 'stu-09'];
  const allStudents = StorageService.getStudents();
  const children = allStudents.filter(s => linkedIds.includes(s.id));

  const [selectedChildId, setSelectedChildId] = useState<string>(children[0]?.id || 'stu-01');
  const activeChild = children.find(c => c.id === selectedChildId) || children[0];

  const [bundles, setBundles] = useState<AssignmentDetailBundle[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadParentView = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      const listRes = await AssignmentApi.listAssignments(currentUser, {
        classId: activeChild?.classId || 'all',
        pageSize: 50
      });
      const visible = listRes.items.filter(
        i =>
          i.effectiveStatus !== 'draft' &&
          i.effectiveStatus !== 'scheduled' &&
          i.effectiveStatus !== 'archived'
      );
      const details = await Promise.all(
        visible.map(i => AssignmentApi.getDetail(currentUser, i.assignment.id))
      );
      setBundles(details);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, activeChild?.classId]);

  useEffect(() => {
    loadParentView();
  }, [loadParentView]);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <Breadcrumb items={[{ label: 'Phụ huynh' }, { label: 'Bài tập về nhà của con' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
            Bài Tập Về Nhà Của Con
          </h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Theo dõi các bài tập thầy cô đã giao, trạng thái nộp bài và điểm số đã công bố của con
          </p>
        </div>

        {/* Child Selector */}
        <div className="flex items-center gap-2 flex-wrap">
          {children.map(c => (
            <button
              key={c.id}
              onClick={() => setSelectedChildId(c.id)}
              className={`px-3 py-1.5 text-xs font-bold transition-all border cursor-pointer ${
                selectedChildId === c.id
                  ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] border-transparent shadow-[0_0_12px_rgba(0,217,255,0.3)]'
                  : 'bg-[#081A35] border-[#245078] text-[#A9BCD5] hover:bg-[#16365B]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map(n => (
            <div key={n} className="h-32 rounded-xl bg-[#0B1724] border border-[#245078]/60 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {bundles.map(bundle => {
            const asg = bundle.assignment;
            const childSubs = bundle.submissions.filter(s => s.studentId === activeChild?.id);
            const sub = childSubs.find(s => s.isEffective) || childSubs[0];
            const isPublishedGrade =
              sub && sub.status === 'graded' && sub.gradePublished !== false && sub.score !== undefined;

            return (
              <CyberPanel key={asg.id} surface="panel" padding="lg" className="space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-[10px] font-bold text-[#00D9FF] bg-[#00D9FF]/15 border border-[#00D9FF]/40 px-2 py-0.5 uppercase">
                        {asg.subject}
                      </span>
                      <span className="text-xs text-[#A9BCD5] font-mono">
                        Hạn nộp: {formatDateTimeVN(asg.dueDate)}
                      </span>
                    </div>
                    <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">{asg.title}</h3>
                  </div>

                  {isPublishedGrade ? (
                    <span className="px-3 py-1 bg-[#18D9A0]/15 text-[#18D9A0] font-bold text-xs border border-[#18D9A0]/40 tabular-nums">
                      ✓ Đã công bố: {sub.score}/{asg.maxScore} điểm
                    </span>
                  ) : sub ? (
                    <span className="px-3 py-1 bg-[#367CFF]/15 text-[#65BFFF] font-bold text-xs border border-[#367CFF]/40">
                      Con đã nộp bài (Chờ công bố điểm)
                    </span>
                  ) : (
                    <span className="px-3 py-1 bg-[#F5E900]/15 text-[#F5E900] font-bold text-xs border border-[#F5E900]/40">
                      Chưa nộp bài
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#A9BCD5] bg-[#081A35] p-3 border border-[#245078] leading-relaxed">
                  {asg.description}
                </p>

                {isPublishedGrade && sub.feedback && (
                  <div className="p-3 bg-[#18D9A0]/10 border border-[#18D9A0]/40 text-xs text-[#F4F7FF]">
                    <span className="font-bold text-[#18D9A0] block mb-0.5">Nhận xét của giáo viên:</span>
                    <p className="italic text-[#A9BCD5]">{sub.feedback}</p>
                  </div>
                )}
              </CyberPanel>
            );
          })}
        </div>
      )}
    </div>
  );
};
