import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { parseIndonesianNumber } from "@/lib/indonesianNumber";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { PaginationJump } from "@/components/operation-log/PaginationJump";
import { FadeIn } from "@/components/animations";
import { CalendarNavigation } from "@/components/calendar/CalendarNavigation";
import { OperationLogStats } from "@/components/operation-log/OperationLogStats";
import { OperationLogCharts } from "@/components/operation-log/OperationLogCharts";
import { OperationalNotesSection } from "@/components/operation-log/OperationalNotesSection";
import { OperationLogFilter, OperationLogFilters } from "@/components/operation-log/OperationLogFilter";
import { ExportDialog, ExportOptions } from "@/components/operation-log/ExportDialog";
import { ProgressCardMulti } from "@/components/operation-log/ProgressCardMulti";
import { BulkUploadDialog, ParsedData } from "@/components/operation-log/BulkUploadDialog";
import { DuplicateDetectionDialog } from "@/components/operation-log/DuplicateDetectionDialog";
import { useOperationLogs, useDeleteOperationLog, useSoftDeleteOperationLog, useRestoreOperationLog, useDeletedOperationLogs, useMonthlyProductionTotals, useAllOperationLogs, useAllTargetsProductionTotals, useLatestOperationLogDate } from "@/hooks/useOperationLogs";
import { useBulkUpsertOperationLogs, useBulkDeleteOperationLogs } from "@/hooks/useBulkOperations";
import { BulkWeatherFetchDialog } from "@/components/operation-log/BulkWeatherFetchDialog";
import { parseWeatherString as parseWeatherStringFn, calculateWeatherSummary as calculateWeatherSummaryFn } from "@/components/operation-log/WeatherTimeline";
import { useDuplicateDetection } from "@/hooks/useDuplicateDetection";
import { useActiveTargets, ProductionTarget, calculateTargetProgress } from "@/hooks/useProductionTargets";
import { exportToXLSX, exportToPDF, exportEmptyTemplatePDF, exportEmptyTemplateXLSX } from "@/utils/operationLogExport";
import { WEATHER_OPTIONS, VISIBILITY_OPTIONS, isProductionEquipment } from "@/types/operationLog";
import { getUniqueEquipmentCount } from "@/lib/equipmentUtils";
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subMonths, addMonths, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  ArrowLeft,
  CloudSun,
  Plus,
  MoreVertical,
  Eye,
  Pencil,
  Trash2,
  Download,
  Sun,
  Moon,
  Loader2,
  BarChart3,
  List,
  Database,
  Lock,
  Users,
  Globe,
  FileEdit,
  Search,
  X,
  FileText,
  FileSpreadsheet,
  Upload,
  CheckSquare,
  Square,
  Link2,
  ClipboardCheck,
  ExternalLink,
  History,
  RotateCcw,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { PostDownloadReminder, ReminderSettings, getPostDownloadReminderEnabled } from "@/components/operation-log/PostDownloadReminder";
import { ExportOverlay } from "@/components/operation-log/ExportOverlay";

type ViewType = "all" | "daily" | "weekly" | "monthly";
type DisplayMode = "list" | "chart";

export default function OperationLogList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const [viewType, setViewType] = useState<ViewType>("daily");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("list");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [filters, setFilters] = useState<OperationLogFilters>({});
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isCapturingCharts, setIsCapturingCharts] = useState(false);
  const [exportOverlayMessage, setExportOverlayMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [showDuplicateDialog, setShowDuplicateDialog] = useState(false);
  const [showBulkWeatherDialog, setShowBulkWeatherDialog] = useState(false);
  const [isRecalculatingStockOre, setIsRecalculatingStockOre] = useState(false);
  // PERBAIKAN 1: Initial Stock Ore Dialog
  const [showInitialStockDialog, setShowInitialStockDialog] = useState(false);
  const [initialStockOreValue, setInitialStockOreValue] = useState<string>("0");
  const [showReminder, setShowReminder] = useState(false);
  const [showReminderSettings, setShowReminderSettings] = useState(false);
  const pageSize = 15;

  // LocalStorage key for persisting filters
  const STORAGE_KEY = "operationLogFilters";

  // Fetch latest operation log date for auto-navigation
  const { data: latestDate } = useLatestOperationLogDate();

  // Load saved filters from localStorage on mount
  // Only auto-navigate to latestDate on FIRST visit per session; afterwards, preserve user's state
  const hasInitialized = useRef(false);
  useEffect(() => {
    if (hasInitialized.current) return;
    
    const saved = localStorage.getItem(STORAGE_KEY);
    const alreadyVisitedThisSession = sessionStorage.getItem('operationLogInitialized');

    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.viewType) setViewType(parsed.viewType);
        if (parsed.displayMode) setDisplayMode(parsed.displayMode);
        if (parsed.searchQuery) setSearchQuery(parsed.searchQuery);
        if (parsed.currentPage) setCurrentPage(parsed.currentPage);
        if (parsed.filters) {
          setFilters({
            ...parsed.filters,
            startDate: parsed.filters.startDate ? new Date(parsed.filters.startDate) : undefined,
            endDate: parsed.filters.endDate ? new Date(parsed.filters.endDate) : undefined,
          });
        }
        // If user already visited this session, restore their saved date (don't override with latestDate)
        if (alreadyVisitedThisSession && parsed.currentDate) {
          setCurrentDate(new Date(parsed.currentDate));
          hasInitialized.current = true;
          return;
        }
      } catch (e) {
        console.error("Failed to parse saved filters", e);
      }
    }
    
    // First visit this session: navigate to latest date when available
    if (latestDate) {
      setCurrentDate(latestDate);
      hasInitialized.current = true;
      sessionStorage.setItem('operationLogInitialized', 'true');
    }
  }, [latestDate]);

  // Save filters to localStorage whenever they change
  useEffect(() => {
    const dataToSave = {
      viewType,
      displayMode,
      searchQuery,
      currentPage,
      currentDate: currentDate.toISOString(),
      filters: {
        ...filters,
        startDate: filters.startDate?.toISOString(),
        endDate: filters.endDate?.toISOString(),
      },
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
  }, [viewType, displayMode, searchQuery, currentPage, currentDate, filters]);

  // Parse URL params for filter from ProductionTargets page or Review page
  useEffect(() => {
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const filterDate = searchParams.get("filterDate");
    const filterShift = searchParams.get("filterShift");
    
    if (filterDate) {
      // Deep-link from review page: set to daily view with specific date and shift
      setCurrentDate(parseISO(filterDate));
      setViewType("daily");
      if (filterShift === 'pagi' || filterShift === 'malam') {
        setFilters(prev => ({ ...prev, shift: filterShift }));
      }
      // Clear search params after applying
      setSearchParams({});
    } else if (startDate && endDate) {
      setFilters({
        ...filters,
        startDate: parseISO(startDate),
        endDate: parseISO(endDate),
      });
      setViewType("all");
      // Clear search params after applying
      setSearchParams({});
    }
  }, [searchParams]);

  const { data: activeTargets, isLoading: isLoadingTargets } = useActiveTargets(currentDate);
  const { data: monthlyTotals } = useMonthlyProductionTotals(currentDate);
  const { data: duplicates } = useDuplicateDetection();
  
  // Fetch per-target production totals using actual date ranges
  const { data: allTargetLogsData } = useAllTargetsProductionTotals(
    (activeTargets || []).map(t => ({ start_date: t.start_date, end_date: t.end_date }))
  );

  // Calculate progress for each active target
  const targetsWithProgress = useMemo(() => {
    if (!activeTargets) return [];
    
    return activeTargets.map((target) => {
      // Use per-target computed achieved from actual operation logs
      let achieved = 0;
      if (allTargetLogsData) {
        achieved = allTargetLogsData
          .filter(d => d.date >= target.start_date && (!target.end_date || d.date <= target.end_date))
          .reduce((sum, d) => sum + (d.mining_volume || 0), 0);
      } else if (monthlyTotals) {
        achieved = target.current_achieved || monthlyTotals.totalMining;
      }
      return { target, achieved };
    });
  }, [activeTargets, allTargetLogsData, monthlyTotals]);

  const deleteLog = useDeleteOperationLog();
  const softDeleteLog = useSoftDeleteOperationLog();
  const restoreLog = useRestoreOperationLog();
  const { data: deletedLogs = [], isLoading: isLoadingDeleted } = useDeletedOperationLogs();
  const bulkUpsert = useBulkUpsertOperationLogs();
  const bulkDelete = useBulkDeleteOperationLogs();

  // Calculate date range based on view type
  const getDateRange = () => {
    // If custom date filters are set, use those
    if (filters.startDate || filters.endDate) {
      return {
        start: filters.startDate ? format(filters.startDate, "yyyy-MM-dd") : undefined,
        end: filters.endDate ? format(filters.endDate, "yyyy-MM-dd") : undefined,
      };
    }

    switch (viewType) {
      case "all":
        return { start: undefined, end: undefined };
      case "daily":
        // Filter only the selected day, not entire month
        const selectedDay = format(currentDate, "yyyy-MM-dd");
        return {
          start: selectedDay,
          end: selectedDay,
        };
      case "weekly":
        return {
          start: format(startOfWeek(currentDate, { weekStartsOn: 1 }), "yyyy-MM-dd"),
          end: format(endOfWeek(currentDate, { weekStartsOn: 1 }), "yyyy-MM-dd"),
        };
      case "monthly":
        return {
          start: format(startOfMonth(currentDate), "yyyy-MM-dd"),
          end: format(endOfMonth(currentDate), "yyyy-MM-dd"),
        };
    }
  };

  const dateRange = getDateRange();
  
  // Paginated logs for list mode
  const { data: queryResult, isLoading } = useOperationLogs({
    startDate: dateRange.start,
    endDate: dateRange.end,
    shift: filters.shift,
    weather: filters.weather,
    pitLocation: filters.pitLocation,
    page: currentPage,
    pageSize,
  });

  // FIX: Fetch ALL logs for chart mode (not paginated) - ensures charts show all filtered data
  const { data: allFilteredLogs, refetch: refetchAllLogs, isFetching: isFetchingAll } = useAllOperationLogs({
    startDate: dateRange.start,
    endDate: dateRange.end,
    shift: filters.shift,
    weather: filters.weather,
    pitLocation: filters.pitLocation,
  });

  // Fetch full history up to the current period end so stock ore can be resolved forward correctly
  const { data: stockOreHistoryLogs } = useAllOperationLogs({
    endDate: dateRange.end,
  });
  
  // PERBAIKAN: useAllOperationLogs sekarang selalu aktif (enabled: true)
  // sehingga tidak perlu refetch manual untuk chart mode atau export
  // Data stats akan selalu dihitung dari SEMUA data sesuai filter, bukan hanya halaman yang terlihat

  const allLogs = queryResult?.data || [];
  const totalPages = queryResult?.totalPages || 1;
  const totalCount = queryResult?.totalCount || 0;

  // Live auto refresh when submit page writes new operation/equipment data
  const liveRefreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleLiveRefresh = useCallback(() => {
    if (liveRefreshTimeoutRef.current) {
      clearTimeout(liveRefreshTimeoutRef.current);
    }

    liveRefreshTimeoutRef.current = setTimeout(() => {
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["operation-logs"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs-all"] }),
        queryClient.invalidateQueries({ queryKey: ["monthly-production-totals"] }),
        queryClient.invalidateQueries({ queryKey: ["active-targets"] }),
      ]).catch((err) => console.error("Live refresh invalidate error:", err));
      refetchAllLogs();
    }, 350);
  }, [queryClient, refetchAllLogs]);

  useEffect(() => {
    const channel = supabase
      .channel("operation-log-live-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "operation_logs" }, scheduleLiveRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "equipment_logs" }, scheduleLiveRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "pending_submissions" }, scheduleLiveRefresh)
      .subscribe();

    return () => {
      if (liveRefreshTimeoutRef.current) {
        clearTimeout(liveRefreshTimeoutRef.current);
      }
      supabase.removeChannel(channel);
    };
  }, [scheduleLiveRefresh]);

  // Resolve stock ore using full history up to current period end,
  // so stale downstream DB rows don't break the dashboard card.
  const resolvedStockOreByLogId = useMemo(() => {
    const history = stockOreHistoryLogs || [];
    const shiftOrder = (shift?: string) => (shift === "pagi" ? 0 : 1);
    const washingPagiByDate = new Map<string, number>();

    history.forEach((log) => {
      if (log.shift === "pagi") {
        washingPagiByDate.set(log.date, Number(log.washing_volume || 0));
      }
    });

    let carry = 0;
    const resolved = new Map<string, number>();

    [...history]
      .sort((a, b) => a.date.localeCompare(b.date) || shiftOrder(a.shift) - shiftOrder(b.shift))
      .forEach((log) => {
        const rawStock = Number(log.stock_ore || 0);
        const washingMalam = Number(log.washing_volume || 0);
        const bargingMalam = Number(log.barging_volume || 0);
        const stockOreAdded = Number(log.stock_ore_added || 0);

        if (log.shift === "pagi") {
          const resolvedStock = carry > 0 ? carry : rawStock;
          resolved.set(log.id, resolvedStock);
          if (carry === 0 && rawStock > 0) {
            carry = rawStock;
          }
          return;
        }

        const washingPagi = washingPagiByDate.get(log.date) || 0;
        const hasMovement = washingPagi > 0 || washingMalam > 0 || bargingMalam > 0 || stockOreAdded > 0;
        let resolvedStock = carry;

        if (hasMovement) {
          resolvedStock = carry + washingPagi + washingMalam - bargingMalam + stockOreAdded;
        } else if (carry === 0 && rawStock > 0) {
          resolvedStock = rawStock;
        }

        carry = resolvedStock;
        resolved.set(log.id, resolvedStock);
      });

    return resolved;
  }, [stockOreHistoryLogs]);

  const logsWithResolvedStockOre = useMemo(() => {
    return allLogs.map((log) => ({
      ...log,
      stock_ore: resolvedStockOreByLogId.get(log.id) ?? log.stock_ore,
    }));
  }, [allLogs, resolvedStockOreByLogId]);

  const allFilteredLogsWithResolvedStockOre = useMemo(() => {
    const source = allFilteredLogs || [];
    return source.map((log) => ({
      ...log,
      stock_ore: resolvedStockOreByLogId.get(log.id) ?? log.stock_ore,
    }));
  }, [allFilteredLogs, resolvedStockOreByLogId]);

  // Filter logs by search query (client-side)
  const logs = useMemo(() => {
    if (!searchQuery.trim()) return logsWithResolvedStockOre;
    const query = searchQuery.toLowerCase();
    return logsWithResolvedStockOre.filter((log) => {
      const dateStr = format(new Date(log.date), "dd MMM yyyy", { locale: idLocale }).toLowerCase();
      const shiftStr = log.shift === "pagi" ? "pagi" : "malam";
      const title = (log.report_title || "").toLowerCase();
      const location = (log.pit_location || "").toLowerCase();
      const notes = (log.notes || "").toLowerCase();
      const autoNotes = (log.auto_notes || "").toLowerCase();
      return (
        dateStr.includes(query) ||
        shiftStr.includes(query) ||
        title.includes(query) ||
        location.includes(query) ||
        notes.includes(query) ||
        autoNotes.includes(query)
      );
    });
  }, [logsWithResolvedStockOre, searchQuery]);

  const logsForCharts = displayMode === "chart" && allFilteredLogsWithResolvedStockOre.length > 0
    ? allFilteredLogsWithResolvedStockOre
    : logsWithResolvedStockOre;

  const handleDelete = () => {
    if (deleteId && user) {
      // Use soft delete instead of permanent delete
      softDeleteLog.mutate({ id: deleteId, userId: user.id }, {
        onSuccess: () => {
          setDeleteId(null);
          setSelectedIds(new Set()); // Clear selection after delete
        },
      });
    }
  };

  const handleRestore = () => {
    if (restoreId) {
      restoreLog.mutate(restoreId, {
        onSuccess: () => {
          setRestoreId(null);
        },
      });
    }
  };

  const handlePermanentDelete = (id: string) => {
    deleteLog.mutate(id);
  };

  // Cancel ref for export
  const exportCancelledRef = useRef(false);

  const handleExport = async (options: ExportOptions) => {
    exportCancelledRef.current = false;
    setIsExporting(true);
    // Close the dialog immediately and show overlay
    setShowExportDialog(false);
    // Wait for dialog close animation to finish on mobile
    await new Promise(r => setTimeout(r, 350));
    setExportOverlayMessage("Mempersiapkan data...");
    try {
      const title = `Laporan Operasional - ${format(currentDate, "MMMM yyyy", { locale: idLocale })}`;
      const periodTypeMap: Record<ViewType, "daily" | "weekly" | "monthly" | "all"> = {
        all: "all",
        daily: "daily",
        weekly: "weekly",
        monthly: "monthly",
      };
      const currentPeriodType = periodTypeMap[viewType];
      
      let logsToExport = logs;
      
      if (allFilteredLogs && allFilteredLogs.length > 0) {
        logsToExport = allFilteredLogs;
        console.log(`Export menggunakan allFilteredLogs: ${logsToExport.length} laporan`);
      } else if (totalCount > logs.length) {
        setExportOverlayMessage(`Mengambil semua ${totalCount} laporan...`);
        await refetchAllLogs();
        
        if (exportCancelledRef.current) return;
        
        if (allFilteredLogs && allFilteredLogs.length > 0) {
          logsToExport = allFilteredLogs;
        } else {
          const query = supabase
            .from("operation_logs")
            .select("*, equipment_logs(*)")
            .order("date", { ascending: false })
            .order("shift", { ascending: true });
          
          if (dateRange.start) query.gte("date", dateRange.start);
          if (dateRange.end) query.lte("date", dateRange.end);
          if (filters.shift) query.eq("shift", filters.shift);
          if (filters.weather) query.eq("weather", filters.weather);
          if (filters.pitLocation) query.eq("pit_location", filters.pitLocation);
          
          const { data: allData, error } = await query;
          
          if (error) {
            toast.error("Gagal mengambil semua data");
            throw error;
          }
          logsToExport = allData as typeof logs;
        }
      }
      
      if (exportCancelledRef.current) return;
      
      let chartImages: string[] | undefined;
      if (options.format === "pdf" && options.includeCharts) {
        setExportOverlayMessage("Memproses grafik...");
        chartImages = await captureCharts();
        if (exportCancelledRef.current) return;
      }
      
      if (exportCancelledRef.current) return;
      
      setExportOverlayMessage(`Membuat file ${options.format.toUpperCase()}...`);
      
      if (options.format === "xlsx") {
        await exportToXLSX(logsToExport, options.filename, options, currentPeriodType);
      } else {
        await exportToPDF(logsToExport, options.filename, title, options, currentPeriodType, chartImages);
      }
      
      if (getPostDownloadReminderEnabled()) {
        setShowReminder(true);
      }
    } finally {
      setIsExporting(false);
      setExportOverlayMessage("");
    }
  };

  const handleCancelExport = () => {
    exportCancelledRef.current = true;
    setIsExporting(false);
    setIsCapturingCharts(false);
    setIsCapturingForExport(false);
    setExportOverlayMessage("");
    toast.info("Export dibatalkan");
  };

  // State for force-rendering all charts during export
  const [isCapturingForExport, setIsCapturingForExport] = useState(false);

  // Function to capture charts as images - OPTIMIZED: animations disabled, scale 3, batched parallel
  const captureCharts = async (): Promise<string[]> => {
    setIsCapturingCharts(true);
    setIsCapturingForExport(true);
    
    // Ensure we're in chart mode and wait for render
    const previousMode = displayMode;
    if (displayMode !== "chart") {
      setDisplayMode("chart");
    }
    
    // forceRenderAll + isAnimationActive=false means labels render instantly
    // Only need brief wait for React re-render + layout
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Dynamic chart ID detection - scan for split charts
    const chartIds: string[] = [];
    const prefixes = ["chart-production", "chart-breakdown", "chart-bbm"];
    
    prefixes.forEach(prefix => {
      if (document.getElementById(prefix)) {
        chartIds.push(prefix);
      }
      for (let i = 1; i <= 10; i++) {
        const id = `${prefix}-${i}`;
        if (document.getElementById(id)) {
          chartIds.push(id);
        }
      }
    });
    
    ["chart-weather", "chart-status", "chart-hm"].forEach(id => {
      if (document.getElementById(id)) {
        chartIds.push(id);
      }
    });
    
    // No need for SVG label polling — animations are disabled, labels render immediately
    // Just a brief stabilization wait
    await new Promise(resolve => setTimeout(resolve, 150));
    
    // Hide no-export elements before capture
    const noExportElements = document.querySelectorAll(".no-export");
    noExportElements.forEach((el) => {
      (el as HTMLElement).style.display = "none";
    });
    
    // Pre-load html2canvas once (not per-chart)
    const html2canvas = (await import("html2canvas")).default;
    
    // Force desktop-width on all charts first
    const elementsToRestore: { el: HTMLElement; minWidth: string; parent?: HTMLElement; parentMinWidth: string; parentOverflow: string }[] = [];
    
    for (const id of chartIds) {
      const element = document.getElementById(id);
      if (!element) continue;
      const parent = element.parentElement;
      elementsToRestore.push({
        el: element,
        minWidth: element.style.minWidth,
        parent: parent || undefined,
        parentMinWidth: parent?.style.minWidth || '',
        parentOverflow: parent?.style.overflow || '',
      });
      element.style.minWidth = '1200px';
      if (parent) {
        parent.style.minWidth = '1200px';
        parent.style.overflow = 'visible';
      }
    }
    
    // Brief wait for layout recalc after width changes
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Batched parallel capture — max 3 at a time to prevent memory overload
    const BATCH_SIZE = 3;
    const allResults: (string | null)[] = [];
    
    for (let i = 0; i < chartIds.length; i += BATCH_SIZE) {
      if (exportCancelledRef.current) break;
      const batch = chartIds.slice(i, i + BATCH_SIZE);
      
      const batchResults = await Promise.all(batch.map(async (id) => {
        if (exportCancelledRef.current) return null;
        const element = document.getElementById(id);
        if (!element) return null;
        try {
          const rect = element.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return null;
          
          const canvas = await html2canvas(element, {
            backgroundColor: "#ffffff",
            scale: 2,
            useCORS: true,
            logging: false,
            allowTaint: true,
            windowWidth: 1200,
            windowHeight: element.scrollHeight,
          });
          
          if (canvas.width === 0 || canvas.height === 0) return null;
          const imgData = canvas.toDataURL("image/jpeg", 0.75);
          return (imgData && imgData !== "data:,") ? imgData : null;
        } catch (e) {
          console.error(`Failed to capture chart ${id}:`, e);
          return null;
        }
      }));
      
      allResults.push(...batchResults);
    }
    
    const chartImages = allResults.filter((img): img is string => img !== null);
    
    // Restore element styles
    elementsToRestore.forEach(({ el, minWidth, parent, parentMinWidth, parentOverflow }) => {
      el.style.minWidth = minWidth;
      if (parent) {
        parent.style.minWidth = parentMinWidth;
        parent.style.overflow = parentOverflow;
      }
    });
    
    // Restore no-export elements
    noExportElements.forEach((el) => {
      (el as HTMLElement).style.display = "";
    });
    
    // Restore previous mode
    if (previousMode !== "chart") {
      setDisplayMode(previousMode);
    }
    
    setIsCapturingForExport(false);
    setIsCapturingCharts(false);
    return chartImages;
  };

  const getDefaultFilename = () => {
    const PT_CODE = "SJM"; // PT. Silica Jayaraya Mineral
    
    // Determine report type based on view and filters
    let reportType = "LPH"; // Default: Laporan Harian
    let datePart = "";
    
    // Cek apakah ada filter shift
    const shiftFilter = filters.shift;
    const shiftSuffix = shiftFilter === "pagi" ? "-Pagi" : shiftFilter === "malam" ? "-Malam" : "";
    
    // Cek rentang tanggal dari filter
    if (filters.startDate && filters.endDate) {
      const start = filters.startDate;
      const end = filters.endDate;
      const daysDiff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
      
      if (daysDiff === 0) {
        // Harian - satu hari
        reportType = "LPH"; // Laporan Harian
        datePart = format(start, "d MMMM yyyy", { locale: idLocale });
      } else if (daysDiff <= 7) {
        // Mingguan
        reportType = "LPM"; // Laporan Mingguan
        datePart = `${format(start, "d")}-${format(end, "d MMMM yyyy", { locale: idLocale })}`;
      } else {
        // Bulanan atau lebih
        reportType = "LPB"; // Laporan Bulanan
        datePart = format(start, "MMMM yyyy", { locale: idLocale });
      }
    } else {
      // Berdasarkan viewType
      switch (viewType) {
        case "daily":
          reportType = "LPH";
          datePart = format(currentDate, "d MMMM yyyy", { locale: idLocale });
          break;
        case "weekly":
          reportType = "LPM";
          const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
          const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
          datePart = `${format(weekStart, "d")}-${format(weekEnd, "d MMMM yyyy", { locale: idLocale })}`;
          break;
        case "monthly":
          reportType = "LPB";
          datePart = format(currentDate, "MMMM yyyy", { locale: idLocale });
          break;
        case "all":
          reportType = "LAP"; // Laporan Semua
          datePart = "Semua Data";
          break;
      }
    }
    
    // Format: LPH-SJM-20 Januari 2026 atau LPH-SJM-20 Januari 2026-Pagi
    return `${reportType}-${PT_CODE}-${datePart}${shiftSuffix}`;
  };

  const getPeriodLabel = () => {
    const periodNames: Record<ViewType, string> = {
      all: "Semua",
      daily: "Harian",
      weekly: "Mingguan",
      monthly: "Bulanan",
    };
    return `${periodNames[viewType]} - ${format(currentDate, "MMMM yyyy", { locale: idLocale })} (${logs.length} laporan)`;
  };

  // Check if user can edit/delete a log
  const canModify = (createdBy: string) => {
    return user?.id === createdBy || isAdmin;
  };

  const getWeatherEmoji = (weather: string | null) => {
    return WEATHER_OPTIONS.find((w) => w.value === weather)?.label || "-";
  };

  const handleNavigateMonth = (direction: "prev" | "next") => {
    setCurrentDate((prev) =>
      direction === "prev" ? subMonths(prev, 1) : addMonths(prev, 1)
    );
    setCurrentPage(1); // Reset to page 1 when changing date
  };

  const handleViewTypeChange = (value: string) => {
    setViewType(value as ViewType);
    setCurrentPage(1); // Reset pagination when changing view type
  };

  const handleFiltersChange = (newFilters: OperationLogFilters) => {
    // If date range is being set, switch to "all" view (mutual exclusion with calendar nav)
    if ((newFilters.startDate || newFilters.endDate) && (!filters.startDate && !filters.endDate)) {
      setViewType("all");
    }
    // If non-date filters (shift/weather/pit) are set without date range, switch to "all" tab
    // to avoid user confusion with partial data in daily/weekly/monthly tabs
    if (!newFilters.startDate && !newFilters.endDate && (newFilters.shift || newFilters.weather || newFilters.pitLocation)) {
      if (viewType !== "all") {
        setViewType("all");
      }
    }
    setFilters(newFilters);
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setFilters({});
    setCurrentPage(1);
  };

  // Handle manual refresh - invalidate all operation log related caches
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      // Auto-add period to all notes/auto_notes/weather that don't end with punctuation
      // Batch update server-side so user doesn't need to open/edit each log
      const ensurePeriodSQL = `
        UPDATE operation_logs SET
          notes = CASE 
            WHEN notes IS NOT NULL AND notes != '' AND notes !~ '[.!?\\]]$' 
            THEN notes || '.'
            ELSE notes 
          END,
          auto_notes = CASE 
            WHEN auto_notes IS NOT NULL AND auto_notes != '' AND auto_notes !~ '[.!?\\]]$' 
            THEN auto_notes || '.'
            ELSE auto_notes 
          END
        WHERE deleted_at IS NULL
          AND (
            (notes IS NOT NULL AND notes != '' AND notes !~ '[.!?\\]]$')
            OR (auto_notes IS NOT NULL AND auto_notes != '' AND auto_notes !~ '[.!?\\]]$')
          )
      `;
      
      // Use RPC or direct update - since we can't run raw SQL, update in batches
      const { data: logsToFix } = await supabase
        .from("operation_logs")
        .select("id, notes, auto_notes")
        .is("deleted_at", null);
      
      if (logsToFix) {
        const ensurePeriod = (text: string | null): string | null => {
          if (!text || !text.trim()) return text;
          return text.split('\n').map(line => {
            const trimmed = line.trim();
            if (!trimmed) return '';
            if (/[.!?)\]]$/.test(trimmed)) return trimmed;
            return trimmed + '.';
          }).join('\n');
        };
        
        let updatedCount = 0;
        for (const log of logsToFix) {
          const newNotes = ensurePeriod(log.notes);
          const newAutoNotes = ensurePeriod(log.auto_notes);
          
          if (newNotes !== log.notes || newAutoNotes !== log.auto_notes) {
            await supabase
              .from("operation_logs")
              .update({
                notes: newNotes,
                auto_notes: newAutoNotes,
              })
              .eq("id", log.id);
            updatedCount++;
          }
        }
        
        if (updatedCount > 0) {
          toast.success(`${updatedCount} laporan diperbarui (titik akhir ditambahkan)`);
        }
      }

      // Invalidate all operation log related caches
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["operation-logs"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs-all"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs-legacy"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-log-dates"] }),
        queryClient.invalidateQueries({ queryKey: ["equipment-history"] }),
        queryClient.invalidateQueries({ queryKey: ["last-operation-log"] }),
        queryClient.invalidateQueries({ queryKey: ["monthly-production-totals"] }),
        queryClient.invalidateQueries({ queryKey: ["duplicate-equipment-logs"] }),
        queryClient.invalidateQueries({ queryKey: ["equipment-templates"] }),
        queryClient.invalidateQueries({ queryKey: ["active-targets"] }),
      ]);

      // Refetch all data
      await refetchAllLogs();
      
      toast.success("Data berhasil dimuat ulang dari server");
    } catch (error) {
      toast.error("Gagal memuat ulang data");
      console.error("Refresh error:", error);
    } finally {
      setIsRefreshing(false);
    }
  }, [queryClient, refetchAllLogs]);

  // PERBAIKAN 1 & 2: Batch Stock Ore Recalculation dengan Initial Stock Ore Support
  // Tombol akan membuka dialog untuk input initial stock ore terlebih dahulu
  const handleOpenInitialStockDialog = useCallback(() => {
    setShowInitialStockDialog(true);
  }, []);

  const handleRecalculateStockOre = useCallback(async (initialStock: number) => {
    setShowInitialStockDialog(false);
    setIsRecalculatingStockOre(true);
    try {
      // Fetch ALL logs sorted by date ASC
      const { data: allLogsData, error } = await supabase
        .from("operation_logs")
        .select("id, date, shift, washing_volume, barging_volume, stock_ore, stock_ore_added")
        .is("deleted_at", null)
        .order("date", { ascending: true })
        .order("shift", { ascending: true });

      if (error) throw error;
      if (!allLogsData || allLogsData.length === 0) {
        toast.info("Tidak ada data untuk dihitung ulang");
        return;
      }

      // PERBAIKAN: Gunakan initial stock dari user input, bukan 0
      let previousNightStock = initialStock;
      let updatedCount = 0;
      const firstDate = allLogsData[0]?.date || "N/A";

      for (const log of allLogsData) {
        if (log.shift === 'malam') {
          // Get pagi washing for this day
          const pagiLog = allLogsData.find(l => l.date === log.date && l.shift === 'pagi');
          const washingPagi = pagiLog?.washing_volume || 0;
          const washingMalam = log.washing_volume || 0;
          const barging = log.barging_volume || 0;
          const added = log.stock_ore_added || 0;

          const correctStockOre = previousNightStock + washingPagi + washingMalam - barging + added;

          if (Math.abs((log.stock_ore || 0) - correctStockOre) > 0.01) {
            // Update in database
            const { error: updateError } = await supabase
              .from("operation_logs")
              .update({ stock_ore: correctStockOre })
              .eq("id", log.id);
            
            if (updateError) {
              console.error(`Error updating stock ore for ${log.id}:`, updateError);
            } else {
              updatedCount++;
            }
          }

          previousNightStock = correctStockOre;
        }
      }

      // Invalidate caches
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["operation-logs"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs-all"] }),
      ]);
      await refetchAllLogs();

      if (updatedCount > 0) {
        toast.success(`Stock Ore: ${updatedCount} laporan diperbarui (initial: ${initialStock.toLocaleString('id-ID')} ton, mulai ${firstDate})`);
      } else {
        toast.info("Stock Ore sudah benar semua, tidak ada yang perlu diperbarui");
      }
    } catch (error) {
      console.error("Error recalculating stock ore:", error);
      toast.error("Gagal menghitung ulang stock ore");
    } finally {
      setIsRecalculatingStockOre(false);
    }
  }, [queryClient, refetchAllLogs]);

  // Handle bulk upload
  const handleBulkUpload = async (data: ParsedData) => {
    await bulkUpsert.mutateAsync(data);
    setShowUploadDialog(false);
  };

  // Handle bulk delete
  const handleBulkDelete = () => {
    const idsToDelete = Array.from(selectedIds);
    bulkDelete.mutate(idsToDelete, {
      onSuccess: () => {
        setSelectedIds(new Set());
        setShowBulkDeleteDialog(false);
      },
    });
  };

  // Toggle selection for a single log
  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Toggle select all on current page
  const toggleSelectAll = () => {
    const currentPageIds = logs.map((log) => log.id);
    const allSelected = currentPageIds.every((id) => selectedIds.has(id));
    
    if (allSelected) {
      // Deselect all on current page
      setSelectedIds((prev) => {
        const next = new Set(prev);
        currentPageIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      // Select all on current page (only those user can modify)
      setSelectedIds((prev) => {
        const next = new Set(prev);
        logs.forEach((log) => {
          if (user?.id === log.created_by || isAdmin) {
            next.add(log.id);
          }
        });
        return next;
      });
    }
  };

  // Check if all on current page are selected
  const allCurrentPageSelected = useMemo(() => {
    if (logs.length === 0) return false;
    const selectableIds = logs
      .filter((log) => user?.id === log.created_by || isAdmin)
      .map((log) => log.id);
    if (selectableIds.length === 0) return false;
    return selectableIds.every((id) => selectedIds.has(id));
  }, [logs, selectedIds, user?.id, isAdmin]);

  // Clear selection when page changes
  useEffect(() => {
    setSelectedIds(new Set());
  }, [currentPage, viewType, filters]);

  // Generate pagination items
  const getPaginationItems = () => {
    const items: (number | "ellipsis")[] = [];
    
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) {
        items.push(i);
      }
    } else {
      items.push(1);
      
      if (currentPage > 3) {
        items.push("ellipsis");
      }
      
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      
      for (let i = start; i <= end; i++) {
        if (!items.includes(i)) items.push(i);
      }
      
      if (currentPage < totalPages - 2) {
        items.push("ellipsis");
      }
      
      if (!items.includes(totalPages)) items.push(totalPages);
    }
    
    return items;
  };

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom">
          <FadeIn>
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
              <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => navigate("/tools")}>
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div>
                  <h1 className="text-2xl md:text-3xl font-display font-bold">
                    Laporan Operasional
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Catat produksi, BBM, dan HM alat harian
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Duplicate Detection Warning Button */}
                {duplicates && duplicates.length > 0 && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setShowDuplicateDialog(true)}
                          className="border-amber-500/50 text-amber-400 hover:bg-amber-500/10"
                        >
                          <AlertTriangle className="h-4 w-4 mr-2" />
                          {duplicates.reduce((sum, d) => sum + d.total_duplicates, 0)} Duplikat
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Ditemukan {duplicates.length} laporan dengan equipment duplikat</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}

                {/* Public View Link */}
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => window.open("/reports/operation-log", "_blank")}
                      >
                       <ExternalLink className="h-4 w-4 sm:mr-2" />
                       <span className="hidden sm:inline">Public</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Lihat Public View</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>

               {/* Link Tim Shortcut */}
               <Button
                 variant="outline"
                 size="sm"
                 onClick={() => navigate("/tools/operation-log/share")}
               >
                 <Link2 className="h-4 w-4 sm:mr-2" />
                 <span className="hidden sm:inline">Link Tim</span>
               </Button>

               {/* Download Template Button */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                      <FileText className="h-4 w-4 mr-2" />
                      Template
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => exportEmptyTemplatePDF()}>
                      <FileText className="h-4 w-4 mr-2" />
                      Template PDF
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => exportEmptyTemplateXLSX()}>
                      <FileSpreadsheet className="h-4 w-4 mr-2" />
                      Template Excel
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Upload Excel Button */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowUploadDialog(true)}
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Upload
                </Button>

                {/* Bulk Weather Fetch Button */}
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowBulkWeatherDialog(true)}
                      >
                        <CloudSun className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Ambil data cuaca untuk banyak laporan</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                {/* Recalculate Stock Ore Button - PERBAIKAN: Buka dialog dulu */}
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleOpenInitialStockDialog}
                        disabled={isRecalculatingStockOre}
                      >
                        <RotateCcw className={`h-4 w-4 ${isRecalculatingStockOre ? 'animate-spin' : ''}`} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Hitung ulang Stock Ore semua laporan</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                {/* Refresh Button */}
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleRefresh}
                        disabled={isRefreshing}
                      >
                        <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Muat ulang data dari server</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                {/* Export Button */}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={logs.length === 0}
                  onClick={() => setShowExportDialog(true)}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </Button>

                {/* Reminder Settings */}
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9"
                        onClick={() => setShowReminderSettings(true)}
                      >
                        <AlertTriangle className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Pengaturan Reminder Download</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                {/* Trash/History Button */}
                <Button
                  variant={showTrash ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => setShowTrash(!showTrash)}
                  className="relative"
                >
                  <History className="h-4 w-4 mr-2" />
                  Riwayat Hapus
                  {deletedLogs.length > 0 && (
                    <Badge variant="destructive" className="ml-2 h-5 min-w-[20px] px-1.5">
                      {deletedLogs.length}
                    </Badge>
                  )}
                </Button>

                <Link to="/tools/operation-log/new">
                  <Button size="sm">
                    <Plus className="h-4 w-4 mr-2" />
                    Buat Laporan
                  </Button>
                </Link>
              </div>
            </div>

            {/* Duplicate Warning Banner - Prominent notification */}
            {duplicates && duplicates.length > 0 && (
              <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  <span className="text-sm font-medium text-amber-800 dark:text-amber-200">
                    Ditemukan {duplicates.reduce((sum, d) => sum + d.total_duplicates, 0)} data duplikat di {duplicates.length} laporan
                  </span>
                </div>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setShowDuplicateDialog(true)}
                  className="border-amber-500 text-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900"
                >
                  Lihat & Hapus
                </Button>
              </div>
            )}

            {/* Bulk Action Toolbar */}
            {selectedIds.size > 0 && (
              <div className="flex items-center justify-between gap-4 mb-4 p-3 bg-primary/5 border border-primary/20 rounded-lg">
                <div className="flex items-center gap-2">
                  <CheckSquare className="h-4 w-4 text-primary" />
                  <span className="text-sm font-medium">
                    {selectedIds.size} laporan terpilih
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedIds(new Set())}
                  >
                    Batal
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setShowBulkDeleteDialog(true)}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Hapus Terpilih
                  </Button>
                </div>
              </div>
            )}

            {/* View Type Tabs */}
            <Tabs value={viewType} onValueChange={handleViewTypeChange} className="mb-6">

              {/* Stats - Target Progress + Operation Log Stats */}
              <div className="mt-4 space-y-4">
                {/* Target Progress Card */}
                <ProgressCardMulti 
                  targets={targetsWithProgress} 
                  currentDate={currentDate}
                  isLoading={isLoadingTargets}
                />
                
                {/* PERBAIKAN: Stats menggunakan allFilteredLogs (semua data) bukan logs (terpaginasi) */}
                {isFetchingAll ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-5 w-5 animate-spin text-primary mr-2" />
                    <span className="text-sm text-muted-foreground">Menghitung total...</span>
                  </div>
                ) : (
                  <OperationLogStats logs={allFilteredLogsWithResolvedStockOre.length > 0 ? allFilteredLogsWithResolvedStockOre : logs} />
                )}
              </div>

              {/* Search Bar */}
              <div className="mt-4">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Cari laporan..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 pr-8 h-8 text-xs md:text-sm"
                  />
                  {searchQuery && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 h-6 w-6"
                      onClick={() => setSearchQuery("")}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Tabs row: mobile=centered stacked; desktop=tabs left, filter right */}
              <div className="mt-3 flex flex-col items-center md:flex-row md:items-center md:justify-between gap-2">
                <TabsList>
                  <TabsTrigger value="all">Semua</TabsTrigger>
                  <TabsTrigger value="daily">Harian</TabsTrigger>
                  <TabsTrigger value="weekly">Mingguan</TabsTrigger>
                  <TabsTrigger value="monthly">Bulanan</TabsTrigger>
                </TabsList>
                
                {/* Desktop: filter on right of tabs row; Mobile: hidden here, shown below */}
                <div className="hidden md:flex items-center gap-2">
                  <OperationLogFilter
                    filters={filters}
                    onFiltersChange={handleFiltersChange}
                    onClear={clearFilters}
                  />
                  {/* Display Mode Toggle */}
                  <div className="flex items-center border rounded-lg overflow-hidden">
                    <Button
                      variant={displayMode === "list" ? "default" : "ghost"}
                      size="sm"
                      className="rounded-none h-8 w-8 p-0"
                      onClick={() => setDisplayMode("list")}
                    >
                      <List className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant={displayMode === "chart" ? "default" : "ghost"}
                      size="sm"
                      className="rounded-none h-8 w-8 p-0"
                      onClick={() => setDisplayMode("chart")}
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>

              {/* Calendar row (desktop: left below tabs) + info; Mobile: calendar centered */}
              <div className="mt-2 flex flex-col items-center md:flex-row md:items-start md:justify-between gap-2">
                {viewType !== "all" ? (
                  <CalendarNavigation
                    currentMonth={currentDate}
                    onMonthChange={(date) => {
                      setCurrentDate(date);
                      if (filters.startDate || filters.endDate) {
                        setFilters(prev => ({ ...prev, startDate: undefined, endDate: undefined }));
                      }
                    }}
                    onDateSelect={(date) => {
                      setCurrentDate(date);
                      setCurrentPage(1);
                      if (filters.startDate || filters.endDate) {
                        setFilters(prev => ({ ...prev, startDate: undefined, endDate: undefined }));
                      }
                    }}
                  />
                ) : (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Database className="h-4 w-4" />
                    <span className="text-xs md:text-sm">
                      {searchQuery ? `Hasil pencarian: ${logs.length} dari ${allLogs.length}` : `Menampilkan ${logs.length} dari ${totalCount} laporan`}
                    </span>
                  </div>
                )}
              </div>

              {/* Mobile only: Filter + Display Mode Toggle */}
              <div className="mt-2 flex md:hidden items-center justify-between">
                <OperationLogFilter
                  filters={filters}
                  onFiltersChange={handleFiltersChange}
                  onClear={clearFilters}
                />
                <div className="flex items-center gap-2">
                  <div className="flex items-center border rounded-lg overflow-hidden">
                    <Button
                      variant={displayMode === "list" ? "default" : "ghost"}
                      size="sm"
                      className="rounded-none h-8 w-8 p-0"
                      onClick={() => setDisplayMode("list")}
                    >
                      <List className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant={displayMode === "chart" ? "default" : "ghost"}
                      size="sm"
                      className="rounded-none h-8 w-8 p-0"
                      onClick={() => setDisplayMode("chart")}
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>

              {/* Content for All Tab */}
              <TabsContent value="all" className="mt-4">
              {displayMode === "chart" ? (
                isFetchingAll ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <span className="ml-2 text-muted-foreground">Memuat data grafik...</span>
                  </div>
                ) : (
                  <>
                  <div style={isCapturingForExport ? { minWidth: 1200, width: 1200, overflow: 'visible' } : undefined}>
                    <OperationLogCharts logs={logsForCharts} viewType="daily" forceRenderAll={isCapturingForExport} forceDesktop={isCapturingForExport} />
                  </div>
                    <OperationalNotesSection logs={logsForCharts} />
                  </>
                )
              ) : (
                  <>
                    <LogTable
                      logs={logs}
                      isLoading={isLoading}
                      currentUserId={user?.id}
                      isAdmin={isAdmin}
                      onView={(id) => navigate(`/tools/operation-log/${id}`)}
                      onEdit={(id) => navigate(`/tools/operation-log/${id}/edit`)}
                      onDelete={setDeleteId}
                      getWeatherEmoji={getWeatherEmoji}
                      selectedIds={selectedIds}
                      onToggleSelection={toggleSelection}
                      onToggleSelectAll={toggleSelectAll}
                      allSelected={allCurrentPageSelected}
                    />
                    
                    {/* Pagination */}
                    {totalPages > 1 && (
                      <div className="mt-4 flex justify-center">
                        <Pagination>
                          <PaginationContent>
                            <PaginationItem>
                              <PaginationPrevious
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                              />
                            </PaginationItem>
                            
                            {getPaginationItems().map((item, index) =>
                            item === "ellipsis" ? (
                                <PaginationItem key={`ellipsis-${index}`}>
                                  <PaginationJump totalPages={totalPages} onPageSelect={setCurrentPage} />
                                </PaginationItem>
                              ) : (
                                <PaginationItem key={item}>
                                  <PaginationLink
                                    onClick={() => setCurrentPage(item)}
                                    isActive={currentPage === item}
                                    className="cursor-pointer"
                                  >
                                    {item}
                                  </PaginationLink>
                                </PaginationItem>
                              )
                            )}
                            
                            <PaginationItem>
                              <PaginationNext
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                className={currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                              />
                            </PaginationItem>
                          </PaginationContent>
                        </Pagination>
                      </div>
                    )}
                  </>
                )}
              </TabsContent>

              {/* Content for Daily Tab */}
              <TabsContent value="daily" className="mt-4">
              {displayMode === "chart" ? (
                isFetchingAll ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <span className="ml-2 text-muted-foreground">Memuat data grafik...</span>
                  </div>
                ) : (
                  <>
                    <div style={isCapturingForExport ? { minWidth: 1200, width: 1200, overflow: 'visible' } : undefined}>
                      <OperationLogCharts logs={logsForCharts} viewType="daily" forceRenderAll={isCapturingForExport} forceDesktop={isCapturingForExport} />
                    </div>
                    <OperationalNotesSection logs={logsForCharts} />
                  </>
                )
              ) : (
                  <>
                    <LogTable
                      logs={logs}
                      isLoading={isLoading}
                      currentUserId={user?.id}
                      isAdmin={isAdmin}
                      onView={(id) => navigate(`/tools/operation-log/${id}`)}
                      onEdit={(id) => navigate(`/tools/operation-log/${id}/edit`)}
                      onDelete={setDeleteId}
                      getWeatherEmoji={getWeatherEmoji}
                      selectedIds={selectedIds}
                      onToggleSelection={toggleSelection}
                      onToggleSelectAll={toggleSelectAll}
                      allSelected={allCurrentPageSelected}
                    />
                    
                    {totalPages > 1 && (
                      <div className="mt-4 flex justify-center">
                        <Pagination>
                          <PaginationContent>
                            <PaginationItem>
                              <PaginationPrevious
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                              />
                            </PaginationItem>
                            
                            {getPaginationItems().map((item, index) =>
                              item === "ellipsis" ? (
                                <PaginationItem key={`ellipsis-${index}`}>
                                  <PaginationJump totalPages={totalPages} onPageSelect={setCurrentPage} />
                                </PaginationItem>
                              ) : (
                                <PaginationItem key={item}>
                                  <PaginationLink
                                    onClick={() => setCurrentPage(item)}
                                    isActive={currentPage === item}
                                    className="cursor-pointer"
                                  >
                                    {item}
                                  </PaginationLink>
                                </PaginationItem>
                              )
                            )}
                            
                            <PaginationItem>
                              <PaginationNext
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                className={currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                              />
                            </PaginationItem>
                          </PaginationContent>
                        </Pagination>
                      </div>
                    )}
                  </>
                )}
              </TabsContent>

              {/* Content for Weekly Tab */}
              <TabsContent value="weekly" className="mt-4">
              {displayMode === "chart" ? (
                isFetchingAll ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <span className="ml-2 text-muted-foreground">Memuat data grafik...</span>
                  </div>
                ) : (
                  <>
                    <div style={isCapturingForExport ? { minWidth: 1200, width: 1200, overflow: 'visible' } : undefined}>
                      <OperationLogCharts logs={logsForCharts} viewType="weekly" forceRenderAll={isCapturingForExport} forceDesktop={isCapturingForExport} />
                    </div>
                    <OperationalNotesSection logs={logsForCharts} />
                  </>
                )
              ) : (
                  <LogTable
                    logs={logs}
                    isLoading={isLoading}
                    currentUserId={user?.id}
                    isAdmin={isAdmin}
                    onView={(id) => navigate(`/tools/operation-log/${id}`)}
                    onEdit={(id) => navigate(`/tools/operation-log/${id}/edit`)}
                    onDelete={setDeleteId}
                    getWeatherEmoji={getWeatherEmoji}
                    selectedIds={selectedIds}
                    onToggleSelection={toggleSelection}
                    onToggleSelectAll={toggleSelectAll}
                    allSelected={allCurrentPageSelected}
                  />
                )}
              </TabsContent>

              {/* Content for Monthly Tab */}
              <TabsContent value="monthly" className="mt-4">
              {displayMode === "chart" ? (
                isFetchingAll ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <span className="ml-2 text-muted-foreground">Memuat data grafik...</span>
                  </div>
                ) : (
                  <>
                    <div style={isCapturingForExport ? { minWidth: 1200, width: 1200, overflow: 'visible' } : undefined}>
                      <OperationLogCharts logs={logsForCharts} viewType="monthly" forceRenderAll={isCapturingForExport} forceDesktop={isCapturingForExport} />
                    </div>
                    <OperationalNotesSection logs={logsForCharts} />
                  </>
                )
              ) : (
                  <LogTable
                    logs={logs}
                    isLoading={isLoading}
                    currentUserId={user?.id}
                    isAdmin={isAdmin}
                    onView={(id) => navigate(`/tools/operation-log/${id}`)}
                    onEdit={(id) => navigate(`/tools/operation-log/${id}/edit`)}
                    onDelete={setDeleteId}
                    getWeatherEmoji={getWeatherEmoji}
                    selectedIds={selectedIds}
                    onToggleSelection={toggleSelection}
                    onToggleSelectAll={toggleSelectAll}
                    allSelected={allCurrentPageSelected}
                  />
                )}
              </TabsContent>
            </Tabs>
          </FadeIn>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Laporan?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini tidak dapat dibatalkan. Laporan operasional dan semua data alat terkait akan dihapus secara permanen.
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

      {/* Export Dialog - FIX: Gunakan allFilteredLogs untuk mengexport semua data */}
      <ExportDialog
        open={showExportDialog}
        onOpenChange={(open) => {
          if (!open && isExporting) {
            handleCancelExport();
          } else {
            setShowExportDialog(open);
          }
        }}
        onExport={handleExport}
        defaultFilename={getDefaultFilename()}
        periodLabel={getPeriodLabel()}
        periodType={viewType === "all" ? "all" : viewType}
        isExporting={isExporting}
        logs={allFilteredLogsWithResolvedStockOre.length > 0 ? allFilteredLogsWithResolvedStockOre : logs}
        totalCount={allFilteredLogsWithResolvedStockOre.length || totalCount}
      />

      {/* Bulk Upload Dialog */}
      <BulkUploadDialog
        open={showUploadDialog}
        onOpenChange={setShowUploadDialog}
        onUpload={handleBulkUpload}
        isUploading={bulkUpsert.isPending}
      />

      {/* Duplicate Detection Dialog */}
      <DuplicateDetectionDialog
        open={showDuplicateDialog}
        onOpenChange={setShowDuplicateDialog}
      />

      {/* Bulk Weather Fetch Dialog */}
      <BulkWeatherFetchDialog
        open={showBulkWeatherDialog}
        onOpenChange={setShowBulkWeatherDialog}
        onComplete={() => {
          queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
          queryClient.invalidateQueries({ queryKey: ["operation-logs-all"] });
          queryClient.invalidateQueries({ queryKey: ["operation-logs-legacy"] });
          queryClient.invalidateQueries({ queryKey: ["operation-log"] });
          queryClient.invalidateQueries({ queryKey: ["last-operation-log"] });
          refetchAllLogs();
        }}
      />

      {/* Bulk Delete Confirmation Dialog */}
      <AlertDialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus {selectedIds.size} Laporan?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini tidak dapat dibatalkan. Semua laporan yang dipilih dan data alat terkait akan dihapus secara permanen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {bulkDelete.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Hapus {selectedIds.size} Laporan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Restore Confirmation Dialog */}
      <AlertDialog open={!!restoreId} onOpenChange={() => setRestoreId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kembalikan Laporan?</AlertDialogTitle>
            <AlertDialogDescription>
              Laporan yang dipilih akan dikembalikan ke daftar laporan aktif.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleRestore}>
              {restoreLog.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <RotateCcw className="h-4 w-4 mr-2" />
              )}
              Kembalikan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Trash Panel - Slide in from right */}
      {showTrash && (
        <div className="fixed inset-y-0 right-0 w-full max-w-md bg-background border-l shadow-xl z-50 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between p-4 border-b">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5" />
              <h2 className="font-semibold">Riwayat Terhapus</h2>
              {deletedLogs.length > 0 && (
                <Badge variant="secondary">{deletedLogs.length}</Badge>
              )}
            </div>
            <Button variant="ghost" size="icon" onClick={() => setShowTrash(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4">
            {isLoadingDeleted ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : deletedLogs.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <History className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Tidak ada laporan terhapus</p>
              </div>
            ) : (
              <div className="space-y-3">
                {deletedLogs.map((log) => (
                  <Card key={log.id} className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm">
                          {format(new Date(log.date), "dd MMM yyyy", { locale: idLocale })} - Shift {log.shift === "pagi" ? "Pagi" : "Malam"}
                        </p>
                        {log.report_title && (
                          <p className="text-xs text-muted-foreground truncate">{log.report_title}</p>
                        )}
                         <p className="text-xs text-muted-foreground mt-1">
                           Mining: {(log.mining_volume || 0).toLocaleString("id-ID")} • Washing: {(log.washing_volume || 0).toLocaleString("id-ID")} • Barging: {(log.barging_volume || 0).toLocaleString("id-ID")} ton
                         </p>
                         <p className="text-xs text-muted-foreground">
                           BBM: {(log.fuel_added || 0).toLocaleString("id-ID")} L • Unit: {(log as any).equipment_logs?.length || 0} ({(log as any).equipment_logs?.filter((e: any) => e.is_production).length || 0} produksi)
                         </p>
                        <p className="text-xs text-destructive mt-1">
                          Dihapus: {format(new Date(log.deleted_at), "dd MMM yyyy HH:mm", { locale: idLocale })}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => setRestoreId(log.id)}
                              >
                                <RotateCcw className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Kembalikan</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        {isAdmin && (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                  onClick={() => handlePermanentDelete(log.id)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Hapus Permanen</TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* Backdrop for trash panel */}
      {showTrash && (
        <div 
          className="fixed inset-0 bg-black/50 z-40"
          onClick={() => setShowTrash(false)}
        />
      )}

      {/* PERBAIKAN 1: Dialog Initial Stock Ore */}
      <AlertDialog open={showInitialStockDialog} onOpenChange={setShowInitialStockDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Hitung Ulang Stock Ore
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>
                  Masukkan <strong>Stock Ore awal</strong> sebelum laporan pertama. 
                  Nilai ini akan digunakan sebagai titik awal perhitungan seluruh chain stock ore.
                </p>
                <div className="space-y-2">
                  <Label htmlFor="initial-stock">Stock Ore Awal (ton)</Label>
                  <Input
                    id="initial-stock"
                    type="number"
                    step="0.01"
                    placeholder="Contoh: 1900.47"
                    value={initialStockOreValue}
                    onChange={(e) => setInitialStockOreValue(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Jika ini adalah awal operasi baru, masukkan 0.
                  </p>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => handleRecalculateStockOre(parseIndonesianNumber(initialStockOreValue))}
              disabled={isRecalculatingStockOre}
            >
              {isRecalculatingStockOre ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Menghitung...
                </>
              ) : (
                "Hitung Ulang"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Export Progress Overlay */}
      <ExportOverlay
        open={isExporting && !!exportOverlayMessage}
        message={exportOverlayMessage}
        onCancel={handleCancelExport}
      />

      {/* Post-Download Reminder */}
      <PostDownloadReminder open={showReminder} onClose={() => setShowReminder(false)} />
      
      {/* Reminder Settings */}
      <ReminderSettings open={showReminderSettings} onClose={() => setShowReminderSettings(false)} />
    </Layout>
  );
}

// Helper to get visibility icon and color
function getVisibilityBadge(visibility: string) {
  const config = {
    draft: { icon: FileEdit, label: "Draft", className: "bg-muted text-muted-foreground border-border" },
    private: { icon: Lock, label: "Private", className: "bg-amber-500/20 text-amber-400 border-amber-500/30" },
    team: { icon: Users, label: "Tim", className: "bg-primary/20 text-primary border-primary/30" },
    published: { icon: Globe, label: "Publik", className: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" },
  };
  const c = config[visibility as keyof typeof config] || config.team;
  const Icon = c.icon;
  
  return (
    <Badge variant="outline" className={`gap-1 text-xs ${c.className}`}>
      <Icon className="h-3 w-3" />
      {c.label}
    </Badge>
  );
}

// Separate component for the log table with access control
function LogTable({
  logs,
  isLoading,
  currentUserId,
  isAdmin,
  onView,
  onEdit,
  onDelete,
  getWeatherEmoji,
  selectedIds,
  onToggleSelection,
  onToggleSelectAll,
  allSelected,
}: {
  logs: { 
    id: string; 
    date: string; 
    shift: string; 
    production_volume: number | null; 
    production_target: number | null; 
    fuel_received: number | null; 
    weather: string | null; 
    notes?: string | null;
    equipment_logs: { fuel_filled?: number | null; uses_hm?: boolean; uses_km?: boolean; status?: string; is_production?: boolean | null; equipment_name?: string; equipment_code?: string; operator_name?: string; hm_start?: number | null; hm_end?: number | null; notes?: string | null }[] | null;
    visibility?: string;
    created_by?: string;
    report_title?: string | null;
    mining_volume?: number | null;
    washing_volume?: number | null;
    barging_volume?: number | null;
  }[];
  isLoading: boolean;
  currentUserId?: string;
  isAdmin: boolean;
  onView: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  getWeatherEmoji: (weather: string | null) => string;
  selectedIds?: Set<string>;
  onToggleSelection?: (id: string) => void;
  onToggleSelectAll?: () => void;
  allSelected?: boolean;
}) {
  // Check if user can modify this log
  const canModify = (createdBy?: string) => {
    if (!currentUserId) return false;
    return currentUserId === createdBy || isAdmin;
  };

  if (isLoading) {
    return (
      <Card className="glass">
        <CardContent className="py-12 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (!logs || logs.length === 0) {
    return (
      <Card className="glass">
        <CardContent className="py-12 text-center">
          <p className="text-muted-foreground mb-4">Belum ada laporan operasional</p>
          <Link to="/tools/operation-log/new">
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Buat Laporan Pertama
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="glass overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {onToggleSelectAll && (
                <TableHead className="w-[40px]">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={onToggleSelectAll}
                  />
                </TableHead>
              )}
              <TableHead>Tanggal</TableHead>
              <TableHead>Shift</TableHead>
              <TableHead className="text-right">Mining</TableHead>
              <TableHead className="text-right">Washing</TableHead>
              <TableHead className="text-right">Barging</TableHead>
              <TableHead className="text-right whitespace-nowrap">BBM+</TableHead>
              <TableHead>Cuaca</TableHead>
              <TableHead className="text-center">Alat</TableHead>
              <TableHead className="w-[50px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((log) => {
              const userCanModify = canModify(log.created_by);

              return (
                <TableRow key={log.id} className="cursor-pointer hover:bg-muted/50" onClick={() => onView(log.id)}>
                  {selectedIds && onToggleSelection && (
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.has(log.id)}
                        onCheckedChange={() => onToggleSelection(log.id)}
                        disabled={!userCanModify}
                      />
                    </TableCell>
                  )}
                  <TableCell className="font-medium">
                    <div>
                      {format(new Date(log.date), "dd MMM yyyy", { locale: idLocale })}
                      {log.report_title && (
                        <p className="text-xs text-muted-foreground truncate max-w-[150px]">
                          {log.report_title}
                        </p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="gap-1">
                      {log.shift === "pagi" ? (
                        <Sun className="h-3 w-3" />
                      ) : (
                        <Moon className="h-3 w-3" />
                      )}
                      {log.shift === "pagi" ? "Pagi" : "Malam"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    {((log.mining_volume || log.production_volume) || 0).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    {(log.washing_volume || 0).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    {(log.barging_volume || 0).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm whitespace-nowrap">
                    {(log.equipment_logs?.filter(eq => eq.is_production === true).reduce((sum, eq) => sum + (eq.fuel_filled || 0), 0) || 0).toLocaleString()}&nbsp;L
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {(() => {
                      // Compact weather: emoji + duration using proper parser
                      const notesMatch = log.notes?.match(/\[Weather Timeline: ([^\]]+)\]/);
                      const weatherStr = notesMatch?.[1] || log.weather;
                      if (weatherStr) {
                        const entries = parseWeatherStringFn(weatherStr, log.shift as "pagi" | "malam");
                        const summary = calculateWeatherSummaryFn(entries, log.shift as "pagi" | "malam");
                        const emojiMap: Record<string, string> = {
                          cerah: "☀️",
                          hujan: "🌧️",
                          hujan_lebat: "⛈️",
                          mendung: "☁️",
                          berawan: "⛅",
                        };
                        const parts = Object.entries(summary)
                          .filter(([, hrs]) => (hrs as number) > 0)
                          .map(([key, hrs]) => `${emojiMap[key] || "🌤️"}${(hrs as number).toFixed(0)}j`);
                        if (parts.length > 0) return parts.join(" ");
                      }
                      const weatherEmoji = getWeatherEmoji(log.weather);
                      return weatherEmoji;
                    })()}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant="outline">
                      {(() => {
                        const eqLogs = (log.equipment_logs || []).map(eq => ({
                          equipment_name: (eq as any).equipment_name || '',
                          equipment_code: (eq as any).equipment_code || '',
                          status: (eq as any).status,
                          is_production: (eq as any).is_production !== false,
                        }));
                        const uniqueOperasiCodes = new Set(
                          eqLogs.filter(eq => eq.is_production && eq.status === 'operasi')
                            .map(eq => (eq.equipment_code || eq.equipment_name).toLowerCase().trim())
                        );
                        const operasiCount = uniqueOperasiCodes.size;
                        const totalProd = getUniqueEquipmentCount(eqLogs as any, true);
                        return `${operasiCount}/${totalProd}`;
                      })()}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onView(log.id); }}>
                          <Eye className="h-4 w-4 mr-2" />
                          Lihat Detail
                        </DropdownMenuItem>
                        {userCanModify && (
                          <>
                            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEdit(log.id); }}>
                              <Pencil className="h-4 w-4 mr-2" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={(e) => { e.stopPropagation(); onDelete(log.id); }}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Hapus
                            </DropdownMenuItem>
                          </>
                        )}
                        {!userCanModify && (
                          <DropdownMenuItem disabled className="text-muted-foreground">
                            <Lock className="h-4 w-4 mr-2" />
                            Tidak dapat diedit
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
