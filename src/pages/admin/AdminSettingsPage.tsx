import React, { useEffect, useState } from 'react';
import {
  Database,
  RefreshCw,
  Download,
  Shield,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Wifi,
  Clock,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import {
  AiService,
  GeminiConnectionTestResponse,
  GeminiStatusResponse,
} from '../../services/aiService';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Breadcrumb, CyberPanel, CyberButton } from '../../components/cyber';

export const AdminSettingsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { success, error: toastError } = useToast();
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);

  // Gemini AI diagnostic state
  const [geminiStatus, setGeminiStatus] = useState<GeminiStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [isTestingGemini, setIsTestingGemini] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<GeminiConnectionTestResponse | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    AiService.getStatus()
      .then((res) => {
        if (active) setGeminiStatus(res);
      })
      .catch(() => {
        if (active) setGeminiStatus(null);
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleTestGeminiConnection = async () => {
    setIsTestingGemini(true);
    setTestError(null);
    try {
      const result = await AiService.testConnection(currentUser);
      setTestResult(result);
      setGeminiStatus((prev) => ({
        configured: result.configured,
        model: result.model,
        modelSource: result.modelSource,
        explicitModel: prev?.explicitModel ?? null,
        defaultModel: prev?.defaultModel ?? result.model,
      }));
      if (result.ok) {
        success(`Kết nối Gemini AI thành công (${result.model}, ${result.latencyMs}ms).`);
      } else {
        toastError(result.error || 'Kết nối Gemini AI thất bại.');
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể thực hiện kiểm tra kết nối Gemini API.';
      setTestError(msg);
      toastError(msg);
    } finally {
      setIsTestingGemini(false);
    }
  };

  const handleBackup = () => {
    const data: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sc_')) {
        try {
          data[key] = JSON.parse(localStorage.getItem(key) || '');
        } catch {
          data[key] = localStorage.getItem(key);
        }
      }
    }

    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SmartClass_Backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    StorageService.addAuditLog({
      userName: currentUser?.name || 'Quản trị viên',
      userRole: 'ADMIN',
      action: 'Sao lưu dữ liệu hệ thống',
      entity: 'DatabaseBackup',
      entityId: `bk-${Date.now()}`,
      details: 'Đã xuất file JSON sao lưu toàn bộ cơ sở dữ liệu',
    });

    success('Đã tải xuống file sao lưu hệ thống thành công');
  };

  const activeModel = testResult?.model || geminiStatus?.model || '—';
  const keyConfigured = testResult ? testResult.configured : geminiStatus?.configured;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <Breadcrumb items={[{ label: 'Quản trị hệ thống' }, { label: 'Cấu hình & Sao lưu' }]} />

      <div>
        <h1 className="text-2xl font-cyber font-bold text-[#F4F7FF] tracking-tight">
          Cấu Hình &amp; Sao Lưu Hệ Thống
        </h1>
        <p className="text-xs text-[#A9BCD5] mt-1">
          Quản lý cơ sở dữ liệu, kiểm tra kết nối Gemini AI và tạo bản snapshot dự phòng
        </p>
      </div>

      {/* Gemini AI Real Connection Check Panel */}
      <CyberPanel surface="panel" padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#245078] pb-4">
          <div>
            <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#00D9FF]" />
              <span>Kiểm Tra Kết Nối Gemini AI (Server-Side)</span>
            </h3>
            <p className="text-xs text-[#A9BCD5] mt-1 leading-relaxed">
              Thực hiện kiểm tra trực tiếp bằng Gemini Models API và một yêu cầu văn bản ngắn để xác minh quyền truy cập khóa GEMINI_API_KEY trong Settings &gt; Secrets (không hiển thị giá trị khóa).
            </p>
          </div>

          <CyberButton
            variant="primary"
            size="md"
            icon={<Wifi className={`w-4 h-4 ${isTestingGemini ? 'animate-pulse' : ''}`} />}
            className="shrink-0"
            disabled={isTestingGemini}
            onClick={handleTestGeminiConnection}
          >
            {isTestingGemini ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}
          </CyberButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 bg-[#081A35] border border-[#245078] space-y-1">
            <span className="text-[11px] text-[#A9BCD5] block">Cấu hình GEMINI_API_KEY</span>
            {statusLoading ? (
              <span className="text-[#A9BCD5] font-semibold">Đang kiểm tra...</span>
            ) : keyConfigured ? (
              <span className="text-[#18D9A0] font-bold inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Đã thiết lập trên máy chủ
              </span>
            ) : (
              <span className="text-[#FF4D9D] font-bold inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Chưa cấu hình
              </span>
            )}
          </div>

          <div className="p-3 bg-[#081A35] border border-[#245078] space-y-1">
            <span className="text-[11px] text-[#A9BCD5] block">Trạng thái kết nối</span>
            {!testResult && !testError ? (
              <span className="text-[#A9BCD5] font-semibold">Chưa chạy kiểm tra</span>
            ) : testResult?.ok ? (
              <span className="text-[#18D9A0] font-bold inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Hoạt động bình thường
              </span>
            ) : (
              <span className="text-[#FF4D9D] font-bold inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Kết nối thất bại
              </span>
            )}
          </div>

          <div className="p-3 bg-[#081A35] border border-[#245078] space-y-1">
            <span className="text-[11px] text-[#A9BCD5] block">Model đang sử dụng</span>
            <span className="font-mono font-bold text-[#00D9FF] block truncate" title={activeModel}>
              {activeModel}
            </span>
          </div>
        </div>

        {geminiStatus?.invalidModelEnvIgnored && (
          <div className="p-3 bg-[#F5E900]/10 border border-[#F5E900]/45 text-[11px] text-[#F4F7FF] flex items-start gap-2 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-[#F5E900] shrink-0 mt-0.5" />
            <span>
              Biến <strong className="font-mono text-[#F5E900]">GEMINI_MODEL</strong> trong{' '}
              <strong>Settings &gt; Secrets</strong> đang chứa giá trị không phải tên model hợp lệ
              (có thể bị dán nhầm API key/token). Hệ thống đã tự động ẩn giá trị đó và tạm dùng model{' '}
              <strong className="font-mono text-[#00D9FF]">{activeModel}</strong>. Vui lòng để trống{' '}
              <strong className="font-mono">GEMINI_MODEL</strong> hoặc nhập tên model như{' '}
              <strong className="font-mono">gemini-helium</strong>, và đặt API key vào{' '}
              <strong className="font-mono">GEMINI_API_KEY</strong>.
            </span>
          </div>
        )}

        {(testResult || testError) && (
          <div
            className={`p-3.5 border text-xs space-y-2 ${
              testResult?.ok
                ? 'bg-[#18D9A0]/10 border-[#18D9A0]/45 text-[#F4F7FF]'
                : 'bg-[#FF4D9D]/10 border-[#FF4D9D]/45 text-[#F4F7FF]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                {testResult?.ok
                  ? 'Kết quả yêu cầu thử nghiệm: Thành công'
                  : `Kết quả yêu cầu thử nghiệm: Thất bại${
                      testResult?.errorCode ? ` (${testResult.errorCode})` : ''
                    }${testResult?.errorStatus ? ` • HTTP ${testResult.errorStatus}` : ''}`}
              </span>
              {testResult && (
                <span className="text-[11px] text-[#A9BCD5] font-mono inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {testResult.latencyMs}ms
                </span>
              )}
            </div>

            {testResult?.ok && testResult.responsePreview && (
              <p className="text-[11px] text-[#A9BCD5]">
                Phản hồi thử nghiệm:{' '}
                <strong className="text-[#18D9A0] font-mono">"{testResult.responsePreview}"</strong>
              </p>
            )}

            {(testResult?.error || testError) && (
              <p className="text-[11px] text-[#FF7AB8] leading-relaxed">
                {testResult?.error || testError}
              </p>
            )}

            {testResult?.availableFreeModels && testResult.availableFreeModels.length > 0 && (
              <div className="pt-1 border-t border-[#245078]/60">
                <span className="text-[11px] text-[#A9BCD5] block mb-1">
                  Model văn bản khả dụng từ Models API:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {testResult.availableFreeModels.map((m) => (
                    <span
                      key={m}
                      className={`px-2 py-0.5 text-[10px] font-mono border ${
                        m === testResult.model
                          ? 'bg-[#00D9FF]/20 border-[#00D9FF] text-[#00D9FF] font-bold'
                          : 'bg-[#081A35] border-[#245078] text-[#A9BCD5]'
                      }`}
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CyberPanel>

      <CyberPanel surface="panel" padding="lg" className="space-y-6">
        {/* Backup Card */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#245078] pb-5">
          <div>
            <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm flex items-center gap-2">
              <Database className="w-4 h-4 text-[#00D9FF]" />
              <span>Sao Lưu Dữ Liệu Toàn Trường (Export JSON Snapshot)</span>
            </h3>
            <p className="text-xs text-[#A9BCD5] mt-1.5 leading-relaxed">
              Tải về toàn bộ danh sách lớp học, hồ sơ học sinh, sổ điểm, nhật ký điểm danh và các bài tập đã giao để lưu trữ ngoại tuyến.
            </p>
          </div>

          <CyberButton
            variant="primary"
            size="md"
            icon={<Download className="w-4 h-4" />}
            className="shrink-0"
            onClick={handleBackup}
          >
            Tải Bản Sao Lưu
          </CyberButton>
        </div>

        {/* Security / System params */}
        <div className="space-y-3 border-b border-[#245078] pb-5 text-xs">
          <h3 className="font-cyber font-bold text-[#F4F7FF] text-sm flex items-center gap-2 mb-2">
            <Shield className="w-4 h-4 text-[#18D9A0]" />
            <span>Thông Số An Toàn &amp; Bảo Mật</span>
          </h3>

          <div className="flex items-center justify-between p-3.5 bg-[#081A35] border border-[#245078] gap-3">
            <div>
              <span className="font-bold text-[#F4F7FF] block">Kiểm soát truy cập theo vai trò (RBAC)</span>
              <span className="text-[#A9BCD5] text-[11px]">
                Bảo đảm học sinh không xem điểm bạn khác; phụ huynh chỉ xem con mình
              </span>
            </div>
            <span className="px-2.5 py-0.5 text-[10px] font-bold bg-[#18D9A0]/15 border border-[#18D9A0]/40 text-[#18D9A0] shrink-0">
              Đang kích hoạt
            </span>
          </div>

          <div className="flex items-center justify-between p-3.5 bg-[#081A35] border border-[#245078] gap-3">
            <div>
              <span className="font-bold text-[#F4F7FF] block">Ghi vết kiểm toán (Audit Logging)</span>
              <span className="text-[#A9BCD5] text-[11px]">
                Lưu lại mọi lượt sửa điểm và thay đổi sổ điểm danh
              </span>
            </div>
            <span className="px-2.5 py-0.5 text-[10px] font-bold bg-[#18D9A0]/15 border border-[#18D9A0]/40 text-[#18D9A0] shrink-0">
              Bật tự động
            </span>
          </div>
        </div>

        {/* Factory Reset */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h3 className="font-cyber font-bold text-[#FF4D9D] text-sm flex items-center gap-2">
              <RefreshCw className="w-4 h-4" />
              <span>Khôi Phục Dữ Liệu Mẫu Ban Đầu</span>
            </h3>
            <p className="text-xs text-[#A9BCD5] mt-1.5 leading-relaxed">
              Xóa các bản ghi thêm mới trong phiên làm việc hiện tại và thiết lập lại dữ liệu mẫu chuẩn của Trường THCS Lê Quý Đôn.
            </p>
          </div>

          <CyberButton
            variant="magenta"
            size="md"
            className="shrink-0"
            onClick={() => setIsResetDialogOpen(true)}
          >
            Đặt Lại Dữ Liệu
          </CyberButton>
        </div>
      </CyberPanel>

      <ConfirmDialog
        isOpen={isResetDialogOpen}
        onClose={() => setIsResetDialogOpen(false)}
        onConfirm={() => StorageService.resetAll()}
        title="Khôi Phục Dữ Liệu Mẫu"
        message="CẢNH BÁO: Thao tác này sẽ đặt lại toàn bộ dữ liệu trên trình duyệt về trạng thái mẫu ban đầu. Bạn có muốn tiếp tục?"
        confirmText="Đặt lại dữ liệu"
        isDestructive={true}
      />
    </div>
  );
};
