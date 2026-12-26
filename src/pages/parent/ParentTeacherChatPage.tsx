import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { ParentChatMessage } from '../../types';
import { Breadcrumb, CyberPanel, CyberButton } from '../../components/cyber';

export const ParentTeacherChatPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { success } = useToast();

  const [messages, setMessages] = useState<ParentChatMessage[]>(() =>
    StorageService.getParentMessages()
  );
  const [inputText, setInputText] = useState('');

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const newMsg: ParentChatMessage = {
      id: `msg-${Date.now()}`,
      parentId: currentUser?.id || 'usr-parent-1',
      parentName: currentUser?.name || 'Ông Nguyễn Văn Hùng',
      teacherId: 'usr-teacher-1',
      teacherName: 'Cô Trần Thị Mai Phương',
      studentId: 'stu-01',
      studentName: 'Nguyễn Văn An',
      sender: 'parent',
      message: inputText,
      timestamp: new Date().toISOString(),
      read: false
    };

    const next = [...messages, newMsg];
    setMessages(next);
    StorageService.setParentMessages(next);
    setInputText('');
    success('Đã gửi tin nhắn đến cô giáo');
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <Breadcrumb items={[{ label: 'Phụ huynh' }, { label: 'Trao đổi với giáo viên' }]} />

      <div>
        <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">Trao Đổi Với Giáo Viên</h1>
        <p className="text-xs text-[#A9BCD5] mt-1">
          Kênh liên lạc trực tiếp giữa phụ huynh và Giáo viên chủ nhiệm (Cô Trần Thị Mai Phương)
        </p>
      </div>

      <CyberPanel surface="panel" padding="none" className="flex flex-col h-[520px] overflow-hidden">
        {/* Chat Header */}
        <div className="p-4 border-b border-[#245078] flex items-center gap-3 bg-[#0D2240]">
          <img
            src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=100&q=80"
            alt="Teacher"
            className="w-10 h-10 object-cover border border-[#00D9FF]/50"
          />
          <div>
            <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm">Cô Trần Thị Mai Phương</h3>
            <span className="text-[11px] text-[#18D9A0] font-medium">● Giáo viên chủ nhiệm 6A1</span>
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 p-5 overflow-y-auto space-y-3 bg-[#081A35]">
          {messages.map(msg => {
            const isMe = msg.sender === 'parent';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-md p-3.5 text-xs leading-relaxed border ${
                    isMe
                      ? 'bg-gradient-to-r from-[#00D9FF]/25 to-[#367CFF]/25 border-[#00D9FF]/50 text-[#F4F7FF]'
                      : 'bg-[#102746] border-[#245078] text-[#F4F7FF]'
                  }`}
                >
                  <p>{msg.message}</p>
                </div>
                <span className="text-[10px] text-[#A9BCD5] font-mono mt-1 px-1">
                  {msg.timestamp.split('T')[1]?.substring(0, 5) || '10:00'} · {isMe ? 'Tôi' : msg.teacherName}
                </span>
              </div>
            );
          })}
        </div>

        {/* Message Input Box */}
        <form onSubmit={handleSendMessage} className="p-3 border-t border-[#245078] flex items-center gap-2 bg-[#0D2240]">
          <input
            type="text"
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            placeholder="Nhập nội dung trao đổi với giáo viên..."
            className="flex-1 text-xs bg-[#081A35] text-[#F4F7FF] placeholder-[#A9BCD5]/50 border border-[#245078] focus:border-[#00D9FF] px-4 py-2.5 outline-none"
          />
          <CyberButton type="submit" variant="primary" size="md" icon={<Send className="w-4 h-4" />}>
            Gửi
          </CyberButton>
        </form>
      </CyberPanel>
    </div>
  );
};
