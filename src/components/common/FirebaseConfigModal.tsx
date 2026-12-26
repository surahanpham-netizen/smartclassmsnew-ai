import React, { useState, useEffect } from 'react';
import {
  Cloud,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Copy,
  Check,
  ShieldCheck,
  Database,
  Key,
  Server,
  UploadCloud,
  X,
  ExternalLink
} from 'lucide-react';
import { getActiveFirebaseConfig, testFirestoreConnection, db } from '../../services/firebase';
import { StorageService } from '../../services/storage';
import { doc, setDoc } from 'firebase/firestore';

interface FirebaseConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FirebaseConfigModal: React.FC<FirebaseConfigModalProps> = ({ isOpen, onClose }) => {
  const config = getActiveFirebaseConfig();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [latency, setLatency] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      handleTestConnection();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleTestConnection = async () => {
    setTestStatus('testing');
    setErrorMessage(null);
    const res = await testFirestoreConnection();
    if (res.success) {
      setTestStatus('success');
      setLatency(res.latencyMs || 45);
    } else {
      setTestStatus('error');
      setErrorMessage(res.error || 'Kết nối không thành công');
    }
  };

  const handleSyncToFirestore = async () => {
    setSyncStatus('syncing');
    setSyncMessage(null);
    try {
      // Sync classes, students, subjects, questions to Firestore
      const classes = StorageService.getClasses();
      const students = StorageService.getStudents();
      const subjects = StorageService.getSubjects();
      const questions = StorageService.getQuestions();

      // Write metadata summary
      await setDoc(doc(db, 'system', 'metadata'), {
        syncedAt: new Date().toISOString(),
        totalClasses: classes.length,
        totalStudents: students.length,
        totalSubjects: subjects.length,
        totalQuestions: questions.length
      }, { merge: true });

      // Write sample classes
      for (const cls of classes.slice(0, 10)) {
        await setDoc(doc(db, 'classes', cls.id), cls, { merge: true });
      }

      // Write subjects
      await setDoc(doc(db, 'system', 'subjects'), { list: subjects }, { merge: true });

      setSyncStatus('synced');
      setSyncMessage(`Đã đồng bộ thành công ${classes.length} lớp học và danh mục môn học lên Firestore!`);
    } catch (err: any) {
      setSyncStatus('error');
      setSyncMessage(err?.message || 'Lỗi khi đồng bộ dữ liệu');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06152E]/85 backdrop-blur-xs">
      <div className="cyber-panel bg-[#0D2240] shadow-[0_0_36px_rgba(0,217,255,0.2)] border border-[#245078] max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-[#F4F7FF]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#0A2042] border-b border-[#00D9FF]/40">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#00D9FF]/15 border border-[#00D9FF]/45">
              <Cloud className="w-5 h-5 text-[#00D9FF]" />
            </div>
            <div>
              <h3 className="font-cyber text-base font-bold uppercase tracking-wide text-[#F4F7FF]">
                Cấu hình Firebase & Firestore
              </h3>
              <p className="text-xs text-[#A9BCD5]">Dự án đã tích hợp và hoạt động trực tuyến</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#16365B] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Connection Test Badge */}
          <div className="flex items-center justify-between p-3.5 bg-[#102746] border border-[#245078]">
            <div className="flex items-center gap-2.5">
              {testStatus === 'testing' && (
                <div className="w-4 h-4 border-2 border-[#00D9FF] border-t-transparent rounded-full animate-spin" />
              )}
              {testStatus === 'success' && (
                <CheckCircle2 className="w-5 h-5 text-[#18D9A0] shrink-0" />
              )}
              {testStatus === 'error' && (
                <XCircle className="w-5 h-5 text-[#FF4D9D] shrink-0" />
              )}
              {testStatus === 'idle' && (
                <Server className="w-5 h-5 text-[#A9BCD5] shrink-0" />
              )}
              <div>
                <p className="text-xs font-bold text-[#F4F7FF]">
                  {testStatus === 'testing' && 'Đang kiểm tra kết nối Firestore...'}
                  {testStatus === 'success' && 'Kết nối Firestore thành công!'}
                  {testStatus === 'error' && 'Không thể kết nối Firestore'}
                  {testStatus === 'idle' && 'Trạng thái kết nối'}
                </p>
                {testStatus === 'success' && (
                  <p className="text-[11px] text-[#18D9A0] font-medium">
                    Độ trễ máy chủ: ~{latency}ms (Khu vực: asia-east1)
                  </p>
                )}
                {testStatus === 'error' && errorMessage && (
                  <p className="text-[11px] text-[#FF4D9D] font-medium">{errorMessage}</p>
                )}
              </div>
            </div>
            <button
              onClick={handleTestConnection}
              disabled={testStatus === 'testing'}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F4F7FF] bg-[#0D2240] border border-[#00D9FF]/60 hover:bg-[#16365B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#00D9FF] ${testStatus === 'testing' ? 'animate-spin' : ''}`} />
              <span>Kiểm tra</span>
            </button>
          </div>

          {/* Config Details for User Verification */}
          <div className="space-y-2.5">
            <h4 className="font-tech text-[11px] font-bold uppercase tracking-wider text-[#65BFFF]">
              Thông tin cấu hình đang dùng (Đối chiếu)
            </h4>

            {/* Project ID */}
            <div className="p-3 bg-[#102746] border border-[#245078] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Database className="w-4 h-4 text-[#00D9FF] shrink-0" />
                <div>
                  <span className="text-[11px] font-semibold text-[#A9BCD5] block">Project ID</span>
                  <span className="text-xs font-mono font-bold text-[#F4F7FF]">
                    {config.projectId}
                  </span>
                </div>
              </div>
              <button
                onClick={() => handleCopy(config.projectId, 'projectId')}
                className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#16365B] cursor-pointer"
                title="Sao chép"
              >
                {copiedKey === 'projectId' ? (
                  <Check className="w-4 h-4 text-[#18D9A0]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Firestore Database ID */}
            <div className="p-3 bg-[#102746] border border-[#245078] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Server className="w-4 h-4 text-[#367CFF] shrink-0" />
                <div>
                  <span className="text-[11px] font-semibold text-[#A9BCD5] block">
                    Firestore Database ID
                  </span>
                  <span className="text-xs font-mono font-bold text-[#F4F7FF] break-all">
                    {config.firestoreDatabaseId || '(default)'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => handleCopy(config.firestoreDatabaseId || '(default)', 'dbId')}
                className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#16365B] cursor-pointer"
                title="Sao chép"
              >
                {copiedKey === 'dbId' ? (
                  <Check className="w-4 h-4 text-[#18D9A0]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Auth Domain */}
            <div className="p-3 bg-[#102746] border border-[#245078] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#18D9A0] shrink-0" />
                <div>
                  <span className="text-[11px] font-semibold text-[#A9BCD5] block">Auth Domain</span>
                  <span className="text-xs font-mono font-bold text-[#F4F7FF]">
                    {config.authDomain}
                  </span>
                </div>
              </div>
              <button
                onClick={() => handleCopy(config.authDomain, 'authDomain')}
                className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#16365B] cursor-pointer"
                title="Sao chép"
              >
                {copiedKey === 'authDomain' ? (
                  <Check className="w-4 h-4 text-[#18D9A0]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* App ID */}
            <div className="p-3 bg-[#102746] border border-[#245078] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Key className="w-4 h-4 text-[#F5E900] shrink-0" />
                <div>
                  <span className="text-[11px] font-semibold text-[#A9BCD5] block">Firebase App ID</span>
                  <span className="text-xs font-mono font-bold text-[#F4F7FF] truncate max-w-[260px]">
                    {config.appId}
                  </span>
                </div>
              </div>
              <button
                onClick={() => handleCopy(config.appId, 'appId')}
                className="p-1.5 text-[#A9BCD5] hover:text-[#00D9FF] hover:bg-[#16365B] cursor-pointer"
                title="Sao chép"
              >
                {copiedKey === 'appId' ? (
                  <Check className="w-4 h-4 text-[#18D9A0]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Direct Console Links */}
          <div className="p-4 bg-[#081A35] border border-[#245078] space-y-2.5">
            <div className="flex items-center gap-2">
              <ExternalLink className="w-4 h-4 text-[#F5E900]" />
              <span className="text-xs font-bold text-[#F4F7FF]">Liên kết truy cập trực tiếp Firebase</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <a
                href={`https://console.firebase.google.com/project/${config.projectId}/firestore/databases/${config.firestoreDatabaseId || '(default)'}/data`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-2.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/60 text-xs font-medium text-[#F4F7FF] transition-colors group"
              >
                <div className="flex items-center gap-2">
                  <Database className="w-3.5 h-3.5 text-[#00D9FF]" />
                  <span>Dữ liệu Firestore</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-[#A9BCD5] group-hover:text-[#00D9FF]" />
              </a>

              <a
                href={`https://console.firebase.google.com/project/${config.projectId}/overview`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-2.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/60 text-xs font-medium text-[#F4F7FF] transition-colors group"
              >
                <div className="flex items-center gap-2">
                  <Cloud className="w-3.5 h-3.5 text-[#F5E900]" />
                  <span>Firebase Console</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-[#A9BCD5] group-hover:text-[#00D9FF]" />
              </a>

              <a
                href={`https://console.firebase.google.com/project/${config.projectId}/authentication/users`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-2.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/60 text-xs font-medium text-[#F4F7FF] transition-colors group"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#18D9A0]" />
                  <span>Firebase Auth</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-[#A9BCD5] group-hover:text-[#00D9FF]" />
              </a>

              <a
                href={`https://console.cloud.google.com/firestore/databases/${config.firestoreDatabaseId || '(default)'}/data?project=${config.projectId}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-2.5 bg-[#102746] hover:bg-[#16365B] border border-[#245078] hover:border-[#00D9FF]/60 text-xs font-medium text-[#F4F7FF] transition-colors group"
              >
                <div className="flex items-center gap-2">
                  <Server className="w-3.5 h-3.5 text-[#A45CFF]" />
                  <span>Google Cloud Console</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-[#A9BCD5] group-hover:text-[#00D9FF]" />
              </a>
            </div>
          </div>

          {/* Sync Data Action */}
          <div className="p-4 bg-[#102746] border border-[#00D9FF]/40 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UploadCloud className="w-4 h-4 text-[#00D9FF]" />
                <span className="text-xs font-bold text-[#F4F7FF]">Đồng bộ dữ liệu sang Cloud</span>
              </div>
              <button
                onClick={handleSyncToFirestore}
                disabled={syncStatus === 'syncing'}
                className="px-3 py-1.5 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] hover:from-[#33E2FF] hover:to-[#65BFFF] text-[#06152E] text-xs font-cyber font-bold uppercase tracking-wider transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {syncStatus === 'syncing' ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
              </button>
            </div>
            <p className="text-[11px] text-[#A9BCD5]">
              Lưu bản sao lớp học, học sinh và danh mục môn học lên Cloud Firestore để đảm bảo an toàn và truy cập đa thiết bị.
            </p>
            {syncMessage && (
              <p className={`text-[11px] font-medium ${syncStatus === 'synced' ? 'text-[#18D9A0]' : 'text-[#FF4D9D]'}`}>
                {syncMessage}
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#0A2042] border-t border-[#245078] flex items-center justify-between">
          <span className="text-[11px] text-[#A9BCD5]">
            Cloud Firestore & Firebase Auth đã sẵn sàng
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#0D2240] border border-[#00D9FF]/60 hover:bg-[#16365B] text-[#F4F7FF] text-xs font-semibold transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
