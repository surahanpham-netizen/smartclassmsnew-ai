import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Dice5,
  Users,
  Clock,
  HelpCircle,
  RotateCw
} from 'lucide-react';
import { useClass } from '../../contexts/ClassContext';
import { StorageService } from '../../services/storage';
import { LuckyWheel } from '../../components/classroom-tools/LuckyWheel';
import { RandomStudentPicker } from '../../components/classroom-tools/RandomStudentPicker';
import { GroupGenerator } from '../../components/classroom-tools/GroupGenerator';
import { ClassTimer } from '../../components/classroom-tools/ClassTimer';
import { QuickQuiz } from '../../components/classroom-tools/QuickQuiz';
import { Breadcrumb } from '../../components/common/Breadcrumb';

export const ClassroomToolsPage: React.FC = () => {
  const { classes, currentClass, setCurrentClassId } = useClass();
  const [searchParams] = useSearchParams();
  const initialTool = (searchParams.get('tool') as 'wheel' | 'picker' | 'groups' | 'timer' | 'quiz') || 'wheel';
  const [activeTool, setActiveTool] = useState<
    'wheel' | 'picker' | 'groups' | 'timer' | 'quiz'
  >(initialTool);

  useEffect(() => {
    const paramTool = searchParams.get('tool');
    if (paramTool && ['wheel', 'picker', 'groups', 'timer', 'quiz'].includes(paramTool)) {
      setActiveTool(paramTool as 'wheel' | 'picker' | 'groups' | 'timer' | 'quiz');
    }
  }, [searchParams]);

  const allStudents = StorageService.getStudents();
  const activeStudents = allStudents.filter(s =>
    currentClass ? s.classId === currentClass.id : s.classId === 'class-6a1'
  );

  const tools = [
    { id: 'wheel', label: 'Vòng quay may mắn', icon: RotateCw },
    { id: 'picker', label: 'Bốc thăm ngẫu nhiên', icon: Dice5 },
    { id: 'groups', label: 'Chia nhóm tổ', icon: Users },
    { id: 'timer', label: 'Đồng hồ đếm ngược', icon: Clock },
    { id: 'quiz', label: 'Khởi động nhanh', icon: HelpCircle }
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <Breadcrumb items={[{ label: 'Công cụ' }, { label: 'Công cụ lớp học' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F4F7FF] tracking-tight">Bộ Công Cụ Lớp Học Tương Tác</h1>
          <p className="text-xs text-[#A9BCD5] mt-1">
            Hỗ trợ tổ chức hoạt động sôi nổi, gọi tên ngẫu nhiên, chia nhóm và bấm giờ ngay trong tiết dạy
          </p>
        </div>

        {/* Current Class Context Selector */}
        <div className="flex items-center gap-2 bg-[#0D2240] px-3.5 py-2 rounded-xl border border-[#245078] self-start sm:self-auto">
          <span className="text-xs font-bold text-[#A9BCD5]">Lớp hiện tại:</span>
          <select
            value={currentClass?.id || 'class-6a1'}
            onChange={e => setCurrentClassId(e.target.value)}
            className="text-xs font-bold text-[#00D9FF] bg-transparent outline-none cursor-pointer"
          >
            {classes.map(c => (
              <option key={c.id} value={c.id} className="bg-[#081A35] text-[#F4F7FF]">
                {c.name.split(' - ')[0]} ({c.studentCount} học sinh)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tool Selector Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tools.map(tool => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              onClick={() => setActiveTool(tool.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-extrabold shadow-[0_0_15px_rgba(0,217,255,0.28)]'
                  : 'bg-[#0D2240] hover:bg-[#16365B] text-[#A9BCD5] hover:text-[#F4F7FF] border border-[#245078] font-semibold'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-[#06152E]' : 'text-[#00D9FF]'}`} />
              <span>{tool.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tool Workspace Container */}
      <div className="max-w-4xl mx-auto">
        {activeTool === 'wheel' && <LuckyWheel students={activeStudents} />}
        {activeTool === 'picker' && <RandomStudentPicker students={activeStudents} />}
        {activeTool === 'groups' && <GroupGenerator students={activeStudents} />}
        {activeTool === 'timer' && <ClassTimer />}
        {activeTool === 'quiz' && <QuickQuiz />}
      </div>
    </div>
  );
};
