import React, { useState, useRef, useCallback, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { parseIndonesianNumber, formatIndonesianDecimal } from "@/lib/indonesianNumber";
import { cn } from "@/lib/utils";
import { 
  Package, 
  Plus,
  Trash2,
  Fuel,
  Check,
  AlertTriangle,
  HelpCircle,
  Wrench,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Eraser,
  Copy,
} from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Checkbox } from "@/components/ui/checkbox";
import type { EquipmentPreset, EquipmentSubmission } from "@/types/shareableLink";
import { AddEquipmentDialog } from "./AddEquipmentDialog";

// Existing equipment log entry (from previous submissions)
interface ExistingEquipmentLog {
  equipment_name: string;
  equipment_code: string | null;
  operator_name: string | null;
  hm_start: number | null;
  hm_end: number | null;
  km_start: number | null;
  km_end: number | null;
  fuel_filled: number | null;
  is_production: boolean | null;
  fuel_hm_end: number | null;
  fuel_km_end: number | null;
  fuel_fill_start_time: string | null;
  fuel_fill_end_time: string | null;
  hm_pending?: boolean | null;
  km_pending?: boolean | null;
  fuel_pending?: boolean | null;
  status?: string | null;
}

// Prefilled value snapshot for an equipment row
export interface PrefilledEquipmentValues {
  operator_name?: string;
  hm_start?: number;
  hm_end?: number;
  km_start?: number;
  km_end?: number;
  fuel_used?: number;
  hm_pending?: boolean;
  km_pending?: boolean;
  fuel_pending?: boolean;
  // Fuelman-specific fields (from pending_submissions)
  fuel_hm_end?: number;
  fuel_km_end?: number;
  fuel_fill_start_time?: string;
  fuel_fill_end_time?: string;
}

interface PublicEquipmentTableProps {
  presets: EquipmentPreset[];
  equipmentData: EquipmentSubmission[];
  onDataChange: (data: EquipmentSubmission[]) => void;
  showNonProductionSection?: boolean;
  isReadOnly?: boolean;
  // Link type for column visibility control
  linkType?: 'production' | 'hm_km' | 'fuel' | 'full';
  // Shift for filtering time options
  shift?: 'pagi' | 'malam';
  // Privacy mode - hide columns based on allowed_fields
  showFuelColumn?: boolean; // Show BBM column (default: true)
  showStatusColumn?: boolean; // Show Status column (default: true)
  showHMColumns?: boolean; // Show HM columns (default: true)
  showOperatorColumn?: boolean; // Show Operator column (default: true)
  // Existing equipment data for pre-fill hints
  existingEquipmentLogs?: ExistingEquipmentLog[];
  existingTotals?: {
    totalHM: number;
    totalKM: number;
    totalFuel: number;
  };
  // Prefilled values tracking
  prefilledValues?: Record<string, PrefilledEquipmentValues>;
  dirtyEquipmentKeys?: Set<string>;
  onRestoreRow?: (equipmentKey: string) => void;
  onRestoreAll?: () => void;
  onClearAll?: () => void;
}

type EditableField = "operator_name" | "hm_start" | "hm_end" | "km_start" | "km_end" | "fuel_used" | "fuel_hm_end" | "fuel_km_end";

interface CellRef {
  rowIndex: number;
  field: EditableField;
}

// Column order for navigation (fuel-specific columns added after fuel_used)
const COLUMN_ORDER: EditableField[] = ["operator_name", "hm_start", "hm_end", "km_start", "km_end", "fuel_used", "fuel_hm_end", "fuel_km_end"];

// Time options for fuel fill filtered by shift
const getFuelTimeOptions = (shift?: 'pagi' | 'malam'): string[] => {
  const times: string[] = [];
  if (shift === 'pagi') {
    // Pagi: 06:00-18:00
    for (let i = 0; i < 25; i++) {
      const totalMinutes = 6 * 60 + i * 30;
      const h = Math.floor(totalMinutes / 60).toString().padStart(2, '0');
      const m = (totalMinutes % 60).toString().padStart(2, '0');
      times.push(`${h}:${m}`);
    }
  } else if (shift === 'malam') {
    // Malam: 18:00-06:00
    for (let i = 0; i < 25; i++) {
      const totalMinutes = (18 * 60 + i * 30) % (24 * 60);
      const h = Math.floor(totalMinutes / 60).toString().padStart(2, '0');
      const m = (totalMinutes % 60).toString().padStart(2, '0');
      times.push(`${h}:${m}`);
    }
  } else {
    // All times (fallback)
    for (let i = 0; i < 48; i++) {
      const totalMinutes = (6 * 60 + i * 30) % (24 * 60);
      const h = Math.floor(totalMinutes / 60).toString().padStart(2, '0');
      const m = (totalMinutes % 60).toString().padStart(2, '0');
      times.push(`${h}:${m}`);
    }
  }
  return times;
};

// Status options
const STATUS_OPTIONS = [
  { value: 'operasi', label: 'Operasi', color: 'bg-green-100 text-green-700' },
  { value: 'standby', label: 'Standby', color: 'bg-gray-100 text-gray-700' },
  { value: 'breakdown', label: 'Rusak', color: 'bg-red-100 text-red-700' },
  { value: 'maintenance', label: 'Maintenance', color: 'bg-amber-100 text-amber-700' },
];

// Helper to capitalize words
const capitalizeWords = (str: string): string => {
  if (!str) return str;
  return str.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
};

// Production equipment keywords - these cannot be added manually
const PRODUCTION_KEYWORDS = ['dt', 'exc', 'grader', 'compact'];

const isProductionKeyword = (name: string): boolean => {
  const lower = (name || '').toLowerCase();
  return PRODUCTION_KEYWORDS.some(kw => lower.includes(kw));
};

export function PublicEquipmentTable({ 
  presets, 
  equipmentData, 
  onDataChange, 
  showNonProductionSection = true,
  isReadOnly = false,
  linkType = 'full',
  showFuelColumn: showFuelColumnProp,
  showStatusColumn = true,
  showHMColumns: showHMColumnsProp,
  showOperatorColumn: showOperatorColumnProp,
  existingEquipmentLogs = [],
  existingTotals,
  prefilledValues = {},
  dirtyEquipmentKeys,
  onRestoreRow,
  onRestoreAll,
  onClearAll,
  shift,
}: PublicEquipmentTableProps) {
  const [pasteStatus, setPasteStatus] = useState<{ field: string; count: number } | null>(null);
  const [activeCell, setActiveCell] = useState<CellRef | null>(null);
  const [isTable2Open, setIsTable2Open] = useState(false);
  const [manualNameWarning, setManualNameWarning] = useState<Record<number, string>>({});
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  // Fuel mode: track selected non-production items (opt-in via checkbox)
  const [selectedNonProdKeys, setSelectedNonProdKeys] = useState<Set<string>>(new Set());
  // Double-tap duplicate state
  const [pendingDuplicate, setPendingDuplicate] = useState<{ index: number; timestamp: number } | null>(null);
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const tableRef = useRef<HTMLTableElement>(null);
  
  // Derive visibility from linkType with prop overrides
  const showFuelColumn = showFuelColumnProp ?? (linkType === 'fuel' || linkType === 'full');
  const showHMColumns = showHMColumnsProp ?? (linkType === 'hm_km' || linkType === 'full');
  const showOperatorColumn = showOperatorColumnProp ?? (linkType === 'hm_km' || linkType === 'full');

  // Separate preset (Table 1 - production only) vs manual (Table 2) equipment
  const isPresetEquipment = useCallback((eq: EquipmentSubmission): boolean => {
    return presets.some(p => 
      p.equipment_name === eq.equipment_name || p.equipment_code === eq.equipment_code
    );
  }, [presets]);

  // Filter presets to production-only using is_production flag from category settings
  const productionPresets = useMemo(() => 
    presets.filter(p => p.is_production !== false),
    [presets]
  );

  // Non-production presets (BBM/Unit Pendukung)
  const nonProductionPresets = useMemo(() =>
    presets.filter(p => p.is_production === false),
    [presets]
  );

  const isProductionPresetEquipment = useCallback((eq: EquipmentSubmission): boolean => {
    return productionPresets.some(p => 
      p.equipment_name === eq.equipment_name || (p.equipment_code && p.equipment_code === eq.equipment_code)
    );
  }, [productionPresets]);

  const presetEquipmentData = useMemo(() => 
    equipmentData.filter(eq => isProductionPresetEquipment(eq)),
    [equipmentData, isProductionPresetEquipment]
  );

  // Non-production preset equipment data (Genset, Pompa, etc. from presets)
  const nonProductionPresetData = useMemo(() =>
    equipmentData.filter(eq => {
      const isNonProdPreset = nonProductionPresets.some(p =>
        p.equipment_name === eq.equipment_name || (p.equipment_code && p.equipment_code === eq.equipment_code)
      );
      return isNonProdPreset;
    }),
    [equipmentData, nonProductionPresets]
  );

  const manualEquipmentData = useMemo(() => 
    equipmentData.filter(eq => !isPresetEquipment(eq)),
    [equipmentData, isPresetEquipment]
  );

  // Get ref key for a cell
  const getCellKey = (rowIndex: number, field: EditableField) => `${rowIndex}-${field}`;

  // Register input refs
  const registerRef = useCallback((rowIndex: number, field: EditableField) => (el: HTMLInputElement | null) => {
    const key = getCellKey(rowIndex, field);
    if (el) {
      inputRefs.current.set(key, el);
    } else {
      inputRefs.current.delete(key);
    }
  }, []);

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

  // Check if field is disabled for equipment
  const isFieldDisabled = useCallback((eq: EquipmentSubmission, field: EditableField): boolean => {
    if (field === 'hm_start' || field === 'hm_end') {
      return eq.uses_hm === false || (eq as any).hm_pending === true;
    }
    if (field === 'km_start' || field === 'km_end') {
      return eq.uses_km !== true || (eq as any).km_pending === true;
    }
    if (field === 'fuel_used') {
      return eq.uses_fuel === false || (eq as any).fuel_pending === true;
    }
    if (field === 'operator_name') {
      return (eq as any).operator_pending === true;
    }
    if (field === 'fuel_hm_end') {
      return eq.uses_hm === false;
    }
    if (field === 'fuel_km_end') {
      return eq.uses_km !== true;
    }
    return false;
  }, []);

  // Get available columns (respects privacy settings)
  const getAvailableColumns = useCallback((): EditableField[] => {
    const hasKM = presetEquipmentData.some(eq => eq.uses_km);
    return COLUMN_ORDER.filter(col => {
      if (col === 'km_start' || col === 'km_end') return hasKM;
      if (col === 'fuel_used') return showFuelColumn;
      if (col === 'fuel_hm_end' || col === 'fuel_km_end') return linkType === 'fuel';
      return true;
    });
  }, [presetEquipmentData, showFuelColumn, linkType]);

  // Move to next cell
  const moveToNextCell = useCallback((currentRow: number, currentField: EditableField, direction: 'right' | 'down' = 'right') => {
    const availableColumns = getAvailableColumns();
    const currentColIndex = availableColumns.indexOf(currentField);
    const maxRow = presetEquipmentData.length - 1;
    
    if (direction === 'right') {
      if (currentColIndex < availableColumns.length - 1) {
        const nextField = availableColumns[currentColIndex + 1];
        const equipment = presetEquipmentData[currentRow];
        const isNextFieldDisabled = isFieldDisabled(equipment, nextField);
        
        if (isNextFieldDisabled) {
          moveToNextCell(currentRow, nextField, 'right');
        } else {
          focusCell(currentRow, nextField);
        }
      } else if (currentRow < maxRow) {
        focusCell(currentRow + 1, availableColumns[0]);
      }
    } else {
      if (currentRow < maxRow) {
        focusCell(currentRow + 1, currentField);
      }
    }
  }, [getAvailableColumns, presetEquipmentData, focusCell, isFieldDisabled]);

  // Update field value
  // Filter non-numeric characters for HM/KM/BBM fields
  const filterNumericInput = useCallback((value: string): string => {
    return value.replace(/[^0-9.,\-]/g, '');
  }, []);

  const updateField = useCallback((originalIndex: number, field: keyof EquipmentSubmission, value: string | number | boolean | undefined) => {
    const updated = [...equipmentData];
    let processedValue = value;
    
    // Filter numeric fields
    const numericFields: (keyof EquipmentSubmission)[] = ['hm_start', 'hm_end', 'km_start', 'km_end', 'fuel_used', 'fuel_hm_end', 'fuel_km_end'];
    if (numericFields.includes(field) && typeof value === 'string') {
      processedValue = filterNumericInput(value);
    }
    
    if (field === 'operator_name' && typeof value === 'string') {
      processedValue = capitalizeWords(value);
    }
    
    updated[originalIndex] = { ...updated[originalIndex], [field]: processedValue };
    
    // Auto-calculate status based on data - FIXED LOGIC
    // 1. Fuel-only equipment (uses_hm=false, uses_km=false): status = '-' unless fuel > 0 then 'operasi'
    // 2. HM/KM equipment without data: status = 'standby'
    // 3. HM/KM equipment with operator OR HM/KM data: status = 'operasi'
    const eq = updated[originalIndex];
    const opName = String(eq.operator_name || '').trim();
    const hasOperator = opName.length > 0 && opName !== '-';
    const hmPending = (eq as any).hm_pending === true;
    const hasHMData = (eq.hm_start !== undefined && eq.hm_start > 0) || 
                      (eq.hm_end !== undefined && eq.hm_end > 0);
    const hasKMData = (eq.km_start !== undefined && eq.km_start > 0) ||
                      (eq.km_end !== undefined && eq.km_end > 0);
    const hasFuelData = eq.fuel_used !== undefined && eq.fuel_used > 0;
    
    // Check if this is a fuel-only equipment (no HM/KM tracking) AND not production
    const isFuelOnlyEquipment = eq.uses_hm === false && eq.uses_km !== true;
    const isProductionUnit = eq.is_production === true;
    
    // Determine new status based on equipment type
    let newStatus = eq.status;
    
    if (isFuelOnlyEquipment && !isProductionUnit) {
      // Non-production fuel-only equipment: '-' by default, 'operasi' if operator is filled
      if (hasOperator) {
        newStatus = 'operasi';
      } else if (eq.status === 'standby' || eq.status === undefined || eq.status === 'operasi') {
        newStatus = '-';
      }
    } else {
      // HM/KM equipment: requires operator or HM/KM data for 'operasi'
      const hasData = hasOperator || hasHMData || hasKMData;
      
      // Auto-set status to operasi if there's data AND current status is standby or undefined
      // (preserves manually set breakdown/maintenance status)
      if (hasData && (eq.status === 'standby' || eq.status === undefined)) {
        newStatus = 'operasi';
      } else if (!hasData && (eq.status === undefined || eq.status === 'operasi')) {
        // No data (cleared) = reset back to standby
        newStatus = 'standby';
      }
      
      // If user checked hm_pending but operator is filled -> status should be operasi
      if (hmPending && hasOperator && eq.uses_hm !== false) {
        newStatus = 'operasi';
      }
    }
    
    // Only update if status changed
    if (newStatus !== eq.status) {
      updated[originalIndex].status = newStatus;
    }
    
    onDataChange(updated);
  }, [equipmentData, onDataChange]);

  // Handle paste
  const handleCellPaste = useCallback((e: React.ClipboardEvent<HTMLInputElement>, visualRowIndex: number, field: EditableField) => {
    const text = e.clipboardData?.getData("text");
    if (!text) return;

    e.preventDefault();

    // Get original index
    const eq = presetEquipmentData[visualRowIndex];
    const originalIndex = equipmentData.findIndex(e => 
      e.equipment_name === eq.equipment_name && e.equipment_code === eq.equipment_code
    );
    if (originalIndex === -1) return;

    const parseAndSetField = (targetOriginalIdx: number, targetField: EditableField, value: string) => {
      const targetEq = equipmentData[targetOriginalIdx];
      if (!targetEq || isFieldDisabled(targetEq, targetField)) return;
      
      if (["hm_start", "hm_end", "km_start", "km_end", "fuel_used"].includes(targetField)) {
        const parsedNumber = parseIndonesianNumber(value);
        updateField(targetOriginalIdx, targetField, parsedNumber.toString());
      } else if (targetField === "operator_name") {
        updateField(targetOriginalIdx, targetField, value);
      } else {
        updateField(targetOriginalIdx, targetField, value);
      }
    };

    const hasTab = text.includes('\t');
    const lines = text.split(/\n/).filter(Boolean);
    const hasMultipleLines = lines.length > 1;
    const availableColumns = getAvailableColumns();
    const currentColIndex = availableColumns.indexOf(field);
    let lastField = field;
    let lastVisualRow = visualRowIndex;

    if (hasTab && !hasMultipleLines) {
      // HORIZONTAL PASTE
      const cells = text.split('\t').map(v => v.trim());
      cells.forEach((value, i) => {
        if (!value) return;
        const targetColIndex = currentColIndex + i;
        if (targetColIndex < availableColumns.length) {
          const targetField = availableColumns[targetColIndex];
          parseAndSetField(originalIndex, targetField, value);
          lastField = targetField;
        }
      });
      
      setTimeout(() => moveToNextCell(visualRowIndex, lastField, 'right'), 50);
      
    } else if (hasMultipleLines) {
      // VERTICAL or MATRIX PASTE
      let pastedCount = 0;
      
      lines.forEach((line, lineIdx) => {
        const targetVisualRow = visualRowIndex + lineIdx;
        if (targetVisualRow >= presetEquipmentData.length) return;
        
        const targetEq = presetEquipmentData[targetVisualRow];
        const targetOriginalIdx = equipmentData.findIndex(e => 
          e.equipment_name === targetEq.equipment_name && e.equipment_code === targetEq.equipment_code
        );
        if (targetOriginalIdx === -1) return;

        if (hasTab) {
          // Matrix paste
          const cells = line.split('\t').map(v => v.trim());
          cells.forEach((value, colIdx) => {
            if (!value) return;
            const targetColIndex = currentColIndex + colIdx;
            if (targetColIndex < availableColumns.length) {
              parseAndSetField(targetOriginalIdx, availableColumns[targetColIndex], value);
            }
          });
        } else {
          // Vertical paste
          const value = line.trim();
          if (value) {
            parseAndSetField(targetOriginalIdx, field, value);
          }
        }
        pastedCount++;
        lastVisualRow = targetVisualRow;
      });
      
      setPasteStatus({ field, count: pastedCount });
      setTimeout(() => setPasteStatus(null), 2000);
      setTimeout(() => moveToNextCell(lastVisualRow, field, 'right'), 50);
    } else {
      // Single value
      parseAndSetField(originalIndex, field, text.trim());
    }
  }, [presetEquipmentData, equipmentData, isFieldDisabled, updateField, getAvailableColumns, moveToNextCell]);

  // Find next enabled cell in a direction (skipping disabled fields)
  const findNextEnabledCell = useCallback((startRow: number, startCol: number, direction: 'left' | 'right' | 'up' | 'down'): CellRef | null => {
    const availableColumns = getAvailableColumns();
    const maxRow = presetEquipmentData.length - 1;
    let row = startRow;
    let col = startCol;

    const step = () => {
      if (direction === 'right') {
        col++;
        if (col >= availableColumns.length) { col = 0; row++; }
      } else if (direction === 'left') {
        col--;
        if (col < 0) { col = availableColumns.length - 1; row--; }
      } else if (direction === 'down') {
        row++;
      } else if (direction === 'up') {
        row--;
      }
    };

    // Try up to totalCells times to avoid infinite loop
    const totalCells = availableColumns.length * presetEquipmentData.length;
    for (let i = 0; i < totalCells; i++) {
      step();
      if (row < 0 || row > maxRow) return null;
      const eq = presetEquipmentData[row];
      const field = availableColumns[col];
      if (field && !isFieldDisabled(eq, field)) {
        return { rowIndex: row, field };
      }
      // For up/down, if current field is disabled in target row, skip to next row
      if (direction === 'up' || direction === 'down') continue;
    }
    return null;
  }, [getAvailableColumns, presetEquipmentData, isFieldDisabled]);

  // Handle keyboard navigation
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>, rowIndex: number, field: EditableField) => {
    const availableColumns = getAvailableColumns();
    const currentColIndex = availableColumns.indexOf(field);

    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const next = findNextEnabledCell(rowIndex, currentColIndex, 'right');
      if (next) focusCell(next.rowIndex, next.field);
    } else if (e.key === 'Tab' && e.shiftKey) {
      e.preventDefault();
      const prev = findNextEnabledCell(rowIndex, currentColIndex, 'left');
      if (prev) focusCell(prev.rowIndex, prev.field);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const next = findNextEnabledCell(rowIndex, currentColIndex, 'down');
      if (next) focusCell(next.rowIndex, next.field);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = findNextEnabledCell(rowIndex, currentColIndex, 'down');
      if (next) focusCell(next.rowIndex, next.field);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = findNextEnabledCell(rowIndex, currentColIndex, 'up');
      if (prev) focusCell(prev.rowIndex, prev.field);
    } else if (e.key === 'ArrowRight') {
      // Only navigate if cursor is at end of input
      const input = e.currentTarget;
      if (input.selectionStart === input.value.length) {
        e.preventDefault();
        const next = findNextEnabledCell(rowIndex, currentColIndex, 'right');
        if (next) focusCell(next.rowIndex, next.field);
      }
    } else if (e.key === 'ArrowLeft') {
      // Only navigate if cursor is at start of input
      const input = e.currentTarget;
      if (input.selectionStart === 0) {
        e.preventDefault();
        const prev = findNextEnabledCell(rowIndex, currentColIndex, 'left');
        if (prev) focusCell(prev.rowIndex, prev.field);
      }
    }
  }, [getAvailableColumns, findNextEnabledCell, focusCell]);

  // Toggle pending status - separate for HM, KM, and Fuel
  const togglePending = useCallback((originalIndex: number, type: 'hm' | 'km' | 'fuel') => {
    const updated = [...equipmentData];
    if (type === 'fuel') {
      const newFuelPending = !updated[originalIndex].fuel_pending;
      updated[originalIndex] = { 
        ...updated[originalIndex], 
        fuel_pending: newFuelPending,
        // Clear fuel-related fields when fuel_pending is checked
        ...(newFuelPending ? { fuel_used: undefined, fuel_hm_end: undefined, fuel_km_end: undefined, fuel_fill_start_time: undefined } : {}),
      };
      // Set status to operasi when pending (unit is operating, just fuel data not yet recorded)
      if (newFuelPending && updated[originalIndex].uses_hm !== false) {
        updated[originalIndex].status = 'operasi';
      }
    } else if (type === 'km') {
      const currentKmPending = (updated[originalIndex] as any).km_pending || false;
      const newKmPending = !currentKmPending;
      updated[originalIndex] = { 
        ...updated[originalIndex], 
        km_pending: newKmPending,
        ...(newKmPending ? { km_start: undefined, km_end: undefined } : {}),
      } as any;
      // Set status to operasi when pending
      if (newKmPending) {
        updated[originalIndex].status = 'operasi';
      }
    } else if (type === 'hm') {
      const currentHmPending = (updated[originalIndex] as any).hm_pending || false;
      const newHmPending = !currentHmPending;
      updated[originalIndex] = { 
        ...updated[originalIndex], 
        hm_pending: newHmPending 
      } as any;
      // Set status to operasi when pending (unit is operating, just HM data not yet recorded)
      if (newHmPending) {
        updated[originalIndex].status = 'operasi';
      }
    }
    onDataChange(updated);
  }, [equipmentData, onDataChange]);

  // Add manual equipment (Table 2) with validation - match link type
  const handleAddEquipment = useCallback((eq: EquipmentSubmission) => {
    const newEquipment: EquipmentSubmission & { is_production?: boolean } = {
      ...eq,
      is_production: false,
    };
    onDataChange([...equipmentData, newEquipment]);
    setIsTable2Open(true);
  }, [equipmentData, onDataChange]);

  // Duplicate equipment row with double-tap confirmation
  const handleDuplicateEquipment = useCallback(async (originalIndex: number) => {
    const now = Date.now();
    const source = equipmentData[originalIndex];
    const equipName = source.equipment_code || source.equipment_name;
    
    // Check if this is the second tap within 3 seconds
    if (pendingDuplicate && pendingDuplicate.index === originalIndex && (now - pendingDuplicate.timestamp) < 3000) {
      // Second tap - execute duplicate
      setPendingDuplicate(null);
      const duplicate: EquipmentSubmission = {
        equipment_name: source.equipment_name,
        equipment_code: source.equipment_code,
        operator_name: '',
        hm_start: undefined,
        hm_end: undefined,
        km_start: undefined,
        km_end: undefined,
        fuel_used: undefined,
        status: 'standby',
        uses_hm: source.uses_hm,
        uses_km: source.uses_km,
        uses_fuel: source.uses_fuel,
        is_production: source.is_production,
        hm_pending: false,
        fuel_pending: false,
        _isDuplicate: true,
      } as any;
      const updated = [...equipmentData];
      updated.splice(originalIndex + 1, 0, duplicate);
      onDataChange(updated);
      return;
    }
    
    // First tap - show info toast (works on mobile too, not just hover tooltip)
    setPendingDuplicate({ index: originalIndex, timestamp: now });
    const { toast } = await import('sonner');
    toast.info(`Tekan sekali lagi untuk duplikat ${equipName}`, {
      description: 'Berguna jika unit ini punya >1 operator/shift.',
      duration: 3000,
    });
    // Auto-reset after 3 seconds
    setTimeout(() => {
      setPendingDuplicate(prev => {
        if (prev && prev.index === originalIndex && prev.timestamp === now) return null;
        return prev;
      });
    }, 3000);
  }, [equipmentData, onDataChange, pendingDuplicate]);

  // Validate manual equipment name
  const validateManualEquipmentName = useCallback((originalIndex: number, name: string) => {
    const warnings: string[] = [];
    
    // Check production keywords
    if (isProductionKeyword(name)) {
      warnings.push('Nama ini termasuk alat produksi (DT/EXC/Grader/Compact). Silakan gunakan Tabel Produksi di atas.');
    }
    
    // Check duplicates
    if (name.trim()) {
      const lowerName = name.toLowerCase().trim();
      const duplicateIdx = equipmentData.findIndex((eq, idx) => 
        idx !== originalIndex && 
        eq.equipment_name.toLowerCase().trim() === lowerName
      );
      if (duplicateIdx !== -1) {
        warnings.push(`Nama "${name}" sudah ada di nomor ${duplicateIdx + 1}. Silakan cek lagi atau gunakan nama lain.`);
      }
    }
    
    setManualNameWarning(prev => {
      if (warnings.length === 0) {
        const { [originalIndex]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [originalIndex]: warnings.join(' ') };
    });
  }, [equipmentData]);

  // Remove equipment (manual or duplicate only)
  const handleRemoveEquipment = useCallback((index: number) => {
    const eq = equipmentData[index];
    // Allow removing non-preset or duplicate rows
    if (isPresetEquipment(eq) && !(eq as any)._isDuplicate) return;
    setManualNameWarning(prev => {
      const { [index]: _, ...rest } = prev;
      return rest;
    });
    onDataChange(equipmentData.filter((_, i) => i !== index));
  }, [equipmentData, isPresetEquipment, onDataChange]);

  // Calculate totals
  const totals = useMemo(() => {
    let totalHM = 0;
    let totalKM = 0;
    let totalFuel = 0;
    
    presetEquipmentData.forEach(eq => {
      if (eq.uses_hm !== false && eq.hm_start && eq.hm_end) {
        const hmDiff = parseIndonesianNumber(String(eq.hm_end)) - parseIndonesianNumber(String(eq.hm_start));
        if (hmDiff > 0) totalHM += hmDiff;
      }
      if (eq.uses_km && eq.km_start && eq.km_end) {
        const kmDiff = parseIndonesianNumber(String(eq.km_end)) - parseIndonesianNumber(String(eq.km_start));
        if (kmDiff > 0) totalKM += kmDiff;
      }
      if (eq.fuel_used) {
        totalFuel += parseIndonesianNumber(String(eq.fuel_used));
      }
    });
    
    return { totalHM, totalKM, totalFuel };
  }, [presetEquipmentData]);

  // Helper to find existing data for an equipment
  const getExistingData = useCallback((equipmentName: string, equipmentCode: string | undefined) => {
    // Only match by equipment_code (unique per unit), not by equipment_name
    // because multiple units can share the same name (e.g. 10x "SHACMAN F3000")
    if (!equipmentCode) return undefined;
    return existingEquipmentLogs.find(e => e.equipment_code === equipmentCode);
  }, [existingEquipmentLogs]);

  // Check if there's any existing data
  const hasExistingData = existingEquipmentLogs.length > 0;

  // Detect duplicate equipment codes in Table 1
  const duplicateCodeMap = useMemo(() => {
    const codeToIndices: Record<string, number[]> = {};
    presetEquipmentData.forEach((eq, idx) => {
      const code = (eq.equipment_code || '').toLowerCase().trim();
      if (!code) return;
      if (!codeToIndices[code]) codeToIndices[code] = [];
      codeToIndices[code].push(idx);
    });
    // Only keep groups with >1
    const result: Record<number, number[]> = {};
    Object.values(codeToIndices).forEach(indices => {
      if (indices.length > 1) {
        indices.forEach(idx => {
          result[idx] = indices.filter(i => i !== idx);
        });
      }
    });
    return result;
  }, [presetEquipmentData]);

  // Helper: get equipment key for prefilled values lookup
  const getEquipmentKey = useCallback((eq: EquipmentSubmission) => {
    return eq.equipment_code || eq.equipment_name;
  }, []);

  // Helper: check if a specific field has a prefilled value
  const getPrefilledValue = useCallback((eq: EquipmentSubmission, field: keyof PrefilledEquipmentValues) => {
    const key = getEquipmentKey(eq);
    const pv = prefilledValues[key];
    if (!pv) return undefined;
    return pv[field];
  }, [prefilledValues, getEquipmentKey]);

  // Helper: check if field value was changed from prefilled
  const isFieldChanged = useCallback((eq: EquipmentSubmission, field: keyof PrefilledEquipmentValues) => {
    const key = getEquipmentKey(eq);
    const pv = prefilledValues[key];
    if (!pv) return false;
    const prefilled = pv[field];
    if (prefilled === undefined || prefilled === null) return false;
    const current = (eq as any)[field === 'fuel_used' ? 'fuel_used' : field];
    if (current === undefined || current === null || current === '' || current === 0) return false;
    return String(current) !== String(prefilled);
  }, [prefilledValues, getEquipmentKey]);

  // Helper: check if equipment row has any prefilled data
  const hasPrefilledRow = useCallback((eq: EquipmentSubmission) => {
    const key = getEquipmentKey(eq);
    return !!prefilledValues[key];
  }, [prefilledValues, getEquipmentKey]);

  // Helper: should show prefill indicator — only show "Sblm:" when user has modified
  // the value away from the prefilled value (i.e., current differs from prefilled)
  const shouldShowPrefill = useCallback((eq: EquipmentSubmission, field: keyof PrefilledEquipmentValues): boolean => {
    const key = getEquipmentKey(eq);
    const prefilledVal = getPrefilledValue(eq, field);
    if (prefilledVal === undefined) return false;
    
    // Only show the hint when user has manually changed the value (dirty) AND it differs
    if (!dirtyEquipmentKeys?.has(key)) return false;
    
    // Compare current value with prefilled value
    const currentVal = (eq as any)[field];
    const currentStr = String(currentVal ?? '').trim();
    const prefilledStr = String(prefilledVal ?? '').trim();
    
    return currentStr !== prefilledStr;
  }, [dirtyEquipmentKeys, getPrefilledValue, getEquipmentKey]);

  // Toggle non-production item selection (fuel mode)
  const toggleNonProdSelection = useCallback((equipKey: string) => {
    setSelectedNonProdKeys(prev => {
      const next = new Set(prev);
      if (next.has(equipKey)) {
        next.delete(equipKey);
        // Mark as excluded
        const updated = equipmentData.map(eq => {
          const key = eq.equipment_code || eq.equipment_name;
          if (key === equipKey) return { ...eq, _excluded: true } as any;
          return eq;
        });
        onDataChange(updated);
      } else {
        next.add(equipKey);
        // Remove excluded flag
        const updated = equipmentData.map(eq => {
          const key = eq.equipment_code || eq.equipment_name;
          if (key === equipKey) {
            const { _excluded, ...rest } = eq as any;
            return rest;
          }
          return eq;
        });
        onDataChange(updated);
      }
      return next;
    });
  }, [equipmentData, onDataChange]);

  const hasKMEquipment = presetEquipmentData.some(eq => eq.uses_km);

  if (isReadOnly) {
    // Show actual data from existingEquipmentLogs merged with equipmentData
    // Include units with non-standby status or fuel data even if they lack HM/KM
    const mergedReadOnlyData = (() => {
      if (existingEquipmentLogs && existingEquipmentLogs.length > 0) {
        const existingCodes = new Set(
          existingEquipmentLogs.map(eq => (eq.equipment_code || eq.equipment_name || '').toLowerCase().trim())
        );
        // Add equipment from form state that aren't in existingEquipmentLogs
        // but have meaningful status (not standby) or have fuel data
        const additionalFromForm = equipmentData
          .filter(eq => {
            const key = (eq.equipment_code || eq.equipment_name || '').toLowerCase().trim();
            if (existingCodes.has(key)) return false;
            const hasNonStandbyStatus = eq.status && eq.status !== 'standby' && eq.status !== '-';
            const hasFuel = (eq.fuel_used !== undefined && Number(eq.fuel_used) > 0);
            const hasOperator = String(eq.operator_name || '').trim().length > 0;
            return hasNonStandbyStatus || hasFuel || hasOperator;
          })
          .map(eq => ({
            equipment_name: eq.equipment_name,
            equipment_code: eq.equipment_code || null,
            operator_name: eq.operator_name || null,
            hm_start: eq.hm_start ? Number(eq.hm_start) : null,
            hm_end: eq.hm_end ? Number(eq.hm_end) : null,
            km_start: eq.km_start ? Number(eq.km_start) : null,
            km_end: eq.km_end ? Number(eq.km_end) : null,
            fuel_filled: eq.fuel_used ? Number(eq.fuel_used) : null,
            is_production: eq.is_production ?? null,
            fuel_hm_end: (eq as any).fuel_hm_end ? Number((eq as any).fuel_hm_end) : null,
            fuel_km_end: (eq as any).fuel_km_end ? Number((eq as any).fuel_km_end) : null,
            fuel_fill_start_time: (eq as any).fuel_fill_start_time || null,
            fuel_fill_end_time: (eq as any).fuel_fill_end_time || null,
            status: eq.status || null,
            hm_pending: eq.hm_pending ?? null,
            km_pending: eq.km_pending ?? null,
            fuel_pending: eq.fuel_pending ?? null,
          }));
        return [...existingEquipmentLogs, ...additionalFromForm];
      }
      return equipmentData;
    })();
    
    // Filter read-only data based on linkType
    const readOnlyData = (() => {
      if (linkType === 'hm_km') {
        // For timesheet: only show equipment with HM/operator data or pending flags
        return mergedReadOnlyData.filter((eq: any) => {
          // Skip status '-' (stripped equipment like Genset WP Biru)
          if (eq.status === '-') return false;
          const hasOperator = eq.operator_name && eq.operator_name.trim() && eq.operator_name !== '-';
          const hasHm = (eq.hm_start != null && eq.hm_start > 0) || (eq.hm_end != null && eq.hm_end > 0);
          const hasKm = (eq.km_start != null && eq.km_start > 0) || (eq.km_end != null && eq.km_end > 0);
          const hasPending = eq.hm_pending === true || eq.km_pending === true;
          return hasOperator || hasHm || hasKm || hasPending;
        });
      }
      if (linkType === 'fuel') {
        // Fuel filtering already handled below in the fuel-specific section
        return mergedReadOnlyData;
      }
      return mergedReadOnlyData;
    })();
    
    // Helper: extract numeric part from equipment code for sorting
    const extractCodeNumber = (code: string | null | undefined): number => {
      if (!code) return 99999;
      const match = code.match(/(\d+)/);
      return match ? parseInt(match[1], 10) : 99999;
    };

    // For fuel links: show single sorted table with fuel-relevant columns
    if (linkType === 'fuel') {
      // Filter out units without any fuel data for fuel-only view
      const fuelFilteredData = readOnlyData.filter((eq: any) => {
        const hasFuel = (eq.fuel_filled != null && eq.fuel_filled > 0) || 
                        (eq.fuel_used != null && Number(eq.fuel_used) > 0) ||
                        eq.fuel_pending === true;
        return hasFuel;
      });
      // Split into production and support for fuel view
      const productionFuelData = fuelFilteredData.filter((eq: any) => {
        const name = (eq.equipment_name || '').toLowerCase();
        return eq.is_production === true || isProductionKeyword(name);
      });
      const supportFuelData = fuelFilteredData.filter((eq: any) => {
        const name = (eq.equipment_name || '').toLowerCase();
        return eq.is_production !== true && !isProductionKeyword(name);
      });

      const sortByFuelThenCode = (data: any[]) => [...data].sort((a: any, b: any) => {
        const aHasFuel = (a.fuel_filled || a.fuel_used || 0) > 0 ? 0 : 1;
        const bHasFuel = (b.fuel_filled || b.fuel_used || 0) > 0 ? 0 : 1;
        if (aHasFuel !== bHasFuel) return aHasFuel - bHasFuel;
        return extractCodeNumber(a.equipment_code) - extractCodeNumber(b.equipment_code);
      });

      const renderFuelTable = (data: any[], title: string, icon: React.ReactNode) => {
        if (data.length === 0) return null;
        const sorted = sortByFuelThenCode(data);
        return (
          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-base flex items-center gap-2">
                {icon}
                {title}
                <Badge variant="secondary" className="text-xs">{sorted.length} alat</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-2 sm:p-4">
              <ScrollArea className="w-full">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8 text-xs">#</TableHead>
                      <TableHead className="text-xs min-w-[100px]">Alat</TableHead>
                      <TableHead className="text-xs">Kode</TableHead>
                      <TableHead className="text-xs">Jam Pengisian</TableHead>
                      <TableHead className="text-xs text-right">HM Terakhir</TableHead>
                      <TableHead className="text-xs text-right">KM Terakhir</TableHead>
                      <TableHead className="text-xs text-right">BBM (L)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sorted.map((eq: any, idx: number) => {
                      const isFuelPending = eq.fuel_pending === true;
                      const isHmPending = eq.hm_pending === true;
                      const isKmPending = eq.km_pending === true;
                      return (
                      <TableRow key={idx}>
                        <TableCell className="text-xs text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell className="text-xs font-medium">
                          {eq.equipment_name}
                          {(isHmPending || isKmPending || isFuelPending) && (
                            <div className="flex gap-0.5 mt-0.5 flex-wrap">
                              {isHmPending && <Badge variant="outline" className="text-[9px] px-1 py-0 text-yellow-700 border-yellow-400 bg-yellow-50">HM Pending</Badge>}
                              {isKmPending && <Badge variant="outline" className="text-[9px] px-1 py-0 text-yellow-700 border-yellow-400 bg-yellow-50">KM Pending</Badge>}
                              {isFuelPending && <Badge variant="outline" className="text-[9px] px-1 py-0 text-yellow-700 border-yellow-400 bg-yellow-50">BBM Pending</Badge>}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{eq.equipment_code || '-'}</TableCell>
                        <TableCell className="text-xs">{eq.fuel_fill_start_time || '-'}</TableCell>
                        <TableCell className="text-xs text-right">{eq.fuel_hm_end || '-'}</TableCell>
                        <TableCell className="text-xs text-right">{eq.fuel_km_end || '-'}</TableCell>
                        <TableCell className="text-xs text-right font-medium">
                          {isFuelPending ? <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-600">Pending</Badge> : ((eq.fuel_filled || eq.fuel_used || 0) > 0 ? (eq.fuel_filled || eq.fuel_used) : '-')}
                        </TableCell>
                      </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            </CardContent>
          </Card>
        );
      };

      return (
        <div className="space-y-4">
          {renderFuelTable(productionFuelData, 'Alat Produksi', <Package className="h-4 w-4 text-primary" />)}
          {renderFuelTable(supportFuelData, 'Unit Pendukung', <Wrench className="h-4 w-4 text-muted-foreground" />)}
          {readOnlyData.length === 0 && (
            <Card>
              <CardContent className="py-6 text-center text-sm text-muted-foreground">
                Tidak ada data alat
              </CardContent>
            </Card>
          )}
        </div>
      );
    }

    // For non-fuel links: keep existing prod/support split
    const productionData = readOnlyData.filter((eq: any) => {
      const name = (eq.equipment_name || '').toLowerCase();
      return eq.is_production === true || isProductionKeyword(name);
    });
    const supportData = readOnlyData.filter((eq: any) => {
      const name = (eq.equipment_name || '').toLowerCase();
      return eq.is_production !== true && !isProductionKeyword(name);
    });

    const renderReadOnlyTable = (data: any[], title: string, icon: React.ReactNode) => {
      if (data.length === 0) return null;
      return (
        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-base flex items-center gap-2">
              {icon}
              {title}
              <Badge variant="secondary" className="text-xs">{data.length} alat</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2 sm:p-4">
            <ScrollArea className="w-full">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8 text-xs">#</TableHead>
                    <TableHead className="text-xs min-w-[100px]">Alat</TableHead>
                    <TableHead className="text-xs">Kode</TableHead>
                    {showOperatorColumn !== false && <TableHead className="text-xs">Operator</TableHead>}
                    {showHMColumns !== false && <TableHead className="text-xs text-right">HM Awal</TableHead>}
                    {showHMColumns !== false && <TableHead className="text-xs text-right">HM Akhir</TableHead>}
                    {showHMColumns !== false && <TableHead className="text-xs text-right">Total</TableHead>}
                    {showFuelColumn !== false && <TableHead className="text-xs text-right">BBM</TableHead>}
                    <TableHead className="text-xs">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((eq: any, idx: number) => {
                    const hmTotal = (eq.hm_end || 0) - (eq.hm_start || 0);
                    const isHmPending = eq.hm_pending === true;
                    const isKmPending = eq.km_pending === true;
                    const isFuelPending = eq.fuel_pending === true;
                    return (
                      <TableRow key={idx}>
                        <TableCell className="text-xs text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell className="text-xs font-medium">{eq.equipment_name}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{eq.equipment_code || '-'}</TableCell>
                        {showOperatorColumn !== false && <TableCell className="text-xs">{eq.operator_name || '-'}</TableCell>}
                        {showHMColumns !== false && (
                          <TableCell className="text-xs text-right">
                            {isHmPending ? <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-600">Pending</Badge> : (eq.hm_start || '-')}
                          </TableCell>
                        )}
                        {showHMColumns !== false && (
                          <TableCell className="text-xs text-right">
                            {isHmPending ? <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-600">Pending</Badge> : (eq.hm_end || '-')}
                          </TableCell>
                        )}
                        {showHMColumns !== false && (
                          <TableCell className="text-xs text-right font-medium">
                            {isHmPending ? <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-600">Pending</Badge> : (hmTotal > 0 ? formatIndonesianDecimal(hmTotal, 1) : '-')}
                          </TableCell>
                        )}
                        {showFuelColumn !== false && (
                          <TableCell className="text-xs text-right">
                            {isFuelPending ? <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-600">Pending</Badge> : (eq.fuel_filled || eq.fuel_used || '-')}
                          </TableCell>
                        )}
                        <TableCell className="text-xs">
                          <Badge variant="outline" className="text-[10px]">
                            {eq.status || 'standby'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
          </CardContent>
        </Card>
      );
    };

    return (
      <div className="space-y-4">
        {renderReadOnlyTable(productionData, 'Alat Produksi', <Package className="h-4 w-4 text-primary" />)}
        {/* Only show support table for full link type, not for timesheet/hm_km */}
        {linkType !== 'hm_km' && linkType !== 'production' && renderReadOnlyTable(supportData, 'Alat Support/BBM', <Wrench className="h-4 w-4 text-muted-foreground" />)}
        {readOnlyData.length === 0 && (
          <Card>
            <CardContent className="py-6 text-center text-sm text-muted-foreground">
              Tidak ada data alat
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Table 1: Preset Equipment (Production) */}
      {presetEquipmentData.length > 0 && (
        <Card>
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">Alat Produksi</CardTitle>
                <Badge variant="secondary" className="text-xs">{presetEquipmentData.length} alat</Badge>
              </div>
              <div className="flex items-center gap-1">
                {/* Restore all button - only show if user has modified rows AND there's actual previous data to restore */}
                {dirtyEquipmentKeys && dirtyEquipmentKeys.size > 0 && Object.keys(prefilledValues).length > 0 && (onRestoreAll || onRestoreRow) && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button 
                          type="button" 
                          variant="outline" 
                          size="sm" 
                          className="h-7 gap-1 text-xs"
                          onClick={() => {
                            if (onRestoreAll) {
                              onRestoreAll();
                            } else if (onRestoreRow) {
                              dirtyEquipmentKeys.forEach(key => {
                                if (prefilledValues[key]) {
                                  onRestoreRow(key);
                                }
                              });
                            }
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Kembalikan Data</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="text-xs">Kembalikan data yang Anda ubah ke nilai sebelumnya ({dirtyEquipmentKeys.size} alat diubah)</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                {/* Clear all button */}
                {onClearAll && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button 
                          type="button" 
                          variant="outline" 
                          size="sm" 
                          className="h-7 gap-1 text-xs"
                          onClick={onClearAll}
                        >
                          <Eraser className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Kosongkan</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="text-xs">Kosongkan semua isian (reset ke awal)</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button type="button" variant="ghost" size="icon" className="h-6 w-6">
                        <HelpCircle className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-[280px]">
                      <p className="text-xs">
                        <strong>Tips:</strong><br />
                        • Tab: pindah kolom<br />
                        • Enter: pindah baris<br />
                        • Ctrl+V: paste dari Excel
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            </div>
            <CardDescription className="text-xs">
              Isi data HM dan operator untuk setiap alat
            </CardDescription>
          </CardHeader>
          <CardContent className="p-2 sm:p-4 space-y-3">
            {/* Paste status */}
            {pasteStatus && (
              <div className="p-2 bg-green-50 rounded-lg border border-green-200 text-sm text-green-700 flex items-center gap-2">
                <Check className="h-4 w-4" />
                Berhasil paste {pasteStatus.count} data ke kolom {pasteStatus.field}
              </div>
            )}

            {/* Summary row - mobile optimized, respects visibility props */}
            <div className="flex flex-wrap gap-2 sm:gap-3 p-2 bg-muted/50 rounded-lg text-xs sm:text-sm">
              {showHMColumns && (
                <div>
                  <span className="text-muted-foreground">Total Jam:</span>{" "}
                  <span className="font-bold text-primary">{formatIndonesianDecimal(totals.totalHM, 2)} jam</span>
                  {hasExistingData && existingTotals && existingTotals.totalHM > 0 && (
                    <span className="text-[10px] text-muted-foreground ml-1">
                      (sebelumnya: {formatIndonesianDecimal(existingTotals.totalHM, 1)})
                    </span>
                  )}
                </div>
              )}
              {showHMColumns && hasKMEquipment && (
                <div>
                  <span className="text-muted-foreground">Total KM:</span>{" "}
                  <span className="font-bold text-blue-600">{formatIndonesianDecimal(totals.totalKM, 1)} km</span>
                  {hasExistingData && existingTotals && existingTotals.totalKM > 0 && (
                    <span className="text-[10px] text-muted-foreground ml-1">
                      (sebelumnya: {formatIndonesianDecimal(existingTotals.totalKM, 0)})
                    </span>
                  )}
                </div>
              )}
              {showFuelColumn && (
                <div>
                  <span className="text-muted-foreground">Total BBM:</span>{" "}
                  <span className="font-bold text-green-600">{totals.totalFuel.toLocaleString("id-ID")} L</span>
                  {hasExistingData && existingTotals && existingTotals.totalFuel > 0 && (
                    <span className="text-[10px] text-muted-foreground ml-1">
                      (sebelumnya: {existingTotals.totalFuel.toLocaleString("id-ID")})
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Mobile scroll indicator */}
            <div className="sm:hidden text-xs text-muted-foreground text-center py-1 bg-muted/30 rounded-lg">
              ← Geser ke kanan untuk melihat kolom lainnya →
            </div>

            {/* Excel-style table */}
            <ScrollArea className="w-full whitespace-nowrap rounded-md border">
              <Table ref={tableRef}>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs font-medium w-8 text-center sticky left-0 bg-muted/50 z-10">No</TableHead>
                    <TableHead className="text-xs font-medium min-w-[100px] sticky left-8 bg-muted/50 z-10">Alat</TableHead>
                    <TableHead className="text-xs font-medium w-[60px]">Kode</TableHead>
                    {showOperatorColumn && (
                      <TableHead className="text-xs font-medium min-w-[100px]">Operator</TableHead>
                    )}
                    {showHMColumns && (
                      <>
                        <TableHead className="text-xs font-medium min-w-[80px]">HM Awal</TableHead>
                        <TableHead className="text-xs font-medium min-w-[80px]">HM Akhir</TableHead>
                        <TableHead className="text-xs font-medium w-[70px] text-center bg-amber-50">Total</TableHead>
                      </>
                    )}
                    {showHMColumns && hasKMEquipment && (
                      <>
                        <TableHead className="text-xs font-medium min-w-[80px]">KM Awal</TableHead>
                        <TableHead className="text-xs font-medium min-w-[80px]">KM Akhir</TableHead>
                        <TableHead className="text-xs font-medium w-[70px] text-center bg-blue-50">Total</TableHead>
                      </>
                    )}
                    {linkType === 'fuel' && (
                      <>
                        <TableHead className="text-xs font-medium min-w-[90px]">Jam Pengisian</TableHead>
                        <TableHead className="text-xs font-medium min-w-[80px]">HM Terakhir</TableHead>
                        <TableHead className="text-xs font-medium min-w-[80px]">KM Terakhir</TableHead>
                      </>
                    )}
                    {showFuelColumn && (
                      <TableHead className="text-xs font-medium min-w-[70px]">BBM</TableHead>
                    )}
                    {showStatusColumn && (
                      <TableHead className="text-xs font-medium w-[90px]">Status</TableHead>
                    )}
                    {!isReadOnly && (
                      <TableHead className="text-xs font-medium w-[40px]"></TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {presetEquipmentData.map((eq, visualIndex) => {
                    const originalIndex = equipmentData.findIndex(e => 
                      e.equipment_name === eq.equipment_name && e.equipment_code === eq.equipment_code
                    );
                    
                    // Get existing data for this equipment
                    const existingEq = getExistingData(eq.equipment_name, eq.equipment_code);
                    
                    const usesHM = eq.uses_hm !== false;
                    const usesKM = eq.uses_km === true;
                    const usesFuel = eq.uses_fuel !== false;
                    // Check uses_operator from preset
                    const matchingPreset = presets.find(p => 
                      (p.equipment_code && p.equipment_code === eq.equipment_code) || 
                      p.equipment_name === eq.equipment_name
                    );
                    const usesOperator = matchingPreset?.uses_operator !== false;
                    
                    const hmTotal = usesHM && eq.hm_start && eq.hm_end
                      ? parseIndonesianNumber(String(eq.hm_end)) - parseIndonesianNumber(String(eq.hm_start))
                      : null;
                    const kmTotal = usesKM && eq.km_start && eq.km_end
                      ? parseIndonesianNumber(String(eq.km_end)) - parseIndonesianNumber(String(eq.km_start))
                      : null;

                    const isActiveRow = activeCell?.rowIndex === visualIndex;
                    const isComplete = (eq.operator_name?.trim() && 
                      (!usesHM || (eq.hm_start && eq.hm_end)));
                    
                    // Check if there's existing data we should show as hint
                    const existingOperator = existingEq?.operator_name;
                    const showOperatorHint = existingOperator && !eq.operator_name;
                    
                    // Prefilled & duplicate detection
                    const hasPrefilled = hasPrefilledRow(eq);
                    const duplicateWith = duplicateCodeMap[visualIndex];
                    const eqKey = getEquipmentKey(eq);

                    return (
                      <TableRow 
                        key={`${originalIndex}-${eq.equipment_code}`} 
                        className={cn(
                          "hover:bg-muted/30", 
                          isActiveRow && "bg-primary/5",
                          isComplete && "bg-green-50/30"
                        )}
                      >
                        <TableCell className="text-xs text-center text-muted-foreground sticky left-0 bg-background z-10">
                          <div className="flex flex-col items-center gap-0.5">
                            {/* Show ↳ for duplicate rows, number for originals */}
                            {(() => {
                              const code = (eq.equipment_code || '').toLowerCase().trim();
                              const isDup = (eq as any)._isDuplicate === true;
                              // Also check: same code as previous row
                              const prevEq = visualIndex > 0 ? presetEquipmentData[visualIndex - 1] : null;
                              const isContinuation = isDup || (prevEq && code && (prevEq.equipment_code || '').toLowerCase().trim() === code);
                              return isContinuation ? (
                                <span className="text-muted-foreground text-[10px]">↳</span>
                              ) : (
                                <span>{visualIndex + 1}</span>
                              );
                            })()}
                            {/* Undo button - only show if user actually modified this row (dirty) */}
                            {hasPrefilled && onRestoreRow && dirtyEquipmentKeys?.has(eqKey) && (
                              isFieldChanged(eq, 'operator_name') || 
                              isFieldChanged(eq, 'hm_start') || 
                              isFieldChanged(eq, 'hm_end') || 
                              isFieldChanged(eq, 'km_start') || 
                              isFieldChanged(eq, 'km_end') || 
                              isFieldChanged(eq, 'fuel_used') ||
                              isFieldChanged(eq, 'fuel_hm_end') ||
                              isFieldChanged(eq, 'fuel_km_end') ||
                              isFieldChanged(eq, 'fuel_fill_start_time')
                            ) ? (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      onClick={() => onRestoreRow(eqKey)}
                                      className="p-0.5 rounded hover:bg-blue-100 text-blue-500 transition-colors"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent side="right" className="text-xs">
                                    Kembalikan ke nilai sebelumnya
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            ) : null}
                            {/* Duplicate code warning */}
                            {duplicateWith && (
                              <Badge variant="outline" className="text-[8px] px-1 py-0 bg-amber-50 text-amber-700 border-amber-300 whitespace-nowrap">
                                = #{duplicateWith.map(i => i + 1).join(',')}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs font-medium sticky left-8 bg-background z-10">
                          <div className="flex flex-col gap-1">
                            <span className="truncate max-w-[100px] font-medium">{eq.equipment_name}</span>
                            {/* Separate pending buttons: HM, KM, Operator - only show if HM columns visible */}
                            {showHMColumns && usesHM && (
                              <label 
                                className={cn(
                                  "flex items-center gap-1.5 text-[10px] cursor-pointer select-none rounded px-1.5 py-0.5 transition-colors",
                                  (eq as any).hm_pending 
                                    ? "bg-amber-100 text-amber-700 border border-amber-300" 
                                    : "text-muted-foreground hover:bg-muted"
                                )}
                                onClick={() => togglePending(originalIndex, 'hm')}
                              >
                                <div className={cn(
                                  "w-3 h-3 rounded-sm border flex items-center justify-center",
                                  (eq as any).hm_pending 
                                    ? "bg-amber-500 border-amber-500" 
                                    : "border-gray-400"
                                )}>
                                  {(eq as any).hm_pending && <Check className="h-2 w-2 text-white" />}
                                </div>
                                <span>Belum: HM</span>
                              </label>
                            )}
                            {/* Checkbox: Belum KM - only show if equipment uses KM */}
                            {showHMColumns && usesKM && (
                              <label 
                                className={cn(
                                  "flex items-center gap-1.5 text-[10px] cursor-pointer select-none rounded px-1.5 py-0.5 transition-colors",
                                  (eq as any).km_pending 
                                    ? "bg-blue-100 text-blue-700 border border-blue-300" 
                                    : "text-muted-foreground hover:bg-muted"
                                )}
                                onClick={() => togglePending(originalIndex, 'km')}
                              >
                                <div className={cn(
                                  "w-3 h-3 rounded-sm border flex items-center justify-center",
                                  (eq as any).km_pending 
                                    ? "bg-blue-500 border-blue-500" 
                                    : "border-gray-400"
                                )}>
                                  {(eq as any).km_pending && <Check className="h-2 w-2 text-white" />}
                                </div>
                                <span>Belum: KM</span>
                              </label>
                            )}
                            {/* Checkbox: BBM Pending - only show if fuel column is visible */}
                            {usesFuel && showFuelColumn && (
                              <label 
                                className={cn(
                                  "flex items-center gap-1.5 text-[10px] cursor-pointer select-none rounded px-1.5 py-0.5 transition-colors",
                                  eq.fuel_pending 
                                    ? "bg-green-100 text-green-700 border border-green-300" 
                                    : "text-muted-foreground hover:bg-muted"
                                )}
                                onClick={() => togglePending(originalIndex, 'fuel')}
                              >
                                <div className={cn(
                                  "w-3 h-3 rounded-sm border flex items-center justify-center",
                                  eq.fuel_pending 
                                    ? "bg-green-500 border-green-500" 
                                    : "border-gray-400"
                                )}>
                                  {eq.fuel_pending && <Check className="h-2 w-2 text-white" />}
                                </div>
                                <Fuel className="h-2.5 w-2.5" />
                                <span>BBM Pending</span>
                              </label>
                            )}
                            {/* Separate Operator pending button */}
                            {showOperatorColumn && usesOperator && (
                              <label 
                                className={cn(
                                  "flex items-center gap-1.5 text-[10px] cursor-pointer select-none rounded px-1.5 py-0.5 transition-colors",
                                  (eq as any).operator_pending 
                                    ? "bg-purple-100 text-purple-700 border border-purple-300" 
                                    : "text-muted-foreground hover:bg-muted"
                                )}
                                onClick={() => {
                                  const updated = [...equipmentData];
                                  const newOperatorPending = !(updated[originalIndex] as any).operator_pending;
                                  updated[originalIndex] = { 
                                    ...updated[originalIndex], 
                                    operator_pending: newOperatorPending,
                                    // Clear operator name when pending is checked
                                    ...(newOperatorPending ? { operator_name: '' } : {}),
                                  } as any;
                                  // Set status to operasi when pending (unit is operating, just operator not yet recorded)
                                  if (newOperatorPending && updated[originalIndex].uses_hm !== false) {
                                    updated[originalIndex].status = 'operasi';
                                  }
                                  onDataChange(updated);
                                }}
                              >
                                <div className={cn(
                                  "w-3 h-3 rounded-sm border flex items-center justify-center",
                                  (eq as any).operator_pending 
                                    ? "bg-purple-500 border-purple-500" 
                                    : "border-gray-400"
                                )}>
                                  {(eq as any).operator_pending && <Check className="h-2 w-2 text-white" />}
                                </div>
                                <span>Belum: Operator</span>
                              </label>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {eq.equipment_code || "-"}
                        </TableCell>
                        {showOperatorColumn && (
                          <TableCell className="p-1">
                            {usesOperator ? (
                            <div className="flex flex-col">
                              <Input
                                ref={registerRef(visualIndex, "operator_name")}
                                type="text"
                                value={eq.operator_name || ""}
                                onChange={(e) => updateField(originalIndex, "operator_name", e.target.value)}
                                onPaste={(e) => handleCellPaste(e, visualIndex, "operator_name")}
                                onKeyDown={(e) => handleKeyDown(e, visualIndex, "operator_name")}
                                onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "operator_name" })}
                                disabled={(eq as any).operator_pending === true}
                                placeholder={showOperatorHint ? existingOperator : "Nama"}
                                className={cn(
                                  "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0",
                                  (eq as any).operator_pending && "bg-muted opacity-50",
                                  activeCell?.rowIndex === visualIndex && activeCell?.field === "operator_name" && "ring-2 ring-primary",
                                  showOperatorHint && "placeholder:text-blue-400 placeholder:font-medium",
                                   shouldShowPrefill(eq, 'operator_name') && "border-l-[3px] border-l-blue-400"
                                )}
                              />
                              {shouldShowPrefill(eq, 'operator_name') && (
                                <span className="text-[9px] text-blue-400 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-900/30 px-1 rounded truncate">
                                  Sblm: {String(getPrefilledValue(eq, 'operator_name'))}
                                </span>
                              )}
                              {!getPrefilledValue(eq, 'operator_name') && showOperatorHint && (
                                <span className="text-[9px] text-blue-500 truncate">
                                  ↳ sebelumnya
                                </span>
                              )}
                            </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">-</span>
                            )}
                          </TableCell>
                        )}
                        {showHMColumns && (
                          <>
                            <TableCell className="p-1">
                              <div className="flex flex-col">
                                <Input
                                  ref={registerRef(visualIndex, "hm_start")}
                                  type="text"
                                  inputMode="decimal"
                                  value={eq.hm_start || ""}
                                  onChange={(e) => updateField(originalIndex, "hm_start", e.target.value)}
                                  onPaste={(e) => handleCellPaste(e, visualIndex, "hm_start")}
                                  onKeyDown={(e) => handleKeyDown(e, visualIndex, "hm_start")}
                                  onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "hm_start" })}
                                  disabled={!usesHM || (eq as any).hm_pending}
                                  placeholder={existingEq?.hm_start ? String(existingEq.hm_start) : "0"}
                                  className={cn(
                                    "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0",
                                    (!usesHM || (eq as any).hm_pending) && "bg-muted opacity-50",
                                    activeCell?.rowIndex === visualIndex && activeCell?.field === "hm_start" && "ring-2 ring-primary",
                                    existingEq?.hm_start && !eq.hm_start && "placeholder:text-blue-400",
                                    shouldShowPrefill(eq, 'hm_start') && "border-l-[3px] border-l-blue-400"
                                  )}
                                />
                                {shouldShowPrefill(eq, 'hm_start') && (
                                  <span className="text-[9px] text-blue-400 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-900/30 px-1 rounded truncate">
                                    Sblm: {getPrefilledValue(eq, 'hm_start')}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="p-1">
                              <div className="flex flex-col">
                                <Input
                                  ref={registerRef(visualIndex, "hm_end")}
                                  type="text"
                                  inputMode="decimal"
                                  value={eq.hm_end || ""}
                                  onChange={(e) => updateField(originalIndex, "hm_end", e.target.value)}
                                  onPaste={(e) => handleCellPaste(e, visualIndex, "hm_end")}
                                  onKeyDown={(e) => handleKeyDown(e, visualIndex, "hm_end")}
                                  onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "hm_end" })}
                                  disabled={!usesHM || (eq as any).hm_pending}
                                  placeholder={existingEq?.hm_end ? String(existingEq.hm_end) : "0"}
                                  className={cn(
                                    "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0",
                                    (!usesHM || (eq as any).hm_pending) && "bg-muted opacity-50",
                                    activeCell?.rowIndex === visualIndex && activeCell?.field === "hm_end" && "ring-2 ring-primary",
                                    existingEq?.hm_end && !eq.hm_end && "placeholder:text-blue-400",
                                    shouldShowPrefill(eq, 'hm_end') && "border-l-[3px] border-l-blue-400"
                                  )}
                                />
                                {shouldShowPrefill(eq, 'hm_end') && (
                                  <span className="text-[9px] text-blue-400 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-900/30 px-1 rounded truncate">
                                    Sblm: {getPrefilledValue(eq, 'hm_end')}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className={cn(
                              "text-xs text-center font-mono font-semibold bg-amber-50",
                              hmTotal !== null && hmTotal > 0 ? "text-amber-700" : "text-muted-foreground"
                            )}>
                              {hmTotal !== null && hmTotal > 0 ? formatIndonesianDecimal(hmTotal, 2) : "-"}
                            </TableCell>
                          </>
                        )}
                        {showHMColumns && hasKMEquipment && (
                          <>
                            <TableCell className="p-1">
                              <div className="flex flex-col">
                                <Input
                                  ref={registerRef(visualIndex, "km_start")}
                                  type="text"
                                  inputMode="numeric"
                                  value={eq.km_start || ""}
                                  onChange={(e) => updateField(originalIndex, "km_start", e.target.value)}
                                  onPaste={(e) => handleCellPaste(e, visualIndex, "km_start")}
                                  onKeyDown={(e) => handleKeyDown(e, visualIndex, "km_start")}
                                  onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "km_start" })}
                                  disabled={!usesKM || (eq as any).km_pending}
                                  placeholder="0"
                                  className={cn(
                                    "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0",
                                    (!usesKM || (eq as any).km_pending) && "bg-muted opacity-50",
                                    activeCell?.rowIndex === visualIndex && activeCell?.field === "km_start" && "ring-2 ring-primary",
                                    shouldShowPrefill(eq, 'km_start') && "border-l-[3px] border-l-blue-400"
                                  )}
                                />
                                {shouldShowPrefill(eq, 'km_start') && (
                                  <span className="text-[9px] text-blue-400 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-900/30 px-1 rounded truncate">
                                    Sblm: {getPrefilledValue(eq, 'km_start')}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="p-1">
                              <div className="flex flex-col">
                                <Input
                                  ref={registerRef(visualIndex, "km_end")}
                                  type="text"
                                  inputMode="numeric"
                                  value={eq.km_end || ""}
                                  onChange={(e) => updateField(originalIndex, "km_end", e.target.value)}
                                  onPaste={(e) => handleCellPaste(e, visualIndex, "km_end")}
                                  onKeyDown={(e) => handleKeyDown(e, visualIndex, "km_end")}
                                  onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "km_end" })}
                                  disabled={!usesKM || (eq as any).km_pending}
                                  placeholder="0"
                                  className={cn(
                                    "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0",
                                    (!usesKM || (eq as any).km_pending) && "bg-muted opacity-50",
                                    activeCell?.rowIndex === visualIndex && activeCell?.field === "km_end" && "ring-2 ring-primary",
                                    shouldShowPrefill(eq, 'km_end') && "border-l-[3px] border-l-blue-400"
                                  )}
                                />
                                {shouldShowPrefill(eq, 'km_end') && (
                                  <span className="text-[9px] text-blue-400 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-900/30 px-1 rounded truncate">
                                    Sblm: {getPrefilledValue(eq, 'km_end')}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className={cn(
                              "text-xs text-center font-mono font-semibold bg-blue-50",
                              kmTotal !== null && kmTotal > 0 ? "text-blue-700" : "text-muted-foreground"
                            )}>
                              {kmTotal !== null && kmTotal > 0 ? formatIndonesianDecimal(kmTotal, 0) : "-"}
                            </TableCell>
                          </>
                        )}
                        {linkType === 'fuel' && (() => {
                          const timeOptions = getFuelTimeOptions(shift);
                          const prefilledFuelHmEnd = getPrefilledValue(eq, 'fuel_hm_end' as any);
                          const prefilledFuelKmEnd = getPrefilledValue(eq, 'fuel_km_end' as any);
                          const prefilledFuelTime = getPrefilledValue(eq, 'fuel_fill_start_time' as any);
                          return (
                          <>
                            <TableCell className="p-1">
                              <div className="flex flex-col">
                                <div className="flex items-center">
                                  <Input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={2}
                                    value={(eq.fuel_fill_start_time || '').split(':')[0] || ''}
                                    onChange={(e) => {
                                      const val = e.target.value.replace(/\D/g, '').slice(0, 2);
                                      const minutes = (eq.fuel_fill_start_time || '').split(':')[1] || '';
                                      updateField(originalIndex, 'fuel_fill_start_time', minutes ? `${val}:${minutes}` : val);
                                      if (val.length === 2) {
                                        const minInput = e.target.parentElement?.querySelector('[data-minute-input]') as HTMLInputElement;
                                        if (minInput) minInput.focus();
                                      }
                                    }}
                                    disabled={eq.fuel_pending === true}
                                    placeholder="HH"
                                    className={cn(
                                      "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0 w-[38px] text-center rounded-r-none border-r-0 px-1",
                                      eq.fuel_pending && "bg-muted opacity-50",
                                    )}
                                  />
                                  <span className="text-muted-foreground font-bold text-sm bg-muted/50 border-y border-input h-11 sm:h-8 min-h-[44px] sm:min-h-0 flex items-center px-0.5">:</span>
                                  <Input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={2}
                                    data-minute-input=""
                                    value={(eq.fuel_fill_start_time || '').split(':')[1] || ''}
                                    onChange={(e) => {
                                      const val = e.target.value.replace(/\D/g, '').slice(0, 2);
                                      const hours = (eq.fuel_fill_start_time || '').split(':')[0] || '';
                                      updateField(originalIndex, 'fuel_fill_start_time', `${hours}:${val}`);
                                    }}
                                    disabled={eq.fuel_pending === true}
                                    placeholder="MM"
                                    className={cn(
                                      "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0 w-[38px] text-center rounded-l-none border-l-0 px-1",
                                      eq.fuel_pending && "bg-muted opacity-50",
                                    )}
                                  />
                                </div>
                                {/* Shift time validation warning */}
                                {(() => {
                                  const timeStr = eq.fuel_fill_start_time || '';
                                  const hourStr = timeStr.split(':')[0];
                                  if (!hourStr || hourStr.length < 2) return null;
                                  const hour = parseInt(hourStr, 10);
                                  if (isNaN(hour)) return null;
                                  
                                  const isOutOfRange = shift === 'pagi' 
                                    ? (hour < 6 || hour >= 18) 
                                    : (hour >= 6 && hour < 18);
                                  
                                  if (!isOutOfRange) return null;
                                  const rangeText = shift === 'pagi' ? '06:00-17:59' : '18:00-05:59';
                                  return (
                                    <span className="text-[9px] text-amber-600 bg-amber-50 px-1 rounded flex items-center gap-0.5">
                                      <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                      Di luar shift {shift} ({rangeText})
                                    </span>
                                  );
                                })()}
                                {prefilledFuelTime !== undefined && dirtyEquipmentKeys?.has(eqKey) && String(eq.fuel_fill_start_time || '') !== String(prefilledFuelTime || '') && (
                                  <span className="text-[9px] text-blue-400 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-900/30 px-1 rounded truncate">Sblm: {String(prefilledFuelTime)}</span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="p-1">
                              <div className="flex flex-col">
                                <Input
                                  ref={registerRef(visualIndex, "fuel_hm_end")}
                                  type="text"
                                  inputMode="decimal"
                                  value={eq.fuel_hm_end || ""}
                                  onChange={(e) => updateField(originalIndex, "fuel_hm_end", e.target.value)}
                                  onPaste={(e) => handleCellPaste(e, visualIndex, "fuel_hm_end")}
                                  onKeyDown={(e) => handleKeyDown(e, visualIndex, "fuel_hm_end")}
                                  onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "fuel_hm_end" })}
                                  disabled={eq.fuel_pending === true || eq.uses_hm === false}
                                  placeholder="0"
                                  className={cn(
                                    "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0",
                                    (eq.fuel_pending || eq.uses_hm === false) && "bg-muted opacity-50",
                                    activeCell?.rowIndex === visualIndex && activeCell?.field === "fuel_hm_end" && "ring-2 ring-primary",
                                    shouldShowPrefill(eq, 'fuel_hm_end') && "border-l-[3px] border-l-blue-400"
                                  )}
                                />
                                {shouldShowPrefill(eq, 'fuel_hm_end') && (
                                  <span className="text-[9px] text-blue-400 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-900/30 px-1 rounded truncate">Sblm: {getPrefilledValue(eq, 'fuel_hm_end')}</span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="p-1">
                              <div className="flex flex-col">
                                <Input
                                  ref={registerRef(visualIndex, "fuel_km_end")}
                                  type="text"
                                  inputMode="decimal"
                                  value={eq.fuel_km_end || ""}
                                  onChange={(e) => updateField(originalIndex, "fuel_km_end", e.target.value)}
                                  onPaste={(e) => handleCellPaste(e, visualIndex, "fuel_km_end")}
                                  onKeyDown={(e) => handleKeyDown(e, visualIndex, "fuel_km_end")}
                                  onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "fuel_km_end" })}
                                  disabled={eq.fuel_pending === true || eq.uses_km !== true}
                                  placeholder="0"
                                  className={cn(
                                    "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0",
                                    (eq.fuel_pending || eq.uses_km !== true) && "bg-muted opacity-50",
                                    activeCell?.rowIndex === visualIndex && activeCell?.field === "fuel_km_end" && "ring-2 ring-primary",
                                    shouldShowPrefill(eq, 'fuel_km_end') && "border-l-[3px] border-l-blue-400"
                                  )}
                                />
                                {shouldShowPrefill(eq, 'fuel_km_end') && (
                                  <span className="text-[9px] text-blue-400 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-900/30 px-1 rounded truncate">Sblm: {getPrefilledValue(eq, 'fuel_km_end')}</span>
                                )}
                              </div>
                            </TableCell>
                          </>
                          );
                        })()}
                        {showFuelColumn && (
                          <TableCell className="p-1">
                            <div className="flex flex-col">
                              <Input
                                ref={registerRef(visualIndex, "fuel_used")}
                                type="text"
                                inputMode="decimal"
                                value={eq.fuel_used || ""}
                                onChange={(e) => updateField(originalIndex, "fuel_used", e.target.value)}
                                onPaste={(e) => handleCellPaste(e, visualIndex, "fuel_used")}
                                onKeyDown={(e) => handleKeyDown(e, visualIndex, "fuel_used")}
                                onFocus={() => setActiveCell({ rowIndex: visualIndex, field: "fuel_used" })}
                                disabled={!usesFuel || eq.fuel_pending}
                                placeholder={existingEq?.fuel_filled ? String(existingEq.fuel_filled) : "0"}
                                className={cn(
                                  "h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0",
                                  (!usesFuel || eq.fuel_pending) && "bg-muted opacity-50",
                                  eq.fuel_pending && "bg-green-50",
                                  activeCell?.rowIndex === visualIndex && activeCell?.field === "fuel_used" && "ring-2 ring-primary",
                                  existingEq?.fuel_filled && !eq.fuel_used && "placeholder:text-blue-400",
                                  shouldShowPrefill(eq, 'fuel_used') && "border-l-[3px] border-l-blue-400"
                                )}
                              />
                              {shouldShowPrefill(eq, 'fuel_used') && (
                                <span className="text-[9px] text-blue-400 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-900/30 px-1 rounded truncate">
                                  Sblm: {getPrefilledValue(eq, 'fuel_used')}L
                                </span>
                              )}
                            </div>
                          </TableCell>
                        )}
                        {showStatusColumn && (
                          <TableCell className="p-1">
                            <Select
                              value={eq.status || 'standby'}
                              onValueChange={(v) => updateField(originalIndex, 'status', v)}
                            >
                              <SelectTrigger className="h-11 sm:h-8 text-xs min-h-[44px] sm:min-h-0">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {STATUS_OPTIONS.map(opt => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                        )}
                        {!isReadOnly && (linkType === 'production' || linkType === 'hm_km' || linkType === 'full') && (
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
                                      onClick={() => handleDuplicateEquipment(originalIndex)}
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
                              {(eq as any)._isDuplicate && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                                  onClick={() => handleRemoveEquipment(originalIndex)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
          </CardContent>
        </Card>
      )}

      {/* Table 2: Non-Production Presets + Manual Equipment (Support) - Collapsible */}
      {showNonProductionSection && (
        <Collapsible open={isTable2Open} onOpenChange={setIsTable2Open}>
          <Card>
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" className="flex items-center gap-2 p-0 h-auto hover:bg-transparent">
                    <Wrench className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">Alat Pendukung / BBM Lainnya</CardTitle>
                    {(nonProductionPresetData.length + manualEquipmentData.length) > 0 && (
                      <Badge variant="outline" className="text-xs">{nonProductionPresetData.length + manualEquipmentData.length}</Badge>
                    )}
                    {isTable2Open ? (
                      <ChevronUp className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                  </Button>
                </CollapsibleTrigger>
                {!isReadOnly && (
                  <>
                    <Button type="button" variant="outline" size="sm" onClick={() => setAddDialogOpen(true)} className="flex-shrink-0">
                      <Plus className="h-4 w-4 sm:mr-1" />
                      <span className="hidden sm:inline">Tambah</span>
                    </Button>
                    <AddEquipmentDialog
                      open={addDialogOpen}
                      onOpenChange={setAddDialogOpen}
                      onAdd={handleAddEquipment}
                    />
                  </>
                )}
              </div>
              <CardDescription className="text-xs">
                Alat pendukung (Genset, Pompa, dll) dan alat tambahan lainnya
              </CardDescription>
            </CardHeader>
            <CollapsibleContent>
              <CardContent className="p-2 sm:p-4 space-y-3">
                {/* Fuel link type: checkbox-based opt-in for non-production equipment */}
                {linkType === 'fuel' && nonProductionPresetData.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground mb-2">Centang alat yang diisi BBM:</p>
                    {nonProductionPresetData.map((eq, idx) => {
                      const key = eq.equipment_code || eq.equipment_name;
                      const isSelected = selectedNonProdKeys.has(key);
                      const originalIndex = equipmentData.findIndex(e => 
                        e.equipment_name === eq.equipment_name && e.equipment_code === eq.equipment_code
                      );
                      return (
                        <div key={`nonprod-fuel-${idx}`} className="space-y-1">
                          <label className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-muted/50 cursor-pointer border border-transparent hover:border-border transition-colors">
                            <Checkbox checked={isSelected} onCheckedChange={() => toggleNonProdSelection(key)} />
                            <span className="text-xs font-mono text-muted-foreground w-[50px]">{eq.equipment_code || '-'}</span>
                            <span className="text-sm font-medium">{eq.equipment_name}</span>
                          </label>
                          {isSelected && originalIndex !== -1 && (
                            <div className="ml-8 grid grid-cols-2 sm:grid-cols-4 gap-2 pb-2">
                              <div>
                                <label className="text-[10px] text-muted-foreground">BBM (L)</label>
                                <Input
                                  type="text" inputMode="decimal"
                                  value={eq.fuel_used || ''} 
                                  onChange={(e) => updateField(originalIndex, 'fuel_used', e.target.value)}
                                  placeholder="0" className="h-8 text-xs"
                                />
                              </div>
                              {eq.uses_hm !== false && (
                                <div>
                                  <label className="text-[10px] text-muted-foreground">HM Terakhir</label>
                                  <Input
                                    type="text" inputMode="decimal"
                                    value={eq.fuel_hm_end || ''}
                                    onChange={(e) => updateField(originalIndex, 'fuel_hm_end', e.target.value)}
                                    placeholder="0" className="h-8 text-xs"
                                  />
                                </div>
                              )}
                              {eq.uses_km && (
                                <div>
                                  <label className="text-[10px] text-muted-foreground">KM Terakhir</label>
                                  <Input
                                    type="text" inputMode="decimal"
                                    value={eq.fuel_km_end || ''}
                                    onChange={(e) => updateField(originalIndex, 'fuel_km_end', e.target.value)}
                                    placeholder="0" className="h-8 text-xs"
                                  />
                                </div>
                              )}
                              <div>
                                <label className="text-[10px] text-muted-foreground">Jam Pengisian</label>
                                <div className="flex items-center">
                                  <Input
                                    type="text" inputMode="numeric" maxLength={2}
                                    value={(eq.fuel_fill_start_time || '').split(':')[0] || ''}
                                    onChange={(e) => {
                                      const val = e.target.value.replace(/\D/g, '').slice(0, 2);
                                      const minutes = (eq.fuel_fill_start_time || '').split(':')[1] || '';
                                      updateField(originalIndex, 'fuel_fill_start_time', minutes ? `${val}:${minutes}` : val);
                                      if (val.length === 2) {
                                        const minInput = e.target.parentElement?.querySelector('[data-minute-input]') as HTMLInputElement;
                                        if (minInput) minInput.focus();
                                      }
                                    }}
                                    placeholder="HH" className="h-8 text-xs w-[36px] text-center rounded-r-none border-r-0 px-1"
                                  />
                                  <span className="text-muted-foreground font-bold text-xs bg-muted/50 border-y border-input h-8 flex items-center px-0.5">:</span>
                                  <Input
                                    type="text" inputMode="numeric" maxLength={2} data-minute-input=""
                                    value={(eq.fuel_fill_start_time || '').split(':')[1] || ''}
                                    onChange={(e) => {
                                      const val = e.target.value.replace(/\D/g, '').slice(0, 2);
                                      const hours = (eq.fuel_fill_start_time || '').split(':')[0] || '';
                                      updateField(originalIndex, 'fuel_fill_start_time', `${hours}:${val}`);
                                    }}
                                    placeholder="MM" className="h-8 text-xs w-[36px] text-center rounded-l-none border-l-0 px-1"
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                
                {/* Non-fuel mode: original table layout */}
                {linkType !== 'fuel' && (
                <>
                {/* Mobile scroll indicator */}
                <div className="sm:hidden text-xs text-muted-foreground text-center py-1 bg-muted/30 rounded-lg">
                  ← Geser ke kanan untuk melihat kolom lainnya →
                </div>
                {/* All Table 2 equipment (non-production presets + manual) in unified table */}
                {(nonProductionPresetData.length > 0 || manualEquipmentData.length > 0) && (
                  <ScrollArea className="w-full whitespace-nowrap rounded-md border">
                    <Table className="text-xs">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="h-8 px-2 text-xs w-[30px]">#</TableHead>
                          <TableHead className="h-8 px-2 text-xs w-[100px]">Nama Alat</TableHead>
                          <TableHead className="h-8 px-2 text-xs w-[70px]">Kode</TableHead>
                          {showOperatorColumn && <TableHead className="h-8 px-2 text-xs w-[90px]">Operator</TableHead>}
                          {showHMColumns && <TableHead className="h-8 px-2 text-xs w-[70px]">HM Awal</TableHead>}
                          {showHMColumns && <TableHead className="h-8 px-2 text-xs w-[70px]">HM Akhir</TableHead>}
                          {showHMColumns && <TableHead className="h-8 px-2 text-xs w-[70px]">KM Awal</TableHead>}
                          {showHMColumns && <TableHead className="h-8 px-2 text-xs w-[70px]">KM Akhir</TableHead>}
                          {showFuelColumn && <TableHead className="h-8 px-2 text-xs w-[70px]">BBM (L)</TableHead>}
                          <TableHead className="h-8 px-2 text-xs w-[40px]"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {/* Non-production preset rows */}
                        {nonProductionPresetData.map((eq, idx) => {
                          const originalIndex = equipmentData.findIndex(e => 
                            e.equipment_name === eq.equipment_name && e.equipment_code === eq.equipment_code
                          );
                          return (
                            <TableRow key={`nonprod-${idx}`}>
                              <TableCell className="p-1 text-muted-foreground">{idx + 1}</TableCell>
                              <TableCell className="p-1 font-medium">{eq.equipment_name}</TableCell>
                              <TableCell className="p-1 text-muted-foreground">{eq.equipment_code || '-'}</TableCell>
                              {showOperatorColumn && (
                                <TableCell className="p-1">
                                  <Input
                                    placeholder="Operator"
                                    value={eq.operator_name || ''}
                                    onChange={(e) => updateField(originalIndex, 'operator_name', e.target.value)}
                                    className="h-7 text-xs"
                                  />
                                </TableCell>
                              )}
                              {showHMColumns && (
                                <TableCell className="p-1">
                                  {eq.uses_hm !== false ? (
                                    <Input
                                      type="text"
                                      inputMode="decimal"
                                      placeholder="HM Awal"
                                      value={eq.hm_start || ''}
                                      onChange={(e) => updateField(originalIndex, 'hm_start', e.target.value)}
                                      className="h-7 text-xs"
                                    />
                                  ) : <span className="text-muted-foreground">-</span>}
                                </TableCell>
                              )}
                              {showHMColumns && (
                                <TableCell className="p-1">
                                  {eq.uses_hm !== false ? (
                                    <Input
                                      type="text"
                                      inputMode="decimal"
                                      placeholder="HM Akhir"
                                      value={eq.hm_end || ''}
                                      onChange={(e) => updateField(originalIndex, 'hm_end', e.target.value)}
                                      className="h-7 text-xs"
                                    />
                                  ) : <span className="text-muted-foreground">-</span>}
                                </TableCell>
                              )}
                              {/* KM columns for non-production presets - respect showHMColumns */}
                              {showHMColumns && (
                                <TableCell className="p-1">
                                  {eq.uses_km ? (
                                    <Input
                                      type="text"
                                      inputMode="numeric"
                                      placeholder="KM Awal"
                                      value={eq.km_start || ''}
                                      onChange={(e) => updateField(originalIndex, 'km_start', e.target.value)}
                                      className="h-7 text-xs"
                                    />
                                  ) : <span className="text-muted-foreground">-</span>}
                                </TableCell>
                              )}
                              {showHMColumns && (
                                <TableCell className="p-1">
                                  {eq.uses_km ? (
                                    <Input
                                      type="text"
                                      inputMode="numeric"
                                      placeholder="KM Akhir"
                                      value={eq.km_end || ''}
                                      onChange={(e) => updateField(originalIndex, 'km_end', e.target.value)}
                                      className="h-7 text-xs"
                                    />
                                  ) : <span className="text-muted-foreground">-</span>}
                                </TableCell>
                              )}
                              {showFuelColumn && (
                                <TableCell className="p-1">
                                  {eq.uses_fuel !== false ? (
                                    <Input
                                      type="text"
                                      inputMode="decimal"
                                      placeholder="BBM (L)"
                                      value={eq.fuel_used || ''}
                                      onChange={(e) => updateField(originalIndex, 'fuel_used', parseFloat(e.target.value) || undefined)}
                                      className="h-7 text-xs"
                                    />
                                  ) : <span className="text-muted-foreground">-</span>}
                                </TableCell>
                              )}
                              <TableCell className="p-1"></TableCell>
                            </TableRow>
                          );
                        })}
                        {/* Manually added equipment rows */}
                        {manualEquipmentData.map((eq, idx) => {
                          const originalIndex = equipmentData.findIndex(e => e === eq);
                          const warning = manualNameWarning[originalIndex];
                          const rowNum = nonProductionPresetData.length + idx + 1;
                          
                          return (
                            <React.Fragment key={`manual-${idx}`}>
                              <TableRow>
                                <TableCell className="p-1 text-muted-foreground">{rowNum}</TableCell>
                                <TableCell className="p-1">
                                  <Input
                                    placeholder="Nama Alat"
                                    value={eq.equipment_name}
                                    onChange={(e) => {
                                      updateField(originalIndex, 'equipment_name', e.target.value);
                                      validateManualEquipmentName(originalIndex, e.target.value);
                                    }}
                                    list="equipment-suggestions"
                                    className={cn("h-7 text-xs", warning && "border-amber-500")}
                                  />
                                </TableCell>
                                <TableCell className="p-1">
                                  <Input
                                    placeholder="Kode"
                                    value={eq.equipment_code || ''}
                                    onChange={(e) => updateField(originalIndex, 'equipment_code', e.target.value)}
                                    className="h-7 text-xs"
                                  />
                                </TableCell>
                                {showOperatorColumn && (
                                  <TableCell className="p-1">
                                    <Input
                                      placeholder="Operator"
                                      value={eq.operator_name || ''}
                                      onChange={(e) => updateField(originalIndex, 'operator_name', e.target.value)}
                                      className="h-7 text-xs"
                                    />
                                  </TableCell>
                                )}
                                {showHMColumns && (
                                  <TableCell className="p-1">
                                    {eq.uses_hm ? (
                                      <Input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="HM Awal"
                                        value={eq.hm_start || ''}
                                        onChange={(e) => updateField(originalIndex, 'hm_start', e.target.value)}
                                        className="h-7 text-xs"
                                      />
                                    ) : <span className="text-muted-foreground">-</span>}
                                  </TableCell>
                                )}
                                {showHMColumns && (
                                  <TableCell className="p-1">
                                    {eq.uses_hm ? (
                                      <Input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="HM Akhir"
                                        value={eq.hm_end || ''}
                                        onChange={(e) => updateField(originalIndex, 'hm_end', e.target.value)}
                                        className="h-7 text-xs"
                                      />
                                    ) : <span className="text-muted-foreground">-</span>}
                                  </TableCell>
                                )}
                                {/* KM columns for manual equipment - respect showHMColumns */}
                                {showHMColumns && (
                                  <TableCell className="p-1">
                                    {eq.uses_km ? (
                                      <Input
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="KM Awal"
                                        value={eq.km_start || ''}
                                        onChange={(e) => updateField(originalIndex, 'km_start', e.target.value)}
                                        className="h-7 text-xs"
                                      />
                                    ) : <span className="text-muted-foreground">-</span>}
                                  </TableCell>
                                )}
                                {showHMColumns && (
                                  <TableCell className="p-1">
                                    {eq.uses_km ? (
                                      <Input
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="KM Akhir"
                                        value={eq.km_end || ''}
                                        onChange={(e) => updateField(originalIndex, 'km_end', e.target.value)}
                                        className="h-7 text-xs"
                                      />
                                    ) : <span className="text-muted-foreground">-</span>}
                                  </TableCell>
                                )}
                                {showFuelColumn && (
                                  <TableCell className="p-1">
                                    {eq.uses_fuel !== false ? (
                                      <Input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="BBM (L)"
                                        value={eq.fuel_used || ''}
                                        onChange={(e) => updateField(originalIndex, 'fuel_used', parseFloat(e.target.value) || undefined)}
                                        className="h-7 text-xs"
                                      />
                                    ) : <span className="text-muted-foreground">-</span>}
                                  </TableCell>
                                )}
                                <TableCell className="p-1">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleRemoveEquipment(originalIndex)}
                                    className="h-7 w-7 text-destructive"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                              {warning && (
                                <TableRow>
                                  <TableCell colSpan={10} className="p-1">
                                    <p className="text-xs text-amber-600 flex items-center gap-1">
                                      <AlertTriangle className="h-3 w-3 shrink-0" />
                                      {warning}
                                    </p>
                                  </TableCell>
                                </TableRow>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </TableBody>
                    </Table>
                    {/* Datalist for equipment name suggestions */}
                    <datalist id="equipment-suggestions">
                      {presets.map((p, i) => (
                        <option key={`preset-${i}`} value={p.equipment_name} />
                      ))}
                      {existingEquipmentLogs.map((e, i) => (
                        <option key={`existing-${i}`} value={e.equipment_name} />
                      ))}
                    </datalist>
                    <ScrollBar orientation="horizontal" />
                  </ScrollArea>
                )}

                {/* Empty state */}
                {nonProductionPresetData.length === 0 && manualEquipmentData.length === 0 && (
                  <p className="text-center text-muted-foreground py-4 text-sm">
                    Belum ada data. Klik "Tambah" untuk menambahkan.
                  </p>
                )}
                </>
                )}
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      )}
    </div>
  );
}
