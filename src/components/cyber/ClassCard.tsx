import React from 'react';
import { MapPin, Users, ArrowRight, BookOpen, UserCheck } from 'lucide-react';
import { ClassRoom } from '../../types';
import { CyberPanel } from './CyberPanel';
import { CyberBadge, CyberBadgeColor } from './CyberBadge';
import { CyberButton } from './CyberButton';

export type ClassCardAccent = 'cyan' | 'green' | 'purple' | 'blue';

export interface ClassCardProps {
  classRoom: ClassRoom;
  accent?: ClassCardAccent;
  onOpenDetail: (classId: string) => void;
  onQuickAttendance?: (classId: string) => void;
}

export const ClassCard: React.FC<ClassCardProps> = ({
  classRoom,
  accent = 'cyan',
  onOpenDetail,
  onQuickAttendance
}) => {
  const shortName = classRoom.name.split(' - ')[0];
  const subName = classRoom.name.includes(' - ')
    ? classRoom.name.split(' - ').slice(1).join(' - ')
    : classRoom.subject;

  const accentBarMap: Record<ClassCardAccent, string> = {
    cyan: 'bg-[#00D9FF]',
    green: 'bg-[#18D9A0]',
    purple: 'bg-[#A45CFF]',
    blue: 'bg-[#367CFF]'
  };

  const badgeColorMap: Record<ClassCardAccent, CyberBadgeColor> = {
    cyan: 'cyan',
    green: 'green',
    purple: 'purple',
    blue: 'blue'
  };

  return (
    <CyberPanel surface="card" hoverable padding="md" className="flex flex-col justify-between gap-4 overflow-hidden">
      <span className={`absolute top-0 left-3 right-3 h-[2px] opacity-75 ${accentBarMap[accent]}`} />

      <div>
        {/* Top Metadata Strip */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <CyberBadge color={badgeColorMap[accent]}>Khối {classRoom.gradeLevel}</CyberBadge>
            <span className="font-tech text-[11px] text-[#A9BCD5] tabular-nums">
              {classRoom.code}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-tech text-xs font-bold text-[#18D9A0] tabular-nums">
            <Users className="w-3.5 h-3.5" />
            {classRoom.studentCount} HS
          </span>
        </div>

        {/* Class Title & Subject */}
        <h3 className="text-base font-bold text-[#F4F7FF] tracking-tight truncate">
          {shortName}
        </h3>
        <p className="text-xs text-[#A9BCD5] mt-0.5 truncate">{subName}</p>

        {/* Room, Teacher & Subject Meta */}
        <div className="mt-3 space-y-1.5 text-[11px] text-[#A9BCD5]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#00D9FF]" />
              {classRoom.room || 'Phòng học chuẩn'}
            </span>
            <span className="text-[#245078]">·</span>
            <span className="inline-flex items-center gap-1 truncate">
              <BookOpen className="w-3 h-3 text-[#A45CFF]" />
              {classRoom.subject}
            </span>
          </div>
          {classRoom.homeroomTeacherName && (
            <div className="flex items-center gap-1.5 truncate">
              <UserCheck className="w-3 h-3 text-[#18D9A0] shrink-0" />
              <span className="truncate">
                GV phụ trách:{' '}
                <strong className="text-[#F4F7FF] font-medium">
                  {classRoom.homeroomTeacherName}
                </strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Attendance Bar + Actions */}
      <div className="pt-3 border-t border-[#245078]/70 flex items-center justify-between gap-2">
        <div className="text-[11px] text-[#A9BCD5]">
          Chuyên cần:{' '}
          <strong className="font-tech text-[#18D9A0] tabular-nums">
            {classRoom.attendanceRate}%
          </strong>
        </div>
        <div className="flex items-center gap-2">
          {onQuickAttendance && (
            <CyberButton
              size="sm"
              variant="outline"
              cutCorner={false}
              onClick={e => {
                e.stopPropagation();
                onQuickAttendance(classRoom.id);
              }}
            >
              Điểm danh
            </CyberButton>
          )}
          <CyberButton
            size="sm"
            variant="primary"
            onClick={() => onOpenDetail(classRoom.id)}
            icon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            Xem chi tiết
          </CyberButton>
        </div>
      </div>
    </CyberPanel>
  );
};
