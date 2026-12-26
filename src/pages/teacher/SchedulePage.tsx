import React, { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  Edit3,
  Trash2,
  Undo2,
  Redo2,
  FileSpreadsheet,
  Download,
  Save,
  Plus,
  X,
  Users,
  User,
  Building2,
  AlertCircle,
  Home,
  Check,
  Clock,
  Sparkles,
  ChevronDown
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';

// Day labels definition (from 2 to 8, where 8 is Chủ Nhật)
const DAY_LABELS: Record<number, string> = {
  2: 'Thứ 2',
  3: 'Thứ 3',
  4: 'Thứ 4',
  5: 'Thứ 5',
  6: 'Thứ 6',
  7: 'Thứ 7',
  8: 'Chủ Nhật'
};

interface ScheduleCell {
  id: string;
  text: string; // Multiline text
}

interface ScheduleRow {
  id: string;
  periodNum: number;
  time: string; // e.g. "07:00 - 07:45"
  cells: Record<string, ScheduleCell>; // key is column key (e.g. "col-0", "col-1")
}

interface ScheduleState {
  columns: { key: string; dayIndex: number }[]; // Ordered columns
  rows: ScheduleRow[]; // Ordered rows
}

// Generate default initial time for period index (45 mins per period starting at 07:00)
const getDefaultPeriodTime = (index: number): string => {
  const startMinutes = 7 * 60 + index * 45;
  const endMinutes = startMinutes + 45;

  const formatTime = (totalMins: number) => {
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  return `${formatTime(startMinutes)} - ${formatTime(endMinutes)}`;
};

// Seed schedule state with 5 columns (Thứ 2 -> Thứ 6) and 5 rows (Tiết 1 -> Tiết 5), all empty (-trống-)
const createDefaultSchedule = (): ScheduleState => {
  const columns = [
    { key: 'col-0', dayIndex: 2 },
    { key: 'col-1', dayIndex: 3 },
    { key: 'col-2', dayIndex: 4 },
    { key: 'col-3', dayIndex: 5 },
    { key: 'col-4', dayIndex: 6 }
  ];

  const rows: ScheduleRow[] = [];
  for (let i = 1; i <= 5; i++) {
    const cells: Record<string, ScheduleCell> = {};
    columns.forEach(col => {
      cells[col.key] = {
        id: `cell-${i}-${col.key}`,
        text: ''
      };
    });

    rows.push({
      id: `row-${i}`,
      periodNum: i,
      time: getDefaultPeriodTime(i - 1),
      cells
    });
  }

  return { columns, rows };
};

export const SchedulePage: React.FC = () => {
  const { success, warning, info } = useToast();

  // 1. Phân loại: 3 LOẠI THỜI KHÓA BIỂU (Lịch lớp học, Lịch giáo viên, Lịch phòng học)
  const [scheduleType, setScheduleType] = useState<'class' | 'teacher' | 'room'>('class');

  // Options for each category
  const classOptions = ['Lớp 6A1', 'Lớp 6A2', 'Lớp 7A1', 'Lớp 7A2', 'Lớp 7A3', 'Lớp 8A1', 'Lớp 9A1'];
  const teacherOptions = [
    'Cô Trần Thị Mai Phương (Toán)',
    'Thầy Nguyễn Văn Nam (Văn)',
    'Cô Lê Thị Hương (Tiếng Anh)',
    'Thầy Phạm Minh Tuấn (KHTN)',
    'Thầy Vũ Hoàng Đông (Vật Lý)'
  ];
  const roomOptions = [
    'Phòng 101 (Phòng học chuẩn)',
    'Phòng 102 (Phòng học chuẩn)',
    'Phòng 201 (Tin học - Máy tính)',
    'Phòng 202 (KHTN - Thực hành)',
    'Phòng 301 (Tiếng Anh - Lab)',
    'Nhà Đa Năng (Thể chất)'
  ];

  const [selectedClass, setSelectedClass] = useState('Lớp 7A3');
  const [selectedTeacher, setSelectedTeacher] = useState('Cô Trần Thị Mai Phương (Toán)');
  const [selectedRoom, setSelectedRoom] = useState('Phòng 101 (Phòng học chuẩn)');

  const currentTargetName =
    scheduleType === 'class'
      ? selectedClass
      : scheduleType === 'teacher'
      ? selectedTeacher
      : selectedRoom;

  const storageKey = `sc_timetable_v3_${scheduleType}_${currentTargetName}`;

  // 2. Schedule Grid Data
  const [scheduleData, setScheduleData] = useState<ScheduleState>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return createDefaultSchedule();
  });

  // Saved snapshot for unsaved changes detection
  const [savedSnapshot, setSavedSnapshot] = useState<ScheduleState>(() => scheduleData);

  // Load when target or type changes
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        setScheduleData(parsed);
        setSavedSnapshot(parsed);
      } else {
        const fresh = createDefaultSchedule();
        setScheduleData(fresh);
        setSavedSnapshot(fresh);
      }
    } catch (e) {
      const fresh = createDefaultSchedule();
      setScheduleData(fresh);
      setSavedSnapshot(fresh);
    }
    setHistory([]);
    setHistoryIndex(-1);
    setIsEditing(false);
    setIsDeleteMode(false);
    setActiveCellCoord(null);
    setEditingTimeRowIdx(null);
  }, [storageKey]);

  // 3. Modes: Edit mode and Delete mode
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleteMode, setIsDeleteMode] = useState(false);

  // Active cell being edited directly: { rowIdx, colKey }
  const [activeCellCoord, setActiveCellCoord] = useState<{ rowIdx: number; colKey: string } | null>(null);

  // Editing time of row: rowIdx
  const [editingTimeRowIdx, setEditingTimeRowIdx] = useState<number | null>(null);

  // 4. History for Undo (Ctrl+Z) and Redo (Ctrl+Y)
  const [history, setHistory] = useState<ScheduleState[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  // Track initial cell text to push history only on change upon blur
  const initialCellTextRef = useRef<string>('');

  // 5. Modals & Popups
  const [showMaxDaysPopup, setShowMaxDaysPopup] = useState(false);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Push new state into history stack
  const pushHistory = (newState: ScheduleState) => {
    setHistory(prev => {
      const updated = prev.slice(0, historyIndex + 1);
      return [...updated, newState];
    });
    setHistoryIndex(prev => prev + 1);
  };

  // Check if there are unsaved changes
  const hasUnsavedChanges = JSON.stringify(scheduleData) !== JSON.stringify(savedSnapshot);

  // Undo (Hoàn tác - Ctrl+Z)
  const handleUndo = () => {
    if (historyIndex > 0) {
      const targetState = history[historyIndex - 1];
      setScheduleData(targetState);
      setHistoryIndex(historyIndex - 1);
      setActiveCellCoord(null);
    } else if (historyIndex === 0) {
      setScheduleData(savedSnapshot);
      setHistoryIndex(-1);
      setActiveCellCoord(null);
    }
  };

  // Redo (Làm lại - Ctrl+Y)
  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const targetState = history[historyIndex + 1];
      setScheduleData(targetState);
      setHistoryIndex(historyIndex + 1);
      setActiveCellCoord(null);
    }
  };

  // Keyboard shortcut listener for Ctrl+Z and Ctrl+Y
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (!e.shiftKey) {
          e.preventDefault();
          handleUndo();
        } else {
          e.preventDefault();
          handleRedo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [historyIndex, history, savedSnapshot]);

  // Toggle Edit Mode (Chỉnh sửa)
  const handleToggleEdit = () => {
    if (isEditing) {
      // If closing edit mode with unsaved changes, prompt warning popup!
      if (hasUnsavedChanges) {
        setShowUnsavedWarning(true);
        return;
      }
      setIsEditing(false);
      setIsDeleteMode(false);
      setActiveCellCoord(null);
      setEditingTimeRowIdx(null);
    } else {
      setIsEditing(true);
      setIsDeleteMode(false);
    }
  };

  // Toggle Delete Mode (Xóa - màu đỏ cạnh Chỉnh sửa)
  const handleToggleDelete = () => {
    if (isDeleteMode) {
      setIsDeleteMode(false);
    } else {
      setIsDeleteMode(true);
      setIsEditing(true); // Active in editing workspace
      setActiveCellCoord(null);
    }
  };

  // Save changes (Lưu)
  const handleSave = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(scheduleData));
      setSavedSnapshot(scheduleData);
      setIsEditing(false);
      setIsDeleteMode(false);
      setActiveCellCoord(null);
      setEditingTimeRowIdx(null);
      // Disable both undo & redo buttons after save as strictly required
      setHistory([]);
      setHistoryIndex(-1);
      success('Đã lưu thời khóa biểu thành công!');
    } catch (e) {
      console.error(e);
      warning('Không thể lưu thời khóa biểu.');
    }
  };

  // Confirm cancel unsaved changes (Hủy)
  const handleDiscardChanges = () => {
    setScheduleData(savedSnapshot);
    setIsEditing(false);
    setIsDeleteMode(false);
    setActiveCellCoord(null);
    setEditingTimeRowIdx(null);
    setShowUnsavedWarning(false);
    setHistory([]);
    setHistoryIndex(-1);
    info('Đã hủy các thay đổi chưa lưu.');
  };

  // Cell Text Update (Direct typing like MS Word)
  const handleUpdateCellText = (rowIdx: number, colKey: string, newText: string) => {
    const updatedRows = [...scheduleData.rows];
    const targetRow = { ...updatedRows[rowIdx] };
    const targetCell = { ...targetRow.cells[colKey], text: newText };
    targetRow.cells = { ...targetRow.cells, [colKey]: targetCell };
    updatedRows[rowIdx] = targetRow;

    const nextState: ScheduleState = {
      ...scheduleData,
      rows: updatedRows
    };
    setScheduleData(nextState);
  };

  // On blur of cell, record history if text changed
  const handleCellBlur = (rowIdx: number, colKey: string) => {
    const currentText = scheduleData.rows[rowIdx]?.cells[colKey]?.text || '';
    if (currentText !== initialCellTextRef.current) {
      pushHistory(scheduleData);
    }
    setActiveCellCoord(null);
  };

  // Row Time Update
  const handleUpdateRowTime = (rowIdx: number, newTime: string) => {
    const updatedRows = [...scheduleData.rows];
    updatedRows[rowIdx] = {
      ...updatedRows[rowIdx],
      time: newTime
    };
    const nextState: ScheduleState = {
      ...scheduleData,
      rows: updatedRows
    };
    setScheduleData(nextState);
    pushHistory(nextState);
    setEditingTimeRowIdx(null);
  };

  // Add Column (Thêm cột): maximum 7 days (Thứ 2 -> Chủ Nhật)
  const handleAddColumn = (insertIndex: number) => {
    if (scheduleData.columns.length >= 7) {
      setShowMaxDaysPopup(true);
      return;
    }

    const newColKey = `col-${Date.now()}`;
    const newColumns = [...scheduleData.columns];
    newColumns.splice(insertIndex, 0, { key: newColKey, dayIndex: 0 });

    // Re-index days sequentially from Thứ 2 (2) up to 8 (Chủ Nhật)
    const reindexedColumns = newColumns.map((col, idx) => ({
      ...col,
      dayIndex: 2 + idx
    }));

    // Update all rows with an empty cell for this new column
    const updatedRows = scheduleData.rows.map(row => ({
      ...row,
      cells: {
        ...row.cells,
        [newColKey]: { id: `cell-${row.id}-${newColKey}`, text: '' }
      }
    }));

    const nextState: ScheduleState = {
      columns: reindexedColumns,
      rows: updatedRows
    };

    setScheduleData(nextState);
    pushHistory(nextState);
    success('Đã thêm cột ngày học mới!');
  };

  // Delete Column (Xóa cột) with re-indexing column titles (Thứ 2, 3...) while preserving existing cell contents
  const handleDeleteColumn = (colKey: string) => {
    if (scheduleData.columns.length <= 1) {
      warning('Không thể xóa hết tất cả các cột!');
      return;
    }

    // Keep all remaining columns except colKey
    const remainingColumns = scheduleData.columns.filter(col => col.key !== colKey);

    // Re-index titles sequentially from Thứ 2 (2) upward
    const reindexedColumns = remainingColumns.map((col, idx) => ({
      ...col,
      dayIndex: 2 + idx
    }));

    const nextState: ScheduleState = {
      columns: reindexedColumns,
      rows: scheduleData.rows
    };

    setScheduleData(nextState);
    pushHistory(nextState);
    success('Đã xóa cột và sắp xếp lại thứ tự các ngày!');
  };

  // Add Row (Thêm hàng tiết học)
  const handleAddRow = (insertIndex: number) => {
    const newRowId = `row-${Date.now()}`;
    const cells: Record<string, ScheduleCell> = {};
    scheduleData.columns.forEach(col => {
      cells[col.key] = { id: `cell-${newRowId}-${col.key}`, text: '' };
    });

    const newRows = [...scheduleData.rows];
    newRows.splice(insertIndex, 0, {
      id: newRowId,
      periodNum: 0,
      time: getDefaultPeriodTime(insertIndex),
      cells
    });

    // Re-index period numbers sequentially from 1 to N
    const reindexedRows = newRows.map((row, idx) => ({
      ...row,
      periodNum: idx + 1,
      time: row.time || getDefaultPeriodTime(idx)
    }));

    const nextState: ScheduleState = {
      ...scheduleData,
      rows: reindexedRows
    };

    setScheduleData(nextState);
    pushHistory(nextState);
    success('Đã thêm hàng tiết học mới!');
  };

  // Delete Row (Xóa hàng) with re-indexing period numbers (Tiết 1, 2...) while preserving existing contents
  const handleDeleteRow = (rowId: string) => {
    if (scheduleData.rows.length <= 1) {
      warning('Không thể xóa hết tất cả các hàng!');
      return;
    }

    const remainingRows = scheduleData.rows.filter(row => row.id !== rowId);

    // Re-number periods sequentially from 1 to N while preserving existing cell contents
    const reindexedRows = remainingRows.map((row, idx) => ({
      ...row,
      periodNum: idx + 1
    }));

    const nextState: ScheduleState = {
      ...scheduleData,
      rows: reindexedRows
    };

    setScheduleData(nextState);
    pushHistory(nextState);
    success('Đã xóa hàng tiết học và sắp xếp lại thứ tự tiết!');
  };

  // Clear single cell content (khi ở chế độ xóa, kích ô nào xóa ô đó không cần hỏi xác nhận)
  const handleDeleteCell = (rowIdx: number, colKey: string) => {
    const updatedRows = [...scheduleData.rows];
    const targetRow = { ...updatedRows[rowIdx] };
    const targetCell = { ...targetRow.cells[colKey], text: '' };
    targetRow.cells = { ...targetRow.cells, [colKey]: targetCell };
    updatedRows[rowIdx] = targetRow;

    const nextState: ScheduleState = {
      ...scheduleData,
      rows: updatedRows
    };

    setScheduleData(nextState);
    pushHistory(nextState);
    success('Đã xóa nội dung ô!');
  };

  // Export Timetable to File (CSV / Excel format)
  const handleExport = () => {
    try {
      const headers = [
        'Tiết',
        'Thời gian',
        ...scheduleData.columns.map(c => DAY_LABELS[c.dayIndex] || `Thứ ${c.dayIndex}`)
      ];

      const rowsData: string[][] = [];
      scheduleData.rows.forEach(r => {
        const rowLine = [
          `Tiết ${r.periodNum}`,
          `"${r.time}"`,
          ...scheduleData.columns.map(c => {
            const txt = r.cells[c.key]?.text || '-trống-';
            return `"${txt.replace(/"/g, '""')}"`;
          })
        ];
        rowsData.push(rowLine);
      });

      const csvContent = '\uFEFF' + [headers.join(','), ...rowsData.map(r => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ThoiKhoaBieu_${scheduleType}_${currentTargetName.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      success('Đã xuất file thời khóa biểu thành công!');
    } catch (err) {
      console.error(err);
      warning('Không thể xuất file thời khóa biểu.');
    }
  };

  // Handle Import from CSV / Excel file
  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = event => {
      try {
        const content = event.target?.result as string;
        const lines = content
          .split(/\r\n|\n/)
          .map(l => l.trim())
          .filter(l => l.length > 0);

        if (lines.length < 2) {
          warning('File không có đủ dữ liệu để import!');
          return;
        }

        const parseCsvLine = (line: string): string[] => {
          const result: string[] = [];
          let cur = '';
          let inQuotes = false;
          for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"' || char === '“' || char === '”') {
              if (inQuotes && line[i + 1] === '"') {
                cur += '"';
                i++;
              } else {
                inQuotes = !inQuotes;
              }
            } else if (char === ',' && !inQuotes) {
              result.push(cur.trim());
              cur = '';
            } else {
              cur += char;
            }
          }
          result.push(cur.trim());
          return result;
        };

        const headerCols = parseCsvLine(lines[0]);
        const dayHeaders = headerCols.slice(2);
        const colCount = Math.min(dayHeaders.length, 7);

        const newCols = Array.from({ length: colCount }, (_, i) => ({
          key: `col-${Date.now()}-${i}`,
          dayIndex: 2 + i
        }));

        const newRows: ScheduleRow[] = [];
        for (let i = 1; i < lines.length; i++) {
          const rowVals = parseCsvLine(lines[i]);
          const periodNum = i;
          const time = rowVals[1] || getDefaultPeriodTime(i - 1);
          const cells: Record<string, ScheduleCell> = {};

          newCols.forEach((col, colIdx) => {
            const rawText = rowVals[2 + colIdx] || '';
            cells[col.key] = {
              id: `cell-${i}-${col.key}`,
              text: rawText.toLowerCase() === '-trống-' ? '' : rawText
            };
          });

          newRows.push({
            id: `row-${i}`,
            periodNum,
            time,
            cells
          });
        }

        const importedState: ScheduleState = {
          columns: newCols,
          rows: newRows
        };

        setScheduleData(importedState);
        pushHistory(importedState);
        setShowImportModal(false);
        success('Đã import thời khóa biểu thành công!');
      } catch (err) {
        console.error(err);
        warning('Lỗi định dạng file khi import.');
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="w-full text-[#F4F7FF] font-sans select-none space-y-6 pb-20">
      {/* 1. TOP BREADCRUMB */}
      <div className="flex items-center gap-2 text-xs text-[#A9BCD5] font-tech">
        <Home className="w-3.5 h-3.5 text-[#00D9FF]" />
        <span className="text-[#A9BCD5]">Trang chủ</span>
        <span className="text-[#245078]">›</span>
        <span className="text-[#A9BCD5]">Thời khóa biểu</span>
        <span className="text-[#245078]">›</span>
        <span className="text-[#00D9FF] font-bold">{currentTargetName}</span>
      </div>

      {/* 2. TITLE BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 bg-[#0D2240] border border-[#00D9FF]/50 cyber-clip-sm text-[#00D9FF] flex items-center justify-center shadow-[0_0_16px_rgba(0,217,255,0.22)]">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-cyber font-bold tracking-tight text-[#F4F7FF] flex items-center gap-2.5 flex-wrap">
              <span>Thời Khóa Biểu Giảng Dạy</span>
              <span className="text-xs font-tech font-bold px-3 py-1 bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/45">
                {currentTargetName}
              </span>
            </h1>
            <p className="text-xs text-[#A9BCD5] mt-1">
              Hệ thống xếp lịch học chuẩn quốc gia, chỉnh sửa trực tiếp dạng lưới MS Word.
            </p>
          </div>
        </div>
      </div>

      {/* 3. 3 LOẠI THỜI KHÓA BIỂU */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 cyber-panel p-2.5 sm:p-3">
        <div className="inline-flex items-center bg-[#081A35] border border-[#245078] p-1 gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setScheduleType('class')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              scheduleType === 'class'
                ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_12px_rgba(0,217,255,0.25)] font-extrabold'
                : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Lịch lớp học</span>
          </button>

          <button
            type="button"
            onClick={() => setScheduleType('teacher')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              scheduleType === 'teacher'
                ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_12px_rgba(0,217,255,0.25)] font-extrabold'
                : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Lịch giáo viên</span>
          </button>

          <button
            type="button"
            onClick={() => setScheduleType('room')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              scheduleType === 'room'
                ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] shadow-[0_0_12px_rgba(0,217,255,0.25)] font-extrabold'
                : 'text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Lịch phòng học</span>
          </button>
        </div>

        {/* Target Selector Dropdown */}
        <div className="flex items-center gap-2.5 self-start md:self-auto">
          <span className="text-xs font-cyber font-bold tracking-wider text-[#A9BCD5] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#00D9FF]" />
            <span>
              {scheduleType === 'class'
                ? 'CHỌN LỚP HỌC:'
                : scheduleType === 'teacher'
                ? 'CHỌN GIÁO VIÊN:'
                : 'CHỌN PHÒNG HỌC:'}
            </span>
          </span>
          <div className="relative">
            {scheduleType === 'class' ? (
              <select
                value={selectedClass}
                onChange={e => setSelectedClass(e.target.value)}
                className="appearance-none bg-[#081A35] border border-[#245078] hover:border-[#00D9FF] focus:border-[#00D9FF] text-[#F4F7FF] font-bold pl-3.5 pr-8 py-2 text-xs outline-none cursor-pointer transition-all"
              >
                {classOptions.map(c => (
                  <option key={c} value={c} className="bg-[#0D2240] text-[#F4F7FF]">
                    {c}
                  </option>
                ))}
              </select>
            ) : scheduleType === 'teacher' ? (
              <select
                value={selectedTeacher}
                onChange={e => setSelectedTeacher(e.target.value)}
                className="appearance-none bg-[#081A35] border border-[#245078] hover:border-[#00D9FF] focus:border-[#00D9FF] text-[#F4F7FF] font-bold pl-3.5 pr-8 py-2 text-xs outline-none cursor-pointer transition-all"
              >
                {teacherOptions.map(t => (
                  <option key={t} value={t} className="bg-[#0D2240] text-[#F4F7FF]">
                    {t}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={selectedRoom}
                onChange={e => setSelectedRoom(e.target.value)}
                className="appearance-none bg-[#081A35] border border-[#245078] hover:border-[#00D9FF] focus:border-[#00D9FF] text-[#F4F7FF] font-bold pl-3.5 pr-8 py-2 text-xs outline-none cursor-pointer transition-all"
              >
                {roomOptions.map(r => (
                  <option key={r} value={r} className="bg-[#0D2240] text-[#F4F7FF]">
                    {r}
                  </option>
                ))}
              </select>
            )}
            <ChevronDown className="w-3.5 h-3.5 text-[#00D9FF] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>
      </div>

      {/* 4. 6 MAIN BUTTONS TOOLBAR */}
      <div className="cyber-panel p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* CHỈNH SỬA */}
          <button
            type="button"
            onClick={handleToggleEdit}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap cyber-clip-sm ${
              isEditing
                ? 'bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-black shadow-[0_0_16px_rgba(0,217,255,0.35)] border border-[#00D9FF]'
                : 'bg-[#102746] hover:bg-[#16365B] text-[#F4F7FF] border border-[#00D9FF]/50'
            }`}
            title="Bật/tắt chế độ chỉnh sửa trực tiếp"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isEditing ? 'Đang chỉnh sửa' : 'Chỉnh sửa'}</span>
          </button>

          {/* LƯU */}
          {isEditing && (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#18D9A0] hover:bg-[#3CE4B3] text-[#06152E] text-xs font-black cyber-clip-sm shadow-[0_0_14px_rgba(24,217,160,0.3)] transition-all cursor-pointer"
              title="Lưu tất cả thay đổi vào hệ thống"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Lưu</span>
            </button>
          )}

          {/* XÓA */}
          <button
            type="button"
            onClick={handleToggleDelete}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap cyber-clip-sm ${
              isDeleteMode
                ? 'bg-[#FF4D9D] text-white font-black shadow-[0_0_16px_rgba(255,77,157,0.4)] animate-pulse border border-[#FF4D9D]'
                : 'bg-[#FF4D9D]/15 hover:bg-[#FF4D9D]/25 text-[#FF7AB8] border border-[#FF4D9D]/50'
            }`}
            title="Bật chế độ xóa nhanh (Click vào ô/cột/hàng để xóa ngay)"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isDeleteMode ? 'Đang bật Xóa' : 'Xóa'}</span>
          </button>

          {/* HOÀN TÁC */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIndex <= 0}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border transition-all whitespace-nowrap ${
              historyIndex > 0
                ? 'bg-[#102746] hover:bg-[#16365B] text-[#F4F7FF] border-[#245078] hover:border-[#00D9FF] cursor-pointer'
                : 'bg-[#081A35] text-[#A9BCD5]/40 border-[#245078]/60 cursor-not-allowed opacity-60'
            }`}
            title="Hoàn tác (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Hoàn tác</span>
            <kbd className="text-[10px] font-mono px-1 py-0.5 bg-[#081A35] text-[#00D9FF] border border-[#245078] ml-0.5">
              Ctrl+Z
            </kbd>
          </button>

          {/* LÀM LẠI */}
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIndex >= history.length - 1 || historyIndex === -1}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border transition-all whitespace-nowrap ${
              historyIndex < history.length - 1 && historyIndex !== -1
                ? 'bg-[#102746] hover:bg-[#16365B] text-[#F4F7FF] border-[#245078] hover:border-[#00D9FF] cursor-pointer'
                : 'bg-[#081A35] text-[#A9BCD5]/40 border-[#245078]/60 cursor-not-allowed opacity-60'
            }`}
            title="Làm lại (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
            <span>Làm lại</span>
            <kbd className="text-[10px] font-mono px-1 py-0.5 bg-[#081A35] text-[#00D9FF] border border-[#245078] ml-0.5">
              Ctrl+Y
            </kbd>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* IMPORT EXCEL */}
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#18D9A0]/15 hover:bg-[#18D9A0]/25 text-[#18D9A0] border border-[#18D9A0]/50 text-xs font-bold transition-all cursor-pointer whitespace-nowrap cyber-clip-sm"
            title="Nhập thời khóa biểu từ file Excel / CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Import Excel</span>
          </button>

          {/* XUẤT FILE */}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0D2240] hover:bg-[#16365B] text-[#00D9FF] border border-[#00D9FF]/50 text-xs font-bold transition-all cursor-pointer whitespace-nowrap cyber-clip-sm"
            title="Xuất file thời khóa biểu"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất file</span>
          </button>
        </div>
      </div>

      {/* CHẾ ĐỘ XÓA ĐANG BẬT BANNER */}
      {isDeleteMode && (
        <div className="p-3.5 bg-[#FF4D9D]/15 border border-[#FF4D9D]/60 text-xs text-[#F4F7FF] flex items-center justify-between shadow-[0_0_16px_rgba(255,77,157,0.18)]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-[#FF4D9D] text-white flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </div>
            <span>
              <strong className="text-[#FF7AB8] font-black">Chế độ xóa nhanh đang bật:</strong> Click vào bất kỳ ô nào để xóa trắng nội dung ô đó ngay lập tức, hoặc click vào tiêu đề cột/tiết để xóa cả cột/tiết đó.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsDeleteMode(false)}
            className="text-xs font-bold px-3 py-1.5 bg-[#FF4D9D] hover:bg-[#FF6FB0] text-white cursor-pointer ml-2 shrink-0 transition-colors"
          >
            Tắt chế độ xóa
          </button>
        </div>
      )}

      {/* 5. KHUNG THỜI KHÓA BIỂU CHÍNH (GRID TIMETABLE) */}
      <div className="cyber-panel overflow-hidden relative">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs table-fixed min-w-[780px]">
            <thead>
              <tr className="border-b border-[#245078] bg-[#0A2042]">
                <th className="py-4 px-4 text-center font-cyber font-bold text-[#F4F7FF] w-36 sm:w-44 border-r border-[#245078] bg-[#0A2042]">
                  <div className="flex items-center justify-center gap-2">
                    <Clock className="w-4 h-4 text-[#00D9FF]" />
                    <span className="tracking-wider uppercase text-xs font-bold text-[#F4F7FF]">Tiết / Giờ</span>
                  </div>
                </th>

                {scheduleData.columns.map((col, colIdx) => (
                  <th
                    key={col.key}
                    onClick={() => {
                      if (isDeleteMode) {
                        handleDeleteColumn(col.key);
                      }
                    }}
                    className={`py-4 px-3 text-center font-cyber font-bold text-[#F4F7FF] border-r border-[#245078] last:border-r-0 relative group min-w-[130px] transition-colors ${
                      isDeleteMode
                        ? 'cursor-pointer hover:bg-[#FF4D9D]/20 hover:text-[#FF7AB8] bg-[#FF4D9D]/10'
                        : ''
                    }`}
                    title={isDeleteMode ? `Click để xóa cột ${DAY_LABELS[col.dayIndex]}` : undefined}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <span className="tracking-wider uppercase text-xs font-bold text-[#F4F7FF]">
                        {DAY_LABELS[col.dayIndex] || `Thứ ${col.dayIndex}`}
                      </span>

                      {isDeleteMode && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleDeleteColumn(col.key);
                          }}
                          className="p-1 bg-[#FF4D9D]/25 hover:bg-[#FF4D9D] text-[#FF7AB8] hover:text-white cursor-pointer transition-colors"
                          title={`Xóa cột ${DAY_LABELS[col.dayIndex]}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {isEditing && !isDeleteMode && (
                      <div className="absolute -right-3 top-0 bottom-0 w-6 z-30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleAddColumn(colIdx + 1);
                          }}
                          className="w-6 h-6 rounded-full bg-[#00D9FF] hover:bg-[#33E3FF] text-[#06152E] font-black flex items-center justify-center shadow-[0_0_10px_rgba(0,217,255,0.5)] cursor-pointer hover:scale-125 transition-all"
                          title="Thêm cột ngày kế tiếp"
                        >
                          <Plus className="w-4 h-4 stroke-[3]" />
                        </button>
                      </div>
                    )}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#245078]/70">
              {scheduleData.rows.map((row, rowIdx) => (
                <tr key={row.id} className="hover:bg-[#16365B]/30 transition-colors relative group/row">
                  <td
                    onClick={() => {
                      if (isDeleteMode) {
                        handleDeleteRow(row.id);
                      }
                    }}
                    className={`py-3.5 px-3 text-center border-r border-[#245078] bg-[#081A35] align-middle relative transition-colors ${
                      isDeleteMode
                        ? 'cursor-pointer hover:bg-[#FF4D9D]/20 bg-[#FF4D9D]/10'
                        : ''
                    }`}
                    title={isDeleteMode ? `Click để xóa hàng Tiết ${row.periodNum}` : undefined}
                  >
                    <div className="flex flex-col items-center justify-center space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-cyber font-bold text-xs px-2.5 py-1 bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/40">
                          Tiết {row.periodNum}
                        </span>

                        {isDeleteMode && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              handleDeleteRow(row.id);
                            }}
                            className="p-1 bg-[#FF4D9D]/25 hover:bg-[#FF4D9D] text-[#FF7AB8] hover:text-white cursor-pointer transition-colors"
                            title={`Xóa hàng Tiết ${row.periodNum}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {editingTimeRowIdx === rowIdx && isEditing && !isDeleteMode ? (
                        <input
                          type="text"
                          defaultValue={row.time}
                          autoFocus
                          onBlur={e => handleUpdateRowTime(rowIdx, e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              handleUpdateRowTime(rowIdx, e.currentTarget.value);
                            }
                          }}
                          className="w-28 text-center text-xs font-mono font-bold bg-[#0D2240] border border-[#00D9FF] px-1.5 py-1 text-[#F4F7FF] outline-none"
                        />
                      ) : (
                        <div
                          onClick={e => {
                            if (isEditing && !isDeleteMode) {
                              e.stopPropagation();
                              setEditingTimeRowIdx(rowIdx);
                            }
                          }}
                          className={`text-xs font-mono font-semibold text-[#A9BCD5] tracking-tight transition-colors ${
                            isEditing && !isDeleteMode
                              ? 'cursor-pointer hover:text-[#00D9FF] hover:underline'
                              : ''
                          }`}
                          title={isEditing ? 'Bấm để sửa giờ tiết học' : undefined}
                        >
                          {row.time}
                        </div>
                      )}
                    </div>

                    {isEditing && !isDeleteMode && (
                      <div className="absolute left-0 right-0 -bottom-3 h-6 z-30 flex items-center justify-center opacity-0 group-hover/row:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleAddRow(rowIdx + 1);
                          }}
                          className="w-6 h-6 rounded-full bg-[#00D9FF] hover:bg-[#33E3FF] text-[#06152E] font-black flex items-center justify-center shadow-[0_0_10px_rgba(0,217,255,0.5)] cursor-pointer hover:scale-125 transition-all"
                          title="Thêm hàng tiết học mới bên dưới"
                        >
                          <Plus className="w-4 h-4 stroke-[3]" />
                        </button>
                      </div>
                    )}
                  </td>

                  {scheduleData.columns.map(col => {
                    const cell = row.cells[col.key] || { id: `c-${row.id}-${col.key}`, text: '' };
                    const isCellActive =
                      activeCellCoord?.rowIdx === rowIdx && activeCellCoord?.colKey === col.key;
                    const hasText = cell.text && cell.text.trim().length > 0;

                    return (
                      <td
                        key={col.key}
                        onClick={() => {
                          if (isDeleteMode) {
                            handleDeleteCell(rowIdx, col.key);
                          } else if (isEditing) {
                            initialCellTextRef.current = cell.text || '';
                            setActiveCellCoord({ rowIdx, colKey: col.key });
                          }
                        }}
                        className={`p-3 border-r border-[#245078]/70 last:border-r-0 align-top transition-all ${
                          isDeleteMode
                            ? 'hover:bg-[#FF4D9D]/15 hover:border-[#FF4D9D] cursor-pointer'
                            : isEditing
                            ? 'cursor-text hover:bg-[#16365B]/70'
                            : ''
                        } ${isCellActive ? 'bg-[#16365B] ring-2 ring-[#00D9FF]' : 'bg-[#0D2240]'}`}
                      >
                        {isCellActive && isEditing && !isDeleteMode ? (
                          <div className="flex flex-col h-full space-y-1">
                            <textarea
                              value={cell.text}
                              autoFocus
                              placeholder="Nhập môn học, lớp, phòng..."
                              onChange={e => {
                                handleUpdateCellText(rowIdx, col.key, e.target.value);
                              }}
                              onBlur={() => handleCellBlur(rowIdx, col.key)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.stopPropagation();
                                }
                              }}
                              className="w-full min-h-[75px] bg-transparent text-[#F4F7FF] text-xs outline-none resize-none font-semibold leading-relaxed placeholder-[#A9BCD5]/45"
                              style={{ height: 'auto' }}
                            />
                            <div className="text-[10px] text-[#00D9FF] font-mono text-right select-none">
                              Enter: xuống dòng
                            </div>
                          </div>
                        ) : hasText ? (
                          <div className="whitespace-pre-line text-xs font-semibold text-[#F4F7FF] leading-relaxed min-h-[50px] flex flex-col justify-start">
                            {cell.text}
                          </div>
                        ) : (
                          <div className="text-center py-5 text-xs text-[#A9BCD5]/35 font-medium italic select-none">
                            -trống-
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* POPUP: GIỚI HẠN 7 NGÀY MỘT TUẦN */}
      {showMaxDaysPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030A1A]/80 backdrop-blur-xs">
          <div className="cyber-panel w-full max-w-sm p-6 text-center space-y-4">
            <div className="w-12 h-12 bg-[#00D9FF]/15 border border-[#00D9FF]/50 text-[#00D9FF] mx-auto flex items-center justify-center">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">Không thể thêm cột mới</h3>
              <p className="text-xs text-[#A9BCD5] mt-2 leading-relaxed">
                Không thể thêm cột vì một tuần chỉ có 7 ngày.
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowMaxDaysPopup(false)}
                className="w-full py-2.5 bg-gradient-to-r from-[#00D9FF] to-[#367CFF] text-[#06152E] font-cyber font-bold text-xs cursor-pointer transition-all"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP: CẢNH BÁO BẠN CHƯA LƯU THAY ĐỔI */}
      {showUnsavedWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030A1A]/80 backdrop-blur-xs">
          <div className="cyber-panel w-full max-w-md p-6 space-y-4 border-[#F5E900]/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[#F5E900]/15 border border-[#F5E900]/45 text-[#F5E900] flex items-center justify-center shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">Bạn chưa lưu thay đổi</h3>
                <p className="text-xs text-[#A9BCD5] mt-0.5">
                  Các thay đổi trong thời khóa biểu chưa được lưu. Bạn có muốn lưu lại không?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#245078]">
              <button
                type="button"
                onClick={handleDiscardChanges}
                className="px-4 py-2 text-xs font-bold text-[#F4F7FF] bg-[#102746] hover:bg-[#16365B] border border-[#245078] transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSave();
                  setShowUnsavedWarning(false);
                }}
                className="px-5 py-2 text-xs font-extrabold bg-[#18D9A0] hover:bg-[#3CE4B3] text-[#06152E] transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>Lưu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: IMPORT EXCEL / CSV */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030A1A]/80 backdrop-blur-xs">
          <div className="cyber-panel w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#245078] pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-[#18D9A0]" />
                <h3 className="text-base font-cyber font-bold text-[#F4F7FF]">Import Thời Khóa Biểu</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1 text-[#A9BCD5] hover:text-[#F4F7FF] hover:bg-[#16365B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#A9BCD5] leading-relaxed">
              Chọn file định dạng CSV hoặc Excel để tự động nhập vào lưới thời khóa biểu cho{' '}
              <strong className="text-[#00D9FF]">{currentTargetName}</strong>.
            </p>

            <div
              onClick={() => fileInputRef.current?.click()}
              className="p-8 border-2 border-dashed border-[#245078] hover:border-[#18D9A0] bg-[#081A35] text-center cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="w-10 h-10 text-[#18D9A0] mx-auto mb-2 opacity-85" />
              <p className="text-xs font-bold text-[#F4F7FF]">Bấm để chọn file CSV / Excel</p>
              <p className="text-[11px] text-[#A9BCD5] mt-1">Định dạng file .csv, mã hóa UTF-8</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleFileImport}
                className="hidden"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 text-xs font-bold text-[#A9BCD5] hover:text-[#F4F7FF] bg-[#102746] border border-[#245078] cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
