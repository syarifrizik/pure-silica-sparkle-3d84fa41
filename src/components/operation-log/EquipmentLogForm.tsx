import { useState, useRef, useEffect, useMemo } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragOverlay,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Trash2, Plus, Wrench, Check, Clock, Gauge, ArrowDownUp, Fuel, Car, Droplet, Package, CheckSquare, X, TableProperties, AlertTriangle } from "lucide-react";
import { EquipmentLogInput, STATUS_OPTIONS, EquipmentTemplate } from "@/types/operationLog";
import { useEquipmentHistory, useEquipmentTemplates, useCategorySettings, CategorySetting } from "@/hooks/useOperationLogs";
import { cn } from "@/lib/utils";
import { SortableEquipmentItem } from "./SortableEquipmentItem";
import { EquipmentTemplateSelector } from "./EquipmentTemplateSelector";
import { QuickInputTable } from "./QuickInputTable";
import { parseIndonesianNumber, formatIndonesianDecimal } from "@/lib/indonesianNumber";
import { detectDuplicates, DuplicateWarning, detectExactDuplicates, removeExactDuplicates, ExactDuplicate } from "@/lib/equipmentUtils";
import { toast } from "sonner";

interface EquipmentLogFormProps {
  equipments: EquipmentLogInput[];
  onChange: (equipments: EquipmentLogInput[]) => void;
  fuelReceived?: number;
}

const emptyEquipment: EquipmentLogInput = {
  equipment_name: "",
  equipment_code: "",
  hm_start: "",
  hm_end: "",
  fuel_used: "",
  status: "standby", // Default standby untuk equipment baru
  operator_name: "",
  notes: "",
  uses_hm: true,
  uses_km: false,
  km_start: "",
  km_end: "",
  operating_start_time: "",
  operating_end_time: "",
  hm_pending: false,
  km_pending: false,
  fuel_pending: false,
  uses_fuel: true,
  operator_pending: false,
};

function calculateDuration(startTime: string, endTime: string): number {
  if (!startTime || !endTime) return 0;
  const [startH, startM] = startTime.split(":").map(Number);
  const [endH, endM] = endTime.split(":").map(Number);
  let startMinutes = startH * 60 + (startM || 0);
  let endMinutes = endH * 60 + (endM || 0);
  if (endMinutes < startMinutes) endMinutes += 24 * 60;
  return (endMinutes - startMinutes) / 60;
}

// Helper untuk kapitalisasi nama (Title Case)
function capitalizeWords(str: string): string {
  if (!str) return str;
  return str
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

// Helper untuk normalisasi nama operator (untuk deteksi duplikat)
function normalizeOperatorName(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, ' ');
}

export function EquipmentLogForm({ equipments, onChange, fuelReceived = 0 }: EquipmentLogFormProps) {
  const { data: equipmentHistory } = useEquipmentHistory();
  const { data: equipmentTemplates = [] } = useEquipmentTemplates();
  const { data: categorySettings = [] } = useCategorySettings();
  const [showNameSuggestions, setShowNameSuggestions] = useState<number | null>(null);
  const [showOperatorSuggestions, setShowOperatorSuggestions] = useState<number | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showTemplateSelector, setShowTemplateSelector] = useState(false);
  const [showQuickInput, setShowQuickInput] = useState(true);
  const [selectedForDelete, setSelectedForDelete] = useState<Set<number>>(new Set());
  const [bulkDeleteMode, setBulkDeleteMode] = useState(false);
  const nameInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const operatorInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const totalFuelFilled = equipments.reduce((sum, eq) => {
    if (eq.uses_fuel === false) return sum;
    return sum + parseIndonesianNumber(String(eq.fuel_used));
  }, 0);
  const totalKm = equipments.reduce((sum, eq) => {
    if (!eq.uses_km) return sum;
    const kmStart = parseIndonesianNumber(String(eq.km_start));
    const kmEnd = parseIndonesianNumber(String(eq.km_end));
    return sum + Math.max(0, kmEnd - kmStart);
  }, 0);

  const pendingHMCount = useMemo(() => equipments.filter(eq => eq.hm_pending && eq.uses_hm !== false).length, [equipments]);
  const pendingKMCount = useMemo(() => equipments.filter(eq => eq.km_pending && eq.uses_km === true).length, [equipments]);
  const pendingFuelCount = useMemo(() => equipments.filter(eq => eq.fuel_pending).length, [equipments]);
  const pendingOperatorCount = useMemo(() => equipments.filter(eq => eq.operator_pending).length, [equipments]);
  const equipmentIds = useMemo(() => equipments.map((_, index) => `equipment-${index}`), [equipments.length]);
  
  // Detect duplicates for visual warnings
  const duplicateDetection = useMemo(() => detectDuplicates(equipments), [equipments]);
  
  // Detect EXACT duplicates (completely identical entries) for removal
  const exactDuplicates = useMemo(() => detectExactDuplicates(equipments), [equipments]);
  const hasExactDuplicates = exactDuplicates.length > 0;
  const totalExactDuplicateCount = exactDuplicates.reduce((sum, dup) => sum + dup.indices.length - 1, 0);
  
  // Function to remove exact duplicates
  const handleRemoveExactDuplicates = () => {
    if (!hasExactDuplicates) return;
    const cleaned = removeExactDuplicates(equipments);
    const removedCount = equipments.length - cleaned.length;
    onChange(cleaned);
    toast.success(`Berhasil menghapus ${removedCount} entry duplikat`);
  };

  const addEquipment = () => onChange([...equipments, { ...emptyEquipment }]);
  const removeEquipment = (index: number) => onChange(equipments.filter((_, i) => i !== index));
  
  const toggleSelectForDelete = (index: number) => {
    setSelectedForDelete(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };
  
  const selectAllForDelete = () => {
    if (selectedForDelete.size === equipments.length) {
      setSelectedForDelete(new Set());
    } else {
      setSelectedForDelete(new Set(equipments.map((_, i) => i)));
    }
  };
  
  const handleBulkDelete = () => {
    if (selectedForDelete.size === 0) return;
    onChange(equipments.filter((_, i) => !selectedForDelete.has(i)));
    setSelectedForDelete(new Set());
    setBulkDeleteMode(false);
  };
  
  const cancelBulkDelete = () => {
    setSelectedForDelete(new Set());
    setBulkDeleteMode(false);
  };

  // NEW: Function untuk update multiple fields sekaligus (menghindari race condition)
  const updateEquipmentMultiple = (index: number, updates: Partial<EquipmentLogInput>) => {
    const updated = [...equipments];
    updated[index] = { ...updated[index], ...updates };
    onChange(updated);
  };

  const updateEquipment = (index: number, field: keyof EquipmentLogInput, value: string | number | boolean) => {
    const updated = [...equipments];
    
    // Auto-capitalize operator name
    let processedValue = value;
    if (field === "operator_name" && typeof value === "string") {
      processedValue = capitalizeWords(value);
    }
    
    updated[index] = { ...updated[index], [field]: processedValue };
    if (field === "uses_hm" && value === false) {
      updated[index].hm_start = "";
      updated[index].hm_end = "";
      updated[index].hm_pending = false;
    }
    if (field === "uses_hm" && value === true) {
      updated[index].operating_start_time = "";
      updated[index].operating_end_time = "";
    }
    if (field === "hm_pending" && value === true) {
      // Don't clear HM values - preserve them in case user toggles back
      // Jika HM pending dicentang, status menjadi operasi (alat beroperasi, data pending)
      updated[index].status = "operasi";
    }
    if (field === "km_pending" && value === true) {
      // Don't clear KM values - preserve them in case user toggles back
      // Jika KM pending dicentang, status menjadi operasi (alat beroperasi, data pending)
      updated[index].status = "operasi";
    }
    if (field === "uses_km" && value === false) {
      updated[index].km_start = "";
      updated[index].km_end = "";
      updated[index].km_pending = false;
    }
    if (field === "uses_fuel" && value === false) {
      updated[index].fuel_used = "";
      updated[index].fuel_pending = false;
    }
    if (field === "fuel_pending" && value === true) {
      // Don't clear fuel value - preserve it in case user toggles back
    }
    
    // Auto-enable KM untuk kode unit yang mengandung "DT" (JANGAN disable HM)
    // DT (Dump Truck) seharusnya bisa memiliki HM DAN KM aktif bersamaan
    if (field === "equipment_code") {
      const code = String(value).toUpperCase();
      if (code.includes("DT")) {
        updated[index].uses_km = true;
        // PERBAIKAN: Tidak lagi memaksa uses_hm = false, biarkan user/template menentukan
      }
    }
    
    // AUTO-SET STATUS berdasarkan HM/KM/operator/pending
    // PENTING: JANGAN override status jika user sudah set ke maintenance/breakdown secara manual
    if (field === "hm_start" || field === "hm_end" || field === "km_start" || field === "km_end" || field === "operator_name") {
      const eq = updated[index];
      const currentStatus = eq.status;
      
      // Jika fuel-only item DAN bukan produksi, status selalu "-"
      // Production equipment TIDAK boleh jadi "-" meskipun HM/KM off
      if (eq.uses_hm === false && eq.uses_km !== true && eq.is_production !== true) {
        updated[index].status = "-";
      } else {
        // JANGAN auto-set status jika sudah maintenance atau breakdown
        // User sudah memilih status tersebut secara manual, jadi kita harus preserve
        if (currentStatus === "maintenance" || currentStatus === "breakdown") {
          // Preserve status, jangan override
        } else {
          // Hanya auto-set ke operasi/standby jika belum maintenance/breakdown
          const hmStart = parseIndonesianNumber(String(eq.hm_start));
          const hmEnd = parseIndonesianNumber(String(eq.hm_end));
          const kmStart = parseIndonesianNumber(String(eq.km_start));
          const kmEnd = parseIndonesianNumber(String(eq.km_end));
          const opName = String(eq.operator_name || '').trim();
          const hasOperator = opName.length > 0 && opName !== '-';
          
          const hasHMValue = eq.uses_hm !== false && (hmStart > 0 || hmEnd > 0);
          const hasKMValue = eq.uses_km === true && (kmStart > 0 || kmEnd > 0);
          const isPending = eq.hm_pending || eq.km_pending;
          
          if (hasHMValue || hasKMValue || hasOperator) {
            updated[index].status = "operasi";
          } else if (!isPending) {
            // Preserve previous status if it was maintenance/breakdown
            const prevStatus = eq.previous_status;
            if (prevStatus === "maintenance" || prevStatus === "breakdown") {
              updated[index].status = prevStatus;
            } else {
              updated[index].status = "standby";
            }
          }
        }
      }
    }
    
    // Jika user manual mengubah status, simpan sebagai previous_status untuk referensi
    if (field === "status") {
      updated[index].previous_status = value as EquipmentLogInput['status'];
    }
    
    onChange(updated);
  };

  // Detect similar operator names (potential duplicates)
  const operatorDuplicates = useMemo(() => {
    if (!equipmentHistory?.operators) return {};
    const normalized: Record<string, string[]> = {};
    equipmentHistory.operators.forEach(name => {
      const key = normalizeOperatorName(name);
      if (!normalized[key]) normalized[key] = [];
      if (!normalized[key].includes(name)) {
        normalized[key].push(name);
      }
    });
    
    // Return groups with more than 1 variation
    return Object.entries(normalized)
      .filter(([_, names]) => names.length > 1)
      .reduce((acc, [key, names]) => ({ ...acc, [key]: names }), {} as Record<string, string[]>);
  }, [equipmentHistory?.operators]);

  // Get similar names warning for current input
  const getSimilarNameWarning = (currentName: string): string | null => {
    if (!currentName.trim()) return null;
    const normalizedCurrent = normalizeOperatorName(currentName);
    const similar = operatorDuplicates[normalizedCurrent];
    if (similar && similar.length > 1) {
      const otherVariations = similar.filter(n => n !== currentName);
      if (otherVariations.length > 0) {
        return `Nama mirip: ${otherVariations.join(", ")}`;
      }
    }
    return null;
  };

  // Enhanced selectEquipmentName - uses template data for toggles
  const selectEquipmentName = (index: number, name: string, template?: EquipmentTemplate) => {
    const updated = [...equipments];
    
    // If we have template info, use it for toggles
    if (template) {
      updated[index] = { 
        ...updated[index], 
        equipment_name: template.equipment_name,
        equipment_code: template.equipment_code || "",
        uses_hm: template.uses_hm !== false,
        uses_km: template.uses_km || false,
        uses_fuel: template.uses_fuel !== false,
        vendor: template.vendor || undefined,
        category: template.category || undefined,
      };
    } else {
      // Fallback to history-based lookup
      const code = equipmentHistory?.nameToCode[name] || updated[index].equipment_code;
      
      // Auto-enable KM for Dump Truck / DT / Shacman (JANGAN disable HM)
      const isDumpTruck = name.toLowerCase().includes('dump truck') || 
                          name.toLowerCase().includes('shacman') ||
                          code?.toUpperCase().startsWith('DT');
      
      // PERBAIKAN: DT bisa punya KM DAN HM aktif bersamaan
      updated[index] = { 
        ...updated[index], 
        equipment_name: name,
        equipment_code: code,
        uses_km: isDumpTruck || updated[index].uses_km,
        // Tidak lagi memaksa uses_hm = false untuk DT
      };
    }
    
    onChange(updated);
    setShowNameSuggestions(null);
  };

  // Enhanced selectEquipmentCode - syncs name and toggles from template
  const selectEquipmentCode = (index: number, code: string, template?: EquipmentTemplate) => {
    const updated = [...equipments];
    
    if (template) {
      updated[index] = { 
        ...updated[index], 
        equipment_name: template.equipment_name,
        equipment_code: template.equipment_code || "",
        uses_hm: template.uses_hm !== false,
        uses_km: template.uses_km || false,
        uses_fuel: template.uses_fuel !== false,
        vendor: template.vendor || undefined,
        category: template.category || undefined,
      };
    } else {
      updated[index] = { 
        ...updated[index], 
        equipment_code: code,
      };
    }
    
    onChange(updated);
  };

  const selectOperatorName = (index: number, name: string) => {
    updateEquipment(index, "operator_name", name);
    setShowOperatorSuggestions(null);
  };

  // Get combined suggestions from templates and history
  const getFilteredNames = (input: string): Array<{ name: string; code?: string; template?: EquipmentTemplate }> => {
    const suggestions: Array<{ name: string; code?: string; template?: EquipmentTemplate }> = [];
    const addedNames = new Set<string>();
    
    // First, add matching templates (priority)
    equipmentTemplates.forEach(t => {
      const matchesName = t.equipment_name.toLowerCase().includes(input.toLowerCase());
      const matchesCode = t.equipment_code?.toLowerCase().includes(input.toLowerCase());
      
      if ((matchesName || matchesCode) && !addedNames.has(t.equipment_name)) {
        addedNames.add(t.equipment_name);
        suggestions.push({ 
          name: t.equipment_name, 
          code: t.equipment_code || undefined, 
          template: t 
        });
      }
    });
    
    // Then add from history (if not already in suggestions)
    if (equipmentHistory?.names) {
      equipmentHistory.names.forEach(name => {
        if (name.toLowerCase().includes(input.toLowerCase()) && !addedNames.has(name)) {
          addedNames.add(name);
          suggestions.push({ 
            name, 
            code: equipmentHistory.nameToCode[name] 
          });
        }
      });
    }
    
    return suggestions.slice(0, 12);
  };

  // Get code suggestions from templates
  const getFilteredCodes = (input: string): Array<{ code: string; name: string; template?: EquipmentTemplate }> => {
    const suggestions: Array<{ code: string; name: string; template?: EquipmentTemplate }> = [];
    const addedCodes = new Set<string>();
    
    equipmentTemplates.forEach(t => {
      if (t.equipment_code) {
        const matchesCode = t.equipment_code.toLowerCase().includes(input.toLowerCase());
        
        if (matchesCode && !addedCodes.has(t.equipment_code)) {
          addedCodes.add(t.equipment_code);
          suggestions.push({ 
            code: t.equipment_code, 
            name: t.equipment_name,
            template: t 
          });
        }
      }
    });
    
    return suggestions.slice(0, 12);
  };

  const getFilteredOperators = (input: string): Array<{ name: string; isDuplicate: boolean }> => {
    if (!equipmentHistory?.operators) return [];
    const normalizedInput = normalizeOperatorName(input);
    
    // Group operators by normalized name and return unique display names
    const seen = new Set<string>();
    const results: Array<{ name: string; isDuplicate: boolean }> = [];
    
    equipmentHistory.operators.forEach(name => {
      const normalizedName = normalizeOperatorName(name);
      const displayName = capitalizeWords(name); // Always show as Title Case
      
      if (!seen.has(normalizedName) && normalizedName.includes(normalizedInput)) {
        seen.add(normalizedName);
        const hasDuplicates = operatorDuplicates[normalizedName]?.length > 1;
        results.push({ name: displayName, isDuplicate: hasDuplicates });
      }
    });
    
    return results.slice(0, 8);
  };

  const handleImportTemplates = (importedEquipments: EquipmentLogInput[]) => {
    // Filter out duplicates - don't add equipment that already exists
    const existingNames = new Set(equipments.map(eq => eq.equipment_name.toLowerCase()));
    const newEquipments = importedEquipments.filter(
      eq => !existingNames.has(eq.equipment_name.toLowerCase())
    );
    
    if (newEquipments.length > 0) {
      // Filter out empty equipment entries before adding new ones
      const nonEmptyExisting = equipments.filter(eq => eq.equipment_name.trim());
      onChange([...nonEmptyExisting, ...newEquipments]);
    }
  };

  const existingEquipmentNames = useMemo(() => 
    equipments.map(eq => eq.equipment_name).filter(name => name.trim()),
    [equipments]
  );

  // Fungsi untuk menghitung status otomatis berdasarkan HM/KM/operator/pending
  const calculateAutoStatus = (eq: EquipmentLogInput): "operasi" | "standby" | "maintenance" | "breakdown" | "-" => {
    // Jika fuel-only DAN bukan produksi → status "-"
    // Production equipment tetap minimal "standby"
    if (eq.uses_hm === false && eq.uses_km !== true && eq.is_production !== true) {
      return "-";
    }
    
    // Preserve previous status if it was maintenance/breakdown
    const prevStatus = eq.previous_status;
    if (prevStatus === "maintenance" || prevStatus === "breakdown") {
      return prevStatus;
    }
    
    // Auto operasi untuk Genset atau production equipment tanpa HM/KM
    const isGenset = (eq.equipment_name || '').toLowerCase().includes('genset');
    if (isGenset && eq.is_production !== false) {
      return "operasi";
    }
    
    const hmStart = parseIndonesianNumber(String(eq.hm_start));
    const hmEnd = parseIndonesianNumber(String(eq.hm_end));
    const kmStart = parseIndonesianNumber(String(eq.km_start));
    const kmEnd = parseIndonesianNumber(String(eq.km_end));
    // Treat "-" as empty
    const operatorName = String(eq.operator_name || '').trim();
    const hasOperator = operatorName.length > 0 && operatorName !== '-';
    
    const hasHMValue = eq.uses_hm !== false && (hmStart > 0 || hmEnd > 0);
    const hasKMValue = eq.uses_km === true && (kmStart > 0 || kmEnd > 0);
    const isPending = eq.hm_pending || eq.km_pending;
    
    // Ada data HM/KM/operator/pending = operasi
    if (hasHMValue || hasKMValue || isPending || hasOperator) {
      return "operasi";
    }
    
    // Production equipment tanpa HM/KM tracking → tetap standby
    if (eq.is_production === true && eq.uses_hm === false && eq.uses_km !== true) {
      return "standby";
    }
    
    // Default standby
    return "standby";
  };

  // Auto-set status dan auto-enable KM untuk DT saat equipment di-load (untuk edit mode dan new log dari template)
  // PERBAIKAN: Tidak lagi memaksa uses_hm = false untuk DT, hanya auto-enable KM
  const hasAutoSetRef = useRef(false);
  useEffect(() => {
    // Hanya jalankan sekali saat pertama kali ada equipment dengan nama
    if (hasAutoSetRef.current) return;
    
    const hasNamedEquipment = equipments.some(eq => eq.equipment_name.trim());
    if (!hasNamedEquipment) return;
    
    hasAutoSetRef.current = true;
    
    const needsUpdate = equipments.some(eq => {
      if (!eq.equipment_name.trim()) return false;
      const autoStatus = calculateAutoStatus(eq);
      
      // Check if DT equipment needs KM auto-enable (JANGAN cek HM, biarkan apa adanya)
      const code = String(eq.equipment_code || '').toUpperCase();
      const name = String(eq.equipment_name || '').toLowerCase();
      const isDT = code.includes("DT") || name.includes("dump truck") || name.includes("shacman");
      const needsKMAutoEnable = isDT && !eq.uses_km;
      
      return eq.status !== autoStatus || needsKMAutoEnable;
    });
    
    if (needsUpdate) {
      const updatedEquipments = equipments.map(eq => {
        if (!eq.equipment_name.trim()) return eq;
        
        // Auto-enable KM untuk DT (Dump Truck) - JANGAN ubah uses_hm
        const code = String(eq.equipment_code || '').toUpperCase();
        const name = String(eq.equipment_name || '').toLowerCase();
        const isDT = code.includes("DT") || name.includes("dump truck") || name.includes("shacman");
        
        return {
          ...eq,
          status: calculateAutoStatus(eq),
          // PERBAIKAN: Hanya auto-enable KM, jangan paksa disable HM
          uses_km: isDT ? true : eq.uses_km,
          // uses_hm tetap tidak diubah - biarkan sesuai template/data
        };
      });
      onChange(updatedEquipments);
    }
  }, [equipments, onChange]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".equipment-autocomplete")) {
        setShowNameSuggestions(null);
        setShowOperatorSuggestions(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleDragStart = (event: DragStartEvent) => setActiveId(event.active.id as string);
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (over && active.id !== over.id) {
      const oldIndex = equipmentIds.indexOf(active.id as string);
      const newIndex = equipmentIds.indexOf(over.id as string);
      if (oldIndex !== -1 && newIndex !== -1) onChange(arrayMove(equipments, oldIndex, newIndex));
    }
  };
  const handleDragCancel = () => setActiveId(null);

  const activeIndex = activeId ? equipmentIds.indexOf(activeId) : -1;
  const activeEquipment = activeIndex !== -1 ? equipments[activeIndex] : null;

  const renderEquipmentCard = (eq: EquipmentLogInput, index: number, isOverlay = false) => {
    const filteredNames = getFilteredNames(eq.equipment_name);
    const filteredOperators = getFilteredOperators(eq.operator_name);
    const lastStatus = equipmentHistory?.latestStatus?.[eq.equipment_name];
    const usesHM = eq.uses_hm !== false;
    const usesKM = eq.uses_km === true;
    const usesFuel = eq.uses_fuel !== false;

    return (
      <div className={cn("space-y-4", isOverlay && "opacity-90")}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 flex-wrap">
            {bulkDeleteMode && (
              <Checkbox
                checked={selectedForDelete.has(index)}
                onCheckedChange={() => toggleSelectForDelete(index)}
                className="mr-1"
              />
            )}
            <span className="font-medium text-sm">Alat #{index + 1}</span>
            <Badge variant="outline" className={cn("text-xs", usesHM ? "border-primary/50 text-primary" : "border-cyan-500 text-cyan-600")}>
              {usesHM ? <><Gauge className="h-3 w-3 mr-1" />HM</> : <><Clock className="h-3 w-3 mr-1" />Waktu</>}
            </Badge>
            {usesKM && <Badge variant="outline" className="text-xs border-blue-500 text-blue-600"><Car className="h-3 w-3 mr-1" />KM</Badge>}
            {!usesFuel && <Badge variant="outline" className="text-xs border-gray-400 text-gray-500"><Droplet className="h-3 w-3 mr-1" />Tanpa BBM</Badge>}
            {eq.hm_pending && usesHM && <Badge variant="outline" className="text-xs border-amber-500 text-amber-600 bg-amber-50"><Clock className="h-3 w-3 mr-1" />HM Pending</Badge>}
            {eq.km_pending && usesKM && <Badge variant="outline" className="text-xs border-amber-500 text-amber-600 bg-amber-50"><Car className="h-3 w-3 mr-1" />KM Pending</Badge>}
            {eq.fuel_pending && usesFuel && <Badge variant="outline" className="text-xs border-orange-500 text-orange-600 bg-orange-50"><Fuel className="h-3 w-3 mr-1" />BBM Pending</Badge>}
            {eq.operator_pending && <Badge variant="outline" className="text-xs border-purple-500 text-purple-600 bg-purple-50">Operator Pending</Badge>}
            {lastStatus && lastStatus.status !== "operasi" && eq.equipment_name && (
              <Badge variant="outline" className={cn("text-xs", lastStatus.status === "maintenance" && "border-blue-500 text-blue-600", lastStatus.status === "breakdown" && "border-red-500 text-red-600", lastStatus.status === "standby" && "border-yellow-500 text-yellow-600")}>
                Terakhir: {STATUS_OPTIONS.find(s => s.value === lastStatus.status)?.label}
              </Badge>
            )}
          </div>
          {!bulkDeleteMode && (
            <Button type="button" variant="ghost" size="sm" onClick={() => removeEquipment(index)} className="text-destructive hover:text-destructive">
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2 equipment-autocomplete relative">
            <Label htmlFor={`eq-name-${index}`}>Nama Alat *</Label>
            <Input id={`eq-name-${index}`} ref={(el) => (nameInputRefs.current[index] = el)} placeholder="cth: Excavator PC-200" value={eq.equipment_name} onChange={(e) => { updateEquipment(index, "equipment_name", e.target.value); setShowNameSuggestions(index); }} onFocus={() => setShowNameSuggestions(index)} autoComplete="off" required />
            {showNameSuggestions === index && filteredNames.length > 0 && !isOverlay && (
              <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-lg">
                <div className="px-3 py-2 text-xs font-medium text-muted-foreground border-b">
                  {filteredNames.some(s => s.template) ? "Template & Riwayat Alat" : "Riwayat Alat"}
                </div>
                <div className="max-h-48 overflow-y-auto">
                  {filteredNames.map((suggestion, i) => (
                    <button 
                      key={i} 
                      type="button" 
                      className="w-full px-3 py-2 text-left text-sm hover:bg-accent flex items-center justify-between gap-2" 
                      onMouseDown={(e) => { 
                        e.preventDefault(); 
                        selectEquipmentName(index, suggestion.name, suggestion.template); 
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <Check className={cn("h-4 w-4 flex-shrink-0", eq.equipment_name === suggestion.name ? "opacity-100" : "opacity-0")} />
                        <span className="truncate">{suggestion.name}</span>
                        {suggestion.template && (
                          <span className="text-[10px] bg-primary/10 text-primary px-1 rounded">Template</span>
                        )}
                      </span>
                      {suggestion.code && <span className="text-xs text-muted-foreground">{suggestion.code}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="space-y-2 equipment-autocomplete relative">
            <Label htmlFor={`eq-code-${index}`}>Kode Unit</Label>
            <Input 
              id={`eq-code-${index}`} 
              placeholder="cth: EXC-01" 
              value={eq.equipment_code} 
              onChange={(e) => updateEquipment(index, "equipment_code", e.target.value)} 
              onFocus={() => setShowNameSuggestions(index + 10000)} 
            />
            {showNameSuggestions === index + 10000 && eq.equipment_code && !isOverlay && (
              (() => {
                const codeSuggestions = getFilteredCodes(eq.equipment_code);
                if (codeSuggestions.length === 0) return null;
                return (
                  <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-lg">
                    <div className="px-3 py-2 text-xs font-medium text-muted-foreground border-b">Kode dari Template</div>
                    <div className="max-h-48 overflow-y-auto">
                      {codeSuggestions.map((suggestion, i) => (
                        <button 
                          key={i} 
                          type="button" 
                          className="w-full px-3 py-2 text-left text-sm hover:bg-accent flex items-center justify-between gap-2" 
                          onMouseDown={(e) => { 
                            e.preventDefault(); 
                            selectEquipmentCode(index, suggestion.code, suggestion.template); 
                            setShowNameSuggestions(null);
                          }}
                        >
                          <span className="font-medium">{suggestion.code}</span>
                          <span className="text-xs text-muted-foreground truncate">{suggestion.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>

        {/* HM Toggle & Input Section */}
        {/* Lock HM untuk DT (Dump Truck), lock KM juga untuk DT */}
        {(() => {
          const equipCode = (eq.equipment_code || "").toUpperCase();
          const isDumpTruck = equipCode.startsWith("DT") || equipCode.includes(" DT");
          const isExcavator = equipCode.startsWith("EXC") || equipCode.includes(" EXC");
          
          // Check if any data has been entered
          const hasHMData = parseIndonesianNumber(String(eq.hm_start)) > 0 || parseIndonesianNumber(String(eq.hm_end)) > 0;
          const hasKMData = parseIndonesianNumber(String(eq.km_start)) > 0 || parseIndonesianNumber(String(eq.km_end)) > 0;
          const hasOperatorData = String(eq.operator_name).trim().length > 0;
          const hasAnyData = hasHMData || hasKMData || hasOperatorData;
          
          // Lock toggles only if data has been entered (allows cancellation if still empty)
          const hmLocked = (isDumpTruck || isExcavator) && hasAnyData;
          const kmLocked = isDumpTruck && hasAnyData;
          const kmHidden = isExcavator; // Hide KM for EXC
          
          // Calculate if data pending checkbox should be shown
          const showDataPending = usesHM || usesKM;
          const isDataPending = (usesHM && eq.hm_pending) || (usesKM && eq.km_pending) || eq.operator_pending;
          
          // NEW: Calculate if all data is complete - if so, checkbox cannot be checked
          const hmComplete = !usesHM || (parseIndonesianNumber(String(eq.hm_start)) > 0 && parseIndonesianNumber(String(eq.hm_end)) > 0);
          const kmComplete = !usesKM || (parseIndonesianNumber(String(eq.km_start)) > 0 && parseIndonesianNumber(String(eq.km_end)) > 0);
          const operatorComplete = String(eq.operator_name).trim().length > 0;
          const hasCompleteData = hmComplete && kmComplete && operatorComplete;
          
          // NEW: Auto-calculate what's missing for smart pending
          const missingItems: string[] = [];
          if (usesHM && parseIndonesianNumber(String(eq.hm_start)) === 0 && parseIndonesianNumber(String(eq.hm_end)) === 0) missingItems.push("HM");
          if (usesKM && parseIndonesianNumber(String(eq.km_start)) === 0 && parseIndonesianNumber(String(eq.km_end)) === 0) missingItems.push("KM");
          if (!operatorComplete) missingItems.push("Operator");
          
          return (
            <>
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Switch 
                id={`eq-uses-hm-${index}`} 
                checked={usesHM} 
                onCheckedChange={(checked) => updateEquipment(index, "uses_hm", checked)} 
                disabled={hmLocked}
              />
              <Label htmlFor={`eq-uses-hm-${index}`} className={cn("text-sm font-normal cursor-pointer", hmLocked && "text-muted-foreground")}>
                Alat menggunakan Hour Meter
                {hmLocked && <span className="text-xs text-green-600 ml-1">(terkunci)</span>}
              </Label>
            </div>
            {/* Gabungan Checkbox: Data HM/KM/Operator belum dicatat */}
            {showDataPending && (
              <div className={cn(
                "flex items-center gap-2 px-2 py-1 rounded border",
                hasCompleteData 
                  ? "bg-green-50 border-green-200" 
                  : "bg-amber-50 border-amber-200"
              )}>
                <Checkbox 
                  id={`eq-data-pending-${index}`} 
                  checked={isDataPending} 
                  disabled={hasCompleteData}
                  onCheckedChange={(checked) => {
                    if (hasCompleteData) return;
                    
                    // When unchecking, clear all pending flags in ONE atomic operation
                    if (!checked) {
                      updateEquipmentMultiple(index, {
                        hm_pending: false,
                        km_pending: false,
                        operator_pending: false,
                        status: "standby" // Reset status when cancelling pending
                      });
                    } else {
                      // When checking, set pending for missing fields in ONE atomic operation
                      const updates: Partial<EquipmentLogInput> = {};
                      
                      if (usesHM && parseIndonesianNumber(String(eq.hm_start)) === 0 && parseIndonesianNumber(String(eq.hm_end)) === 0) {
                        updates.hm_pending = true;
                        updates.hm_start = "";
                        updates.hm_end = "";
                      }
                      if (usesKM && parseIndonesianNumber(String(eq.km_start)) === 0 && parseIndonesianNumber(String(eq.km_end)) === 0) {
                        updates.km_pending = true;
                        updates.km_start = "";
                        updates.km_end = "";
                      }
                      if (!operatorComplete) {
                        updates.operator_pending = true;
                      }
                      
                      if (Object.keys(updates).length > 0) {
                        updates.status = "operasi";
                        updateEquipmentMultiple(index, updates);
                      }
                    }
                  }} 
                />
                <Label htmlFor={`eq-data-pending-${index}`} className={cn(
                  "text-xs cursor-pointer font-medium",
                  hasCompleteData ? "text-green-700" : "text-amber-700"
                )}>
                  {hasCompleteData 
                    ? "✓ Data lengkap" 
                    : missingItems.length > 0 
                      ? `Belum: ${missingItems.join(", ")}` 
                      : "Data belum dicatat"
                  }
                </Label>
              </div>
            )}
          </div>

          {usesHM && (
            <div className={cn("grid grid-cols-2 md:grid-cols-3 gap-4", eq.hm_pending && "opacity-50")}>
              <div className="space-y-2">
                <Label htmlFor={`eq-hm-start-${index}`}>HM Awal</Label>
                <div className="relative">
                  <Input 
                    id={`eq-hm-start-${index}`} 
                    type="text" 
                    inputMode="decimal" 
                    placeholder={eq.hm_pending ? "Pending" : "0,00"} 
                    value={eq.hm_start} 
                    onChange={(e) => updateEquipment(index, "hm_start", e.target.value)} 
                    disabled={eq.hm_pending} 
                    className={cn(
                      "pr-10",
                      duplicateDetection[index]?.some(d => d.type === 'hm') && 
                        "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                    )} 
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">jam</span>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor={`eq-hm-end-${index}`}>HM Akhir</Label>
                <div className="relative">
                  <Input 
                    id={`eq-hm-end-${index}`} 
                    type="text" 
                    inputMode="decimal" 
                    placeholder={eq.hm_pending ? "Pending" : "0,00"} 
                    value={eq.hm_end} 
                    onChange={(e) => updateEquipment(index, "hm_end", e.target.value)} 
                    disabled={eq.hm_pending} 
                    className={cn(
                      "pr-10",
                      duplicateDetection[index]?.some(d => d.type === 'hm') && 
                        "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                    )} 
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">jam</span>
                  {duplicateDetection[index]?.some(d => d.type === 'hm') && (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <AlertTriangle className="absolute right-8 top-1/2 -translate-y-1/2 h-4 w-4 text-red-500" />
                        </TooltipTrigger>
                        <TooltipContent className="bg-red-50 border-red-200 text-red-800 max-w-[300px]">
                          <p className="text-xs">{duplicateDetection[index]?.find(d => d.type === 'hm')?.message}</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Total Jam</Label>
                <div className="relative"><Input value={eq.hm_pending ? "Pending" : eq.hm_start && eq.hm_end ? formatIndonesianDecimal(parseIndonesianNumber(String(eq.hm_end)) - parseIndonesianNumber(String(eq.hm_start)), 2) : "-"} disabled className={cn("bg-muted pr-10", eq.hm_pending && "text-amber-600")} />{!eq.hm_pending && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">jam</span>}</div>
              </div>
            </div>
          )}

          {/* BBM Section - Independent from HM toggle */}
          {usesFuel && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor={`eq-fuel-${index}`}>BBM Terisi</Label>
                <div className="flex items-center gap-1">
                  <Checkbox id={`eq-fuel-pending-${index}`} checked={eq.fuel_pending || false} onCheckedChange={(checked) => updateEquipment(index, "fuel_pending", !!checked)} />
                  <Label htmlFor={`eq-fuel-pending-${index}`} className="text-[10px] text-muted-foreground cursor-pointer">Pending</Label>
                </div>
              </div>
              <div className="relative"><Input id={`eq-fuel-${index}`} type="text" inputMode="decimal" placeholder={eq.fuel_pending ? "Pending" : "0"} value={eq.fuel_used} onChange={(e) => updateEquipment(index, "fuel_used", e.target.value)} disabled={eq.fuel_pending} className={cn("pr-10", eq.fuel_pending && "opacity-50")} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">liter</span></div>
            </div>
          )}

          {!usesHM && (
            <div className="p-3 bg-cyan-50/50 rounded-lg border border-cyan-100 text-sm text-cyan-700">
              <p className="flex items-center gap-2"><Clock className="h-4 w-4" />Alat tanpa Hour Meter - fokus pada status dan catatan kerusakan</p>
            </div>
          )}
        </div>

        {/* KM Section for Vehicles - Hidden for EXC */}
        {!kmHidden && (
        <div className="space-y-3">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Switch 
                id={`eq-uses-km-${index}`} 
                checked={usesKM} 
                onCheckedChange={(checked) => updateEquipment(index, "uses_km", checked)} 
                disabled={kmLocked}
              />
              <Label htmlFor={`eq-uses-km-${index}`} className={cn("text-sm font-normal cursor-pointer", kmLocked && "text-muted-foreground")}>
                Alat menggunakan KM
                {kmLocked && <span className="text-xs text-green-600 ml-1">(terkunci)</span>}
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id={`eq-uses-fuel-${index}`} checked={usesFuel} onCheckedChange={(checked) => updateEquipment(index, "uses_fuel", checked)} />
              <Label htmlFor={`eq-uses-fuel-${index}`} className="text-sm font-normal cursor-pointer">Alat menggunakan BBM</Label>
            </div>
          </div>
          {usesKM && (
            <>
              <div className={cn("grid grid-cols-3 gap-4", eq.km_pending && "opacity-50")}>
                <div className="space-y-2">
                  <Label htmlFor={`eq-km-start-${index}`}>KM Awal</Label>
                  <div className="relative">
                    <Input 
                      id={`eq-km-start-${index}`} 
                      type="text" 
                      inputMode="decimal" 
                      placeholder={eq.km_pending ? "Pending" : "0"} 
                      value={eq.km_start || ""} 
                      onChange={(e) => updateEquipment(index, "km_start", e.target.value)} 
                      disabled={eq.km_pending} 
                      className={cn(
                        "pr-10",
                        duplicateDetection[index]?.some(d => d.type === 'km') && 
                          "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                      )} 
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">km</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`eq-km-end-${index}`}>KM Akhir</Label>
                  <div className="relative">
                    <Input 
                      id={`eq-km-end-${index}`} 
                      type="text" 
                      inputMode="decimal" 
                      placeholder={eq.km_pending ? "Pending" : "0"} 
                      value={eq.km_end || ""} 
                      onChange={(e) => updateEquipment(index, "km_end", e.target.value)} 
                      disabled={eq.km_pending} 
                      className={cn(
                        "pr-10",
                        duplicateDetection[index]?.some(d => d.type === 'km') && 
                          "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                      )} 
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">km</span>
                    {duplicateDetection[index]?.some(d => d.type === 'km') && (
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <AlertTriangle className="absolute right-8 top-1/2 -translate-y-1/2 h-4 w-4 text-red-500" />
                          </TooltipTrigger>
                          <TooltipContent className="bg-red-50 border-red-200 text-red-800 max-w-[300px]">
                            <p className="text-xs">{duplicateDetection[index]?.find(d => d.type === 'km')?.message}</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Total KM</Label>
                  <div className="relative"><Input value={eq.km_pending ? "Pending" : (eq.km_start && eq.km_end ? formatIndonesianDecimal(parseIndonesianNumber(String(eq.km_end)) - parseIndonesianNumber(String(eq.km_start)), 1) : "-")} disabled className={cn("bg-muted pr-10", eq.km_pending && "text-amber-600")} />{!eq.km_pending && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">km</span>}</div>
                </div>
              </div>
            </>
          )}
        </div>
        )}
        {/* For EXC: Show only BBM toggle without KM section */}
        {kmHidden && (
          <div className="flex items-center gap-2">
            <Switch id={`eq-uses-fuel-${index}`} checked={usesFuel} onCheckedChange={(checked) => updateEquipment(index, "uses_fuel", checked)} />
            <Label htmlFor={`eq-uses-fuel-${index}`} className="text-sm font-normal cursor-pointer">Alat menggunakan BBM</Label>
          </div>
        )}

        <div className={`grid grid-cols-1 ${usesHM || usesKM ? "md:grid-cols-2" : ""} gap-4`}>
          <div className="space-y-2">
            <Label htmlFor={`eq-status-${index}`}>Status</Label>
            <Select value={eq.status} onValueChange={(value) => updateEquipment(index, "status", value)}>
              <SelectTrigger id={`eq-status-${index}`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}><div className="flex items-center gap-2"><span className={`w-2 h-2 rounded-full ${opt.color}`} />{opt.label}</div></SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(() => {
            // Check if operator is disabled via category setting
            const eqCategory = eq.category;
            const catSetting = eqCategory ? categorySettings.find(cs => cs.category_name === eqCategory) : null;
            const operatorEnabled = (catSetting as any)?.uses_operator !== false;
            return operatorEnabled;
          })() && (
            <div className="space-y-2 equipment-autocomplete relative">
              <div className="flex items-center justify-between">
                <Label htmlFor={`eq-operator-${index}`} className={cn(eq.operator_pending && "text-amber-600")}>
                  Operator {eq.operator_pending && <span className="text-xs">(pending)</span>}
                </Label>
              </div>
              <Input 
                id={`eq-operator-${index}`} 
                ref={(el) => (operatorInputRefs.current[index] = el)} 
                placeholder={eq.operator_pending ? "Operator belum dicatat" : "Nama operator"} 
                value={eq.operator_name} 
                onChange={(e) => { updateEquipment(index, "operator_name", e.target.value); setShowOperatorSuggestions(index); }} 
                onFocus={() => setShowOperatorSuggestions(index)} 
                autoComplete="off" 
                className={cn(
                  eq.operator_pending && "opacity-50",
                  duplicateDetection[index]?.some(d => d.type === 'operator') && 
                    "border-red-500 ring-2 ring-red-200 focus:ring-red-300"
                )} 
              />
              {duplicateDetection[index]?.some(d => d.type === 'operator') && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <AlertTriangle className="absolute right-3 top-[38px] h-4 w-4 text-red-500" />
                    </TooltipTrigger>
                    <TooltipContent className="bg-red-50 border-red-200 text-red-800 max-w-[300px]">
                      <p className="text-xs">{duplicateDetection[index]?.find(d => d.type === 'operator')?.message}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {showOperatorSuggestions === index && filteredOperators.length > 0 && !isOverlay && (
                <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-lg">
                  <div className="px-3 py-2 text-xs font-medium text-muted-foreground border-b">Riwayat Operator</div>
                  <div className="max-h-48 overflow-y-auto">
                    {filteredOperators.map((operator, i) => (
                      <button key={i} type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-accent flex items-center gap-2" onMouseDown={(e) => { e.preventDefault(); selectOperatorName(index, operator.name); }}>
                        <Check className={cn("h-4 w-4 flex-shrink-0", eq.operator_name === operator.name ? "opacity-100" : "opacity-0")} />
                        <span className="truncate">{operator.name}</span>
                        {operator.isDuplicate && <span className="text-[10px] text-amber-600">(variasi lain)</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`eq-notes-${index}`}>{!usesHM && eq.status !== "operasi" ? "Catatan Kerusakan / Status *" : "Catatan Alat"}</Label>
          <Textarea id={`eq-notes-${index}`} placeholder={!usesHM && eq.status === "breakdown" ? "Wajib isi: Jelaskan kerusakan yang terjadi..." : eq.status === "breakdown" ? "Contoh: Breakdown pukul 14:00 karena..." : "Catatan tambahan untuk alat ini..."} value={eq.notes} onChange={(e) => updateEquipment(index, "notes", e.target.value)} rows={2} className={cn(!usesHM && eq.status !== "operasi" && !eq.notes && "border-amber-300 focus:border-amber-500")} />
        </div>
            </>
          );
        })()}
      </div>
    );
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-lg">
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-primary" />
            Data Alat Berat
            {equipments.length > 1 && !bulkDeleteMode && (
              <Badge variant="secondary" className="text-xs font-normal">
                <ArrowDownUp className="h-3 w-3 mr-1" />Drag untuk urutkan
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            {pendingFuelCount > 0 && !bulkDeleteMode && (
              <Badge variant="outline" className="border-orange-500 text-orange-600 bg-orange-50">
                <Fuel className="h-3 w-3 mr-1" />{pendingFuelCount} BBM Pending
              </Badge>
            )}
            {pendingHMCount > 0 && !bulkDeleteMode && (
              <Badge variant="outline" className="border-amber-500 text-amber-600 bg-amber-50">
                <Clock className="h-3 w-3 mr-1" />{pendingHMCount} HM Pending
              </Badge>
            )}
            {pendingKMCount > 0 && !bulkDeleteMode && (
              <Badge variant="outline" className="border-blue-500 text-blue-600 bg-blue-50">
                <Car className="h-3 w-3 mr-1" />{pendingKMCount} KM Pending
              </Badge>
            )}
            {pendingOperatorCount > 0 && !bulkDeleteMode && (
              <Badge variant="outline" className="border-purple-500 text-purple-600 bg-purple-50">
                {pendingOperatorCount} Operator Pending
              </Badge>
            )}
            {/* Bulk delete controls */}
            {equipments.length > 0 && (
              <>
                {bulkDeleteMode ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={selectAllForDelete}
                      className="text-xs"
                    >
                      <CheckSquare className="h-3 w-3 mr-1" />
                      {selectedForDelete.size === equipments.length ? "Batal Semua" : "Pilih Semua"}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={handleBulkDelete}
                      disabled={selectedForDelete.size === 0}
                      className="text-xs"
                    >
                      <Trash2 className="h-3 w-3 mr-1" />
                      Hapus ({selectedForDelete.size})
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={cancelBulkDelete}
                      className="text-xs"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    {/* Hapus Duplikat Button - appears when exact duplicates exist */}
                    {hasExactDuplicates && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleRemoveExactDuplicates}
                            className="text-amber-600 border-amber-500 hover:bg-amber-50 text-xs"
                          >
                            <AlertTriangle className="h-3 w-3 mr-1" />
                            Hapus {totalExactDuplicateCount} Duplikat
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-sm">
                          <p>Ditemukan {exactDuplicates.length} grup equipment identik:</p>
                          <ul className="text-xs mt-1 space-y-0.5">
                            {exactDuplicates.slice(0, 5).map((dup, i) => (
                              <li key={i}>• {dup.equipment_code || dup.equipment_name} ({dup.indices.length}x)</li>
                            ))}
                            {exactDuplicates.length > 5 && (
                              <li>...dan {exactDuplicates.length - 5} lainnya</li>
                            )}
                          </ul>
                        </TooltipContent>
                      </Tooltip>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setBulkDeleteMode(true)}
                      className="text-muted-foreground hover:text-destructive text-xs"
                      title="Hapus beberapa alat sekaligus"
                    >
                      <CheckSquare className="h-4 w-4 mr-1" />
                      Pilih
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Excel-only mode: Always show QuickInputTable */}
        {equipments.length > 0 && (
          <QuickInputTable
            equipments={equipments}
            onChange={onChange}
            onClose={() => {}}
            categorySettings={categorySettings}
            templates={equipmentTemplates}
          />
        )}

        {equipments.length > 0 && (totalFuelFilled > 0 || totalKm > 0 || pendingFuelCount > 0) && (
          <div className="p-3 rounded-lg bg-muted/50 border">
            <div className="flex flex-wrap gap-4 text-sm">
              {totalFuelFilled > 0 && <div><span className="text-muted-foreground">Total BBM Terisi:</span> <span className="font-bold text-green-600">+{totalFuelFilled.toLocaleString()} L</span></div>}
              {totalKm > 0 && <div><span className="text-muted-foreground">Total KM:</span> <span className="font-bold text-blue-600">{totalKm.toLocaleString()} km</span></div>}
              {pendingFuelCount > 0 && <div><span className="text-amber-600">{pendingFuelCount} alat BBM belum dicatat</span></div>}
            </div>
          </div>
        )}

        {equipments.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <p>Belum ada alat. Tambahkan alat dari template atau manual.</p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={addEquipment}>
            <Plus className="h-4 w-4 mr-2" />Tambah Alat Manual
          </Button>
          <Button type="button" variant="default" className="flex-1" onClick={() => setShowTemplateSelector(true)}>
            <Package className="h-4 w-4 mr-2" />Import dari Template
          </Button>
        </div>
      </CardContent>
      
      <EquipmentTemplateSelector
        open={showTemplateSelector}
        onOpenChange={setShowTemplateSelector}
        onImport={handleImportTemplates}
        existingEquipmentNames={existingEquipmentNames}
      />
    </Card>
  );
}
