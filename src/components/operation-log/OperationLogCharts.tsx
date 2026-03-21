import { useState, useMemo, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { OperationLog, EquipmentLog, WEATHER_OPTIONS, STATUS_OPTIONS, isProductionEquipment } from "@/types/operationLog";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
  PieChart,
  Pie,
  Cell,
  LabelList,
} from "recharts";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { ExternalLink, Sun, Cloud, CloudRain, CloudLightning } from "lucide-react";
import { cn } from "@/lib/utils";
import { parseWeatherString, calculateWeatherSummary, WEATHER_CONFIG } from "./WeatherTimeline";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * ScrollableChartWrapper: On mobile, allows horizontal scrolling for charts with many data points.
 * On desktop or when forceFullWidth (PDF export), renders at full width without scroll.
 */
function ScrollableChartWrapper({ 
  children, 
  dataCount, 
  minWidthPerItem = 55, 
  minTotalWidth = 400,
  forceFullWidth = false,
  height,
  mobileOnly = false,
}: { 
  children: React.ReactNode; 
  dataCount: number; 
  minWidthPerItem?: number;
  minTotalWidth?: number;
  forceFullWidth?: boolean;
  height?: number;
  /** If true, only scroll on mobile — desktop always renders full width */
  mobileOnly?: boolean;
}) {
  const isMobile = useIsMobile();
  
  // PDF export: render normally at full width
  if (forceFullWidth) {
    return <>{children}</>;
  }

  // If mobileOnly, desktop never scrolls
  if (mobileOnly && !isMobile) {
    return <>{children}</>;
  }
  
  // Scroll threshold: mobile >4 items, desktop >5 items
  const threshold = isMobile ? 4 : 5;
  if (dataCount <= threshold) {
    return <>{children}</>;
  }
  
  // Use larger per-item width on mobile so charts aren't compressed
  const effectiveMinWidth = isMobile ? Math.max(minWidthPerItem, 70) : minWidthPerItem;
  const calculatedWidth = Math.max(dataCount * effectiveMinWidth, minTotalWidth);
  
  return (
    <div className="overflow-x-auto -mx-2 px-2 pb-8 scrollbar-thin" style={{ WebkitOverflowScrolling: 'touch' }}>
      <div style={{ minWidth: `${calculatedWidth}px` }}>
        {children}
      </div>
    </div>
  );
}

// Lazy render wrapper component using IntersectionObserver
function LazyChartSection({ children, height = 400, forceRender = false }: { children: React.ReactNode; height?: number; forceRender?: boolean }) {
  const [isVisible, setIsVisible] = useState(forceRender);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (forceRender) {
      setIsVisible(true);
      return;
    }
    const element = ref.current;
    if (!element || isVisible) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '300px' }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [isVisible, forceRender]);

  return (
    <div ref={ref}>
      {isVisible ? children : (
        <Card className="bg-white border border-gray-200">
          <CardHeader className="border-b border-gray-100 py-3">
            <Skeleton className="h-4 w-48" />
          </CardHeader>
          <CardContent className="py-4">
            <Skeleton className="w-full" style={{ height }} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

interface OperationLogChartsProps {
  logs: (OperationLog & { equipment_logs: EquipmentLog[] })[];
  viewType: "daily" | "weekly" | "monthly";
  /** 
   * Aggregation mode for charts:
   * - 'auto': Automatically aggregate per-day if > 16 shifts (8 days)
   * - 'per-shift': Always show per-shift detail
   * - 'per-day': Always aggregate per-day
   */
  aggregateMode?: 'auto' | 'per-shift' | 'per-day';
  /** Force render all charts (bypass lazy loading) for PDF export */
  forceRenderAll?: boolean;
  /** Force desktop rendering dimensions (override isMobile) for PDF export on mobile */
  forceDesktop?: boolean;
  /** Hide internal navigation links (for public view) */
  isPublicView?: boolean;
}

const STATUS_COLORS = ["#22c55e", "#eab308", "#ef4444", "#3b82f6"];
const STATUS_NAMES = ["Operasi", "Standby", "Breakdown", "Maintenance"];
const WEATHER_COLORS: Record<string, string> = {
  cerah: "#22c55e",  // Green - cuaca baik
  hujan: "#eab308",   // Yellow - perhatian
  hujan_lebat: "#ef4444", // Red - gangguan
};

// Threshold colors for precipitation chart
const PRECIP_THRESHOLD = {
  good: "#22c55e",     // < 2mm - kondisi baik (hijau)
  warning: "#eab308",  // 2-10mm - perhatian (kuning)
  danger: "#ef4444",   // > 10mm - gangguan (merah)
};

// Chart colors for white background
const CHART_COLORS = {
  mining: "#f59e0b",  // amber
  washing: "#3b82f6", // blue
  barging: "#06b6d4", // cyan
  target: "#9ca3af",  // gray
  grid: "#e5e7eb",
  text: "#374151",
};

interface StatusDetailData {
  status: string;
  statusLabel: string;
  equipment: {
    name: string;
    code: string;
    logId: string;
    date: string;
    shift: string;
    notes: string;
    operator: string;
  }[];
}

// Weather Summary Component for PDF
// NEW: Precipitation-based weather chart for operational relevance
// Parse weather entries to get precipitation data
const parseWeatherEntriesWithPrecip = (weatherStr: string, shift: "pagi" | "malam"): { 
  entries: ReturnType<typeof parseWeatherString>;
  totalPrecipMm: number;
} => {
  const entries = parseWeatherString(weatherStr, shift);
  
  // Try to extract precipitation from serialized format
  // Format: weather:HH:MM-HH:MM:precip or parsed from notes
  let totalPrecipMm = 0;
  
  // Sum up precipitation from entries if available
  entries.forEach(e => {
    if ('precipitation_mm' in e && typeof e.precipitation_mm === 'number') {
      totalPrecipMm += e.precipitation_mm;
    }
  });
  
  return { entries, totalPrecipMm };
};

// Helper function: Estimate precipitation from rain hours if no API data
const estimatePrecipitation = (hujanHours: number, hujanLebatHours: number): number => {
  // Estimasi berdasarkan standar meteorologi Indonesia
  // Hujan biasa: ~2mm/jam (rata-rata)
  // Hujan lebat: ~8mm/jam (rata-rata)
  return (hujanHours * 2) + (hujanLebatHours * 8);
};

function WeatherSummaryChart({ logs, forceFullWidth = false, disableAnimation = false }: { logs: (OperationLog & { equipment_logs: EquipmentLog[] })[]; forceFullWidth?: boolean; disableAnimation?: boolean }) {
  // NEW: Aggregate precipitation data PER DATE with Pagi+Malam stacked (like BBM chart)
  const precipitationData = useMemo(() => {
    const byDate: Record<string, { 
      date: string; 
      fullDate: string;
      pagi: number; 
      malam: number;
      pagiEstimated: boolean;
      malamEstimated: boolean;
      pagiHujanHours: number;
      malamHujanHours: number;
      pagiHujanLebatHours: number;
      malamHujanLebatHours: number;
    }> = {};
    
    logs.forEach(log => {
      const dateKey = format(new Date(log.date), "dd MMM", { locale: idLocale });
      const fullDate = log.date;
      
      // Initialize if not exists
      if (!byDate[dateKey]) {
        byDate[dateKey] = { 
          date: dateKey, 
          fullDate,
          pagi: 0, 
          malam: 0,
          pagiEstimated: false,
          malamEstimated: false,
          pagiHujanHours: 0,
          malamHujanHours: 0,
          pagiHujanLebatHours: 0,
          malamHujanLebatHours: 0,
        };
      }
      
      let totalPrecipMm = 0;
      let hujanHours = 0;
      let hujanLebatHours = 0;
      let isEstimated = false;
      
      // Parse weather entries
      let weatherEntries: ReturnType<typeof parseWeatherString> = [];
      const notesMatch = log.notes?.match(/\[Weather Timeline: ([^\]]+)\]/);
      if (notesMatch && notesMatch[1]) {
        weatherEntries = parseWeatherString(notesMatch[1], log.shift as "pagi" | "malam");
      } else if (log.weather) {
        weatherEntries = parseWeatherString(log.weather, log.shift as "pagi" | "malam");
      }
      
      // PERBAIKAN 4: Multiple fallback sources untuk precipitation data
      // Source 1: Dari auto_notes regex (paling reliable karena dari API)
      const precipMatch = log.auto_notes?.match(/Curah hujan:?\s*([\d.,]+)\s*mm/i);
      if (precipMatch) {
        totalPrecipMm = parseFloat(precipMatch[1].replace(',', '.'));
      }
      
      // Source 2: Dari weather entries precipitation_mm (aggregate ALL entries)
      if (totalPrecipMm === 0) {
        weatherEntries.forEach(entry => {
          if ('precipitation_mm' in entry && typeof entry.precipitation_mm === 'number') {
            totalPrecipMm += entry.precipitation_mm;
          }
        });
      }
      
      // Calculate rain hours from entries (for estimation fallback)
      weatherEntries.forEach(entry => {
        if (entry.weather === 'hujan' || entry.weather === 'hujan_lebat') {
          const startHour = parseInt(entry.start_time.split(':')[0]);
          const endHour = parseInt(entry.end_time.split(':')[0]);
          const hours = endHour > startHour ? endHour - startHour : (24 - startHour + endHour);
          
          if (entry.weather === 'hujan') {
            hujanHours += hours;
          } else {
            hujanLebatHours += hours;
          }
        }
      });
      
      // Source 3: Estimasi dari jam hujan (fallback terakhir)
      if (totalPrecipMm === 0 && (hujanHours > 0 || hujanLebatHours > 0)) {
        totalPrecipMm = estimatePrecipitation(hujanHours, hujanLebatHours);
        isEstimated = true;
      }
      
      // Store by shift
      if (log.shift === 'pagi') {
        byDate[dateKey].pagi = totalPrecipMm;
        byDate[dateKey].pagiEstimated = isEstimated;
        byDate[dateKey].pagiHujanHours = hujanHours;
        byDate[dateKey].pagiHujanLebatHours = hujanLebatHours;
      } else {
        byDate[dateKey].malam = totalPrecipMm;
        byDate[dateKey].malamEstimated = isEstimated;
        byDate[dateKey].malamHujanHours = hujanHours;
        byDate[dateKey].malamHujanLebatHours = hujanLebatHours;
      }
    });
    
    // Convert to array and calculate totals
    return Object.values(byDate)
      .sort((a, b) => new Date(a.fullDate).getTime() - new Date(b.fullDate).getTime())
      .map(d => ({
        ...d,
        total: d.pagi + d.malam,
        hasEstimate: d.pagiEstimated || d.malamEstimated,
        // Category based on total daily precipitation
        category: (d.pagi + d.malam) < 2 ? 'good' : (d.pagi + d.malam) < 10 ? 'warning' : 'danger',
      }));
  }, [logs]);

  // Calculate totals for summary
  const totals = useMemo(() => {
    const total = precipitationData.reduce((sum, d) => sum + d.total, 0);
    const rainDays = precipitationData.filter(d => d.total > 0).length;
    const totalDays = precipitationData.length;
    const estimatedDays = precipitationData.filter(d => d.hasEstimate).length;
    return { total, rainDays, totalDays, estimatedDays };
  }, [precipitationData]);

  // Also calculate weather summary (simplified: Cerah vs Hujan)
  const weatherSummary = useMemo(() => {
    let cerahHours = 0;
    let hujanHours = 0;
    let hujanLebatHours = 0;
    
    logs.forEach(log => {
      let weatherEntries: ReturnType<typeof parseWeatherString> = [];
      const notesMatch = log.notes?.match(/\[Weather Timeline: ([^\]]+)\]/);
      if (notesMatch && notesMatch[1]) {
        weatherEntries = parseWeatherString(notesMatch[1], log.shift as "pagi" | "malam");
      } else if (log.weather) {
        weatherEntries = parseWeatherString(log.weather, log.shift as "pagi" | "malam");
      }
      
      const summary = calculateWeatherSummary(weatherEntries, log.shift as "pagi" | "malam");
      cerahHours += (summary.cerah || 0);
      hujanHours += (summary.hujan || 0);
      hujanLebatHours += (summary.hujan_lebat || 0);
    });
    
    return { cerahHours, hujanHours, hujanLebatHours };
  }, [logs]);
  
  if (precipitationData.length === 0) {
    return null;
  }

  // Get max precipitation for Y-axis scale
  const maxPrecip = Math.max(...precipitationData.map(d => d.total), 10);
  
  // Determine display mode based on data count
  const displayMode = precipitationData.length > 30 ? 'weekly' : 'daily';

  // Helper function untuk label intensitas
  const getIntensityLabel = (precipMm: number): string => {
    if (precipMm < 2) return 'ringan';
    if (precipMm < 10) return 'sedang';
    return 'tinggi';
  };

  // Custom tooltip for stacked bar
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const data = payload[0]?.payload;
    if (!data) return null;
    
    return (
      <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3 text-sm">
        <div className="font-semibold text-gray-900 mb-2">{label}</div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm bg-amber-500" />
            <span className="text-amber-600 font-medium">Pagi:</span>
            <span className="text-amber-600 font-medium">
              {data.pagi > 0 ? `${data.pagi.toFixed(1)} mm (${getIntensityLabel(data.pagi)})` : 'Cerah (0 mm)'}
            </span>
            {data.pagiEstimated && <span className="text-xs text-amber-400">(est)</span>}
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm bg-blue-500" />
            <span className="text-blue-600 font-medium">Malam:</span>
            <span className="text-blue-600 font-medium">
              {data.malam > 0 ? `${data.malam.toFixed(1)} mm (${getIntensityLabel(data.malam)})` : 'Cerah (0 mm)'}
            </span>
            {data.malamEstimated && <span className="text-xs text-blue-400">(est)</span>}
          </div>
          <div className="border-t pt-1 mt-1 flex items-center gap-2">
            <span className="text-gray-600">Total:</span>
            <span className="font-bold">{data.total.toFixed(1)} mm (intensitas {getIntensityLabel(data.total)})</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <Card className="bg-white border border-gray-200" id="chart-weather">
      <CardHeader className="border-b border-gray-100 py-3">
        <CardTitle className="text-sm font-medium text-gray-900">
          Curah Hujan Harian
        </CardTitle>
      </CardHeader>
      <CardContent className="py-4">
        <div className="flex flex-col space-y-4">
          {/* Stacked Bar Chart - Pagi (orange) + Malam (blue) like BBM chart */}
          <ScrollableChartWrapper dataCount={precipitationData.length} minWidthPerItem={60} forceFullWidth={forceFullWidth} mobileOnly={true}>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart 
              data={precipitationData} 
              margin={{ top: 25, right: 10, left: 0, bottom: 30 }}
              barCategoryGap="20%"
              barGap={0}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
              <XAxis 
                dataKey="date" 
                tick={{ fontSize: 10, fill: CHART_COLORS.text }}
                angle={-45}
                textAnchor="end"
                height={60}
              />
              <YAxis 
                tick={{ fontSize: 10, fill: CHART_COLORS.text }}
                domain={[0, Math.ceil(maxPrecip / 5) * 5]}
                tickFormatter={(v) => `${v}`}
                label={{ value: 'mm', angle: -90, position: 'insideLeft', fontSize: 10 }}
              />
              <Tooltip content={CustomTooltip} cursor={{ fill: 'rgba(0,0,0,0.05)' }} />
              <Legend 
                verticalAlign="top"
                height={24}
                iconSize={12}
                wrapperStyle={{ fontSize: 11 }}
              />
              {/* Stacked bars like BBM chart */}
              <Bar 
                dataKey="pagi" 
                name="Pagi" 
                fill="#f59e0b" 
                stackId="precip"
                radius={[0, 0, 0, 0]}
                barSize={20}
                isAnimationActive={!disableAnimation}
              />
              <Bar 
                dataKey="malam" 
                name="Malam" 
                fill="#3b82f6" 
                stackId="precip"
                radius={[4, 4, 0, 0]}
                isAnimationActive={!disableAnimation}
              >
                {/* Label total di atas bar */}
                <LabelList 
                  dataKey="total" 
                  position="top" 
                  formatter={(value: number) => value > 0 ? value.toFixed(1) : ''}
                  style={{ fontSize: 9, fill: CHART_COLORS.text, fontWeight: 500 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          </ScrollableChartWrapper>
          
          {/* Summary Stats */}
          <div className="grid grid-cols-2 gap-2 md:gap-4 text-sm">
            <div className="bg-gray-50 rounded-lg p-2 md:p-3 text-center">
              <div className="text-lg md:text-2xl font-bold text-primary">{totals.total.toFixed(1)} mm</div>
              <div className="text-gray-500 text-[10px] md:text-xs">Total Curah Hujan</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-2 md:p-3 text-center">
              <div className="text-lg md:text-2xl font-bold text-blue-600">
                {totals.rainDays}/{totals.totalDays}
              </div>
              <div className="text-gray-500 text-[10px] md:text-xs">Hari dengan Hujan</div>
            </div>
          </div>
          
          {/* Intensity Legend - konteks tanpa hover */}
          <div className="flex flex-wrap items-center justify-center gap-2 md:gap-3 text-[10px] md:text-xs border border-gray-100 rounded-lg p-1.5 md:p-2 bg-gray-50">
            <span className="text-gray-500 font-medium">Intensitas:</span>
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-full bg-green-500" />
              <span className="text-gray-600">&lt; 2mm = Ringan</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-full bg-yellow-500" />
              <span className="text-gray-600">2-10mm = Sedang</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-full bg-red-500" />
              <span className="text-gray-600">&gt; 10mm = Tinggi</span>
            </div>
          </div>
          
          {/* Estimation note if applicable - simplified */}
          {totals.estimatedDays > 0 && (
            <div className="text-xs text-gray-400 text-center">
              * {totals.estimatedDays} hari menggunakan estimasi
            </div>
          )}
          
          {/* Weather Distribution (Simplified) */}
          <div className="flex flex-wrap items-center justify-center gap-2 md:gap-3 text-xs md:text-sm border-t pt-3">
            <div className="flex items-center gap-1 md:gap-1.5 px-1.5 md:px-2 py-0.5 md:py-1 bg-green-50 rounded-full border border-green-100">
              <Sun className="h-3 w-3 md:h-3.5 md:w-3.5 text-green-600" />
              <span className="text-gray-700 text-[10px] md:text-xs font-medium">Cerah</span>
              <span className="text-gray-500 font-mono text-[10px] md:text-xs">
                {weatherSummary.cerahHours.toFixed(1)}j
              </span>
            </div>
            {weatherSummary.hujanHours > 0 && (
              <div className="flex items-center gap-1 md:gap-1.5 px-1.5 md:px-2 py-0.5 md:py-1 bg-yellow-50 rounded-full border border-yellow-100">
                <CloudRain className="h-3 w-3 md:h-3.5 md:w-3.5 text-yellow-600" />
                <span className="text-gray-700 text-[10px] md:text-xs font-medium">Hujan</span>
                <span className="text-gray-500 font-mono text-[10px] md:text-xs">
                  {weatherSummary.hujanHours.toFixed(1)}j
                </span>
              </div>
            )}
            {weatherSummary.hujanLebatHours > 0 && (
              <div className="flex items-center gap-1 md:gap-1.5 px-1.5 md:px-2 py-0.5 md:py-1 bg-red-50 rounded-full border border-red-100">
                <CloudLightning className="h-3 w-3 md:h-3.5 md:w-3.5 text-red-600" />
                <span className="text-gray-700 text-[10px] md:text-xs font-medium">H. Lebat</span>
                <span className="text-gray-500 font-mono text-[10px] md:text-xs">
                  {weatherSummary.hujanLebatHours.toFixed(1)}j
                </span>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function OperationLogCharts({ logs, viewType, aggregateMode = 'auto', forceRenderAll = false, forceDesktop = false, isPublicView = false }: OperationLogChartsProps) {
  const navigate = useNavigate();
  const [statusDetail, setStatusDetail] = useState<StatusDetailData | null>(null);
  const rawIsMobile = useIsMobile();
  const isMobile = forceDesktop ? false : rawIsMobile;

  // Determine if we should aggregate per-day based on data count
  // Auto: aggregate if > 16 shifts (8 days x 2 shifts)
  const rawProductionData = logs
    .slice()
    .reverse()
    .map((log) => ({
      date: format(new Date(log.date), viewType === "daily" ? "dd MMM" : "dd MMM", { locale: idLocale }),
      dateLabel: `${format(new Date(log.date), "dd MMM", { locale: idLocale })} ${log.shift === "pagi" ? "(P)" : "(M)"}`,
      fullDate: log.date,
      shift: log.shift === "pagi" ? "Pagi" : "Malam",
      shiftRaw: log.shift,
      mining: log.mining_volume || 0,
      washing: log.washing_volume || 0,
      barging: log.barging_volume || 0,
      stockOre: log.stock_ore || 0,
      target: log.production_target || 0,
      bbmAdded: log.fuel_added || 0,
      bbmEnd: log.fuel_stock_end || 0,
      bbmStart: log.fuel_stock_start || 0,
    }));

  // Decide whether to aggregate based on mode
  const shouldAggregate = useMemo(() => {
    if (aggregateMode === 'per-shift') return false;
    if (aggregateMode === 'per-day') return true;
    // Auto mode: aggregate if > 16 data points (8 days)
    return rawProductionData.length > 16;
  }, [aggregateMode, rawProductionData.length]);

  // Aggregated production data (per day instead of per shift)
  const productionData = useMemo(() => {
    if (!shouldAggregate) return rawProductionData;
    
    // Group by date and sum/aggregate
    const byDate = new Map<string, {
      date: string;
      dateLabel: string;
      fullDate: string;
      shift: string;
      shiftRaw: string;
      mining: number;
      washing: number;
      barging: number;
      stockOre: number;
      target: number;
      bbmAdded: number;
      bbmEnd: number;
      bbmStart: number;
    }>();
    
    rawProductionData.forEach(d => {
      const existing = byDate.get(d.fullDate);
      if (existing) {
        // Aggregate: SUM for mining/washing/barging/bbm
        existing.mining += d.mining;
        existing.washing += d.washing;
        existing.barging += d.barging;
        existing.bbmAdded += d.bbmAdded;
        // FIX: Target juga dijumlahkan (bukan max) karena 1 hari = 2 shift = 2x target
        existing.target += d.target;
        // Stock ore: prefer malam (end of day) value, or take the last non-zero
        if (d.shiftRaw === 'malam' && d.stockOre > 0) {
          existing.stockOre = d.stockOre;
        } else if (existing.stockOre === 0 && d.stockOre > 0) {
          existing.stockOre = d.stockOre;
        }
      } else {
        byDate.set(d.fullDate, { 
          ...d, 
          dateLabel: d.date, // Use just date without shift indicator
          shift: 'Harian' // Mark as daily aggregate
        });
      }
    });
    
    return Array.from(byDate.values());
  }, [rawProductionData, shouldAggregate]);

  // Calculate fuel usage from equipment logs per day/shift
  // ONLY from production equipment (Table 1: is_production=true)
  const fuelUsageData = useMemo(() => {
    const byDateShift: Record<string, { date: string; pagi: number; malam: number }> = {};
    
    logs.forEach(log => {
      const dateKey = format(new Date(log.date), "dd MMM", { locale: idLocale });
      if (!byDateShift[dateKey]) {
        byDateShift[dateKey] = { date: dateKey, pagi: 0, malam: 0 };
      }
      
      // Filter only production equipment (Table 1)
      const productionEquipment = (log.equipment_logs || []).filter(eq => {
        // Check is_production flag first
        if (typeof eq.is_production === 'boolean') {
          return eq.is_production === true;
        }
        // Fallback: equipment with HM or KM is production
        return eq.uses_hm !== false || eq.uses_km === true;
      });
      
      const usedInShift = productionEquipment.reduce(
        (sum, eq) => sum + (eq.fuel_filled || 0), 0
      );
      
      if (log.shift === "pagi") {
        byDateShift[dateKey].pagi += usedInShift;
      } else {
        byDateShift[dateKey].malam += usedInShift;
      }
    });
    
    return Object.values(byDateShift).map(d => ({
      ...d,
      total: d.pagi + d.malam,
    }));
  }, [logs]);

  // Prepare equipment status data - use UNIQUE equipment counts
  // PERBAIKAN: Menggunakan SEMUA logs (pagi + malam) untuk menghitung status alat
  // Status diambil berdasarkan prioritas: operasi > standby > maintenance > breakdown
  // Jika alat operasi di salah satu shift, maka dihitung sebagai operasi
  const allProductionEquipmentLogs = useMemo(() => {
    return logs.flatMap(log => 
      (log.equipment_logs || [])
        .filter(eq => isProductionEquipment(eq))
        .map(eq => ({
          ...eq,
          logId: log.id,
          logDate: log.date,
          logShift: log.shift
        }))
    );
  }, [logs]);
  
  // Get UNIQUE equipment by code/name for the donut chart
  // Prioritas status: operasi > standby > maintenance > breakdown
  const statusPriority: Record<string, number> = {
    'operasi': 4,
    'standby': 3,
    'maintenance': 2,
    'breakdown': 1,
    '-': 0
  };
  
  const uniqueProductionEquipment = useMemo(() => {
    const uniqueMap = new Map<string, typeof allProductionEquipmentLogs[0]>();
    
    allProductionEquipmentLogs.forEach(eq => {
      // PERBAIKAN: Normalisasi key yang lebih robust
      // - trim whitespace
      // - lowercase
      // - remove extra spaces
      // - use equipment_code as primary key, fallback to name
      const code = (eq.equipment_code || '').toLowerCase().trim().replace(/\s+/g, ' ');
      const name = (eq.equipment_name || '').toLowerCase().trim().replace(/\s+/g, ' ');
      const key = code || name;
      
      if (!key) return; // Skip empty keys
      
      const existing = uniqueMap.get(key);
      
      // Keep equipment with higher status priority
      // Jika alat operasi di salah satu shift, dihitung sebagai operasi
      if (!existing) {
        uniqueMap.set(key, eq);
      } else {
        const existingPriority = statusPriority[existing.status] || 0;
        const newPriority = statusPriority[eq.status] || 0;
        if (newPriority > existingPriority) {
          uniqueMap.set(key, eq);
        }
      }
    });
    
    return Array.from(uniqueMap.values());
  }, [allProductionEquipmentLogs]);
  
  // Calculate status counts from unique equipment
  const statusCount = uniqueProductionEquipment.reduce((acc, eq) => {
    if (eq.status === '-') return acc; // Skip "-" status
    acc[eq.status] = (acc[eq.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const totalEquipment = uniqueProductionEquipment.length;
  const statusData = [
    { name: "Operasi", value: statusCount["operasi"] || 0, status: "operasi" },
    { name: "Standby", value: statusCount["standby"] || 0, status: "standby" },
    { name: "Breakdown", value: statusCount["breakdown"] || 0, status: "breakdown" },
    { name: "Maintenance", value: statusCount["maintenance"] || 0, status: "maintenance" },
  ].filter((d) => d.value > 0);

  // Prepare equipment by status for detail dialog - use UNIQUE equipment for consistency
  const equipmentByStatus = useMemo(() => {
    const result: Record<string, StatusDetailData["equipment"]> = {};
    
    // Use unique equipment for detail view consistency with donut chart
    uniqueProductionEquipment.forEach((eq) => {
      if (!result[eq.status]) result[eq.status] = [];
      result[eq.status].push({
        name: eq.equipment_name,
        code: eq.equipment_code || "-",
        logId: eq.logId,
        date: eq.logDate,
        shift: eq.logShift,
        notes: eq.notes || "-",
        operator: eq.operator_name || "-",
      });
    });
    return result;
  }, [uniqueProductionEquipment]);

  // Prepare HM data per equipment - filter out 0 hours
  // For HM chart, we aggregate from ALL logs (not just latest)
  const allEquipmentLogs = logs.flatMap((log) => log.equipment_logs || []);
  const equipmentHMData: Record<string, number> = {};
  allEquipmentLogs.forEach((eq) => {
    const usesHM = eq.uses_hm !== false;
    let hmTotal = 0;
    
    if (usesHM) {
      hmTotal = (eq.hm_end || 0) - (eq.hm_start || 0);
    } else {
      // Calculate from operating times for non-HM equipment
      if (eq.operating_start_time && eq.operating_end_time) {
        const [startH, startM] = eq.operating_start_time.split(":").map(Number);
        const [endH, endM] = eq.operating_end_time.split(":").map(Number);
        let startMin = startH * 60 + (startM || 0);
        let endMin = endH * 60 + (endM || 0);
        if (endMin < startMin) endMin += 24 * 60; // overnight
        hmTotal = (endMin - startMin) / 60;
      }
    }
    
    const key = eq.equipment_code || eq.equipment_name;
    equipmentHMData[key] = (equipmentHMData[key] || 0) + hmTotal;
  });

  // All HM data sorted by hours (for "All Equipment" view)
  const allHmChartData = Object.entries(equipmentHMData)
    .map(([name, value]) => ({ name, hm: Number(value.toFixed(2)) }))
    .filter(d => d.hm > 0) // Filter out 0 hours
    .sort((a, b) => b.hm - a.hm);
  
  // Top 10 for chart view
  const hmChartData = allHmChartData.slice(0, 10);
  
  // Calculate total hours for all equipment
  const totalOperatingHours = allHmChartData.reduce((sum, d) => sum + d.hm, 0);

  // Handle pie chart click
  const handlePieClick = (data: { name: string; status: string }) => {
    const statusLabel = STATUS_OPTIONS.find((s) => s.value === data.status)?.label || data.name;
    setStatusDetail({
      status: data.status,
      statusLabel,
      equipment: equipmentByStatus[data.status] || [],
    });
  };

  // Custom tooltip style for white background
  const tooltipStyle = {
    backgroundColor: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: "8px",
    boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
    padding: "8px 12px",
  };

  // Dynamic layout based on data count - IMPROVED for better visuals
  const dataCount = productionData.length;
  const isSmallData = dataCount <= 4; // Use 2x2 layout for small data (<=4 shifts)
  const useSingleColumn = dataCount > 5; // Use single column for 6+ data points
  const chartHeight = useSingleColumn ? 400 : 300;
  const smallChartHeight = useSingleColumn ? 350 : 280;
  const showDailyBreakdown = fuelUsageData.length <= 5; // Only show rincian per hari if <= 5 days
  const barSize = useSingleColumn && dataCount > 10 ? 12 : dataCount > 7 ? 16 : 24;
  
  // SPLIT CHART LOGIC: Bagi chart menjadi beberapa bagian jika data terlalu banyak
  // PERBAIKAN: Gunakan lebih banyak bar per section jika data sudah diagregasi per hari
  const BARS_PER_SECTION = shouldAggregate ? 15 : 8; // 15 hari atau 8 shift per bagian
  // PERBAIKAN: Konstanta terpisah untuk BBM chart (lebih kecil karena stacked bar dengan 2 warna)
  const BBM_BARS_PER_SECTION = 10; // 10 tanggal per bagian untuk lebih compact
  
  // Chunk production data untuk Mining vs Target dan Mining/Washing/Barging
  // PERBAIKAN: Tidak ada batas 2 bagian - bisa banyak bagian sesuai data
  const productionChunks = useMemo(() => {
    if (shouldAggregate) {
      // Data sudah diagregasi per hari, split sesuai BARS_PER_SECTION
      if (productionData.length <= BARS_PER_SECTION) {
        return [productionData];
      }
      const chunks: typeof productionData[] = [];
      for (let i = 0; i < productionData.length; i += BARS_PER_SECTION) {
        chunks.push(productionData.slice(i, i + BARS_PER_SECTION));
      }
      return chunks;
    }
    
    // Per-shift mode: Group data by fullDate (gabungkan pagi + malam dalam satu grup)
    const byDate = new Map<string, typeof productionData>();
    productionData.forEach(d => {
      const existing = byDate.get(d.fullDate) || [];
      existing.push(d);
      byDate.set(d.fullDate, existing);
    });
    
    // Flatten kembali tapi dalam kelompok per tanggal
    const dateGroups = Array.from(byDate.values());
    // PERBAIKAN: 6 tanggal per section (= max 12 bar jika pagi+malam) untuk chunking lebih banyak
    const DATES_PER_SECTION = 6;
    
    // Jika kurang dari limit, tidak perlu chunk
    if (dateGroups.length <= DATES_PER_SECTION) {
      return [productionData];
    }
    
    const chunks: typeof productionData[] = [];
    for (let i = 0; i < dateGroups.length; i += DATES_PER_SECTION) {
      const dateSlice = dateGroups.slice(i, i + DATES_PER_SECTION);
      chunks.push(dateSlice.flat());
    }
    
    return chunks;
  }, [productionData, shouldAggregate, BARS_PER_SECTION]);
  
  // Chunk fuel usage data untuk Analisis BBM - menggunakan konstanta terpisah
  const fuelChunks = useMemo(() => {
    if (fuelUsageData.length <= BBM_BARS_PER_SECTION) {
      return [fuelUsageData];
    }
    const chunks: typeof fuelUsageData[] = [];
    for (let i = 0; i < fuelUsageData.length; i += BBM_BARS_PER_SECTION) {
      chunks.push(fuelUsageData.slice(i, i + BBM_BARS_PER_SECTION));
    }
    return chunks;
  }, [fuelUsageData]);

  // Calculate fuel analysis metrics - Efisiensi Produksi gabungan + BBM/HM
  const totalFuelUsed = fuelUsageData.reduce((sum, d) => sum + d.total, 0);
  const totalMining = productionData.reduce((sum, d) => sum + d.mining, 0);
  const totalWashing = productionData.reduce((sum, d) => sum + d.washing, 0);
  const totalBarging = productionData.reduce((sum, d) => sum + d.barging, 0);
  const totalProduction = totalMining + totalWashing + totalBarging;
  const efficiencyProduction = totalProduction > 0 ? totalFuelUsed / totalProduction : 0;

  // BBM per HM - dari equipment yang punya HM > 0
  const totalHMForFuel = logs.reduce((sum, log) => {
    return sum + (log.equipment_logs || []).reduce((s, eq) => {
      const hm = (eq.hm_end || 0) - (eq.hm_start || 0);
      return s + (hm > 0 ? hm : 0);
    }, 0);
  }, 0);
  const fuelPerHM = totalHMForFuel > 0 ? totalFuelUsed / totalHMForFuel : 0;

  // Early return for empty logs - SETELAH semua hooks dipanggil
  if (logs.length === 0) {
    return (
      <Card className="bg-white border border-gray-200">
        <CardContent className="py-12 text-center text-gray-500">
          Tidak ada data untuk ditampilkan
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className={`grid gap-4 ${useSingleColumn ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"}`}>
        {/* Mining vs Target Chart - SPLIT untuk data banyak */}
        {productionChunks.map((chunk, chunkIdx) => (
          <Card 
            key={`production-${chunkIdx}`} 
            className="bg-white border border-gray-200 col-span-1" 
            id={productionChunks.length > 1 ? `chart-production-${chunkIdx + 1}` : "chart-production"}
          >
            <CardHeader className="border-b border-gray-100 py-2 md:py-3">
              <CardTitle className="text-xs md:text-sm font-medium text-gray-900 flex items-center gap-1 md:gap-2 flex-wrap">
                Mining vs Target
                {shouldAggregate && (
                  <Badge variant="outline" className="text-[10px] md:text-xs font-normal bg-blue-50 text-blue-700 border-blue-300">
                    Per Hari
                  </Badge>
                )}
                {productionChunks.length > 1 && (
                  <span className="text-[10px] md:text-xs font-normal text-gray-500">
                    (Bagian {chunkIdx + 1}/{productionChunks.length})
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <ScrollableChartWrapper dataCount={chunk.length} forceFullWidth={forceRenderAll}>
              <ResponsiveContainer width="100%" height={chartHeight}>
                <BarChart data={chunk} barSize={24} margin={{ left: 10, right: 45, top: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis 
                    dataKey="dateLabel" 
                    tick={{ fill: CHART_COLORS.text, fontSize: 10 }} 
                    axisLine={{ stroke: CHART_COLORS.grid }}
                    interval={0}
                    angle={chunk.length > 5 ? -45 : 0}
                    textAnchor={chunk.length > 5 ? "end" : "middle"}
                    height={chunk.length > 5 ? 70 : 35}
                    padding={{ left: 20, right: 30 }}
                  />
                  <YAxis 
                    tick={{ fill: CHART_COLORS.text, fontSize: 11 }} 
                    axisLine={{ stroke: CHART_COLORS.grid }}
                    tickFormatter={(v) => v.toLocaleString("id-ID")}
                    domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: CHART_COLORS.text, fontWeight: 600 }}
                    formatter={(value: number, name: string) => [
                      `${value.toLocaleString("id-ID")} ton`, 
                      name === "mining" ? "Mining" : name === "target" ? "Target" : name
                    ]}
                  />
                  <Legend 
                    wrapperStyle={{ paddingTop: 10 }}
                    formatter={(value) => <span style={{ color: CHART_COLORS.text }}>{value}</span>}
                  />
                  <Bar dataKey="mining" name="Mining" fill={CHART_COLORS.mining} radius={[4, 4, 0, 0]} isAnimationActive={!forceRenderAll}>
                    <LabelList 
                      dataKey="mining" 
                      position="top" 
                      offset={8}
                      style={{ fill: CHART_COLORS.text, fontSize: 9, fontWeight: 600 }} 
                      formatter={(v: number) => v.toLocaleString("id-ID")} 
                    />
                  </Bar>
                  <Bar dataKey="target" name="Target" fill={CHART_COLORS.target} radius={[4, 4, 0, 0]} opacity={0.7} isAnimationActive={!forceRenderAll}>
                    <LabelList 
                      dataKey="target" 
                      position="top" 
                      offset={8}
                      style={{ fill: CHART_COLORS.text, fontSize: 9 }} 
                      formatter={(v: number) => v.toLocaleString("id-ID")} 
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              </ScrollableChartWrapper>
              {/* Summary hanya ditampilkan di bagian terakhir */}
              {chunkIdx === productionChunks.length - 1 && dataCount > 7 && (
                <div className="grid grid-cols-2 gap-2 mt-3 text-center text-xs">
                  <div className="p-2 bg-amber-50 rounded border border-amber-100">
                    <p className="text-gray-500">Total Mining</p>
                    <p className="font-bold text-amber-700">{productionData.reduce((s, d) => s + d.mining, 0).toLocaleString("id-ID")} ton</p>
                  </div>
                  <div className="p-2 bg-gray-50 rounded border border-gray-200">
                    <p className="text-gray-500">Total Target</p>
                    <p className="font-bold text-gray-700">{productionData.reduce((s, d) => s + d.target, 0).toLocaleString("id-ID")} ton</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}

        {/* Production Breakdown Chart - SPLIT untuk data banyak */}
        {productionChunks.map((chunk, chunkIdx) => (
          <LazyChartSection key={`breakdown-lazy-${chunkIdx}`} height={350} forceRender={forceRenderAll}>
          <Card 
            key={`breakdown-${chunkIdx}`} 
            className="bg-white border border-gray-200 col-span-1" 
            id={productionChunks.length > 1 ? `chart-breakdown-${chunkIdx + 1}` : "chart-breakdown"}
          >
            <CardHeader className="border-b border-gray-100 py-2 md:py-3">
              <CardTitle className="text-xs md:text-sm font-medium text-gray-900 flex items-center gap-1 md:gap-2 flex-wrap">
                Mining / Washing / Barging
                {shouldAggregate && (
                  <Badge variant="outline" className="text-[10px] md:text-xs font-normal bg-blue-50 text-blue-700 border-blue-300">
                    Per Hari
                  </Badge>
                )}
                {productionChunks.length > 1 && (
                  <span className="text-[10px] md:text-xs font-normal text-gray-500">
                    (Bagian {chunkIdx + 1}/{productionChunks.length})
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <ScrollableChartWrapper dataCount={chunk.length} forceFullWidth={forceRenderAll}>
              <ResponsiveContainer width="100%" height={smallChartHeight}>
                {/* FIX: barCategoryGap LEBIH BESAR untuk gap antar grup tanggal yang jelas */}
                <BarChart 
                  data={chunk} 
                  barSize={chunk.length > 10 ? 12 : chunk.length > 5 ? 16 : 20} 
                  barCategoryGap={chunk.length > 10 ? "28%" : chunk.length > 5 ? "32%" : "25%"} 
                  barGap={2}
                  margin={{ left: 10, right: 60, top: 40, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis 
                    dataKey="dateLabel" 
                    tick={{ fill: CHART_COLORS.text, fontSize: 9 }} 
                    axisLine={{ stroke: CHART_COLORS.grid }}
                    interval={0}
                    angle={chunk.length > 5 ? -45 : 0}
                    textAnchor={chunk.length > 5 ? "end" : "middle"}
                    height={chunk.length > 5 ? 70 : 35}
                    padding={{ left: 30, right: 40 }}
                  />
                  <YAxis 
                    tick={{ fill: CHART_COLORS.text, fontSize: 10 }} 
                    axisLine={{ stroke: CHART_COLORS.grid }}
                    tickFormatter={(v) => v.toLocaleString("id-ID")}
                    domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.2)]}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: CHART_COLORS.text, fontWeight: 600 }}
                    formatter={(value: number, name: string) => [`${value.toLocaleString("id-ID")} ton`, name]}
                  />
                  <Legend 
                    wrapperStyle={{ paddingTop: 10 }}
                    formatter={(value) => <span style={{ color: CHART_COLORS.text }}>{value}</span>}
                  />
                  <Bar dataKey="mining" name="Mining" fill={CHART_COLORS.mining} radius={[2, 2, 0, 0]} isAnimationActive={!forceRenderAll}>
                    <LabelList 
                      dataKey="mining" 
                      position="top" 
                      offset={10}
                      style={{ fill: CHART_COLORS.text, fontSize: chunk.length > 10 ? 6 : 7, fontWeight: 600 }} 
                      formatter={(v: number) => {
                        if (v === 0) return "0";
                        // Gunakan format "k" jika data > 2 shift dan nilai >= 1000
                        if (productionData.length > 2 && v >= 1000) {
                          return `${(v / 1000).toFixed(1).replace('.', ',')}k`;
                        }
                        return v.toLocaleString("id-ID");
                      }} 
                    />
                  </Bar>
                  <Bar dataKey="washing" name="Washing" fill={CHART_COLORS.washing} radius={[2, 2, 0, 0]} isAnimationActive={!forceRenderAll}>
                    <LabelList 
                      dataKey="washing" 
                      position="top" 
                      offset={10}
                      style={{ fill: CHART_COLORS.text, fontSize: chunk.length > 10 ? 6 : 7, fontWeight: 500 }} 
                      formatter={(v: number) => {
                        if (v === 0) return "0";
                        if (productionData.length > 2 && v >= 1000) {
                          return `${(v / 1000).toFixed(1).replace('.', ',')}k`;
                        }
                        return v.toLocaleString("id-ID");
                      }} 
                    />
                  </Bar>
                  <Bar dataKey="barging" name="Barging" fill={CHART_COLORS.barging} radius={[2, 2, 0, 0]} isAnimationActive={!forceRenderAll}>
                    <LabelList 
                      dataKey="barging" 
                      position="top" 
                      offset={10}
                      style={{ fill: CHART_COLORS.text, fontSize: chunk.length > 10 ? 6 : 7, fontWeight: 500 }} 
                      formatter={(v: number) => {
                        if (v === 0) return "0";
                        if (productionData.length > 2 && v >= 1000) {
                          return `${(v / 1000).toFixed(1).replace('.', ',')}k`;
                        }
                        return v.toLocaleString("id-ID");
                      }} 
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              </ScrollableChartWrapper>
              {/* Summary cards hanya di bagian terakhir */}
              {chunkIdx === productionChunks.length - 1 && dataCount > 7 && (
                <div className="grid grid-cols-3 gap-2 mt-3 text-center text-xs">
                  <div className="p-2 bg-amber-50 rounded border border-amber-100">
                    <p className="text-gray-500">Total Mining</p>
                    <p className="font-bold text-amber-700">{productionData.reduce((s, d) => s + d.mining, 0).toLocaleString("id-ID")} ton</p>
                  </div>
                  <div className="p-2 bg-blue-50 rounded border border-blue-100">
                    <p className="text-gray-500">Total Washing</p>
                    <p className="font-bold text-blue-700">{productionData.reduce((s, d) => s + d.washing, 0).toLocaleString("id-ID")} ton</p>
                  </div>
                  <div className="p-2 bg-cyan-50 rounded border border-cyan-100">
                    <p className="text-gray-500">Total Barging</p>
                    <p className="font-bold text-cyan-700">{productionData.reduce((s, d) => s + d.barging, 0).toLocaleString("id-ID")} ton</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          </LazyChartSection>
        ))}

        {/* BBM Charts - SPLIT untuk data banyak */}
        {fuelChunks.map((chunk, chunkIdx) => (
          <LazyChartSection key={`bbm-lazy-${chunkIdx}`} height={350} forceRender={forceRenderAll}>
          <Card 
            key={`bbm-${chunkIdx}`}
            className="bg-white border border-gray-200 min-h-[350px]" 
            id={fuelChunks.length > 1 ? `chart-bbm-${chunkIdx + 1}` : "chart-bbm"}
          >
            <CardHeader className="border-b border-gray-100 py-2 md:py-3">
              <CardTitle className="text-xs md:text-sm font-medium text-gray-900 text-left">
                Analisis Pemakaian BBM Produksi
                {fuelChunks.length > 1 && (
                  <span className="text-[10px] md:text-xs font-normal text-gray-500 ml-1 md:ml-2">
                    (Bagian {chunkIdx + 1}/{fuelChunks.length})
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {/* Summary Cards - FIX: 4 kolom seimbang dengan Shift Pagi+Malam digabung */}
              {chunkIdx === 0 && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-center">
                  <div className="p-2 bg-red-50 rounded-lg border border-red-100">
                    <p className="text-[10px] text-gray-500">Total Pemakaian</p>
                    <p className="text-sm font-bold text-red-700">
                      {totalFuelUsed.toLocaleString("id-ID")} L
                    </p>
                  </div>
                  <div className="p-2 bg-green-50 rounded-lg border border-green-100">
                    <p className="text-[10px] text-gray-500">Efisiensi Produksi</p>
                    <p className="text-sm font-bold text-green-700 leading-tight">
                      {efficiencyProduction.toFixed(2)} L/ton
                    </p>
                  </div>
                  <div className="p-2 bg-purple-50 rounded-lg border border-purple-100">
                    <p className="text-[10px] text-gray-500">BBM/HM</p>
                    <p className="text-sm font-bold text-purple-700 leading-tight">
                      {fuelPerHM.toFixed(1)} L/jam
                    </p>
                  </div>
                  {/* GABUNGAN: Shift Pagi & Malam dalam 1 box */}
                  <div className="p-2 bg-gradient-to-r from-orange-50 to-indigo-50 rounded-lg border border-gray-200">
                    <div className="flex justify-between gap-2">
                      <div className="flex-1 text-left">
                        <p className="text-[9px] text-gray-500">Pagi</p>
                        <p className="text-xs font-bold text-orange-700 whitespace-nowrap">
                          {fuelUsageData.reduce((s, d) => s + d.pagi, 0).toLocaleString("id-ID")}&nbsp;L
                        </p>
                      </div>
                      <div className="w-px bg-gray-300" />
                      <div className="flex-1 text-right">
                        <p className="text-[9px] text-gray-500">Malam</p>
                        <p className="text-xs font-bold text-indigo-700 whitespace-nowrap">
                          {fuelUsageData.reduce((s, d) => s + d.malam, 0).toLocaleString("id-ID")}&nbsp;L
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              
              {/* Bar Chart - FIX: Lebih rapat + Legend Pagi/Malam + Label total harian */}
              {chunk.length > 0 && (
              <ScrollableChartWrapper dataCount={chunk.length} forceFullWidth={forceRenderAll}>
                <ResponsiveContainer width="100%" height={chunkIdx === 0 ? 180 : 240}>
                  <BarChart 
                    data={chunk} 
                    barSize={chunk.length > 8 ? 28 : chunk.length > 4 ? 34 : 40} 
                    barCategoryGap={0}
                    barGap={0}
                    margin={{ left: 10, right: 25, top: 25, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                    <XAxis 
                      dataKey="date" 
                      tick={{ fill: CHART_COLORS.text, fontSize: 9 }} 
                      axisLine={{ stroke: CHART_COLORS.grid }}
                      interval={0}
                      padding={{ left: 5, right: 10 }}
                    />
                    <YAxis 
                      tick={{ fill: CHART_COLORS.text, fontSize: 9 }} 
                      axisLine={{ stroke: CHART_COLORS.grid }}
                      tickFormatter={(v) => v.toLocaleString("id-ID")}
                      width={40}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: number, name: string) => [
                        `${value.toLocaleString("id-ID")} L`, 
                        name === "pagi" ? "Pagi" : "Malam"
                      ]}
                    />
                    {/* Legend Pagi/Malam selalu tampil (termasuk 1 hari) */}
                    <Legend 
                      wrapperStyle={{ paddingTop: 5, fontSize: 10 }}
                      formatter={(value) => (
                        <span style={{ color: CHART_COLORS.text, fontSize: 10 }}>
                          {value === "pagi" ? "Pagi" : "Malam"}
                        </span>
                      )}
                    />
                    <Bar dataKey="pagi" name="pagi" fill="#f59e0b" stackId="a" radius={[0, 0, 0, 0]} isAnimationActive={!forceRenderAll}>
                      {/* Label Pagi di dalam bar: putih tipis */}
                      <LabelList 
                        dataKey="pagi" 
                        position="center" 
                        style={{ fill: "#ffffff", fontSize: 7, fontWeight: 400 }} 
                        formatter={(v: number) => v > 0 ? v.toLocaleString("id-ID") : ""} 
                      />
                    </Bar>
                    <Bar dataKey="malam" name="malam" fill="#3b82f6" stackId="a" radius={[4, 4, 0, 0]} isAnimationActive={!forceRenderAll}>
                      {/* Label Malam di dalam bar: putih tipis */}
                      <LabelList 
                        dataKey="malam" 
                        position="center" 
                        style={{ fill: "#ffffff", fontSize: 7, fontWeight: 400 }}
                        formatter={(v: number) => v > 0 ? v.toLocaleString("id-ID") : ""} 
                      />
                      {/* Label TOTAL harian di atas stack: hitam tanpa bold untuk profesional */}
                      <LabelList 
                        dataKey="total" 
                        position="top" 
                        offset={5}
                        style={{ fill: "#374151", fontSize: 9, fontWeight: 500 }} 
                        formatter={(v: number) => v > 0 ? v.toLocaleString("id-ID") : ""}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ScrollableChartWrapper>
              )}
            </CardContent>
          </Card>
          </LazyChartSection>
        ))}

        {/* Weather Summary Chart */}
        <LazyChartSection height={300} forceRender={forceRenderAll}>
          <WeatherSummaryChart logs={logs} forceFullWidth={forceRenderAll} disableAnimation={forceRenderAll} />
        </LazyChartSection>

        {/* Status Alat - Pie Chart with proper overflow handling */}
      <LazyChartSection height={300} forceRender={forceRenderAll}>
        <Card className="bg-white border border-gray-200" id="chart-status">
          <CardHeader className="border-b border-gray-100 py-2 md:py-3">
            <CardTitle className="text-xs md:text-sm font-medium text-gray-900 flex items-center gap-1 md:gap-2 text-left flex-wrap">
              Status Alat
              {logs.length > 1 && (
                <span className="text-[10px] md:text-xs font-normal text-green-700 bg-green-50 border border-green-200 rounded px-1.5 md:px-2 py-0.5">
                  {logs.length} shift
                </span>
              )}
              {logs.length === 1 && (
                <span className="text-[10px] md:text-xs font-normal text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 md:px-2 py-0.5">
                  {logs[0]?.shift === 'pagi' ? 'Pagi' : 'Malam'}
                </span>
              )}
              <span className="text-[10px] md:text-xs font-normal text-gray-500 bg-gray-50 border border-gray-200 rounded px-1.5 md:px-2 py-0.5 no-export hidden md:inline">Klik untuk detail</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2 md:pt-4 overflow-visible">
            {statusData.length > 0 ? (
              <ScrollableChartWrapper dataCount={statusData.length} minWidthPerItem={100} minTotalWidth={320} forceFullWidth={forceRenderAll}>
              <ResponsiveContainer width="100%" height={isMobile ? 240 : 280}>
                <PieChart margin={isMobile ? { top: 10, right: 50, bottom: 10, left: 50 } : { top: 20, right: 80, bottom: 20, left: 80 }}>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={isMobile ? 35 : 50}
                    outerRadius={isMobile ? 60 : 80}
                    paddingAngle={2}
                    dataKey="value"
                    isAnimationActive={!forceRenderAll}
                    label={({ name, value, cx, cy, midAngle, outerRadius }) => {
                      const percentage = totalEquipment > 0 ? ((value / totalEquipment) * 100).toFixed(0) : 0;
                      const RADIAN = Math.PI / 180;
                      const radius = outerRadius + (isMobile ? 18 : 25);
                      const x = cx + radius * Math.cos(-midAngle * RADIAN);
                      const y = cy + radius * Math.sin(-midAngle * RADIAN);
                      return (
                        <text 
                          x={x} 
                          y={y} 
                          fill={CHART_COLORS.text} 
                          textAnchor={x > cx ? "start" : "end"} 
                          dominantBaseline="central"
                          style={{ fontSize: isMobile ? 9 : 11, fontWeight: 600 }}
                        >
                          {`${name}: ${value} (${percentage}%)`}
                        </text>
                      );
                    }}
                    labelLine={{ stroke: CHART_COLORS.text, strokeWidth: 1 }}
                    style={{ cursor: "pointer" }}
                    onClick={(_, index) => handlePieClick(statusData[index])}
                  >
                    {statusData.map((entry, index) => (
                      <Cell 
                        key={`cell-${index}`} 
                        fill={STATUS_COLORS[STATUS_NAMES.indexOf(entry.name)] || STATUS_COLORS[0]} 
                        style={{ cursor: "pointer" }}
                      />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={tooltipStyle}
                    formatter={(value: number, name: string) => {
                      const percentage = totalEquipment > 0 ? ((value / totalEquipment) * 100).toFixed(1) : 0;
                      return [`${value} alat (${percentage}%)`, name];
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              </ScrollableChartWrapper>
            ) : (
              <div className="h-[280px] flex items-center justify-center text-gray-500">
                Tidak ada data alat
              </div>
            )}
          </CardContent>
        </Card>
        </LazyChartSection>

        {/* Jam Operasi per Alat - Tampilkan semua (tanpa tabs Top 10/Semua) */}
        {allHmChartData.length > 0 && (
          <LazyChartSection height={350} forceRender={forceRenderAll}>
          <Card className="bg-white border border-gray-200" id="chart-hm">
            <CardHeader className="border-b border-gray-100 py-3">
              <CardTitle className="text-sm font-medium text-gray-900 flex items-center justify-between flex-nowrap text-left">
                <span className="whitespace-nowrap">Jam Operasi per Alat</span>
                <span className="text-xs font-normal text-gray-600 bg-gray-100 border border-gray-200 rounded px-2 py-0.5 whitespace-nowrap ml-2">
                  Total: {totalOperatingHours.toLocaleString("id-ID", { maximumFractionDigits: 1 })}j
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {/* Tampilkan semua alat dengan jam > 0 */}
              <ResponsiveContainer width="100%" height={Math.max(350, allHmChartData.length * 32)}>
                <BarChart
                  data={allHmChartData}
                  layout="vertical"
                  margin={{ top: 8, right: 80, left: 8, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis
                    type="number"
                    tick={{ fill: CHART_COLORS.text, fontSize: 10 }}
                    axisLine={{ stroke: CHART_COLORS.grid }}
                    tickFormatter={(v) => `${v}j`}
                    domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.2)]}
                  />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={70}
                    tick={{ fill: CHART_COLORS.text, fontSize: 9, fontWeight: 600 }}
                    axisLine={{ stroke: CHART_COLORS.grid }}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: number) => [`${Number.isInteger(value) ? value : value.toFixed(1)} jam`, "Jam Operasi"]}
                  />
                  <Bar dataKey="hm" name="Jam Operasi" fill={CHART_COLORS.mining} radius={[0, 4, 4, 0]} isAnimationActive={!forceRenderAll}>
                    <LabelList
                      dataKey="hm"
                      position="right"
                      style={{ fill: CHART_COLORS.text, fontSize: 9, fontWeight: 700 }}
                      formatter={(v: number) => `${Number.isInteger(v) ? v : v.toFixed(1)}j`}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="mt-2 text-[10px] text-gray-500 text-left border-t border-gray-100 pt-2">
                Perhitungan: (HM Akhir - HM Awal) atau durasi operasi per alat
              </div>
            </CardContent>
          </Card>
          </LazyChartSection>
        )}
      </div>

      {/* Status Detail Dialog */}
      <Dialog open={!!statusDetail} onOpenChange={() => setStatusDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-gray-900">
              Alat dengan Status: 
              <Badge 
                variant="outline"
                className={
                  statusDetail?.status === "operasi" ? "border-green-500 text-green-600 bg-green-50" :
                  statusDetail?.status === "standby" ? "border-yellow-500 text-yellow-600 bg-yellow-50" :
                  statusDetail?.status === "breakdown" ? "border-red-500 text-red-600 bg-red-50" :
                  "border-blue-500 text-blue-600 bg-blue-50"
                }
              >
                {statusDetail?.statusLabel}
              </Badge>
              <span className="text-gray-500 font-normal text-sm">
                ({statusDetail?.equipment.length || 0} alat)
              </span>
            </DialogTitle>
          </DialogHeader>
          
          {statusDetail && statusDetail.equipment.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50">
                  <TableHead className="text-gray-700">Alat</TableHead>
                  <TableHead className="text-gray-700">Kode</TableHead>
                  <TableHead className="text-gray-700">Tanggal</TableHead>
                  <TableHead className="text-gray-700">Shift</TableHead>
                  <TableHead className="text-gray-700">Operator</TableHead>
                  {!isPublicView && <TableHead className="w-[80px]"></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {statusDetail.equipment.map((eq, i) => (
                  <TableRow key={i} className="hover:bg-gray-50">
                    <TableCell className="font-medium text-gray-900">{eq.name}</TableCell>
                    <TableCell className="text-gray-600">{eq.code}</TableCell>
                    <TableCell className="text-gray-600">{format(new Date(eq.date), "dd/MM/yy")}</TableCell>
                    <TableCell className="text-gray-600">{eq.shift === "pagi" ? "Pagi" : "Malam"}</TableCell>
                    <TableCell className="text-gray-600">{eq.operator}</TableCell>
                    {!isPublicView && (
                      <TableCell>
                        <Button 
                          size="sm" 
                          variant="ghost"
                          className="text-gray-600 hover:text-gray-900"
                          onClick={() => {
                            setStatusDetail(null);
                            navigate(`/tools/operation-log/${eq.logId}`);
                          }}
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-gray-500 text-center py-8">Tidak ada data</p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
