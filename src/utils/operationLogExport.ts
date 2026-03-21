import { OperationLog, EquipmentLog, WEATHER_OPTIONS, STATUS_OPTIONS, SHIFT_OPTIONS, isRealEquipment, isProductionEquipment } from "@/types/operationLog";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { ExportOptions } from "@/components/operation-log/ExportDialog";
import { hasFilledData, getUniqueEquipmentCount } from "@/lib/equipmentUtils";
// Constants
const LOGO_URL = "https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Logo%20SJM.webp?updatedAt=1767527912016";
const COMPANY_NAME = "PT. SILICA JAYARAYA MINERAL";
const HEADER_BG = [30, 58, 95] as [number, number, number]; // Dark blue

// Helper functions
const getWeatherLabel = (weather: string | null) => {
  return WEATHER_OPTIONS.find((w) => w.value === weather)?.label || weather || "-";
};

const getWeatherText = (weather: string | null): string => {
  if (!weather) return "-";
  
  // Check if it's a JSON array (weather timeline)
  if (weather.startsWith('[')) {
    try {
      const entries = JSON.parse(weather) as { id?: string; weather: string; start_time?: string; end_time?: string }[];
      if (entries.length === 0) return "Cerah";
      
      // Format each entry: "Hujan 12:30-13:30"
      return entries.map(e => {
        const label = WEATHER_OPTIONS.find(w => w.value === e.weather)?.label || e.weather || "";
        const cleanLabel = label.replace(/[☀️☁️🌧️⛈️]/g, "").trim();
        if (e.start_time && e.end_time) {
          return `${cleanLabel} ${e.start_time}-${e.end_time}`;
        }
        return cleanLabel;
      }).join(", ");
    } catch {
      // If JSON parsing fails, try to extract weather value from string
      const match = weather.match(/"weather"\s*:\s*"([^"]+)"/);
      if (match) {
        const label = WEATHER_OPTIONS.find(w => w.value === match[1])?.label || match[1] || "-";
        return label.replace(/[☀️☁️🌧️⛈️]/g, "").trim();
      }
      return weather;
    }
  }
  
  // Simple weather type
  const label = WEATHER_OPTIONS.find((w) => w.value === weather)?.label || weather || "-";
  return label.replace(/[☀️☁️🌧️⛈️]/g, "").trim();
};

/**
 * Compact weather format for Table B (1-line per shift)
 * Parses weather timeline from notes field and formats as:
 * - "Cerah" (if only one weather type, no rain)
 * - "C9, H2 0.2mm" (cerah 9j, hujan 2j with 0.2mm)
 * - "C8, H2 0.2mm, HL2 5mm" (mixed with mm per rain type)
 * - "C9, H2, HL1" (manual entry without mm data)
 * 
 * Commas separate each weather segment.
 * mm is attached to each rain type individually (not summed at end).
 * Manual entries (without Open-Meteo) show durations without mm.
 */
const getWeatherCompact = (log: { weather?: string | null; notes?: string | null; auto_notes?: string | null }): string => {
  const notes = log.notes || "";
  
  // Try to extract weather timeline from notes
  const timelineMatch = notes.match(/\[Weather Timeline:\s*([^\]]+)\]/);
  
  if (!timelineMatch) {
    // No timeline data - fallback to simple weather text
    return getWeatherText(log.weather || null);
  }
  
  const timelineStr = timelineMatch[1];
  const segments = timelineStr.split(",").map(s => s.trim()).filter(Boolean);
  
  // Parse segments: "cerah:06:00-10:00" or "hujan:10:00-12:00:0.2"
  const durations: Record<string, number> = {}; // weather type -> total hours
  const precipByType: Record<string, number> = {}; // weather type -> total mm
  
  for (const segment of segments) {
    // Format: type:HH:MM-HH:MM or type:HH:MM-HH:MM:precipMM
    const parts = segment.split(":");
    if (parts.length < 4) continue;
    
    const weatherType = parts[0]; // cerah, hujan, hujan_lebat
    const startHour = parseInt(parts[1]);
    const startMin = parseInt(parts[2].split("-")[0]);
    const endPart = parts[2].split("-")[1];
    const endHour = parseInt(endPart);
    const endMin = parseInt(parts[3]);
    
    // Check for precipitation value (parts[4] if exists)
    const precipValue = parts.length >= 5 ? parseFloat(parts[4]) : 0;
    if (!isNaN(precipValue) && precipValue > 0) {
      precipByType[weatherType] = (precipByType[weatherType] || 0) + precipValue;
    }
    
    // Calculate duration in hours
    let startTotalMin = startHour * 60 + startMin;
    let endTotalMin = endHour * 60 + endMin;
    if (endTotalMin <= startTotalMin) {
      endTotalMin += 24 * 60;
    }
    
    const durationHours = (endTotalMin - startTotalMin) / 60;
    durations[weatherType] = (durations[weatherType] || 0) + durationHours;
  }
  
  const weatherTypes = Object.keys(durations);
  
  // If only one weather type and it's cerah, show "Cerah" with hour count
  if (weatherTypes.length === 1 && weatherTypes[0] === "cerah") {
    const hours = Math.round(durations["cerah"]);
    return `Cerah ${hours}j`;
  }
  
  // Build compact string with commas
  const compactParts: string[] = [];
  const abbrevMap: Record<string, string> = {
    "cerah": "C",
    "hujan": "H",
    "hujan_lebat": "HL",
  };
  
  // Order: Cerah first, then Hujan, then Hujan Lebat
  const order = ["cerah", "hujan", "hujan_lebat"];
  for (const type of order) {
    if (durations[type] && durations[type] > 0) {
      const abbrev = abbrevMap[type] || type;
      const hours = Math.round(durations[type]);
      let part = `${abbrev}${hours}`;
      
      // Attach mm to rain types individually
      const mm = precipByType[type] || 0;
      if (mm > 0) {
        part += ` ${mm.toFixed(1).replace(/\.0$/, '')}mm`;
      }
      
      compactParts.push(part);
    }
  }
  
  if (!compactParts.length) {
    return getWeatherText(log.weather || null);
  }
  
  return compactParts.join(", ");
};

/**
 * Calculate total precipitation mm from all logs
 */
const getTotalPrecipitation = (logs: { notes?: string | null; auto_notes?: string | null }[]): number => {
  let total = 0;
  for (const log of logs) {
    const notes = log.notes || "";
    const timelineMatch = notes.match(/\[Weather Timeline:\s*([^\]]+)\]/);
    
    if (timelineMatch) {
      const segments = timelineMatch[1].split(",").map(s => s.trim()).filter(Boolean);
      for (const segment of segments) {
        const parts = segment.split(":");
        if (parts.length >= 5) {
          const precipValue = parseFloat(parts[4]);
          if (!isNaN(precipValue) && precipValue > 0) {
            total += precipValue;
          }
        }
      }
    } else {
      // Fallback: extract from auto_notes
      const autoNotes = log.auto_notes || "";
      const mmMatch = autoNotes.match(/Curah hujan:\s*([\d.,]+)mm/);
      if (mmMatch) {
        const val = parseFloat(mmMatch[1].replace(",", "."));
        if (!isNaN(val)) total += val;
      }
    }
  }
  return total;
};

const getStatusLabel = (status: string) => {
  return STATUS_OPTIONS.find((s) => s.value === status)?.label || status;
};

const getShiftText = (shift: string) => {
  return shift === "pagi" ? "Pagi" : "Malam";
};

/**
 * jsPDF default fonts only support Latin-1. This sanitizes user-entered text
 * (notes, titles, etc.) to avoid broken output like "&E&X&C...".
 */
const sanitizePdfText = (text: string): string => {
  return (text || "")
    // normalize whitespace
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u00A0\t]/g, " ")
    // smart quotes / dashes
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    // remove emoji + symbols outside Latin-1
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, "")
    .replace(/[\u0100-\uFFFF]/g, "")
    // collapse multiple spaces
    .replace(/\s{2,}/g, " ")
    .trim();
};

// Normalize notes by removing [AUTO] prefix from old data
const normalizeNotes = (text: string | null | undefined): string => {
  if (!text) return "";
  const cleaned = text
    .split("\n")
    .map((line) => line.replace(/^\[AUTO\]\s*/i, ""))
    .join("\n")
    .trim();
  return sanitizePdfText(cleaned);
};

// Format notes as bullet list for PDF, removing emojis and [AUTO] prefix
const formatNotesAsBullets = (text: string): string => {
  if (!text) return "";
  return text
    .split("\n")
    .map(line => line.replace(/^\[AUTO\]\s*/i, "").trim())
    .filter(Boolean)
    .map(line => {
      // Remove leading emojis and existing bullets/hyphens for consistency
      let cleanLine = line
        .replace(/^[\u{1F300}-\u{1F9FF}⚠️⏳🔧🔴]+\s*/gu, "")
        .replace(/^[-•]\s*/, "") // Remove leading hyphen or bullet
        .trim();
      return `• ${sanitizePdfText(cleanLine)}`;
    })
    .join("\n");
};

// Calculate duration from time strings (for non-HM equipment)
const calcTimeDuration = (start: string | null | undefined, end: string | null | undefined): number => {
  if (!start || !end) return 0;
  const [startH, startM] = start.split(":").map(Number);
  const [endH, endM] = end.split(":").map(Number);
  let startMin = startH * 60 + (startM || 0);
  let endMin = endH * 60 + (endM || 0);
  if (endMin < startMin) endMin += 24 * 60; // overnight
  return (endMin - startMin) / 60;
};

// Sort equipment by category: DT (Dump Truck) > EXC (Excavator) > GD (Grader) > Support units
// SMART SORTING: Equipment sorted by category sort_order from DB, then equipment sort_order
type EquipmentWithDate = EquipmentLog & { date: string; shift: string };

// Category sort order cache - populated from equipment_category_settings
let _cachedCategorySortOrder: Record<string, number> | null = null;

export const setCategorySortOrderCache = (settings: { category_name: string; sort_order: number }[]) => {
  _cachedCategorySortOrder = {};
  settings.forEach(s => {
    _cachedCategorySortOrder![s.category_name] = s.sort_order;
  });
};

const sortEquipmentByCategory = (equipment: EquipmentWithDate[]): EquipmentWithDate[] => {
  // Fallback hardcoded order if no DB cache
  const fallbackCategoryOrder: Record<string, number> = {
    'DT': 1, 'EXC': 2, 'GD': 3, 'BD': 4,
    'CPT': 10, 'MG': 11, 'TC': 12, 'WP': 13, 'WL': 14,
    'MBL': 20, 'MTR': 21, 'SPD': 22,
  };
  
  const getCategoryFromCode = (code: string | null): string => {
    if (!code) return '';
    const match = code.match(/^([A-Za-z]+)/);
    return match ? match[1].toUpperCase() : '';
  };
  
  const equipmentHasFilledData = (eq: EquipmentWithDate): boolean => {
    const hmStart = eq.hm_start ?? 0;
    const hmEnd = eq.hm_end ?? 0;
    const kmStart = eq.km_start ?? 0;
    const kmEnd = eq.km_end ?? 0;
    const fuelUsed = eq.fuel_filled ?? 0;
    const hasHM = eq.uses_hm !== false && (hmStart > 0 || hmEnd > 0 || eq.hm_pending);
    const hasKM = eq.uses_km === true && (kmStart > 0 || kmEnd > 0 || eq.km_pending);
    const hasOperator = (eq.operator_name || '').trim().length > 0;
    const hasFuel = fuelUsed > 0 || eq.fuel_pending;
    return hasHM || hasKM || hasOperator || hasFuel;
  };
  
  return [...equipment].sort((a, b) => {
    // First, sort by date and shift
    const dateCompare = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (dateCompare !== 0) return dateCompare;
    
    const shiftCompare = a.shift === 'pagi' ? -1 : b.shift === 'pagi' ? 1 : 0;
    if (shiftCompare !== 0) return shiftCompare;
    
    // SMART SORT: Equipment with filled data at top, empty at bottom
    const aFilled = equipmentHasFilledData(a);
    const bFilled = equipmentHasFilledData(b);
    if (aFilled !== bFilled) return aFilled ? -1 : 1;
    
    // Use cached DB sort order if available (from equipment_category_settings)
    if (_cachedCategorySortOrder && (a as any).vendor !== undefined) {
      // Try to match by vendor/category name - but we don't have category on EquipmentLog
      // So we fall through to code-based sorting
    }
    
    // Sort by category code prefix
    const catA = getCategoryFromCode(a.equipment_code);
    const catB = getCategoryFromCode(b.equipment_code);
    
    const orderA = fallbackCategoryOrder[catA] || 99;
    const orderB = fallbackCategoryOrder[catB] || 99;
    
    if (orderA !== orderB) return orderA - orderB;
    
    // If same category, sort by unit number (numeric sort)
    return (a.equipment_code || '').localeCompare(b.equipment_code || '', 'id', { numeric: true });
  });
};

// Interface for totals (exported for use in recommendation generation)
export interface OperationLogTotals {
  totalMining: number;
  totalWashing: number;
  totalBarging: number;
  totalProduction: number;
  totalTarget: number;
  totalFuelAdded: number;
  totalFuelReceived: number;
  totalFuel: number;
  latestStockOre: number;
  latestFuelEnd: number;
  totalHM: number;
  totalFuelUsed: number;
  totalFuelUsedProduction: number; // Only Table 1 (production equipment) fuel
  achievement: number;
  weatherCount: Record<string, number>;
  weatherHoursCount: Record<string, number>; // Raw hours for accurate display
  statusCount: Record<string, number>;
  equipmentCount: number;
  logCount: number;
  // Barging analysis fields
  avgBargingPerShift: number;       // Rata-rata barging per shift (saat ada barging)
  bargingShiftCount: number;        // Jumlah shift dengan barging
  stockDaysRemaining: number;       // Estimasi hari stock tersisa
  isStockCritical: boolean;         // Flag jika stock < 1x avg barging
  isStockWarning: boolean;          // Flag jika stock < 3x avg barging
  // NEW: Enhanced barging metrics
  avgBargingPerDay: number;         // Total barging / total hari
  bargingFrequencyPercent: number;  // bargingShiftCount / logCount * 100
  totalDays: number;                // Jumlah hari unik dalam periode
  // NEW: Enhanced equipment metrics
  uniqueStatusCount: Record<string, number>; // Status counts for unique equipment
}

// Interface for data anomaly detection - Data Science Aggregate Approach
export interface DataAnomaly {
  category: 
    | 'negative_hm'          // HM menurun (per entry - penting)
    | 'negative_km'          // KM menurun (per entry - penting)
    | 'hm_duplicate'         // HM Pagi = HM Malam di hari yang sama (copy-paste error)
    | 'km_duplicate'         // KM Pagi = KM Malam di hari yang sama (copy-paste error)
    | 'consecutive_fuel'     // Pengisian BBM berulang tanpa operasi
    | 'fuel_imbalance'       // BBM vs Operasi - agregat per alat
    | 'fuel_outlier'         // BBM harian > 2x rata-rata kategori (anti-kecurangan)
    | 'low_efficiency'       // Efisiensi rendah - rasio BBM/HM tinggi vs kategori
    | 'standby_high_fuel'    // Standby berlebihan dengan BBM tinggi
    | 'low_productivity'     // Produktivitas rendah - Mining/HM atau Mining/KM rendah
    | 'zero_production'      // Tidak ada produksi padahal ada alat operasi
    | 'production_no_equip'  // Ada produksi tapi tidak ada alat operasi
    | 'hm_stagnant'          // HM tidak berubah di beberapa shift
    | 'km_stagnant'          // KM tidak berubah di beberapa shift
    | 'operator_mismatch'    // Operator berbeda untuk alat sama di shift berbeda (perlu verifikasi)
    | 'hm_jump';             // HM loncat terlalu tinggi (kemungkinan salah input)
  equipment_code: string;
  equipment_name: string;
  description: string;
  date?: string;
  shift?: string;
  value?: number;
  severity?: 'low' | 'medium' | 'high'; // Tingkat kepentingan
}

// Interface for aggregated equipment stats (Data Science approach)
export interface AggregatedEquipmentStats {
  equipment_code: string;
  equipment_name: string;
  totalFuel: number;
  totalHM: number;
  totalKM: number;
  operatingCount: number;   // Shift dengan status operasi
  standbyCount: number;     // Shift dengan status standby
  breakdownCount: number;   // Shift dengan status breakdown
  totalEntries: number;     // Total shift/entries
  fuelEntries: number;      // Shift dengan BBM > 0
  hmEntries: number;        // Shift dengan HM naik
  kmEntries: number;        // Shift dengan KM naik
  category: string;         // EXC, DT, GD, dll
  uses_hm: boolean;
  uses_km: boolean;
  uses_fuel: boolean;
  // Fuel history for consecutive detection
  fuelHistory: { 
    date: string; 
    shift: string; 
    fuel: number; 
    hasOperation: boolean;
    hmStart: number | null;
    hmEnd: number | null;
    kmStart: number | null;
    kmEnd: number | null;
    status: string;
    operator: string | null;
  }[];
  // HM/KM history for stagnant detection
  hmHistory: { date: string; shift: string; hmStart: number | null; hmEnd: number | null; status: string }[];
  kmHistory: { date: string; shift: string; kmStart: number | null; kmEnd: number | null; status: string }[];
  // Operator history for mismatch detection
  operators: Set<string>;
}

/**
 * Get display label for anomaly category (professional language)
 */
export function getAnomalyCategoryLabel(category: DataAnomaly['category']): string {
  const labels: Record<DataAnomaly['category'], string> = {
    'negative_hm': 'HM Tidak Valid',
    'negative_km': 'KM Tidak Valid',
    'hm_duplicate': 'HM Duplikat',
    'km_duplicate': 'KM Duplikat',
    'consecutive_fuel': 'BBM Berulang',
    'fuel_imbalance': 'BBM vs Operasi',
    'fuel_outlier': 'BBM Tinggi',
    'low_efficiency': 'Efisiensi Rendah',
    'standby_high_fuel': 'Standby + BBM',
    'low_productivity': 'Produktivitas',
    'zero_production': 'Produksi',
    'production_no_equip': 'Produksi',
    'hm_stagnant': 'HM Stagnant',
    'km_stagnant': 'KM Stagnant',
    'operator_mismatch': 'Operator Berbeda',
    'hm_jump': 'HM Loncat',
  };
  return labels[category] || category;
}

/**
 * Aggregate equipment stats from all logs (Data Science approach)
 * Groups by equipment and calculates totals for fuel, HM, KM, status counts
 */
function aggregateEquipmentStats(
  logs: (OperationLog & { equipment_logs: EquipmentLog[] })[]
): Map<string, AggregatedEquipmentStats> {
  const statsMap = new Map<string, AggregatedEquipmentStats>();
  
  // Sort logs by date and shift for sequential analysis
  const sortedLogs = [...logs].sort((a, b) => {
    const dateCompare = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (dateCompare !== 0) return dateCompare;
    return a.shift === 'pagi' ? -1 : 1;
  });
  
  sortedLogs.forEach(log => {
    (log.equipment_logs || []).forEach(eq => {
      const key = (eq.equipment_code || eq.equipment_name).toLowerCase().trim();
      const displayCode = eq.equipment_code || eq.equipment_name;
      
      // Determine category from code (e.g., "DT" from "DT 04")
      const match = displayCode.match(/^([A-Za-z]+)/);
      const category = match ? match[1].toUpperCase() : 'OTHER';
      
      // Check if this is truly a production equipment with HM/KM tracking
      const hasHmTracking = eq.uses_hm === true;
      const hasKmTracking = eq.uses_km === true;
      const isFuelOnlyEquipment = !hasHmTracking && !hasKmTracking;
      
      // Skip fuel-only equipment from aggregate analysis (like Genset WP)
      if (isFuelOnlyEquipment) return;
      
      const existing = statsMap.get(key) || {
        equipment_code: displayCode,
        equipment_name: eq.equipment_name,
        totalFuel: 0,
        totalHM: 0,
        totalKM: 0,
        operatingCount: 0,
        standbyCount: 0,
        breakdownCount: 0,
        totalEntries: 0,
        fuelEntries: 0,
        hmEntries: 0,
        kmEntries: 0,
        category,
        uses_hm: eq.uses_hm === true,
        uses_km: eq.uses_km === true,
        uses_fuel: eq.uses_fuel !== false,
        fuelHistory: [] as AggregatedEquipmentStats['fuelHistory'],
        hmHistory: [] as AggregatedEquipmentStats['hmHistory'],
        kmHistory: [] as AggregatedEquipmentStats['kmHistory'],
        operators: new Set<string>(),
      };
      
      existing.totalEntries++;
      
      // Count status
      if (eq.status === 'operasi') existing.operatingCount++;
      else if (eq.status === 'standby') existing.standbyCount++;
      else if (eq.status === 'breakdown') existing.breakdownCount++;
      
      // Accumulate fuel
      if ((eq.fuel_filled || 0) > 0 && !eq.fuel_pending) {
        existing.totalFuel += eq.fuel_filled || 0;
        existing.fuelEntries++;
      }
      
      // Accumulate HM
      const hmDiff = eq.uses_hm === true && eq.hm_start != null && eq.hm_end != null && !eq.hm_pending
        ? Math.max(0, (eq.hm_end || 0) - (eq.hm_start || 0)) : 0;
      if (hmDiff > 0) {
        existing.totalHM += hmDiff;
        existing.hmEntries++;
      }
      
      // Accumulate KM
      const kmDiff = eq.uses_km === true && eq.km_start != null && eq.km_end != null && !eq.km_pending
        ? Math.max(0, (eq.km_end || 0) - (eq.km_start || 0)) : 0;
      if (kmDiff > 0) {
        existing.totalKM += kmDiff;
        existing.kmEntries++;
      }
      
      // Track fuel history for consecutive detection
      existing.fuelHistory.push({
        date: log.date,
        shift: log.shift,
        fuel: eq.fuel_filled || 0,
        hasOperation: hmDiff > 0 || kmDiff > 0,
        hmStart: eq.hm_start ?? null,
        hmEnd: eq.hm_end ?? null,
        kmStart: eq.km_start ?? null,
        kmEnd: eq.km_end ?? null,
        status: eq.status || '-',
        operator: eq.operator_name || null,
      });
      
      // Track HM history for stagnant detection
      if (eq.uses_hm === true && eq.status === 'operasi') {
        existing.hmHistory.push({
          date: log.date,
          shift: log.shift,
          hmStart: eq.hm_start ?? null,
          hmEnd: eq.hm_end ?? null,
          status: eq.status || '-',
        });
      }
      
      // Track KM history for stagnant detection
      if (eq.uses_km === true && eq.status === 'operasi') {
        existing.kmHistory.push({
          date: log.date,
          shift: log.shift,
          kmStart: eq.km_start ?? null,
          kmEnd: eq.km_end ?? null,
          status: eq.status || '-',
        });
      }
      
      // Track operators
      if (eq.operator_name && eq.operator_name.trim()) {
        existing.operators.add(eq.operator_name.trim().toLowerCase());
      }
      
      statsMap.set(key, existing);
    });
  });
  
  return statsMap;
}

/**
 * Calculate dynamic benchmarks from actual data per category
 * Returns average fuel/HM ratio per category (EXC, DT, etc.)
 */
function calculateCategoryBenchmarks(
  statsMap: Map<string, AggregatedEquipmentStats>
): Map<string, { avgFuelPerHM: number; avgFuelPerKM: number; count: number }> {
  const categoryData = new Map<string, { totalFuel: number; totalHM: number; totalKM: number; count: number }>();
  
  statsMap.forEach((stats) => {
    const existing = categoryData.get(stats.category) || { totalFuel: 0, totalHM: 0, totalKM: 0, count: 0 };
    existing.totalFuel += stats.totalFuel;
    existing.totalHM += stats.totalHM;
    existing.totalKM += stats.totalKM;
    existing.count++;
    categoryData.set(stats.category, existing);
  });
  
  const benchmarks = new Map<string, { avgFuelPerHM: number; avgFuelPerKM: number; count: number }>();
  
  categoryData.forEach((data, category) => {
    benchmarks.set(category, {
      avgFuelPerHM: data.totalHM > 0 ? data.totalFuel / data.totalHM : 0,
      avgFuelPerKM: data.totalKM > 0 ? data.totalFuel / data.totalKM : 0,
      count: data.count,
    });
  });
  
  return benchmarks;
}

/**
 * Detect data anomalies in equipment logs for verification purposes
 * Uses professional language: "Catatan Data" instead of "Anomali"
 * 
 * DATA SCIENCE AGGREGATE APPROACH - Reduces noise from 500+ to ~10-20 meaningful items:
 * 
 * KEPT (Per Entry - Important):
 * 1. HM/KM menurun (input error - always important)
 * 2. BBM berulang 2+ pengisian tanpa operasi (suspicious pattern)
 * 
 * NEW (Aggregate per Equipment):
 * 3. fuel_imbalance - Total BBM tinggi dengan minimal HM/KM
 * 4. low_efficiency - Rasio L/HM > 2x rata-rata kategori
 * 5. standby_high_fuel - Standby > 70% periode dengan BBM > threshold
 * 6. low_productivity - Mining/HM rendah dibanding benchmark
 * 
 * REMOVED (Too much noise):
 * - BBM tanpa HM per entry (normal: isi BBM untuk shift berikutnya)
 * - BBM saat standby per entry (normal: persiapan)
 */
export function detectDataAnomalies(
  logs: (OperationLog & { equipment_logs: EquipmentLog[] })[]
): DataAnomaly[] {
  const anomalies: DataAnomaly[] = [];
  
  // Sort logs by date and shift for sequential analysis
  const sortedLogs = [...logs].sort((a, b) => {
    const dateCompare = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (dateCompare !== 0) return dateCompare;
    return a.shift === 'pagi' ? -1 : 1;
  });
  
  // STEP 1: Check per-entry critical errors (HM/KM negative)
  sortedLogs.forEach(log => {
    const dateStr = format(new Date(log.date), "d MMM", { locale: idLocale });
    const shiftStr = log.shift === 'pagi' ? 'Pagi' : 'Malam';
    
    (log.equipment_logs || []).forEach(eq => {
      const displayCode = eq.equipment_code || eq.equipment_name;
      
      // Check for negative HM (hm_end < hm_start) - CRITICAL ERROR
      if (eq.uses_hm === true && eq.hm_start != null && eq.hm_end != null && !eq.hm_pending) {
        const hmDiff = (eq.hm_end || 0) - (eq.hm_start || 0);
        if (hmDiff < 0) {
          anomalies.push({
            category: 'negative_hm',
            equipment_code: displayCode,
            equipment_name: eq.equipment_name,
            description: `${dateStr} ${shiftStr}: HM menurun ${eq.hm_start?.toLocaleString('id-ID')} → ${eq.hm_end?.toLocaleString('id-ID')}`,
            date: log.date,
            shift: log.shift,
            value: hmDiff,
            severity: 'high',
          });
        }
      }
      
      // Check for negative KM (km_end < km_start) - CRITICAL ERROR
      if (eq.uses_km === true && eq.km_start != null && eq.km_end != null && !eq.km_pending) {
        const kmDiff = (eq.km_end || 0) - (eq.km_start || 0);
        if (kmDiff < 0) {
          anomalies.push({
            category: 'negative_km',
            equipment_code: displayCode,
            equipment_name: eq.equipment_name,
            description: `${dateStr} ${shiftStr}: KM menurun ${eq.km_start?.toLocaleString('id-ID')} → ${eq.km_end?.toLocaleString('id-ID')}`,
            date: log.date,
            shift: log.shift,
            value: kmDiff,
            severity: 'high',
          });
        }
      }
    });
  });
  
  // STEP 2: Aggregate equipment stats
  const equipmentStats = aggregateEquipmentStats(logs);
  
  // STEP 3: Calculate dynamic benchmarks from actual data
  const categoryBenchmarks = calculateCategoryBenchmarks(equipmentStats);
  
  // STEP 4: Detect aggregate anomalies per equipment
  equipmentStats.forEach((stats, key) => {
    // A. BBM Berulang - 2+ pengisian berturut tanpa operasi (KEPT - suspicious pattern)
    let consecutiveNoOp = 0;
    let consecutiveDates: string[] = [];
    let consecutiveFuel = 0;
    
    stats.fuelHistory.forEach((entry, idx) => {
      if (entry.fuel > 0 && !entry.hasOperation) {
        consecutiveNoOp++;
        consecutiveDates.push(`${format(new Date(entry.date), "d MMM", { locale: idLocale })} ${entry.shift === 'pagi' ? 'Pagi' : 'Malam'}`);
        consecutiveFuel += entry.fuel;
        
        // If this is the last entry or next entry breaks the pattern
        const isLastOrBreak = idx === stats.fuelHistory.length - 1 || 
          (stats.fuelHistory[idx + 1] && (stats.fuelHistory[idx + 1].fuel === 0 || stats.fuelHistory[idx + 1].hasOperation));
        
        if (isLastOrBreak && consecutiveNoOp >= 2) {
          // Tampilkan SEMUA tanggal tanpa "..."
          anomalies.push({
            category: 'consecutive_fuel',
            equipment_code: stats.equipment_code,
            equipment_name: stats.equipment_name,
            description: `${consecutiveNoOp}x pengisian (${consecutiveDates.join(', ')}) total ${consecutiveFuel.toLocaleString('id-ID')} L tanpa operasi`,
            severity: 'high',
            value: consecutiveFuel,
          });
        }
      } else {
        consecutiveNoOp = 0;
        consecutiveDates = [];
        consecutiveFuel = 0;
      }
    });
    
    // B. fuel_imbalance - BBM tinggi tanpa operasi proporsional (AGGREGATE)
    // Threshold: BBM > 500 L dengan HM < 10 atau KM < 50
    if (stats.totalFuel > 500) {
      const hasMinimalOperation = stats.uses_hm ? stats.totalHM < 10 : (stats.uses_km ? stats.totalKM < 50 : false);
      if (hasMinimalOperation) {
        const operationUnit = stats.uses_hm ? `${stats.totalHM.toFixed(0)} HM` : `${stats.totalKM.toLocaleString('id-ID')} KM`;
        anomalies.push({
          category: 'fuel_imbalance',
          equipment_code: stats.equipment_code,
          equipment_name: stats.equipment_name,
          description: `Total ${stats.totalFuel.toLocaleString('id-ID')} L BBM dengan hanya ${operationUnit} operasi`,
          severity: 'high',
          value: stats.totalFuel,
        });
      }
    }
    
    // C. low_efficiency - Rasio L/HM > 2.5x rata-rata kategori (AGGREGATE)
    // Only check if equipment has significant fuel (> 1000 L) and some HM/KM
    const benchmark = categoryBenchmarks.get(stats.category);
    if (stats.uses_hm && stats.totalHM > 10 && stats.totalFuel > 1000 && benchmark) {
      const ratio = stats.totalFuel / stats.totalHM;
      const avgRatio = benchmark.avgFuelPerHM;
      if (avgRatio > 0 && ratio > avgRatio * 2.5 && ratio > 30) {
        anomalies.push({
          category: 'low_efficiency',
          equipment_code: stats.equipment_code,
          equipment_name: stats.equipment_name,
          description: `Rasio ${ratio.toFixed(1)} L/HM vs rata-rata ${avgRatio.toFixed(1)} L/HM`,
          severity: 'medium',
          value: ratio,
        });
      }
    }
    
    // D. standby_high_fuel - Standby > 70% periode dengan BBM > 2000 L (AGGREGATE)
    if (stats.totalEntries >= 5) { // Minimal 5 entry untuk statistik bermakna
      const standbyPercent = (stats.standbyCount / stats.totalEntries) * 100;
      if (standbyPercent > 70 && stats.totalFuel > 2000) {
        anomalies.push({
          category: 'standby_high_fuel',
          equipment_code: stats.equipment_code,
          equipment_name: stats.equipment_name,
          description: `Standby ${standbyPercent.toFixed(0)}% (${stats.standbyCount}/${stats.totalEntries} shift), BBM ${stats.totalFuel.toLocaleString('id-ID')} L`,
          severity: 'medium',
          value: stats.totalFuel,
        });
      }
    }
    
    // E. HM Duplicate - HM Pagi = HM Malam di hari yang sama (copy-paste error)
    // Grup HM history per tanggal untuk cek duplikat
    if (stats.uses_hm) {
      const dailyHMRecords = new Map<string, { 
        pagiHmStart: number | null; pagiHmEnd: number | null; 
        malamHmStart: number | null; malamHmEnd: number | null 
      }>();
      
      stats.fuelHistory.forEach(entry => {
        const record = dailyHMRecords.get(entry.date) || { 
          pagiHmStart: null, pagiHmEnd: null,
          malamHmStart: null, malamHmEnd: null 
        };
        if (entry.shift === 'pagi') {
          record.pagiHmStart = entry.hmStart;
          record.pagiHmEnd = entry.hmEnd;
        } else {
          record.malamHmStart = entry.hmStart;
          record.malamHmEnd = entry.hmEnd;
        }
        dailyHMRecords.set(entry.date, record);
      });
      
      // Cek duplikat: Pagi dan Malam sama persis
      dailyHMRecords.forEach((record, date) => {
        if (record.pagiHmStart !== null && record.malamHmStart !== null &&
            record.pagiHmEnd !== null && record.malamHmEnd !== null &&
            record.pagiHmStart === record.malamHmStart && 
            record.pagiHmEnd === record.malamHmEnd &&
            record.pagiHmStart !== record.pagiHmEnd) { // Exclude already stagnant (0 diff)
          const dateStr = format(new Date(date), "d MMM", { locale: idLocale });
          anomalies.push({
            category: 'hm_duplicate',
            equipment_code: stats.equipment_code,
            equipment_name: stats.equipment_name,
            description: `${dateStr}: HM Pagi & Malam sama persis (${record.pagiHmStart?.toLocaleString('id-ID')}→${record.pagiHmEnd?.toLocaleString('id-ID')}) - kemungkinan copy-paste error`,
            date: date,
            severity: 'high',
            value: record.pagiHmStart,
          });
        }
      });
    }
    
    // F. KM Duplicate - KM Pagi = KM Malam di hari yang sama (copy-paste error)
    if (stats.uses_km) {
      const dailyKMRecords = new Map<string, { 
        pagiKmStart: number | null; pagiKmEnd: number | null; 
        malamKmStart: number | null; malamKmEnd: number | null 
      }>();
      
      stats.fuelHistory.forEach(entry => {
        const record = dailyKMRecords.get(entry.date) || { 
          pagiKmStart: null, pagiKmEnd: null,
          malamKmStart: null, malamKmEnd: null 
        };
        if (entry.shift === 'pagi') {
          record.pagiKmStart = entry.kmStart;
          record.pagiKmEnd = entry.kmEnd;
        } else {
          record.malamKmStart = entry.kmStart;
          record.malamKmEnd = entry.kmEnd;
        }
        dailyKMRecords.set(entry.date, record);
      });
      
      // Cek duplikat: Pagi dan Malam sama persis
      dailyKMRecords.forEach((record, date) => {
        if (record.pagiKmStart !== null && record.malamKmStart !== null &&
            record.pagiKmEnd !== null && record.malamKmEnd !== null &&
            record.pagiKmStart === record.malamKmStart && 
            record.pagiKmEnd === record.malamKmEnd &&
            record.pagiKmStart !== record.pagiKmEnd) { // Exclude already stagnant (0 diff)
          const dateStr = format(new Date(date), "d MMM", { locale: idLocale });
          anomalies.push({
            category: 'km_duplicate',
            equipment_code: stats.equipment_code,
            equipment_name: stats.equipment_name,
            description: `${dateStr}: KM Pagi & Malam sama persis (${record.pagiKmStart?.toLocaleString('id-ID')}→${record.pagiKmEnd?.toLocaleString('id-ID')}) - kemungkinan copy-paste error`,
            date: date,
            severity: 'high',
            value: record.pagiKmStart,
          });
        }
      });
    }
    
    // G. HM Stagnant - HM tidak berubah di beberapa shift berturut (status operasi tapi HM sama)
    // Deteksi 3+ shift dengan status operasi tapi HM tidak bergerak
    if (stats.uses_hm && stats.hmHistory.length >= 3) {
      let stagnantCount = 0;
      let stagnantDates: string[] = [];
      let lastHmEnd: number | null = null;
      
      stats.hmHistory.forEach((entry, idx) => {
        const hmDiff = (entry.hmEnd ?? 0) - (entry.hmStart ?? 0);
        const isStagnant = hmDiff === 0 && entry.status === 'operasi';
        
        if (isStagnant) {
          stagnantCount++;
          stagnantDates.push(`${format(new Date(entry.date), "d MMM", { locale: idLocale })} ${entry.shift === 'pagi' ? 'Pagi' : 'Malam'}`);
          lastHmEnd = entry.hmEnd;
        } else {
          // Check if we have enough stagnant entries to report
          if (stagnantCount >= 3) {
            anomalies.push({
              category: 'hm_stagnant',
              equipment_code: stats.equipment_code,
              equipment_name: stats.equipment_name,
              description: `HM tidak bergerak di ${stagnantCount} shift: ${stagnantDates.join(', ')} (HM tetap ${lastHmEnd?.toLocaleString('id-ID') || '?'})`,
              severity: 'medium',
              value: stagnantCount,
            });
          }
          stagnantCount = 0;
          stagnantDates = [];
        }
        
        // Check on last entry
        if (idx === stats.hmHistory.length - 1 && stagnantCount >= 3) {
          anomalies.push({
            category: 'hm_stagnant',
            equipment_code: stats.equipment_code,
            equipment_name: stats.equipment_name,
            description: `HM tidak bergerak di ${stagnantCount} shift: ${stagnantDates.join(', ')} (HM tetap ${lastHmEnd?.toLocaleString('id-ID') || '?'})`,
            severity: 'medium',
            value: stagnantCount,
          });
        }
      });
    }
    
    // H. KM Stagnant - KM tidak berubah di beberapa shift berturut
    if (stats.uses_km && stats.kmHistory.length >= 3) {
      let stagnantCount = 0;
      let stagnantDates: string[] = [];
      let lastKmEnd: number | null = null;
      
      stats.kmHistory.forEach((entry, idx) => {
        const kmDiff = (entry.kmEnd ?? 0) - (entry.kmStart ?? 0);
        const isStagnant = kmDiff === 0 && entry.status === 'operasi';
        
        if (isStagnant) {
          stagnantCount++;
          stagnantDates.push(`${format(new Date(entry.date), "d MMM", { locale: idLocale })} ${entry.shift === 'pagi' ? 'Pagi' : 'Malam'}`);
          lastKmEnd = entry.kmEnd;
        } else {
          if (stagnantCount >= 3) {
            anomalies.push({
              category: 'km_stagnant',
              equipment_code: stats.equipment_code,
              equipment_name: stats.equipment_name,
              description: `KM tidak bergerak di ${stagnantCount} shift: ${stagnantDates.join(', ')} (KM tetap ${lastKmEnd?.toLocaleString('id-ID') || '?'})`,
              severity: 'medium',
              value: stagnantCount,
            });
          }
          stagnantCount = 0;
          stagnantDates = [];
        }
        
        if (idx === stats.kmHistory.length - 1 && stagnantCount >= 3) {
          anomalies.push({
            category: 'km_stagnant',
            equipment_code: stats.equipment_code,
            equipment_name: stats.equipment_name,
            description: `KM tidak bergerak di ${stagnantCount} shift: ${stagnantDates.join(', ')} (KM tetap ${lastKmEnd?.toLocaleString('id-ID') || '?'})`,
            severity: 'medium',
            value: stagnantCount,
          });
        }
      });
    }
    
    // I. HM Jump - HM loncat terlalu tinggi (kemungkinan salah input)
    // Ada 2 jenis deteksi:
    // 1. Dalam 1 shift: HM End - HM Start > 12 jam (shift normal max 12 jam)
    // 2. Antar shift: HM Start shift ini vs HM End shift sebelumnya (gap/lompat)
    
    // Sort history by date and shift for comparison
    const sortedHmHistory = [...stats.hmHistory].sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.shift === 'pagi' ? -1 : 1; // pagi before malam
    });
    
    sortedHmHistory.forEach((entry, index) => {
      const hmDiff = (entry.hmEnd ?? 0) - (entry.hmStart ?? 0);
      const dateStr = format(new Date(entry.date), "d MMM", { locale: idLocale });
      const shiftStr = entry.shift === 'pagi' ? 'Pagi' : 'Malam';
      
      // 1. Deteksi HM terlalu tinggi dalam 1 shift
      // Normal shift: ≤ 12 jam, Long shift: 12-14 jam (warning), Jelas salah: > 14 jam
      if (hmDiff > 14) {
        // Jelas salah input - melebihi batas wajar long shift
        anomalies.push({
          category: 'hm_jump',
          equipment_code: stats.equipment_code,
          equipment_name: stats.equipment_name,
          description: `${dateStr} ${shiftStr}: HM naik ${hmDiff.toFixed(1)} jam dalam 1 shift (${entry.hmStart?.toLocaleString('id-ID')} → ${entry.hmEnd?.toLocaleString('id-ID')}) - SALAH INPUT (max normal 12 jam, long shift 14 jam)`,
          date: entry.date,
          shift: entry.shift,
          severity: 'high',
          value: hmDiff,
        });
      } else if (hmDiff > 12 && hmDiff <= 14) {
        // Warning - mungkin long shift, perlu verifikasi
        anomalies.push({
          category: 'hm_jump',
          equipment_code: stats.equipment_code,
          equipment_name: stats.equipment_name,
          description: `${dateStr} ${shiftStr}: HM naik ${hmDiff.toFixed(1)} jam (${entry.hmStart?.toLocaleString('id-ID')} → ${entry.hmEnd?.toLocaleString('id-ID')}) - kemungkinan long shift, perlu verifikasi`,
          date: entry.date,
          shift: entry.shift,
          severity: 'medium', // Medium karena mungkin valid (long shift)
          value: hmDiff,
        });
      }
      
      // 2. Deteksi gap/lompat antar shift (HM Start tidak sambung dengan HM End sebelumnya)
      if (index > 0) {
        const prevEntry = sortedHmHistory[index - 1];
        const prevHmEnd = prevEntry.hmEnd ?? 0;
        const currHmStart = entry.hmStart ?? 0;
        
        // Hanya cek jika kedua entry punya data valid
        if (prevHmEnd > 0 && currHmStart > 0) {
          const gap = currHmStart - prevHmEnd;
          const prevDateStr = format(new Date(prevEntry.date), "d MMM", { locale: idLocale });
          const prevShiftStr = prevEntry.shift === 'pagi' ? 'Pagi' : 'Malam';
          
          // Gap positif besar (> 12 jam) = kemungkinan salah input
          // Karena seharusnya HM Start = HM End sebelumnya (atau sedikit lebih tinggi jika alat standby beroperasi)
          if (gap > 12) {
            anomalies.push({
              category: 'hm_jump',
              equipment_code: stats.equipment_code,
              equipment_name: stats.equipment_name,
              description: `HM loncat: ${prevDateStr} ${prevShiftStr} → ${dateStr} ${shiftStr}: gap ${gap.toFixed(1)} jam (HM End ${prevHmEnd.toLocaleString('id-ID')} → HM Start ${currHmStart.toLocaleString('id-ID')}) - data tidak sambung`,
              date: entry.date,
              shift: entry.shift,
              severity: 'high',
              value: gap,
            });
          }
        }
      }
    });
    
    // J. Operator berbeda untuk alat yang sama dalam periode singkat (informasi untuk verifikasi)
    // Hanya tampilkan jika ada > 3 operator berbeda (banyak pergantian)
    if (stats.operators.size > 3 && stats.operatingCount >= 5) {
      const operatorList = Array.from(stats.operators).map(o => o.charAt(0).toUpperCase() + o.slice(1));
      anomalies.push({
        category: 'operator_mismatch',
        equipment_code: stats.equipment_code,
        equipment_name: stats.equipment_name,
        description: `${stats.operators.size} operator berbeda: ${operatorList.slice(0, 5).join(', ')}${operatorList.length > 5 ? ` (+${operatorList.length - 5} lainnya)` : ''} - perlu verifikasi`,
        severity: 'low',
        value: stats.operators.size,
      });
    }
  });
  
  // STEP 4.5: Fuel Outlier Detection - BBM harian > 2x rata-rata kategori (Anti-Kecurangan)
  // Grup data per tanggal dan kategori untuk perbandingan
  const dailyFuelByCategory = new Map<string, Map<string, { equipment_code: string; equipment_name: string; fuel: number; avgCategoryFuel: number }[]>>();
  
  // Build daily fuel data per category
  equipmentStats.forEach((stats) => {
    stats.fuelHistory.forEach(entry => {
      if (entry.fuel <= 0) return;
      
      const dateKey = entry.date;
      if (!dailyFuelByCategory.has(dateKey)) {
        dailyFuelByCategory.set(dateKey, new Map());
      }
      const dateMap = dailyFuelByCategory.get(dateKey)!;
      
      if (!dateMap.has(stats.category)) {
        dateMap.set(stats.category, []);
      }
      dateMap.get(stats.category)!.push({
        equipment_code: stats.equipment_code,
        equipment_name: stats.equipment_name,
        fuel: entry.fuel,
        avgCategoryFuel: 0, // Will be calculated
      });
    });
  });
  
  // Calculate avg and detect outliers per day per category
  dailyFuelByCategory.forEach((categoryMap, dateKey) => {
    categoryMap.forEach((equipments, category) => {
      if (equipments.length < 2) return; // Need at least 2 equipment to compare
      
      // Calculate average fuel for this category on this day
      const totalFuel = equipments.reduce((sum, eq) => sum + eq.fuel, 0);
      const avgFuel = totalFuel / equipments.length;
      
      // Check each equipment if it's an outlier (> 2x average)
      equipments.forEach(eq => {
        eq.avgCategoryFuel = avgFuel;
        if (avgFuel > 0 && eq.fuel > avgFuel * 2 && eq.fuel > 200) { // Min 200L to avoid small outliers
          const ratio = (eq.fuel / avgFuel).toFixed(1);
          const dateStr = format(new Date(dateKey), "d MMM", { locale: idLocale });
          anomalies.push({
            category: 'fuel_outlier',
            equipment_code: eq.equipment_code,
            equipment_name: eq.equipment_name,
            description: `${dateStr}: Pengisian ${eq.fuel.toLocaleString('id-ID')} L (${ratio}x rata-rata ${category}: ${avgFuel.toFixed(0)} L) - perlu verifikasi`,
            date: dateKey,
            severity: 'medium',
            value: eq.fuel,
          });
        }
      });
    });
  });

  // STEP 5: Production analysis (aggregate per log)
  const logAnalysis: { 
    date: string; 
    shift: string; 
    hasProduction: boolean;
    hasOperatingEquipment: boolean;
    miningVolume: number;
    operatingCount: number;
  }[] = [];
  
  sortedLogs.forEach(log => {
    const hasProduction = (log.mining_volume || 0) > 0 || (log.washing_volume || 0) > 0;
    let operatingCount = 0;
    
    (log.equipment_logs || []).forEach(eq => {
      const isProductionEquipment = eq.uses_hm !== false || eq.uses_km === true;
      if (eq.status === 'operasi' && isProductionEquipment) {
        operatingCount++;
      }
    });
    
    logAnalysis.push({
      date: log.date,
      shift: log.shift,
      hasProduction,
      hasOperatingEquipment: operatingCount > 0,
      miningVolume: log.mining_volume || 0,
      operatingCount,
    });
  });
  
  // Check for production anomalies (only significant ones)
  logAnalysis.forEach(analysis => {
    const dateStr = format(new Date(analysis.date), "d MMM", { locale: idLocale });
    const shiftStr = analysis.shift === 'pagi' ? 'Pagi' : 'Malam';
    
    // Production reported but no operating equipment
    if (analysis.hasProduction && !analysis.hasOperatingEquipment) {
      anomalies.push({
        category: 'production_no_equip',
        equipment_code: '-',
        equipment_name: 'Produksi',
        description: `${dateStr} ${shiftStr}: Mining ${analysis.miningVolume.toLocaleString('id-ID')} ton tanpa alat operasi`,
        date: analysis.date,
        shift: analysis.shift,
        value: analysis.miningVolume,
        severity: 'medium',
      });
    }
    
    // Operating equipment but no production (only if significant - 3+ equipment)
    if (!analysis.hasProduction && analysis.operatingCount >= 3) {
      anomalies.push({
        category: 'zero_production',
        equipment_code: '-',
        equipment_name: 'Produksi',
        description: `${dateStr} ${shiftStr}: ${analysis.operatingCount} alat operasi tanpa laporan produksi`,
        date: analysis.date,
        shift: analysis.shift,
        value: analysis.operatingCount,
        severity: 'low',
      });
    }
  });
  
  // Sort by severity (high first) then by equipment code
  const severityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
  anomalies.sort((a, b) => {
    const sevA = severityOrder[a.severity || 'low'];
    const sevB = severityOrder[b.severity || 'low'];
    if (sevA !== sevB) return sevA - sevB;
    return (a.equipment_code || '').localeCompare(b.equipment_code || '', 'id', { numeric: true });
  });
  
  return anomalies;
}

// Calculate totals with new fields
export function calculateTotals(logs: (OperationLog & { equipment_logs: EquipmentLog[] })[]): OperationLogTotals {
  const totalMining = logs.reduce((sum, log) => sum + (log.mining_volume || 0), 0);
  const totalWashing = logs.reduce((sum, log) => sum + (log.washing_volume || 0), 0);
  const totalBarging = logs.reduce((sum, log) => sum + (log.barging_volume || 0), 0);
  const totalProduction = logs.reduce((sum, log) => sum + (log.production_volume || 0), 0);
  const totalTarget = logs.reduce((sum, log) => sum + (log.production_target || 0), 0);
  const totalFuelAdded = logs.reduce((sum, log) => sum + (log.fuel_added || 0), 0);
  const totalFuelReceived = logs.reduce((sum, log) => sum + (log.fuel_received || 0), 0);
  
  // Get latest stock ore - PERBAIKAN: Skip logs dengan stock_ore = 0 (belum diisi)
  // Prioritaskan shift malam karena itu adalah stock akhir hari
  const sortedLogs = [...logs].sort((a, b) => {
    const dateCompare = new Date(b.date).getTime() - new Date(a.date).getTime();
    if (dateCompare !== 0) return dateCompare;
    // Malam lebih prioritas (akhir hari)
    return a.shift === 'malam' ? -1 : b.shift === 'malam' ? 1 : 0;
  });
  // Skip stock_ore = 0 (belum diisi) sampai ketemu yang ada nilainya
  const latestStockOre = sortedLogs.find(log => (log.stock_ore ?? 0) > 0)?.stock_ore || 0;
  const latestFuelEnd = sortedLogs[0]?.fuel_stock_end || 0;
  
  const allEquipment = logs.flatMap((log) => log.equipment_logs || []);
  // Calculate total HM considering non-HM equipment
  const totalHM = allEquipment.reduce((sum, eq) => {
    const usesHM = eq.uses_hm !== false || eq.hm_start != null || eq.hm_end != null || eq.hm_pending === true;
    if (usesHM && !eq.hm_pending && eq.hm_start != null && eq.hm_end != null && eq.hm_start > 0 && eq.hm_end > 0) {
      const diff = eq.hm_end - eq.hm_start;
      return diff > 0 ? sum + diff : sum;
    } else if (!usesHM) {
      const duration = calcTimeDuration(eq.operating_start_time, eq.operating_end_time);
      return sum + duration;
    }
    return sum;
  }, 0);
  const totalFuelUsed = allEquipment.reduce((sum, eq) => sum + (eq.fuel_filled || 0), 0);
  
  // Calculate fuel used by production equipment only (Table 1: uses HM or KM)
  const productionEquipment = allEquipment.filter(eq => eq.uses_hm !== false || eq.uses_km === true);
  const totalFuelUsedProduction = productionEquipment.reduce((sum, eq) => {
    if (eq.uses_fuel !== false && !eq.fuel_pending) {
      return sum + (eq.fuel_filled || 0);
    }
    return sum;
  }, 0);
  
  // Use mining for achievement (as per user preference)
  const achievement = totalTarget > 0 ? (totalMining / totalTarget) * 100 : 0;
  
  // Weather summary - parse weather timeline from notes for accurate distribution
  // This matches the logic used in OperationLogCharts.tsx for consistency
  const weatherHoursMap: Record<string, number> = {};
  logs.forEach((log) => {
    // Try to parse weather timeline from notes first (more accurate)
    const notesMatch = log.notes?.match(/\[Weather Timeline: ([^\]]+)\]/);
    if (notesMatch && notesMatch[1]) {
      // Parse weather timeline string: "cerah:06:00-12:00,hujan:12:00-14:00,cerah:14:00-18:00"
      const segments = notesMatch[1].split(",");
      segments.forEach(segment => {
        const colonIndex = segment.indexOf(":");
        if (colonIndex > 0) {
          const weather = segment.substring(0, colonIndex);
          const timeRange = segment.substring(colonIndex + 1);
          const [startTime, endTime] = timeRange.split("-");
          if (startTime && endTime) {
            // Calculate duration in hours
            const [startH, startM] = startTime.split(":").map(Number);
            const [endH, endM] = endTime.split(":").map(Number);
            let startMinutes = startH * 60 + (startM || 0);
            let endMinutes = endH * 60 + (endM || 0);
            // Handle overnight for night shift
            if (log.shift === "malam" && endMinutes < startMinutes) {
              endMinutes += 24 * 60;
            }
            const hours = (endMinutes - startMinutes) / 60;
            if (hours > 0) {
              weatherHoursMap[weather] = (weatherHoursMap[weather] || 0) + hours;
            }
          }
        }
      });
    } else if (log.weather) {
      // Fallback to simple weather field (12 hours per shift)
      weatherHoursMap[log.weather] = (weatherHoursMap[log.weather] || 0) + 12;
    }
  });
  
  // Convert hours to shift counts (12 hours = 1 shift) for backward compatibility
  const weatherCount: Record<string, number> = {};
  Object.entries(weatherHoursMap).forEach(([weather, hours]) => {
    // Round to nearest 0.5 shift for better accuracy
    weatherCount[weather] = Math.round((hours / 12) * 2) / 2;
  });
  
  // Equipment status summary - ONLY count production equipment (Tabel 1: is_production=true)
  const statusCount: Record<string, number> = {};
  allEquipment.forEach((eq) => {
    // Only count production equipment (Tabel 1)
    if (!isProductionEquipment(eq)) return;
    
    const key = (eq.status ?? "").toString().trim().toLowerCase();
    if (!key) return;
    statusCount[key] = (statusCount[key] || 0) + 1;
  });
  
  // Equipment count - only count UNIQUE production equipment (Tabel 1)
  // Same equipment used multiple times (different operators/shifts) = counted as 1 physical unit
  const productionEquipmentAll = allEquipment.filter(eq => isProductionEquipment(eq));
  
  // Convert to EquipmentLogInput format for getUniqueEquipmentCount
  const productionEquipmentForCount = productionEquipmentAll.map(eq => ({
    equipment_name: eq.equipment_name,
    equipment_code: eq.equipment_code || '',
    uses_hm: eq.uses_hm,
    uses_km: eq.uses_km,
    status: eq.status as 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-',
    is_production: isProductionEquipment(eq),
    hm_start: eq.hm_start ?? '',
    hm_end: eq.hm_end ?? '',
    fuel_used: eq.fuel_filled ?? '',
    operator_name: eq.operator_name ?? '',
    notes: eq.notes ?? '',
  }));
  
  const uniqueEquipmentCount = getUniqueEquipmentCount(productionEquipmentForCount, true);
  
  // Calculate barging analysis
  const shiftsWithBarging = logs.filter(log => (log.barging_volume || 0) > 0);
  const bargingShiftCount = shiftsWithBarging.length;
  const avgBargingPerShift = bargingShiftCount > 0 ? totalBarging / bargingShiftCount : 0;
  
  // Calculate unique days in period
  const totalDays = new Set(logs.map(l => l.date)).size;
  
  // FIX: Hitung berapa HARI ada barging (bukan berapa shift)
  const daysWithBarging = new Set(
    logs.filter(log => (log.barging_volume || 0) > 0).map(log => log.date)
  ).size;
  
  // NEW: Enhanced barging metrics - Frekuensi per HARI bukan per shift
  const avgBargingPerDay = totalDays > 0 ? totalBarging / totalDays : 0;
  const bargingFrequencyPercent = totalDays > 0 ? (daysWithBarging / totalDays) * 100 : 0;
  
  // Calculate stock sustainability - berdasarkan rata-rata pengiriman per kapal
  const stockDaysRemaining = avgBargingPerShift > 0 ? latestStockOre / avgBargingPerShift : 999;
  const isStockCritical = avgBargingPerShift > 0 && latestStockOre < avgBargingPerShift;
  const isStockWarning = avgBargingPerShift > 0 && latestStockOre < (avgBargingPerShift * 3) && !isStockCritical;
  
  // NEW: Calculate unique equipment status counts
  const uniqueEquipmentMap = new Map<string, string>();
  const statusPriority: Record<string, number> = {
    'operasi': 4,
    'standby': 3,
    'maintenance': 2,
    'breakdown': 1,
    '-': 0
  };
  
  productionEquipmentAll.forEach(eq => {
    const code = (eq.equipment_code || '').toLowerCase().trim().replace(/\s+/g, ' ');
    const name = (eq.equipment_name || '').toLowerCase().trim().replace(/\s+/g, ' ');
    const key = code || name;
    if (!key) return;
    
    const existingStatus = uniqueEquipmentMap.get(key);
    if (!existingStatus) {
      uniqueEquipmentMap.set(key, eq.status || '-');
    } else {
      const existingPriority = statusPriority[existingStatus] || 0;
      const newPriority = statusPriority[eq.status || '-'] || 0;
      if (newPriority > existingPriority) {
        uniqueEquipmentMap.set(key, eq.status || '-');
      }
    }
  });
  
  const uniqueStatusCount: Record<string, number> = {};
  uniqueEquipmentMap.forEach((status) => {
    if (status && status !== '-') {
      uniqueStatusCount[status] = (uniqueStatusCount[status] || 0) + 1;
    }
  });

  return {
    totalMining,
    totalWashing,
    totalBarging,
    totalProduction,
    totalTarget,
    totalFuelAdded,
    totalFuelReceived,
    totalFuel: totalFuelAdded || totalFuelReceived,
    latestStockOre,
    latestFuelEnd,
    totalHM,
    totalFuelUsed,
    totalFuelUsedProduction,
    achievement,
    weatherCount,
    weatherHoursCount: weatherHoursMap, // Raw hours for accurate PDF display
    statusCount,
    equipmentCount: uniqueEquipmentCount,
    logCount: logs.length,
    // Barging analysis fields
    avgBargingPerShift,
    bargingShiftCount,
    stockDaysRemaining,
    isStockCritical,
    isStockWarning,
    // NEW: Enhanced metrics
    avgBargingPerDay,
    bargingFrequencyPercent,
    totalDays,
    uniqueStatusCount,
  };
}

/**
 * Generate auto recommendations based on operation log data
 * This function is exported so it can be used in ExportDialog for preview
 * @param logs - Operation logs to analyze
 * @param periodType - Optional period type for context-aware insights
 */
export function generateAutoRecommendations(
  logs: (OperationLog & { equipment_logs?: EquipmentLog[] })[],
  periodType?: 'daily' | 'weekly' | 'monthly' | 'all' | 'custom'
): string {
  const logsWithEquipment = logs.map(log => ({
    ...log,
    equipment_logs: log.equipment_logs || []
  }));
  
  const totals = calculateTotals(logsWithEquipment);
  const ctaItems: string[][] = [];
  
  // Determine period context
  const isShortPeriod = totals.totalDays <= 1; // 1 hari (maks 2 shift)
  const isMediumPeriod = totals.totalDays > 1 && totals.totalDays <= 7; // 2-7 hari
  const isLongPeriod = totals.totalDays > 7; // > 1 minggu
  
  // Calculate additional metrics
  const avgMiningPerShift = totals.logCount > 0 ? totals.totalMining / totals.logCount : 0;
  const avgMiningPerDay = totals.totalDays > 0 ? totals.totalMining / totals.totalDays : 0;
  const targetDeficit = totals.totalTarget - totals.totalMining;

  // 1. Target Production CTA - ENHANCED with context-aware insights
  if (totals.totalTarget > 0) {
    const progressFormatted = totals.achievement.toFixed(1);
    const miningFormatted = totals.totalMining.toLocaleString("id-ID");
    const targetFormatted = totals.totalTarget.toLocaleString("id-ID");
    const deficitFormatted = targetDeficit.toLocaleString("id-ID");
    const avgPerShiftFormatted = avgMiningPerShift.toLocaleString("id-ID", { maximumFractionDigits: 0 });
    const avgPerDayFormatted = avgMiningPerDay.toLocaleString("id-ID", { maximumFractionDigits: 0 });
    
    if (totals.achievement >= 100) {
      ctaItems.push([
        "TARGET",
        `Target tercapai ${progressFormatted}%! Mining: ${miningFormatted} / ${targetFormatted} ton. Pertahankan kinerja!`,
      ]);
    } else if (totals.achievement >= 80) {
      ctaItems.push([
        "TARGET",
        `Progress ${progressFormatted}% (${miningFormatted} / ${targetFormatted} ton) - Hampir tercapai! Sisa: ${deficitFormatted} ton. Rata-rata: ${avgPerShiftFormatted} ton/shift${isLongPeriod ? ` (${avgPerDayFormatted} ton/hari)` : ''}.`,
      ]);
    } else {
      let projectionNote = '';
      if (isLongPeriod && targetDeficit > 0) {
        // Calculate required rate to meet target
        const remainingDays = Math.ceil(targetDeficit / avgMiningPerDay);
        projectionNote = ` Proyeksi: butuh ~${remainingDays} hari lagi dengan kecepatan saat ini.`;
      }
      ctaItems.push([
        "TARGET",
        `Progress ${progressFormatted}% (${miningFormatted} / ${targetFormatted} ton) - Perlu ditingkatkan. Sisa: ${deficitFormatted} ton. Rata-rata: ${avgPerShiftFormatted} ton/shift${isLongPeriod ? ` (${avgPerDayFormatted} ton/hari)` : ''}.${projectionNote}`,
      ]);
    }
  }

  // 2. Equipment Status CTA - USING UNIQUE COUNTS
  const uniqueOperasi = totals.uniqueStatusCount['operasi'] || 0;
  const uniqueStandby = totals.uniqueStatusCount['standby'] || 0;
  const uniqueBreakdown = totals.uniqueStatusCount['breakdown'] || 0;
  const uniqueMaintenance = totals.uniqueStatusCount['maintenance'] || 0;
  const totalUniqueAlat = uniqueOperasi + uniqueStandby + uniqueBreakdown + uniqueMaintenance;
  
  if (uniqueBreakdown > 0) {
    ctaItems.push([
      "UNIT BREAKDOWN",
      `${uniqueBreakdown} unit dalam status Breakdown. Koordinasi dengan tim mekanik untuk perbaikan segera.`,
    ]);
  }
  if (uniqueMaintenance > 0) {
    ctaItems.push([
      "UNIT MAINTENANCE",
      `${uniqueMaintenance} unit dalam status Maintenance. Pastikan jadwal selesai tepat waktu.`,
    ]);
  }
  
  // Show equipment utilization summary
  if (totalUniqueAlat > 0) {
    const operasiPercent = totalUniqueAlat > 0 ? ((uniqueOperasi / totalUniqueAlat) * 100).toFixed(0) : '0';
    const statusParts = [];
    if (uniqueOperasi > 0) statusParts.push(`${uniqueOperasi} Operasi (${operasiPercent}%)`);
    if (uniqueStandby > 0) statusParts.push(`${uniqueStandby} Standby`);
    if (uniqueBreakdown > 0) statusParts.push(`${uniqueBreakdown} Breakdown`);
    if (uniqueMaintenance > 0) statusParts.push(`${uniqueMaintenance} Maintenance`);
    
    ctaItems.push([
      "UTILISASI UNIT",
      `${totalUniqueAlat} unit alat produksi (unik): ${statusParts.join(', ')}. Evaluasi utilisasi untuk optimasi produksi.`,
    ]);
  }

  // 3. Weather Impact CTA - only for longer periods
  const hujanCount = (totals.weatherCount["hujan"] || 0) + (totals.weatherCount["hujan_lebat"] || 0);
  const hujanPercentage = totals.logCount > 0 ? (hujanCount / totals.logCount) * 100 : 0;
  if (hujanPercentage > 30 && !isShortPeriod) {
    ctaItems.push([
      "CUACA",
      `${hujanPercentage.toFixed(0)}% shift mengalami hujan. Pertimbangkan penyesuaian jadwal dan mitigasi kondisi basah.`,
    ]);
  }

  // 4. Stock Ore CTA - FIXED with correct business logic
  // Flow Pasir Silica (BENAR per klarifikasi user):
  // Mining → [Material mentah] → Washing → Stock Ore (hasil washing siap kirim) → Barging (kirim)
  // Stock ore RENDAH → perlu WASHING lebih banyak (untuk menambah stok siap kirim)
  // Stock ore TINGGI → percepat BARGING / koordinasi kapal
  const stockOreFormatted = totals.latestStockOre.toLocaleString("id-ID");
  const avgBargingFormatted = totals.avgBargingPerShift.toLocaleString("id-ID", { maximumFractionDigits: 0 });
  const stockCoverageRatio = totals.avgBargingPerShift > 0 ? totals.latestStockOre / totals.avgBargingPerShift : 0;
  
  // Helper: menjelaskan ratio dengan bahasa manusiawi (tanpa ~0.5x yang membingungkan)
  const getStockCoverageText = (ratio: number): string => {
    if (ratio >= 5) return `cukup untuk ${Math.floor(ratio)} kali pengiriman`;
    if (ratio >= 2) return `cukup untuk ${ratio.toFixed(1)} kali pengiriman`;
    if (ratio >= 1) return `cukup untuk 1-2 pengiriman`;
    if (ratio >= 0.5) return `hanya cukup untuk setengah pengiriman berikutnya`;
    if (ratio > 0) return `kurang dari setengah pengiriman - sangat kritis`;
    return `tidak ada stock`;
  };
  
  if (totals.isStockCritical) {
    const coverageText = getStockCoverageText(stockCoverageRatio);
    ctaItems.push([
      "STOCK ORE",
      `Stock ore: ${stockOreFormatted} ton - KRITIS! Stock ${coverageText} (rata-rata ${avgBargingFormatted} ton/kapal). Tingkatkan volume washing untuk memenuhi kebutuhan pengiriman.`,
    ]);
  } else if (totals.isStockWarning) {
    const coverageText = getStockCoverageText(stockCoverageRatio);
    ctaItems.push([
      "STOCK ORE",
      `Stock ore: ${stockOreFormatted} ton - WASPADA. Stock ${coverageText}. Tingkatkan volume washing untuk kontinuitas pengiriman.`,
    ]);
  } else if (totals.avgBargingPerShift > 0) {
    let stockStatus = 'Operasi aman';
    // Stock tinggi = percepat barging / koordinasi kapal
    if (totals.latestStockOre > 10000) stockStatus = 'Stock tinggi - percepat barging dan koordinasi jadwal kapal';
    else if (stockCoverageRatio >= 5) stockStatus = 'Stock cukup untuk beberapa pengiriman';
    
    const coverageText = getStockCoverageText(stockCoverageRatio);
    ctaItems.push([
      "STOCK ORE",
      `Stock ore: ${stockOreFormatted} ton (${coverageText}). ${stockStatus}.`,
    ]);
  } else if (totals.latestStockOre > 0) {
    ctaItems.push([
      "STOCK ORE",
      `Stock ore: ${stockOreFormatted} ton.${totals.latestStockOre < 500 ? ' Stock rendah - tingkatkan volume washing untuk memenuhi kebutuhan pengiriman.' : ' Pantau ketersediaan stock.'}`,
    ]);
  }
  
  // 5. Barging Analysis CTA - FIX: Frekuensi per HARI bukan per shift
  if (totals.bargingShiftCount > 0) {
    const totalBargingFormatted = totals.totalBarging.toLocaleString("id-ID");
    const avgPerDayFormatted = totals.avgBargingPerDay.toLocaleString("id-ID", { maximumFractionDigits: 0 });
    const frequencyFormatted = totals.bargingFrequencyPercent.toFixed(0);
    
    // Hitung hari dengan barging untuk insight
    const daysWithBarging = new Set(
      logs.filter(log => (log.barging_volume || 0) > 0).map(log => log.date)
    ).size;
    
    let bargingInsight = `Total barging: ${totalBargingFormatted} ton dari ${totals.bargingShiftCount} shift.`;
    
    // FIX: Frekuensi per HARI bukan per shift
    bargingInsight += ` Frekuensi: ${frequencyFormatted}% hari (${daysWithBarging}/${totals.totalDays} hari) ada pengiriman.`;
    
    // Add dual averages for longer periods
    if (!isShortPeriod) {
      bargingInsight += ` Rata-rata per pengiriman: ${avgBargingFormatted} ton. Rata-rata harian: ${avgPerDayFormatted} ton/hari.`;
    } else {
      bargingInsight += ` Rata-rata per pengiriman: ${avgBargingFormatted} ton.`;
    }
    
    ctaItems.push(["BARGING", bargingInsight]);
  }
  
  // 6. BBM Efficiency CTA - Efisiensi Produksi gabungan (Total BBM / Total Produksi)
  if (isLongPeriod && totals.totalFuelUsedProduction > 0 && (totals.totalWashing > 0 || totals.totalMining > 0 || totals.totalBarging > 0)) {
    const fuelFormatted = totals.totalFuelUsedProduction.toLocaleString("id-ID");
    const totalProduction = (totals.totalMining || 0) + (totals.totalWashing || 0) + (totals.totalBarging || 0);
    const efficiencyProduction = totalProduction > 0 ? totals.totalFuelUsedProduction / totalProduction : 0;
    
    let efficiencyStatus = 'Normal';
    if (efficiencyProduction < 1.5) efficiencyStatus = 'Baik - efisien';
    else if (efficiencyProduction > 3.0) efficiencyStatus = 'Tinggi - perlu evaluasi';
    
    const efficiencyText = `Total konsumsi produksi: ${fuelFormatted} L. Efisiensi Produksi: ${efficiencyProduction.toFixed(2)} L/ton (Total BBM / Total Produksi ${totalProduction.toLocaleString("id-ID")} ton). Status: ${efficiencyStatus}.`;
    
    ctaItems.push(["EFISIENSI BBM", efficiencyText]);
  }

  // Add default if no CTA items
  if (ctaItems.length === 0) {
    ctaItems.push([
      "STATUS",
      "Operasi berjalan normal. Pertahankan kinerja dan lakukan pemantauan rutin.",
    ]);
  }

  // Format as "CATEGORY | recommendation" lines
  return ctaItems.map(([category, rec]) => `${category} | ${rec}`).join("\n");
}

// Get period title based on period type
function getPeriodTitle(periodType: "daily" | "weekly" | "monthly" | "all" | "custom") {
  switch (periodType) {
    case "daily":
      return "LAPORAN PRODUKSI HARIAN";
    case "weekly":
      return "LAPORAN PRODUKSI MINGGUAN";
    case "monthly":
      return "LAPORAN PRODUKSI BULANAN";
    default:
      return "LAPORAN PRODUKSI";
  }
}

function getPeriodSubtitle(logs: (OperationLog & { equipment_logs: EquipmentLog[] })[]) {
  if (logs.length === 0) return "";
  
  const dates = logs.map((l) => new Date(l.date)).sort((a, b) => a.getTime() - b.getTime());
  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];
  
  if (logs.length === 1) {
    const log = logs[0];
    return `${format(firstDate, "dd MMMM yyyy", { locale: idLocale })} - Shift ${getShiftText(log.shift)}`;
  }
  
  if (firstDate.getTime() === lastDate.getTime()) {
    return format(firstDate, "dd MMMM yyyy", { locale: idLocale });
  }
  
  return `${format(firstDate, "dd MMMM yyyy", { locale: idLocale })} - ${format(lastDate, "dd MMMM yyyy", { locale: idLocale })}`;
}

// Analyze shift types in logs
export interface ShiftAnalysis {
  shiftTypes: ('pagi' | 'malam')[];
  pagiCount: number;
  malamCount: number;
  isSingleShiftType: boolean;
  shiftLabel: string;
  isIncomplete: boolean; // True if today's date with only one shift
  incompleteNote: string;
}

function analyzeShifts(logs: (OperationLog & { equipment_logs: EquipmentLog[] })[]): ShiftAnalysis {
  const shiftTypes = [...new Set(logs.map(l => l.shift as 'pagi' | 'malam'))];
  const pagiCount = logs.filter(l => l.shift === 'pagi').length;
  const malamCount = logs.filter(l => l.shift === 'malam').length;
  const isSingleShiftType = shiftTypes.length === 1;
  
  let shiftLabel = '';
  if (isSingleShiftType) {
    shiftLabel = shiftTypes[0] === 'pagi' ? 'Pagi' : 'Malam';
  } else {
    shiftLabel = 'Pagi & Malam';
  }
  
  // Check if latest date is today and only has one shift
  const today = format(new Date(), 'yyyy-MM-dd');
  const sortedLogs = [...logs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const latestLog = sortedLogs[0];
  const latestDate = latestLog?.date;
  const logsOnLatestDate = logs.filter(l => l.date === latestDate);
  const isIncomplete = latestDate === today && logsOnLatestDate.length === 1;
  
  let incompleteNote = '';
  if (isIncomplete) {
    const missingShift = logsOnLatestDate[0]?.shift === 'pagi' ? 'Malam' : 'Pagi';
    incompleteNote = `Data tanggal ${format(new Date(latestDate), 'dd MMM yyyy', { locale: idLocale })} belum lengkap (shift ${missingShift} belum tersedia)`;
  }
  
  return {
    shiftTypes,
    pagiCount,
    malamCount,
    isSingleShiftType,
    shiftLabel,
    isIncomplete,
    incompleteNote,
  };
}

// Generate shift summary note for PDF
function getShiftSummaryNote(analysis: ShiftAnalysis, logs: (OperationLog & { equipment_logs: EquipmentLog[] })[]): string {
  const parts: string[] = [];
  
  if (analysis.pagiCount > 0 && analysis.malamCount > 0) {
    parts.push(`${analysis.pagiCount} shift Pagi, ${analysis.malamCount} shift Malam`);
  } else if (analysis.pagiCount > 0) {
    parts.push(`${analysis.pagiCount} shift Pagi`);
  } else if (analysis.malamCount > 0) {
    parts.push(`${analysis.malamCount} shift Malam`);
  }
  
  return parts.join(', ');
}

// Generate partial data warning for single shift exports
function getPartialDataWarning(analysis: ShiftAnalysis): string[] {
  const warnings: string[] = [];
  
  if (analysis.isSingleShiftType) {
    const shiftName = analysis.shiftTypes[0] === 'pagi' ? 'Pagi' : 'Malam';
    warnings.push(`Data hanya dari shift ${shiftName}. Barging dan Stock Ore adalah akumulasi dari shift yang di-export saja.`);
    warnings.push(`Untuk data lengkap, export kedua shift (Pagi & Malam).`);
  }
  
  if (analysis.isIncomplete) {
    warnings.push(analysis.incompleteNote);
  }
  
  return warnings;
}

// Load image as base64 with dimensions
async function loadImageAsBase64(url: string): Promise<{ base64: string; width: number; height: number } | null> {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        // Create image to get dimensions
        const img = new Image();
        img.onload = () => {
          resolve({ base64, width: img.width, height: img.height });
        };
        img.onerror = () => resolve(null);
        img.src = base64;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// ============== EXCEL EXPORT ==============
export async function exportToXLSX(
  logs: (OperationLog & { equipment_logs: EquipmentLog[] })[],
  filename: string,
  options?: Partial<ExportOptions>,
  periodType: "daily" | "weekly" | "monthly" | "all" | "custom" = "custom"
) {
  const totals = calculateTotals(logs);
  const periodSubtitle = getPeriodSubtitle(logs);
  
  // Create workbook
  const wb = XLSX.utils.book_new();

  // ===== SHEET 1: RINGKASAN =====
  if (options?.includeSummary !== false) {
    const summaryData = [
      [""], // Empty row for logo space
      [""],
      [COMPANY_NAME],
      [getPeriodTitle(periodType)],
      [`Periode: ${periodSubtitle}`],
      [""],
      ["RINGKASAN PRODUKSI"],
      [""],
      ["Keterangan", "Nilai"],
      ["Total Mining", `${totals.totalMining.toLocaleString("id-ID")} ton`],
      ["Total Washing", `${totals.totalWashing.toLocaleString("id-ID")} ton`],
      ["Total Barging", `${totals.totalBarging.toLocaleString("id-ID")} ton`],
      ["Stock Ore Terakhir", `${totals.latestStockOre.toLocaleString("id-ID")} ton`],
      [""],
      ["Total Target (Mining)", `${totals.totalTarget.toLocaleString("id-ID")} ton`],
      ["Pencapaian Mining", `${totals.achievement.toFixed(1)}%`],
      [""],
      ["Total Jam Operasi", `${totals.totalHM.toFixed(2)} jam`],
      ["Total Pengisian BBM Unit Produksi", `${totals.totalFuelUsedProduction.toLocaleString("id-ID")} liter`],
      ["Jumlah Laporan", `${totals.logCount}`],
      [""],
      ["DATA CUACA"],
      ["Cuaca", "Jumlah Shift"],
      ...Object.entries(totals.weatherCount).map(([weather, count]) => [
        getWeatherText(weather),
        count.toString(),
      ]),
      [""],
      ["STATUS UNIT"],
      ["Status", "Jumlah"],
      ...Object.entries(totals.statusCount).map(([status, count]) => [
        getStatusLabel(status),
        count.toString(),
      ]),
    ];

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    
    // Set column widths
    wsSummary["!cols"] = [{ wch: 40 }, { wch: 25 }];
    
    // Merge cells for header
    wsSummary["!merges"] = [
      { s: { r: 2, c: 0 }, e: { r: 2, c: 1 } }, // Company name
      { s: { r: 3, c: 0 }, e: { r: 3, c: 1 } }, // Title
      { s: { r: 4, c: 0 }, e: { r: 4, c: 1 } }, // Period
    ];

    XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan");
  }

  // ===== SHEET 2: DETAIL HARIAN =====
  if (options?.includeTable !== false) {
    const headerRow = ["No", "Tanggal", "Shift", "Mining", "Washing", "Barging", "Stock Ore", "Target", "Capaian (%)", "Lokasi", "Cuaca", "Catatan"];
    
    const detailData = [
      [""],
      [COMPANY_NAME],
      ["DATA PRODUKSI HARIAN"],
      [`Periode: ${periodSubtitle}`],
      [""],
      headerRow,
      ...logs.map((log, index) => {
        const mining = log.mining_volume || 0;
        const achievement = log.production_target 
          ? ((mining / log.production_target) * 100).toFixed(1)
          : "-";
        
        // Combine auto_notes and notes, normalize to remove [AUTO] prefix
        const normalizedAutoNotes = normalizeNotes(log.auto_notes);
        const allNotes = [normalizedAutoNotes, log.notes].filter(Boolean).join(" | ");
        
        return [
          index + 1,
          format(new Date(log.date), "dd/MM/yyyy"),
          getShiftText(log.shift),
          log.mining_volume || 0,
          log.washing_volume || 0,
          log.barging_volume || 0,
          log.stock_ore || 0,
          log.production_target || 0,
          achievement,
          log.pit_location || "-",
          getWeatherText(log.weather),
          allNotes || "-",
        ];
      }),
      [""],
      ["TOTAL", "", "", totals.totalMining, totals.totalWashing, totals.totalBarging, totals.latestStockOre, totals.totalTarget, `${totals.achievement.toFixed(1)}%`, "", "", ""],
    ];

    const wsDetail = XLSX.utils.aoa_to_sheet(detailData);
    
    // Set column widths - updated for removed BBM columns
    wsDetail["!cols"] = [
      { wch: 5 },  // No
      { wch: 12 }, // Tanggal
      { wch: 8 },  // Shift
      { wch: 10 }, // Mining
      { wch: 10 }, // Washing
      { wch: 10 }, // Barging
      { wch: 12 }, // Stock Ore
      { wch: 10 }, // Target
      { wch: 10 }, // Capaian
      { wch: 15 }, // Lokasi
      { wch: 10 }, // Cuaca
      { wch: 40 }, // Catatan
    ];

    XLSX.utils.book_append_sheet(wb, wsDetail, "Detail Harian");
  }

  // ===== SHEET 3: DATA UNIT OPERASIONAL =====
  if (options?.includeEquipment !== false) {
    // Check if any equipment has vendor info
    const allEq = logs.flatMap(log => log.equipment_logs || []);
    const hasVendorData = allEq.some(eq => eq.vendor);
    
    const equipmentRows: (string | number)[][] = [];
    logs.forEach((log) => {
      log.equipment_logs?.forEach((eq) => {
        // PERBAIKAN: Jika ada data HM (hm_start/hm_end), tampilkan sebagai HM meskipun flag uses_hm = false
        // Ini menangani data lama yang tersimpan dengan uses_hm=false tapi sebenarnya punya data HM
        const usesHM = eq.uses_hm !== false || eq.hm_start != null || eq.hm_end != null || eq.hm_pending === true;
        const usesKM = eq.uses_km === true;
        const usesFuel = eq.uses_fuel !== false;
        const isPending = eq.hm_pending === true;
        
        let meterStart: string | number = "-";
        let meterEnd: string | number = "-";
        let totalDisplay: string | number = "-";
        
        if (usesKM) {
          // KM-based equipment
          const isKMPending = eq.km_pending === true;
          if (isKMPending) {
            meterStart = "Pending";
            meterEnd = "Pending";
            totalDisplay = "Pending";
          } else if (eq.km_start != null && eq.km_end != null && eq.km_start > 0 && eq.km_end > 0) {
            meterStart = eq.km_start;
            meterEnd = eq.km_end;
            const kmTotal = eq.km_end - eq.km_start;
            totalDisplay = kmTotal > 0 ? Number(kmTotal.toFixed(1)) : 0;
          } else {
            meterStart = eq.km_start || "-";
            meterEnd = eq.km_end || "-";
            totalDisplay = "-";
          }
        } else if (usesHM) {
          if (isPending) {
            meterStart = "Pending";
            meterEnd = "Pending";
            totalDisplay = "Pending";
          } else if (eq.hm_start != null && eq.hm_end != null && eq.hm_start > 0 && eq.hm_end > 0) {
            meterStart = eq.hm_start;
            meterEnd = eq.hm_end;
            const hmTotal = eq.hm_end - eq.hm_start;
            totalDisplay = hmTotal > 0 ? Number(hmTotal.toFixed(2)) : 0;
          } else {
            meterStart = eq.hm_start || "-";
            meterEnd = eq.hm_end || "-";
            totalDisplay = "-";
          }
        } else {
          meterStart = "-";
          meterEnd = "-";
          const duration = calcTimeDuration(eq.operating_start_time, eq.operating_end_time);
          totalDisplay = duration > 0 ? `${duration.toFixed(1)} jam` : "-";
        }
        
        // Handle fuel display
        const fuelDisplay = !usesFuel ? "-" : (eq.fuel_pending ? "Pending" : (eq.fuel_filled || 0));
        
        const baseRow = [
          format(new Date(log.date), "dd/MM/yyyy"),
          getShiftText(log.shift),
          eq.equipment_name,
          eq.equipment_code || "-",
        ];
        
        if (hasVendorData) {
          baseRow.push(eq.vendor || "-");
        }
        
        equipmentRows.push([
          ...baseRow,
          meterStart,
          meterEnd,
          totalDisplay,
          fuelDisplay,
          getStatusLabel(eq.status),
          eq.operator_name || "-",
          eq.notes || "-",
        ]);
      });
    });

    // Dynamic headers based on vendor data
    const headerRow = hasVendorData
      ? ["Tanggal", "Shift", "Nama Unit", "Kode", "Vendor", "Awal", "Akhir", "Total", "BBM Terisi", "Status", "Operator", "Catatan"]
      : ["Tanggal", "Shift", "Nama Unit", "Kode", "Awal", "Akhir", "Total", "BBM Terisi", "Status", "Operator", "Catatan"];
    
    const totalRowCells = hasVendorData
      ? ["TOTAL", "", "", "", "", "", "", `${totals.totalHM.toFixed(2)} jam`, `${totals.totalFuelUsed} L`, "", "", ""]
      : ["TOTAL", "", "", "", "", "", `${totals.totalHM.toFixed(2)} jam`, `${totals.totalFuelUsed} L`, "", "", ""];

    const equipmentData = [
      [""],
      [COMPANY_NAME],
      ["DATA OPERASIONAL"],
      [`Periode: ${periodSubtitle}`],
      [""],
      headerRow,
      ...equipmentRows,
      [""],
      totalRowCells,
    ];

    const wsEquipment = XLSX.utils.aoa_to_sheet(equipmentData);
    
    // Set column widths - adjust based on vendor presence
    wsEquipment["!cols"] = hasVendorData
      ? [
          { wch: 12 }, // Tanggal
          { wch: 8 },  // Shift
          { wch: 20 }, // Nama Alat
          { wch: 12 }, // Kode
          { wch: 12 }, // Vendor
          { wch: 10 }, // Awal
          { wch: 10 }, // Akhir
          { wch: 10 }, // Total
          { wch: 10 }, // BBM
          { wch: 12 }, // Status
          { wch: 15 }, // Operator
          { wch: 25 }, // Catatan
        ]
      : [
          { wch: 12 }, // Tanggal
          { wch: 8 },  // Shift
          { wch: 20 }, // Nama Alat
          { wch: 12 }, // Kode
          { wch: 12 }, // Awal
          { wch: 12 }, // Akhir
          { wch: 12 }, // Total
          { wch: 10 }, // BBM
          { wch: 12 }, // Status
          { wch: 15 }, // Operator
          { wch: 25 }, // Catatan
        ];

    XLSX.utils.book_append_sheet(wb, wsEquipment, "Data Operasional");
  }

  // Download file
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

// ============== PDF EXPORT ==============
export async function exportToPDF(
  logs: (OperationLog & { equipment_logs: EquipmentLog[] })[],
  filename: string,
  title: string,
  options?: Partial<ExportOptions>,
  periodType: "daily" | "weekly" | "monthly" | "all" | "custom" = "custom",
  chartImages?: string[] // Array of base64 chart images
) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let yPos = 15;

  const totals = calculateTotals(logs);
  const periodSubtitle = getPeriodSubtitle(logs);
  const shiftAnalysis = analyzeShifts(logs);
  
  // Dynamic section counter for proper lettering
  let sectionIndex = 0;
  const getNextSection = () => String.fromCharCode(65 + sectionIndex++); // A, B, C, ...

  // Try to load logo
  const logoData = await loadImageAsBase64(LOGO_URL);

  // ===== HEADER / KOP SURAT =====
  // Calculate header height for vertical centering
  const headerHeight = 22;
  
  // Date created and downloaded - TOP RIGHT corner, stacked vertically
  // Gunakan tanggal laporan (bukan created_at) untuk "Dibuat"
  const reportDates = logs.map(l => l.date).filter(Boolean).sort();
  const reportDate = reportDates.length > 0 ? new Date(reportDates[0]!) : new Date();
  
  doc.setFontSize(7);
  doc.setTextColor(100, 100, 100);
  const createdText = `Dibuat: ${format(reportDate, "dd MMM yyyy", { locale: idLocale })}`;
  const downloadedText = `Diunduh: ${format(new Date(), "dd MMM yyyy HH:mm", { locale: idLocale })}`;
  const dateBlockY = yPos + 10; // align vertically with the title block
  doc.text(createdText, pageWidth - margin, dateBlockY, { align: "right" });
  doc.text(downloadedText, pageWidth - margin, dateBlockY + 4, { align: "right" });

  // Logo - maintain aspect ratio, centered vertically within header area
  if (logoData) {
    try {
      const logoWidth = 22;
      const aspectRatio = logoData.height / logoData.width;
      const logoHeight = logoWidth * aspectRatio;
      const logoY = yPos + (headerHeight - logoHeight) / 2;
      doc.addImage(logoData.base64, "WEBP", margin, logoY, logoWidth, logoHeight);
    } catch {
      // Fallback if logo fails
    }
  }

  // Company name and title - centered
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 58, 95);
  doc.text(COMPANY_NAME, pageWidth / 2, yPos + 7, { align: "center" });

  doc.setFontSize(12);
  doc.text(getPeriodTitle(periodType), pageWidth / 2, yPos + 14, { align: "center" });

  yPos += headerHeight + 2;

  // Separator line
  doc.setDrawColor(30, 58, 95);
  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 5;

  // Period label (blue) - below separator with shift summary
  doc.setFontSize(10);
  doc.setTextColor(59, 130, 246); // Blue color
  const shiftSummary = getShiftSummaryNote(shiftAnalysis, logs);
  const periodText = shiftSummary ? `Periode: ${periodSubtitle} (${shiftSummary})` : `Periode: ${periodSubtitle}`;
  doc.text(periodText, pageWidth / 2, yPos, { align: "center" });
  yPos += 4;
  
  // Add partial data warning if single shift type
  const partialWarnings = getPartialDataWarning(shiftAnalysis);
  if (partialWarnings.length > 0) {
    doc.setFontSize(8);
    doc.setTextColor(180, 83, 9); // Amber color for warning
    doc.text(`* ${partialWarnings[0]}`, pageWidth / 2, yPos, { align: "center" });
    yPos += 4;
  }
  
  yPos += 4;

  // ===== DYNAMIC SECTIONS =====
  
  // A. RINGKASAN PRODUKSI
  if (options?.includeSummary !== false) {
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 95);
    doc.text(`${getNextSection()}. RINGKASAN PRODUKSI`, margin, yPos);
    yPos += 5;

    // Calculate target per shift for context
    const shiftCount = logs.length;
    const targetPerShift = shiftCount > 0 ? (totals.totalTarget / shiftCount) : 0;
    
    // Format: 2 kolom - Keterangan | Nilai (dengan detail di kanan dalam cell yang sama)
    autoTable(doc, {
      startY: yPos,
      head: [["Keterangan", "Nilai"]],
      body: [
        ["Total Mining", `${totals.totalMining.toLocaleString("id-ID")} ton`],
        ["Total Washing", `${totals.totalWashing.toLocaleString("id-ID")} ton`],
        ["Total Barging", `${totals.totalBarging.toLocaleString("id-ID")} ton`],
        ["Stock Ore Terakhir", `${totals.latestStockOre.toLocaleString("id-ID")} ton`],
        ["Total Target (Mining)", `${totals.totalTarget.toLocaleString("id-ID")} ton`],
        ["Pencapaian Mining", `${totals.achievement.toFixed(1)}%`],
        ["Total Pengisian BBM Alat Produksi", `${totals.totalFuelUsedProduction.toLocaleString("id-ID")} liter`],
        ["Total Jam Operasi", `${totals.totalHM.toFixed(2)} jam`],
      ],
      theme: "grid",
      headStyles: {
        fillColor: HEADER_BG,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 9,
        halign: "center",
      },
      bodyStyles: {
        fontSize: 9,
      },
      alternateRowStyles: {
        fillColor: [245, 247, 250],
      },
      columnStyles: {
        0: { cellWidth: 55 },           // Keterangan - rata kiri
        1: { cellWidth: 50, halign: "left" }, // Nilai - rata kiri
      },
      tableWidth: 105,
      margin: { left: margin, right: margin },
      didDrawCell: (data) => {
        // Add details in smaller text for specific rows
        if (data.section === "body" && data.column.index === 1) {
          const rowIndex = data.row.index;
          let detailText = "";
          
          if (rowIndex === 4) { // Total Target row
            detailText = `(${shiftCount} shift x ${targetPerShift.toLocaleString("id-ID", { maximumFractionDigits: 0 })} ton/shift)`;
          } else if (rowIndex === 5) { // Pencapaian Mining row
            detailText = `(${totals.totalMining.toLocaleString("id-ID")} / ${totals.totalTarget.toLocaleString("id-ID")} ton)`;
          }
          
          if (detailText) {
            const cell = data.cell;
            doc.setFontSize(7);
            doc.setTextColor(120, 120, 120);
            doc.text(detailText, cell.x + cell.width - 2, cell.y + cell.height / 2 + 3, { align: "right" });
          }
        }
      },
    });

    yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // B. DATA PRODUKSI HARIAN
  if (options?.includeTable !== false && logs.length > 0) {
    // Check if we need new page
    if (yPos > pageHeight - 60) {
      doc.addPage();
      yPos = 20;
    }

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 95);
    doc.text(`${getNextSection()}. DATA PRODUKSI HARIAN`, margin, yPos);
    yPos += 5;

    // Group logs by date for merging Barging/Stock
    const logsByDate: Record<string, typeof logs> = {};
    logs.forEach((log) => {
      if (!logsByDate[log.date]) logsByDate[log.date] = [];
      logsByDate[log.date].push(log);
    });

    const tableBody: (string | { content: string; rowSpan?: number })[][] = [];
    
    Object.entries(logsByDate)
      .sort(([dateA], [dateB]) => new Date(dateA).getTime() - new Date(dateB).getTime())
      .forEach(([date, dateLogs]) => {
        // Sort: pagi first, then malam
        const sortedLogs = [...dateLogs].sort((a, b) => 
          a.shift === 'pagi' ? -1 : b.shift === 'pagi' ? 1 : 0
        );
        const hasTwoShifts = sortedLogs.length >= 2;
        
        // Calculate daily totals for Barging and Stock (use latest stock)
        const dailyBarging = sortedLogs.reduce((sum, log) => sum + (log.barging_volume || 0), 0);
        const latestStock = sortedLogs[sortedLogs.length - 1]?.stock_ore || 0;

        sortedLogs.forEach((log, idx) => {
          const isFirst = idx === 0;
          const mining = log.mining_volume || 0;
          const target = log.production_target || 0;
          const achievement = target > 0
            ? ((mining / target) * 100).toFixed(1) + "%"
            : "-";
          
          // For merged cells (Barging & Stock), second row should NOT include those columns
          // jspdf-autotable expects spanned cells to be omitted from subsequent rows
          if (hasTwoShifts && !isFirst) {
            // Second row (Malam): skip Barging and Stock columns (already merged from row 1)
            tableBody.push([
              format(new Date(log.date), "dd/MM"),
              getShiftText(log.shift),
              (log.mining_volume || 0).toLocaleString("id-ID"),
              (log.washing_volume || 0).toLocaleString("id-ID"),
              target > 0 ? target.toLocaleString("id-ID") : "-",
              // Barging and Stock are SKIPPED - merged from first row
              achievement,
              getWeatherCompact(log),
            ]);
          } else {
            // First row or single shift: include all columns
            tableBody.push([
              format(new Date(log.date), "dd/MM"),
              getShiftText(log.shift),
              (log.mining_volume || 0).toLocaleString("id-ID"),
              (log.washing_volume || 0).toLocaleString("id-ID"),
              target > 0 ? target.toLocaleString("id-ID") : "-",
              hasTwoShifts 
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                ? { content: dailyBarging.toLocaleString("id-ID"), rowSpan: 2, styles: { valign: 'middle' } } as any
                : (log.barging_volume || 0).toLocaleString("id-ID"),
              hasTwoShifts 
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                ? { content: latestStock.toLocaleString("id-ID"), rowSpan: 2, styles: { valign: 'middle' } } as any
                : (log.stock_ore || 0).toLocaleString("id-ID"),
              achievement,
              getWeatherCompact(log),
            ]);
          }
        });
      });

    autoTable(doc, {
      startY: yPos,
      head: [["Tgl", "Shift", "Mining", "Washing", "Target", "Barging", "Stock", "Capaian", "Cuaca"]],
      body: tableBody,
      foot: [[
        { content: "TOTAL", colSpan: 2, styles: { halign: "center", fontStyle: "bold" } }, 
        totals.totalMining.toLocaleString("id-ID"), 
        totals.totalWashing.toLocaleString("id-ID"),
        totals.totalTarget.toLocaleString("id-ID"),
        totals.totalBarging.toLocaleString("id-ID"), 
        totals.latestStockOre.toLocaleString("id-ID"),
        `${totals.achievement.toFixed(1)}%`, 
        (() => { const totalMm = getTotalPrecipitation(logs); return totalMm > 0 ? `${totalMm.toFixed(1).replace(/\.0$/, '')}mm` : ""; })()
      ]],
      theme: "grid",
      headStyles: {
        fillColor: HEADER_BG,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8,
        halign: "center",
      },
      bodyStyles: {
        fontSize: 8,
        halign: "center",
      },
      footStyles: {
        fillColor: [30, 58, 95],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8,
        halign: "center",
      },
      alternateRowStyles: {
        fillColor: [250, 251, 252],
      },
      margin: { left: margin, right: margin },
      showFoot: "lastPage",
      rowPageBreak: "auto",
      columnStyles: {
        8: { cellWidth: 24 }, // Cuaca column - wider for compact format
      },
      didParseCell: (data) => {
        // Vertical center merged cells (Barging & Stock Ore columns - now at index 5 and 6)
        if (data.section === 'body' && (data.column.index === 5 || data.column.index === 6)) {
          if (data.cell.rowSpan && data.cell.rowSpan > 1) {
            data.cell.styles.valign = 'middle';
          }
        }
      },
    });

    yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;

    // Footnote: weather abbreviation legend
    doc.setFontSize(6);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(140, 140, 140);
    doc.text("Ket: C=Cerah, H=Hujan, HL=Hujan Lebat (jam) | mm=curah hujan", margin, yPos);
    yPos += 6;
  }

  // C. DATA OPERASIONAL
  if (options?.includeEquipment !== false) {
    const allEquipmentRaw = logs.flatMap((log) => 
      (log.equipment_logs || []).map((eq) => ({
        ...eq,
        date: log.date,
        shift: log.shift,
      }))
    );
    
    // Sort equipment by category: DT > EXC > GD > Support (CPT, MG, etc.) > Lainnya
    const allEquipment = sortEquipmentByCategory(allEquipmentRaw);
    
    // Pisahkan: Tabel 1 = Alat Produksi, Tabel 2 = Unit Pendukung & Pengisian BBM
    // Prioritas: gunakan is_production dari equipment_logs jika ada, jika tidak fallback ke uses_hm/uses_km
    const productionEquipment = allEquipment.filter(eq => {
      // Jika is_production ada di log, gunakan itu
      if (typeof (eq as { is_production?: boolean }).is_production === 'boolean') {
        return (eq as { is_production?: boolean }).is_production === true;
      }
      // Fallback: equipment dengan HM atau KM masuk Tabel 1
      return eq.uses_hm !== false || eq.uses_km === true;
    });
    const fuelOnlyEquipment = allEquipment.filter(eq => {
      // Jika is_production ada di log, gunakan itu
      if (typeof (eq as { is_production?: boolean }).is_production === 'boolean') {
        return (eq as { is_production?: boolean }).is_production === false;
      }
      // Fallback: equipment tanpa HM dan tanpa KM masuk Tabel 2
      return eq.uses_hm === false && eq.uses_km !== true;
    });
    
    // Count untuk footnote - use UNIQUE equipment count for production equipment
    const totalDataOperasional = allEquipment.length;
    
    // Get unique equipment count for PDF label
    const productionEquipmentForCount = productionEquipment.map(eq => ({
      equipment_name: eq.equipment_name,
      equipment_code: eq.equipment_code || '',
      uses_hm: eq.uses_hm,
      uses_km: eq.uses_km,
      status: eq.status as 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-',
      is_production: true,
      hm_start: eq.hm_start ?? '',
      hm_end: eq.hm_end ?? '',
      fuel_used: eq.fuel_filled ?? '',
      operator_name: eq.operator_name ?? '',
      notes: eq.notes ?? '',
    }));
    const uniqueAlatProduksi = getUniqueEquipmentCount(productionEquipmentForCount, true);
    const totalDataAlat = productionEquipment.length; // Total entries (may include same equipment multiple times)

    if (allEquipment.length > 0) {
      // Check if we need new page
      if (yPos > pageHeight - 60) {
        doc.addPage();
        yPos = 20;
      }

      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 58, 95);
      doc.text(`${getNextSection()}. DATA OPERASIONAL`, margin, yPos);
      yPos += 5;
      
      // Hitung breakdown per shift untuk Tabel 1
      const pagiProdCount = productionEquipment.filter(eq => eq.shift === 'pagi').length;
      const malamProdCount = productionEquipment.filter(eq => eq.shift === 'malam').length;
      
      // Filter Tabel 2 untuk hanya entry yang punya data (BBM > 0 atau ada catatan)
      const fuelOnlyEquipmentFiltered = fuelOnlyEquipment.filter(eq => {
        const hasFuel = eq.fuel_filled && eq.fuel_filled > 0;
        const hasNotes = eq.notes && eq.notes.trim().length > 0;
        return hasFuel || hasNotes;
      });
      
      // Cek apakah Tabel 2 akan ditampilkan
      const shouldShowTable2 = options?.includeTable2 === true && fuelOnlyEquipmentFiltered.length > 0;
      
      // Subtitle untuk Tabel 1 dengan breakdown shift
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(60, 60, 60);
      const shiftBreakdownProd = pagiProdCount > 0 && malamProdCount > 0 
        ? ` (Pagi: ${pagiProdCount}, Malam: ${malamProdCount})`
        : pagiProdCount > 0 ? ` (Pagi: ${pagiProdCount})` : ` (Malam: ${malamProdCount})`;
      
      // Label Tabel 1: show unique unit count, with total data count if different
      const dataCountNote = totalDataAlat !== uniqueAlatProduksi ? ` - ${totalDataAlat} data` : '';
      const table1Label = shouldShowTable2 
        ? `Tabel 1: Data Unit Produksi - ${uniqueAlatProduksi} unit${dataCountNote}${shiftBreakdownProd}`
        : `Data Unit Produksi - ${uniqueAlatProduksi} unit${dataCountNote}${shiftBreakdownProd}`;
      doc.text(table1Label, margin, yPos);
      yPos += 4;

      // Check if any equipment has vendor info or KM data
      const hasVendorData = productionEquipment.some(eq => eq.vendor);
      const hasKMData = productionEquipment.some(eq => eq.uses_km === true);
      
      // TABEL 1: ALAT PRODUKSI (HM/KM)
      // Check equipment mode: 'summary' = aggregated per unit, 'detail' = per shift
      const equipmentMode = (options as { equipmentMode?: 'summary' | 'detail' })?.equipmentMode || 'summary';
      
      if (productionEquipment.length > 0) {
        if (equipmentMode === 'summary') {
          // ==========================================
          // SUMMARY MODE: Agregasi per unit (1 halaman)
          // ==========================================
          interface EquipmentSummary {
            name: string;
            code: string;
            vendor: string;
            totalHM: number;
            totalKM: number;
            totalFuel: number;
            operasiCount: number;
            standbyCount: number;
            breakdownCount: number;
            maintenanceCount: number;
            shiftCount: number;
            operators: Set<string>;
          }
          
          const summaryMap = new Map<string, EquipmentSummary>();
          
          productionEquipment.forEach((eq) => {
            const key = (eq.equipment_code || eq.equipment_name).toLowerCase().trim();
            const existing = summaryMap.get(key);
            
            // Calculate HM for this entry - FIX: Ignore negative values (data entry errors)
            let hmThisEntry = 0;
            if (eq.uses_hm !== false && !eq.hm_pending) {
              const hmDiff = (eq.hm_end || 0) - (eq.hm_start || 0);
              // Only count positive values (negative = data entry error)
              hmThisEntry = hmDiff > 0 ? hmDiff : 0;
            } else if (eq.operating_start_time && eq.operating_end_time) {
              hmThisEntry = calcTimeDuration(eq.operating_start_time, eq.operating_end_time);
            }
            
            // Calculate KM for this entry - FIX: Ignore negative values (data entry errors)
            let kmThisEntry = 0;
            if (eq.uses_km === true && !eq.km_pending) {
              const kmDiff = (eq.km_end || 0) - (eq.km_start || 0);
              // Only count positive values (negative = data entry error)
              kmThisEntry = kmDiff > 0 ? kmDiff : 0;
            }
            
            // Calculate fuel for this entry
            let fuelThisEntry = 0;
            if (eq.uses_fuel !== false && !eq.fuel_pending) {
              fuelThisEntry = eq.fuel_filled || 0;
            }
            
            if (existing) {
              existing.totalHM += hmThisEntry;
              existing.totalKM += kmThisEntry;
              existing.totalFuel += fuelThisEntry;
              existing.shiftCount += 1;
              if (eq.status === 'operasi') existing.operasiCount += 1;
              if (eq.status === 'standby') existing.standbyCount += 1;
              if (eq.status === 'breakdown') existing.breakdownCount += 1;
              if (eq.status === 'maintenance') existing.maintenanceCount += 1;
              if (eq.operator_name) existing.operators.add(eq.operator_name);
            } else {
              summaryMap.set(key, {
                name: eq.equipment_name,
                code: eq.equipment_code || '-',
                vendor: eq.vendor || '-',
                totalHM: hmThisEntry,
                totalKM: kmThisEntry,
                totalFuel: fuelThisEntry,
                operasiCount: eq.status === 'operasi' ? 1 : 0,
                standbyCount: eq.status === 'standby' ? 1 : 0,
                breakdownCount: eq.status === 'breakdown' ? 1 : 0,
                maintenanceCount: eq.status === 'maintenance' ? 1 : 0,
                shiftCount: 1,
                operators: new Set(eq.operator_name ? [eq.operator_name] : []),
              });
            }
          });
          
          // Build summary table body
          const summaryData = Array.from(summaryMap.values());
          const summaryBody = summaryData.map((eq) => {
            // Build status summary - FIX: Format lebih readable dengan separator yang jelas
            const statusParts: string[] = [];
            if (eq.operasiCount > 0) statusParts.push(`Op:${eq.operasiCount}`);
            if (eq.standbyCount > 0) statusParts.push(`Sb:${eq.standbyCount}`);
            if (eq.breakdownCount > 0) statusParts.push(`Bd:${eq.breakdownCount}`);
            if (eq.maintenanceCount > 0) statusParts.push(`Mt:${eq.maintenanceCount}`);
            const statusSummary = statusParts.join(' | ') || '-';
            
            // Get first operator or count if multiple
            const operatorDisplay = eq.operators.size === 0 ? '-' 
              : eq.operators.size === 1 ? Array.from(eq.operators)[0]
              : `${eq.operators.size} operator`;
            
            const row: string[] = [
              eq.name,
              eq.code,
            ];
            
            if (hasVendorData) row.push(eq.vendor);
            row.push(eq.totalHM > 0 ? eq.totalHM.toFixed(2) : '-');
            if (hasKMData) row.push(eq.totalKM > 0 ? eq.totalKM.toFixed(1) : '-');
            row.push(
              eq.totalFuel > 0 ? eq.totalFuel.toLocaleString('id-ID') : '-',
              statusSummary,
              eq.shiftCount.toString(),
              operatorDisplay
            );
            
            return row;
          });
          
          // Build header
          const headerRow: string[] = ["Unit", "Kode"];
          if (hasVendorData) headerRow.push("Vendor");
          headerRow.push("Total HM");
          if (hasKMData) headerRow.push("Total KM");
          headerRow.push("Total BBM", "Status", "Shift", "Operator");
          
          // Build footer with totals
          const totalHMAll = summaryData.reduce((s, e) => s + e.totalHM, 0);
          const totalKMAll = summaryData.reduce((s, e) => s + e.totalKM, 0);
          const totalFuelAll = summaryData.reduce((s, e) => s + e.totalFuel, 0);
          const totalShifts = summaryData.reduce((s, e) => s + e.shiftCount, 0);
          
          const footerRow: string[] = ["TOTAL", `${summaryData.length} unit`];
          if (hasVendorData) footerRow.push("");
          footerRow.push(totalHMAll.toFixed(2));
          if (hasKMData) footerRow.push(totalKMAll.toFixed(1));
          footerRow.push(
            totalFuelAll.toLocaleString('id-ID'),
            "",
            totalShifts.toString(),
            ""
          );
          
          autoTable(doc, {
            startY: yPos,
            head: [headerRow],
            body: summaryBody,
            foot: [footerRow],
            theme: "grid",
            headStyles: {
              fillColor: HEADER_BG,
              textColor: [255, 255, 255],
              fontStyle: "bold",
              fontSize: 8,
              halign: "center",
            },
            bodyStyles: {
              fontSize: 8,
              halign: "center",
            },
            footStyles: {
              fillColor: [30, 58, 95],
              textColor: [255, 255, 255],
              fontStyle: "bold",
              fontSize: 8,
              halign: "center",
            },
            alternateRowStyles: {
              fillColor: [250, 251, 252],
            },
            columnStyles: {
              0: { halign: "left" }, // Alat name
              [headerRow.indexOf("Status")]: { cellWidth: 32, halign: "center" }, // Status column wider
              [headerRow.length - 1]: { halign: "left" }, // Operator
            },
            margin: { left: margin, right: margin },
            showFoot: "lastPage",
          });
          
          yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;
          
          // Add legend for status abbreviations
          doc.setFontSize(7);
          doc.setTextColor(100, 100, 100);
          const legendText = "Keterangan Status: Op = Operasi, Sb = Standby, Bd = Breakdown, Mt = Maintenance";
          doc.text(legendText, margin, yPos);
          yPos += 8;
          
        } else {
          // ==========================================
          // DETAIL MODE: Per shift (original behavior)
          // ==========================================
          const equipmentBody = productionEquipment.map((eq) => {
            // PERBAIKAN: Jika ada data HM, tampilkan meskipun uses_hm flag = false
            const usesHM = eq.uses_hm !== false || eq.hm_start != null || eq.hm_end != null || eq.hm_pending === true;
            const usesKM = eq.uses_km === true;
            const usesFuel = eq.uses_fuel !== false; // default true for backward compat
            const isPending = eq.hm_pending === true;
            
            // HM values
            let hmStart = "-";
            let hmEnd = "-";
            let hmTotal = "-";
            
            if (usesHM) {
              if (isPending) {
                hmStart = "Pending";
                hmEnd = "Pending";
                hmTotal = "Pending";
              } else if (eq.hm_start != null && eq.hm_end != null && eq.hm_start > 0 && eq.hm_end > 0) {
                hmStart = `${eq.hm_start}`;
                hmEnd = `${eq.hm_end}`;
                const hmTotalVal = eq.hm_end - eq.hm_start;
                hmTotal = hmTotalVal > 0 ? hmTotalVal.toFixed(2) : "-";
              } else {
                hmStart = eq.hm_start ? `${eq.hm_start}` : "-";
                hmEnd = eq.hm_end ? `${eq.hm_end}` : "-";
                hmTotal = "-";
              }
            } else if (!usesKM) {
              // Non-HM/KM equipment: show duration from operating times
              const duration = calcTimeDuration(eq.operating_start_time, eq.operating_end_time);
              hmTotal = duration > 0 ? `${duration.toFixed(1)}j` : "-";
            }
            
            // KM values - also check km_pending
            let kmStart = "-";
            let kmEnd = "-";
            let kmTotal = "-";
            const isKMPending = eq.km_pending === true;
            
            if (usesKM) {
              if (isKMPending) {
                kmStart = "Pending";
                kmEnd = "Pending";
                kmTotal = "Pending";
              } else if (eq.km_start != null && eq.km_end != null && eq.km_start > 0 && eq.km_end > 0) {
                kmStart = `${eq.km_start}`;
                kmEnd = `${eq.km_end}`;
                const kmTotalVal = eq.km_end - eq.km_start;
                kmTotal = kmTotalVal > 0 ? kmTotalVal.toFixed(1) : "-";
              } else {
                kmStart = eq.km_start ? `${eq.km_start}` : "-";
                kmEnd = eq.km_end ? `${eq.km_end}` : "-";
                kmTotal = "-";
              }
            }
            
            // Handle fuel display
            const fuelDisplay = !usesFuel ? "-" : (eq.fuel_pending ? "Pending" : (eq.fuel_filled ? `${eq.fuel_filled}` : "-"));
            
            // Build row based on available data
            const baseRow: string[] = [
              format(new Date(eq.date), "dd/MM"),
              getShiftText(eq.shift),
              eq.equipment_name,
              eq.equipment_code || "-",
            ];
            
            if (hasVendorData) {
              baseRow.push(eq.vendor || "-");
            }
            
            // Add HM columns
            baseRow.push(hmStart, hmEnd, hmTotal);
            
            // Add KM columns if any equipment uses KM
            if (hasKMData) {
              baseRow.push(kmStart, kmEnd, kmTotal);
            }
            
            // Add remaining columns
            baseRow.push(fuelDisplay, getStatusLabel(eq.status), eq.operator_name || "-");
            
            return baseRow;
          });

          // Dynamic headers based on available data
          const headerRow: string[] = ["Tgl", "Shift", "Unit", "Kode"];
          if (hasVendorData) headerRow.push("Vendor");
          headerRow.push("HM Awal", "HM Akhir", "HM Total");
          if (hasKMData) headerRow.push("KM Awal", "KM Akhir", "KM Total");
          headerRow.push("BBM Terisi", "Status", "Operator");
          
          const tableHead = [headerRow];
          
          // Calculate total KM
          const totalKM = productionEquipment.reduce((sum, eq) => {
            if (eq.uses_km && !eq.km_pending && eq.km_start != null && eq.km_end != null && eq.km_start > 0 && eq.km_end > 0) {
              const diff = eq.km_end - eq.km_start;
              return diff > 0 ? sum + diff : sum;
            }
            return sum;
          }, 0);
          
          // Calculate total HM from production equipment only
          const totalHMProduction = productionEquipment.reduce((sum, eq) => {
            if (eq.uses_hm !== false && !eq.hm_pending && eq.hm_start != null && eq.hm_end != null && eq.hm_start > 0 && eq.hm_end > 0) {
              const diff = eq.hm_end - eq.hm_start;
              return diff > 0 ? sum + diff : sum;
            }
            return sum;
          }, 0);
          
          // Calculate total fuel from production equipment only
          const totalFuelProduction = productionEquipment.reduce((sum, eq) => {
            if (eq.uses_fuel !== false && !eq.fuel_pending) {
              return sum + (eq.fuel_filled || 0);
            }
            return sum;
          }, 0);
          
          // Build footer row
          const footerRow: string[] = [];
          const baseFooterCols = hasVendorData ? 5 : 4;
          for (let i = 0; i < baseFooterCols; i++) footerRow.push("");
          footerRow.push("", "TOTAL", `${totalHMProduction.toFixed(2)}`);
          if (hasKMData) {
            footerRow.push("", "TOTAL", `${totalKM.toFixed(1)}`);
          }
          footerRow.push(`${totalFuelProduction.toLocaleString("id-ID")}`, "", "");
          
          const tableFoot = [footerRow];
          
          // Dynamic column styles - alat name and operator left aligned
          const alatColIdx = 2;
          const operatorColIdx = hasVendorData 
            ? (hasKMData ? 13 : 10) 
            : (hasKMData ? 12 : 9);
          const columnStyles: Record<number, { halign: "left" | "center" | "right" }> = {
            [alatColIdx]: { halign: "left" },
            [operatorColIdx]: { halign: "left" },
          };
          if (hasVendorData) {
            columnStyles[4] = { halign: "left" };
          }

          autoTable(doc, {
            startY: yPos,
            head: tableHead,
            body: equipmentBody,
            foot: tableFoot,
            theme: "grid",
            headStyles: {
              fillColor: HEADER_BG,
              textColor: [255, 255, 255],
              fontStyle: "bold",
              fontSize: 7,
              halign: "center",
            },
            bodyStyles: {
              fontSize: 7,
              halign: "center",
            },
            footStyles: {
              fillColor: [30, 58, 95],
              textColor: [255, 255, 255],
              fontStyle: "bold",
              fontSize: 7,
              halign: "center",
            },
            alternateRowStyles: {
              fillColor: [250, 251, 252],
            },
            columnStyles,
            margin: { left: margin, right: margin },
            showFoot: "lastPage",
            rowPageBreak: "auto",
          });

          yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
        }
      }
      
      // Jarak antar tabel
      yPos += 5;
      
      // TABEL 2: UNIT PENDUKUNG & PENGISIAN BBM (fuel-only equipment)
      // Hanya tampilkan jika option includeTable2 = true dan ada data yang valid
      if (options?.includeTable2 === true && fuelOnlyEquipmentFiltered.length > 0) {
        // Check if we need new page
        if (yPos > pageHeight - 50) {
          doc.addPage();
          yPos = 20;
        }
        
        // Hitung breakdown per shift untuk Tabel 2
        const pagiOtherCount = fuelOnlyEquipmentFiltered.filter(eq => eq.shift === 'pagi').length;
        const malamOtherCount = fuelOnlyEquipmentFiltered.filter(eq => eq.shift === 'malam').length;
        
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(60, 60, 60);
        const shiftBreakdownOther = pagiOtherCount > 0 && malamOtherCount > 0 
          ? ` (Pagi: ${pagiOtherCount}, Malam: ${malamOtherCount})`
          : pagiOtherCount > 0 ? ` (Pagi: ${pagiOtherCount})` : ` (Malam: ${malamOtherCount})`;
        doc.text(`Tabel 2: Unit Pendukung & lainnya - ${fuelOnlyEquipmentFiltered.length} unit${shiftBreakdownOther}`, margin, yPos);
        yPos += 4;
        
        const fuelOnlyBody = fuelOnlyEquipmentFiltered.map((eq) => {
          const fuelDisplay = eq.fuel_pending ? "Pending" : (eq.fuel_filled ? `${eq.fuel_filled}` : "-");
          
          return [
            format(new Date(eq.date), "dd/MM"),
            getShiftText(eq.shift),
            eq.equipment_name,
            eq.equipment_code || "-",
            fuelDisplay,
            eq.notes ? sanitizePdfText(eq.notes) : "-",
          ];
        });
        
        // Calculate total fuel from filtered fuel-only equipment
        const totalFuelOther = fuelOnlyEquipmentFiltered.reduce((sum, eq) => {
          if (!eq.fuel_pending) {
            return sum + (eq.fuel_filled || 0);
          }
          return sum;
        }, 0);
        
        autoTable(doc, {
          startY: yPos,
          head: [["Tgl", "Shift", "Unit", "Kode", "BBM (L)", "Catatan"]],
          body: fuelOnlyBody,
          foot: [["", "", "", "TOTAL", `${totalFuelOther.toLocaleString("id-ID")} L`, ""]],
          theme: "grid",
          headStyles: {
            fillColor: [100, 116, 139], // Slate color untuk beda dari tabel produksi
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 8,
            halign: "center",
          },
          bodyStyles: {
            fontSize: 8,
            halign: "center",
          },
          footStyles: {
            fillColor: [100, 116, 139],
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 8,
            halign: "center",
          },
          alternateRowStyles: {
            fillColor: [248, 250, 252],
          },
          columnStyles: {
            2: { halign: "left" },
            5: { halign: "left" },
          },
          margin: { left: margin, right: margin },
          tableWidth: 140,
        });

        yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
      }
    }
    
    // BREAKDOWN STATUS SECTION - REMOVED
    // Info breakdown sudah terlihat di kolom Status pada tabel "DATA ALAT BERAT"
  }

  // D. DATA CUACA - Now uses weatherHoursCount for accurate display
  if (options?.includeWeather !== false && Object.keys(totals.weatherHoursCount).length > 0) {
    // Check if we need new page
    if (yPos > pageHeight - 50) {
      doc.addPage();
      yPos = 20;
    }

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 95);
    doc.text(`${getNextSection()}. REKAPITULASI CUACA`, margin, yPos);
    yPos += 5;

    // Calculate total hours for percentage
    const totalWeatherHours = Object.values(totals.weatherHoursCount).reduce((sum, h) => sum + h, 0);

    // Use weatherHoursCount for accurate display (hours instead of shift count)
    const weatherBody = Object.entries(totals.weatherHoursCount)
      .filter(([, hours]) => hours > 0) // Only show weather types with actual hours
      .map(([weather, hours]) => [
        getWeatherText(weather),
        `${hours.toFixed(1)} jam`,
        `${((hours / totalWeatherHours) * 100).toFixed(1)}%`,
      ]);

    autoTable(doc, {
      startY: yPos,
      head: [["Cuaca", "Durasi", "Persentase"]],
      body: weatherBody,
      theme: "grid",
      headStyles: {
        fillColor: HEADER_BG,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 9,
        halign: "center",
      },
      bodyStyles: {
        fontSize: 9,
        halign: "center",
      },
      margin: { left: margin, right: margin },
      tableWidth: 100,
    });

    yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // E. CATATAN & KENDALA - Filter only from production equipment (Table 1)
  const allNotes = logs.filter((l) => l.notes || l.auto_notes).map((l) => {
    // Re-generate auto_notes based on Table 1 UNIQUE equipment
    const productionEquipment = (l.equipment_logs || []).filter(eq => {
      if (typeof eq.is_production === 'boolean') {
        return eq.is_production === true;
      }
      // Fallback: equipment with HM or KM is production
      return eq.uses_hm !== false || eq.uses_km === true;
    });
    
    // Convert to EquipmentLogInput for unique count
    const equipmentForCount = productionEquipment.map(eq => ({
      equipment_name: eq.equipment_name,
      equipment_code: eq.equipment_code || '',
      uses_hm: eq.uses_hm,
      uses_km: eq.uses_km,
      status: eq.status as 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-',
      is_production: true,
      hm_start: eq.hm_start ?? '',
      hm_end: eq.hm_end ?? '',
      fuel_used: eq.fuel_filled ?? '',
      operator_name: eq.operator_name ?? '',
      notes: eq.notes ?? '',
    }));
    
    const uniqueAlatCount = getUniqueEquipmentCount(equipmentForCount, true);
    const operasiCount = productionEquipment.filter(e => e.status === 'operasi').length;
    const standbyCount = productionEquipment.filter(e => e.status === 'standby').length;
    const breakdownCount = productionEquipment.filter(e => e.status === 'breakdown').length;
    const maintenanceCount = productionEquipment.filter(e => e.status === 'maintenance').length;
    
    // Always re-generate Ringkasan from equipment data (don't rely on stale auto_notes)
    const statusParts: string[] = [];
    if (operasiCount > 0) statusParts.push(`${operasiCount} Operasi`);
    if (standbyCount > 0) statusParts.push(`${standbyCount} Standby`);
    if (breakdownCount > 0) statusParts.push(`${breakdownCount} Breakdown`);
    if (maintenanceCount > 0) statusParts.push(`${maintenanceCount} Maintenance`);
    
    const freshRingkasan = `Ringkasan: ${uniqueAlatCount} Unit Produksi (${statusParts.join(', ')})`;
    
    let filteredAutoNote = l.auto_notes || '';
    if (filteredAutoNote) {
      // Replace existing Ringkasan pattern with fresh data
      if (/Ringkasan:/.test(filteredAutoNote)) {
        filteredAutoNote = filteredAutoNote.replace(
          /Ringkasan:.*?(\d+\s*(Data Operasional|Alat Produksi|Unit Produksi|Unit).*?)?(\(.*?\))?/g,
          freshRingkasan
        );
      } else {
        // Prepend Ringkasan if not present in auto_notes
        filteredAutoNote = freshRingkasan + '\n' + filteredAutoNote;
      }
    } else if (productionEquipment.length > 0) {
      // No auto_notes at all but we have equipment data - generate from scratch
      filteredAutoNote = freshRingkasan;
    }
    
    // Re-generate "Cuaca shift:" from Weather Timeline in notes (if available)
    const timelineMatch = (l.notes || '').match(/\[Weather Timeline:\s*([^\]]+)\]/);
    if (timelineMatch) {
      const segments = timelineMatch[1].split(',').map(s => s.trim()).filter(Boolean);
      const weatherDurations: Record<string, number> = {};
      for (const segment of segments) {
        const parts = segment.split(':');
        if (parts.length < 4) continue;
        const weatherType = parts[0];
        const startH = parseInt(parts[1]);
        const startM = parseInt(parts[2].split('-')[0]);
        const endPart = parts[2].split('-')[1];
        const endH = parseInt(endPart);
        const endM = parseInt(parts[3]);
        let startTotal = startH * 60 + startM;
        let endTotal = endH * 60 + endM;
        if (endTotal <= startTotal) endTotal += 24 * 60;
        const hours = (endTotal - startTotal) / 60;
        const label = weatherType === 'cerah' ? 'Cerah' : weatherType === 'hujan' ? 'Hujan' : weatherType === 'hujan_lebat' ? 'Hujan Lebat' : weatherType;
        weatherDurations[label] = (weatherDurations[label] || 0) + hours;
      }
      if (Object.keys(weatherDurations).length > 0) {
        const freshCuacaShift = 'Cuaca shift: ' + Object.entries(weatherDurations)
          .map(([label, hours]) => `${label} ${hours.toFixed(1)}j`)
          .join(', ');
        // Replace or add "Cuaca shift:" line
        if (/Cuaca shift:/.test(filteredAutoNote)) {
          filteredAutoNote = filteredAutoNote.replace(/Cuaca shift:.*$/gm, freshCuacaShift);
        } else {
          filteredAutoNote = filteredAutoNote + '\n' + freshCuacaShift;
        }
      }
    }
    
    return {
      date: l.date,
      shift: l.shift,
      autoNote: filteredAutoNote,
      note: l.notes,
    };
  });

  if (allNotes.length > 0) {
    // Check if we need new page
    if (yPos > pageHeight - 50) {
      doc.addPage();
      yPos = 20;
    }

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 95);
    doc.text(`${getNextSection()}. CATATAN & KENDALA`, margin, yPos);
    yPos += 5;

    const notesBody = allNotes.map((n) => {
      // Format auto notes
      const autoNotesBullets = formatNotesAsBullets(n.autoNote || "");
      // Filter out [Weather Timeline: ...] AND visible "Weather timeline: ..." lines from manual notes
      const cleanedManualNote = n.note 
        ? n.note
            .replace(/\[Weather Timeline:\s*[^\]]*\]/g, '')
            .replace(/^Weather timeline:.*$/gm, '')
            .replace(/\n{2,}/g, '\n')
            .trim() 
        : "";
      const manualNotes = cleanedManualNote ? formatNotesAsBullets(cleanedManualNote) : "";
      
      return [
        format(new Date(n.date), "dd/MM/yyyy"),
        getShiftText(n.shift),
        autoNotesBullets || "-",
        manualNotes || "-",
      ];
    });

    autoTable(doc, {
      startY: yPos,
      head: [["Tanggal", "Shift", "Catatan Sistem", "Catatan / Kendala"]],
      body: notesBody,
      theme: "grid",
      headStyles: {
        fillColor: HEADER_BG,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 9,
      },
      bodyStyles: {
        fontSize: 7,
      },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 16 },
        2: { cellWidth: "auto" },
        3: { cellWidth: "auto" },
      },
      margin: { left: margin, right: margin },
    });

    yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // F. REKOMENDASI & TINDAK LANJUT
  if (options?.includeRecommendations !== false) {
    // Check if we need new page
    if (yPos > pageHeight - 80) {
      doc.addPage();
      yPos = 20;
    }

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 95);
    doc.text(`${getNextSection()}. REKOMENDASI & TINDAK LANJUT`, margin, yPos);
    yPos += 6;

    const parseOverride = (raw: string): string[][] => {
      return raw
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const parts = line.includes("|")
            ? line.split("|")
            : line.includes(":")
              ? line.split(":")
              : ["LAINNYA", line];
          const category = sanitizePdfText((parts[0] || "LAINNYA").trim()).toUpperCase();
          const rec = sanitizePdfText(parts.slice(1).join(parts.length > 2 ? ":" : "").trim());
          return [category, rec];
        })
        .filter((row) => row[1]);
    };

    // If user provided an override text, use it (so they can edit wording before export)
    let ctaItems: string[][] = [];
    const overrideText = (options as { recommendationsOverride?: string })?.recommendationsOverride;
    if (overrideText && overrideText.trim().length > 0) {
      ctaItems = parseOverride(overrideText);
    }

    // Otherwise auto-generate
    if (ctaItems.length === 0) {
      // Generate CTA content
      ctaItems = [];

      // 1. Target Production CTA
      const avgDailyMining = totals.logCount > 0 ? totals.totalMining / totals.logCount : 0;
      const targetDeficit = totals.totalTarget - totals.totalMining;
      if (totals.totalTarget > 0) {
        if (totals.achievement >= 100) {
          ctaItems.push([
            "TARGET",
            sanitizePdfText(
              `Target tercapai ${totals.achievement.toFixed(1)}%. Mining: ${totals.totalMining.toLocaleString("id-ID")} ton dari target ${totals.totalTarget.toLocaleString("id-ID")} ton. Pertahankan kinerja!`
            ),
          ]);
        } else if (totals.achievement >= 80) {
          ctaItems.push([
            "TARGET",
            sanitizePdfText(
              `Progress ${totals.achievement.toFixed(1)}% - Hampir tercapai! Sisa ${targetDeficit.toLocaleString("id-ID")} ton. Rata-rata: ${avgDailyMining.toLocaleString("id-ID", { maximumFractionDigits: 0 })} ton/shift.`
            ),
          ]);
        } else {
          ctaItems.push([
            "TARGET",
            sanitizePdfText(
              `Progress ${totals.achievement.toFixed(1)}% - Perlu ditingkatkan. Sisa target: ${targetDeficit.toLocaleString("id-ID")} ton. Rata-rata saat ini: ${avgDailyMining.toLocaleString("id-ID", { maximumFractionDigits: 0 })} ton/shift.`
            ),
          ]);
        }
      }

      // 2. Equipment Status CTA (robust matching) - BBM dihapus karena stok tidak dicatat
      const sumByKeyIncludes = (needle: string) =>
        Object.entries(totals.statusCount)
          .filter(([k]) => k.includes(needle))
          .reduce((acc, [, v]) => acc + (v || 0), 0);

      const breakdownCount = sumByKeyIncludes("break");
      const maintenanceCount = sumByKeyIncludes("maint");
      const standbyCount = sumByKeyIncludes("stand");
      const operasiCount = sumByKeyIncludes("oper");

      if (breakdownCount > 0) {
        ctaItems.push([
          "UNIT BREAKDOWN",
          sanitizePdfText(
            `${breakdownCount} unit dalam status Breakdown. Koordinasi dengan tim mekanik untuk perbaikan agar tidak mengganggu produksi.`
          ),
        ]);
      }
      if (maintenanceCount > 0) {
        ctaItems.push([
          "UNIT MAINTENANCE",
          sanitizePdfText(
            `${maintenanceCount} unit dalam status Maintenance. Pastikan jadwal maintenance selesai tepat waktu.`
          ),
        ]);
      }
      // Always show UNIT UTILISASI if there are production equipment
      if (standbyCount > 0 || operasiCount > 0) {
        const totalAlatProduksi = operasiCount + standbyCount + breakdownCount + maintenanceCount;
        ctaItems.push([
          "UTILISASI UNIT",
          sanitizePdfText(
            `${totalAlatProduksi} unit produksi: ${operasiCount} Operasi, ${standbyCount} Standby${breakdownCount > 0 ? `, ${breakdownCount} Breakdown` : ''}${maintenanceCount > 0 ? `, ${maintenanceCount} Maintenance` : ''}. Evaluasi utilisasi unit untuk optimasi produksi.`
          ),
        ]);
      }

      // 3. Weather Impact CTA
      const hujanCount = (totals.weatherCount["hujan"] || 0) + (totals.weatherCount["hujan_lebat"] || 0);
      const hujanPercentage = totals.logCount > 0 ? (hujanCount / totals.logCount) * 100 : 0;
      if (hujanPercentage > 30) {
        ctaItems.push([
          "CUACA",
          sanitizePdfText(
            `${hujanPercentage.toFixed(0)}% shift mengalami hujan. Pertimbangkan penyesuaian jadwal operasi dan mitigasi kondisi basah.`
          ),
        ]);
      }

      // 4. Stock Ore CTA
      if (totals.latestStockOre > 5000) {
        ctaItems.push([
          "STOCK ORE",
          sanitizePdfText(
            `Stock ore: ${totals.latestStockOre.toLocaleString("id-ID")} ton. Stock tinggi - prioritaskan barging untuk mengurangi stock.`
          ),
        ]);
      } else if (totals.latestStockOre < 500 && totals.totalWashing > 0) {
        ctaItems.push([
          "STOCK ORE",
          sanitizePdfText(
            `Stock ore: ${totals.latestStockOre.toLocaleString("id-ID")} ton. Stock rendah - tingkatkan mining untuk menjaga kontinuitas washing.`
          ),
        ]);
      }

      // Add default if no CTA items
      if (ctaItems.length === 0) {
        ctaItems.push([
          "STATUS",
          sanitizePdfText("Operasi berjalan normal. Pertahankan kinerja dan lakukan pemantauan rutin."),
        ]);
      }
    }

    autoTable(doc, {
      startY: yPos,
      head: [["Kategori", "Rekomendasi / Action"]],
      body: ctaItems,
      theme: "grid",
      headStyles: {
        fillColor: [34, 139, 34], // Forest green for CTA
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 9,
      },
      bodyStyles: {
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 35, fontStyle: "bold" },
        1: { cellWidth: "auto" },
      },
      alternateRowStyles: {
        fillColor: [240, 255, 240], // Light green
      },
      margin: { left: margin, right: margin },
    });

    yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // G. CATATAN DATA (Data Verification Notes)
  // Only show if option is enabled and there are anomalies detected
  if (options?.includeDataNotes !== false) {
    const anomalies = detectDataAnomalies(logs);
    
    if (anomalies.length > 0) {
      // Check if we need new page
      if (yPos > pageHeight - 80) {
        doc.addPage();
        yPos = 20;
      }

      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 58, 95);
      doc.text(`${getNextSection()}. CATATAN DATA`, margin, yPos);
      yPos += 4;
      
      // Count by severity for subtitle
      const highCount = anomalies.filter(a => a.severity === 'high').length;
      const mediumCount = anomalies.filter(a => a.severity === 'medium').length;
      const lowCount = anomalies.filter(a => a.severity === 'low').length;
      
      // Subtitle with severity summary
      doc.setFontSize(8);
      doc.setFont("helvetica", "italic");
      doc.setTextColor(100, 100, 100);
      const summaryParts: string[] = [];
      if (highCount > 0) summaryParts.push(`${highCount} perlu perhatian`);
      if (mediumCount > 0) summaryParts.push(`${mediumCount} untuk ditinjau`);
      if (lowCount > 0) summaryParts.push(`${lowCount} catatan`);
      doc.text(`Beberapa catatan untuk verifikasi data (${summaryParts.join(', ')}):`, margin, yPos);
      yPos += 4;
      
      // Get severity indicator
      const getSeverityIndicator = (sev?: 'low' | 'medium' | 'high'): string => {
        switch (sev) {
          case 'high': return '[!]';
          case 'medium': return '[~]';
          case 'low': return '[-]';
          default: return '';
        }
      };
      
      // Get severity color for row
      const getSeverityColor = (sev?: 'low' | 'medium' | 'high'): [number, number, number] => {
        switch (sev) {
          case 'high': return [254, 226, 226]; // Light red
          case 'medium': return [255, 251, 235]; // Light amber
          case 'low': return [240, 253, 244]; // Light green
          default: return [255, 255, 255];
        }
      };
      
      const anomalyBody = anomalies.map((a, idx) => [
        (idx + 1).toString(),
        getSeverityIndicator(a.severity),
        getAnomalyCategoryLabel(a.category),
        a.equipment_code,
        sanitizePdfText(a.description),
      ]);

      autoTable(doc, {
        startY: yPos,
        head: [["No", "!", "Kategori", "Unit", "Keterangan"]],
        body: anomalyBody,
        theme: "grid",
        headStyles: {
          fillColor: [180, 83, 9], // Amber/warning color
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 8,
          halign: "center",
        },
        bodyStyles: {
          fontSize: 8,
        },
        columnStyles: {
          0: { cellWidth: 8, halign: "center" },
          1: { cellWidth: 8, halign: "center", fontStyle: "bold" },
          2: { cellWidth: 28, halign: "center" },
          3: { cellWidth: 22, halign: "center" },
          4: { cellWidth: "auto", halign: "left" },
        },
        didParseCell: (data) => {
          // Color rows based on severity
          if (data.section === 'body' && data.row.index < anomalies.length) {
            const severity = anomalies[data.row.index].severity;
            data.cell.styles.fillColor = getSeverityColor(severity);
          }
        },
        margin: { left: margin, right: margin },
      });

      yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;
      
      // Legend
      doc.setFontSize(7);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 100, 100);
      doc.text("[!] = Perlu perhatian segera   [~] = Untuk ditinjau   [-] = Catatan informasi", margin, yPos);
      yPos += 4;
      
      // Footer note
      doc.setFont("helvetica", "italic");
      doc.text("Data di atas memerlukan verifikasi lebih lanjut untuk memastikan akurasi laporan.", margin, yPos);
      yPos += 8;
    }
  }

  // H. GRAFIK VISUAL - Maintain aspect ratio untuk mencegah stretching
  if (options?.includeCharts && chartImages && chartImages.length > 0) {
    // Filter out empty/invalid images
    const validImages = chartImages.filter(img => img && img.startsWith("data:image"));
    
    if (validImages.length > 0) {
      doc.addPage();
      yPos = 20;

      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 58, 95);
      doc.text(`${getNextSection()}. GRAFIK VISUAL`, margin, yPos);
      yPos += 8;

      const maxChartWidth = pageWidth - margin * 2; // Max width
      const maxChartHeight = 85; // Dikurangi dari 110 untuk ukuran file PDF yang lebih kecil

      // Helper function to get image dimensions from base64
      const getImageDimensions = (base64: string): Promise<{ width: number; height: number }> => {
        return new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ width: img.width, height: img.height });
          img.onerror = () => resolve({ width: 400, height: 200 }); // Default fallback
          img.src = base64;
        });
      };

      // Process charts with proper aspect ratio - LEFT ALIGNED (not centered)
      for (let i = 0; i < validImages.length; i++) {
        const chartImage = validImages[i];
        
        try {
          // Get original dimensions to calculate aspect ratio
          const dimensions = await getImageDimensions(chartImage);
          const aspectRatio = dimensions.width / dimensions.height;
          
          // Calculate display dimensions maintaining aspect ratio
          let displayWidth = maxChartWidth;
          let displayHeight = displayWidth / aspectRatio;
          
          // If too tall, constrain by height instead
          if (displayHeight > maxChartHeight) {
            displayHeight = maxChartHeight;
            displayWidth = displayHeight * aspectRatio;
          }
          
          // LEFT ALIGN - start from margin (not centered)
          const xOffset = margin;
          
          // Check if we need new page
          if (yPos + displayHeight > pageHeight - 30) {
            doc.addPage();
            yPos = 20;
          }
          
          // Add image with proper proportions
          const imgFormat = chartImage.startsWith("data:image/png") ? "PNG" : "JPEG";
          doc.addImage(chartImage, imgFormat, xOffset, yPos, displayWidth, displayHeight);
          yPos += displayHeight + 8;
        } catch (e) {
          console.error("Failed to add chart image:", e);
        }
      }
    }
  }

  // ===== FOOTER =====
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(128, 128, 128);
    // Company name on left
    doc.text(
      `${COMPANY_NAME} - Laporan Operasional`,
      margin,
      pageHeight - 10
    );
    // Page number on right
    doc.text(
      `Halaman ${i} dari ${pageCount}`,
      pageWidth - margin,
      pageHeight - 10,
      { align: "right" }
    );
  }

  // Save PDF
  doc.save(`${filename}.pdf`);
}

// Legacy export functions for backward compatibility
export function exportToXLSXLegacy(logs: (OperationLog & { equipment_logs: EquipmentLog[] })[], filename: string) {
  return exportToXLSX(logs, filename);
}

export function exportToPDFLegacy(
  logs: (OperationLog & { equipment_logs: EquipmentLog[] })[],
  filename: string,
  title: string
) {
  return exportToPDF(logs, filename, title);
}

// ============== EMPTY TEMPLATE EXPORTS ==============

/**
 * Export empty PDF template for manual filling
 */
export async function exportEmptyTemplatePDF() {
  const doc = new jsPDF("landscape", "mm", "a4");
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  let yPos = 15;

  // Header with company name
  doc.setFillColor(30, 58, 95);
  doc.rect(0, 0, pageWidth, 20, "F");
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY_NAME, margin, 13);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("Template Laporan Operasional", pageWidth - margin, 13, { align: "right" });
  
  yPos = 28;

  // Info section
  doc.setTextColor(30, 58, 95);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("INFORMASI LAPORAN", margin, yPos);
  yPos += 6;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(0, 0, 0);
  doc.text("Tanggal: _________________    Shift: ( ) Pagi  ( ) Malam    Lokasi: _________________", margin, yPos);
  yPos += 8;

  // Production table
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 58, 95);
  doc.text("A. DATA PRODUKSI", margin, yPos);
  yPos += 5;

  const prodHeaders = [["No", "Keterangan", "Volume (Ton)", "Target (Ton)", "Catatan"]];
  const prodRows = [
    ["1", "Mining", "", "", ""],
    ["2", "Washing", "", "", ""],
    ["3", "Barging", "", "", ""],
    ["4", "Stock Ore (Akhir)", "", "-", ""],
  ];

  autoTable(doc, {
    startY: yPos,
    head: prodHeaders,
    body: prodRows,
    theme: "grid",
    headStyles: { fillColor: HEADER_BG, textColor: [255, 255, 255], fontSize: 9 },
    bodyStyles: { fontSize: 9, minCellHeight: 10 },
    columnStyles: {
      0: { cellWidth: 15, halign: "center" },
      1: { cellWidth: 40 },
      2: { cellWidth: 35, halign: "center" },
      3: { cellWidth: 35, halign: "center" },
      4: { cellWidth: "auto" },
    },
    margin: { left: margin, right: margin },
  });

  yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  // Equipment table
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 58, 95);
  doc.text("B. DATA UNIT OPERASIONAL", margin, yPos);
  yPos += 5;

  const equipHeaders = [["No", "Nama Unit", "Kode", "HM Awal", "HM Akhir", "BBM (L)", "Status", "Operator", "Catatan"]];
  const equipRows = Array(10).fill(0).map((_, i) => [
    String(i + 1), "", "", "", "", "", "", "", ""
  ]);

  autoTable(doc, {
    startY: yPos,
    head: equipHeaders,
    body: equipRows,
    theme: "grid",
    headStyles: { fillColor: HEADER_BG, textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 8, minCellHeight: 8 },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 35 },
      2: { cellWidth: 20, halign: "center" },
      3: { cellWidth: 20, halign: "center" },
      4: { cellWidth: 20, halign: "center" },
      5: { cellWidth: 20, halign: "center" },
      6: { cellWidth: 25 },
      7: { cellWidth: 30 },
      8: { cellWidth: "auto" },
    },
    margin: { left: margin, right: margin },
  });

  yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  // Weather section
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 58, 95);
  doc.text("C. CUACA", margin, yPos);
  yPos += 6;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(0, 0, 0);
  doc.text("( ) Cerah    ( ) Mendung    ( ) Hujan    ( ) Hujan Lebat", margin, yPos);
  yPos += 8;

  // Notes section
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 58, 95);
  doc.text("D. CATATAN / KENDALA", margin, yPos);
  yPos += 5;
  
  doc.setDrawColor(200, 200, 200);
  doc.rect(margin, yPos, pageWidth - margin * 2, 25);
  yPos += 30;

  // Signature section
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 58, 95);
  doc.text("E. TANDA TANGAN", margin, yPos);
  yPos += 8;

  const sigWidth = (pageWidth - margin * 2 - 20) / 3;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(0, 0, 0);
  
  doc.text("Dibuat oleh:", margin, yPos);
  doc.text("Diketahui oleh:", margin + sigWidth + 10, yPos);
  doc.text("Disetujui oleh:", margin + (sigWidth + 10) * 2, yPos);
  
  yPos += 20;
  doc.line(margin, yPos, margin + sigWidth - 10, yPos);
  doc.line(margin + sigWidth + 10, yPos, margin + sigWidth * 2, yPos);
  doc.line(margin + (sigWidth + 10) * 2, yPos, pageWidth - margin, yPos);

  yPos += 5;
  doc.text("Supervisor", margin, yPos);
  doc.text("Kepala Produksi", margin + sigWidth + 10, yPos);
  doc.text("Site Manager", margin + (sigWidth + 10) * 2, yPos);

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(128, 128, 128);
  doc.text(
    `${COMPANY_NAME} - Template Laporan Operasional`,
    margin,
    pageHeight - 8
  );
  doc.text(
    `Dicetak: ${format(new Date(), "dd MMMM yyyy HH:mm", { locale: idLocale })}`,
    pageWidth - margin,
    pageHeight - 8,
    { align: "right" }
  );

  doc.save("template-laporan-operasional.pdf");
}

/**
 * Export empty Excel template for manual filling
 */
export function exportEmptyTemplateXLSX() {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Data Produksi
  const prodData = [
    [COMPANY_NAME],
    ["TEMPLATE LAPORAN OPERASIONAL"],
    [""],
    ["Tanggal:", "", "Shift:", "", "Lokasi:"],
    [""],
    ["No", "Keterangan", "Volume (Ton)", "Target (Ton)", "Catatan"],
    [1, "Mining", "", "", ""],
    [2, "Washing", "", "", ""],
    [3, "Barging", "", "", ""],
    [4, "Stock Ore (Akhir)", "", "-", ""],
    [""],
    ["CUACA"],
    ["( ) Cerah    ( ) Mendung    ( ) Hujan    ( ) Hujan Lebat"],
    [""],
    ["CATATAN / KENDALA:"],
    [""],
    [""],
  ];

  const wsProd = XLSX.utils.aoa_to_sheet(prodData);
  wsProd["!cols"] = [
    { wch: 5 },
    { wch: 25 },
    { wch: 15 },
    { wch: 15 },
    { wch: 40 },
  ];
  wsProd["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
  ];
  XLSX.utils.book_append_sheet(wb, wsProd, "Data Produksi");

  // Sheet 2: Data Alat Berat
  const equipData = [
    [COMPANY_NAME],
    ["DATA ALAT BERAT"],
    [""],
    ["Tanggal:", "", "Shift:"],
    [""],
    ["No", "Nama Alat", "Kode", "HM Awal", "HM Akhir", "Total HM", "BBM (L)", "Status", "Operator", "Catatan"],
    ...Array(15).fill(0).map((_, i) => [i + 1, "", "", "", "", "", "", "", "", ""]),
    [""],
    ["Status: O = Operasi | S = Standby | B = Breakdown | M = Maintenance"],
  ];

  const wsEquip = XLSX.utils.aoa_to_sheet(equipData);
  wsEquip["!cols"] = [
    { wch: 5 },
    { wch: 20 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 15 },
    { wch: 30 },
  ];
  wsEquip["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 9 } },
  ];
  XLSX.utils.book_append_sheet(wb, wsEquip, "Data Alat Berat");

  XLSX.writeFile(wb, "template-laporan-operasional.xlsx");
}
