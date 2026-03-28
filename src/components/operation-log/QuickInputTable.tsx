import { useState, useRef, useCallback, useMemo, useEffect, KeyboardEvent } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { EquipmentLogInput, STATUS_OPTIONS, EquipmentTemplate, isProductionEquipment } from "@/types/operationLog";
import { CategorySetting } from "@/hooks/useOperationLogs";
import { parseIndonesianNumber, formatIndonesianDecimal } from "@/lib/indonesianNumber";
import { hasFilledData, detectDuplicates, DuplicateWarning } from "@/lib/equipmentUtils";
import { cn } from "@/lib/utils";
import { ExcelImportModal } from "./ExcelImportModal";
import { 
  TableProperties, 
  X, 
  Check,
  AlertCircle,
  AlertTriangle,
  Plus,
  Trash2,
  Clock,
  Fuel,
  Car,
  Undo2,
  Redo2,
  FileSpreadsheet,
  Copy,
} from "lucide-react";

interface QuickInputTableProps {
  equipments: EquipmentLogInput[];
  onChange: (equipments: EquipmentLogInput[]) => void;
  onClose: () => void;
  categorySettings?: CategorySetting[];
  templates?: EquipmentTemplate[];
}

type EditableField = "hm_start" | "hm_end" | "km_start" | "km_end" | "fuel_used" | "operator_name" | "equipment_name" | "equipment_code";

interface CellRef {
  rowIndex: number;
  field: EditableField;
}

// Column order for navigation - operator_name after kode for easier data entry
const COLUMN_ORDER: EditableField[] = ["operator_name", "hm_start", "hm_end", "km_start", "km_end", "fuel_used"];

export function QuickInputTable({ equipments, onChange, onClose, categorySettings = [], templates = [] }: QuickInputTableProps) {
  const [pasteStatus, setPasteStatus] = useState<{ field: string; count: number } | null>(null);
  const [activeCell, setActiveCell] = useState<CellRef | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  // Double-tap duplicate state
  const [pendingDuplicate, setPendingDuplicate] = useState<{ index: number; timestamp: number } | null>(null);
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const tableRef = useRef<HTMLTableElement>(null);
  
  // ========== UNDO/REDO HISTORY ==========
  const [history, setHistory] = useState<EquipmentLogInput[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const MAX_HISTORY = 50;
  const isUndoRedoAction = useRef(false); // Prevent saving during undo/redo
  
  // Save initial state saat mount
  useEffect(() => {
    if (equipments.length > 0 && history.length === 0) {
      setHistory([JSON.parse(JSON.stringify(equipments))]);
      setHistoryIndex(0);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  
  // Helper untuk save state ke history
  const saveToHistory = useCallback((currentState: EquipmentLogInput[]) => {
    if (isUndoRedoAction.current) return; // Don't save during undo/redo
    
    setHistory(prev => {
      // Potong history setelah current index (invalidate redo stack)
      const newHistory = prev.slice(0, historyIndex + 1);
      // Tambah state baru
      newHistory.push(JSON.parse(JSON.stringify(currentState)));
      // Limit history size
      if (newHistory.length > MAX_HISTORY) {
        newHistory.shift();
        return newHistory;
      }
      return newHistory;
    });
    setHistoryIndex(prev => Math.min(prev + 1, MAX_HISTORY - 1));
  }, [historyIndex]);
  
  // Undo function
  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const previousState = history[historyIndex - 1];
      setHistoryIndex(prev => prev - 1);
      isUndoRedoAction.current = true;
      onChange(JSON.parse(JSON.stringify(previousState)));
      setTimeout(() => { isUndoRedoAction.current = false; }, 50);
    }
  }, [history, historyIndex, onChange]);
  
  // Redo function
  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const nextState = history[historyIndex + 1];
      setHistoryIndex(prev => prev + 1);
      isUndoRedoAction.current = true;
      onChange(JSON.parse(JSON.stringify(nextState)));
      setTimeout(() => { isUndoRedoAction.current = false; }, 50);
    }
  }, [history, historyIndex, onChange]);
  
  // Global keyboard handler untuk Ctrl+Z dan Ctrl+Y
  // FIXED: Allow native undo when focus is in an input/textarea
  useEffect(() => {
    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      // Check if focus is in a text input - let browser handle native undo/redo
      const target = e.target as HTMLElement;
      const isInputFocused = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      
      // If in input, let native undo/redo work (don't intercept)
      if (isInputFocused) {
        return; // Let browser handle it natively (per-character undo)
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    
    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown);
  }, [undo, redo]);
  
  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  // Get ref key for a cell
  const getCellKey = (rowIndex: number, field: EditableField) => `${rowIndex}-${field}`;

  // Focus a specific cell
  const focusCell = useCallback((rowIndex: number, field: EditableField) => {
    const key = getCellKey(rowIndex, field);
    const input = inputRefs.current.get(key);
    if (input) {
      input.focus();
      input.select();
      setActiveCell({ rowIndex, field });
    }
  }, []);

  // Move to next cell - IMPROVED untuk navigasi paste yang konsisten
  const moveToNextCell = useCallback((currentRow: number, currentField: EditableField, direction: 'right' | 'down' = 'right') => {
    const hasKM = equipments.some(eq => eq.uses_km);
    const availableColumns = COLUMN_ORDER.filter(col => {
      if (col === 'km_start' || col === 'km_end') return hasKM;
      return true;
    });

    const currentColIndex = availableColumns.indexOf(currentField);
    
    if (direction === 'right') {
      // Move to next column in same row
      if (currentColIndex < availableColumns.length - 1) {
        const nextField = availableColumns[currentColIndex + 1];
        // Skip disabled fields (like hm fields if uses_hm is false)
        const equipment = equipments[currentRow];
        const isNextFieldDisabled = 
          (nextField === 'hm_start' || nextField === 'hm_end') && !equipment?.uses_hm ||
          (nextField === 'km_start' || nextField === 'km_end') && !equipment?.uses_km ||
          (nextField === 'hm_start' && equipment?.hm_pending) ||
          (nextField === 'hm_end' && equipment?.hm_pending);
        
        if (isNextFieldDisabled) {
          // Skip to next available field
          moveToNextCell(currentRow, nextField, 'right');
        } else {
          focusCell(currentRow, nextField);
        }
      } else if (currentRow < equipments.length - 1) {
        // Move to first column of next row
        focusCell(currentRow + 1, availableColumns[0]);
      }
    } else {
      // Move down to same column in next row
      if (currentRow < equipments.length - 1) {
        focusCell(currentRow + 1, currentField);
      }
    }
  }, [equipments, focusCell]);

  // Fungsi untuk menghitung status otomatis - HARUS DIDEFINISIKAN SEBELUM handleCellPaste
  // PERBAIKAN: Genset auto operasi + respect manual override via previous_status
  const calculateAutoStatus = useCallback((eq: EquipmentLogInput): "operasi" | "standby" | "maintenance" | "breakdown" | "-" => {
    // RULE 1: Jika fuel-only item DAN bukan produksi, status selalu "-"
    // Production equipment tetap minimal "standby" meskipun HM/KM off
    if (eq.uses_hm === false && eq.uses_km !== true && eq.is_production !== true) {
      return "-";
    }
    
    // RULE 2: Jika user sudah manual override status (breakdown/maintenance), jangan ubah
    if (eq.previous_status === 'breakdown' || eq.previous_status === 'maintenance') {
      return eq.previous_status;
    }
    
    // RULE 3: Auto operasi untuk Genset atau production equipment tanpa HM/KM
    const isGenset = (eq.equipment_name || '').toLowerCase().includes('genset');
    if (isGenset && eq.is_production !== false) {
      return "operasi";
    }
    
    const hmStart = parseIndonesianNumber(String(eq.hm_start));
    const hmEnd = parseIndonesianNumber(String(eq.hm_end));
    const kmStart = parseIndonesianNumber(String(eq.km_start));
    const kmEnd = parseIndonesianNumber(String(eq.km_end));
    // Treat "-" as empty (NOT an operator)
    const operatorName = String(eq.operator_name || '').trim();
    const hasOperator = operatorName.length > 0 && operatorName !== '-';
    
    const hasHMValue = eq.uses_hm !== false && (hmStart > 0 || hmEnd > 0);
    const hasKMValue = eq.uses_km === true && (kmStart > 0 || kmEnd > 0);
    const isPending = eq.hm_pending || eq.km_pending;
    
    // Ada data HM/KM/operator/pending = operasi
    if (hasHMValue || hasKMValue || isPending || hasOperator) {
      return "operasi";
    }
    
    // Production equipment tanpa HM/KM tracking → tetap standby (bukan "-")
    if (eq.is_production === true && eq.uses_hm === false && eq.uses_km !== true) {
      return "standby";
    }
    
    // Default = standby
    return "standby";
  }, []);

  // Get available columns based on equipment config
  const getAvailableColumns = useCallback((forRow?: number): EditableField[] => {
    const hasKM = equipments.some(eq => eq.uses_km);
    return COLUMN_ORDER.filter(col => {
      if (col === 'km_start' || col === 'km_end') return hasKM;
      return true;
    });
  }, [equipments]);

  // Check if a field is disabled for a specific equipment
  const isFieldDisabled = useCallback((eq: EquipmentLogInput, field: EditableField): boolean => {
    if (field === 'hm_start' || field === 'hm_end') {
      return eq.uses_hm === false || eq.hm_pending === true;
    }
    if (field === 'km_start' || field === 'km_end') {
      return eq.uses_km !== true || eq.km_pending === true;
    }
    if (field === 'fuel_used') {
      return eq.uses_fuel === false || eq.fuel_pending === true;
    }
    if (field === 'operator_name') {
      return eq.operator_pending === true;
    }
    return false;
  }, []);

  // ========== SORTED TO ORIGINAL INDEX MAPPING ==========
  // Harus didefinisikan SEBELUM handleCellPaste untuk digunakan di paste logic
  // Sort equipments by category sort_order from DB, then template sort_order, then equipment code number
  const { sortedEquipments, sortedToOriginalIndex, originalToSortedIndex } = useMemo(() => {
    // Create indexed array
    const indexed = equipments.map((eq, originalIdx) => ({ eq, originalIdx }));
    
    // Get category sort order from DB settings
    const getCategorySortOrder = (eq: typeof equipments[0]): number => {
      // Try to find matching category from categorySettings
      if (categorySettings.length > 0) {
        // Match by equipment's category field if available
        const eqCategory = (eq as any).category;
        if (eqCategory) {
          const setting = categorySettings.find(cs => cs.category_name === eqCategory);
          if (setting) return setting.sort_order;
        }
        // Match by template reference
        const template = templates.find(t => 
          t.equipment_name === eq.equipment_name && 
          (t.equipment_code || '') === (eq.equipment_code || '')
        );
        if (template?.category) {
          const setting = categorySettings.find(cs => cs.category_name === template.category);
          if (setting) return setting.sort_order;
        }
      }
      return 999; // Unknown category goes last
    };
    
    // Get template sort_order within category
    const getTemplateSortOrder = (eq: typeof equipments[0]): number => {
      const template = templates.find(t => 
        t.equipment_name === eq.equipment_name && 
        (t.equipment_code || '') === (eq.equipment_code || '')
      );
      return template?.sort_order ?? 999;
    };
    
    // Extract number from equipment code: "DT 01" -> 1, "EXC 12" -> 12
    const extractNumber = (eq: typeof equipments[0]): number => {
      const code = eq.equipment_code || eq.equipment_name || "";
      const match = code.match(/(\d+)/);
      return match ? parseInt(match[1], 10) : 999;
    };

    indexed.sort((a, b) => {
      // 1. By category sort_order from DB
      const catA = getCategorySortOrder(a.eq);
      const catB = getCategorySortOrder(b.eq);
      if (catA !== catB) return catA - catB;
      
      // 2. By template sort_order within category
      const tmplA = getTemplateSortOrder(a.eq);
      const tmplB = getTemplateSortOrder(b.eq);
      if (tmplA !== tmplB) return tmplA - tmplB;
      
      // 3. By equipment number (01, 02, 03...)
      const numA = extractNumber(a.eq);
      const numB = extractNumber(b.eq);
      return numA - numB;
    });

    // Create reverse mapping: originalIndex -> sortedIndex
    const origToSorted = new Map<number, number>();
    indexed.forEach((item, sortedIdx) => {
      origToSorted.set(item.originalIdx, sortedIdx);
    });

    return {
      sortedEquipments: indexed.map(item => item.eq),
      sortedToOriginalIndex: indexed.map(item => item.originalIdx),
      originalToSortedIndex: origToSorted
    };
  }, [equipments]);

  // Handle paste event on input - SMART PASTE dengan deteksi horizontal/vertical
  // CRITICAL FIX: Gunakan sortedToOriginalIndex yang sudah di-cache
  const handleCellPaste = useCallback((e: React.ClipboardEvent<HTMLInputElement>, visualRowIndex: number, field: EditableField) => {
    const text = e.clipboardData?.getData("text");
    if (!text) return;

    e.preventDefault();

    // Helper to capitalize words for operator names
    const capitalizeWordsLocal = (str: string): string => {
      if (!str) return str;
      return str
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
    };

    // FIXED: Use cached sortedToOriginalIndex instead of recalculating
    const getOriginalIndex = (vIdx: number): number => {
      if (vIdx >= 0 && vIdx < sortedToOriginalIndex.length) {
        return sortedToOriginalIndex[vIdx];
      }
      return vIdx; // Fallback
    };

    // Helper to update a single field with proper parsing
    const parseAndSetField = (updated: EquipmentLogInput[], targetOriginalRow: number, targetField: EditableField, value: string) => {
      if (targetOriginalRow >= updated.length || targetOriginalRow < 0) return;
      const eq = updated[targetOriginalRow];
      
      // Skip disabled fields
      if (isFieldDisabled(eq, targetField)) return;
      
      if (["hm_start", "hm_end", "km_start", "km_end", "fuel_used"].includes(targetField)) {
        const parsedNumber = parseIndonesianNumber(value);
        const normalizedValue = parsedNumber.toString();
        updated[targetOriginalRow] = { ...updated[targetOriginalRow], [targetField]: normalizedValue };
      } else if (targetField === "operator_name") {
        updated[targetOriginalRow] = { ...updated[targetOriginalRow], [targetField]: capitalizeWordsLocal(value) };
      } else {
        updated[targetOriginalRow] = { ...updated[targetOriginalRow], [targetField]: value };
      }
    };

    // Deteksi format paste: TAB = multi-kolom horizontal, NEWLINE = multi-baris vertical
    const hasTab = text.includes('\t');
    const lines = text.split(/\n/).filter(Boolean);
    const hasMultipleLines = lines.length > 1;

    // Save to history BEFORE making changes
    saveToHistory(equipments);
    
    const updated = [...equipments];
    const availableColumns = getAvailableColumns();
    const currentColIndex = availableColumns.indexOf(field);
    let lastField = field;
    let lastVisualRow = visualRowIndex;

    if (hasTab && !hasMultipleLines) {
      // HORIZONTAL PASTE: 1 baris dengan banyak kolom (Excel row)
      // Contoh: "Ari\t100\t105" → Operator=Ari, HM Awal=100, HM Akhir=105
      // CRITICAL: Tetap di baris yang sama (originalRowIndex)
      const cells = text.split('\t').map(v => v.trim());
      const originalRowIndex = getOriginalIndex(visualRowIndex);
      
      cells.forEach((value, i) => {
        if (!value) return;
        const targetColIndex = currentColIndex + i;
        if (targetColIndex < availableColumns.length) {
          const targetField = availableColumns[targetColIndex];
          parseAndSetField(updated, originalRowIndex, targetField, value);
          lastField = targetField;
        }
      });
      
      // Update status for this row
      updated[originalRowIndex] = { ...updated[originalRowIndex], status: calculateAutoStatus(updated[originalRowIndex]) };
      onChange(updated);
      
      // Move to next cell after the pasted block (stay on same visual row)
      setTimeout(() => {
        moveToNextCell(visualRowIndex, lastField, 'right');
      }, 50);
      
    } else if (hasMultipleLines && !hasTab) {
      // VERTICAL PASTE: banyak baris 1 kolom (Excel column)
      let pastedCount = 0;
      lines.forEach((line, i) => {
        const value = line.trim();
        if (!value) return;
        const targetVisualRow = visualRowIndex + i;
        const targetOriginalRow = getOriginalIndex(targetVisualRow);
        if (targetOriginalRow < updated.length && targetOriginalRow >= 0) {
          parseAndSetField(updated, targetOriginalRow, field, value);
          updated[targetOriginalRow] = { ...updated[targetOriginalRow], status: calculateAutoStatus(updated[targetOriginalRow]) };
          pastedCount++;
          lastVisualRow = targetVisualRow;
        }
      });
      
      onChange(updated);
      setPasteStatus({ field, count: pastedCount });
      setTimeout(() => setPasteStatus(null), 2000);
      
      // Move to next column after last pasted row
      setTimeout(() => {
        moveToNextCell(lastVisualRow, field, 'right');
      }, 50);
      
    } else if (hasMultipleLines && hasTab) {
      // MATRIX PASTE: banyak baris dengan banyak kolom (Excel block)
      let pastedCount = 0;
      lines.forEach((line, lineIdx) => {
        const cells = line.split('\t').map(v => v.trim());
        const targetVisualRow = visualRowIndex + lineIdx;
        const targetOriginalRow = getOriginalIndex(targetVisualRow);
        
        cells.forEach((value, colIdx) => {
          if (!value) return;
          const targetColIndex = currentColIndex + colIdx;
          if (targetColIndex < availableColumns.length && targetOriginalRow < updated.length && targetOriginalRow >= 0) {
            const targetField = availableColumns[targetColIndex];
            parseAndSetField(updated, targetOriginalRow, targetField, value);
            pastedCount++;
            lastVisualRow = targetVisualRow;
            lastField = targetField;
          }
        });
        
        if (targetOriginalRow < updated.length && targetOriginalRow >= 0) {
          updated[targetOriginalRow] = { ...updated[targetOriginalRow], status: calculateAutoStatus(updated[targetOriginalRow]) };
        }
      });
      
      onChange(updated);
      setPasteStatus({ field, count: pastedCount });
      setTimeout(() => setPasteStatus(null), 2000);
      
      // Move to next cell after the entire block
      setTimeout(() => {
        moveToNextCell(lastVisualRow, lastField, 'right');
      }, 50);
      
    } else {
      // SINGLE VALUE PASTE
      const value = text.trim();
      const originalRowIndex = getOriginalIndex(visualRowIndex);
      parseAndSetField(updated, originalRowIndex, field, value);
      updated[originalRowIndex] = { ...updated[originalRowIndex], status: calculateAutoStatus(updated[originalRowIndex]) };
      onChange(updated);
      
      // Move to next cell
      setTimeout(() => {
        moveToNextCell(visualRowIndex, field, 'right');
      }, 50);
    }
  }, [equipments, onChange, moveToNextCell, calculateAutoStatus, getAvailableColumns, isFieldDisabled, saveToHistory, sortedToOriginalIndex]);

  // Handle keyboard navigation
  const handleKeyDown = useCallback((e: KeyboardEvent<HTMLInputElement>, rowIndex: number, field: EditableField) => {
    const hasKM = equipments.some(eq => eq.uses_km);
    const availableColumns = COLUMN_ORDER.filter(col => {
      if (col === 'km_start' || col === 'km_end') return hasKM;
      return true;
    });
    const currentColIndex = availableColumns.indexOf(field);

    switch (e.key) {
      case 'Tab':
        e.preventDefault();
        if (e.shiftKey) {
          // Move left/up
          if (currentColIndex > 0) {
            focusCell(rowIndex, availableColumns[currentColIndex - 1]);
          } else if (rowIndex > 0) {
            focusCell(rowIndex - 1, availableColumns[availableColumns.length - 1]);
          }
        } else {
          moveToNextCell(rowIndex, field, 'right');
        }
        break;
      case 'Enter':
        e.preventDefault();
        moveToNextCell(rowIndex, field, 'down');
        break;
      case 'ArrowDown':
        if (rowIndex < equipments.length - 1) {
          e.preventDefault();
          focusCell(rowIndex + 1, field);
        }
        break;
      case 'ArrowUp':
        if (rowIndex > 0) {
          e.preventDefault();
          focusCell(rowIndex - 1, field);
        }
        break;
      case 'ArrowRight':
        if (e.currentTarget.selectionStart === e.currentTarget.value.length) {
          e.preventDefault();
          if (currentColIndex < availableColumns.length - 1) {
            focusCell(rowIndex, availableColumns[currentColIndex + 1]);
          }
        }
        break;
      case 'ArrowLeft':
        if (e.currentTarget.selectionStart === 0) {
          e.preventDefault();
          if (currentColIndex > 0) {
            focusCell(rowIndex, availableColumns[currentColIndex - 1]);
          }
        }
        break;
    }
  }, [equipments, focusCell, moveToNextCell]);

  // (calculateAutoStatus sudah didefinisikan di atas)

  // Update single field
  // Helper to capitalize words (for operator names)
  const capitalizeWords = useCallback((str: string): string => {
    if (!str) return str;
    return str
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }, []);

  // Filter non-numeric characters for HM/KM/BBM fields
  const filterNumericInput = useCallback((value: string): string => {
    // Allow digits, dots (thousand separator), commas (decimal), minus
    return value.replace(/[^0-9.,\-]/g, '');
  }, []);

  const updateField = useCallback((index: number, field: keyof EquipmentLogInput, value: string | boolean) => {
    // REMOVED: saveToHistory on every keystroke - let native undo handle per-character
    // History is only saved for "bulk" actions: paste, import, add/delete equipment
    
    const updated = [...equipments];
    
    // Filter numeric fields - only allow numbers, dots, commas
    let processedValue = value;
    const numericFields: (keyof EquipmentLogInput)[] = ['hm_start', 'hm_end', 'km_start', 'km_end', 'fuel_used'];
    if (numericFields.includes(field) && typeof value === 'string') {
      processedValue = filterNumericInput(value);
    }
    
    // Capitalize operator name
    if (field === 'operator_name' && typeof value === 'string') {
      processedValue = capitalizeWords(value);
    }
    
    updated[index] = { ...updated[index], [field]: processedValue };
    
    // Jika user mengubah status secara manual, simpan ke previous_status
    if (field === 'status' && typeof value === 'string') {
      updated[index] = { ...updated[index], previous_status: value as any };
    }
    
    // Auto-update status berdasarkan input (kecuali jika field adalah status itu sendiri)
    if (["hm_start", "hm_end", "km_start", "km_end", "operator_name"].includes(field)) {
      updated[index] = { ...updated[index], status: calculateAutoStatus(updated[index]) };
    }
    
    onChange(updated);
  }, [equipments, onChange, calculateAutoStatus, capitalizeWords]);

  // Toggle HM Pending - preserve existing values
  const toggleHMPending = useCallback((index: number) => {
    saveToHistory(equipments);
    const updated = [...equipments];
    const newPending = !updated[index].hm_pending;
    updated[index] = { 
      ...updated[index], 
      hm_pending: newPending,
    };
    // Auto-update status
    updated[index] = { ...updated[index], status: calculateAutoStatus(updated[index]) };
    onChange(updated);
  }, [equipments, onChange, saveToHistory, calculateAutoStatus]);

  // Toggle Fuel Pending - preserve existing values
  const toggleFuelPending = useCallback((index: number) => {
    saveToHistory(equipments);
    const updated = [...equipments];
    updated[index] = { 
      ...updated[index], 
      fuel_pending: !updated[index].fuel_pending,
    };
    onChange(updated);
  }, [equipments, onChange, saveToHistory]);

  // Toggle KM Pending - preserve existing values
  const toggleKMPending = useCallback((index: number) => {
    saveToHistory(equipments);
    const updated = [...equipments];
    const newPending = !updated[index].km_pending;
    updated[index] = { 
      ...updated[index], 
      km_pending: newPending,
    };
    // Auto-update status
    updated[index] = { ...updated[index], status: calculateAutoStatus(updated[index]) };
    onChange(updated);
  }, [equipments, onChange, saveToHistory, calculateAutoStatus]);

  // Toggle Operator Pending
  const toggleOperatorPending = useCallback((index: number) => {
    saveToHistory(equipments);
    const updated = [...equipments];
    updated[index] = { 
      ...updated[index], 
      operator_pending: !updated[index].operator_pending,
    };
    onChange(updated);
  }, [equipments, onChange, saveToHistory]);

  // Add new equipment row - save history for bulk action
  const addEquipment = useCallback(() => {
    saveToHistory(equipments);
    const newEquipment: EquipmentLogInput = {
      equipment_name: '',
      equipment_code: '',
      operator_name: '',
      hm_start: '',
      hm_end: '',
      km_start: '',
      km_end: '',
      fuel_used: '',
      status: 'standby', // Default standby
      notes: '',
      uses_hm: true,
      uses_km: false,
      uses_fuel: true,
      hm_pending: false,
      fuel_pending: false,
    };
    onChange([...equipments, newEquipment]);
    
    // Focus the new row after render
    setTimeout(() => {
      focusCell(equipments.length, 'hm_start');
    }, 100);
  }, [equipments, onChange, focusCell, saveToHistory]);

  // Delete equipment row - save history for bulk action
  const deleteEquipment = useCallback((index: number) => {
    saveToHistory(equipments);
    const updated = equipments.filter((_, i) => i !== index);
    onChange(updated);
  }, [equipments, onChange, saveToHistory]);

  // Duplicate equipment row with double-tap confirmation
  const duplicateEquipment = useCallback(async (index: number) => {
    const now = Date.now();
    const source = equipments[index];
    const equipName = source.equipment_code || source.equipment_name;
    
    // Check if second tap within 3 seconds
    if (pendingDuplicate && pendingDuplicate.index === index && (now - pendingDuplicate.timestamp) < 3000) {
      setPendingDuplicate(null);
      saveToHistory(equipments);
      const duplicate: EquipmentLogInput = {
        equipment_name: source.equipment_name,
        equipment_code: source.equipment_code,
        operator_name: '',
        hm_start: '',
        hm_end: '',
        km_start: '',
        km_end: '',
        fuel_used: '',
        notes: '',
        status: 'standby',
        uses_hm: source.uses_hm,
        uses_km: source.uses_km,
        uses_fuel: source.uses_fuel,
        is_production: source.is_production,
        hm_pending: false,
        km_pending: false,
        fuel_pending: false,
        _isDuplicate: true,
      };
      const updated = [...equipments];
      updated.splice(index + 1, 0, duplicate);
      onChange(updated);
      setTimeout(() => focusCell(index + 1, 'operator_name'), 100);
      return;
    }
    
    // First tap - show toast info (works on mobile too)
    setPendingDuplicate({ index, timestamp: now });
    const { toast } = await import('sonner');
    toast.info(`Tekan sekali lagi untuk duplikat ${equipName}`, {
      description: 'Berguna jika unit ini punya >1 operator/shift.',
      duration: 3000,
    });
    setTimeout(() => {
      setPendingDuplicate(prev => {
        if (prev && prev.index === index && prev.timestamp === now) return null;
        return prev;
      });
    }, 3000);
  }, [equipments, onChange, saveToHistory, focusCell, pendingDuplicate]);

  // Calculate totals
  const totals = useMemo(() => {
    let totalHM = 0;
    let totalKM = 0;
    let totalFuel = 0;

    equipments.forEach(eq => {
      if (eq.uses_hm !== false && eq.hm_start && eq.hm_end && !eq.hm_pending) {
        const hmDiff = parseIndonesianNumber(String(eq.hm_end)) - parseIndonesianNumber(String(eq.hm_start));
        if (hmDiff > 0) totalHM += hmDiff;
      }
      if (eq.uses_km && eq.km_start && eq.km_end && !eq.km_pending) {
        const kmDiff = parseIndonesianNumber(String(eq.km_end)) - parseIndonesianNumber(String(eq.km_start));
        if (kmDiff > 0) totalKM += kmDiff;
      }
      if (eq.uses_fuel !== false && eq.fuel_used && !eq.fuel_pending) {
        totalFuel += parseIndonesianNumber(String(eq.fuel_used));
      }
    });

    return { totalHM, totalKM, totalFuel };
  }, [equipments]);

  // Check if any equipment uses KM
  const hasKMEquipment = equipments.some(eq => eq.uses_km);

  // Detect duplicates for visual warnings
  const duplicateDetection = useMemo(() => detectDuplicates(equipments), [equipments]);

  // sortedEquipments & sortedToOriginalIndex sudah didefinisikan di atas (sebelum handleCellPaste)

  // Register input ref
  const registerRef = useCallback((rowIndex: number, field: EditableField) => (el: HTMLInputElement | null) => {
    const key = getCellKey(rowIndex, field);
    if (el) {
      inputRefs.current.set(key, el);
    } else {
    inputRefs.current.delete(key);
    }
  }, []);

  // Auto-focus ke cell pertama saat komponen dimuat (Operator baris pertama)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (sortedEquipments.length > 0) {
        focusCell(0, "operator_name");
      }
    }, 150);
    return () => clearTimeout(timer);
  }, []); // Hanya sekali saat mount

  return (
    <Card className="border-2 border-primary/20">
      <CardHeader className="pb-3 bg-primary/5">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <TableProperties className="h-5 w-5 text-primary" />
            Mode Input Cepat
            <Badge variant="secondary" className="text-xs">Excel-style</Badge>
          </div>
          <div className="flex items-center gap-2">
            {/* Undo/Redo buttons */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button 
                    type="button"
                    variant="outline" 
                    size="sm" 
                    onClick={undo}
                    disabled={!canUndo}
                    className="h-8 w-8 p-0"
                  >
                    <Undo2 className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Undo (Ctrl+Z)</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button 
                    type="button"
                    variant="outline" 
                    size="sm" 
                    onClick={redo}
                    disabled={!canRedo}
                    className="h-8 w-8 p-0"
                  >
                    <Redo2 className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Redo (Ctrl+Y)</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Button type="button" variant="outline" size="sm" onClick={() => setShowImportModal(true)}>
              <FileSpreadsheet className="h-4 w-4 mr-1" />
              Import Excel
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={addEquipment}>
              <Plus className="h-4 w-4 mr-1" />
              Tambah Alat
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        {/* Instructions */}
        <div className="p-3 bg-blue-50 rounded-lg border border-blue-100 text-sm space-y-2">
          <p className="font-medium text-blue-900">Cara Penggunaan:</p>
          <ul className="text-blue-800 text-xs space-y-1 list-disc list-inside">
            <li>Copy dari Excel → Klik cell → <strong>Ctrl+V</strong> langsung paste ke kanan</li>
            <li>Paste banyak baris akan mengisi ke bawah otomatis</li>
            <li><strong>Tab</strong>: pindah ke kolom berikutnya, <strong>Enter</strong>: pindah ke baris berikutnya</li>
            <li><strong>Ctrl+Z</strong>: Undo, <strong>Ctrl+Y</strong>: Redo</li>
            <li>Klik badge <strong>"HM Pending"</strong> atau <strong>"BBM Pending"</strong> untuk toggle</li>
          </ul>
        </div>

        {/* Paste status notification */}
        {pasteStatus && (
          <div className="p-2 bg-green-50 rounded-lg border border-green-200 text-sm text-green-700 flex items-center gap-2">
            <Check className="h-4 w-4" />
            Berhasil paste {pasteStatus.count} data ke kolom {pasteStatus.field}
          </div>
        )}

        {/* Summary row */}
        <div className="flex flex-wrap gap-4 p-3 bg-muted/50 rounded-lg">
          <div className="text-sm">
            <span className="text-muted-foreground">Total Jam:</span>{" "}
            <span className="font-bold text-primary">{formatIndonesianDecimal(totals.totalHM, 2)} jam</span>
          </div>
          {hasKMEquipment && (
            <div className="text-sm">
              <span className="text-muted-foreground">Total KM:</span>{" "}
              <span className="font-bold text-blue-600">{formatIndonesianDecimal(totals.totalKM, 1)} km</span>
            </div>
          )}
          <div className="text-sm">
            <span className="text-muted-foreground">Total BBM Terisi:</span>{" "}
            <span className="font-bold text-green-600">{totals.totalFuel.toLocaleString("id-ID")} L</span>
          </div>
          <div className="text-sm">
            <span className="text-muted-foreground">Jumlah Alat:</span>{" "}
            <span className="font-bold">{equipments.filter(isProductionEquipment).length}</span>
          </div>
        </div>

        {/* Quick Input Table */}
        <ScrollArea className="w-full whitespace-nowrap rounded-md border">
          <Table ref={tableRef}>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="text-xs font-medium w-8 text-center sticky left-0 bg-muted/50 z-10">No</TableHead>
                <TableHead className="text-xs font-medium min-w-[120px] sticky left-8 bg-muted/50 z-10">Nama Alat</TableHead>
                <TableHead className="text-xs font-medium w-[80px]">Kode</TableHead>
                <TableHead className="text-xs font-medium min-w-[120px]">Operator</TableHead>
                <TableHead className="text-xs font-medium min-w-[100px]">HM Awal</TableHead>
                <TableHead className="text-xs font-medium min-w-[100px]">HM Akhir</TableHead>
                <TableHead className="text-xs font-medium w-[80px] text-center bg-amber-50">Total Jam</TableHead>
                {hasKMEquipment && (
                  <>
                    <TableHead className="text-xs font-medium min-w-[100px]">KM Awal</TableHead>
                    <TableHead className="text-xs font-medium min-w-[100px]">KM Akhir</TableHead>
                    <TableHead className="text-xs font-medium w-[80px] text-center bg-blue-50">Total KM</TableHead>
                  </>
                )}
                <TableHead className="text-xs font-medium min-w-[90px]">BBM Terisi</TableHead>
                <TableHead className="text-xs font-medium w-[100px]">Status</TableHead>
                <TableHead className="text-xs font-medium w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
            {sortedEquipments.map((eq, visualIndex) => {
                // Get original index for data operations
                const originalIndex = sortedToOriginalIndex[visualIndex];
                
                // Force uses_hm = true for DT and EXC (even if database says false)
                const equipCode = (eq.equipment_code || "").toUpperCase();
                const isDumpTruck = equipCode.startsWith("DT") || equipCode.includes(" DT");
                const isExcavator = equipCode.startsWith("EXC") || equipCode.includes(" EXC");
                const usesHM = isDumpTruck || isExcavator ? true : eq.uses_hm !== false;
                const usesKM = isDumpTruck ? true : eq.uses_km === true;
                const usesFuel = eq.uses_fuel !== false;
                
                // Calculate totals
                const hmTotal = usesHM && eq.hm_start && eq.hm_end && !eq.hm_pending
                  ? parseIndonesianNumber(String(eq.hm_end)) - parseIndonesianNumber(String(eq.hm_start))
                  : null;
                const kmTotal = usesKM && eq.km_start && eq.km_end && !eq.km_pending
                  ? parseIndonesianNumber(String(eq.km_end)) - parseIndonesianNumber(String(eq.km_start))
                  : null;

                const isActiveRow = activeCell?.rowIndex === visualIndex;

                return (
                  <TableRow key={`${originalIndex}-${eq.equipment_code}`} className={cn("hover:bg-muted/30", isActiveRow && "bg-primary/5")}>
                    <TableCell className="text-xs text-center text-muted-foreground sticky left-0 bg-background z-10">
                      {(() => {
                        const code = (eq.equipment_code || '').toLowerCase().trim();
                        const prevEq = visualIndex > 0 ? sortedEquipments[visualIndex - 1] : null;
                        const isContinuation = prevEq && code && (prevEq.equipment_code || '').toLowerCase().trim() === code;
                        return isContinuation ? (
                          <span className="text-muted-foreground text-[10px]">↳</span>
                        ) : (
                          visualIndex + 1
                        );
                      })()}
                    </TableCell>
                    <TableCell className="text-xs font-medium sticky left-8 bg-background z-10">
                      <div className="flex flex-col gap-1">
                        <span>{eq.equipment_name || <span className="text-muted-foreground italic">Belum diisi</span>}</span>
                        <div className="flex gap-1">
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Badge 
                                  variant="outline" 
                                  className={cn(
                                    "text-[9px] cursor-pointer transition-colors",
                                    eq.hm_pending 
                                      ? "border-amber-400 bg-amber-50 text-amber-600" 
                                      : "border-gray-300 text-gray-400 hover:border-amber-400 hover:text-amber-600"
                                  )}
                                  onClick={() => toggleHMPending(originalIndex)}
                                >
                                  <Clock className="h-2.5 w-2.5 mr-0.5" />
                                  HM
                                </Badge>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>{eq.hm_pending ? 'HM Pending aktif - Klik untuk nonaktifkan' : 'Klik untuk set HM Pending'}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                          {eq.uses_km && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Badge 
                                    variant="outline" 
                                    className={cn(
                                      "text-[9px] cursor-pointer transition-colors",
                                      eq.km_pending 
                                        ? "border-blue-400 bg-blue-50 text-blue-600" 
                                        : "border-gray-300 text-gray-400 hover:border-blue-400 hover:text-blue-600"
                                    )}
                                    onClick={() => toggleKMPending(originalIndex)}
                                  >
                                    <Car className="h-2.5 w-2.5 mr-0.5" />
                                    KM
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>{eq.km_pending ? 'KM Pending aktif - Klik untuk nonaktifkan' : 'Klik untuk set KM Pending'}</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Badge 
                                  variant="outline" 
                                  className={cn(
                                    "text-[9px] cursor-pointer transition-colors",
                                    eq.fuel_pending 
                                      ? "border-green-400 bg-green-50 text-green-600" 
                                      : "border-gray-300 text-gray-400 hover:border-green-400 hover:text-green-600"
                                  )}
                                  onClick={() => toggleFuelPending(originalIndex)}
                                >
                                  <Fuel className="h-2.5 w-2.5 mr-0.5" />
                                  BBM
                                </Badge>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>{eq.fuel_pending ? 'BBM Pending aktif - Klik untuk nonaktifkan' : 'Klik untuk set BBM Pending'}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Badge 
                                  variant="outline" 
                                  className={cn(
                                    "text-[9px] cursor-pointer transition-colors",
                                    eq.operator_pending 
                                      ? "border-purple-400 bg-purple-50 text-purple-600" 
                                      : "border-gray-300 text-gray-400 hover:border-purple-400 hover:text-purple-600"
                                  )}
                                  onClick={() => toggleOperatorPending(originalIndex)}
                                >
                                  OP
                                </Badge>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>{eq.operator_pending ? 'Operator Pending aktif - Klik untuk nonaktifkan' : 'Klik untuk set Operator Pending'}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {eq.equipment_code || "-"}
                    </TableCell>
                    <TableCell className="p-1">
                      <div className="relative">
                        <Input
                          ref={registerRef(visualIndex, "operator_name")}
                          type="text"
                          value={eq.operator_name || ""}
                          onChange={(e) => updateField(originalIndex, "operator_name", e.target.value)}
                          onPaste={(e) => handleCellPaste(e, visualIndex, "operator_name")}
                          onKeyDown={(e) => handleKeyDown(e, visualIndex, "operator_name")}
                          onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "operator_name" })}
                          disabled={eq.operator_pending}
                          placeholder={eq.operator_pending ? "Pending" : "Nama"}
                          className={cn(
                            "h-7 text-xs",
                            eq.operator_pending && "opacity-50 bg-purple-50",
                            activeCell?.rowIndex === visualIndex && activeCell?.field === "operator_name" && "ring-2 ring-primary",
                            // Red border for operator duplicates
                            duplicateDetection[originalIndex]?.some(d => d.type === 'operator') && 
                              "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                          )}
                        />
                        {duplicateDetection[originalIndex]?.some(d => d.type === 'operator') && (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <AlertTriangle className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-red-500" />
                              </TooltipTrigger>
                              <TooltipContent className="bg-red-50 border-red-200 text-red-800 max-w-[250px]">
                                <p className="text-xs">{duplicateDetection[originalIndex]?.find(d => d.type === 'operator')?.message}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="p-1">
                      <div className="relative">
                        <Input
                          ref={registerRef(visualIndex, "hm_start")}
                          type="text"
                          inputMode="decimal"
                          value={eq.hm_pending ? "" : (eq.hm_start || "")}
                          onChange={(e) => updateField(originalIndex, "hm_start", e.target.value)}
                          onPaste={(e) => handleCellPaste(e, visualIndex, "hm_start")}
                          onKeyDown={(e) => handleKeyDown(e, visualIndex, "hm_start")}
                          onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "hm_start" })}
                          disabled={!usesHM || eq.hm_pending}
                          placeholder={eq.hm_pending ? "Pending" : "0,00"}
                          className={cn(
                            "h-7 text-xs",
                            !usesHM && "bg-muted",
                            eq.hm_pending && "opacity-50 bg-amber-50",
                            activeCell?.rowIndex === visualIndex && activeCell?.field === "hm_start" && "ring-2 ring-primary",
                            // Red border for HM duplicates
                            duplicateDetection[originalIndex]?.some(d => d.type === 'hm') && 
                              "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                          )}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="p-1">
                      <div className="relative">
                        <Input
                          ref={registerRef(visualIndex, "hm_end")}
                          type="text"
                          inputMode="decimal"
                          value={eq.hm_pending ? "" : (eq.hm_end || "")}
                          onChange={(e) => updateField(originalIndex, "hm_end", e.target.value)}
                          onPaste={(e) => handleCellPaste(e, visualIndex, "hm_end")}
                          onKeyDown={(e) => handleKeyDown(e, visualIndex, "hm_end")}
                          onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "hm_end" })}
                          disabled={!usesHM || eq.hm_pending}
                          placeholder={eq.hm_pending ? "Pending" : "0,00"}
                          className={cn(
                            "h-7 text-xs",
                            !usesHM && "bg-muted",
                            eq.hm_pending && "opacity-50 bg-amber-50",
                            activeCell?.rowIndex === visualIndex && activeCell?.field === "hm_end" && "ring-2 ring-primary",
                            // Red border for HM duplicates
                            duplicateDetection[originalIndex]?.some(d => d.type === 'hm') && 
                              "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                          )}
                        />
                        {duplicateDetection[originalIndex]?.some(d => d.type === 'hm') && (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <AlertTriangle className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-red-500" />
                              </TooltipTrigger>
                              <TooltipContent className="bg-red-50 border-red-200 text-red-800 max-w-[250px]">
                                <p className="text-xs">{duplicateDetection[originalIndex]?.find(d => d.type === 'hm')?.message}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className={cn(
                      "text-xs text-center font-mono font-semibold bg-amber-50",
                      hmTotal !== null && hmTotal > 0 ? "text-amber-700" : "text-muted-foreground"
                    )}>
                      {eq.hm_pending ? (
                        <span className="text-amber-600 text-[10px]">Pending</span>
                      ) : hmTotal !== null ? (
                        formatIndonesianDecimal(hmTotal, 2)
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    {hasKMEquipment && (
                      <>
                        <TableCell className="p-1">
                          <div className="relative">
                            <Input
                              ref={registerRef(visualIndex, "km_start")}
                              type="text"
                              inputMode="decimal"
                              value={eq.km_pending ? "" : (eq.km_start || "")}
                              onChange={(e) => updateField(originalIndex, "km_start", e.target.value)}
                              onPaste={(e) => handleCellPaste(e, visualIndex, "km_start")}
                              onKeyDown={(e) => handleKeyDown(e, visualIndex, "km_start")}
                              onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "km_start" })}
                              disabled={!usesKM || eq.km_pending}
                              placeholder={eq.km_pending ? "Pending" : "0"}
                              className={cn(
                                "h-7 text-xs", 
                                !usesKM && "bg-muted",
                                activeCell?.rowIndex === visualIndex && activeCell?.field === "km_start" && "ring-2 ring-primary",
                                // Red border for KM duplicates
                                duplicateDetection[originalIndex]?.some(d => d.type === 'km') && 
                                  "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                              )}
                            />
                          </div>
                        </TableCell>
                        <TableCell className="p-1">
                          <div className="relative">
                            <Input
                              ref={registerRef(visualIndex, "km_end")}
                              type="text"
                              inputMode="decimal"
                              value={eq.km_pending ? "" : (eq.km_end || "")}
                              onChange={(e) => updateField(originalIndex, "km_end", e.target.value)}
                              onPaste={(e) => handleCellPaste(e, visualIndex, "km_end")}
                              onKeyDown={(e) => handleKeyDown(e, visualIndex, "km_end")}
                              onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "km_end" })}
                              disabled={!usesKM || eq.km_pending}
                              placeholder={eq.km_pending ? "Pending" : "0"}
                              className={cn(
                                "h-7 text-xs", 
                                !usesKM && "bg-muted",
                                activeCell?.rowIndex === visualIndex && activeCell?.field === "km_end" && "ring-2 ring-primary",
                                // Red border for KM duplicates
                                duplicateDetection[originalIndex]?.some(d => d.type === 'km') && 
                                  "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                              )}
                            />
                            {duplicateDetection[originalIndex]?.some(d => d.type === 'km') && (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <AlertTriangle className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-red-500" />
                                  </TooltipTrigger>
                                  <TooltipContent className="bg-red-50 border-red-200 text-red-800 max-w-[250px]">
                                    <p className="text-xs">{duplicateDetection[originalIndex]?.find(d => d.type === 'km')?.message}</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className={cn(
                          "text-xs text-center font-mono font-semibold bg-blue-50",
                          kmTotal !== null && kmTotal > 0 ? "text-blue-700" : "text-muted-foreground"
                        )}>
                          {eq.km_pending ? (
                            <span className="text-blue-600 text-[10px]">Pending</span>
                          ) : usesKM && kmTotal !== null ? formatIndonesianDecimal(kmTotal, 1) : "-"}
                        </TableCell>
                      </>
                    )}
                    <TableCell className="p-1">
                      <Input
                        ref={registerRef(visualIndex, "fuel_used")}
                        type="text"
                        inputMode="decimal"
                        value={eq.fuel_pending ? "" : (eq.fuel_used || "")}
                        onChange={(e) => updateField(originalIndex, "fuel_used", e.target.value)}
                        onPaste={(e) => handleCellPaste(e, visualIndex, "fuel_used")}
                        onKeyDown={(e) => handleKeyDown(e, visualIndex, "fuel_used")}
                        onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "fuel_used" })}
                        disabled={!usesFuel || eq.fuel_pending}
                        placeholder={eq.fuel_pending ? "Pending" : "0"}
                        className={cn(
                          "h-7 text-xs",
                          !usesFuel && "bg-muted",
                          eq.fuel_pending && "opacity-50 bg-green-50",
                          activeCell?.rowIndex === visualIndex && activeCell?.field === "fuel_used" && "ring-2 ring-primary"
                        )}
                      />
                    </TableCell>
                    <TableCell className="p-1">
                      <Select 
                        value={eq.status} 
                        onValueChange={(value) => updateField(originalIndex, "status", value)}
                      >
                        <SelectTrigger className="h-7 text-xs w-[90px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                              <div className="flex items-center gap-1">
                                <span className={`w-2 h-2 rounded-full ${opt.color}`} />
                                {opt.label}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="p-1">
                      <div className="flex items-center gap-0.5">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className={cn(
                                  "h-7 w-7",
                                  pendingDuplicate?.index === originalIndex
                                    ? "text-amber-600 bg-amber-50 hover:bg-amber-100 animate-pulse"
                                    : "text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                )}
                                onClick={() => duplicateEquipment(originalIndex)}
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p className="text-xs">
                                {pendingDuplicate?.index === originalIndex
                                  ? `Tekan sekali lagi untuk duplikat ${eq.equipment_code || eq.equipment_name}`
                                  : "Tekan 2x untuk duplikat (operator/HM berbeda, unit sama)"}
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        {/* Only show delete for duplicate rows (not first occurrence of each equipment_code) */}
                        {(() => {
                          const code = (eq.equipment_code || eq.equipment_name).toLowerCase().trim();
                          const firstIdx = equipments.findIndex(e => 
                            (e.equipment_code || e.equipment_name).toLowerCase().trim() === code
                          );
                          const isDuplicate = firstIdx !== originalIndex;
                          return isDuplicate ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                              onClick={() => deleteEquipment(originalIndex)}
                              title="Hapus duplikat"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          ) : null;
                        })()}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>

        {/* Add equipment button at bottom */}
        {equipments.length > 0 && (
          <Button 
            type="button"
            variant="outline" 
            className="w-full border-dashed" 
            onClick={addEquipment}
          >
            <Plus className="h-4 w-4 mr-2" />
            Tambah Alat Baru
          </Button>
        )}

        {/* Note about limitations */}
        {equipments.length === 0 && (
          <div className="p-4 text-center text-muted-foreground border-2 border-dashed rounded-lg">
            <AlertCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Belum ada alat.</p>
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={addEquipment}>
              <Plus className="h-4 w-4 mr-1" />
              Tambah Alat Pertama
            </Button>
          </div>
        )}
      </CardContent>
      
      {/* Excel Import Modal */}
      <ExcelImportModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        equipments={equipments}
        onApply={(updated) => {
          saveToHistory(equipments);
          onChange(updated);
        }}
      />
    </Card>
  );
}
