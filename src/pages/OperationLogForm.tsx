import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { FadeIn } from "@/components/animations";
import { ScrollNavigator } from "@/components/ScrollNavigator";
import { EquipmentLogForm } from "@/components/operation-log/EquipmentLogForm";
import { TargetInfoPanel } from "@/components/operation-log/TargetInfoPanel";
import { PitBreakdownInput } from "@/components/operation-log/PitBreakdownInput";
import { WeatherTimeline, WeatherEntry, serializeWeatherEntries, parseWeatherString, getCompatibleWeatherValue, getWeatherLabelsOrdered, WEATHER_CONFIG } from "@/components/operation-log/WeatherTimeline";
import { ExportDialog, type ExportOptions } from "@/components/operation-log/ExportDialog";
import { exportToXLSX, exportToPDF } from "@/utils/operationLogExport";
import { useAuth } from "@/hooks/useAuth";
import {
  useOperationLog,
  useCreateOperationLog,
  useUpdateOperationLog,
  useReportTitleHistory,
  useLastOperationLog,
  usePreviousShiftLog,
  useEquipmentTemplates,
  useMonthlyProductionTotals,
  useAllTargetsProductionTotals,
  useCategorySettings,
  usePreviousDayStockOre,
  useSameDayBargingCheck,
} from "@/hooks/useOperationLogs";
import { useActiveTarget, useActiveTargets, calculateTargetBreakdown, calculateDailyTargetForShift } from "@/hooks/useProductionTargets";
import {
  OperationLogFormData,
  EquipmentLogInput,
  WEATHER_OPTIONS,
  SHIFT_OPTIONS,
  VISIBILITY_OPTIONS,
  VisibilityType,
} from "@/types/operationLog";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { parseIndonesianNumber } from "@/lib/indonesianNumber";
import { detectExactDuplicates, removeExactDuplicates } from "@/lib/equipmentUtils";
import {
  ArrowLeft,
  CalendarIcon,
  Loader2,
  Save,
  Factory,
  Fuel,
  CloudSun,
  Eye,
  FileText,
  Check,
  AlertTriangle,
  Pickaxe,
  Droplets,
  Ship,
  Package,
  Plus,
  TrendingUp,
  Target,
  Settings,
  RotateCcw,
  CloudOff,
  Download,
} from "lucide-react";
import { toast } from "sonner";

const AUTO_SAVE_KEY = "operation_log_draft";
const AUTO_SAVE_DELAY = 1000; // 1 second debounce

const emptyFormData: OperationLogFormData = {
  date: new Date(),
  shift: "pagi",
  production_volume: "",
  production_target: "",
  pit_location: "",
  fuel_received: "",
  weather: "",
  weather_entries: [],
  notes: "",
  visibility: "team",
  report_title: "",
  equipments: [],
  // New production fields
  mining_volume: "",
  washing_volume: "",
  barging_volume: "",
  stock_ore: "",
  stock_ore_added: "",
  // New fuel running balance fields
  fuel_stock_start: "",
  fuel_stock_end: "",
  fuel_added: "",
  // Auto notes
  auto_notes: "",
  // Target allocations
  target_allocations: [],
  // Weather source for auto notes
  weather_source: "",
  // Pit breakdowns
  mining_pit_breakdown: [],
  washing_pit_breakdown: [],
  barging_pit_breakdown: [],
};

export default function OperationLogForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const isEdit = !!id;

  const [formData, setFormData] = useState<OperationLogFormData>(emptyFormData);
  const [showTitleSuggestions, setShowTitleSuggestions] = useState(false);
  const [hasAppliedDefaults, setHasAppliedDefaults] = useState(false);
  const [autoNotesTouched, setAutoNotesTouched] = useState(false);
  const [showDraftRecovery, setShowDraftRecovery] = useState(false);
  const [draftCheckComplete, setDraftCheckComplete] = useState(false); // Track if draft check is done
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const autoSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showFloatingButton, setShowFloatingButton] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Floating button scroll detection
  useEffect(() => {
    const handleScroll = () => {
      setShowFloatingButton(window.scrollY > 400);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const { data: existingLog, isLoading: isLoadingLog } = useOperationLog(id || "");
  const { data: titleHistory = [] } = useReportTitleHistory();
  const { data: lastLog } = useLastOperationLog();
  const { data: previousShiftLog } = usePreviousShiftLog(formData.date, formData.shift as 'pagi' | 'malam');
  const { data: equipmentTemplates = [] } = useEquipmentTemplates();
  const { data: categorySettings = [] } = useCategorySettings();
  const { data: monthlyTotals } = useMonthlyProductionTotals(formData.date);
  const { data: activeTarget } = useActiveTarget(formData.date);
  const { data: activeTargets = [] } = useActiveTargets(formData.date);
  const { data: previousDayStock } = usePreviousDayStockOre(formData.date, formData.shift as 'pagi' | 'malam');
  const { data: bargingCheck } = useSameDayBargingCheck(formData.date, formData.shift as 'pagi' | 'malam', id);
  
  // Fetch per-target production totals using actual target date ranges (not just monthly)
  const { data: allTargetLogsData } = useAllTargetsProductionTotals(
    activeTargets.map(t => ({ start_date: t.start_date, end_date: t.end_date }))
  );
  
  // Compute per-target totals from actual date ranges
  const targetRangeTotals = useMemo(() => {
    if (!allTargetLogsData || !activeTargets.length) return null;
    
    const primaryTarget = activeTargets[0];
    if (!primaryTarget) return null;
    
    const filtered = allTargetLogsData
      .filter(d => d.date >= primaryTarget.start_date && (!primaryTarget.end_date || d.date <= primaryTarget.end_date));
    
    return {
      totalMining: filtered.reduce((sum, d) => sum + (d.mining_volume || 0), 0),
      totalWashing: filtered.reduce((sum, d) => sum + (d.washing_volume || 0), 0),
      totalBarging: filtered.reduce((sum, d) => sum + (d.barging_volume || 0), 0),
    };
  }, [allTargetLogsData, activeTargets]);
  
  const createLog = useCreateOperationLog();
  const updateLog = useUpdateOperationLog();

  const isLoading = createLog.isPending || updateLog.isPending;
  
  // Calculate target breakdown if active target exists
  const targetBreakdown = useMemo(() => {
    if (!activeTarget) return null;
    return calculateTargetBreakdown(activeTarget, formData.date);
  }, [activeTarget, formData.date]);

  // Calculate total BBM used from equipment (only from equipment that uses fuel)
  const totalBBMUsed = useMemo(() => {
    return formData.equipments.reduce((sum, eq) => {
      if (eq.uses_fuel === false) return sum;
      return sum + parseIndonesianNumber(String(eq.fuel_used));
    }, 0);
  }, [formData.equipments]);

  // Running balance calculations - use parseIndonesianNumber for comma support
  const fuelStockStart = parseIndonesianNumber(formData.fuel_stock_start);
  const fuelAdded = parseIndonesianNumber(formData.fuel_added);
  const calculatedFuelEnd = fuelStockStart + fuelAdded - totalBBMUsed;

  // Stock ore calculations - use parseIndonesianNumber for comma support
  // LOGIKA BENAR: Stock Ore = Stock Ore Malam Kemarin + Total Washing Hari Ini - Barging Hari Ini
  // - Untuk shift MALAM: Total Washing = Washing Pagi + Washing Malam
  // - Mining TIDAK mempengaruhi stock ore (hanya raw material)
  const miningVolume = parseIndonesianNumber(formData.mining_volume);
  const washingVolume = parseIndonesianNumber(formData.washing_volume);
  const bargingVolume = parseIndonesianNumber(formData.barging_volume);
  const stockOreAdded = parseIndonesianNumber(formData.stock_ore_added);
  
  // Stock ore hari sebelumnya dari shift malam
  const previousStockOre = previousDayStock?.stockOre || 0;
  // Washing shift pagi hari ini (untuk shift malam)
  const washingPagiHariIni = previousDayStock?.washingPagi || 0;
  
  // Total washing untuk kalkulasi stock ore
  // - Shift PAGI: hanya washing saat ini (akan terlihat di stock ore shift malam)
  // - Shift MALAM: washing pagi + washing malam
  const totalWashingHariIni = formData.shift === 'malam' 
    ? washingPagiHariIni + washingVolume 
    : washingVolume;
  
  // Kalkulasi stock ore otomatis (hanya untuk shift MALAM karena itu hasil akhir harian)
  const calculatedStockOre = previousStockOre + totalWashingHariIni - bargingVolume + stockOreAdded;
  
  // Legacy lastStockOre for backward compatibility
  const lastStockOre = previousStockOre;

  // Filter title suggestions based on input
  const filteredTitleSuggestions = titleHistory.filter((title) =>
    title.toLowerCase().includes(formData.report_title.toLowerCase())
  );

  // Get equipment status map from previous shift log for comparison
  const previousEquipmentStatus = useMemo(() => {
    const statusMap: Record<string, { status: string; notes?: string; breakdownStartDate?: string }> = {};
    
    if (isEdit && existingLog?.equipment_logs) {
      // For edit mode, compare with original equipment status
      existingLog.equipment_logs.forEach((eq) => {
        const key = eq.equipment_code || eq.equipment_name;
        statusMap[key] = { 
          status: eq.status,
          notes: eq.notes || undefined,
        };
      });
    } else if (previousShiftLog?.equipment_logs) {
      // For new log, compare with CORRECT previous shift's equipment status
      type PrevShiftEquipment = { 
        equipment_code?: string | null; 
        equipment_name: string; 
        status?: string;
        notes?: string | null;
        breakdown_start_date?: string | null;
      };
      (previousShiftLog.equipment_logs as PrevShiftEquipment[]).forEach((eq) => {
        const key = eq.equipment_code || eq.equipment_name;
        if (eq.status) {
          statusMap[key] = { 
            status: eq.status,
            notes: eq.notes || undefined,
            breakdownStartDate: eq.breakdown_start_date || undefined,
          };
        }
      });
    }
    
    return statusMap;
  }, [isEdit, existingLog, previousShiftLog]);

  // Get status label from status value
  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      operasi: "Operasi",
      standby: "Standby",
      breakdown: "Breakdown",
      maintenance: "Maintenance",
    };
    return labels[status] || status;
  };

  // Generate auto notes based on changes (without [AUTO] prefix)
  // IMPORTANT: Only count equipment from Tabel 1 (is_production=true) for ringkasan
  const generateAutoNotes = useMemo(() => {
    const notes: string[] = [];
    
    // validEquipments = semua equipment dengan nama (termasuk produksi tanpa HM/KM)
    const validEquipments = formData.equipments.filter(eq => eq.equipment_name.trim());
    
    // productionEquipments = HANYA alat Tabel 1 (is_production=true) untuk ringkasan
    // PERBAIKAN: Tidak lagi mengecualikan berdasarkan status === '-'
    // Production equipment selalu dihitung meskipun HM/KM off
    const productionEquipments = formData.equipments.filter(eq => {
      if (!eq.equipment_name.trim()) return false;
      // Jika is_production sudah di-set, gunakan itu
      if (typeof eq.is_production === 'boolean') {
        return eq.is_production === true;
      }
      // Fallback untuk data lama: alat produksi = yang pakai HM atau KM
      return eq.uses_hm !== false || eq.uses_km === true;
    });
    
    // Total data operasional = semua equipment yang di-select
    const totalOperasional = formData.equipments.filter(eq => eq.equipment_name.trim()).length;
    
    // Count unique units by equipment_code (duplicated rows = same unit)
    const uniqueProductionCodes = new Set(
      productionEquipments.map(eq => (eq.equipment_code || eq.equipment_name).toLowerCase().trim())
    );
    const realEquipmentCount = uniqueProductionCodes.size;
    
    // === RINGKASAN STATUS dengan unique count - HANYA DARI TABEL 1 ===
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
    const standbyCount = realEquipmentCount - operasiCount - breakdownCount - maintenanceCount;
    
    const statusSummary: string[] = [];
    if (operasiCount > 0) statusSummary.push(`${operasiCount} Operasi`);
    if (standbyCount > 0) statusSummary.push(`${standbyCount} Standby`);
    if (breakdownCount > 0) statusSummary.push(`${breakdownCount} Breakdown`);
    if (maintenanceCount > 0) statusSummary.push(`${maintenanceCount} Maintenance`);
    
    if (statusSummary.length > 0 && productionEquipments.length > 0) {
      notes.push(`Ringkasan: ${realEquipmentCount} Unit Produksi (${statusSummary.join(", ")})`);
    }
    
    // Add weather summary - auto-default to "Cerah" if no entries
    const weatherEntries = formData.weather_entries.length > 0 
      ? formData.weather_entries 
      : [{
          id: "default",
          weather: "cerah",
          start_time: formData.shift === "pagi" ? "06:00" : "18:00",
          end_time: formData.shift === "pagi" ? "18:00" : "06:00",
        }];
    
    const weatherSummary: Record<string, number> = {};
    weatherEntries.forEach(entry => {
      const [startH, startM] = entry.start_time.split(":").map(Number);
      const [endH, endM] = entry.end_time.split(":").map(Number);
      let startMinutes = startH * 60 + startM;
      let endMinutes = endH * 60 + endM;
      if (formData.shift === "malam" && endMinutes < startMinutes) {
        endMinutes += 24 * 60;
      }
      const hours = (endMinutes - startMinutes) / 60;
      // SIMPLIFIED: Hanya 3 kategori cuaca (tanpa Mendung)
      const weatherLabel = entry.weather === "cerah" ? "Cerah" : 
                          entry.weather === "hujan" ? "Hujan" : "Hujan Lebat";
      weatherSummary[weatherLabel] = (weatherSummary[weatherLabel] || 0) + hours;
    });
    
    const weatherParts = Object.entries(weatherSummary)
      .filter(([_, hours]) => hours > 0)
      .map(([label, hours]) => `${label} ${hours.toFixed(1)}j`);
    
    if (weatherParts.length > 0) {
      notes.push(`Cuaca shift: ${weatherParts.join(", ")}`);
      
      // Add weather timeline detail below summary
      const timelineEntries = weatherEntries.map(entry => {
        const label = entry.weather === "cerah" ? "Cerah" : 
                      entry.weather === "hujan" ? "Hujan" : "Hujan Lebat";
        return `${label} ${entry.start_time}-${entry.end_time}`;
      });
      if (timelineEntries.length > 0) {
        notes.push(`Weather timeline: ${timelineEntries.join(", ")}`);
      }
      
      // Add warning for heavy rain
      if (weatherSummary["Hujan Lebat"] && weatherSummary["Hujan Lebat"] >= 1) {
        notes.push(`⚠️ Hujan lebat ${weatherSummary["Hujan Lebat"].toFixed(1)} jam - potensi gangguan produksi`);
      }
    }
    
    // Add weather source if available with IMPROVED precipitation details (intensity-based)
    if (formData.weather_source) {
      // Calculate total precipitation from weather entries
      const totalPrecip = formData.weather_entries.reduce((sum, entry) => {
        return sum + (entry.precipitation_mm || 0);
      }, 0);
      
      // Calculate rain hours (for intensity calculation)
      const rainHours = formData.weather_entries
        .filter(e => e.weather === 'hujan' || e.weather === 'hujan_lebat')
        .reduce((sum, e) => {
          const [startH, startM] = e.start_time.split(':').map(Number);
          const [endH, endM] = e.end_time.split(':').map(Number);
          let startMinutes = startH * 60 + startM;
          let endMinutes = endH * 60 + endM;
          if (formData.shift === 'malam' && endMinutes < startMinutes) {
            endMinutes += 24 * 60;
          }
          return sum + (endMinutes - startMinutes) / 60;
        }, 0);
      
      // Count rain periods
      const rainPeriodCount = formData.weather_entries
        .filter(e => (e.weather === 'hujan' || e.weather === 'hujan_lebat') && (e.precipitation_mm || 0) > 0)
        .length;
      
      // Calculate average intensity
      const avgIntensity = rainHours > 0 ? totalPrecip / rainHours : 0;
      const intensityLabel = avgIntensity < 1 ? 'ringan' : avgIntensity < 5 ? 'sedang' : 'deras';
      
      // Build weather source note - FORMAT with intensity classification
      let weatherSourceNote = `Sumber cuaca: ${formData.weather_source}`;
      
      // PERBAIKAN 5: Add precipitation info with intensity classification (neutral, no judgment)
      if (totalPrecip > 0) {
        // Intensity label berdasarkan standar meteorologi - netral tanpa judgment
        const shiftIntensityLabel = totalPrecip < 2 ? 'intensitas ringan' : 
                                    totalPrecip < 10 ? 'intensitas sedang' : 'intensitas tinggi';
        weatherSourceNote += `\nCurah hujan: ${totalPrecip.toFixed(1)}mm (${shiftIntensityLabel})`;
        weatherSourceNote += ` • ${rainPeriodCount} periode`;
        weatherSourceNote += ` • avg ${avgIntensity.toFixed(1)}mm/j`;
      }
      
      notes.push(weatherSourceNote);
    }
    
    // Add pit breakdown notes for Mining (only custom location names, not default "Pit X")
    // Deduplicate locations by normalizing names
    const deduplicateLocations = (parts: Array<{pitName: string, volume: string}>) => {
      const merged = new Map<string, number>();
      parts.forEach(p => {
        const name = p.pitName.trim();
        if (!name || /^Pit\s*\d+$/i.test(name)) return;
        merged.set(name, (merged.get(name) || 0) + parseIndonesianNumber(p.volume));
      });
      return merged;
    };

    if (formData.mining_pit_breakdown && formData.mining_pit_breakdown.length > 0) {
      const merged = deduplicateLocations(formData.mining_pit_breakdown);
      if (merged.size > 0) {
        const miningParts = Array.from(merged.entries()).map(([name, vol]) => `${name} (${vol.toLocaleString('id-ID')} ton)`);
        notes.push(`Lokasi mining: ${miningParts.join(", ")}`);
      }
    }
    
    // Add pit breakdown notes for Washing (deduplicated)
    if (formData.washing_pit_breakdown && formData.washing_pit_breakdown.length > 0) {
      const merged = deduplicateLocations(formData.washing_pit_breakdown);
      if (merged.size > 0) {
        const washingParts = Array.from(merged.entries()).map(([name, vol]) => `${name} (${vol.toLocaleString('id-ID')} ton)`);
        notes.push(`Lokasi washing: ${washingParts.join(", ")}`);
      }
    }
    
    // Add pit breakdown notes for Barging (deduplicated)
    if (formData.barging_pit_breakdown && formData.barging_pit_breakdown.length > 0) {
      const merged = deduplicateLocations(formData.barging_pit_breakdown);
      if (merged.size > 0) {
        const bargingParts = Array.from(merged.entries()).map(([name, vol]) => `${name} (${vol.toLocaleString('id-ID')} ton)`);
        notes.push(`Lokasi barging: ${bargingParts.join(", ")}`);
      }
    }
    
    // Stock ore change note (removed fuel-related notes)
    if (stockOreAdded > 0) {
      notes.push(`Penambahan Stock Ore: +${stockOreAdded.toLocaleString("id-ID")} ton`);
    }
    if (calculatedStockOre !== lastStockOre && !isEdit) {
      notes.push(`Stock Ore: ${lastStockOre.toLocaleString("id-ID")} → ${calculatedStockOre.toLocaleString("id-ID")} ton`);
    }
    
    // === HM/KM/OPERATOR PENDING - UNIFIED & NO DUPLICATION ===
    const pendingHMEquipment = validEquipments.filter(eq => eq.hm_pending && eq.uses_hm !== false);
    const pendingKMEquipment = validEquipments.filter(eq => eq.km_pending && eq.uses_km === true);
    const pendingOperatorEquipment = validEquipments.filter(eq => eq.operator_pending);
    
    // Equipment dengan operator tercatat tapi HM/KM belum (TIDAK termasuk yang sudah masuk pending)
    const operatorOnlyEquipment = validEquipments.filter(eq => {
      const hasOperator = String(eq.operator_name).trim().length > 0 && !eq.operator_pending;
      const needsHM = eq.uses_hm !== false && eq.hm_pending;
      const needsKM = eq.uses_km === true && eq.km_pending;
      return hasOperator && (needsHM || needsKM);
    });
    
    // Equipment dengan HM/KM pending TANPA operator tercatat (yang perlu dicatat semuanya)
    const fullyPendingEquipment = validEquipments.filter(eq => {
      const hasNoOperator = !String(eq.operator_name).trim() || eq.operator_pending;
      const needsHM = eq.uses_hm !== false && eq.hm_pending;
      const needsKM = eq.uses_km === true && eq.km_pending;
      return hasNoOperator && (needsHM || needsKM);
    });
    
    // Catatan 1: Equipment dengan operator sudah tercatat, HM/KM pending
    if (operatorOnlyEquipment.length > 0) {
      const names = operatorOnlyEquipment.map(eq => eq.equipment_code || eq.equipment_name);
      notes.push(`${names.length} unit: Operator tercatat, HM/KM belum: ${names.join(", ")}`);
    }
    
    // Catatan 2: Equipment yang fully pending (semua belum) - tanpa kata "lengkap"
    if (fullyPendingEquipment.length > 0) {
      const names = fullyPendingEquipment.map(eq => eq.equipment_code || eq.equipment_name);
      notes.push(`${names.length} unit: HM/KM & Operator belum dicatat: ${names.join(", ")}`);
    }
    
    // Catatan 3: Equipment dengan HANYA operator pending (HM/KM sudah tercatat)
    const onlyOperatorPending = validEquipments.filter(eq => {
      const hmOk = eq.uses_hm === false || !eq.hm_pending;
      const kmOk = eq.uses_km !== true || !eq.km_pending;
      return eq.operator_pending && hmOk && kmOk;
    });
    
    if (onlyOperatorPending.length > 0) {
      const names = onlyOperatorPending.map(eq => eq.equipment_code || eq.equipment_name);
      notes.push(`${names.length} unit: HM/KM tercatat, Operator belum: ${names.join(", ")}`);
    }
    
    // === HM/KM TERCATAT TAPI OPERATOR BELUM ===
    const hmOnlyEquipment = validEquipments.filter(eq => {
      const hmStart = parseIndonesianNumber(String(eq.hm_start));
      const hmEnd = parseIndonesianNumber(String(eq.hm_end));
      const kmStart = parseIndonesianNumber(String(eq.km_start));
      const kmEnd = parseIndonesianNumber(String(eq.km_end));
      
      const hasHMorKM = !eq.hm_pending && !eq.km_pending && 
        ((eq.uses_hm !== false && (hmStart > 0 || hmEnd > 0)) ||
         (eq.uses_km === true && (kmStart > 0 || kmEnd > 0)));
      const noOperator = !String(eq.operator_name).trim() && !eq.operator_pending;
      return hasHMorKM && noOperator && eq.status === 'operasi';
    });
    
    if (hmOnlyEquipment.length > 0) {
      const names = hmOnlyEquipment.map(eq => eq.equipment_code || eq.equipment_name);
      notes.push(`${names.length} unit: HM/KM tercatat, Operator belum: ${names.join(", ")}`);
    }
    
    // === PARTIAL HM/KM DATA DETECTION ===
    const partialHMEquipment = validEquipments.filter(eq => {
      if (eq.uses_hm === false || eq.hm_pending) return false;
      const hmStart = parseIndonesianNumber(String(eq.hm_start || ''));
      const hmEnd = parseIndonesianNumber(String(eq.hm_end || ''));
      return (hmStart > 0 && hmEnd === 0) || (hmEnd > 0 && hmStart === 0);
    });
    
    if (partialHMEquipment.length > 0) {
      const details = partialHMEquipment.map(eq => {
        const name = eq.equipment_code || eq.equipment_name;
        const hmStart = parseIndonesianNumber(String(eq.hm_start || ''));
        const hmEnd = parseIndonesianNumber(String(eq.hm_end || ''));
        if (hmStart > 0 && hmEnd === 0) {
          return `${name}: HM Awal tercatat (${hmStart.toLocaleString('id-ID')}), HM Akhir belum diisi`;
        }
        return `${name}: HM Akhir tercatat (${hmEnd.toLocaleString('id-ID')}), HM Awal belum diisi`;
      });
      notes.push(`Data HM tidak lengkap: ${details.join("; ")}`);
    }

    const partialKMEquipment = validEquipments.filter(eq => {
      if (eq.uses_km !== true || eq.km_pending) return false;
      const kmStart = parseIndonesianNumber(String(eq.km_start || ''));
      const kmEnd = parseIndonesianNumber(String(eq.km_end || ''));
      return (kmStart > 0 && kmEnd === 0) || (kmEnd > 0 && kmStart === 0);
    });
    
    if (partialKMEquipment.length > 0) {
      const details = partialKMEquipment.map(eq => {
        const name = eq.equipment_code || eq.equipment_name;
        const kmStart = parseIndonesianNumber(String(eq.km_start || ''));
        const kmEnd = parseIndonesianNumber(String(eq.km_end || ''));
        if (kmStart > 0 && kmEnd === 0) {
          return `${name}: KM Awal tercatat (${kmStart.toLocaleString('id-ID')}), KM Akhir belum diisi`;
        }
        return `${name}: KM Akhir tercatat (${kmEnd.toLocaleString('id-ID')}), KM Awal belum diisi`;
      });
      notes.push(`Data KM tidak lengkap: ${details.join("; ")}`);
    }

    // Detect equipment with pending fuel (BBM)
    const pendingFuelEquipment = validEquipments.filter(eq => eq.fuel_pending);
    if (pendingFuelEquipment.length > 0) {
      const pendingNames = pendingFuelEquipment.map(eq => eq.equipment_code || eq.equipment_name).join(", ");
      notes.push(`BBM belum dicatat: ${pendingNames}`);
    }
    
    // === BREAKDOWN/MAINTENANCE dengan tanggal - HANYA DARI TABEL 1 ===
    const breakdownEquipment = productionEquipments.filter(eq => eq.status === 'breakdown');
    breakdownEquipment.forEach(eq => {
      const equipName = eq.equipment_code || eq.equipment_name;
      const prevInfo = previousEquipmentStatus[equipName];
      let noteText = `🔴 ${equipName} sedang Breakdown`;
      
      // Check if there's a breakdown date from previous shift
      if (prevInfo?.breakdownStartDate) {
        try {
          const dateStr = format(new Date(prevInfo.breakdownStartDate), 'dd MMM yyyy', { locale: idLocale });
          noteText += ` (sejak ${dateStr})`;
        } catch {
          // ignore format error
        }
      }
      
      if (eq.notes && eq.notes.trim()) {
        noteText += ` - ${eq.notes.trim()}`;
      }
      notes.push(noteText);
    });
    
    const maintenanceEquipment = productionEquipments.filter(eq => eq.status === 'maintenance');
    maintenanceEquipment.forEach(eq => {
      const equipName = eq.equipment_code || eq.equipment_name;
      let noteText = `🔧 ${equipName} sedang Maintenance`;
      if (eq.notes && eq.notes.trim()) {
        noteText += ` - ${eq.notes.trim()}`;
      }
      notes.push(noteText);
    });
    
    // NOTE: Removed "Status berubah..." per equipment to reduce spam
    // Status changes are already visible in the equipment table and breakdown/maintenance are listed above
    
    return notes.join("\n");
  }, [stockOreAdded, calculatedStockOre, lastStockOre, isEdit, formData.equipments, previousEquipmentStatus, formData.weather_entries, formData.shift, formData.weather_source, formData.mining_pit_breakdown, formData.washing_pit_breakdown, formData.barging_pit_breakdown]);

  // Auto-save to localStorage (only for new entries, not edit mode)
  const saveToLocalStorage = useCallback(() => {
    if (isEdit) return; // Don't auto-save in edit mode
    
    try {
      const dataToSave = {
        ...formData,
        date: formData.date.toISOString(), // Convert Date to string for storage
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(AUTO_SAVE_KEY, JSON.stringify(dataToSave));
      setLastSaved(new Date());
    } catch (error) {
      console.error("Failed to auto-save:", error);
    }
  }, [formData, isEdit]);

  // Debounced auto-save
  useEffect(() => {
    if (isEdit) return; // Skip auto-save in edit mode
    
    // Clear existing timeout
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }
    
    // Set new timeout
    autoSaveTimeoutRef.current = setTimeout(() => {
      saveToLocalStorage();
    }, AUTO_SAVE_DELAY);
    
    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [formData, saveToLocalStorage, isEdit]);

  // Check for draft on mount
  useEffect(() => {
    if (isEdit) {
      setDraftCheckComplete(true); // No draft check needed in edit mode
      return;
    }
    
    try {
      const savedDraft = localStorage.getItem(AUTO_SAVE_KEY);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        // Check if draft is less than 24 hours old
        const savedAt = new Date(parsed.savedAt);
        const hoursSinceSave = (Date.now() - savedAt.getTime()) / (1000 * 60 * 60);
        
        if (hoursSinceSave < 24) {
          setShowDraftRecovery(true);
          // Don't mark as complete yet - wait for user decision
        } else {
          // Clear old draft
          localStorage.removeItem(AUTO_SAVE_KEY);
          setDraftCheckComplete(true);
        }
      } else {
        setDraftCheckComplete(true); // No draft found, safe to apply defaults
      }
    } catch (error) {
      console.error("Failed to check draft:", error);
      setDraftCheckComplete(true);
    }
  }, [isEdit]);

  // Recover draft function
  const recoverDraft = useCallback(() => {
    try {
      const savedDraft = localStorage.getItem(AUTO_SAVE_KEY);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        setFormData({
          ...parsed,
          date: new Date(parsed.date), // Convert string back to Date
        });
        setHasAppliedDefaults(true); // Prevent overwriting with last log defaults
        setShowDraftRecovery(false);
        setDraftCheckComplete(true); // Mark as complete after recovery
        toast.success("Draft berhasil dipulihkan!");
      }
    } catch (error) {
      console.error("Failed to recover draft:", error);
      toast.error("Gagal memulihkan draft");
      setDraftCheckComplete(true);
    }
  }, []);

  // Dismiss draft function
  const dismissDraft = useCallback(() => {
    localStorage.removeItem(AUTO_SAVE_KEY);
    setShowDraftRecovery(false);
    setDraftCheckComplete(true); // Mark as complete after dismissal
  }, []);

  // Clear draft on successful submit
  const clearDraft = useCallback(() => {
    localStorage.removeItem(AUTO_SAVE_KEY);
  }, []);

  // Apply defaults from last log for NEW entries only
  // Wait until draft check is complete to avoid overwriting recovered draft
  // NOTE: Equipment list starts EMPTY for new logs - user must manually add via template selector
  useEffect(() => {
    if (!isEdit && lastLog && !hasAppliedDefaults && draftCheckComplete) {
      setFormData((prev) => ({
        ...prev,
        shift: lastLog.shift === "pagi" ? "malam" : "pagi",
        pit_location: lastLog.pit_location || "",
        fuel_stock_start: lastLog.fuel_stock_end ? String(lastLog.fuel_stock_end) : "",
        equipments: [],
      }));
      setHasAppliedDefaults(true);
    }
  }, [lastLog, isEdit, hasAppliedDefaults, draftCheckComplete]);

  // Auto-fetch weather for new logs when date is historical (past date)
  const [weatherAutoFetched, setWeatherAutoFetched] = useState(false);
  useEffect(() => {
    if (isEdit || weatherAutoFetched || formData.weather_entries.length > 0) return;
    if (!hasAppliedDefaults || !draftCheckComplete) return;
    
    const logDate = new Date(formData.date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    logDate.setHours(0, 0, 0, 0);
    
    // Only auto-fetch for past dates (historical weather data available)
    if (logDate >= today) return;
    
    const doAutoFetch = async () => {
      try {
        const { fetchWeatherFromAPI, SITE_LOCATION } = await import('@/components/operation-log/WeatherTimeline');
        const result = await fetchWeatherFromAPI(SITE_LOCATION.lat, SITE_LOCATION.lng, logDate, formData.shift as "pagi" | "malam");
        if (result.entries.length > 0) {
          setFormData(prev => ({ ...prev, weather_entries: result.entries }));
          toast.success("Cuaca historis berhasil diambil otomatis");
        }
      } catch (err) {
        console.warn('Auto-fetch historical weather failed:', err);
      }
      setWeatherAutoFetched(true);
    };
    
    doAutoFetch();
  }, [isEdit, formData.date, formData.shift, hasAppliedDefaults, draftCheckComplete, weatherAutoFetched, formData.weather_entries.length]);

  // Auto-fill target from active target (if available and auto_fill is enabled)
  // Uses per-shift value when split_by_shift is enabled
  useEffect(() => {
    if (!isEdit && activeTarget && targetBreakdown && targetBreakdown.autoFillEnabled && !formData.production_target) {
      const targetValue = activeTarget.split_by_shift
        ? calculateDailyTargetForShift(activeTarget, formData.date, formData.shift)
        : targetBreakdown.dailyTarget;
      setFormData((prev) => ({
        ...prev,
        production_target: String(targetValue.toFixed(2)),
      }));
    }
  }, [activeTarget, targetBreakdown, isEdit, formData.production_target, formData.date, formData.shift]);

  // Auto-fill production_target when target allocation is selected
  useEffect(() => {
    const hasSelectedAllocation = formData.target_allocations.some(a => a.isSelected);
    if (hasSelectedAllocation && targetBreakdown && activeTarget) {
      const targetValue = activeTarget.split_by_shift
        ? calculateDailyTargetForShift(activeTarget, formData.date, formData.shift)
        : targetBreakdown.dailyTarget;
      setFormData((prev) => ({
        ...prev,
        production_target: String(targetValue.toFixed(2)),
      }));
    }
  }, [formData.target_allocations, targetBreakdown, activeTarget, formData.date, formData.shift]);

  // Load existing data for edit
  useEffect(() => {
    if (existingLog) {
      // Extract weather timeline from notes if exists
      let weatherTimelineFromNotes = "";
      let cleanNotes = existingLog.notes || "";
      const notesMatch = cleanNotes.match(/\[Weather Timeline: ([^\]]+)\]/);
      if (notesMatch && notesMatch[1]) {
        weatherTimelineFromNotes = notesMatch[1];
        // Remove the weather timeline tag from notes for display
        cleanNotes = cleanNotes.replace(/\n?\n?\[Weather Timeline: [^\]]+\]/, "").trim();
      }
      
      // Parse weather entries from notes (preferred) or weather column
      const weatherToParse = weatherTimelineFromNotes || existingLog.weather || "";
      const parsedWeatherEntries = parseWeatherString(
        weatherToParse, 
        existingLog.shift as "pagi" | "malam"
      );
      
      // Parse target allocations from operation_log_targets
      const loadedAllocations = existingLog.operation_log_targets?.map((ta) => ({
        targetId: ta.production_target_id,
        targetName: "", // Will be filled by TargetInfoPanel
        miningContribution: ta.mining_contribution || 0,
        washingContribution: ta.washing_contribution || 0,
        bargingContribution: ta.barging_contribution || 0,
        isSelected: true,
      })) || [];

      // PERBAIKAN 1: Reconstruct weather_source dari auto_notes yang tersimpan
      // Saat edit, weather_source harus dipulihkan agar generateAutoNotes tidak kehilangan data cuaca
      let savedWeatherSource = "";
      if (existingLog.auto_notes) {
        const sourceMatch = existingLog.auto_notes.match(/Sumber cuaca: (.+?)(?:\n|$)/);
        if (sourceMatch) {
          savedWeatherSource = sourceMatch[1].split('\n')[0].trim();
        }
      }

      setFormData({
        date: new Date(existingLog.date),
        shift: existingLog.shift,
        production_volume: String(existingLog.production_volume || ""),
        production_target: String(existingLog.production_target || ""),
        pit_location: existingLog.pit_location || "",
        fuel_received: String(existingLog.fuel_received || ""),
        weather: existingLog.weather || "",
        weather_entries: parsedWeatherEntries,
        notes: cleanNotes,
        visibility: (existingLog.visibility as VisibilityType) || "team",
        report_title: existingLog.report_title || "",
        // New fields - format numbers to Indonesian format for display (comma as decimal)
        mining_volume: existingLog.mining_volume ? existingLog.mining_volume.toLocaleString('id-ID', { maximumFractionDigits: 3 }) : "",
        washing_volume: existingLog.washing_volume ? existingLog.washing_volume.toLocaleString('id-ID', { maximumFractionDigits: 3 }) : "",
        barging_volume: existingLog.barging_volume ? existingLog.barging_volume.toLocaleString('id-ID', { maximumFractionDigits: 3 }) : "",
        stock_ore: existingLog.stock_ore ? existingLog.stock_ore.toLocaleString('id-ID', { maximumFractionDigits: 2 }) : "",
        stock_ore_added: existingLog.stock_ore_added ? existingLog.stock_ore_added.toLocaleString('id-ID', { maximumFractionDigits: 2 }) : "",
        fuel_stock_start: existingLog.fuel_stock_start ? String(existingLog.fuel_stock_start) : "",
        fuel_stock_end: existingLog.fuel_stock_end ? String(existingLog.fuel_stock_end) : "",
        fuel_added: existingLog.fuel_added ? String(existingLog.fuel_added) : "",
        auto_notes: existingLog.auto_notes || "",
        // PERBAIKAN 1: weather_source dipulihkan dari auto_notes
        weather_source: savedWeatherSource,
        equipments:
          (existingLog.equipment_logs?.map((eq) => {
            // Lookup template and category settings for current tracking config
            const template = equipmentTemplates.find(t => 
              (t.equipment_code && t.equipment_code === eq.equipment_code) || 
              t.equipment_name === eq.equipment_name
            );
            const categorySetting = template?.category ? categorySettings.find(cs => cs.category_name === template.category) : null;
            const isProduction = categorySetting?.is_production ?? template?.is_production ?? (eq.uses_hm !== false || eq.uses_km === true);
            
            // Priority: current category/template setting > saved equipment_log value
            const usesHm = template ? (template.uses_hm ?? true) : (eq.uses_hm !== false || eq.hm_start != null || eq.hm_end != null || eq.hm_pending === true);
            const usesKm = template ? (template.uses_km ?? false) : (eq.uses_km || false);
            
            return {
              equipment_name: eq.equipment_name,
              equipment_code: eq.equipment_code || "",
              hm_start: String(eq.hm_start || ""),
              hm_end: String(eq.hm_end || ""),
              fuel_used: String(eq.fuel_filled || ""),
              status: eq.status as 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-',
              operator_name: eq.operator_name || "",
              notes: eq.notes || "",
              uses_hm: usesHm,
              operating_start_time: eq.operating_start_time || "",
              operating_end_time: eq.operating_end_time || "",
              hm_pending: eq.hm_pending || false,
              uses_km: usesKm,
              km_start: String(eq.km_start || ""),
              km_end: String(eq.km_end || ""),
              km_pending: eq.km_pending || false,
              fuel_pending: eq.fuel_pending || false,
              uses_fuel: eq.uses_fuel !== false,
              vendor: eq.vendor || "",
              previous_status: eq.status as 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-',
              is_production: isProduction,
              category: template?.category || undefined,
            };
          }) || []).sort((a, b) => {
            // Sort by category sort_order, then template sort_order, then equipment code
            const catA = a.category || '';
            const catB = b.category || '';
            const catSettingA = categorySettings.find(cs => cs.category_name === catA);
            const catSettingB = categorySettings.find(cs => cs.category_name === catB);
            const catOrderA = catSettingA?.sort_order ?? 999;
            const catOrderB = catSettingB?.sort_order ?? 999;
            if (catOrderA !== catOrderB) return catOrderA - catOrderB;
            
            const templateA = equipmentTemplates.find(t => (t.equipment_code && t.equipment_code === a.equipment_code) || t.equipment_name === a.equipment_name);
            const templateB = equipmentTemplates.find(t => (t.equipment_code && t.equipment_code === b.equipment_code) || t.equipment_name === b.equipment_name);
            const sortA = templateA?.sort_order ?? 999;
            const sortB = templateB?.sort_order ?? 999;
            if (sortA !== sortB) return sortA - sortB;
            
            return (a.equipment_code || '').localeCompare(b.equipment_code || '');
          }),
        target_allocations: loadedAllocations,
        // Load pit breakdowns from database for edit persistence
        mining_pit_breakdown: existingLog.mining_pit_breakdown
          ? (existingLog.mining_pit_breakdown as Array<{pitName: string, volume: number}>)
              .map((p, i) => ({ id: String(i), pitName: p.pitName, volume: p.volume.toLocaleString('id-ID') }))
          : [],
        washing_pit_breakdown: existingLog.washing_pit_breakdown
          ? (existingLog.washing_pit_breakdown as Array<{pitName: string, volume: number}>)
              .map((p, i) => ({ id: String(i), pitName: p.pitName, volume: p.volume.toLocaleString('id-ID') }))
          : [],
        barging_pit_breakdown: existingLog.barging_pit_breakdown
          ? (existingLog.barging_pit_breakdown as Array<{pitName: string, volume: number}>)
              .map((p, i) => ({ id: String(i), pitName: p.pitName, volume: p.volume.toLocaleString('id-ID') }))
          : [],
      });
      // Allow auto_notes to regenerate based on loaded data (including weather entries)
      setAutoNotesTouched(false);
    }
  }, [existingLog]);

  // Update fuel_stock_end when calculation changes
  useEffect(() => {
    if (!isEdit || (isEdit && existingLog)) {
      setFormData((prev) => ({
        ...prev,
        fuel_stock_end: calculatedFuelEnd >= 0 ? String(calculatedFuelEnd) : String(0),
        // Only update auto_notes if user hasn't touched it yet
        ...(autoNotesTouched ? {} : { auto_notes: generateAutoNotes }),
      }));
    }
  }, [calculatedFuelEnd, generateAutoNotes, isEdit, existingLog, autoNotesTouched]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Helper: ensure each line of text ends with period AND has dash prefix
    const ensurePeriod = (text: string | null | undefined): string | null => {
      if (!text || !text.trim()) return text || null;
      return text.split('\n').map(line => {
        const trimmed = line.trim();
        if (!trimmed) return '';
        if (/[.!?)\]]$/.test(trimmed)) return trimmed;
        return trimmed + '.';
      }).join('\n');
    };

    // Use shared formatNotesWithDashes from notesUtils
    const { formatNotesWithDashes } = await import('@/lib/notesUtils');

    if (!user) return;
    
    // Prevent double-submit - check if already loading
    if (isLoading) return;

    // Check for incomplete HM/KM data (only start or only end filled)
    const incompleteEquipment = formData.equipments.filter(eq => {
      if (!eq.equipment_name.trim()) return false;
      const hmStart = eq.hm_start ? parseIndonesianNumber(String(eq.hm_start)) : 0;
      const hmEnd = eq.hm_end ? parseIndonesianNumber(String(eq.hm_end)) : 0;
      const kmStart = eq.km_start ? parseIndonesianNumber(String(eq.km_start)) : 0;
      const kmEnd = eq.km_end ? parseIndonesianNumber(String(eq.km_end)) : 0;
      
      const partialHM = eq.uses_hm !== false && !eq.hm_pending && ((hmStart > 0 && hmEnd === 0) || (hmEnd > 0 && hmStart === 0));
      const partialKM = eq.uses_km === true && !eq.km_pending && ((kmStart > 0 && kmEnd === 0) || (kmEnd > 0 && kmStart === 0));
      return partialHM || partialKM;
    });

    if (incompleteEquipment.length > 0) {
      const details = incompleteEquipment.map(eq => {
        const name = eq.equipment_code || eq.equipment_name;
        const parts: string[] = [];
        const hmStart = eq.hm_start ? parseIndonesianNumber(String(eq.hm_start)) : 0;
        const hmEnd = eq.hm_end ? parseIndonesianNumber(String(eq.hm_end)) : 0;
        if (eq.uses_hm !== false && !eq.hm_pending) {
          if (hmStart > 0 && hmEnd === 0) parts.push('HM Akhir belum diisi');
          if (hmEnd > 0 && hmStart === 0) parts.push('HM Awal belum diisi');
        }
        const kmStart = eq.km_start ? parseIndonesianNumber(String(eq.km_start)) : 0;
        const kmEnd = eq.km_end ? parseIndonesianNumber(String(eq.km_end)) : 0;
        if (eq.uses_km === true && !eq.km_pending) {
          if (kmStart > 0 && kmEnd === 0) parts.push('KM Akhir belum diisi');
          if (kmEnd > 0 && kmStart === 0) parts.push('KM Awal belum diisi');
        }
        return `${name}: ${parts.join(', ')}`;
      });
      
      const confirmMsg = `Data timesheet belum lengkap:\n${details.join('\n')}\n\nData yang tidak lengkap akan dicatat di catatan sistem.\nLanjutkan kirim data?`;
      if (!window.confirm(confirmMsg)) {
        return;
      }
    }

    // Prevent duplicate date+shift (only for new logs, not edits)
    if (!isEdit) {
      const dateStr = format(formData.date, "yyyy-MM-dd");
      const { data: existingLogs } = await supabase
        .from('operation_logs')
        .select('id')
        .eq('date', dateStr)
        .eq('shift', formData.shift)
        .is('deleted_at', null);
      
      if (existingLogs && existingLogs.length > 0) {
        toast.error(`Sudah ada laporan untuk tanggal ${format(formData.date, 'dd MMM yyyy', { locale: idLocale })} Shift ${formData.shift === 'pagi' ? 'Pagi' : 'Malam'}. Silakan edit laporan yang sudah ada.`);
        return;
      }
    }

    // Check for exact duplicates and auto-clean them before submit
    const exactDuplicates = detectExactDuplicates(formData.equipments);
    if (exactDuplicates.length > 0) {
      const cleaned = removeExactDuplicates(formData.equipments);
      const removedCount = formData.equipments.length - cleaned.length;
      
      // Update form data with cleaned equipments
      setFormData(prev => ({ ...prev, equipments: cleaned }));
      
      toast.warning(`Ditemukan ${removedCount} entry duplikat - sudah dibersihkan otomatis.`);
      
      // Use cleaned equipments for submission
      formData.equipments = cleaned;
    }

    // Auto-default weather to "Cerah" if no weather entries
    let finalWeatherEntries = formData.weather_entries;
    if (finalWeatherEntries.length === 0) {
      const defaultStart = formData.shift === "pagi" ? "06:00" : "18:00";
      const defaultEnd = formData.shift === "pagi" ? "18:00" : "06:00";
      finalWeatherEntries = [{
        id: "default-cerah",
        weather: "cerah",
        start_time: defaultStart,
        end_time: defaultEnd,
      }];
    }

    // Get compatible weather value for database CHECK constraint
    // Stores dominant weather if multiple entries, or single weather type
    const weatherValue = finalWeatherEntries.length > 0 
      ? getCompatibleWeatherValue(finalWeatherEntries, formData.shift as "pagi" | "malam")
      : (formData.weather || null);
    
    // Store weather timeline details in auto_notes if there are multiple weather entries
    const weatherTimeline = serializeWeatherEntries(finalWeatherEntries);
    const hasMultipleWeatherPeriods = finalWeatherEntries.length > 1 ||
      (weatherTimeline.includes(":") && weatherTimeline.includes("-"));
    
    // Append weather timeline to notes if there are multiple periods
    // Auto-format notes with dash prefix
    let notesWithWeather = formatNotesWithDashes(formData.notes) || "";
    if (hasMultipleWeatherPeriods && weatherTimeline) {
      notesWithWeather = notesWithWeather 
        ? `${notesWithWeather}\n\n[Weather Timeline: ${weatherTimeline}]`
        : `[Weather Timeline: ${weatherTimeline}]`;
    }

    const operationLog = {
      date: format(formData.date, "yyyy-MM-dd"),
      shift: formData.shift,
      production_volume: formData.production_volume ? parseIndonesianNumber(formData.production_volume) : null,
      production_target: formData.production_target ? parseIndonesianNumber(formData.production_target) : null,
      production_unit: "ton",
      pit_location: formData.pit_location || null,
      fuel_received: formData.fuel_received ? parseIndonesianNumber(formData.fuel_received) : null,
      fuel_unit: "liter",
      weather: weatherValue,
      notes: ensurePeriod(notesWithWeather) || null,
      visibility: formData.visibility,
      report_title: formData.report_title || null,
      created_by: user.id,
      updated_at: new Date().toISOString(),
      // New fields - use parseIndonesianNumber for comma support
      mining_volume: formData.mining_volume !== '' ? parseIndonesianNumber(formData.mining_volume) : 0,
      washing_volume: formData.washing_volume !== '' ? parseIndonesianNumber(formData.washing_volume) : 0,
      barging_volume: formData.barging_volume !== '' ? parseIndonesianNumber(formData.barging_volume) : 0,
      // Untuk shift malam, gunakan calculatedStockOre; untuk shift pagi, null (karena diisi di malam)
      stock_ore: formData.shift === 'malam' ? calculatedStockOre : null,
      stock_ore_added: formData.stock_ore_added ? parseIndonesianNumber(formData.stock_ore_added) : null,
      fuel_stock_start: formData.fuel_stock_start ? parseIndonesianNumber(formData.fuel_stock_start) : null,
      fuel_stock_end: formData.fuel_stock_end ? parseIndonesianNumber(formData.fuel_stock_end) : null,
      fuel_added: formData.fuel_added ? parseIndonesianNumber(formData.fuel_added) : null,
      auto_notes: ensurePeriod(formData.auto_notes) || null,
      // Pit breakdowns for database storage
      mining_pit_breakdown: formData.mining_pit_breakdown && formData.mining_pit_breakdown.length > 0 
        ? formData.mining_pit_breakdown.filter(p => p.pitName.trim() || parseIndonesianNumber(p.volume) > 0).map(p => ({
            pitName: p.pitName || '',
            volume: parseIndonesianNumber(p.volume)
          }))
        : null,
      washing_pit_breakdown: formData.washing_pit_breakdown && formData.washing_pit_breakdown.length > 0 
        ? formData.washing_pit_breakdown.filter(p => p.pitName.trim() || parseIndonesianNumber(p.volume) > 0).map(p => ({
            pitName: p.pitName || '',
            volume: parseIndonesianNumber(p.volume)
          }))
        : null,
      barging_pit_breakdown: formData.barging_pit_breakdown && formData.barging_pit_breakdown.length > 0 
        ? formData.barging_pit_breakdown.filter(p => p.pitName.trim() || parseIndonesianNumber(p.volume) > 0).map(p => ({
            pitName: p.pitName || '',
            volume: parseIndonesianNumber(p.volume)
          }))
        : null,
    };

    const equipmentLogs = formData.equipments
      .filter((eq) => eq.equipment_name.trim())
      .map((eq) => ({
        equipment_name: eq.equipment_name,
        equipment_code: eq.equipment_code || null,
        hm_start: eq.hm_start ? parseIndonesianNumber(String(eq.hm_start)) : null,
        hm_end: eq.hm_end ? parseIndonesianNumber(String(eq.hm_end)) : null,
        fuel_filled: eq.fuel_used ? parseIndonesianNumber(String(eq.fuel_used)) : null,
        status: eq.status,
        operator_name: eq.operator_name || null,
        notes: eq.notes || null,
        // New fields for non-HM equipment
        uses_hm: eq.uses_hm !== false, // Default to true for backward compatibility
        operating_start_time: eq.operating_start_time || null,
        operating_end_time: eq.operating_end_time || null,
        hm_pending: eq.hm_pending || false,
        // KM fields
        uses_km: eq.uses_km || false,
        km_start: eq.km_start ? parseIndonesianNumber(String(eq.km_start)) : null,
        km_end: eq.km_end ? parseIndonesianNumber(String(eq.km_end)) : null,
        km_pending: eq.km_pending || false,
        // Fuel pending flag
        fuel_pending: eq.fuel_pending || false,
        // Fuel usage flag
        uses_fuel: eq.uses_fuel !== false, // Default to true
        // Vendor info
        vendor: eq.vendor || null,
        // Production flag from template
        is_production: eq.is_production ?? null,
      }));

    // Prepare target allocations for saving
    const targetAllocations = formData.target_allocations
      .filter(a => a.isSelected && (a.miningContribution > 0 || a.washingContribution > 0 || a.bargingContribution > 0))
      .map(a => ({
        production_target_id: a.targetId,
        mining_contribution: a.miningContribution,
        washing_contribution: a.washingContribution,
        barging_contribution: a.bargingContribution,
      }));

    // Save pit location names for autocomplete (with normalization & dedup)
    const savePitLocations = async () => {
      if (!user) return;
      const { normalizePitName } = await import('@/components/operation-log/PitBreakdownInput');
      const allBreakdowns: { name: string; category: string }[] = [];
      const addBreakdowns = (entries: typeof formData.mining_pit_breakdown, cat: string) => {
        entries?.forEach(p => {
          const name = normalizePitName(p.pitName);
          if (name && !/^Pit\s*\d+$/i.test(name) && !/^Lokasi\s*\d+$/i.test(name)) {
            // Case-insensitive dedup: check if already added with different casing
            const exists = allBreakdowns.some(
              b => b.category === cat && b.name.toLowerCase() === name.toLowerCase()
            );
            if (!exists) {
              allBreakdowns.push({ name, category: cat });
            }
          }
        });
      };
      addBreakdowns(formData.mining_pit_breakdown, 'mining');
      addBreakdowns(formData.washing_pit_breakdown, 'washing');
      addBreakdowns(formData.barging_pit_breakdown, 'barging');
      
      for (const loc of allBreakdowns) {
        // Check if a case-insensitive match already exists
        const { data: existing } = await supabase
          .from('pit_locations' as any)
          .select('id, name')
          .eq('category', loc.category)
          .eq('created_by', user.id)
          .ilike('name', loc.name);
        
        if (existing && (existing as any[]).length > 0) {
          // Update existing entry's last_used_at
          await supabase.from('pit_locations' as any)
            .update({ last_used_at: new Date().toISOString(), usage_count: ((existing as any[])[0].usage_count || 1) + 1 } as any)
            .eq('id', (existing as any[])[0].id);
        } else {
          // Insert new
          await supabase.from('pit_locations' as any).insert(
            { name: loc.name, category: loc.category, created_by: user.id, usage_count: 1, last_used_at: new Date().toISOString() } as any
          );
        }
      }
    };

    if (isEdit && id) {
      updateLog.mutate(
        { id, operationLog, equipmentLogs, targetAllocations },
        { onSuccess: () => {
          savePitLocations();
          navigate("/tools/operation-log");
        }}
      );
    } else {
      createLog.mutate(
        { operationLog, equipmentLogs, targetAllocations },
        { onSuccess: () => {
          savePitLocations();
          clearDraft(); // Clear auto-saved draft on successful submit
          navigate("/tools/operation-log");
        }}
      );
    }
  };

  const updateField = <K extends keyof OperationLogFormData>(
    field: K,
    value: OperationLogFormData[K]
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  if (isEdit && isLoadingLog) {
    return (
      <Layout>
        <div className="min-h-screen pt-24 pb-16 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom max-w-4xl">
          <FadeIn>
            {/* Draft Recovery Banner */}
            {showDraftRecovery && (
              <div className="mb-4 p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <CloudOff className="h-5 w-5 text-amber-600" />
                  <div>
                    <p className="font-medium text-amber-800 dark:text-amber-200">Draft tersimpan ditemukan</p>
                    <p className="text-sm text-amber-600 dark:text-amber-400">Ada data laporan yang belum disimpan. Pulihkan?</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={dismissDraft}>
                    Buang
                  </Button>
                  <Button type="button" size="sm" onClick={recoverDraft} className="gap-1.5">
                    <RotateCcw className="h-4 w-4" />
                    Pulihkan
                  </Button>
                </div>
              </div>
            )}

            {/* Header */}
            <div className="flex items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => navigate("/tools/operation-log")}>
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div>
                  <h1 className="text-2xl md:text-3xl font-display font-bold">
                    {isEdit ? "Edit Laporan" : "Buat Laporan Baru"}
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    {isEdit ? "Perbarui data laporan operasional" : "Isi data produksi, BBM, dan HM alat"}
                  </p>
                </div>
              </div>
              {/* Header Actions */}
              <div className="flex items-center gap-2">
                {/* View button - only in edit mode */}
                {isEdit && id && (
                  <Button variant="outline" size="sm" asChild className="gap-1.5">
                    <Link to={`/tools/operation-log/${id}`}>
                      <Eye className="h-4 w-4" />
                      <span className="hidden sm:inline">Lihat</span>
                    </Link>
                  </Button>
                )}
                {/* Export button - only in edit mode */}
                {isEdit && existingLog && (
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setShowExportDialog(true)}
                    className="gap-1.5"
                  >
                    <Download className="h-4 w-4" />
                    <span className="hidden sm:inline">Export</span>
                  </Button>
                )}
                {/* Auto-save indicator */}
                {!isEdit && lastSaved && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Check className="h-3 w-3 text-green-500" />
                    <span>Tersimpan otomatis</span>
                  </div>
                )}
              </div>
            </div>

            <form 
              onSubmit={handleSubmit} 
              className="space-y-6"
              onKeyDown={(e) => {
                // Prevent form submission on Enter key from input fields
                // Only allow submission from the actual submit button
                if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'submit') {
                  e.preventDefault();
                }
              }}
            >
              {/* Report Title (Nama Laporan) */}
              <Card className="glass">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <FileText className="h-5 w-5 text-primary" />
                    Nama Laporan
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <Label htmlFor="report_title">Judul Laporan (opsional)</Label>
                    <div className="relative">
                      <Input
                        id="report_title"
                        placeholder={`cth: Laporan Produksi ${format(formData.date, "dd MMMM yyyy", { locale: idLocale })}`}
                        value={formData.report_title}
                        onChange={(e) => {
                          updateField("report_title", e.target.value);
                          setShowTitleSuggestions(true);
                        }}
                        onFocus={() => setShowTitleSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowTitleSuggestions(false), 200)}
                        autoComplete="off"
                      />
                      {/* Dropdown suggestions */}
                      {showTitleSuggestions && filteredTitleSuggestions.length > 0 && (
                        <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-lg">
                          <div className="px-3 py-2 text-xs font-medium text-muted-foreground border-b">
                            Nama laporan sebelumnya
                          </div>
                          <div className="max-h-48 overflow-y-auto">
                            {filteredTitleSuggestions.slice(0, 5).map((title, index) => (
                              <button
                                key={index}
                                type="button"
                                className="w-full px-3 py-2 text-left text-sm hover:bg-accent flex items-center gap-2"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  updateField("report_title", title);
                                  setShowTitleSuggestions(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "h-4 w-4 flex-shrink-0",
                                    formData.report_title === title ? "opacity-100" : "opacity-0"
                                  )}
                                />
                                <span className="truncate">{title}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Nama ini akan digunakan sebagai nama file saat export. Jika kosong, akan menggunakan format tanggal.
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* General Info */}
              <Card className="glass">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <CalendarIcon className="h-5 w-5 text-primary" />
                    Informasi Umum
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Date */}
                    <div className="space-y-2">
                      <Label>Tanggal *</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !formData.date && "text-muted-foreground"
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {formData.date
                              ? format(formData.date, "dd MMMM yyyy", { locale: idLocale })
                              : "Pilih tanggal"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={formData.date}
                            onSelect={(date) => date && updateField("date", date)}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>

                    {/* Shift */}
                    <div className="space-y-2">
                      <Label>Shift *</Label>
                      <Select
                        value={formData.shift}
                        onValueChange={(v) => updateField("shift", v as "pagi" | "malam")}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SHIFT_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Weather - Auto-display from entries or dropdown */}
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <CloudSun className="h-4 w-4" />
                        Cuaca Utama
                      </Label>
                      {formData.weather_entries.length > 0 ? (
                        // Auto-display from weather entries
                        <div className="p-3 bg-muted/50 rounded-lg border border-dashed border-primary/30">
                          <div className="flex items-center gap-2 flex-wrap">
                            {(() => {
                              // Get ordered labels
                              const labelsText = getWeatherLabelsOrdered(formData.weather_entries);
                              const labels = labelsText.split(", ");
                              return labels.map((label, idx) => {
                                // Find matching config
                                const configEntry = Object.entries(WEATHER_CONFIG).find(([_, cfg]) => cfg.label === label);
                                const Icon = configEntry ? configEntry[1].icon : CloudSun;
                                const color = configEntry ? configEntry[1].color : "text-muted-foreground";
                                return (
                                  <Badge key={idx} variant="secondary" className="gap-1.5 py-1">
                                    <Icon className={cn("h-3.5 w-3.5", color)} />
                                    {label}
                                  </Badge>
                                );
                              });
                            })()}
                          </div>
                          <p className="text-xs text-muted-foreground mt-2">
                            Otomatis dari "Kondisi Cuaca" di bawah
                          </p>
                        </div>
                      ) : (
                        // Dropdown if no entries
                        <>
                          <Select
                            value={formData.weather}
                            onValueChange={(v) => {
                              updateField("weather", v as OperationLogFormData["weather"]);
                              // Also set weather entries to single entry for whole shift
                              const defaultStart = formData.shift === "pagi" ? "06:00" : "18:00";
                              const defaultEnd = formData.shift === "pagi" ? "18:00" : "06:00";
                              if (v) {
                                updateField("weather_entries", [{
                                  id: "entry-0",
                                  weather: v as WeatherEntry["weather"],
                                  start_time: defaultStart,
                                  end_time: defaultEnd,
                                }]);
                              }
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Pilih cuaca" />
                            </SelectTrigger>
                            <SelectContent>
                              {WEATHER_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-muted-foreground">
                            Atau atur detail waktu cuaca di bawah
                          </p>
                        </>
                      )}
                    </div>

                    {/* Visibility */}
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <Eye className="h-4 w-4" />
                        Visibilitas
                      </Label>
                      <Select
                        value={formData.visibility}
                        onValueChange={(v) => updateField("visibility", v as VisibilityType)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {VISIBILITY_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              <span className="flex items-center gap-2">
                                <span>{opt.icon}</span>
                                <span>{opt.label}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        {VISIBILITY_OPTIONS.find(v => v.value === formData.visibility)?.description}
                      </p>
                    </div>
                  </div>

                  {/* Pit Location */}
                  <div className="space-y-2">
                    <Label htmlFor="pit_location">Lokasi / Pit</Label>
                    <Input
                      id="pit_location"
                      placeholder="cth: Pit A, Area Barat"
                      value={formData.pit_location}
                      onChange={(e) => updateField("pit_location", e.target.value)}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Weather Timeline */}
              <WeatherTimeline
                entries={formData.weather_entries}
                onEntriesChange={(entries) => {
                  updateField("weather_entries", entries);
                  // Also update main weather field with first entry
                  if (entries.length > 0) {
                    updateField("weather", entries[0].weather);
                  }
                }}
                shift={formData.shift}
                onWeatherSourceChange={(source) => updateField("weather_source", source)}
                selectedDate={formData.date}
              />

              {/* Target Info Panel - Combined with Allocation */}
              {(targetRangeTotals || monthlyTotals) && (
                <TargetInfoPanel
                  targets={activeTargets}
                  monthlyMiningTotal={targetRangeTotals?.totalMining ?? monthlyTotals?.totalMining ?? 0}
                  monthlyWashingTotal={targetRangeTotals?.totalWashing ?? monthlyTotals?.totalWashing ?? 0}
                  monthlyBargingTotal={targetRangeTotals?.totalBarging ?? monthlyTotals?.totalBarging ?? 0}
                  currentDate={formData.date}
                  currentShift={formData.shift}
                  currentMining={miningVolume}
                  currentWashing={washingVolume}
                  currentBarging={bargingVolume}
                  currentTarget={parseFloat(formData.production_target) || 0}
                  allocations={formData.target_allocations}
                  onAllocationsChange={(allocations) => updateField("target_allocations", allocations)}
                />
              )}

              {/* Production - Mining, Washing, Barging, Stock Ore */}
              <Card className="glass">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <Factory className="h-5 w-5 text-primary" />
                      Data Produksi
                    </CardTitle>
                    <Link to="/tools/operation-log/targets">
                      <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
                        <Settings className="h-4 w-4" />
                        Atur Target
                      </Button>
                    </Link>
                  </div>
                  {monthlyTotals && (
                    <CardDescription className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4" />
                      Bulan ini: Mining {monthlyTotals.totalMining.toLocaleString()} | Washing {monthlyTotals.totalWashing.toLocaleString()} | Barging {monthlyTotals.totalBarging.toLocaleString()} ton
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Production Target */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="production_target" className="flex items-center gap-2">
                        <Target className="h-4 w-4 text-primary" />
                        Target Produksi Harian (ton)
                        {activeTarget && targetBreakdown && (
                          <Badge variant="outline" className="text-xs font-normal ml-2">
                            dari {targetBreakdown.targetName}
                          </Badge>
                        )}
                      </Label>
                      <Input
                        id="production_target"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={formData.production_target}
                        onChange={(e) => updateField("production_target", e.target.value)}
                        readOnly={formData.target_allocations.some(a => a.isSelected) || (activeTarget?.split_by_shift ?? false)}
                        className={(formData.target_allocations.some(a => a.isSelected) || activeTarget?.split_by_shift) ? "bg-muted cursor-not-allowed" : ""}
                      />
                      {monthlyTotals && formData.production_target && (
                        <p className="text-xs text-muted-foreground">
                          Progress hari ini terhadap target: Mining vs {parseFloat(formData.production_target).toLocaleString()} ton
                        </p>
                      )}
                      {!activeTarget && (
                        <p className="text-xs text-muted-foreground">
                          💡 Buat target di <Link to="/tools/operation-log/targets" className="text-primary underline">halaman target</Link> untuk auto-fill
                        </p>
                      )}
                    </div>
                  </div>

                  <Separator />

                  {/* Mining, Washing, Barging, Stock Ore */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Mining with Pit Breakdown */}
                    <PitBreakdownInput
                      label="Mining (Ton)"
                      icon={<Pickaxe className="h-4 w-4 text-amber-600" />}
                      iconColor="text-amber-600"
                      value={formData.mining_volume}
                      onChange={(v) => updateField("mining_volume", v)}
                      onEntriesChange={(entries) => updateField("mining_pit_breakdown", entries)}
                      initialEntries={formData.mining_pit_breakdown || []}
                      category="mining"
                    />

                    {/* Washing with Pit Breakdown */}
                    <PitBreakdownInput
                      label="Washing (Ton)"
                      icon={<Droplets className="h-4 w-4 text-blue-600" />}
                      iconColor="text-blue-600"
                      value={formData.washing_volume}
                      onChange={(v) => updateField("washing_volume", v)}
                      onEntriesChange={(entries) => updateField("washing_pit_breakdown", entries)}
                      initialEntries={formData.washing_pit_breakdown || []}
                      category="washing"
                    />

                    {/* Barging with Pit Breakdown */}
                    <PitBreakdownInput
                      label="Barging (Ton)"
                      icon={<Ship className="h-4 w-4 text-cyan-600" />}
                      iconColor="text-cyan-600"
                      value={formData.barging_volume}
                      onChange={(v) => updateField("barging_volume", v)}
                      onEntriesChange={(entries) => updateField("barging_pit_breakdown", entries)}
                      initialEntries={formData.barging_pit_breakdown || []}
                      category="barging"
                      hint={
                        bargingCheck?.hasBargingInOtherShift && bargingVolume > 0 
                          ? <span className="text-destructive font-medium">⚠️ Sudah ada barging {bargingCheck.otherShiftBarging.toLocaleString()} ton di shift {formData.shift === 'pagi' ? 'malam' : 'pagi'}!</span>
                          : "💡 Data harian: Isi di shift malam saja"
                      }
                    />

                    {/* Stock Ore - OTOMATIS untuk shift MALAM */}
                    <div className="space-y-2">
                      <Label htmlFor="stock_ore" className="flex items-center gap-2">
                        <Package className="h-4 w-4 text-orange-600" />
                        Stock Ore (Ton)
                        {formData.shift === 'malam' && (
                          <Badge variant="secondary" className="text-xs">
                            Otomatis
                          </Badge>
                        )}
                      </Label>
                      {formData.shift === 'malam' ? (
                        <>
                          <Input
                            id="stock_ore"
                            type="text"
                            value={calculatedStockOre.toLocaleString('id-ID', { maximumFractionDigits: 2 })}
                            readOnly
                            className="bg-muted font-medium"
                          />
                          <p className="text-xs text-muted-foreground">
                            = {previousStockOre.toLocaleString()} + {totalWashingHariIni.toLocaleString()} - {bargingVolume.toLocaleString()} {stockOreAdded > 0 ? `+ ${stockOreAdded.toLocaleString()}` : ''}
                          </p>
                        </>
                      ) : (
                        <>
                          <Input
                            id="stock_ore"
                            type="text"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={formData.stock_ore}
                            onChange={(e) => updateField("stock_ore", e.target.value)}
                            disabled
                            className="bg-muted/50"
                          />
                          <p className="text-xs text-muted-foreground">
                            💡 Stock ore dihitung di shift malam
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Stock Ore Summary - Only show for night shift */}
                  {formData.shift === 'malam' && (
                    <div className="p-3 bg-primary/10 rounded-lg">
                      <div className="flex flex-col gap-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Stock Malam Kemarin:</span>
                          <span className="font-medium">{previousStockOre.toLocaleString()} ton</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">+ Washing Hari Ini (Pagi + Malam):</span>
                          <span className="font-medium text-blue-600">
                            +{totalWashingHariIni.toLocaleString()} ton
                            {washingPagiHariIni > 0 && (
                              <span className="text-xs text-muted-foreground ml-1">
                                ({washingPagiHariIni.toLocaleString()} + {washingVolume.toLocaleString()})
                              </span>
                            )}
                          </span>
                        </div>
                        {bargingVolume > 0 && (
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">- Barging:</span>
                            <span className="font-medium text-cyan-600">-{bargingVolume.toLocaleString()} ton</span>
                          </div>
                        )}
                        {stockOreAdded > 0 && (
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">+ Penambahan:</span>
                            <span className="font-medium text-green-600">+{stockOreAdded.toLocaleString()} ton</span>
                          </div>
                        )}
                        <Separator className="my-1" />
                        <div className="flex items-center justify-between">
                          <span className="font-medium">= Stock Ore Sekarang:</span>
                          <span className="font-bold text-primary text-lg">{calculatedStockOre.toLocaleString()} ton</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Legacy production_volume for backward compatibility */}
                  <div className="hidden">
                    <Input
                      type="hidden"
                      value={formData.production_volume}
                      onChange={(e) => updateField("production_volume", e.target.value)}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Target Allocation Panel - Now merged into TargetInfoPanel above */}

              {/* Legacy fuel_received for backward compatibility - hidden */}
              <input
                type="hidden"
                value={formData.fuel_received}
                onChange={(e) => updateField("fuel_received", e.target.value)}
              />
              {/* Data BBM Section REMOVED - BBM per alat tetap dicatat di Equipment section */}

              {/* Equipment Logs */}
              <EquipmentLogForm
                equipments={formData.equipments}
                onChange={(eqs) => updateField("equipments", eqs)}
                fuelReceived={fuelStockStart + fuelAdded}
              />

              {/* Auto Notes - Editable */}
              <Card className="glass border-primary/50">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <FileText className="h-5 w-5 text-primary" />
                      Catatan Sistem
                    </CardTitle>
                    {autoNotesTouched && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, auto_notes: generateAutoNotes }));
                          setAutoNotesTouched(false);
                        }}
                      >
                        Buat Ulang Catatan
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Textarea
                    placeholder="Catatan otomatis akan muncul di sini..."
                    value={formData.auto_notes}
                    onChange={(e) => {
                      updateField("auto_notes", e.target.value);
                      setAutoNotesTouched(true);
                    }}
                    rows={4}
                    className="font-mono text-sm"
                  />
                  <p className="text-xs text-muted-foreground">
                    {autoNotesTouched 
                      ? "Catatan telah diedit. Tekan 'Buat Ulang Catatan' untuk reset."
                      : "Catatan ini diperbarui otomatis berdasarkan perubahan data. Anda dapat mengedit sesuai kebutuhan."}
                  </p>
                </CardContent>
              </Card>

              {/* Notes */}
              <Card className="glass">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Catatan / Kendala</CardTitle>
                </CardHeader>
                <CardContent>
                  <Textarea
                    placeholder="Catatan tambahan, kendala operasional, atau informasi penting lainnya..."
                    value={formData.notes}
                    onChange={(e) => updateField("notes", e.target.value)}
                    rows={4}
                  />
                </CardContent>
              </Card>

              {/* Submit Button */}
              <div className="flex items-center justify-end gap-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/tools/operation-log")}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isLoading}>
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-2" />
                  )}
                  {isEdit ? "Perbarui" : "Simpan"} Laporan
                </Button>
              </div>
            </form>
          </FadeIn>
        </div>
      </div>
      
      {/* Floating scroll navigator */}
      <ScrollNavigator />

      {/* Floating Save Button */}
      {showFloatingButton && (
        <div className="fixed bottom-6 left-6 z-40">
          <Button 
            type="button"
            disabled={isLoading}
            className="shadow-lg h-12 px-4"
            onClick={() => {
              document.querySelector('form')?.requestSubmit();
            }}
          >
            {isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Save className="h-5 w-5" />
            )}
            <span className="ml-2 hidden sm:inline">{isEdit ? "Perbarui" : "Simpan"}</span>
          </Button>
        </div>
      )}

      {/* Export Dialog */}
      {showExportDialog && existingLog && (
        <ExportDialog
          open={showExportDialog}
          onOpenChange={setShowExportDialog}
          onExport={async (options: ExportOptions) => {
            setIsExporting(true);
            try {
              // Convert form data to OperationLog format for export
              const logForExport = {
                ...existingLog,
                equipment_logs: existingLog.equipment_logs || [],
              };
              
              if (options.format === 'xlsx') {
                await exportToXLSX([logForExport], options.filename, options, 'daily');
              } else {
                const title = `Laporan ${format(formData.date, 'dd MMMM yyyy', { locale: idLocale })} - Shift ${formData.shift === 'pagi' ? 'Pagi' : 'Malam'}`;
                await exportToPDF([logForExport], options.filename, title, options, 'daily');
              }
              toast.success('Export berhasil!');
              setShowExportDialog(false);
            } catch (error) {
              console.error('Export error:', error);
              toast.error('Gagal export laporan');
            } finally {
              setIsExporting(false);
            }
          }}
          defaultFilename={`Laporan-${format(formData.date, 'yyyy-MM-dd')}-${formData.shift}`}
          periodLabel={`${format(formData.date, 'dd MMMM yyyy', { locale: idLocale })} - Shift ${formData.shift === 'pagi' ? 'Pagi' : 'Malam'}`}
          periodType="daily"
          logs={existingLog ? [{ ...existingLog, equipment_logs: existingLog.equipment_logs || [] }] : []}
          isExporting={isExporting}
        />
      )}
    </Layout>
  );
}
