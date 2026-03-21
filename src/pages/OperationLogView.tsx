import { useNavigate, useParams, Link } from "react-router-dom";
import { useEffect, useState as useStateHook } from "react";
import { Layout } from "@/components/layout/Layout";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FadeIn } from "@/components/animations";
import { ExportDialog, ExportOptions } from "@/components/operation-log/ExportDialog";
import { OperationLogCharts } from "@/components/operation-log/OperationLogCharts";
import { WeatherTimeline, parseWeatherString, WEATHER_CONFIG } from "@/components/operation-log/WeatherTimeline";
import { useOperationLog, useDeleteOperationLog } from "@/hooks/useOperationLogs";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { exportToXLSX, exportToPDF } from "@/utils/operationLogExport";
import { WEATHER_OPTIONS, STATUS_OPTIONS, SHIFT_OPTIONS, VISIBILITY_OPTIONS } from "@/types/operationLog";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { useState, useMemo, useRef } from "react";
import { toast } from "sonner";
import { PostDownloadReminder, getPostDownloadReminderEnabled } from "@/components/operation-log/PostDownloadReminder";
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Download,
  Loader2,
  Sun,
  Moon,
  Factory,
  Fuel,
  MapPin,
  Wrench,
  Lock,
  Users,
  Globe,
  FileEdit,
  User,
  Pickaxe,
  Droplets,
  Ship,
  Package,
  FileText,
  BarChart3,
  CloudSun,
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function OperationLogView() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [forceDesktopCharts, setForceDesktopCharts] = useState(false);
  const chartImagesRef = useRef<string[]>([]);

  const { data: log, isLoading } = useOperationLog(id || "");
  const deleteLog = useDeleteOperationLog();

  // For pagi shifts, fetch same-date malam stock_ore
  const [malamStockOre, setMalamStockOre] = useStateHook<number | null>(null);
  useEffect(() => {
    if (!log || log.shift !== 'pagi') {
      setMalamStockOre(null);
      return;
    }
    const fetchMalamStockOre = async () => {
      const { data } = await supabase
        .from('operation_logs')
        .select('stock_ore')
        .eq('date', log.date)
        .eq('shift', 'malam')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      setMalamStockOre(data?.stock_ore ?? null);
    };
    fetchMalamStockOre();
  }, [log?.date, log?.shift]);

  // Check if current user can modify this log
  const canModify = user?.id === log?.created_by || isAdmin;

  // Parse weather entries from weather string or notes - MUST be before any early returns
  const weatherEntries = useMemo(() => {
    if (!log?.shift) return [];
    
    // First try to extract weather timeline from notes (new format)
    if (log?.notes) {
      const match = log.notes.match(/\[Weather Timeline: ([^\]]+)\]/);
      if (match && match[1]) {
        return parseWeatherString(match[1], log.shift as "pagi" | "malam");
      }
    }
    
    // Fallback to weather column (simple format)
    if (log?.weather) {
      return parseWeatherString(log.weather, log.shift as "pagi" | "malam");
    }
    
    return [];
  }, [log?.weather, log?.notes, log?.shift]);

  // Check if weather has timeline data (multiple entries or has time-based data from API)
  const hasWeatherTimeline = useMemo(() => {
    if (weatherEntries.length > 1) return true;
    // Also show timeline if single entry has specific time range (from API, not just full shift default)
    if (weatherEntries.length === 1) {
      const entry = weatherEntries[0];
      const hasTimeData = entry.precipitation_mm !== undefined || 
        (log?.notes?.includes('[Weather Timeline:'));
      return hasTimeData;
    }
    return false;
  }, [weatherEntries, log?.notes]);

  const handleDelete = () => {
    if (id) {
      deleteLog.mutate(id, {
        onSuccess: () => navigate("/tools/operation-log"),
      });
    }
  };

  // Function to capture charts as images — animations disabled, scale 3, batched
  const captureCharts = async (): Promise<string[]> => {
    const chartIds = [
      "chart-production",
      "chart-breakdown",
      "chart-bbm",
      "chart-weather",
      "chart-status",
      "chart-hm",
    ];
    
    // Force desktop chart rendering
    setForceDesktopCharts(true);
    
    // forceRenderAll + isAnimationActive=false → labels render instantly
    // Brief wait for React re-render
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // No SVG label polling needed — animations are disabled
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Hide no-export elements before capture
    const noExportElements = document.querySelectorAll(".no-export");
    noExportElements.forEach((el) => {
      (el as HTMLElement).style.display = "none";
    });
    
    // Pre-load html2canvas once
    const html2canvas = (await import("html2canvas")).default;
    
    // Batched parallel capture — max 3 at a time
    const BATCH_SIZE = 3;
    const allResults: (string | null)[] = [];
    
    for (let i = 0; i < chartIds.length; i += BATCH_SIZE) {
      const batch = chartIds.slice(i, i + BATCH_SIZE);
      
      const batchResults = await Promise.all(batch.map(async (chartId) => {
        const element = document.getElementById(chartId);
        if (!element) return null;
        try {
          const rect = element.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return null;
          
          const canvas = await html2canvas(element, {
            backgroundColor: "#ffffff",
            scale: 2,
            useCORS: true,
            logging: false,
            windowWidth: 1200,
            width: 1200,
          });
          const imgData = canvas.toDataURL("image/jpeg", 0.75);
          return (imgData && imgData !== "data:,") ? imgData : null;
        } catch (e) {
          console.error(`Failed to capture chart ${chartId}:`, e);
          return null;
        }
      }));
      
      allResults.push(...batchResults);
    }
    
    const chartImages = allResults.filter((img): img is string => img !== null);
    
    // Restore no-export elements
    noExportElements.forEach((el) => {
      (el as HTMLElement).style.display = "";
    });
    
    // Restore mobile chart rendering
    setForceDesktopCharts(false);
    
    return chartImages;
  };

  const handleExport = async (options: ExportOptions) => {
    if (!log) return;
    setIsExporting(true);
    try {
      const title = `Laporan Operasional - ${format(new Date(log.date), "dd MMMM yyyy", { locale: idLocale })} Shift ${log.shift === "pagi" ? "Pagi" : "Malam"}`;

      // FIX: Capture charts FIRST before user can switch tabs
      let chartImages: string[] | undefined;
      if (options.format === "pdf" && options.includeCharts) {
        toast.info("Memproses grafik...");
        chartImages = await captureCharts();
        // Store in ref so PDF generation can use them even if tab is switched
        chartImagesRef.current = chartImages;
      }

      toast.info("Sedang membuat file...");

      if (options.format === "xlsx") {
        await exportToXLSX([log], options.filename, options, "daily");
      } else {
        await exportToPDF([log], options.filename, title, options, "daily", chartImages);
      }
      setShowExportDialog(false);
      toast.success("Export berhasil!");
      
      // Show post-download reminder
      if (getPostDownloadReminderEnabled()) {
        setShowReminder(true);
      }
    } catch (error) {
      console.error("Export error:", error);
      toast.error("Gagal export. Silakan coba lagi.");
    } finally {
      setIsExporting(false);
    }
  };

  const getDefaultFilename = () => {
    if (!log) return "laporan-operasional";
    if (log.report_title) {
      return log.report_title.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    }
    return `laporan-operasional-${format(new Date(log.date), "yyyy-MM-dd")}-${log.shift}`;
  };

  const getPeriodLabel = () => {
    if (!log) return "";
    return `${format(new Date(log.date), "dd MMMM yyyy", { locale: idLocale })} - Shift ${log.shift === "pagi" ? "Pagi" : "Malam"}`;
  };

  const getWeatherLabel = (weather: string | null) => {
    return WEATHER_OPTIONS.find((w) => w.value === weather)?.label || weather || "-";
  };

  const getStatusBadge = (status: string) => {
    const opt = STATUS_OPTIONS.find((s) => s.value === status);
    const colorMap: Record<string, string> = {
      operasi: "bg-green-500/10 text-green-600 border-green-500/20",
      standby: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
      breakdown: "bg-red-500/10 text-red-600 border-red-500/20",
      maintenance: "bg-blue-500/10 text-blue-600 border-blue-500/20",
      "-": "bg-gray-400/10 text-gray-500 border-gray-400/20",
    };
    return (
      <Badge variant="outline" className={colorMap[status] || ""}>
        {opt?.label || status}
      </Badge>
    );
  };

  const getVisibilityInfo = (visibility: string) => {
    const config = {
      draft: { icon: FileEdit, label: "Draft", className: "bg-gray-100 text-gray-600 border-gray-200" },
      private: { icon: Lock, label: "Private", className: "bg-amber-100 text-amber-700 border-amber-200" },
      team: { icon: Users, label: "Tim", className: "bg-blue-100 text-blue-700 border-blue-200" },
      published: { icon: Globe, label: "Publik", className: "bg-green-100 text-green-700 border-green-200" },
    };
    return config[visibility as keyof typeof config] || config.team;
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="min-h-screen pt-24 pb-16 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </Layout>
    );
  }

  if (!log) {
    return (
      <Layout>
        <div className="min-h-screen pt-24 pb-16">
          <div className="container-custom text-center">
            <h1 className="text-2xl font-bold mb-4">Laporan tidak ditemukan</h1>
            <Link to="/tools/operation-log">
              <Button>Kembali ke Daftar</Button>
            </Link>
          </div>
        </div>
      </Layout>
    );
  }

  // Use mining_volume for achievement calculation
  const miningVolume = log.mining_volume || 0;
  const achievement = log.production_target
    ? (miningVolume / log.production_target) * 100
    : 0;

  const totalHM = (log.equipment_logs || []).reduce(
    (sum, eq) => {
      if (eq.hm_pending) return sum;
      // Skip if only one of start/end is filled (partial data)
      if ((eq.hm_start != null && eq.hm_start > 0) && (eq.hm_end == null || eq.hm_end === 0)) return sum;
      if ((eq.hm_end != null && eq.hm_end > 0) && (eq.hm_start == null || eq.hm_start === 0)) return sum;
      const delta = (eq.hm_end || 0) - (eq.hm_start || 0);
      return sum + (delta > 0 ? delta : 0);
    },
    0
  );
  const totalFuelUsed = (log.equipment_logs || []).reduce(
    (sum, eq) => sum + (eq.fuel_filled || 0),
    0
  );

  const visibilityInfo = getVisibilityInfo(log.visibility || "team");
  const VisibilityIcon = visibilityInfo.icon;

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom max-w-4xl">
          <FadeIn>
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
              <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => navigate("/tools/operation-log")}>
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div>
                  <h1 className="text-2xl md:text-3xl font-display font-bold">
                    {log.report_title || format(new Date(log.date), "dd MMMM yyyy", { locale: idLocale })}
                  </h1>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
                    {log.report_title && (
                      <>
                        <span>{format(new Date(log.date), "dd MMMM yyyy", { locale: idLocale })}</span>
                        <span>•</span>
                      </>
                    )}
                    <Badge variant="outline" className="gap-1">
                      {log.shift === "pagi" ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
                      Shift {SHIFT_OPTIONS.find((s) => s.value === log.shift)?.label.split(" ")[0]}
                    </Badge>
                    <span>•</span>
                    <span>{getWeatherLabel(log.weather)}</span>
                    <span>•</span>
                    <Badge variant="outline" className={`gap-1 ${visibilityInfo.className}`}>
                      <VisibilityIcon className="h-3 w-3" />
                      {visibilityInfo.label}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowExportDialog(true)}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </Button>

                {canModify && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => navigate(`/tools/operation-log/${id}/edit`)}>
                      <Pencil className="h-4 w-4 mr-2" />
                      Edit
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setShowDeleteDialog(true)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                )}

                {!canModify && (
                  <Badge variant="outline" className="gap-1 text-muted-foreground">
                    <Lock className="h-3 w-3" />
                    Hanya baca
                  </Badge>
                )}
              </div>
            </div>

            {/* Production Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              <Card className="glass">
                <CardContent className="pt-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/30">
                      <Pickaxe className="h-5 w-5 text-amber-600" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Mining</p>
                      <p className="text-lg font-bold">{(log.mining_volume || 0).toLocaleString()} ton</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass">
                <CardContent className="pt-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                      <Droplets className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Washing</p>
                      <p className="text-lg font-bold">{(log.washing_volume || 0).toLocaleString()} ton</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass">
                <CardContent className="pt-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-cyan-100 dark:bg-cyan-900/30">
                      <Ship className="h-5 w-5 text-cyan-600" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Barging</p>
                      <p className="text-lg font-bold">{(log.barging_volume || 0).toLocaleString()} ton</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass">
                <CardContent className="pt-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/30">
                      <Package className="h-5 w-5 text-orange-600" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Stock Ore</p>
                      <p className="text-lg font-bold">{(log.shift === 'pagi' && malamStockOre != null ? malamStockOre : (log.stock_ore || 0)).toLocaleString()} ton</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Operation Hours & Achievement Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <Card className="glass">
                <CardContent className="pt-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
                      <Wrench className="h-5 w-5 text-green-600" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Total Jam Operasi</p>
                      <p className="text-lg font-bold">{totalHM.toLocaleString(undefined, { maximumFractionDigits: 1 })} jam</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass">
                <CardContent className="pt-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-900/30">
                      <Factory className="h-5 w-5 text-slate-600" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Target</p>
                      <p className="text-lg font-bold">{(log.production_target || 0).toLocaleString()} ton</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass">
                <CardContent className="pt-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30">
                      <Fuel className="h-5 w-5 text-purple-600" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">BBM Terisi (Unit)</p>
                      <p className="text-lg font-bold">{totalFuelUsed.toLocaleString()} L</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass">
                <CardContent className="pt-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground">Pencapaian Mining</p>
                      <p
                        className={`text-2xl font-bold ${
                          achievement >= 100
                            ? "text-green-600"
                            : achievement >= 80
                            ? "text-amber-600"
                            : "text-red-600"
                        }`}
                      >
                        {achievement.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Location & Notes */}
            {(log.pit_location || log.notes || log.auto_notes) && (
              <Card className="glass mb-6">
                <CardContent className="pt-4 space-y-3">
                  {log.pit_location && (
                    <div className="flex items-center gap-2 text-sm">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">Lokasi:</span>
                      <span>{log.pit_location}</span>
                    </div>
                  )}
                  {log.auto_notes && (
                    <div>
                      <p className="text-sm font-medium mb-1 flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        Catatan Sistem:
                      </p>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap bg-primary/5 p-3 rounded-lg">
                        {log.auto_notes}
                      </p>
                    </div>
                  )}
                  {log.notes && (
                    <div>
                       <p className="text-sm font-medium mb-1">Catatan / Kendala:</p>
                       <p className="text-sm text-muted-foreground whitespace-pre-wrap">{log.notes?.replace(/\s*\[Weather Timeline:[^\]]*\]/g, '').trim()}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Weather Timeline - Show if there's timeline data */}
            {hasWeatherTimeline && (
              <Card className="glass mb-6">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <CloudSun className="h-5 w-5 text-primary" />
                    Detail Cuaca Shift
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {/* Visual Timeline Bar */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>{log.shift === "pagi" ? "06:00" : "18:00"}</span>
                        <span>{log.shift === "pagi" ? "12:00" : "00:00"}</span>
                        <span>{log.shift === "pagi" ? "18:00" : "06:00"}</span>
                      </div>
                      <div className="relative h-8 bg-muted rounded-lg overflow-hidden border">
                        {weatherEntries.map((entry, idx) => {
                          const config = WEATHER_CONFIG[entry.weather];
                          const Icon = config.icon;
                          
                          // Calculate position
                          const shiftStart = log.shift === "pagi" ? 6 * 60 : 18 * 60;
                          const totalShiftMinutes = 12 * 60;
                          const [startH, startM] = entry.start_time.split(":").map(Number);
                          const [endH, endM] = entry.end_time.split(":").map(Number);
                          
                          let startMinutes = startH * 60 + startM;
                          let endMinutes = endH * 60 + endM;
                          
                          if (log.shift === "malam") {
                            if (startMinutes < 18 * 60) startMinutes += 24 * 60;
                            if (endMinutes < 18 * 60) endMinutes += 24 * 60;
                          }
                          
                          const left = Math.max(0, (startMinutes - shiftStart) / totalShiftMinutes * 100);
                          const width = Math.min(100 - left, (endMinutes - startMinutes) / totalShiftMinutes * 100);
                          
                          return (
                            <div
                              key={entry.id}
                              className={cn("absolute top-0 h-full flex items-center justify-center", config.barColor)}
                              style={{ left: `${left}%`, width: `${width}%` }}
                              title={`${config.label}: ${entry.start_time} - ${entry.end_time}`}
                            >
                              {width > 8 && <Icon className="h-4 w-4 text-white drop-shadow-sm" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    
                    {/* Weather Entries List */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {weatherEntries.map((entry) => {
                        const config = WEATHER_CONFIG[entry.weather];
                        const Icon = config.icon;
                        const [startH, startM] = entry.start_time.split(":").map(Number);
                        const [endH, endM] = entry.end_time.split(":").map(Number);
                        let duration = (endH * 60 + endM - startH * 60 - startM) / 60;
                        if (duration < 0) duration += 24;
                        
                        return (
                          <div
                            key={entry.id}
                            className={cn("flex items-center gap-2 p-2 rounded-lg", config.gradient)}
                          >
                            <Icon className={cn("h-5 w-5", config.color)} />
                            <div className="flex-1">
                              <p className="text-sm font-medium">{config.label}</p>
                              <p className="text-xs text-muted-foreground">
                                {entry.start_time} - {entry.end_time} ({duration.toFixed(1)}j)
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Visual Charts */}
            <Card className="glass mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" />
                  Grafik Visual
                </CardTitle>
              </CardHeader>
              <CardContent
                style={forceDesktopCharts ? { minWidth: 1200, width: 1200, overflow: 'visible' } : undefined}
              >
                <OperationLogCharts logs={[log]} viewType="daily" forceDesktop={forceDesktopCharts} forceRenderAll={forceDesktopCharts} />
              </CardContent>
            </Card>

            {/* Equipment Logs */}
            <Card className="glass">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wrench className="h-5 w-5 text-primary" />
                    Data Alat Berat
                  </div>
                  <Badge variant="outline">{log.equipment_logs?.length || 0} unit</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {log.equipment_logs && log.equipment_logs.length > 0 ? (
                  <>
                    {/* Summary */}
                    <div className="grid grid-cols-2 gap-4 mb-4 p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="text-xs text-muted-foreground">Total Jam Operasi</p>
                        <p className="text-lg font-bold">{totalHM.toFixed(2)} jam</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Total Pengisian BBM</p>
                        <p className="text-lg font-bold">{totalFuelUsed.toLocaleString()} L</p>
                      </div>
                    </div>

                    <Separator className="mb-4" />

                    {/* Table */}
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Alat</TableHead>
                            <TableHead>Kode</TableHead>
                            <TableHead className="text-right">HM Awal</TableHead>
                            <TableHead className="text-right">HM Akhir</TableHead>
                            <TableHead className="text-right">HM Total</TableHead>
                            <TableHead className="text-right">BBM (L)</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Operator</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {log.equipment_logs.map((eq) => (
                            <TableRow key={eq.id}>
                              <TableCell className="font-medium">{eq.equipment_name}</TableCell>
                              <TableCell>{eq.equipment_code || "-"}</TableCell>
                              <TableCell className="text-right font-mono">{eq.hm_start || 0}</TableCell>
                              <TableCell className="text-right font-mono">{eq.hm_end || 0}</TableCell>
                              <TableCell className="text-right font-mono font-bold">
                                {((eq.hm_end || 0) - (eq.hm_start || 0)).toFixed(2)}
                              </TableCell>
                              <TableCell className="text-right font-mono">{eq.fuel_filled || 0}</TableCell>
                              <TableCell>{getStatusBadge(eq.status)}</TableCell>
                              <TableCell>{eq.operator_name || "-"}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    Tidak ada data alat untuk laporan ini
                  </div>
                )}
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </div>

      {/* Delete Confirmation */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Laporan?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini tidak dapat dibatalkan. Laporan operasional tanggal{" "}
              {format(new Date(log.date), "dd MMMM yyyy", { locale: idLocale })} shift{" "}
              {log.shift === "pagi" ? "pagi" : "malam"} dan semua data alat terkait akan dihapus.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteLog.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Export Dialog */}
      <ExportDialog
        open={showExportDialog}
        onOpenChange={setShowExportDialog}
        onExport={handleExport}
        defaultFilename={getDefaultFilename()}
        periodLabel={getPeriodLabel()}
        isExporting={isExporting}
        logs={log ? [log] : []}
      />

      {/* Post-Download Reminder */}
      <PostDownloadReminder open={showReminder} onClose={() => setShowReminder(false)} />
    </Layout>
  );
}
