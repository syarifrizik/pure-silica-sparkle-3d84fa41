import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { 
  Send, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Wifi, 
  WifiOff, 
  Save,
  Clock,
  AlertTriangle,
  Info,
  Factory,
  Fuel,
  Wrench,
  CloudSun,
  FileText,
  Download,
  CalendarIcon,
  Pickaxe,
  Droplets,
  Ship,
  Package,
  RefreshCw,
  Edit3,
  Eye,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { usePublicLink } from '@/hooks/useShareableLinks';
import { useEquipmentTemplates, useCategorySettings } from '@/hooks/useOperationLogs';
import { SHIFT_INFO, ALLOWED_FIELD_OPTIONS } from '@/types/shareableLink';
import type { SubmissionData, EquipmentSubmission, EquipmentPreset } from '@/types/shareableLink';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { PublicEquipmentTable } from '@/components/operation-log/PublicEquipmentTable';
import { PitBreakdownInput } from '@/components/operation-log/PitBreakdownInput';
import { supabase } from '@/integrations/supabase/client';
import { WeatherTimeline, getDominantWeather, serializeWeatherEntries, parseWeatherString, getCompatibleWeatherValue } from '@/components/operation-log/WeatherTimeline';
import type { WeatherEntry } from '@/components/operation-log/WeatherTimeline';
import { generatePublicExcel, type PublicExportMode } from '@/utils/publicExport';
import { generateFullAutoNotes } from '@/utils/autoNotesGenerator';
import { parseIndonesianNumber } from '@/lib/indonesianNumber';
import { PublicExportDialog } from '@/components/operation-log/PublicExportDialog';
import { useActiveTarget, calculateDailyTargetForShift } from '@/hooks/useProductionTargets';

// Helper to capitalize words
const capitalizeWords = (str: string): string => {
  if (!str) return str;
  return str.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
};

// Helper to extract equipment presets from allowed_fields
const extractPresets = (allowedFields: string[]): EquipmentPreset[] => {
  const presetField = allowedFields.find(f => f.startsWith('__equipment_presets__'));
  if (!presetField) return [];
  try {
    return JSON.parse(presetField.replace('__equipment_presets__', ''));
  } catch {
    return [];
  }
};

// Helper: check if an equipment row has meaningful data
const hasMeaningfulEquipmentEntry = (eq: Partial<EquipmentSubmission> & Record<string, any>): boolean => {
  const operator = String(eq.operator_name || '').trim();
  const status = String(eq.status || '').toLowerCase().trim();

  const hasOperator = operator.length > 0 && operator !== '-';
  const hasHm = parseIndonesianNumber(String(eq.hm_start ?? 0)) > 0 || parseIndonesianNumber(String(eq.hm_end ?? 0)) > 0;
  const hasKm = parseIndonesianNumber(String(eq.km_start ?? 0)) > 0 || parseIndonesianNumber(String(eq.km_end ?? 0)) > 0;
  const hasFuel = parseIndonesianNumber(String(eq.fuel_used ?? eq.fuel_filled ?? 0)) > 0;
  const hasPending = eq.hm_pending === true || eq.km_pending === true || eq.fuel_pending === true || eq.operator_pending === true;
  const hasSpecialStatus = status === 'breakdown' || status === 'maintenance';

  return hasOperator || hasHm || hasKm || hasFuel || hasPending || hasSpecialStatus;
};

// Helper: check if approved submission still contains meaningful data
const hasMeaningfulSubmissionPayload = (
  data: Partial<SubmissionData> | Record<string, any> | null | undefined,
  equipments: Array<Partial<EquipmentSubmission> & Record<string, any>> | null | undefined
): boolean => {
  const payload = data || {};

  const hasProductionData =
    parseIndonesianNumber(String(payload.mining_volume ?? 0)) > 0 ||
    parseIndonesianNumber(String(payload.washing_volume ?? 0)) > 0 ||
    parseIndonesianNumber(String(payload.barging_volume ?? 0)) > 0 ||
    parseIndonesianNumber(String(payload.stock_ore ?? 0)) > 0 ||
    parseIndonesianNumber(String(payload.stock_ore_added ?? 0)) > 0 ||
    parseIndonesianNumber(String(payload.fuel_stock_start ?? 0)) > 0 ||
    parseIndonesianNumber(String(payload.fuel_stock_end ?? 0)) > 0 ||
    parseIndonesianNumber(String(payload.fuel_added ?? 0)) > 0 ||
    String(payload.pit_location || '').trim().length > 0 ||
    String(payload.weather || '').trim().length > 0 ||
    String(payload.notes || '')
      .replace(/\[Weather Timeline:.*?\]/g, '')
      .replace(/\[Auto-(?:approved|merged).*?\]/g, '')
      .trim().length > 0 ||
    (Array.isArray(payload.mining_pit_breakdown) && payload.mining_pit_breakdown.length > 0) ||
    (Array.isArray(payload.washing_pit_breakdown) && payload.washing_pit_breakdown.length > 0) ||
    (Array.isArray(payload.barging_pit_breakdown) && payload.barging_pit_breakdown.length > 0);

  const hasEquipmentData = (equipments || []).some(hasMeaningfulEquipmentEntry);

  return hasProductionData || hasEquipmentData;
};

// Sort by category sort_order from DB, then by equipment sort_order within category
const sortEquipmentPresets = (
  presets: EquipmentPreset[], 
  categorySettings?: { category_name: string; sort_order: number }[]
): EquipmentPreset[] => {
  const getCategorySortOrder = (category: string | undefined): number => {
    if (!category || !categorySettings) return 999;
    const setting = categorySettings.find(c => c.category_name === category);
    return setting ? setting.sort_order : 999;
  };

  const extractNumber = (code: string): number => {
    const match = (code || "").match(/(\d+)/);
    return match ? parseInt(match[1], 10) : 999;
  };
  
  return [...presets].sort((a, b) => {
    // First sort by category sort_order from DB
    const catA = getCategorySortOrder(a.category);
    const catB = getCategorySortOrder(b.category);
    if (catA !== catB) return catA - catB;
    // Then by equipment code number within same category
    return extractNumber(a.equipment_code || "") - extractNumber(b.equipment_code || "");
  });
};

// Existing submission status
interface ExistingSubmission {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  rejection_reason?: string | null;
  submitted_by_name?: string | null;
}

// Existing operation log data (read-only preview)
interface ExistingOperationData {
  mining_volume?: number;
  washing_volume?: number;
  barging_volume?: number;
  production_target?: number;
  stock_ore?: number;
  fuel_stock_start?: number;
  fuel_stock_end?: number;
  fuel_added?: number;
  weather?: string;
  pit_location?: string;
  equipment_count?: number;
  equipment_filled_count?: number;
  total_hm?: number;
  total_km?: number;
  total_fuel?: number;
  notes?: string;
}

// Existing equipment log entry
interface ExistingEquipmentLog {
  equipment_name: string;
  equipment_code: string | null;
  operator_name: string | null;
  hm_start: number | null;
  hm_end: number | null;
  km_start: number | null;
  km_end: number | null;
  fuel_filled: number | null;
  status: string | null;
  is_production: boolean | null;
  fuel_hm_end: number | null;
  fuel_km_end: number | null;
  fuel_fill_start_time: string | null;
  fuel_fill_end_time: string | null;
  hm_pending: boolean | null;
  km_pending: boolean | null;
  fuel_pending: boolean | null;
}

// Auto-generated notes component for equipment summary
const AutoNotesSection = ({ equipmentData }: { equipmentData: EquipmentSubmission[] }) => {
  const notes: string[] = [];
  
  // PERBAIKAN: Hitung production equipment berdasarkan is_production flag, BUKAN status !== '-'
  // Ini memastikan production equipment tanpa HM/KM (seperti Genset produksi) tetap terhitung
  const productionEquipments = equipmentData.filter(eq => {
    if (!eq.equipment_name.trim()) return false;
    if (typeof eq.is_production === 'boolean') return eq.is_production === true;
    // Fallback legacy: alat dengan HM/KM = produksi
    return eq.uses_hm !== false || eq.uses_km === true;
  });
  
  // Calculate status counts using unique equipment_code (duplikat = 1 unit)
  const uniqueProductionCodes = new Set(
    productionEquipments.map(eq => (eq.equipment_code || eq.equipment_name).toLowerCase().trim())
  );
  const totalAlat = uniqueProductionCodes.size;
  const totalData = equipmentData.filter(eq => eq.equipment_name.trim()).length;
  
  const getUniqueCountByStatus = (status: string) => {
    const codes = new Set(
      productionEquipments
        .filter(eq => eq.status === status)
        .map(eq => (eq.equipment_code || eq.equipment_name).toLowerCase().trim())
    );
    return codes.size;
  };
  const operasiCount = getUniqueCountByStatus('operasi');
  const breakdownCount = getUniqueCountByStatus('breakdown');
  const maintenanceCount = getUniqueCountByStatus('maintenance');
  const standbyCount = totalAlat - operasiCount - breakdownCount - maintenanceCount;
  
  // Status summary
  const statusParts: string[] = [];
  if (operasiCount > 0) statusParts.push(`${operasiCount} Operasi`);
  if (standbyCount > 0) statusParts.push(`${standbyCount} Standby`);
  if (breakdownCount > 0) statusParts.push(`${breakdownCount} Breakdown`);
  if (maintenanceCount > 0) statusParts.push(`${maintenanceCount} Maintenance`);
  
  if (statusParts.length > 0 && totalAlat > 0) {
    notes.push(`Ringkasan: ${totalAlat} Unit Produksi (${statusParts.join(", ")})`);
  }
  
  // Equipment dengan operator tercatat tapi HM/KM pending
  const operatorOnlyEquipment = productionEquipments.filter(eq => {
    const hasOperator = String(eq.operator_name).trim().length > 0;
    const hmPending = (eq as any).hm_pending === true;
    return hasOperator && hmPending && eq.uses_hm !== false;
  });
  
  if (operatorOnlyEquipment.length > 0) {
    const names = operatorOnlyEquipment.map(eq => eq.equipment_code || eq.equipment_name);
    notes.push(`${names.length} alat: Operator tercatat, HM/KM belum: ${names.join(", ")}`);
  }
  
  // Equipment dengan BBM pending
  const pendingFuelEquipment = productionEquipments.filter(eq => eq.fuel_pending);
  if (pendingFuelEquipment.length > 0) {
    const names = pendingFuelEquipment.map(eq => eq.equipment_code || eq.equipment_name);
    notes.push(`${names.length} alat: BBM belum dicatat: ${names.join(", ")}`);
  }
  
  // Equipment dengan HM/KM pending tanpa operator
  const fullyPendingEquipment = productionEquipments.filter(eq => {
    const hasNoOperator = !String(eq.operator_name).trim();
    const hmPending = (eq as any).hm_pending === true;
    return hasNoOperator && hmPending && eq.uses_hm !== false;
  });
  
  if (fullyPendingEquipment.length > 0) {
    const names = fullyPendingEquipment.map(eq => eq.equipment_code || eq.equipment_name);
    notes.push(`${names.length} alat: HM/KM & Operator belum dicatat: ${names.join(", ")}`);
  }
  
  if (notes.length === 0) return null;
  
  return (
    <Card className="mt-3 border-amber-200 bg-amber-50/50">
      <CardHeader className="py-3">
        <CardTitle className="text-base flex items-center gap-2 text-amber-800">
          <FileText className="h-4 w-4" />
           Catatan Sistem
        </CardTitle>
        <CardDescription className="text-xs text-amber-700">
          Diperbarui otomatis berdasarkan data yang diisi
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0 space-y-1.5">
        {notes.map((note, idx) => (
          <p key={idx} className="text-sm text-amber-900">{note}</p>
        ))}
      </CardContent>
    </Card>
  );
};

const PublicSubmitForm = () => {
  const { code } = useParams<{ code: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { link, isLoading, error, submitData } = usePublicLink(code || '');
  const { toast } = useToast();

  // Read date/shift from URL query params first, then fallback to defaults
  const initialDate = searchParams.get('date') || format(new Date(), 'yyyy-MM-dd');
  const initialShift = (searchParams.get('shift') === 'malam' ? 'malam' : 'pagi') as 'pagi' | 'malam';

  const [submitterName, setSubmitterName] = useState('');
  const [date, setDate] = useState(initialDate);
  const [shift, setShift] = useState<'pagi' | 'malam'>(initialShift);
  const [formData, setFormData] = useState<SubmissionData>({});
  const [equipmentData, setEquipmentData] = useState<EquipmentSubmission[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  
  // Track if user has modified data (to preserve on date/shift change)
  const [userHasModifiedData, setUserHasModifiedData] = useState(false);
  
  // Offline support state
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  
  // Existing submission check
  const [existingSubmission, setExistingSubmission] = useState<ExistingSubmission | null>(null);
  const [isCheckingExisting, setIsCheckingExisting] = useState(false);
  
  // Existing operation log data (for read-only preview)
  const [existingData, setExistingData] = useState<ExistingOperationData | null>(null);
  
  // Existing equipment logs (for pre-fill hints)
  const [existingEquipmentLogs, setExistingEquipmentLogs] = useState<ExistingEquipmentLog[]>([]);

  // Revision mode state
  const [isRevisionMode, setIsRevisionMode] = useState(false);

  // Weather timeline state
  const [weatherEntries, setWeatherEntries] = useState<WeatherEntry[]>([]);

  // Prefilled values tracking (snapshot of existing data before user edits)
  const [prefilledValues, setPrefilledValues] = useState<Record<string, import('@/components/operation-log/PublicEquipmentTable').PrefilledEquipmentValues>>({});

  // Dirty tracking: which equipment rows the user has actually modified
  const [dirtyEquipmentKeys, setDirtyEquipmentKeys] = useState<Set<string>>(new Set());

  // Dirty tracking for production fields (mining, washing, barging, etc.)
  const [dirtyProductionFields, setDirtyProductionFields] = useState<Set<string>>(new Set());
  const [prefilledProductionValues, setPrefilledProductionValues] = useState<Record<string, any>>({});

  // Existing pit breakdown data from operation_logs
  const [existingPitBreakdowns, setExistingPitBreakdowns] = useState<{
    mining: import('@/components/operation-log/PitBreakdownInput').PitBreakdownEntry[];
    washing: import('@/components/operation-log/PitBreakdownInput').PitBreakdownEntry[];
    barging: import('@/components/operation-log/PitBreakdownInput').PitBreakdownEntry[];
  }>({ mining: [], washing: [], barging: [] });

  // Stock ore calculation state
  const [previousDayStockData, setPreviousDayStockData] = useState<{stockOre: number; washingPagi: number} | null>(null);
  
  // Existing auto_notes from operation_logs (read-only)
  const [existingAutoNotes, setExistingAutoNotes] = useState<string>('');
  const [showPendingDataPreview, setShowPendingDataPreview] = useState(false);
const [pendingSubmissionData, setPendingSubmissionData] = useState<{data: SubmissionData, equipment_data: EquipmentSubmission[]} | null>(null);
  const [approvedSubmissionData, setApprovedSubmissionData] = useState<{data: SubmissionData, equipment_data: EquipmentSubmission[], submitted_by_name?: string | null} | null>(null);
  
  // Export dialog state
  const [showExportDialog, setShowExportDialog] = useState(false);
  
  // Sort/filter state for approved cardview
  const [cardviewSort, setCardviewSort] = useState<string>('default');
  // Refresh trigger to force checkExisting re-run after "Kirim Data Lagi"
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  
  // Pre-fill tracking (to avoid re-merging on every render)
  const hasPrefilledRef = useRef(false);
  const prefilledForDateShiftRef = useRef<string>('');
  // Flag to prevent re-prefilling after explicit clear
  const manualClearRef = useRef(false);

  // Fetch equipment templates as fallback
  const { data: allTemplates = [], isLoading: isLoadingTemplates } = useEquipmentTemplates();
  const { data: categorySettings = [] } = useCategorySettings();
  const targetDate = useMemo(() => new Date(date), [date]);
  const { data: activeTarget } = useActiveTarget(targetDate);
  const resolvedProductionTarget = useMemo(() => {
    const fromActive = activeTarget ? calculateDailyTargetForShift(activeTarget, targetDate, shift) : 0;
    return Number((fromActive || existingData?.production_target || 0).toFixed(2));
  }, [activeTarget, targetDate, shift, existingData?.production_target]);

  // Helper: initialize equipment from preset, cross-referencing with allTemplates for default_operator/current_status
  const initEquipmentFromPreset = useCallback((preset: EquipmentPreset): EquipmentSubmission => {
    // Cross-reference with allTemplates to get default_operator, current_status, AND latest toggle settings
    const template = allTemplates.find(t => 
      t.equipment_name === preset.equipment_name && 
      (t.equipment_code || '') === (preset.equipment_code || '')
    );
    
    // Runtime normalization: gunakan template terbaru untuk uses_hm/uses_km/uses_operator
    const usesHm = template ? (template.uses_hm !== false) : (preset.uses_hm !== false);
    const usesKm = template ? (template.uses_km === true) : (preset.uses_km === true);
    const usesFuel = template ? (template.uses_fuel !== false) : (preset.uses_fuel !== false);
    const usesOperator = template ? ((template as any).uses_operator !== false) : (preset.uses_operator !== false);
    
    // PERBAIKAN: Fuel-only hanya untuk non-production tanpa HM
    // Use normalized usesHm (from template) not preset.uses_hm which may be undefined
    const isNonProductionFuelOnly = preset.is_production === false && !usesHm;
    
    const defaultOperator = usesOperator 
      ? (template?.default_operator || (isNonProductionFuelOnly ? '-' : ''))
      : '';
    const defaultStatus = template?.current_status || (isNonProductionFuelOnly ? '-' : 'standby');
    
    return {
      equipment_name: preset.equipment_name,
      equipment_code: preset.equipment_code || '',
      operator_name: defaultOperator,
      hm_start: undefined,
      hm_end: undefined,
      fuel_used: undefined,
      status: defaultStatus,
      notes: '',
      uses_hm: usesHm,
      uses_km: usesKm,
      km_start: undefined,
      km_end: undefined,
      hm_pending: false,
      km_pending: false,
      fuel_pending: false,
      uses_fuel: usesFuel,
      // uses_operator stored in preset for reference
      vendor: preset.vendor,
      is_production: preset.is_production,
    };
  }, [allTemplates]);

  // Get presets from link or fallback to templates
  // Also check for new equipment_hm_km and equipment_fuel fields
  const equipmentPresets = useMemo(() => {
    if (!link) return [];
    
    // Check if link has any equipment-related field
    const hasEquipment = link.allowed_fields.includes('equipment') || 
                         link.allowed_fields.includes('equipment_hm_km') || 
                         link.allowed_fields.includes('equipment_fuel');
    
    if (!hasEquipment) return [];
    
    // 1. Try extract from allowed_fields (explicit presets)
    const presetsFromLink = extractPresets(link.allowed_fields);
    if (presetsFromLink.length > 0) {
      // Cross-reference with category_settings to fix is_production flag for old links
      // Hardcoded fallback for non-production categories (when RLS blocks category_settings for public users)
      const NON_PRODUCTION_CATEGORIES = [
        'Wheel Loader (WL)',
        'Kendaraan Mobil Roda 4',
        'Kendaraan Motor Roda 2',
        'Lainnya',
        'UNIT TAMBAHAN',
      ];
      
      const correctedPresets = presetsFromLink.map(preset => {
        // PERBAIKAN: Rekonsiliasi penuh dengan template terbaru untuk uses_hm/uses_km/uses_operator
        const template = allTemplates.find(t => 
          t.equipment_name === preset.equipment_name && 
          (t.equipment_code || '') === (preset.equipment_code || '')
        );
        
        let corrected = { ...preset };
        
        // Sinkronkan toggle dari template terbaru (jika ada)
        if (template) {
          corrected.uses_hm = template.uses_hm !== false;
          corrected.uses_km = template.uses_km === true;
          corrected.uses_fuel = template.uses_fuel !== false;
          corrected.uses_operator = (template as any).uses_operator !== false;
        }
        
        // Fix is_production dan override uses_hm/uses_km/uses_fuel dari category_settings
        if (categorySettings.length > 0) {
          const categorySetting = categorySettings.find(cs => cs.category_name === preset.category);
          if (categorySetting) {
            corrected.is_production = categorySetting.is_production;
            // PERBAIKAN: Category-level override - jika kategori disable HM/KM, semua alat ikut
            if (!(categorySetting as any).uses_hm && (categorySetting as any).uses_hm !== undefined) {
              // Check equipment_category_settings schema: it doesn't have uses_hm columns
              // So we skip category-level HM/KM override - rely on template instead
            }
            return corrected;
          }
        }
        // Fallback: use hardcoded non-production list
        if (preset.category && NON_PRODUCTION_CATEGORIES.includes(preset.category)) {
          corrected.is_production = false;
        }
        return corrected;
      });
      
      // Sync with active templates so deleted/disabled units are removed from public submit automatically
      const activeTemplateKeys = new Set(
        allTemplates
          .filter(t => t.is_active !== false)
          .map(t => `${t.equipment_name}|${t.equipment_code || ''}`)
      );

      const syncedPresets = activeTemplateKeys.size > 0
        ? correctedPresets.filter(p => activeTemplateKeys.has(`${p.equipment_name}|${p.equipment_code || ''}`))
        : correctedPresets;

      // Append NEW active templates that aren't in current preset list
      const existingKeys = new Set(syncedPresets.map(p => `${p.equipment_name}|${p.equipment_code || ''}`));
      const newFromTemplates: EquipmentPreset[] = allTemplates
        .filter(t => t.is_active !== false)
        .filter(t => !existingKeys.has(`${t.equipment_name}|${t.equipment_code || ''}`))
        .map(t => {
          const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
          const isProduction = categorySetting
            ? categorySetting.is_production
            : (t.uses_hm !== false || t.uses_km === true);
          return {
            equipment_name: t.equipment_name,
            equipment_code: t.equipment_code || '',
            uses_hm: t.uses_hm !== false,
            uses_km: t.uses_km === true,
            uses_fuel: t.uses_fuel !== false,
            uses_operator: (t as any).uses_operator !== false,
            vendor: t.vendor || undefined,
            category: t.category || undefined,
            is_production: isProduction,
          };
        });

      const allPresets = [...syncedPresets, ...newFromTemplates];
      return sortEquipmentPresets(allPresets, categorySettings);
    }
    
    // 2. Fallback: use all templates if equipment is allowed but no preset defined
    if (allTemplates.length > 0) {
      const fallbackPresets: EquipmentPreset[] = allTemplates
        .filter(t => t.is_active !== false)
        .map(t => {
          // Use category settings as source of truth for is_production
          const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
          const isProduction = categorySetting 
            ? categorySetting.is_production 
            : (t.uses_hm !== false || t.uses_km === true);
          
          return {
            equipment_name: t.equipment_name,
            equipment_code: t.equipment_code || '',
            uses_hm: t.uses_hm === true || t.uses_hm === undefined ? true : false,
            uses_km: t.uses_km === true ? true : false,
            uses_fuel: t.uses_fuel !== false,
            vendor: t.vendor || undefined,
            category: t.category || undefined,
            is_production: isProduction,
          };
        });
      return sortEquipmentPresets(fallbackPresets, categorySettings);
    }
    
    return [];
  }, [link, allTemplates, categorySettings]);

  // Check for existing submission AND existing operation_log when date/shift changes
  useEffect(() => {
    const checkExisting = async () => {
      if (!link || !date || !shift) return;
      
      // Check if there's a draft for this date/shift
      const existingDraft = localStorage.getItem(`draft_${code}_${date}_${shift}`);
      let hasMeaningfulDraft = false;
      let draftData: any = null;
      if (existingDraft) {
        try {
          draftData = JSON.parse(existingDraft);
          hasMeaningfulDraft = draftData.equipmentData?.some((eq: any) => 
            (eq.operator_name && eq.operator_name.trim()) ||
            (eq.hm_start !== undefined && eq.hm_start > 0) ||
            (eq.hm_end !== undefined && eq.hm_end > 0) ||
            (eq.fuel_used !== undefined && eq.fuel_used > 0)
          );
        } catch {}
      }
      
      setIsCheckingExisting(true);
      // Reset manual clear flag when date/shift changes
      manualClearRef.current = false;
      // Reset ALL prefilled values and dirty tracking to avoid stale data from previous date/shift
      setPrefilledValues({});
      setDirtyEquipmentKeys(new Set());
      if (!hasMeaningfulDraft) {
        setDirtyProductionFields(new Set());
        setPrefilledProductionValues({});
      }
      setExistingEquipmentLogs([]);
      try {
        // Check pending_submissions for this link (robust against duplicate historical rows)
        const [latestSubmissionResult, approvedSubmissionResult, pendingSubmissionResult] = await Promise.all([
          supabase
            .from('pending_submissions')
            .select('id, status, created_at, rejection_reason, data, equipment_data, submitted_by_name')
            .eq('link_id', link.id)
            .eq('date', date)
            .eq('shift', shift)
            .order('created_at', { ascending: false })
            .limit(1),
          supabase
            .from('pending_submissions')
            .select('id, status, created_at, rejection_reason, data, equipment_data, submitted_by_name')
            .eq('link_id', link.id)
            .eq('date', date)
            .eq('shift', shift)
            .eq('status', 'approved')
            .order('created_at', { ascending: false })
            .limit(1),
          supabase
            .from('pending_submissions')
            .select('id, status, created_at, rejection_reason, data, equipment_data, submitted_by_name')
            .eq('link_id', link.id)
            .eq('date', date)
            .eq('shift', shift)
            .eq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(1),
        ]);

        if (latestSubmissionResult.error) throw latestSubmissionResult.error;
        if (approvedSubmissionResult.error) throw approvedSubmissionResult.error;
        if (pendingSubmissionResult.error) throw pendingSubmissionResult.error;

        const latestSubmission = latestSubmissionResult.data?.[0] || null;
        const approvedSubmission = approvedSubmissionResult.data?.[0] || null;
        const pendingSubmission = pendingSubmissionResult.data?.[0] || null;

        // Use approved status if any approved exists, otherwise use latest
        const effectiveSubmission = approvedSubmission || latestSubmission;

        if (effectiveSubmission) {
          setExistingSubmission({
            id: effectiveSubmission.id,
            status: effectiveSubmission.status as 'pending' | 'approved' | 'rejected',
            created_at: effectiveSubmission.created_at,
            rejection_reason: effectiveSubmission.rejection_reason,
            submitted_by_name: effectiveSubmission.submitted_by_name,
          });
          // Set submitter name from approved submission
          if (effectiveSubmission.status === 'approved' && effectiveSubmission.submitted_by_name) {
            setSubmitterName(effectiveSubmission.submitted_by_name);
          }
          // Store approved submission data for reliable revision pre-fill
          if (approvedSubmission) {
            setApprovedSubmissionData({
              data: (approvedSubmission.data as unknown as SubmissionData) || {},
              equipment_data: (approvedSubmission.equipment_data as unknown as EquipmentSubmission[]) || [],
              submitted_by_name: approvedSubmission.submitted_by_name,
            });
          } else {
            setApprovedSubmissionData(null);
          }
          // Store latest pending submission data for preview and revision
          if (pendingSubmission) {
            setPendingSubmissionData({
              data: (pendingSubmission.data as unknown as SubmissionData) || {},
              equipment_data: (pendingSubmission.equipment_data as unknown as EquipmentSubmission[]) || [],
            });
          } else {
            setPendingSubmissionData(null);
          }
        } else {
          setExistingSubmission(null);
          setPendingSubmissionData(null);
        }

        // Parallel fetch: operation_logs + previous day stock data
        const yesterday = format(new Date(new Date(date).getTime() - 24 * 60 * 60 * 1000), 'yyyy-MM-dd');
        
        const [opLogResult, prevMalamResult, pagiWashingResult] = await Promise.all([
          supabase
            .from('operation_logs')
            .select(`
              id, mining_volume, washing_volume, barging_volume, production_target, stock_ore,
              fuel_stock_start, fuel_stock_end, fuel_added,
              weather, pit_location, notes,
              mining_pit_breakdown, washing_pit_breakdown, barging_pit_breakdown,
              auto_notes
            `)
            .eq('date', date)
            .eq('shift', shift)
            .is('deleted_at', null)
            .maybeSingle(),
          supabase
            .from('operation_logs')
            .select('stock_ore')
            .eq('date', yesterday)
            .eq('shift', 'malam')
            .is('deleted_at', null)
            .maybeSingle(),
          shift === 'malam'
            ? supabase
                .from('operation_logs')
                .select('washing_volume')
                .eq('date', date)
                .eq('shift', 'pagi')
                .is('deleted_at', null)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ]);

        const opLog = opLogResult.data;
        const opError = opLogResult.error;
        const washingPagi = shift === 'malam' ? ((pagiWashingResult.data as any)?.washing_volume || 0) : 0;
        
        setPreviousDayStockData({
          stockOre: prevMalamResult.data?.stock_ore || 0,
          washingPagi,
        });

        if (opError) {
          console.error('Error fetching operation log:', opError);
          setExistingData(null);
        } else if (opLog) {
          // Fetch equipment logs with all fields for pre-fill
          const { data: equipLogs } = await supabase
            .from('equipment_logs')
            .select('id, equipment_name, equipment_code, operator_name, hm_start, hm_end, km_start, km_end, fuel_filled, status, is_production, hm_pending, km_pending, fuel_pending')
            .eq('operation_log_id', opLog.id || '');
          
          const filledCount = equipLogs?.filter(e => 
            e.operator_name || (e.hm_start && e.hm_start > 0) || (e.hm_end && e.hm_end > 0)
          ).length || 0;

          // Calculate totals from existing equipment logs
          let totalHM = 0;
          let totalKM = 0;
          let totalFuel = 0;
          
          equipLogs?.forEach(e => {
            if (e.hm_start && e.hm_end && e.hm_end > e.hm_start) {
              totalHM += (e.hm_end - e.hm_start);
            }
            if (e.km_start && e.km_end && e.km_end > e.km_start) {
              totalKM += (e.km_end - e.km_start);
            }
            if (e.fuel_filled) {
              totalFuel += e.fuel_filled;
            }
          });

          // Store existing equipment logs for pre-fill (check any equipment field)
          const hasEquipmentField = link.allowed_fields.includes('equipment') || 
                                    link.allowed_fields.includes('equipment_hm_km') || 
                                    link.allowed_fields.includes('equipment_fuel');
          if (hasEquipmentField && equipLogs) {
            // Gunakan semua baris equipment_logs untuk sinkronisasi penuh (termasuk nilai kosong/null)
            // agar penghapusan/edit admin ikut mengosongkan textbox di form submit.
            const logsForSync = equipLogs;

            // Enrich with fuel-timesheet data from pending_submissions
            let fuelEnrichMap: Record<string, { fuel_hm_end?: number; fuel_km_end?: number; fuel_fill_start_time?: string; fuel_fill_end_time?: string }> = {};
            try {
              const { data: latestSub } = await supabase
                .from('pending_submissions')
                .select('equipment_data')
                .eq('link_id', link.id)
                .eq('date', date)
                .eq('shift', shift)
                .in('status', ['approved', 'pending'])
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();
              if (latestSub?.equipment_data) {
                const eqArr = Array.isArray(latestSub.equipment_data) ? latestSub.equipment_data : [];
                (eqArr as any[]).forEach((peq: any) => {
                  const key = peq.equipment_code || peq.equipment_name;
                  if (key && (peq.fuel_hm_end || peq.fuel_km_end || peq.fuel_fill_start_time || peq.fuel_fill_end_time)) {
                    fuelEnrichMap[key] = {
                      fuel_hm_end: peq.fuel_hm_end ?? undefined,
                      fuel_km_end: peq.fuel_km_end ?? undefined,
                      fuel_fill_start_time: peq.fuel_fill_start_time ?? undefined,
                      fuel_fill_end_time: peq.fuel_fill_end_time ?? undefined,
                    };
                  }
                });
              }
            } catch {}
            setExistingEquipmentLogs(logsForSync.map(e => {
              const key = e.equipment_code || e.equipment_name;
              const enrich = fuelEnrichMap[key];
              return {
                equipment_name: e.equipment_name,
                equipment_code: e.equipment_code,
                operator_name: e.operator_name,
                hm_start: e.hm_start,
                hm_end: e.hm_end,
                km_start: e.km_start,
                km_end: e.km_end,
                fuel_filled: e.fuel_filled,
                status: e.status,
                is_production: e.is_production,
                fuel_hm_end: enrich?.fuel_hm_end ?? null,
                fuel_km_end: enrich?.fuel_km_end ?? null,
                fuel_fill_start_time: enrich?.fuel_fill_start_time ?? null,
                fuel_fill_end_time: enrich?.fuel_fill_end_time ?? null,
                hm_pending: (e as any).hm_pending ?? null,
                km_pending: (e as any).km_pending ?? null,
                fuel_pending: (e as any).fuel_pending ?? null,
              };
            }));
          } else {
            setExistingEquipmentLogs([]);
          }

          // Filter existing data based on allowed_fields (privacy protection)
          const filteredData: ExistingOperationData = {};
          const allowedFields = link.allowed_fields;

          // Production fields - show only summary if allowed
          if (allowedFields.includes('mining_volume')) {
            filteredData.mining_volume = opLog.mining_volume || undefined;
          }
          if (allowedFields.includes('washing_volume')) {
            filteredData.washing_volume = opLog.washing_volume || undefined;
          }
          if (allowedFields.includes('barging_volume')) {
            filteredData.barging_volume = opLog.barging_volume || undefined;
          }
          if (allowedFields.includes('stock_ore') || allowedFields.includes('stock_ore_added')) {
            filteredData.stock_ore = opLog.stock_ore || undefined;
          }

          // Fuel fields
          if (allowedFields.includes('fuel_stock_start') || allowedFields.includes('fuel_stock_end') || allowedFields.includes('fuel_added')) {
            filteredData.fuel_stock_start = opLog.fuel_stock_start || undefined;
            filteredData.fuel_stock_end = opLog.fuel_stock_end || undefined;
            filteredData.fuel_added = opLog.fuel_added || undefined;
          }

          // General fields
          if (allowedFields.includes('weather')) {
            filteredData.weather = opLog.weather || undefined;
          }
          if (allowedFields.includes('pit_location')) {
            filteredData.pit_location = opLog.pit_location || undefined;
          }
          if (allowedFields.includes('notes')) {
            filteredData.notes = opLog.notes || undefined;
          }

          // Equipment - show count and totals (check any equipment field)
          const hasAnyEquipmentField = allowedFields.includes('equipment') || 
                                       allowedFields.includes('equipment_hm_km') || 
                                       allowedFields.includes('equipment_fuel');
          if (hasAnyEquipmentField) {
            filteredData.equipment_count = equipLogs?.length || 0;
            filteredData.equipment_filled_count = filledCount;
            filteredData.total_hm = totalHM;
            filteredData.total_km = totalKM;
            filteredData.total_fuel = totalFuel;
          }

          // Parse pit breakdown data from existing operation log
          const parsePitBreakdown = (raw: any): import('@/components/operation-log/PitBreakdownInput').PitBreakdownEntry[] => {
            if (!raw) return [];
            try {
              const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
              if (Array.isArray(data)) {
                return data.map((item: any, idx: number) => {
                  // Format volume as Indonesian number (comma decimal) so parseIndonesianNumber works correctly
                  let vol = String(item.volume || '');
                  const numVal = typeof item.volume === 'number' ? item.volume : parseFloat(vol);
                  if (!isNaN(numVal) && numVal > 0) {
                    vol = numVal.toLocaleString('id-ID', { maximumFractionDigits: 3 });
                  }
                  return {
                    id: item.id || `pit-existing-${idx}`,
                    pitName: item.pitName || item.pit_name || '',
                    volume: vol,
                  };
                });
              }
              return [];
            } catch { return []; }
          };
          
          const pitBreakdowns = {
            mining: parsePitBreakdown(opLog.mining_pit_breakdown),
            washing: parsePitBreakdown(opLog.washing_pit_breakdown),
            barging: parsePitBreakdown(opLog.barging_pit_breakdown),
          };
          setExistingPitBreakdowns(pitBreakdowns);

          setExistingData(filteredData);
          
          // Store auto_notes
          setExistingAutoNotes((opLog as any).auto_notes || '');
          
          // Parse weather: prioritas timeline detail (notes/auto_notes/approved submission), fallback weather dominan
          if (allowedFields.includes('weather')) {
            let parsedWeather: WeatherEntry[] = [];
            const notesStr = (opLog as any).notes || '';
            const autoNotesStr = (opLog as any).auto_notes || '';

            const timelineFromNotes = notesStr.match(/\[Weather Timeline:\s*([^\]]+)\]/)?.[1];
            const timelineFromAutoNotes = autoNotesStr.match(/\[Weather Timeline:\s*([^\]]+)\]/)?.[1];
            const approvedWeatherRaw = String((approvedSubmission as any)?.data?.weather || '');

            if (timelineFromNotes) {
              parsedWeather = parseWeatherString(timelineFromNotes, shift);
            } else if (timelineFromAutoNotes) {
              parsedWeather = parseWeatherString(timelineFromAutoNotes, shift);
            } else if (approvedWeatherRaw.includes(':') && approvedWeatherRaw.includes('-')) {
              parsedWeather = parseWeatherString(approvedWeatherRaw, shift);
            } else if (opLog.weather) {
              parsedWeather = parseWeatherString(opLog.weather, shift);
            }

            if (parsedWeather.length > 0) {
              setWeatherEntries(parsedWeather);
            }
          }
        } else {
          // No existing operation log (possibly deleted)
          setExistingData(null);
          
          // Check if operation log was deleted (exists with deleted_at set)
          const { data: deletedLog } = await supabase
            .from('operation_logs')
            .select('id')
            .eq('date', date)
            .eq('shift', shift)
            .not('deleted_at', 'is', null)
            .maybeSingle();
          
          if (deletedLog) {
            // Operation log was deleted — clear approved status so form shows empty
            setExistingSubmission(null);
            setApprovedSubmissionData(null);
            setPendingSubmissionData(null);
            setExistingEquipmentLogs([]);
            setPrefilledValues({});
            setFormData({});
            if (equipmentPresets.length > 0) {
              setEquipmentData(equipmentPresets.map(initEquipmentFromPreset));
            }
            hasPrefilledRef.current = false;
            prefilledForDateShiftRef.current = '';
          } else {
            // Truly no operation log — use approved submission data if available
            if (approvedSubmission?.equipment_data) {
              const approvedEqArr = Array.isArray(approvedSubmission.equipment_data) ? approvedSubmission.equipment_data : [];
              const approvedLogs: ExistingEquipmentLog[] = (approvedEqArr as any[])
                .filter((peq: any) => peq.equipment_name?.trim())
                .map((peq: any) => ({
                  equipment_name: peq.equipment_name || '',
                  equipment_code: peq.equipment_code || null,
                  operator_name: peq.operator_name || null,
                  hm_start: peq.hm_start ?? null,
                  hm_end: peq.hm_end ?? null,
                  km_start: peq.km_start ?? null,
                  km_end: peq.km_end ?? null,
                  fuel_filled: peq.fuel_used ?? null,
                  status: peq.status || null,
                  is_production: peq.is_production ?? null,
                  fuel_hm_end: peq.fuel_hm_end ?? null,
                  fuel_km_end: peq.fuel_km_end ?? null,
                  fuel_fill_start_time: peq.fuel_fill_start_time ?? null,
                  fuel_fill_end_time: peq.fuel_fill_end_time ?? null,
                  hm_pending: peq.hm_pending ?? null,
                  km_pending: peq.km_pending ?? null,
                  fuel_pending: peq.fuel_pending ?? null,
                }));
              setExistingEquipmentLogs(approvedLogs);
            } else {
              setExistingEquipmentLogs([]);
            }
            
            if (!hasMeaningfulDraft) {
              setPrefilledValues({});
              setFormData({});
              if (equipmentPresets.length > 0) {
                setEquipmentData(equipmentPresets.map(initEquipmentFromPreset));
              }
              hasPrefilledRef.current = false;
              prefilledForDateShiftRef.current = '';
            }
          }
        }
      } catch (err) {
        console.error('Error checking existing data:', err);
        setExistingSubmission(null);
          setExistingData(null);
          setExistingAutoNotes('');
        setExistingEquipmentLogs([]);
        setPrefilledValues({});
      } finally {
        setIsCheckingExisting(false);
      }
    };
    
    checkExisting();
  }, [link, date, shift, refreshTrigger]);

  // Realtime subscription for live updates when data changes from other sources
  useEffect(() => {
    if (!link || !date || !shift) return;

    const channel = supabase
      .channel(`public-submit-${date}-${shift}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'operation_logs',
          filter: `date=eq.${date}`,
        },
        (payload) => {
          const row = payload.new as any;
          if (row && row.shift === shift) {
            // Reset prefill refs so the prefill effect re-runs with fresh data
            hasPrefilledRef.current = false;
            prefilledForDateShiftRef.current = '';
            setRefreshTrigger(prev => prev + 1);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'equipment_logs',
        },
        () => {
          // Equipment logs changed (admin edit/delete) — reset prefill and re-fetch
          hasPrefilledRef.current = false;
          prefilledForDateShiftRef.current = '';
          setRefreshTrigger(prev => prev + 1);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pending_submissions',
          filter: `date=eq.${date}`,
        },
        (payload) => {
          const row = payload.new as any;
          if (row && row.shift === shift && row.link_id === link.id) {
            setRefreshTrigger(prev => prev + 1);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [link, date, shift]);

  // Auto-redirect to latest valid approved submission, fallback to latest operation_logs
  useEffect(() => {
    if (!link || !code) return;
    if (searchParams.get('date') || searchParams.get('shift')) return;
    
    const redirectToLatestValid = async () => {
      // 1. Try approved submissions for this link, validate operation_logs exists
      const { data: approvedList } = await supabase
        .from('pending_submissions')
        .select('date, shift')
        .eq('link_id', link.id)
        .eq('status', 'approved')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(20);
      
      if (approvedList && approvedList.length > 0) {
        for (const candidate of approvedList) {
          const { data: opLog } = await supabase
            .from('operation_logs')
            .select('id')
            .eq('date', candidate.date)
            .eq('shift', candidate.shift)
            .is('deleted_at', null)
            .limit(1)
            .maybeSingle();
          
          if (opLog) {
            if (candidate.date !== date || candidate.shift !== shift) {
              skipAutoSaveRef.current = true;
              setDate(candidate.date);
              setShift(candidate.shift as 'pagi' | 'malam');
              setSearchParams(prev => {
                const next = new URLSearchParams(prev);
                next.set('date', candidate.date);
                next.set('shift', candidate.shift);
                return next;
              });
              hasPrefilledRef.current = false;
              prefilledForDateShiftRef.current = '';
              setFormData({});
              setWeatherEntries([]);
              setExistingData(null);
              setExistingEquipmentLogs([]);
              setExistingSubmission(null);
            }
            return;
          }
        }
      }
      
      // 2. Fallback: latest operation_logs
      const { data: latestLog } = await supabase
        .from('operation_logs')
        .select('date, shift')
        .is('deleted_at', null)
        .order('date', { ascending: false })
        .order('shift', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (latestLog) {
        const targetDate = latestLog.date;
        const targetShift = latestLog.shift as 'pagi' | 'malam';
        if (targetDate !== date || targetShift !== shift) {
          skipAutoSaveRef.current = true;
          setDate(targetDate);
          setShift(targetShift);
          setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            next.set('date', targetDate);
            next.set('shift', targetShift);
            return next;
          });
          hasPrefilledRef.current = false;
          prefilledForDateShiftRef.current = '';
          setFormData({});
          setWeatherEntries([]);
          setExistingData(null);
          setExistingEquipmentLogs([]);
          setExistingSubmission(null);
        }
      }
    };
    
    redirectToLatestValid();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, code]);

  // Keep submit equipment list synced with active templates (add/remove/update presets automatically)
  useEffect(() => {
    if (!link || equipmentPresets.length === 0) return;

    setEquipmentData((prev) => {
      // If user already edited rows, avoid re-shaping the list mid-input
      if (prev.length > 0 && (userHasModifiedData || dirtyEquipmentKeys.size > 0)) {
        return prev;
      }

      const previousMap = new Map(prev.map((eq) => [eq.equipment_code || eq.equipment_name, eq]));
      const next = equipmentPresets.map((preset) => {
        const key = preset.equipment_code || preset.equipment_name;
        const existing = previousMap.get(key);
        const base = initEquipmentFromPreset(preset);

        if (!existing) return base;

        return {
          ...base,
          ...existing,
          equipment_name: preset.equipment_name,
          equipment_code: preset.equipment_code || '',
          uses_hm: base.uses_hm,
          uses_km: base.uses_km,
          uses_fuel: base.uses_fuel,
          vendor: preset.vendor,
          is_production: preset.is_production,
        };
      });

      return next;
    });
  }, [link, equipmentPresets, initEquipmentFromPreset, userHasModifiedData, dirtyEquipmentKeys]);

  // Auto pre-fill equipment data from existing logs
  useEffect(() => {
    if (!link) return;
    
    // Skip if user explicitly cleared the form
    if (manualClearRef.current) return;
    
    const currentKey = `${date}-${shift}`;
    
    // Skip if already prefilled for this date/shift
    if (hasPrefilledRef.current && prefilledForDateShiftRef.current === currentKey) {
      return;
    }
    
    // Only prefill if we have existing equipment logs and equipment data
    if (existingEquipmentLogs.length > 0 && equipmentData.length > 0) {
      // Track which existing logs have been matched to avoid duplicate matching
      const matchedExistingIndices = new Set<number>();
      
      const merged = equipmentData.map(eq => {
        // Match by equipment_code first, then fallback to equipment_name
        let existingIdx = -1;
        if (eq.equipment_code) {
          existingIdx = existingEquipmentLogs.findIndex((e, i) =>
            !matchedExistingIndices.has(i) && e.equipment_code && e.equipment_code === eq.equipment_code
          );
        }

        if (existingIdx === -1) {
          existingIdx = existingEquipmentLogs.findIndex((e, i) =>
            !matchedExistingIndices.has(i) &&
            e.equipment_name === eq.equipment_name &&
            (!e.equipment_code || !eq.equipment_code)
          );
        }

        const existing = existingIdx !== -1 ? existingEquipmentLogs[existingIdx] : null;
        const presetBase = equipmentPresets.find(p => {
          const key = p.equipment_code || p.equipment_name;
          const eqKey = eq.equipment_code || eq.equipment_name;
          return key === eqKey;
        });

        if (existing) {
          matchedExistingIndices.add(existingIdx);

          const hasAnyData =
            (existing.operator_name && existing.operator_name.trim().length > 0) ||
            existing.hm_start != null ||
            existing.hm_end != null ||
            existing.km_start != null ||
            existing.km_end != null ||
            existing.fuel_filled != null;

          const existingStatus = existing.status && existing.status.trim().length > 0
            ? existing.status
            : (hasAnyData ? 'operasi' : (eq.uses_hm === false && eq.uses_km !== true ? '-' : 'standby'));

          return {
            ...eq,
            operator_name: existing.operator_name ?? '',
            hm_start: existing.hm_start ?? undefined,
            hm_end: existing.hm_end ?? undefined,
            km_start: existing.km_start ?? undefined,
            km_end: existing.km_end ?? undefined,
            fuel_used: existing.fuel_filled ?? undefined,
            fuel_hm_end: existing.fuel_hm_end ?? undefined,
            fuel_km_end: existing.fuel_km_end ?? undefined,
            fuel_fill_start_time: existing.fuel_fill_start_time ?? undefined,
            fuel_fill_end_time: existing.fuel_fill_end_time ?? undefined,
            status: existingStatus,
            hm_pending: Boolean(existing.hm_pending),
            km_pending: Boolean(existing.km_pending),
            fuel_pending: Boolean(existing.fuel_pending),
          };
        }

        // Jika baris dihapus dari admin, reset textbox baris preset agar kosong kembali
        if (presetBase) {
          const base = initEquipmentFromPreset(presetBase);
          return {
            ...eq,
            operator_name: base.operator_name || '',
            hm_start: base.hm_start,
            hm_end: base.hm_end,
            km_start: base.km_start,
            km_end: base.km_end,
            fuel_used: base.fuel_used,
            fuel_hm_end: (base as any).fuel_hm_end,
            fuel_km_end: (base as any).fuel_km_end,
            fuel_fill_start_time: (base as any).fuel_fill_start_time,
            fuel_fill_end_time: (base as any).fuel_fill_end_time,
            status: base.status || (eq.uses_hm === false && eq.uses_km !== true ? '-' : 'standby'),
            hm_pending: false,
            km_pending: false,
            fuel_pending: false,
          };
        }

        return eq;
      });
      
      // Build prefilled values snapshot — prefer live equipment_logs (DB) as primary source
      const pvMap: Record<string, import('@/components/operation-log/PublicEquipmentTable').PrefilledEquipmentValues> = {};
      
      // First, populate from existingEquipmentLogs (live DB data — most up-to-date after admin edits)
      existingEquipmentLogs.forEach(e => {
        const key = e.equipment_code || e.equipment_name;
        if (!key) return;
        const pv: import('@/components/operation-log/PublicEquipmentTable').PrefilledEquipmentValues = {};
        if (e.operator_name) pv.operator_name = e.operator_name;
        if (e.hm_start != null && e.hm_start > 0) pv.hm_start = e.hm_start;
        if (e.hm_end != null && e.hm_end > 0) pv.hm_end = e.hm_end;
        if (e.km_start != null && e.km_start > 0) pv.km_start = e.km_start;
        if (e.km_end != null && e.km_end > 0) pv.km_end = e.km_end;
        if (e.fuel_filled != null && e.fuel_filled > 0) pv.fuel_used = e.fuel_filled;
        if (e.fuel_hm_end != null && e.fuel_hm_end > 0) pv.fuel_hm_end = e.fuel_hm_end;
        if (e.fuel_km_end != null && e.fuel_km_end > 0) pv.fuel_km_end = e.fuel_km_end;
        if (e.fuel_fill_start_time) pv.fuel_fill_start_time = e.fuel_fill_start_time;
        if (e.hm_pending) pv.hm_pending = true;
        if (e.km_pending) pv.km_pending = true;
        if (e.fuel_pending) pv.fuel_pending = true;
        if (Object.keys(pv).length > 0) pvMap[key] = pv;
      });
      
      // Then fill gaps from approved submission data (fallback for fields not in equipment_logs)
      if (approvedSubmissionData?.equipment_data) {
        approvedSubmissionData.equipment_data.forEach((e: EquipmentSubmission) => {
          const key = e.equipment_code || e.equipment_name;
          if (!key || pvMap[key]) return; // Skip if already populated from live data
          const pv: import('@/components/operation-log/PublicEquipmentTable').PrefilledEquipmentValues = {};
          if (e.operator_name) pv.operator_name = e.operator_name;
          if (e.hm_start != null && Number(e.hm_start) > 0) pv.hm_start = Number(e.hm_start);
          if (e.hm_end != null && Number(e.hm_end) > 0) pv.hm_end = Number(e.hm_end);
          if (e.km_start != null && Number(e.km_start) > 0) pv.km_start = Number(e.km_start);
          if (e.km_end != null && Number(e.km_end) > 0) pv.km_end = Number(e.km_end);
          if (e.fuel_used != null && Number(e.fuel_used) > 0) pv.fuel_used = Number(e.fuel_used);
          if (e.fuel_hm_end != null && Number(e.fuel_hm_end) > 0) pv.fuel_hm_end = Number(e.fuel_hm_end);
          if (e.fuel_km_end != null && Number(e.fuel_km_end) > 0) pv.fuel_km_end = Number(e.fuel_km_end);
          if (e.fuel_fill_start_time) pv.fuel_fill_start_time = String(e.fuel_fill_start_time);
          if (e.hm_pending) pv.hm_pending = true;
          if (e.km_pending) pv.km_pending = true;
          if (e.fuel_pending) pv.fuel_pending = true;
          if (Object.keys(pv).length > 0) pvMap[key] = pv;
        });
      }
      
      // For fuel links: also query pending_submissions for fuelman-specific fields
      // (fuel_hm_end, fuel_km_end, fuel_fill_start_time are stored in equipment_data JSONB)
      if (linkType === 'fuel') {
        const fetchFuelmanData = async () => {
          try {
            const { data: approvedSubs } = await supabase
              .from('pending_submissions')
              .select('equipment_data')
              .eq('date', date)
              .eq('shift', shift)
              .in('status', ['approved', 'pending'])
              .order('created_at', { ascending: false })
              .limit(5);
            
            if (approvedSubs && approvedSubs.length > 0) {
              setPrefilledValues(prev => {
                const updated = { ...prev };
                approvedSubs.forEach(sub => {
                  const eqData = (sub.equipment_data as unknown as EquipmentSubmission[]) || [];
                  eqData.forEach(eq => {
                    const key = eq.equipment_code || eq.equipment_name;
                    if (!key) return;
                    if (!updated[key]) updated[key] = {};
                    if (eq.fuel_hm_end && !updated[key].fuel_hm_end) {
                      updated[key].fuel_hm_end = Number(eq.fuel_hm_end);
                    }
                    if (eq.fuel_km_end && !updated[key].fuel_km_end) {
                      updated[key].fuel_km_end = Number(eq.fuel_km_end);
                    }
                    if (eq.fuel_fill_start_time && !updated[key].fuel_fill_start_time) {
                      updated[key].fuel_fill_start_time = String(eq.fuel_fill_start_time);
                    }
                  });
                });
                return updated;
              });
            }
          } catch (err) {
            console.error('Error fetching fuelman prefill data:', err);
          }
        };
        fetchFuelmanData();
      }
      
      setPrefilledValues(pvMap);
      
      setEquipmentData(merged);
      hasPrefilledRef.current = true;
      prefilledForDateShiftRef.current = currentKey;
    }
    
    // Also prefill production data from existing data
    if (existingData) {
      const newFormData: SubmissionData = { ...formData };
      const snapshot: Record<string, any> = {};
      
      if (existingData.mining_volume && link.allowed_fields.includes('mining_volume')) {
        newFormData.mining_volume = existingData.mining_volume;
        snapshot.mining_volume = existingData.mining_volume;
      }
      if (existingData.washing_volume && link.allowed_fields.includes('washing_volume')) {
        newFormData.washing_volume = existingData.washing_volume;
        snapshot.washing_volume = existingData.washing_volume;
      }
      if (existingData.barging_volume && link.allowed_fields.includes('barging_volume')) {
        newFormData.barging_volume = existingData.barging_volume;
        snapshot.barging_volume = existingData.barging_volume;
      }
      if (existingData.stock_ore && link.allowed_fields.includes('stock_ore')) {
        newFormData.stock_ore = existingData.stock_ore;
        snapshot.stock_ore = existingData.stock_ore;
      }
      
      // Prefill notes from existing operation_log
      if ((existingData as any).notes && link.allowed_fields.includes('notes')) {
        // Strip weather timeline tags from notes
        const cleanNotes = String((existingData as any).notes).replace(/\[Weather Timeline:.*?\]/g, '').trim();
        if (cleanNotes) {
          newFormData.notes = cleanNotes;
          snapshot.notes = cleanNotes;
        }
      }
      
      // Save weather snapshot for restore
      if (weatherEntries.length > 0) {
        snapshot._weatherEntries = JSON.parse(JSON.stringify(weatherEntries));
      }
      // Save pit breakdowns snapshot for restore
      if (existingPitBreakdowns.mining.length > 0 || existingPitBreakdowns.washing.length > 0 || existingPitBreakdowns.barging.length > 0) {
        snapshot._pitBreakdowns = JSON.parse(JSON.stringify(existingPitBreakdowns));
      }
      
      if (Object.keys(snapshot).length > 0) {
        setPrefilledProductionValues(snapshot);
      }
      
      if (Object.keys(newFormData).length > 0) {
        setFormData(newFormData);
      }
    }
  }, [existingEquipmentLogs, existingData, link, date, shift, approvedSubmissionData, equipmentPresets, initEquipmentFromPreset]);

  // Computed: approved read-only state (only when approved submission still has meaningful data)
  const hasMeaningfulApprovedData = useMemo(() => {
    if (existingSubmission?.status !== 'approved') return false;
    return hasMeaningfulSubmissionPayload(
      approvedSubmissionData?.data,
      approvedSubmissionData?.equipment_data as Array<Partial<EquipmentSubmission> & Record<string, any>> | undefined
    );
  }, [existingSubmission?.status, approvedSubmissionData]);

  const isApprovedReadOnly = existingSubmission?.status === 'approved' && !isRevisionMode && hasMeaningfulApprovedData;

  // Auto-redirect to cards-views-only when approved and not in revision mode
  useEffect(() => {
    // Don't redirect if user just cleared the form — they should stay here to re-enter data
    if (manualClearRef.current) return;
    
    if (isApprovedReadOnly && !isCheckingExisting && code) {
      // Check if user came back with revision=true param
      const wantsRevision = searchParams.get('revision') === 'true';
      if (wantsRevision) {
        // Remove revision param
        const newParams = new URLSearchParams(searchParams);
        newParams.delete('revision');
        setSearchParams(newParams, { replace: true });
        
        // Activate revision mode WITH data restoration from approvedSubmissionData
        setIsRevisionMode(true);
        manualClearRef.current = false;
        
        // Restore submitter name
        const approvedName = approvedSubmissionData?.submitted_by_name || existingSubmission?.submitted_by_name;
        if (approvedName) setSubmitterName(approvedName);
        
        // Restore production formData — prioritize existingData (live DB) over approvedSubmissionData
        const liveData = existingData || {};
        const approvedData = approvedSubmissionData?.data || {};
        // Use live data first, then approved submission as fallback
        const srcData = Object.keys(liveData).length > 0 ? liveData : approvedData;
        const restoredFormData: Record<string, any> = {};
        if (srcData.mining_volume) restoredFormData.mining_volume = srcData.mining_volume;
        if (srcData.washing_volume) restoredFormData.washing_volume = srcData.washing_volume;
        if (srcData.barging_volume) restoredFormData.barging_volume = srcData.barging_volume;
        if (srcData.stock_ore) restoredFormData.stock_ore = srcData.stock_ore;
        if ((srcData as any).stock_ore_added) restoredFormData.stock_ore_added = (srcData as any).stock_ore_added;
        if (srcData.fuel_stock_start) restoredFormData.fuel_stock_start = srcData.fuel_stock_start;
        if (srcData.fuel_stock_end) restoredFormData.fuel_stock_end = srcData.fuel_stock_end;
        if (srcData.fuel_added) restoredFormData.fuel_added = srcData.fuel_added;
        if ((srcData as any).notes) {
          const cleanNotes = String((srcData as any).notes)
            .replace(/\[Weather Timeline:.*?\]/g, '')
            .replace(/\[Auto-(?:approved|merged).*?\]/g, '')
            .trim();
          if (cleanNotes) restoredFormData.notes = cleanNotes;
        }
        if (srcData.weather) restoredFormData.weather = srcData.weather;
        if ((srcData as any).pit_location) restoredFormData.pit_location = (srcData as any).pit_location;
        if ((srcData as any).mining_pit_breakdown) restoredFormData.mining_pit_breakdown = (srcData as any).mining_pit_breakdown;
        if ((srcData as any).washing_pit_breakdown) restoredFormData.washing_pit_breakdown = (srcData as any).washing_pit_breakdown;
        if ((srcData as any).barging_pit_breakdown) restoredFormData.barging_pit_breakdown = (srcData as any).barging_pit_breakdown;
        
        if (Object.keys(restoredFormData).length > 0) {
          setFormData(prev => ({ ...prev, ...restoredFormData }));
        }
        
        // Restore weather entries — parse from notes timeline > auto_notes timeline > weather string
        let revisionWeatherParsed: WeatherEntry[] = [];
        const notesStr = (existingData as any)?.notes || '';
        const autoNotesStr = existingAutoNotes || '';
        const weatherStr = srcData.weather || '';
        
        const tlFromNotes = notesStr.match?.(/\[Weather Timeline:\s*([^\]]+)\]/)?.[1];
        const tlFromAutoNotes = autoNotesStr.match?.(/\[Weather Timeline:\s*([^\]]+)\]/)?.[1];
        
        if (tlFromNotes) {
          revisionWeatherParsed = parseWeatherString(tlFromNotes, shift);
        } else if (tlFromAutoNotes) {
          revisionWeatherParsed = parseWeatherString(tlFromAutoNotes, shift);
        } else if (weatherStr) {
          revisionWeatherParsed = parseWeatherString(String(weatherStr), shift);
        }
        
        if (revisionWeatherParsed.length > 0) {
          setWeatherEntries(revisionWeatherParsed);
        }
        
        // Restore pit breakdowns
        if ((srcData as any).mining_pit_breakdown || (srcData as any).washing_pit_breakdown || (srcData as any).barging_pit_breakdown) {
          const parsePB = (raw: any) => {
            if (!raw) return [];
            try {
              const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
              if (Array.isArray(data)) return data.map((item: any, idx: number) => ({
                id: item.id || `pit-rev-${idx}`,
                pitName: item.pitName || item.pit_name || '',
                volume: typeof item.volume === 'number' ? item.volume.toLocaleString('id-ID', { maximumFractionDigits: 3 }) : String(item.volume || ''),
              }));
              return [];
            } catch { return []; }
          };
          setExistingPitBreakdowns({
            mining: parsePB((srcData as any).mining_pit_breakdown),
            washing: parsePB((srcData as any).washing_pit_breakdown),
            barging: parsePB((srcData as any).barging_pit_breakdown),
          });
        }
        
        // Restore equipment data — prioritize live equipment_logs (DB) over approved submission
        const restoredEquipment = equipmentPresets.map(preset => {
          let existingEq: any = null;
          const presetKey = preset.equipment_code || preset.equipment_name;
          // First try live equipment_logs (most up-to-date after admin edits)
          if (existingEquipmentLogs.length > 0) {
            existingEq = existingEquipmentLogs.find(eq => (eq.equipment_code || eq.equipment_name) === presetKey);
          }
          // Fallback to approved submission data
          if (!existingEq) {
            const approvedEqData = approvedSubmissionData?.equipment_data || [];
            existingEq = approvedEqData.find(eq => (eq.equipment_code || eq.equipment_name) === presetKey);
          }
          if (existingEq) {
            const opName = existingEq.operator_name;
            const hasOperator = opName && String(opName).trim().length > 0;
            const hmS = existingEq.hm_start ?? null;
            const hmE = existingEq.hm_end ?? null;
            const kmS = existingEq.km_start ?? null;
            const kmE = existingEq.km_end ?? null;
            const hasHm = (hmS != null && hmS > 0) || (hmE != null && hmE > 0);
            const hasKm = (kmS != null && kmS > 0) || (kmE != null && kmE > 0);
            const hasAnyData = hasOperator || hasHm || hasKm;
            const rawStatus = existingEq.status;
            const autoStatus = rawStatus && String(rawStatus).trim().length > 0 ? rawStatus : (hasAnyData ? 'operasi' : 'standby');
            return {
              ...initEquipmentFromPreset(preset),
              operator_name: opName || '',
              hm_start: hmS ?? undefined,
              hm_end: hmE ?? undefined,
              km_start: kmS ?? undefined,
              km_end: kmE ?? undefined,
              fuel_used: existingEq.fuel_used ?? existingEq.fuel_filled ?? undefined,
              status: autoStatus as any,
              hm_pending: existingEq.hm_pending || false,
              km_pending: existingEq.km_pending || false,
              fuel_pending: existingEq.fuel_pending || false,
              operator_pending: existingEq.operator_pending || false,
              fuel_hm_end: existingEq.fuel_hm_end ?? undefined,
              fuel_km_end: existingEq.fuel_km_end ?? undefined,
              fuel_fill_start_time: existingEq.fuel_fill_start_time ?? undefined,
              fuel_fill_end_time: existingEq.fuel_fill_end_time ?? undefined,
            };
          }
          return initEquipmentFromPreset(preset);
        });
        setEquipmentData(restoredEquipment);
        
        return;
      }
      // Check if bypass mode is active (user chose "Edit Langsung") - localStorage with 24h expiry
      const bypassKey = `bypass_card_views_${code}`;
      const bypassRaw = localStorage.getItem(bypassKey);
      const isBypassActive = (() => {
        if (!bypassRaw) return false;
        try {
          const parsed = JSON.parse(bypassRaw);
          if (!parsed.enabled) return false;
          // Expire after 24 hours
          if (Date.now() - parsed.timestamp > 24 * 60 * 60 * 1000) {
            localStorage.removeItem(bypassKey);
            return false;
          }
          return true;
        } catch { return bypassRaw === 'true'; }
      })();
      if (isBypassActive) {
        // Stay on submit form, activate revision mode with data
        setIsRevisionMode(true);
        manualClearRef.current = false;
        
        // Restore submitter name
        const approvedName = approvedSubmissionData?.submitted_by_name || existingSubmission?.submitted_by_name;
        if (approvedName) setSubmitterName(approvedName);
        
        // Restore data from live DB
        const liveData = existingData || {};
        const approvedData = approvedSubmissionData?.data || {};
        const srcData = Object.keys(liveData).length > 0 ? liveData : approvedData;
        const restoredFormData: Record<string, any> = {};
        if (srcData.mining_volume != null) restoredFormData.mining_volume = srcData.mining_volume;
        if (srcData.washing_volume != null) restoredFormData.washing_volume = srcData.washing_volume;
        if (srcData.barging_volume != null) restoredFormData.barging_volume = srcData.barging_volume;
        if (srcData.stock_ore != null) restoredFormData.stock_ore = srcData.stock_ore;
        if ((srcData as any).stock_ore_added != null) restoredFormData.stock_ore_added = (srcData as any).stock_ore_added;
        if (srcData.fuel_stock_start != null) restoredFormData.fuel_stock_start = srcData.fuel_stock_start;
        if (srcData.fuel_stock_end != null) restoredFormData.fuel_stock_end = srcData.fuel_stock_end;
        if (srcData.fuel_added != null) restoredFormData.fuel_added = srcData.fuel_added;
        if ((srcData as any).notes) {
          const cleanNotes = String((srcData as any).notes)
            .replace(/\[Weather Timeline:.*?\]/g, '')
            .replace(/\[Auto-(?:approved|merged).*?\]/g, '')
            .trim();
          if (cleanNotes) restoredFormData.notes = cleanNotes;
        }
        if (srcData.weather) restoredFormData.weather = srcData.weather;
        if ((srcData as any).pit_location) restoredFormData.pit_location = (srcData as any).pit_location;
        if ((srcData as any).mining_pit_breakdown) restoredFormData.mining_pit_breakdown = (srcData as any).mining_pit_breakdown;
        if ((srcData as any).washing_pit_breakdown) restoredFormData.washing_pit_breakdown = (srcData as any).washing_pit_breakdown;
        if ((srcData as any).barging_pit_breakdown) restoredFormData.barging_pit_breakdown = (srcData as any).barging_pit_breakdown;
        
        if (Object.keys(restoredFormData).length > 0) {
          setFormData(prev => ({ ...prev, ...restoredFormData }));
        }
        
        // Restore equipment data
        const restoredEquipment = equipmentPresets.map(preset => {
          let existingEq: any = null;
          const presetKey = preset.equipment_code || preset.equipment_name;
          if (existingEquipmentLogs.length > 0) {
            existingEq = existingEquipmentLogs.find(eq => (eq.equipment_code || eq.equipment_name) === presetKey);
          }
          if (!existingEq) {
            const approvedEqData = approvedSubmissionData?.equipment_data || [];
            existingEq = approvedEqData.find(eq => (eq.equipment_code || eq.equipment_name) === presetKey);
          }
          if (existingEq) {
            const opName = existingEq.operator_name;
            const hasOperator = opName && String(opName).trim().length > 0;
            const hmS = existingEq.hm_start ?? null;
            const hmE = existingEq.hm_end ?? null;
            const kmS = existingEq.km_start ?? null;
            const kmE = existingEq.km_end ?? null;
            const hasHm = (hmS != null && hmS > 0) || (hmE != null && hmE > 0);
            const hasKm = (kmS != null && kmS > 0) || (kmE != null && kmE > 0);
            const hasAnyData = hasOperator || hasHm || hasKm;
            const rawStatus = existingEq.status;
            const autoStatus = rawStatus && String(rawStatus).trim().length > 0 ? rawStatus : (hasAnyData ? 'operasi' : 'standby');
            return {
              ...initEquipmentFromPreset(preset),
              operator_name: opName || '',
              hm_start: hmS ?? undefined,
              hm_end: hmE ?? undefined,
              km_start: kmS ?? undefined,
              km_end: kmE ?? undefined,
              fuel_used: existingEq.fuel_used ?? existingEq.fuel_filled ?? undefined,
              status: autoStatus as any,
              hm_pending: existingEq.hm_pending || false,
              km_pending: existingEq.km_pending || false,
              fuel_pending: existingEq.fuel_pending || false,
              operator_pending: existingEq.operator_pending || false,
              fuel_hm_end: existingEq.fuel_hm_end ?? undefined,
              fuel_km_end: existingEq.fuel_km_end ?? undefined,
              fuel_fill_start_time: existingEq.fuel_fill_start_time ?? undefined,
              fuel_fill_end_time: existingEq.fuel_fill_end_time ?? undefined,
            };
          }
          return initEquipmentFromPreset(preset);
        });
        setEquipmentData(restoredEquipment);
        return;
      }
      // Redirect to dedicated card views page
      const params = new URLSearchParams({ date, shift });
      window.location.replace(`/submit/${code}/cards-views-only?${params.toString()}`);
    }
  }, [isApprovedReadOnly, isCheckingExisting, code, date, shift, searchParams]);

  // Auto-enter revision mode when approved but data was cleared (no meaningful data)
  useEffect(() => {
    if (
      existingSubmission?.status === 'approved' &&
      !hasMeaningfulApprovedData &&
      !isRevisionMode &&
      !isCheckingExisting
    ) {
      setIsRevisionMode(true);
      manualClearRef.current = false;
      // Restore submitter name from approved submission
      const approvedName = approvedSubmissionData?.submitted_by_name || existingSubmission?.submitted_by_name;
      if (approvedName) setSubmitterName(approvedName);
    }
  }, [existingSubmission?.status, hasMeaningfulApprovedData, isRevisionMode, isCheckingExisting]);

  // Offline pending queue state
  const [offlinePendingCount, setOfflinePendingCount] = useState(0);
  const [isAutoSubmitting, setIsAutoSubmitting] = useState(false);

  // Online/Offline detection + auto-submit queued offline data
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      // Auto-submit queued offline data
      autoSubmitOfflineQueue();
    };
    const handleOffline = () => setIsOnline(false);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    // Check for pending queue on mount
    const queue = JSON.parse(localStorage.getItem('pending_submissions') || '[]');
    setOfflinePendingCount(queue.length);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Auto-submit offline queue function
  const autoSubmitOfflineQueue = useCallback(async () => {
    const queue = JSON.parse(localStorage.getItem('pending_submissions') || '[]');
    if (queue.length === 0) return;
    
    setIsAutoSubmitting(true);
    let successCount = 0;
    const remainingQueue = [];
    
    for (const item of queue) {
      try {
        const { data: linkData } = await supabase
          .from('shareable_links')
          .select('id, allowed_fields')
          .eq('code', item.code)
          .eq('is_active', true)
          .maybeSingle();
        
        if (!linkData) {
          remainingQueue.push(item);
          continue;
        }
        
        const hasEquipment = linkData.allowed_fields && (
          (linkData.allowed_fields as string[]).includes('equipment') ||
          (linkData.allowed_fields as string[]).includes('equipment_hm_km') ||
          (linkData.allowed_fields as string[]).includes('equipment_fuel')
        );
        
        const { error } = await supabase
          .from('pending_submissions')
          .insert({
            link_id: linkData.id,
            date: item.date,
            shift: item.shift,
            data: item.formData || {},
            equipment_data: hasEquipment ? (item.equipmentData || []) : [],
            submitted_by_name: item.submitterName || null,
          });
        
        if (error) {
          remainingQueue.push(item);
        } else {
          successCount++;
        }
      } catch {
        remainingQueue.push(item);
      }
    }
    
    localStorage.setItem('pending_submissions', JSON.stringify(remainingQueue));
    setOfflinePendingCount(remainingQueue.length);
    setIsAutoSubmitting(false);
    
    if (successCount > 0) {
      toast({
        title: `${successCount} data offline terkirim!`,
        description: remainingQueue.length > 0 
          ? `${remainingQueue.length} data masih menunggu` 
          : 'Semua data offline berhasil dikirim',
      });
      // Refresh existing check
      setRefreshTrigger(prev => prev + 1);
    }
  }, [toast]);

  // Realtime subscription for auto-refresh after approval
  useEffect(() => {
    if (!link || !date || !shift) return;
    
    const channel = supabase
      .channel(`submission-${link.id}-${date}-${shift}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'pending_submissions',
          filter: `link_id=eq.${link.id}`,
        },
        (payload) => {
          const newRecord = payload.new as any;
          if (newRecord.date === date && newRecord.shift === shift) {
            // Re-fetch existing data
            setRefreshTrigger(prev => prev + 1);
          }
        }
      )
      .subscribe();
    
    return () => {
      supabase.removeChannel(channel);
    };
  }, [link, date, shift]);

  // Auto-save draft to localStorage (keyed by link code + date + shift)
  const draftKey = `draft_${code}_${date}_${shift}`;
  const skipAutoSaveRef = useRef(false);
  
  useEffect(() => {
    if (!code || !date || !shift) return;
    
    // Skip auto-save when date/shift just changed (to avoid overwriting other drafts with empty data)
    if (skipAutoSaveRef.current) {
      skipAutoSaveRef.current = false;
      return;
    }
    
    // Only save if there's actual data (not initial empty state)
    const hasFormData = Object.keys(formData).some(k => {
      const v = formData[k as keyof SubmissionData];
      return v !== undefined && v !== null && v !== '' && v !== 0;
    });
    const hasEquipData = equipmentData.some(eq => 
      (eq.operator_name && eq.operator_name.trim() && eq.operator_name.trim() !== '-') ||
      (eq.hm_start !== undefined && eq.hm_start > 0) ||
      (eq.hm_end !== undefined && eq.hm_end > 0) ||
      (eq.km_start !== undefined && eq.km_start > 0) ||
      (eq.km_end !== undefined && eq.km_end > 0) ||
      (eq.fuel_used !== undefined && eq.fuel_used > 0)
    );
    
    if (!hasFormData && !hasEquipData) return;
    
    const draft = {
      submitterName,
      formData,
      equipmentData,
      savedAt: new Date().toISOString(),
      dirtyEquipmentKeys: Array.from(dirtyEquipmentKeys),
      dirtyProductionFields: Array.from(dirtyProductionFields),
    };
    
    localStorage.setItem(draftKey, JSON.stringify(draft));
    setLastSaved(new Date());
  }, [code, date, shift, submitterName, formData, equipmentData, draftKey]);

  // Load draft on mount and when date/shift changes
  // IMPORTANT: Skip draft restore when server data (existingEquipmentLogs) is available
  // to prevent overwriting admin edits with stale localStorage data
  useEffect(() => {
    if (!code || !date || !shift) return;
    
    // If server already prefilled data (existingEquipmentLogs or existingData),
    // do NOT restore localStorage draft — server data is the source of truth
    if (existingEquipmentLogs.length > 0 || existingData) return;
    
    const savedDraft = localStorage.getItem(`draft_${code}_${date}_${shift}`);
    if (savedDraft) {
      try {
        const draft = JSON.parse(savedDraft);
    // Only restore if draft has meaningful data
        const hasMeaningfulData = draft.submitterName || 
          Object.keys(draft.formData || {}).some(k => {
            const v = draft.formData[k];
            return v !== undefined && v !== null && v !== '' && v !== 0;
          }) ||
          draft.equipmentData?.some((eq: any) => 
            (eq.operator_name && eq.operator_name.trim() && eq.operator_name.trim() !== '-') ||
            (eq.hm_start !== undefined && eq.hm_start > 0) ||
            (eq.hm_end !== undefined && eq.hm_end > 0) ||
            (eq.km_start !== undefined && eq.km_start > 0) ||
            (eq.km_end !== undefined && eq.km_end > 0) ||
            (eq.fuel_used !== undefined && eq.fuel_used > 0)
          );
        
        if (hasMeaningfulData) {
          if (draft.submitterName) setSubmitterName(draft.submitterName);
          if (draft.formData && Object.keys(draft.formData).length > 0) setFormData(draft.formData);
          if (draft.equipmentData && draft.equipmentData.length > 0) {
            setEquipmentData(draft.equipmentData);
          }
          // Restore dirty tracking from draft
          if (draft.dirtyEquipmentKeys) {
            setDirtyEquipmentKeys(new Set(draft.dirtyEquipmentKeys));
          }
          if (draft.dirtyProductionFields) {
            setDirtyProductionFields(new Set(draft.dirtyProductionFields));
          }
          // Draft restored silently (no toast)
        }
      } catch (e) {
        console.error('Failed to parse draft:', e);
      }
    }
  }, [code, date, shift, existingEquipmentLogs.length, existingData]);

  // Set default shift from link — BUT respect URL param if present
  useEffect(() => {
    if (link) {
      const urlShift = searchParams.get('shift');
      if (!urlShift) {
        setShift(link.shift);
      }
    }
  }, [link, searchParams]);

  const handleInputChange = (field: string, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Track dirty production fields
    const productionFieldNames = ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore', 'fuel_stock_start', 'fuel_stock_end', 'fuel_added'];
    if (productionFieldNames.includes(field)) {
      setDirtyProductionFields(prev => {
        const next = new Set(prev);
        next.add(field);
        return next;
      });
    }
  };

  // Track equipment changes and mark dirty keys
  const handleEquipmentDataChange = useCallback((newData: EquipmentSubmission[]) => {
    // Detect which rows changed compared to current equipmentData
    newData.forEach((eq, idx) => {
      const key = eq.equipment_code || eq.equipment_name;
      if (!key) return;
      const old = equipmentData[idx];
      if (!old) return;
      // Compare relevant fields
      const changed = 
        eq.operator_name !== old.operator_name ||
        eq.hm_start !== old.hm_start ||
        eq.hm_end !== old.hm_end ||
        eq.km_start !== old.km_start ||
        eq.km_end !== old.km_end ||
        eq.fuel_used !== old.fuel_used ||
        (eq as any).hm_pending !== (old as any).hm_pending ||
        (eq as any).km_pending !== (old as any).km_pending ||
        eq.fuel_pending !== old.fuel_pending ||
        eq.fuel_hm_end !== old.fuel_hm_end ||
        eq.fuel_km_end !== old.fuel_km_end ||
        eq.fuel_fill_start_time !== old.fuel_fill_start_time;
      if (changed) {
        setDirtyEquipmentKeys(prev => {
          const next = new Set(prev);
          next.add(key);
          return next;
        });
      }
    });
    setEquipmentData(newData);
  }, [equipmentData]);

  // Restore a row to its prefilled values (or empty baseline if no history)
  const handleRestoreRow = useCallback((equipmentKey: string) => {
    const pv = prefilledValues[equipmentKey]; // may be undefined if no history
    
    const updated = equipmentData.map(eq => {
      const key = eq.equipment_code || eq.equipment_name;
      if (key !== equipmentKey) return eq;
      
      const preset = equipmentPresets.find(p => (p.equipment_code || p.equipment_name) === equipmentKey);
      const baselineEquipment = preset ? initEquipmentFromPreset(preset) : null;
      
      return {
        ...eq,
        operator_name: pv && pv.operator_name !== undefined ? pv.operator_name : (baselineEquipment?.operator_name || ''),
        hm_start: pv && pv.hm_start !== undefined ? pv.hm_start : undefined,
        hm_end: pv && pv.hm_end !== undefined ? pv.hm_end : undefined,
        km_start: pv && pv.km_start !== undefined ? pv.km_start : undefined,
        km_end: pv && pv.km_end !== undefined ? pv.km_end : undefined,
        fuel_used: pv && pv.fuel_used !== undefined ? pv.fuel_used : undefined,
        hm_pending: pv && pv.hm_pending !== undefined ? pv.hm_pending : false,
        km_pending: pv && pv.km_pending !== undefined ? pv.km_pending : false,
        fuel_pending: pv && pv.fuel_pending !== undefined ? pv.fuel_pending : false,
        fuel_hm_end: pv && pv.fuel_hm_end !== undefined ? pv.fuel_hm_end : undefined,
        fuel_km_end: pv && pv.fuel_km_end !== undefined ? pv.fuel_km_end : undefined,
        fuel_fill_start_time: pv && pv.fuel_fill_start_time !== undefined ? pv.fuel_fill_start_time : undefined,
        status: (() => {
          const restoredOp = pv?.operator_name && String(pv.operator_name).trim().length > 0;
          const restoredHm = (pv?.hm_start != null && pv.hm_start > 0) || (pv?.hm_end != null && pv.hm_end > 0);
          const restoredKm = (pv?.km_start != null && pv.km_start > 0) || (pv?.km_end != null && pv.km_end > 0);
          if (restoredOp || restoredHm || restoredKm) return 'operasi';
          return baselineEquipment?.status || 'standby';
        })(),
      };
    });
    setEquipmentData(updated);
    setDirtyEquipmentKeys(prev => {
      const next = new Set(prev);
      next.delete(equipmentKey);
      return next;
    });
    toast({ title: 'Nilai dikembalikan', description: pv ? `Data ${equipmentKey} dikembalikan ke nilai sebelumnya` : `Data ${equipmentKey} dikosongkan` });
  }, [equipmentData, prefilledValues, equipmentPresets, initEquipmentFromPreset, toast]);

  // Batch restore ALL dirty equipment keys in a single state update
  const handleRestoreAll = useCallback(() => {
    const keysToRestore = Array.from(dirtyEquipmentKeys);
    if (keysToRestore.length === 0) return;

    const updated = equipmentData.map(eq => {
      const key = eq.equipment_code || eq.equipment_name;
      if (!keysToRestore.includes(key)) return eq;

      const pv = prefilledValues[key];
      const preset = equipmentPresets.find(p => (p.equipment_code || p.equipment_name) === key);
      const baselineEquipment = preset ? initEquipmentFromPreset(preset) : null;

      return {
        ...eq,
        operator_name: pv && pv.operator_name !== undefined ? pv.operator_name : (baselineEquipment?.operator_name || ''),
        hm_start: pv && pv.hm_start !== undefined ? pv.hm_start : undefined,
        hm_end: pv && pv.hm_end !== undefined ? pv.hm_end : undefined,
        km_start: pv && pv.km_start !== undefined ? pv.km_start : undefined,
        km_end: pv && pv.km_end !== undefined ? pv.km_end : undefined,
        fuel_used: pv && pv.fuel_used !== undefined ? pv.fuel_used : undefined,
        hm_pending: pv && pv.hm_pending !== undefined ? pv.hm_pending : false,
        km_pending: pv && pv.km_pending !== undefined ? pv.km_pending : false,
        fuel_pending: pv && pv.fuel_pending !== undefined ? pv.fuel_pending : false,
        fuel_hm_end: pv && pv.fuel_hm_end !== undefined ? pv.fuel_hm_end : undefined,
        fuel_km_end: pv && pv.fuel_km_end !== undefined ? pv.fuel_km_end : undefined,
        fuel_fill_start_time: pv && pv.fuel_fill_start_time !== undefined ? pv.fuel_fill_start_time : undefined,
        status: baselineEquipment?.status || 'standby',
      };
    });
    setEquipmentData(updated);
    setDirtyEquipmentKeys(new Set());
    toast({ title: 'Semua data dikembalikan', description: `${keysToRestore.length} alat dikembalikan ke nilai sebelumnya` });
  }, [equipmentData, dirtyEquipmentKeys, prefilledValues, equipmentPresets, initEquipmentFromPreset, toast]);

  // Clear all data (reset to initial preset state)
  const handleClearAll = useCallback(() => {
    if (window.confirm('Yakin ingin mengosongkan semua data alat?')) {
      // Set manual clear flag to prevent re-prefilling
      manualClearRef.current = true;
      
      if (equipmentPresets.length > 0) {
        setEquipmentData(equipmentPresets.map(initEquipmentFromPreset));
      } else {
        setEquipmentData([]);
      }
      // Keep prefilledValues so "Sblm:" labels APPEAR showing previous approved data
      // setPrefilledValues({}) — intentionally NOT cleared
      // Set ALL keys as dirty so "Kembalikan Data" button appears and "Sblm:" shows
      setDirtyEquipmentKeys(new Set(equipmentPresets.map(p => p.equipment_code || p.equipment_name)));
      // Clear localStorage draft
      localStorage.removeItem(draftKey);
      toast({ title: 'Semua data dikosongkan', description: 'Formulir alat telah direset' });
    }
  }, [equipmentPresets, initEquipmentFromPreset, toast, draftKey]);

  const handleSubmit = async (e: React.FormEvent, forceRevision = false) => {
    e.preventDefault();
    if (!link) return;

    // Check if there's already an approved submission (allow revision mode)
    if (existingSubmission?.status === 'approved' && !isRevisionMode && !forceRevision) {
      toast({
        title: 'Data Sudah Diapprove',
        description: 'Data untuk tanggal dan shift ini sudah disetujui. Hubungi admin jika perlu perubahan.',
        variant: 'destructive',
      });
      return;
    }

    // If there's a pending submission and not in revision mode, ask to confirm revision
    if (existingSubmission?.status === 'pending' && !forceRevision && !isRevisionMode) {
      toast({
        title: 'Data Sedang Direview',
        description: 'Klik "Kirim Revisi" untuk mengganti data pending.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    
    // Kirim SEMUA equipment yang punya nama (agar semua unit tercatat di operation log)
    // Equipment tanpa data akan tetap dikirim dengan status default "standby"
    const validEquipment = equipmentData.filter(eq => {
      if ((eq as any)._excluded) return false;
      return eq.equipment_name.trim().length > 0;
    });
    
    console.log(`[Submit] Equipment filter: ${equipmentData.length} total → ${validEquipment.length} valid`);
    
    // BBM validation: ONLY for fuel or full link types (NOT for hm_km/timesheet)
    if (linkType !== 'hm_km' && linkType !== 'production') {
      const fuelWarnings: string[] = [];
      validEquipment.forEach(eq => {
        if (eq.status === '-') return;
        // Skip entirely if fuel_pending is checked (whole unit is pending)
        if (eq.fuel_pending) return;
        
        const fuelAmount = parseIndonesianNumber(String(eq.fuel_used || 0));
        const hasFuelHmEnd = !!(eq as any).fuel_hm_end && parseIndonesianNumber(String((eq as any).fuel_hm_end || 0)) > 0;
        const hasFuelKmEnd = !!(eq as any).fuel_km_end && parseIndonesianNumber(String((eq as any).fuel_km_end || 0)) > 0;
        const hasFuelTime = !!(eq as any).fuel_fill_start_time && String((eq as any).fuel_fill_start_time).trim().length > 0;
        
        // Check if unit has ANY fuel-related data
        const hasAnyFuelData = fuelAmount > 0 || hasFuelHmEnd || hasFuelKmEnd || hasFuelTime;
        if (!hasAnyFuelData) return; // completely empty = skip
        
        const name = eq.equipment_code || eq.equipment_name;
        const missing: string[] = [];
        if (fuelAmount <= 0) missing.push('BBM');
        if (eq.uses_hm !== false && !hasFuelHmEnd) missing.push('HM Terakhir');
        if (eq.uses_km === true && !hasFuelKmEnd) missing.push('KM Terakhir');
        if (!hasFuelTime) missing.push('Jam Pengisian');
        
        if (missing.length > 0) {
          fuelWarnings.push(`${name}: ${missing.join(', ')} belum diisi`);
        }
      });
      
      if (fuelWarnings.length > 0) {
        const confirmMsg = `Data BBM belum lengkap:\n\n${fuelWarnings.join('\n')}\n\nLanjutkan kirim data?`;
        if (!window.confirm(confirmMsg)) {
          setIsSubmitting(false);
          return;
        }
      }
    }
    
    // HM/Operator validation: ONLY for hm_km/timesheet link type
    if (linkType === 'hm_km') {
      const hmWarnings: string[] = [];
      validEquipment.forEach(eq => {
        if (eq.status === '-') return;
        
        const name = eq.equipment_code || eq.equipment_name;
        const hasOperator = String(eq.operator_name || '').trim().length > 0;
        const isOperatorPending = eq.operator_pending === true;
        const isHmPending = eq.hm_pending === true;
        const isKmPending = eq.km_pending === true;
        const hasHmStart = parseIndonesianNumber(String(eq.hm_start || 0)) > 0;
        const hasHmEnd = parseIndonesianNumber(String(eq.hm_end || 0)) > 0;
        const hasKmStart = parseIndonesianNumber(String(eq.km_start || 0)) > 0;
        const hasKmEnd = parseIndonesianNumber(String(eq.km_end || 0)) > 0;
        
        // Check if unit has ANY data at all (not completely empty/standby)
        const hasAnyData = hasOperator || isOperatorPending || hasHmStart || hasHmEnd || hasKmStart || hasKmEnd || isHmPending || isKmPending;
        if (!hasAnyData) return; // completely empty = standby, skip
        
        const missing: string[] = [];
        if (!hasOperator && !isOperatorPending) missing.push('Operator');
        if (eq.uses_hm !== false && !hasHmStart && !isHmPending) missing.push('HM Awal');
        if (eq.uses_hm !== false && !hasHmEnd && !isHmPending) missing.push('HM Akhir');
        if (eq.uses_km === true && !hasKmStart && !isKmPending) missing.push('KM Awal');
        if (eq.uses_km === true && !hasKmEnd && !isKmPending) missing.push('KM Akhir');
        
        if (missing.length > 0) {
          hmWarnings.push(`${name}: ${missing.join(', ')} belum diisi`);
        }
      });
      
      if (hmWarnings.length > 0) {
        const confirmMsg = `Data timesheet belum lengkap:\n\n${hmWarnings.join('\n')}\n\nLanjutkan kirim data?`;
        if (!window.confirm(confirmMsg)) {
          setIsSubmitting(false);
          return;
        }
      }
    }
    
    // Auto-fetch weather if empty and weather field is allowed
    let finalWeatherEntries = weatherEntries;
    let weatherAutoFetched = false;
    if (weatherEntries.length === 0 && link.allowed_fields.includes('weather')) {
      try {
        const { fetchWeatherFromAPI, SITE_LOCATION } = await import('@/components/operation-log/WeatherTimeline');
        const result = await fetchWeatherFromAPI(SITE_LOCATION.lat, SITE_LOCATION.lng, new Date(date), shift);
        finalWeatherEntries = result.entries;
        setWeatherEntries(result.entries);
        weatherAutoFetched = true;
      } catch (err) {
        console.warn('Auto-fetch weather failed, using default cerah:', err);
        const defaultStart = shift === 'pagi' ? '06:00' : '18:00';
        const defaultEnd = shift === 'pagi' ? '18:00' : '06:00';
        finalWeatherEntries = [{ id: 'entry-fallback', weather: 'cerah', start_time: defaultStart, end_time: defaultEnd }];
        setWeatherEntries(finalWeatherEntries);
      }
    }
    
    // Helper: ensure text ends with period
    const ensurePeriod = (text: string | null | undefined): string | null | undefined => {
      if (!text || !text.trim()) return text;
      return text.split('\n').map(line => {
        const trimmed = line.trim();
        if (!trimmed) return '';
        if (/[.!?)\]]$/.test(trimmed)) return trimmed;
        return trimmed + '.';
      }).join('\n');
    };

    // Helper: auto-format notes with dash prefix on each line
    const formatNotesWithDashes = (text: string | null | undefined): string | null | undefined => {
      if (!text || !text.trim()) return text;
      const lines = text.split('\n');
      const contentLines = lines.filter(l => {
        const t = l.trim();
        return t && !/^\[/.test(t);
      });
      const isSingleLine = contentLines.length <= 1;
      return lines.map(line => {
        const trimmed = line.trim();
        if (!trimmed) return '';
        if (/^\[/.test(trimmed)) return trimmed;
        const cleaned = trimmed.replace(/^(?:[-•]\s*)+/, '');
        if (!cleaned) return '';
        if (isSingleLine) return cleaned;
        return `- ${cleaned}`;
      }).join('\n');
    };

    // Serialize weather timeline into formData
    let submissionData = { ...formData };
    if (finalWeatherEntries.length > 0) {
      const serialized = serializeWeatherEntries(finalWeatherEntries);
      // Use compatible weather value for database CHECK constraint
      submissionData.weather = getCompatibleWeatherValue(finalWeatherEntries, shift) || serialized;
      // Also append weather timeline tag to notes - but avoid duplicates
      const existingNotes = (submissionData.notes || '').replace(/\[Weather Timeline:.*?\]/g, '').trim();
      const weatherTag = `[Weather Timeline: ${serialized}]`;
      submissionData.notes = existingNotes ? `${formatNotesWithDashes(ensurePeriod(existingNotes))}\n${weatherTag}` : weatherTag;
      
      // Build weather auto-notes (same format as tools/operation-log)
      const weatherSummary: Record<string, number> = {};
      finalWeatherEntries.forEach(entry => {
        const [startH, startM] = entry.start_time.split(':').map(Number);
        const [endH, endM] = entry.end_time.split(':').map(Number);
        let startMinutes = startH * 60 + startM;
        let endMinutes = endH * 60 + endM;
        if (shift === 'malam' && endMinutes < startMinutes) {
          endMinutes += 24 * 60;
        }
        const hours = (endMinutes - startMinutes) / 60;
        const weatherLabel = entry.weather === "cerah" ? "Cerah" : 
                            entry.weather === "hujan" ? "Hujan" : "Hujan Lebat";
        weatherSummary[weatherLabel] = (weatherSummary[weatherLabel] || 0) + hours;
      });
      
      // Build auto_notes weather section
      const weatherParts = Object.entries(weatherSummary)
        .filter(([_, hours]) => hours > 0)
        .map(([label, hours]) => `${label} ${hours.toFixed(1)}j`);
      
      if (weatherParts.length > 0) {
        const autoNoteLines: string[] = [];
        autoNoteLines.push(`Cuaca shift: ${weatherParts.join(", ")}`);
        
        // Weather timeline detail
        const timelineEntries = finalWeatherEntries.map(entry => {
          const label = entry.weather === "cerah" ? "Cerah" : 
                        entry.weather === "hujan" ? "Hujan" : "Hujan Lebat";
          return `${label} ${entry.start_time}-${entry.end_time}`;
        });
        if (timelineEntries.length > 0) {
          autoNoteLines.push(`Weather timeline: ${timelineEntries.join(", ")}`);
        }
        
        // Weather source info (if auto-fetched or has precipitation data)
        if (weatherAutoFetched || finalWeatherEntries.some(e => e.precipitation_mm != null)) {
          const dateObj = new Date(date);
          // Check if the shift has actually ended for historis/prediksi label
          const shiftEndTime = shift === 'pagi' 
            ? new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate(), 18, 0) 
            : new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + 1, 6, 0);
          const isHistorical = new Date() >= shiftEndTime;
          const dateDisplay = format(dateObj, 'dd MMM yyyy', { locale: idLocale });
          const shiftLabel = shift === 'pagi' ? 'Shift Pagi' : 'Shift Malam';
          const dataTypeLabel = isHistorical ? '(Historis)' : '(Prediksi)';
          
          let weatherSourceNote = `Sumber cuaca: API Open-Meteo • Sungai Jelayan, Kendawangan • ${dateDisplay} ${shiftLabel} • ${dataTypeLabel}`;
          
          const totalPrecip = finalWeatherEntries.reduce((sum, e) => sum + (e.precipitation_mm || 0), 0);
          if (totalPrecip > 0) {
            const shiftIntensityLabel = totalPrecip < 2 ? 'intensitas ringan' : 
                                        totalPrecip < 10 ? 'intensitas sedang' : 'intensitas tinggi';
            weatherSourceNote += `\nCurah hujan: ${totalPrecip.toFixed(1)}mm (${shiftIntensityLabel})`;
          }
          autoNoteLines.push(weatherSourceNote);
        }
        
        // Append to existing auto_notes or set new
        const existingAuto = existingAutoNotes || '';
        // Strip old weather notes to avoid duplication
        const cleanedAuto = existingAuto.split('\n').filter(line => 
          !line.startsWith('Cuaca shift:') && 
          !line.startsWith('Weather timeline:') && 
          !line.startsWith('Sumber cuaca:') &&
          !line.startsWith('Curah hujan:') &&
          !line.startsWith('⚠️ Hujan')
        ).join('\n').trim();
        
        const newAutoNotes = cleanedAuto 
          ? `${cleanedAuto}\n${autoNoteLines.join('\n')}`
          : autoNoteLines.join('\n');
        
        // Store weather auto_notes in the submission data for the DB trigger to pick up
        (submissionData as any).__weather_auto_notes = newAutoNotes;
      }
    } else if (submissionData.notes) {
      submissionData.notes = formatNotesWithDashes(ensurePeriod(submissionData.notes)) as string;
    }

    // Calculate stock ore for malam shift
    if (shift === 'malam' && link.allowed_fields.includes('stock_ore')) {
      const prevStock = previousDayStockData?.stockOre || 0;
      const washingPagi = previousDayStockData?.washingPagi || 0;
      const washingMalam = formData.washing_volume || 0;
      const totalWashing = washingPagi + (typeof washingMalam === 'number' ? washingMalam : 0);
      const barging = formData.barging_volume || 0;
      const calculatedStock = prevStock + totalWashing - (typeof barging === 'number' ? barging : 0);
      submissionData.stock_ore = calculatedStock;
    }

    // Submit with equipment data if any equipment field is enabled
    const shouldIncludeEquipment = link.allowed_fields.includes('equipment') || 
                                   link.allowed_fields.includes('equipment_hm_km') || 
                                   link.allowed_fields.includes('equipment_fuel');
    
    // If this is a revision, delete the old pending submission first
    // Only delete if the old submission is still 'pending' (don't delete approved records)
    if ((forceRevision || isRevisionMode) && existingSubmission?.id && existingSubmission?.status === 'pending') {
      try {
        await supabase
          .from('pending_submissions')
          .delete()
          .eq('id', existingSubmission.id);
      } catch (err) {
        console.error('Failed to delete previous submission:', err);
        // Continue anyway - the new submission will still be created
      }
    }
    
    // Detect changes vs prefilled values for edit tracking metadata
    const changedFields: string[] = [];
    let hasEdits = false;
    let hasNewData = false;
    
    if (Object.keys(prefilledValues).length > 0 && shouldIncludeEquipment) {
      validEquipment.forEach(eq => {
        const key = eq.equipment_code || eq.equipment_name;
        const pv = prefilledValues[key];
        if (!pv) {
          // Completely new equipment entry
          if (eq.operator_name || eq.hm_start || eq.hm_end || eq.fuel_used) {
            hasNewData = true;
          }
          return;
        }
        // Check each field for changes
        const fields: Array<{ name: string; current: any; prev: any }> = [
          { name: `${key}.operator_name`, current: eq.operator_name, prev: pv.operator_name },
          { name: `${key}.hm_start`, current: eq.hm_start, prev: pv.hm_start },
          { name: `${key}.hm_end`, current: eq.hm_end, prev: pv.hm_end },
          { name: `${key}.km_start`, current: eq.km_start, prev: pv.km_start },
          { name: `${key}.km_end`, current: eq.km_end, prev: pv.km_end },
          { name: `${key}.fuel_used`, current: eq.fuel_used, prev: pv.fuel_used },
        ];
        fields.forEach(f => {
          const prevVal = f.prev;
          const curVal = f.current;
          const prevHasValue = prevVal !== undefined && prevVal !== null && prevVal !== 0 && String(prevVal).trim() !== '' && String(prevVal).trim() !== '-';
          const curHasValue = curVal !== undefined && curVal !== null && curVal !== '' && curVal !== 0 && String(curVal).trim() !== '' && String(curVal).trim() !== '-';
          if (prevHasValue) {
            // Had previous value - check if changed OR cleared
            if (!curHasValue || String(curVal) !== String(prevVal)) {
              changedFields.push(f.name);
              hasEdits = true;
            }
          } else if (curHasValue) {
            // New value for previously empty field
            hasNewData = true;
          }
        });
      });
    }
    
    // Parse pit breakdown volumes from Indonesian format to numeric before sending
    const parsePitBreakdown = (entries: any[] | undefined) => {
      if (!entries || !Array.isArray(entries) || entries.length === 0) return undefined;
      return entries
        .filter((e: any) => (e.pitName && e.pitName.trim()) || parseIndonesianNumber(String(e.volume || '')) > 0)
        .map((e: any) => ({
          pitName: e.pitName || '',
          volume: parseIndonesianNumber(String(e.volume || ''))
        }));
    };
    
    if (submissionData.mining_pit_breakdown) {
      (submissionData as any).mining_pit_breakdown = parsePitBreakdown(submissionData.mining_pit_breakdown as any);
    }
    if (submissionData.washing_pit_breakdown) {
      (submissionData as any).washing_pit_breakdown = parsePitBreakdown(submissionData.washing_pit_breakdown as any);
    }
    if (submissionData.barging_pit_breakdown) {
      (submissionData as any).barging_pit_breakdown = parsePitBreakdown(submissionData.barging_pit_breakdown as any);
    }
    
    // Add change metadata to submission data
    // Build __clear_fields for production fields that were previously non-zero but now 0/empty
    const productionClearFields: string[] = [];
    if ((forceRevision || isRevisionMode) && !manualClearRef.current) {
      const checkProductionClear = (fieldName: string, currentVal: any, prevVal: any) => {
        // Use parseIndonesianNumber for robust comparison
        const prevNum = parseIndonesianNumber(String(prevVal ?? ''));
        const prevHas = prevVal !== undefined && prevVal !== null && String(prevVal).trim() !== '' && prevNum > 0;
        const curNum = parseIndonesianNumber(String(currentVal ?? ''));
        // If previously had value > 0 but now is 0/empty/undefined → clear it
        if (prevHas && curNum <= 0) {
          productionClearFields.push(fieldName);
        }
      };
      // Use formData directly (not submissionData spread which may be stale due to React batching)
      checkProductionClear('mining_volume', formData.mining_volume, prefilledProductionValues.mining_volume ?? existingData?.mining_volume);
      checkProductionClear('washing_volume', formData.washing_volume, prefilledProductionValues.washing_volume ?? existingData?.washing_volume);
      checkProductionClear('barging_volume', formData.barging_volume, prefilledProductionValues.barging_volume ?? existingData?.barging_volume);
      checkProductionClear('stock_ore', formData.stock_ore, prefilledProductionValues.stock_ore ?? existingData?.stock_ore);
      checkProductionClear('fuel_stock_start', formData.fuel_stock_start, prefilledProductionValues.fuel_stock_start ?? existingData?.fuel_stock_start);
      checkProductionClear('fuel_stock_end', formData.fuel_stock_end, prefilledProductionValues.fuel_stock_end ?? existingData?.fuel_stock_end);
      checkProductionClear('fuel_added', formData.fuel_added, prefilledProductionValues.fuel_added ?? existingData?.fuel_added);
      // Also check pit_location clearing
      checkProductionClear('pit_location', formData.pit_location, prefilledProductionValues.pit_location ?? (existingData as any)?.pit_location);
    }

    const enrichedSubmissionData = {
      ...submissionData,
      production_target: resolvedProductionTarget > 0 ? resolvedProductionTarget : undefined,
      ...(Object.keys(prefilledValues).length > 0 ? {
        has_edits: hasEdits,
        has_new_data: hasNewData,
        changed_fields: changedFields,
      } : {}),
      // Mark as revision so trigger can skip type_already_filled check
      ...((forceRevision || isRevisionMode) ? { is_revision: true } : {}),
      // If user explicitly cleared all data, send __clear_fields so DB trigger nullifies fields
      ...(manualClearRef.current ? {
        __clear_fields: [
          'mining_volume', 'washing_volume', 'barging_volume', 'stock_ore',
          'fuel_stock_start', 'fuel_stock_end', 'fuel_added', 'notes',
        ],
      } : productionClearFields.length > 0 ? {
        __clear_fields: productionClearFields,
      } : {}),
    };
    
    // Recalculate auto-status before submission
    const recalculateStatus = (eq: EquipmentSubmission): string => {
      // Fuel-only non-production: always "-"
      if (eq.is_production === false && eq.uses_hm === false) return '-';
      // Respect manual override (breakdown/maintenance)
      const currentStatus = eq.status;
      if (currentStatus === 'breakdown' || currentStatus === 'maintenance') return currentStatus;
      // Check for data
      const hasOperator = String(eq.operator_name || '').trim().length > 0 && String(eq.operator_name || '').trim() !== '-';
      const hasHm = parseIndonesianNumber(String(eq.hm_start ?? 0)) > 0 || parseIndonesianNumber(String(eq.hm_end ?? 0)) > 0;
      const hasKm = parseIndonesianNumber(String(eq.km_start ?? 0)) > 0 || parseIndonesianNumber(String(eq.km_end ?? 0)) > 0;
      const isPending = eq.hm_pending || eq.km_pending || eq.operator_pending;
      // Genset always operasi
      if ((eq.equipment_name || '').toLowerCase().includes('genset')) return 'operasi';
      if (hasOperator || hasHm || hasKm || isPending) return 'operasi';
      return 'standby';
    };

    // Store backup of original equipment data for admin comparison
    const backupData = Object.keys(prefilledValues).length > 0 ? prefilledValues : undefined;
    
    // If user cleared all data, add __clear_fields to each equipment entry (including status)
    const finalEquipment = shouldIncludeEquipment 
      ? (manualClearRef.current 
          ? validEquipment.map(eq => ({
              ...eq,
              status: 'standby',
              hm_pending: false,
              km_pending: false,
              fuel_pending: false,
              operator_pending: false,
              __clear_fields: ['operator_name', 'hm_start', 'hm_end', 'km_start', 'km_end', 'fuel_filled', 'status', 'hm_pending', 'km_pending', 'fuel_pending'],
            }))
          : validEquipment.map(eq => {
              const eqKey = eq.equipment_code || eq.equipment_name;
              const pv = prefilledValues[eqKey];
              const clearFields: string[] = [];
              
              if (pv && (forceRevision || isRevisionMode)) {
                // Compare each field: if previously had value but now empty → mark for clearing
                const checkClear = (fieldName: string, currentVal: any, prevVal: any) => {
                  const prevHas = prevVal !== undefined && prevVal !== null && prevVal !== 0 && String(prevVal).trim() !== '' && String(prevVal).trim() !== '-';
                  const curHas = currentVal !== undefined && currentVal !== null && currentVal !== '' && currentVal !== 0 && String(currentVal).trim() !== '' && String(currentVal).trim() !== '-';
                  if (prevHas && !curHas) {
                    clearFields.push(fieldName);
                  }
                };
                checkClear('operator_name', eq.operator_name, pv.operator_name);
                checkClear('hm_start', eq.hm_start, pv.hm_start);
                checkClear('hm_end', eq.hm_end, pv.hm_end);
                checkClear('km_start', eq.km_start, pv.km_start);
                checkClear('km_end', eq.km_end, pv.km_end);
                checkClear('fuel_filled', eq.fuel_used, pv.fuel_used);
                
                // If all work fields cleared, also clear status to standby
                const hmKmCleared = clearFields.some(f => ['operator_name', 'hm_start', 'hm_end', 'km_start', 'km_end'].includes(f));
                if (hmKmCleared) {
                  clearFields.push('status');
                  clearFields.push('hm_pending');
                  clearFields.push('km_pending');
                }
                if (clearFields.includes('fuel_filled')) {
                  clearFields.push('fuel_pending');
                }
              }
              
              return {
                ...eq,
                status: recalculateStatus(eq),
                ...(clearFields.length > 0 ? { __clear_fields: clearFields } : {}),
              };
            }))

      : [];

    const success = await submitData(
      date,
      shift,
      enrichedSubmissionData,
      finalEquipment,
      submitterName || undefined
    );
    
    // Note: backup_equipment_data update removed - anonymous users cannot UPDATE pending_submissions
    
    setIsSubmitting(false);

    if (success) {
      const wasManualClear = manualClearRef.current;
      localStorage.removeItem(`draft_${code}_${date}_${shift}`);
      
      // Only exit revision mode if NOT a manual clear (clear should stay on form for re-entry)
      if (!wasManualClear) {
        setIsRevisionMode(false);
      }
      
      // Save submitter name to history
      if (submitterName) {
        const historyKey = `submitter_history_${code}`;
        const history = JSON.parse(localStorage.getItem(historyKey) || '[]');
        if (!history.includes(submitterName)) {
          const newHistory = [submitterName, ...history].slice(0, 5);
          localStorage.setItem(historyKey, JSON.stringify(newHistory));
        }
      }
      
      // Show success toast
      toast({
        title: '✅ Data Terkirim!',
        description: wasManualClear
          ? 'Data berhasil dikosongkan. Silakan isi ulang jika diperlukan.'
          : (link?.auto_approve 
            ? 'Data berhasil terkirim dan otomatis diproses.' 
            : 'Data telah dikirim dan menunggu persetujuan admin.'),
      });
      
      // If auto-approve and data was submitted (not cleared), redirect to cards-views-only
      if (!wasManualClear && link?.auto_approve) {
        // Generate full auto_notes (equipment summary + weather + pit breakdown + pending)
        try {
          const { data: opLog } = await supabase
            .from('operation_logs')
            .select('id, auto_notes, shift, notes, mining_pit_breakdown, washing_pit_breakdown, barging_pit_breakdown')
            .eq('date', date)
            .eq('shift', shift)
            .is('deleted_at', null)
            .maybeSingle();
          if (opLog) {
            // Fetch final equipment logs
            const { data: finalEquipLogs } = await supabase
              .from('equipment_logs')
              .select('*')
              .eq('operation_log_id', opLog.id);

            // Parse weather entries from notes
            let parsedWeatherEntries: any[] = [];
            let weatherSourceStr = '';
            const notesStr = opLog.notes || '';
            const weatherMatch = notesStr.match(/\[Weather Timeline: ([^\]]+)\]/);
            if (weatherMatch?.[1]) {
              parsedWeatherEntries = parseWeatherString(weatherMatch[1], shift as 'pagi' | 'malam');
            } else if (finalWeatherEntries.length > 0) {
              parsedWeatherEntries = finalWeatherEntries;
            }

            // Get weather source from submission auto notes or existing
            const weatherAutoNotes = (enrichedSubmissionData as any).__weather_auto_notes || '';
            const weatherSourceMatch = weatherAutoNotes.match(/Sumber cuaca: (.+)/);
            if (weatherSourceMatch) {
              weatherSourceStr = weatherSourceMatch[1].split('\n')[0];
            }

            const parsePB = (raw: any) => {
              if (!raw) return [];
              try {
                const arr = Array.isArray(raw) ? raw : JSON.parse(raw);
                return arr.map((p: any) => ({ pitName: p.pitName || '', volume: p.volume || 0 }));
              } catch { return []; }
            };

            const fullAutoNotes = generateFullAutoNotes({
              equipmentLogs: (finalEquipLogs || []).map(eq => ({
                ...eq,
                operator_pending: false,
              })),
              shift: opLog.shift,
              weatherEntries: parsedWeatherEntries.length > 0 ? parsedWeatherEntries : undefined,
              weatherSource: weatherSourceStr || undefined,
              miningPitBreakdown: parsePB(opLog.mining_pit_breakdown),
              washingPitBreakdown: parsePB(opLog.washing_pit_breakdown),
              bargingPitBreakdown: parsePB(opLog.barging_pit_breakdown),
            });

            if (fullAutoNotes) {
              await supabase
                .from('operation_logs')
                .update({ auto_notes: fullAutoNotes })
                .eq('id', opLog.id);
            }
          }
        } catch (err) {
          console.warn('Failed to update auto_notes:', err);
        }
        // Small delay to let the trigger process
        const bypassKey = `bypass_card_views_${code}`;
        const bypassRaw = localStorage.getItem(bypassKey);
        const isBypassActive = (() => {
          if (!bypassRaw) return false;
          try { const p = JSON.parse(bypassRaw); return p.enabled && (Date.now() - p.timestamp < 24*60*60*1000); }
          catch { return false; }
        })();
        if (isBypassActive) {
          // Stay on submit form in bypass mode — just reload data
          setTimeout(() => {
            window.location.reload();
          }, 500);
        } else {
          setTimeout(() => {
            const params = new URLSearchParams({ date, shift });
            window.location.replace(`/submit/${code}/cards-views-only?${params.toString()}`);
          }, 800);
        }
        return;
      }
      
      // Quick refresh - reset form state immediately, trigger data refresh
      setFormData({});
      setWeatherEntries([]);
      hasPrefilledRef.current = false;
      prefilledForDateShiftRef.current = '';
      // Keep manualClearRef true if it was a clear so auto-redirect won't fire
      if (!wasManualClear) {
        manualClearRef.current = false;
      }
      setDirtyEquipmentKeys(new Set());
      setDirtyProductionFields(new Set());
      setPrefilledProductionValues({});
      if (equipmentPresets.length > 0) {
        setEquipmentData(equipmentPresets.map(initEquipmentFromPreset));
      }
      // Trigger refresh immediately instead of waiting 1.5s
      setRefreshTrigger(prev => prev + 1);
    }
  };

  // Handle revision submit
  const handleRevisionSubmit = async (e: React.FormEvent) => {
    await handleSubmit(e, true);
  };

  const handleSubmitWithRetry = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!isOnline) {
      // Show confirmation before saving offline
      const confirmed = window.confirm(
        'Tidak ada koneksi internet.\n\nData akan disimpan di perangkat dan otomatis dikirim saat koneksi tersedia.\n\nLanjutkan simpan offline?'
      );
      if (!confirmed) return;
      
      const pendingQueue = JSON.parse(localStorage.getItem('pending_submissions') || '[]');
      pendingQueue.push({
        code,
        submitterName,
        date,
        shift,
        formData,
        equipmentData,
        savedAt: new Date().toISOString(),
      });
      localStorage.setItem('pending_submissions', JSON.stringify(pendingQueue));
      setOfflinePendingCount(pendingQueue.length);
      
      toast({
        title: 'Disimpan Offline',
        description: 'Data akan otomatis dikirim saat koneksi internet tersedia. Jangan hapus cache browser.',
      });
      return;
    }
    
    // Auto-force revision when approved data already exists for this date/shift
    const shouldForceRevision = isRevisionMode || existingSubmission?.status === 'approved';
    await handleSubmit(e, shouldForceRevision);
  };

  const handleSubmitAnother = () => {
    setIsSubmitted(false);
    setFormData({});
    setExistingSubmission(null);
    
    if (equipmentPresets.length > 0) {
      setEquipmentData(equipmentPresets.map(initEquipmentFromPreset));
    } else {
      setEquipmentData([]);
    }
    // Reset prefill refs so checkExisting can re-prefill data
    hasPrefilledRef.current = false;
    prefilledForDateShiftRef.current = '';
    // Trigger checkExisting to re-run and fetch latest data
    setRefreshTrigger(prev => prev + 1);
    // Preserve current date and shift - don't reset to today
  };

  const getFieldLabel = (fieldId: string) => {
    return ALLOWED_FIELD_OPTIONS.find(f => f.id === fieldId)?.label || fieldId;
  };

  const isNumericField = (fieldId: string) => {
    return !['weather', 'notes', 'pit_location'].includes(fieldId);
  };

  // Detect linkType from allowed_fields metadata
  const linkType = useMemo(() => {
    if (!link) return 'full';
    const typeField = link.allowed_fields.find(f => f.startsWith('__link_type__'));
    if (typeField) {
      return typeField.replace('__link_type__', '') as 'production' | 'hm_km' | 'fuel' | 'full';
    }
    // Legacy detection based on allowed_fields
    const hasEquipmentHmKm = link.allowed_fields.includes('equipment_hm_km');
    const hasEquipmentFuel = link.allowed_fields.includes('equipment_fuel');
    const hasLegacyEquipment = link.allowed_fields.includes('equipment');
    const hasProductionFields = link.allowed_fields.some(f => 
      ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore'].includes(f)
    );
    
    // Legacy support: equipment = both HM/KM + BBM
    if (hasEquipmentHmKm && !hasEquipmentFuel && !hasProductionFields) return 'hm_km';
    if (hasEquipmentFuel && !hasEquipmentHmKm && !hasProductionFields) return 'fuel';
    if (hasLegacyEquipment && !hasProductionFields) return 'full'; // Legacy equipment = full data
    if (hasProductionFields && !hasEquipmentHmKm && !hasEquipmentFuel && !hasLegacyEquipment) return 'production';
    return 'full';
  }, [link]);
  
  // Helper: Check if link has any equipment field
  const hasAnyEquipmentField = useMemo(() => {
    if (!link) return false;
    return link.allowed_fields.includes('equipment') || 
           link.allowed_fields.includes('equipment_hm_km') || 
           link.allowed_fields.includes('equipment_fuel');
  }, [link]);
  
  // Determine which columns to show based on link type
  const showHmKmColumns = useMemo(() => {
    if (!link) return true;
    return link.allowed_fields.includes('equipment') || link.allowed_fields.includes('equipment_hm_km');
  }, [link]);
  
  const showFuelColumn = useMemo(() => {
    if (!link) return true;
    return link.allowed_fields.includes('equipment') || link.allowed_fields.includes('equipment_fuel');
  }, [link]);

  // Check if link has production fields
  const hasProductionFields = useMemo(() => {
    if (!link) return false;
    return ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore'].some(
      f => link.allowed_fields.includes(f)
    );
  }, [link]);

  // Get visible fields (filter out hidden fields, equipment fields, and production fields if rendered separately)
  const visibleFields = useMemo(() => {
    if (!link) return [];
    const productionFields = ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore', 'stock_ore_added'];
    return link.allowed_fields.filter(f => 
      f !== 'equipment' && 
      f !== 'equipment_hm_km' && 
      f !== 'equipment_fuel' && 
      f !== 'notes' &&
      !f.startsWith('__') &&
      // Exclude production fields if we have a dedicated production section
      (hasProductionFields ? !productionFields.includes(f) : true)
    );
  }, [link, hasProductionFields]);

  // Download handler for existing data
  const [isDownloading, setIsDownloading] = useState(false);
  
  const handleDownload = useCallback(async () => {
    if (!existingEquipmentLogs || existingEquipmentLogs.length === 0) {
      toast({
        title: 'Tidak ada data',
        description: 'Tidak ada data alat untuk didownload',
        variant: 'destructive',
      });
      return;
    }
    
    setIsDownloading(true);
    try {
      // Map linkType to PublicExportMode
      const exportMode: PublicExportMode = linkType === 'production' ? 'full' : linkType;
      
      generatePublicExcel(
        existingEquipmentLogs.map(eq => ({
          ...eq,
          uses_hm: true, // Default from existing data
          uses_km: eq.km_start != null || eq.km_end != null,
          uses_fuel: eq.fuel_filled != null,
        })),
        exportMode,
        date,
        shift,
        link?.name || 'data'
      );
      
      toast({
        title: 'Download berhasil',
        description: `File Excel berhasil didownload`,
      });
    } catch (err) {
      console.error('Download error:', err);
      toast({
        title: 'Gagal download',
        description: 'Terjadi kesalahan saat membuat file',
        variant: 'destructive',
      });
    } finally {
      setIsDownloading(false);
    }
  }, [existingEquipmentLogs, linkType, date, shift, link?.name, toast]);

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900">
        <Card className="w-full max-w-md mx-4">
          <CardContent className="flex flex-col items-center py-12">
            <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
            <p className="text-muted-foreground">Memuat form...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Error state
  if (error || !link) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900">
        <Card className="w-full max-w-md mx-4">
          <CardContent className="flex flex-col items-center py-12">
            <AlertCircle className="h-12 w-12 text-destructive mb-4" />
            <h2 className="text-xl font-semibold mb-2">Link Tidak Valid</h2>
            <p className="text-muted-foreground text-center">
              {error || 'Link tidak ditemukan atau sudah tidak aktif'}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Success state removed — auto-redirect via toast + refreshTrigger handles this now

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 py-4 px-2 sm:py-8 sm:px-4">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Connection Status */}
        <div className={cn(
          "flex items-center gap-2 px-3 py-2 rounded-lg text-sm",
          isOnline 
            ? (isAutoSubmitting ? "bg-blue-50 text-blue-700" : "bg-green-50 text-green-700") 
            : "bg-amber-50 text-amber-700"
        )}>
          {isAutoSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Mengirim data offline...</span>
            </>
          ) : isOnline ? (
            <>
              <Wifi className="h-4 w-4" />
              <span>Online</span>
            </>
          ) : (
            <>
              <WifiOff className="h-4 w-4" />
              <span>Offline - Data akan disimpan lokal</span>
            </>
          )}
          {lastSaved && (
            <span className="ml-auto text-xs opacity-70 flex items-center gap-1">
              <Save className="h-3 w-3" />
              Tersimpan {lastSaved.toLocaleTimeString('id-ID')}
            </span>
          )}
        </div>

        {/* Bypass Card View Mode Banner */}
        {(() => {
          const bypassKey = `bypass_card_views_${code}`;
          const bypassRaw = typeof window !== 'undefined' ? localStorage.getItem(bypassKey) : null;
          const isBypass = (() => {
            if (!bypassRaw) return false;
            try { const p = JSON.parse(bypassRaw); return p.enabled && (Date.now() - p.timestamp < 24*60*60*1000); }
            catch { return false; }
          })();
          if (!isBypass) return null;
          return (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50 text-amber-900 text-sm border border-amber-300">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4 w-4 shrink-0" />
                <span>Mode Edit Langsung</span>
              </div>
              <Button
                type="button"
                size="sm"
                className="text-xs shrink-0 bg-amber-500 hover:bg-amber-600 text-white"
                onClick={() => {
                  localStorage.removeItem(bypassKey);
                  const params = new URLSearchParams({ date, shift });
                  window.location.replace(`/submit/${code}/cards-views-only?${params.toString()}`);
                }}
              >
                <Eye className="h-3 w-3 mr-1" />
                Hasil Input
              </Button>
            </div>
          );
        })()}

        {offlinePendingCount > 0 && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-100 text-amber-800 text-sm border border-amber-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{offlinePendingCount} data tersimpan offline, menunggu koneksi internet...</span>
            </div>
            {isOnline && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={autoSubmitOfflineQueue}
                disabled={isAutoSubmitting}
                className="shrink-0 text-amber-800 border-amber-400 hover:bg-amber-200"
              >
                {isAutoSubmitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                <span className="ml-1">Kirim Sekarang</span>
              </Button>
            )}
          </div>
        )}

        {/* Header with Export Button */}
        <Card>
          <CardHeader className="py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="text-center flex-1">
                <CardTitle className="text-xl">{link.name}</CardTitle>
                <CardDescription>
                  Form input data Operation Log - {SHIFT_INFO[shift].label}
                </CardDescription>
              </div>
              {/* Standalone Download Button - visible when any data exists */}
              {(existingEquipmentLogs.length > 0 || existingData || pendingSubmissionData) && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowExportDialog(true)}
                        className="gap-1.5 shrink-0"
                      >
                        <Download className="h-4 w-4" />
                        <span className="hidden sm:inline">Download</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Download data sebagai Excel atau PDF</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          </CardHeader>
        </Card>

        {/* Concurrent Submissions Warning Banner */}
        {existingSubmission?.status === 'pending' && !isRevisionMode && (
          <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-blue-50 text-blue-700 text-sm border border-blue-200">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <p className="text-xs">
              Ada data pending untuk tanggal & shift ini. Jika Anda mengirim data baru, data akan digabung otomatis saat di-approve (field-level merge).
            </p>
          </div>
        )}

        {/* Existing Data Preview (Read-Only) - Redesigned with Lucide icons and better contrast */}
        {existingData && Object.keys(existingData).length > 0 && !existingSubmission && (
          <Card className="border-2 border-blue-400 bg-gradient-to-br from-blue-50 to-slate-50">
            <CardHeader className="py-3 pb-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-blue-500 rounded-lg">
                    <Info className="h-4 w-4 text-white" />
                  </div>
                  <div>
                    <CardTitle className="text-sm text-slate-800 font-semibold flex items-center gap-2">
                      Data Sebelumnya - {format(new Date(date), 'dd MMM yyyy', { locale: idLocale })} {SHIFT_INFO[shift].label}
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-600">
                      Data Anda akan digabung dengan data yang sudah ada
                    </CardDescription>
                  </div>
                </div>
                {/* Download button removed - using the one in header */}
              </div>
            </CardHeader>
            <CardContent className="pt-0 pb-3 space-y-3">
              {/* Production Section */}
              {(existingData.mining_volume !== undefined || existingData.washing_volume !== undefined || existingData.barging_volume !== undefined || existingData.stock_ore !== undefined) && (
                <div>
                  <p className="text-xs font-semibold text-slate-700 uppercase tracking-wide mb-2 flex items-center gap-1">
                    <Factory className="h-3 w-3" />
                    Produksi
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="bg-white rounded-lg p-2 text-center shadow-sm border border-slate-200">
                      <p className="text-[10px] text-slate-500 uppercase">Mining</p>
                      <p className="text-sm font-bold text-slate-800">
                        {existingData.mining_volume != null ? existingData.mining_volume.toLocaleString('id-ID') : '-'} <span className="text-[10px] font-normal text-slate-500">ton</span>
                      </p>
                    </div>
                    <div className="bg-white rounded-lg p-2 text-center shadow-sm border border-slate-200">
                      <p className="text-[10px] text-slate-500 uppercase">Washing</p>
                      <p className="text-sm font-bold text-slate-800">
                        {existingData.washing_volume != null ? existingData.washing_volume.toLocaleString('id-ID') : '-'} <span className="text-[10px] font-normal text-slate-500">ton</span>
                      </p>
                    </div>
                    <div className="bg-white rounded-lg p-2 text-center shadow-sm border border-slate-200">
                      <p className="text-[10px] text-slate-500 uppercase">Barging</p>
                      <p className="text-sm font-bold text-slate-800">
                        {existingData.barging_volume != null ? existingData.barging_volume.toLocaleString('id-ID') : '-'} <span className="text-[10px] font-normal text-slate-500">ton</span>
                      </p>
                    </div>
                    <div className="bg-white rounded-lg p-2 text-center shadow-sm border border-slate-200">
                      <p className="text-[10px] text-slate-500 uppercase">Stock</p>
                      <p className="text-sm font-bold text-slate-800">
                        {existingData.stock_ore ? existingData.stock_ore.toLocaleString('id-ID') : '-'} <span className="text-[10px] font-normal text-slate-500">ton</span>
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* BBM & Equipment Section */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* BBM */}
                {(existingData.fuel_stock_start !== undefined || existingData.fuel_stock_end !== undefined || existingData.fuel_added !== undefined) && (
                  <div className="bg-white rounded-lg p-3 shadow-sm border border-slate-200">
                    <p className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide mb-2 flex items-center gap-1">
                      <Fuel className="h-3 w-3" />
                      BBM
                    </p>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Awal:</span>
                        <span className="font-semibold text-slate-800">{existingData.fuel_stock_start?.toLocaleString('id-ID') || '0'} L</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Masuk:</span>
                        <span className="font-semibold text-green-600">+{existingData.fuel_added?.toLocaleString('id-ID') || '0'} L</span>
                      </div>
                      <div className="flex justify-between border-t pt-1 border-slate-200">
                        <span className="text-slate-600">Akhir:</span>
                        <span className="font-semibold text-slate-800">{existingData.fuel_stock_end?.toLocaleString('id-ID') || '0'} L</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Equipment */}
                {existingData.equipment_count !== undefined && existingData.equipment_count > 0 && (
                  <div className="bg-white rounded-lg p-3 shadow-sm border border-slate-200">
                    <p className="text-[10px] font-semibold text-purple-700 uppercase tracking-wide mb-2 flex items-center gap-1">
                      <Wrench className="h-3 w-3" />
                      Alat
                    </p>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Total Alat:</span>
                        <span className="font-semibold text-slate-800">{existingData.equipment_count} unit</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Sudah Diisi:</span>
                        <span className="font-semibold text-green-600">{existingData.equipment_filled_count || 0} unit</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Belum Diisi:</span>
                        <span className="font-semibold text-amber-600">
                          {existingData.equipment_count - (existingData.equipment_filled_count || 0)} unit
                        </span>
                      </div>
                      {existingData.total_hm !== undefined && existingData.total_hm > 0 && (
                        <div className="flex justify-between border-t pt-1 border-slate-200 mt-1">
                          <span className="text-slate-600">Total Jam:</span>
                          <span className="font-semibold text-primary">{existingData.total_hm.toLocaleString('id-ID', { maximumFractionDigits: 1 })} jam</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Weather if available */}
              {existingData.weather && (
                <div className="bg-white rounded-lg p-2 shadow-sm border border-slate-200 flex items-center justify-center gap-2">
                  <CloudSun className="h-4 w-4 text-blue-500" />
                  <span className="text-xs text-slate-600">Cuaca:</span>
                  <span className="text-xs font-semibold text-slate-800">{existingData.weather}</span>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Existing Submission Warning - Redesigned with Revision Option */}
        {existingSubmission && (
          <Card className={cn(
            "border-2",
            existingSubmission.status === 'approved' && "border-green-500 bg-green-50",
            existingSubmission.status === 'pending' && "border-amber-500 bg-amber-50",
            existingSubmission.status === 'rejected' && "border-red-500 bg-red-50"
          )}>
            <CardContent className="py-4">
              <div className="flex items-start gap-3">
                {existingSubmission.status === 'approved' && (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-medium text-green-800">Data Sudah Diapprove</p>
                      <p className="text-sm text-green-700">
                        Data untuk tanggal {format(new Date(date), 'dd MMMM yyyy', { locale: idLocale })} {SHIFT_INFO[shift].label} sudah disetujui admin.
                      </p>
                      <p className="text-xs text-green-600 mt-1">
                        Dikirim: {format(new Date(existingSubmission.created_at), 'dd MMM yyyy HH:mm', { locale: idLocale })}
                      </p>
                      
                      {/* Buttons removed - use bottom orange button for revision and top-right download button */}
                    </div>
                  </>
                )}
                {existingSubmission.status === 'pending' && (
                  <>
                    <Clock className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                    <div className="flex-1 space-y-3">
                      <div>
                        <p className="font-medium text-amber-800">Data Menunggu Review</p>
                        <p className="text-sm text-amber-700">
                          Data untuk tanggal {format(new Date(date), 'dd MMMM yyyy', { locale: idLocale })} {SHIFT_INFO[shift].label} sedang direview admin.
                        </p>
                        <p className="text-xs text-amber-600 mt-1">
                          Dikirim: {format(new Date(existingSubmission.created_at), 'dd MMM yyyy HH:mm', { locale: idLocale })}
                        </p>
                      </div>
                      
                      {/* Preview pending data toggle */}
                      {pendingSubmissionData && (
                        <div className="space-y-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowPendingDataPreview(!showPendingDataPreview)}
                            className="gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-100"
                          >
                            {showPendingDataPreview ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            <Eye className="h-4 w-4" />
                            {showPendingDataPreview ? 'Sembunyikan' : 'Lihat'} Data Pending
                          </Button>
                          
                          {showPendingDataPreview && (
                            <div className="bg-white rounded-lg p-3 border border-amber-200 text-xs space-y-3">
                              {/* Production data preview */}
                              {(pendingSubmissionData.data.mining_volume != null || pendingSubmissionData.data.washing_volume != null || pendingSubmissionData.data.barging_volume != null) && (
                                <div>
                                  <p className="font-semibold text-amber-800 mb-1.5 flex items-center gap-1">
                                    <Factory className="h-3 w-3" /> Data Produksi
                                  </p>
                                  <div className="grid grid-cols-3 gap-2">
                                    {pendingSubmissionData.data.mining_volume != null ? (
                                      <div className="bg-amber-50 rounded p-1.5 text-center">
                                        <p className="text-[10px] text-amber-600">Mining</p>
                                        <p className="font-bold text-amber-800">{Number(pendingSubmissionData.data.mining_volume).toLocaleString('id-ID')}</p>
                                      </div>
                                    ) : null}
                                    {pendingSubmissionData.data.washing_volume != null ? (
                                      <div className="bg-blue-50 rounded p-1.5 text-center">
                                        <p className="text-[10px] text-blue-600">Washing</p>
                                        <p className="font-bold text-blue-800">{Number(pendingSubmissionData.data.washing_volume).toLocaleString('id-ID')}</p>
                                      </div>
                                    ) : null}
                                    {pendingSubmissionData.data.barging_volume != null ? (
                                      <div className="bg-cyan-50 rounded p-1.5 text-center">
                                        <p className="text-[10px] text-cyan-600">Barging</p>
                                        <p className="font-bold text-cyan-800">{Number(pendingSubmissionData.data.barging_volume).toLocaleString('id-ID')}</p>
                                      </div>
                                    ) : null}
                                  </div>
                                  {/* Pit Breakdown Display */}
                                  {(() => {
                                    const pitSections = [
                                      { key: 'mining_pit_breakdown', label: 'Mining', color: 'amber' },
                                      { key: 'washing_pit_breakdown', label: 'Washing', color: 'blue' },
                                      { key: 'barging_pit_breakdown', label: 'Barging', color: 'cyan' },
                                    ];
                                    const hasPits = pitSections.some(s => {
                                      const bd = (pendingSubmissionData.data as any)?.[s.key];
                                      return Array.isArray(bd) && bd.length > 0;
                                    });
                                    if (!hasPits) return null;
                                    return (
                                      <div className="mt-2 space-y-1">
                                        {pitSections.map(s => {
                                          const bd = (pendingSubmissionData.data as any)?.[s.key] as any[];
                                          if (!Array.isArray(bd) || bd.length === 0) return null;
                                          return (
                                            <div key={s.key} className="text-[10px] space-y-0.5">
                                              {bd.map((pit: any, pi: number) => (
                                                <div key={pi} className="flex justify-between px-2 py-0.5 bg-muted/30 rounded">
                                                  <span className="text-foreground/80">📍 {pit.pitName || `Pit ${pi+1}`}</span>
                                                  <span className="text-foreground font-semibold">{Number(pit.volume || 0).toLocaleString('id-ID')} ton</span>
                                                </div>
                                              ))}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}

                              {/* Weather preview */}
                              {pendingSubmissionData.data.weather && (
                                <div className="flex items-center gap-2 bg-sky-50 rounded p-2">
                                  <CloudSun className="h-3.5 w-3.5 text-sky-600" />
                                  <span className="text-sky-700">Cuaca: <span className="font-semibold">{pendingSubmissionData.data.weather}</span></span>
                                </div>
                              )}

                              {/* Notes preview */}
                              {pendingSubmissionData.data.notes && (
                                <div className="bg-slate-50 rounded p-2">
                                  <p className="font-semibold text-slate-700 mb-1 flex items-center gap-1">
                                    <FileText className="h-3 w-3" /> Catatan
                                  </p>
                                  <p className="text-slate-600 whitespace-pre-line">{String(pendingSubmissionData.data.notes).replace(/\[Weather Timeline:.*?\]/g, '').trim()}</p>
                                </div>
                              )}

                              {/* Fuel stock preview */}
                              {(pendingSubmissionData.data.fuel_stock_start || pendingSubmissionData.data.fuel_stock_end || pendingSubmissionData.data.fuel_added) && (
                                <div className="bg-orange-50 rounded p-2">
                                  <p className="font-semibold text-orange-800 mb-1 flex items-center gap-1">
                                    <Fuel className="h-3 w-3" /> Stok BBM
                                  </p>
                                  <div className="grid grid-cols-3 gap-2">
                                    <div className="text-center">
                                      <p className="text-[10px] text-orange-600">Awal</p>
                                      <p className="font-bold text-orange-800">{Number(pendingSubmissionData.data.fuel_stock_start || 0).toLocaleString('id-ID')} L</p>
                                    </div>
                                    <div className="text-center">
                                      <p className="text-[10px] text-green-600">Masuk</p>
                                      <p className="font-bold text-green-700">+{Number(pendingSubmissionData.data.fuel_added || 0).toLocaleString('id-ID')} L</p>
                                    </div>
                                    <div className="text-center">
                                      <p className="text-[10px] text-orange-600">Akhir</p>
                                      <p className="font-bold text-orange-800">{Number(pendingSubmissionData.data.fuel_stock_end || 0).toLocaleString('id-ID')} L</p>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Equipment data preview - detailed table */}
                              {pendingSubmissionData.equipment_data.length > 0 && (() => {
                                const prodEquip = pendingSubmissionData.equipment_data.filter(eq => eq.is_production !== false);
                                const supportEquip = pendingSubmissionData.equipment_data.filter(eq => eq.is_production === false);
                                
                const isFuelLink = linkType === 'fuel';
                                const isTimesheetLink = linkType === 'hm_km';
                                
                                const renderEquipTable = (eqList: EquipmentSubmission[], title: string) => {
                                  if (eqList.length === 0) return null;
                                  const filledEquip = eqList.filter(eq => {
                                    if (isFuelLink) {
                                      // For fuel links, only show equipment with actual fuel data or fuel_pending
                                      return (eq.fuel_used && Number(eq.fuel_used) > 0) || eq.fuel_pending;
                                    }
                                    return eq.operator_name || eq.hm_start || eq.hm_end || eq.fuel_used ||
                                      eq.hm_pending || eq.km_pending || eq.fuel_pending;
                                  });
                                  if (filledEquip.length === 0) return null;
                                  
                                  return (
                                    <div>
                                      <p className="font-semibold text-amber-800 mb-1.5 flex items-center gap-1">
                                        <Wrench className="h-3 w-3" /> {title} ({filledEquip.length})
                                      </p>
                                      <div className="overflow-x-auto">
                                        <table className="w-full text-[11px]">
                                          <thead>
                                            <tr className="border-b border-amber-200 text-amber-700">
                                              <th className="text-left py-1 pr-2">Alat</th>
                                              {isFuelLink ? (
                                                <>
                                                  <th className="text-right py-1 pr-2">BBM (L)</th>
                                                  <th className="text-right py-1 pr-2">HM Akhir</th>
                                                  <th className="text-right py-1 pr-2">KM Akhir</th>
                                                  <th className="text-center py-1">Jam Pengisian</th>
                                                </>
                                              ) : (
                                                <>
                                                  <th className="text-left py-1 pr-2">Operator</th>
                                                  <th className="text-right py-1 pr-2">HM Akhir</th>
                                                  <th className="text-right py-1 pr-2">KM Akhir</th>
                                                  <th className="text-center py-1">Status</th>
                                                </>
                                              )}
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {filledEquip.map((eq, idx) => {
                                              const hasPending = eq.hm_pending || eq.km_pending || eq.fuel_pending;
                                              return (
                                                <tr key={idx} className={cn("border-b border-amber-100", hasPending && "bg-yellow-50")}>
                                                  <td className="py-1 pr-2 font-medium text-slate-800">
                                                    {eq.equipment_code || eq.equipment_name}
                                                    {hasPending && (
                                                      <div className="flex gap-0.5 mt-0.5">
                                                        {eq.hm_pending && <Badge variant="outline" className="text-[9px] px-1 py-0 text-yellow-700 border-yellow-400 bg-yellow-50">HM Pending</Badge>}
                                                        {eq.km_pending && <Badge variant="outline" className="text-[9px] px-1 py-0 text-yellow-700 border-yellow-400 bg-yellow-50">KM Pending</Badge>}
                                                        {eq.fuel_pending && <Badge variant="outline" className="text-[9px] px-1 py-0 text-yellow-700 border-yellow-400 bg-yellow-50">BBM Pending</Badge>}
                                                      </div>
                                                    )}
                                                  </td>
                                                  {isFuelLink ? (
                                                    <>
                                                      <td className="py-1 pr-2 text-right text-slate-800">{eq.fuel_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.fuel_used ? Number(eq.fuel_used).toLocaleString('id-ID') : '-')}</td>
                                                      <td className="py-1 pr-2 text-right text-slate-800">{eq.hm_end ? Number(eq.hm_end).toLocaleString('id-ID') : '-'}</td>
                                                      <td className="py-1 pr-2 text-right text-slate-800">{eq.km_end ? Number(eq.km_end).toLocaleString('id-ID') : '-'}</td>
                                                      <td className="py-1 text-center text-slate-800">
                                                        {eq.fuel_fill_start_time && eq.fuel_fill_end_time 
                                                          ? `${eq.fuel_fill_start_time} - ${eq.fuel_fill_end_time}`
                                                          : eq.fuel_fill_start_time ? eq.fuel_fill_start_time : '-'}
                                                      </td>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <td className="py-1 pr-2 text-slate-800">{eq.operator_name || '-'}</td>
                                                      <td className="py-1 pr-2 text-right text-slate-800">{eq.hm_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.hm_end ? Number(eq.hm_end).toLocaleString('id-ID') : '-')}</td>
                                                      <td className="py-1 pr-2 text-right text-slate-800">{eq.km_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.km_end ? Number(eq.km_end).toLocaleString('id-ID') : '-')}</td>
                                                      <td className="py-1 text-center">
                                                        <Badge variant="outline" className={cn("text-[9px] px-1.5 py-0", 
                                                          eq.status === 'operasi' && "text-green-700 border-green-300",
                                                          eq.status === 'standby' && "text-slate-500 border-slate-300",
                                                          eq.status === 'breakdown' && "text-red-600 border-red-300",
                                                        )}>
                                                          {eq.status || '-'}
                                                        </Badge>
                                                      </td>
                                                    </>
                                                  )}
                                                </tr>
                                              );
                                            })}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  );
                                };

                                return (
                                  <>
                                    {renderEquipTable(prodEquip, 'Alat Produksi')}
                                    {linkType !== 'hm_km' && renderEquipTable(supportEquip, 'Unit Pendukung')}
                                  </>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      )}
                      
                      {/* Revision action */}
                      <div className="flex items-center gap-2 pt-2 border-t border-amber-200">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setIsRevisionMode(true);
                            // Pre-fill equipment data from pending submission including pending flags
                            if (pendingSubmissionData?.equipment_data && pendingSubmissionData.equipment_data.length > 0) {
                              const restoredEquipment = equipmentPresets.map(preset => {
                                const pendingEq = pendingSubmissionData.equipment_data.find(
                                  eq => (eq.equipment_code || eq.equipment_name) === (preset.equipment_code || preset.equipment_name)
                                );
                                if (pendingEq) {
                                  return {
                                    ...initEquipmentFromPreset(preset),
                                    operator_name: pendingEq.operator_name || '',
                                    hm_start: pendingEq.hm_start,
                                    hm_end: pendingEq.hm_end,
                                    km_start: pendingEq.km_start,
                                    km_end: pendingEq.km_end,
                                    fuel_used: pendingEq.fuel_used,
                                    status: pendingEq.status || 'standby',
                                    hm_pending: pendingEq.hm_pending || false,
                                    km_pending: pendingEq.km_pending || false,
                                    fuel_pending: pendingEq.fuel_pending || false,
                                    operator_pending: pendingEq.operator_pending || false,
                                    fuel_hm_end: pendingEq.fuel_hm_end,
                                    fuel_km_end: pendingEq.fuel_km_end,
                                    fuel_fill_start_time: pendingEq.fuel_fill_start_time,
                                    fuel_fill_end_time: pendingEq.fuel_fill_end_time,
                                  };
                                }
                                return initEquipmentFromPreset(preset);
                              });
                              setEquipmentData(restoredEquipment);
                            }
                            // Pre-fill form data from pending submission
                            if (pendingSubmissionData?.data) {
                              setFormData(prev => ({ ...prev, ...pendingSubmissionData.data }));
                            }
                          }}
                          className="gap-1.5 text-amber-700 border-amber-400 hover:bg-amber-100"
                        >
                          <Edit3 className="h-4 w-4" />
                          Kirim Revisi
                        </Button>
                        <p className="text-xs text-amber-600">
                          Revisi akan menggantikan data pending sebelumnya
                        </p>
                      </div>
                    </div>
                  </>
                )}
                {existingSubmission.status === 'rejected' && (
                  <>
                    <AlertTriangle className="h-5 w-5 text-red-600 mt-0.5" />
                    <div>
                      <p className="font-medium text-red-800">Data Ditolak</p>
                      <p className="text-sm text-red-700">
                        {existingSubmission.rejection_reason || 'Data sebelumnya ditolak. Anda dapat mengirim ulang dengan data yang benar.'}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Form */}
        <form onSubmit={handleSubmitWithRetry}>
          {/* Basic Info */}
          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-base">Informasi Umum</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label htmlFor="submitter" className="text-sm">Nama Pengisi</Label>
                <Input
                  id="submitter"
                  placeholder="Nama Anda"
                  value={submitterName}
                  onChange={(e) => {
                    const newName = capitalizeWords(e.target.value);
                    setSubmitterName(newName);
                    // Persist per link code (not per date/shift) so it survives date changes
                    if (newName.trim()) {
                      localStorage.setItem(`submitter_name_${code}`, newName);
                    }
                  }}
                  list="submitter-history"
                  readOnly={isApprovedReadOnly}
                  className={cn(isApprovedReadOnly && "bg-muted cursor-not-allowed opacity-70")}
                />
                <datalist id="submitter-history">
                  {(JSON.parse(localStorage.getItem(`submitter_history_${code}`) || '[]') as string[]).map((name, i) => (
                    <option key={i} value={name} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="date" className="text-sm">Tanggal</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        id="date"
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !date && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {date 
                          ? format(new Date(date), 'dd MMMM yyyy', { locale: idLocale }) 
                          : 'Pilih tanggal'
                        }
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={date ? new Date(date) : undefined}
                      onSelect={(d) => {
                          if (d) {
                            const newDate = format(d, 'yyyy-MM-dd');
                            // Skip next auto-save to prevent overwriting drafts with empty data
                            skipAutoSaveRef.current = true;
                            // Remove old draft to prevent stale data interference
                            localStorage.removeItem(`draft_${code}_${date}_${shift}`);
                            setDate(newDate);
                            // Persist date in URL
                            setSearchParams(prev => {
                              const next = new URLSearchParams(prev);
                              next.set('date', newDate);
                              return next;
                            });
                            // FULL RESET: clear form data so checkExisting can properly reload
                            hasPrefilledRef.current = false;
                            prefilledForDateShiftRef.current = '';
                            setFormData({});
                            setWeatherEntries([]);
                            if (equipmentPresets.length > 0) {
                              setEquipmentData(equipmentPresets.map(initEquipmentFromPreset));
                            }
                            setUserHasModifiedData(false);
                            setExistingData(null);
                            setExistingEquipmentLogs([]);
                            setExistingSubmission(null);
                            setPendingSubmissionData(null);
                            setDirtyProductionFields(new Set());
                            setPrefilledProductionValues({});
                            setDirtyEquipmentKeys(new Set());
                            setPrefilledValues({});
                            setExistingPitBreakdowns({ mining: [], washing: [], barging: [] });
                            setExistingAutoNotes('');
                            setIsRevisionMode(false);
          }
        }}
        initialFocus
                        className="p-3 pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div>
                  <Label htmlFor="shift" className="text-sm">Shift</Label>
                  <Select 
                    value={shift} 
                    onValueChange={(v) => {
                      const newShift = v as 'pagi' | 'malam';
                      skipAutoSaveRef.current = true;
                      // Remove old draft to prevent stale data interference
                      localStorage.removeItem(`draft_${code}_${date}_${shift}`);
                      setShift(newShift);
                      // Persist shift in URL
                      setSearchParams(prev => {
                        const next = new URLSearchParams(prev);
                        next.set('shift', newShift);
                        return next;
                      });
                      // FULL RESET: clear form data so checkExisting can properly reload
                      hasPrefilledRef.current = false;
                      prefilledForDateShiftRef.current = '';
                      setFormData({});
                      setWeatherEntries([]);
                      if (equipmentPresets.length > 0) {
                        setEquipmentData(equipmentPresets.map(initEquipmentFromPreset));
                      }
                      setUserHasModifiedData(false);
                      setExistingData(null);
                      setExistingEquipmentLogs([]);
                      setExistingSubmission(null);
                      setPendingSubmissionData(null);
                      setDirtyProductionFields(new Set());
                      setPrefilledProductionValues({});
                      setDirtyEquipmentKeys(new Set());
                      setPrefilledValues({});
                      setExistingPitBreakdowns({ mining: [], washing: [], barging: [] });
                      setExistingAutoNotes('');
                      setIsRevisionMode(false);
                    }}
                  >
                    <SelectTrigger id="shift">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pagi">
                        {SHIFT_INFO.pagi.label}
                      </SelectItem>
                      <SelectItem value="malam">
                        {SHIFT_INFO.malam.label}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Warning banner when user has modified data and changed date/shift */}
          {userHasModifiedData && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 text-amber-800 text-sm border border-amber-300">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <p className="text-xs">
                ⚠️ Data isian Anda akan dikirim untuk <span className="font-bold">{format(new Date(date), 'dd MMMM yyyy', { locale: idLocale })} {SHIFT_INFO[shift].label}</span>. 
                Pastikan tanggal dan shift sudah benar sebelum mengirim.
              </p>
            </div>
          )}

          {/* ====== LOADING GUARD: Don't show form/card until existing check is complete ====== */}
          {isCheckingExisting ? (
            <Card className="mt-3">
              <CardContent className="py-8 flex flex-col items-center justify-center gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Memeriksa data existing...</p>
              </CardContent>
            </Card>
          ) : isApprovedReadOnly ? (
            <Card className="mt-3">
              <CardContent className="py-8 flex flex-col items-center justify-center gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-green-600" />
                <p className="text-sm text-muted-foreground">Mengalihkan ke halaman card views...</p>
              </CardContent>
            </Card>
          
          ) : (
            <>
          {/* Production Section with PitBreakdownInput - like OperationLogForm */}
          {hasProductionFields && (
            <Card className="mt-3">
              <CardHeader className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Factory className="h-4 w-4" />
                      Data Produksi
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {existingData && (existingData.mining_volume || existingData.washing_volume || existingData.barging_volume) && (
                        <span className="text-amber-600">
                          Data sebelumnya sudah terisi - nilai akan digabung/diupdate
                        </span>
                      )}
                    </CardDescription>
                  </div>
                  {dirtyProductionFields.size > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50 shrink-0"
                      onClick={() => {
                        // Restore production fields to prefilled values or empty
                        const restored: SubmissionData = { ...formData };
                        dirtyProductionFields.forEach(field => {
                          if (prefilledProductionValues[field] !== undefined) {
                            (restored as any)[field] = prefilledProductionValues[field];
                          } else {
                            delete (restored as any)[field];
                          }
                        });
                        // Also restore notes if it was prefilled
                        if (prefilledProductionValues.notes !== undefined) {
                          restored.notes = prefilledProductionValues.notes;
                        }
                        setFormData(restored);
                        setDirtyProductionFields(new Set());
                        // Restore pit breakdowns from snapshot with deep copy (forces re-render)
                        if (prefilledProductionValues._pitBreakdowns) {
                          setExistingPitBreakdowns(JSON.parse(JSON.stringify(prefilledProductionValues._pitBreakdowns)));
                        }
                        // Restore weather entries from snapshot
                        if (prefilledProductionValues._weatherEntries) {
                          setWeatherEntries(JSON.parse(JSON.stringify(prefilledProductionValues._weatherEntries)));
                        }
                        toast({ title: 'Data produksi dikembalikan', description: 'Nilai dikembalikan ke data sebelumnya' });
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Kembalikan Data
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Mining */}
                  {link?.allowed_fields.includes('mining_volume') && (
                    <PitBreakdownInput
                      label="Mining (Ton)"
                      icon={<Pickaxe className="h-4 w-4 text-amber-600" />}
                      iconColor="text-amber-600"
                      value={formData.mining_volume != null ? String(formData.mining_volume) : ''}
                      onChange={(v) => handleInputChange('mining_volume', parseIndonesianNumber(v))}
                      placeholder={existingData?.mining_volume ? existingData.mining_volume.toLocaleString('id-ID') : '0,00'}
                      category="mining"
                      allowDeleteSuggestions={false}
                      initialEntries={existingPitBreakdowns.mining}
                      onEntriesChange={(entries) => {
                        const hasMeaningfulData = entries.some(e => (e.pitName && e.pitName.trim()) || (e.volume && parseIndonesianNumber(String(e.volume)) > 0));
                        if (hasMeaningfulData) {
                          setDirtyProductionFields(prev => { const n = new Set(prev); n.add('mining_pit_breakdown'); return n; });
                        }
                        setFormData(prev => ({ ...prev, mining_pit_breakdown: entries.length > 0 ? entries : undefined }));
                      }}
                    />
                  )}
                  
                  {/* Washing */}
                  {link?.allowed_fields.includes('washing_volume') && (
                    <PitBreakdownInput
                      label="Washing (Ton)"
                      icon={<Droplets className="h-4 w-4 text-blue-600" />}
                      iconColor="text-blue-600"
                      value={formData.washing_volume != null ? String(formData.washing_volume) : ''}
                      onChange={(v) => handleInputChange('washing_volume', parseIndonesianNumber(v))}
                      placeholder={existingData?.washing_volume ? existingData.washing_volume.toLocaleString('id-ID') : '0,00'}
                      category="washing"
                      allowDeleteSuggestions={false}
                      initialEntries={existingPitBreakdowns.washing}
                      onEntriesChange={(entries) => {
                        const hasMeaningfulData = entries.some(e => (e.pitName && e.pitName.trim()) || (e.volume && parseIndonesianNumber(String(e.volume)) > 0));
                        if (hasMeaningfulData) {
                          setDirtyProductionFields(prev => { const n = new Set(prev); n.add('washing_pit_breakdown'); return n; });
                        }
                        setFormData(prev => ({ ...prev, washing_pit_breakdown: entries.length > 0 ? entries : undefined }));
                      }}
                    />
                  )}
                  
                  {/* Barging */}
                  {link?.allowed_fields.includes('barging_volume') && shift === 'malam' && (
                    <PitBreakdownInput
                      label="Barging (Ton)"
                      icon={<Ship className="h-4 w-4 text-cyan-600" />}
                      iconColor="text-cyan-600"
                      value={formData.barging_volume != null ? String(formData.barging_volume) : ''}
                      onChange={(v) => handleInputChange('barging_volume', parseIndonesianNumber(v))}
                      placeholder={existingData?.barging_volume ? existingData.barging_volume.toLocaleString('id-ID') : '0,00'}
                      category="barging"
                      allowDeleteSuggestions={false}
                      initialEntries={existingPitBreakdowns.barging}
                      onEntriesChange={(entries) => {
                        const hasMeaningfulData = entries.some(e => (e.pitName && e.pitName.trim()) || (e.volume && parseIndonesianNumber(String(e.volume)) > 0));
                        if (hasMeaningfulData) {
                          setDirtyProductionFields(prev => { const n = new Set(prev); n.add('barging_pit_breakdown'); return n; });
                        }
                        setFormData(prev => ({ ...prev, barging_pit_breakdown: entries.length > 0 ? entries : undefined }));
                      }}
                    />
                  )}
                </div>
                
                {/* Stock Ore - Auto-calculated for shift malam, hidden for shift pagi */}
                {link?.allowed_fields.includes('stock_ore') && shift === 'malam' && (
                  <div className="space-y-3">
                    <Label className="flex items-center gap-2 font-medium">
                      <Package className="h-4 w-4 text-orange-600" />
                      Stock Ore (Ton) - Otomatis
                    </Label>
                    
                    {/* Calculate stock ore automatically */}
                    {(() => {
                      const prevStock = previousDayStockData?.stockOre || 0;
                      const washingPagi = previousDayStockData?.washingPagi || 0;
                      const washingMalam = formData.washing_volume || 0;
                      const totalWashing = washingPagi + (typeof washingMalam === 'number' ? washingMalam : 0);
                      const barging = formData.barging_volume || 0;
                      const calculatedStock = prevStock + totalWashing - (typeof barging === 'number' ? barging : 0);
                      
                      return (
                        <div className="space-y-2">
                          {/* Display calculated value */}
                          <div className="bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200 rounded-lg p-4">
                            <div className="text-center">
                              <p className="text-3xl font-bold text-orange-700">
                                {calculatedStock.toLocaleString('id-ID', { maximumFractionDigits: 3 })}
                              </p>
                              <p className="text-xs text-orange-600 mt-1">ton</p>
                            </div>
                          </div>
                          
                          {/* Breakdown formula */}
                          <div className="bg-muted/50 rounded-lg p-3 text-xs space-y-1">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Stock Malam Kemarin:</span>
                              <span className="font-medium">{prevStock.toLocaleString('id-ID', { maximumFractionDigits: 3 })} ton</span>
                            </div>
                            <div className="flex justify-between text-green-600">
                              <span>+ Washing Hari Ini (Pagi + Malam):</span>
                              <span className="font-medium">+{totalWashing.toLocaleString('id-ID', { maximumFractionDigits: 3 })} ton</span>
                            </div>
                            {washingPagi > 0 && (
                              <div className="flex justify-between pl-4 text-muted-foreground">
                                <span>└ Pagi: {washingPagi.toLocaleString('id-ID', { maximumFractionDigits: 3 })} + Malam: {(typeof washingMalam === 'number' ? washingMalam : 0).toLocaleString('id-ID', { maximumFractionDigits: 3 })}</span>
                              </div>
                            )}
                            <div className="flex justify-between text-red-600">
                              <span>- Barging Hari Ini:</span>
                              <span className="font-medium">-{(typeof barging === 'number' ? barging : 0).toLocaleString('id-ID', { maximumFractionDigits: 3 })} ton</span>
                            </div>
                            <div className="flex justify-between border-t pt-1 mt-1 font-semibold">
                              <span>= Stock Ore Sekarang:</span>
                              <span className="text-orange-700">{calculatedStock.toLocaleString('id-ID', { maximumFractionDigits: 3 })} ton</span>
                            </div>
                          </div>
                          
                          {/* Hidden input to store value in formData */}
                          <input 
                            type="hidden" 
                            value={calculatedStock} 
                          />
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Show hint for shift pagi */}
                {link?.allowed_fields.includes('barging_volume') && shift === 'pagi' && (
                  <p className="text-xs text-muted-foreground bg-muted/50 p-2 rounded-md">
                    💡 Barging dan Stock Ore diisi di shift malam untuk perhitungan harian yang akurat
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Auto Notes - Read-only system notes - ONLY for production/full links */}
          {existingAutoNotes && (linkType === 'production' || linkType === 'full') && (() => {
            // Filter notes by link type - only show relevant notes
            const allNotes = existingAutoNotes.split('\n').filter(n => n.trim());
            const cleanNotes = allNotes.map(note => {
              // Remove [Auto-approved ...] and [Auto-merged ...] wrapper, keep content clean
              return note
                .replace(/^\[Auto-(?:approved|merged)\s+/i, '')
                .replace(/\]$/, '')
                .trim();
            }).filter(n => n);
            
            if (cleanNotes.length === 0) return null;
            
            return (
              <Card className="mt-3 border-muted">
                <CardHeader className="py-3">
                  <CardTitle className="text-base flex items-center gap-2 text-muted-foreground">
                    <FileText className="h-4 w-4" />
                    Catatan Sistem
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 space-y-1.5">
                  {cleanNotes.map((note, idx) => (
                    <p key={idx} className="text-sm text-muted-foreground">{note}</p>
                  ))}
                </CardContent>
              </Card>
            );
          })()}

          {visibleFields.length > 0 && (
            <Card className="mt-3">
              <CardHeader className="py-3">
                <CardTitle className="text-base">Data Operasional Lainnya</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {visibleFields.map(fieldId => {
                  // Check if this field has existing data and user is changing it
                  const existingValue = existingData?.[fieldId as keyof ExistingOperationData];
                  const currentValue = formData[fieldId as keyof SubmissionData];
                  const hasExistingValue = existingValue !== undefined && existingValue !== null && existingValue !== 0 && existingValue !== '';
                  const isChanging = hasExistingValue && currentValue !== undefined && currentValue !== null && currentValue !== '' && String(currentValue) !== String(existingValue);
                  const isAddingNew = !hasExistingValue && currentValue !== undefined && currentValue !== null && currentValue !== '' && currentValue !== 0;
                  
                  return (
                    <div key={fieldId} className="space-y-1">
                      {/* Skip label for weather since WeatherTimeline has its own title */}
                      {fieldId !== 'weather' && (
                        <Label htmlFor={fieldId} className="text-sm">{getFieldLabel(fieldId)}</Label>
                      )}
                      {fieldId === 'notes' ? (
                        <Textarea
                          id={fieldId}
                          placeholder={`Masukkan ${getFieldLabel(fieldId).toLowerCase()}`}
                          value={formData[fieldId as keyof SubmissionData] || ''}
                          onChange={(e) => handleInputChange(fieldId, e.target.value)}
                          rows={2}
                          className={cn(isChanging && "border-destructive ring-1 ring-destructive")}
                        />
                      ) : fieldId === 'weather' ? (
                        <WeatherTimeline
                          entries={weatherEntries}
                          onEntriesChange={(entries) => {
                            setWeatherEntries(entries);
                            // Update formData.weather with dominant weather for DB compatibility
                            const dominant = getDominantWeather(entries, shift);
                            handleInputChange('weather', dominant || '');
                          }}
                          shift={shift}
                          selectedDate={new Date(date)}
                        />
                      ) : isNumericField(fieldId) ? (
                        <Input
                          id={fieldId}
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0"
                          value={formData[fieldId as keyof SubmissionData] || ''}
                          onChange={(e) => handleInputChange(fieldId, parseFloat(e.target.value) || 0)}
                          className={cn(isChanging && "border-destructive ring-1 ring-destructive")}
                        />
                      ) : (
                        <Input
                          id={fieldId}
                          placeholder={`Masukkan ${getFieldLabel(fieldId).toLowerCase()}`}
                          value={formData[fieldId as keyof SubmissionData] || ''}
                          onChange={(e) => handleInputChange(fieldId, e.target.value)}
                          className={cn(isChanging && "border-destructive ring-1 ring-destructive")}
                        />
                      )}
                      {/* Warning message for changing existing values */}
                      {isChanging && (
                        <p className="text-xs text-destructive flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          Akan mengganti nilai: {typeof existingValue === 'number' ? existingValue.toLocaleString('id-ID') : existingValue} → {typeof currentValue === 'number' ? currentValue.toLocaleString('id-ID') : currentValue}
                        </p>
                      )}
                      {isAddingNew && hasExistingValue === false && (
                        <p className="text-xs text-green-600 flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Menambah data baru
                        </p>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          {/* Equipment Section - show if any equipment field is enabled */}
          {hasAnyEquipmentField && (() => {
            // Calculate unit count badge
            const totalPresets = equipmentPresets.filter(p => p.is_production !== false).length;
            const filledCount = equipmentData.filter(eq => {
              if (eq.is_production === false) return false;
              if (!eq.equipment_name.trim()) return false;
              return hasMeaningfulEquipmentEntry(eq);
            }).length;
            return (
            <div className="mt-3">
              {/* Unit count badge */}
              {totalPresets > 0 && (
                <div className="flex items-center justify-end mb-1">
                  <Badge variant="outline" className="text-[10px] px-2 py-0.5">
                    {filledCount}/{totalPresets} unit terisi
                  </Badge>
                </div>
              )}
              {isLoadingTemplates ? (
                <Card>
                  <CardContent className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    <span className="ml-2 text-sm text-muted-foreground">Memuat data alat...</span>
                  </CardContent>
                </Card>
              ) : equipmentPresets.length > 0 ? (
                <PublicEquipmentTable
                  presets={equipmentPresets}
                  equipmentData={equipmentData}
                  onDataChange={handleEquipmentDataChange}
                  showNonProductionSection={linkType !== 'hm_km'}
                  isReadOnly={false}
                  linkType={linkType}
                  // Field restrictions based on linkType and new equipment fields
                  showFuelColumn={showFuelColumn}
                  showHMColumns={showHmKmColumns}
                  showOperatorColumn={showHmKmColumns}
                  showStatusColumn={showHmKmColumns}
                  existingEquipmentLogs={existingEquipmentLogs}
                  existingTotals={existingData ? {
                    totalHM: existingData.total_hm || 0,
                    totalKM: existingData.total_km || 0,
                    totalFuel: existingData.total_fuel || 0,
                  } : undefined}
                  prefilledValues={prefilledValues}
                  dirtyEquipmentKeys={dirtyEquipmentKeys}
                   onRestoreRow={handleRestoreRow}
                   onRestoreAll={handleRestoreAll}
                   onClearAll={handleClearAll}
                   shift={shift}
                />
              ) : (
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                      Data Alat/Equipment
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Belum ada template alat. Admin perlu menambahkan template alat terlebih dahulu di menu Kelola Alat.
                    </CardDescription>
                  </CardHeader>
                </Card>
              )}
            </div>
            );
          })()}

          {/* Catatan Otomatis Section - Auto-generated notes based on equipment data */}
          {link.allowed_fields.includes('equipment') && equipmentData.length > 0 && (
            <AutoNotesSection equipmentData={equipmentData} />
          )}

          {/* Notes/Kendala Section */}
          {link.allowed_fields.includes('notes') && (
            <Card className="mt-3">
              <CardHeader className="py-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Catatan / Kendala
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  placeholder="Tulis catatan atau kendala operasional di sini..."
                  value={formData.notes || ''}
                  onChange={(e) => handleInputChange('notes', e.target.value)}
                  rows={3}
                />
              </CardContent>
            </Card>
          )}
            </>
          )}

          {/* Submit Button - with Revision Mode support */}
          {(
            <Card className="mt-3">
              <CardContent className="pt-4 pb-4">
              {/* Revision Mode indicator */}
              {isRevisionMode && (
                <div className="flex items-center justify-between gap-2 mb-3 p-2 bg-amber-100 rounded-lg">
                  <div className="flex items-center gap-2 text-amber-800 text-sm">
                    <RefreshCw className="h-4 w-4" />
                    <span>Mode Revisi - {existingSubmission?.status === 'approved' ? 'mengirim permintaan perubahan' : 'akan mengganti data pending'}</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsRevisionMode(false);
                      // Reset manual clear flag so auto-redirect to card views can fire
                      manualClearRef.current = false;
                    }}
                    className="h-6 text-xs text-amber-700 hover:text-amber-900"
                  >
                    Batal
                  </Button>
                </div>
              )}
              
              {existingSubmission?.status === 'approved' && !isRevisionMode ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <Button
                    type="button"
                    className="flex-1 min-h-[48px]"
                    size="lg"
                    disabled
                    variant="secondary"
                  >
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">Sudah Diapprove</span>
                    <span className="sm:hidden">Approved</span>
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    className="flex-1 min-h-[48px] bg-amber-500 hover:bg-amber-600 text-white"
                    onClick={() => {
                      setIsRevisionMode(true);
                      manualClearRef.current = false;
                      
                      // === Restore submitter name from approved submission ===
                      const approvedName = approvedSubmissionData?.submitted_by_name || existingSubmission?.submitted_by_name;
                      if (approvedName) {
                        setSubmitterName(approvedName);
                      }
                      
                      // === Restore production formData from approved submission data ===
                      const srcData = approvedSubmissionData?.data || {};
                      const restoredFormData: Record<string, any> = {};
                      if (srcData.mining_volume != null) restoredFormData.mining_volume = srcData.mining_volume;
                      if (srcData.washing_volume != null) restoredFormData.washing_volume = srcData.washing_volume;
                      if (srcData.barging_volume != null) restoredFormData.barging_volume = srcData.barging_volume;
                      if (srcData.stock_ore != null) restoredFormData.stock_ore = srcData.stock_ore;
                      if (srcData.stock_ore_added != null) restoredFormData.stock_ore_added = srcData.stock_ore_added;
                      if (srcData.fuel_stock_start != null) restoredFormData.fuel_stock_start = srcData.fuel_stock_start;
                      if (srcData.fuel_stock_end != null) restoredFormData.fuel_stock_end = srcData.fuel_stock_end;
                      if (srcData.fuel_added != null) restoredFormData.fuel_added = srcData.fuel_added;
                      // Strip auto_notes and weather timeline from notes so they don't appear in edit textbox
                      if (srcData.notes) {
                        const cleanNotes = String(srcData.notes)
                          .replace(/\[Weather Timeline:.*?\]/g, '')
                          .replace(/\[Auto-(?:approved|merged).*?\]/g, '')
                          .trim();
                        if (cleanNotes) restoredFormData.notes = cleanNotes;
                      }
                      if (srcData.weather) restoredFormData.weather = srcData.weather;
                      if (srcData.pit_location) restoredFormData.pit_location = srcData.pit_location;
                      // Restore pit breakdowns from approved submission
                      if (srcData.mining_pit_breakdown) restoredFormData.mining_pit_breakdown = srcData.mining_pit_breakdown;
                      if (srcData.washing_pit_breakdown) restoredFormData.washing_pit_breakdown = srcData.washing_pit_breakdown;
                      if (srcData.barging_pit_breakdown) restoredFormData.barging_pit_breakdown = srcData.barging_pit_breakdown;
                      
                      if (Object.keys(restoredFormData).length > 0) {
                        setFormData(prev => ({ ...prev, ...restoredFormData }));
                      }
                      
                      // === Restore weather entries from approved data ===
                      if (srcData.weather) {
                        const parsedW = parseWeatherString(srcData.weather, shift);
                        if (parsedW.length > 0) setWeatherEntries(parsedW);
                      }
                      
                      // === Restore pit breakdowns state ===
                      if (srcData.mining_pit_breakdown || srcData.washing_pit_breakdown || srcData.barging_pit_breakdown) {
                        const parsePB = (raw: any) => {
                          if (!raw) return [];
                          try {
                            const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
                            if (Array.isArray(data)) return data.map((item: any, idx: number) => ({
                              id: item.id || `pit-rev-${idx}`,
                              pitName: item.pitName || item.pit_name || '',
                              volume: typeof item.volume === 'number' ? item.volume.toLocaleString('id-ID', { maximumFractionDigits: 3 }) : String(item.volume || ''),
                            }));
                            return [];
                          } catch { return []; }
                        };
                        setExistingPitBreakdowns({
                          mining: parsePB(srcData.mining_pit_breakdown),
                          washing: parsePB(srcData.washing_pit_breakdown),
                          barging: parsePB(srcData.barging_pit_breakdown),
                        });
                      }
                      
                      // === Restore equipment data — prefer approved submission's equipment_data ===
                      const approvedEqData = approvedSubmissionData?.equipment_data || [];
                      const eqSource = approvedEqData.length > 0 ? approvedEqData : null;
                      
                      const restoredEquipment = equipmentPresets.map(preset => {
                        // Find from approved submission equipment_data first
                        let existingEq: any = null;
                        const presetKey = preset.equipment_code || preset.equipment_name;
                        
                        if (eqSource) {
                          existingEq = eqSource.find(
                            eq => (eq.equipment_code || eq.equipment_name) === presetKey
                          );
                        }
                        // Fallback to existingEquipmentLogs
                        if (!existingEq && existingEquipmentLogs.length > 0) {
                          existingEq = existingEquipmentLogs.find(
                            eq => (eq.equipment_code || eq.equipment_name) === presetKey
                          );
                        }
                        
                        if (existingEq) {
                          const opName = existingEq.operator_name;
                          const hasOperator = opName && String(opName).trim().length > 0;
                          const hmS = existingEq.hm_start ?? null;
                          const hmE = existingEq.hm_end ?? null;
                          const kmS = existingEq.km_start ?? null;
                          const kmE = existingEq.km_end ?? null;
                          const hasHm = (hmS != null && hmS > 0) || (hmE != null && hmE > 0);
                          const hasKm = (kmS != null && kmS > 0) || (kmE != null && kmE > 0);
                          const hasAnyData = hasOperator || hasHm || hasKm;
                          const rawStatus = existingEq.status;
                          const autoStatus = rawStatus && String(rawStatus).trim().length > 0 
                            ? rawStatus 
                            : (hasAnyData ? 'operasi' : 'standby');
                          return {
                            ...initEquipmentFromPreset(preset),
                            operator_name: opName || '',
                            hm_start: hmS ?? undefined,
                            hm_end: hmE ?? undefined,
                            km_start: kmS ?? undefined,
                            km_end: kmE ?? undefined,
                            fuel_used: existingEq.fuel_used ?? existingEq.fuel_filled ?? undefined,
                            status: autoStatus as any,
                            hm_pending: existingEq.hm_pending || false,
                            km_pending: existingEq.km_pending || false,
                            fuel_pending: existingEq.fuel_pending || false,
                            operator_pending: existingEq.operator_pending || false,
                            fuel_hm_end: existingEq.fuel_hm_end ?? undefined,
                            fuel_km_end: existingEq.fuel_km_end ?? undefined,
                            fuel_fill_start_time: existingEq.fuel_fill_start_time ?? undefined,
                            fuel_fill_end_time: existingEq.fuel_fill_end_time ?? undefined,
                          };
                        }
                        return initEquipmentFromPreset(preset);
                      });
                      setEquipmentData(restoredEquipment);
                    }}
                  >
                    <Edit3 className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">Edit Perubahan</span>
                    <span className="sm:hidden">Edit Perubahan</span>
                  </Button>
                </div>
              ) : (
                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={
                    isSubmitting || 
                    (existingSubmission?.status === 'pending' && !isRevisionMode) || 
                    isCheckingExisting
                  }
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      {isRevisionMode ? 'Mengirim Revisi...' : 'Mengirim...'}
                    </>
                  ) : isCheckingExisting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Memeriksa...
                    </>
                  ) : existingSubmission?.status === 'pending' && !isRevisionMode ? (
                    <>
                      <Clock className="h-4 w-4 mr-2" />
                      Menunggu Review
                    </>
                  ) : isRevisionMode ? (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Kirim Revisi
                    </>
                  ) : !isOnline ? (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      Simpan Offline
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      Kirim Data
                    </>
                  )}
                </Button>
              )}
              <p className="text-xs text-muted-foreground text-center mt-2">
              {existingSubmission?.status === 'approved' && !isRevisionMode
                  ? 'Klik "Edit Perubahan" untuk mengirim revisi data'
                  : existingSubmission?.status === 'pending' && !isRevisionMode
                  ? 'Klik "Kirim Revisi" pada card di atas untuk mengganti data pending'
                  : isRevisionMode
                  ? 'Revisi akan menggantikan data pending sebelumnya'
                : isOnline 
                  ? (link?.auto_approve ? 'Data akan otomatis disetujui setelah dikirim' : 'Data akan dikirim ke admin untuk di-review')
                  : 'Data akan dikirim otomatis saat ada koneksi'
                }
              </p>
            </CardContent>
          </Card>
          )}
        </form>
      </div>
      {/* Export Dialog */}
      {link && (
        <PublicExportDialog
          open={showExportDialog}
          onOpenChange={setShowExportDialog}
          linkId={link.id}
          linkName={link.name}
          linkType={linkType}
          currentDate={date}
          currentShift={shift}
          allowedFields={link.allowed_fields}
          hasEquipmentData={existingEquipmentLogs.length > 0}
          hasProductionData={!!existingData && (
            existingData.mining_volume != null ||
            existingData.washing_volume != null ||
            existingData.barging_volume != null ||
            existingData.stock_ore != null
          )}
          hideWhatsAppCopy={true}
          currentSort={cardviewSort}
        />
      )}
    </div>
  );
};

export default PublicSubmitForm;
