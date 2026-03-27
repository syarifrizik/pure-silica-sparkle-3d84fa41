import { useState, useMemo, useEffect, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { ProgressCardMulti } from "@/components/operation-log/ProgressCardMulti";
import { useOperationLogs, useAllOperationLogs, useMonthlyProductionTotals, useAllTargetsProductionTotals, useLatestOperationLogDate } from "@/hooks/useOperationLogs";
import { useActiveTargets } from "@/hooks/useProductionTargets";
import { WEATHER_OPTIONS } from "@/types/operationLog";
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subMonths, addMonths, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { parseWeatherString as parseWeatherStringFn, calculateWeatherSummary as calculateWeatherSummaryFn } from "@/components/operation-log/WeatherTimeline";
import {
  Sun,
  Moon,
  Loader2,
  BarChart3,
  List,
  Database,
  Search,
  X,
  Eye,
} from "lucide-react";

const fullNameWords = ["Silica", "Jayaraya", "Mineral"];
const taglineWords = ["Premium", "Silica"];

function PublicAnimatedLogo({ isScrolled }: { isScrolled: boolean }) {
  const isMobile = useIsMobile();

  return (
    <div className="flex items-center gap-2.5">
      <img 
        src="https://ik.imagekit.io/biajcse64/Silica%20Jayaraya%20Mineral%20(SJM)/Logo%20SJM.webp?updatedAt=1767527912016"
        alt="Silica Jayaraya Mineral"
        className="w-8 h-8 md:w-10 md:h-10 object-contain"
        draggable="false"
      />
      <AnimatePresence mode="wait">
        {isScrolled ? (
          <motion.span
            key="fullname"
            className="flex gap-1 font-display font-bold text-primary text-sm md:text-base whitespace-nowrap"
            initial="hidden"
            animate="visible"
            exit="hidden"
            variants={{
              visible: { transition: { staggerChildren: 0.08 } },
              hidden: { transition: { staggerChildren: 0.04, staggerDirection: -1 } },
            }}
          >
            {fullNameWords.map((word) => (
              <motion.span
                key={word}
                variants={{
                  hidden: { opacity: 0, x: -10, filter: "blur(3px)" },
                  visible: { opacity: 1, x: 0, filter: "blur(0px)" },
                }}
                transition={{ duration: 0.25, ease: "easeOut" }}
              >
                {word}
              </motion.span>
            ))}
          </motion.span>
        ) : (
          <motion.span
            key="tagline"
            className="flex gap-1.5 font-display font-bold text-foreground text-sm md:text-base whitespace-nowrap"
            initial="hidden"
            animate="visible"
            exit="hidden"
            variants={{
              visible: { transition: { staggerChildren: 0.1 } },
              hidden: { transition: { staggerChildren: 0.05, staggerDirection: -1 } },
            }}
          >
            {["Laporan", "Operasional"].map((word) => (
              <motion.span
                key={word}
                variants={{
                  hidden: { opacity: 0, y: 8, filter: "blur(2px)" },
                  visible: { opacity: 1, y: 0, filter: "blur(0px)" },
                }}
                transition={{ duration: 0.3, ease: "easeOut" }}
              >
                {word}
              </motion.span>
            ))}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

type ViewType = "all" | "daily" | "weekly" | "monthly";
type DisplayMode = "list" | "chart";

export default function PublicOperationLogView() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewType, setViewType] = useState<ViewType>("daily");
  const [displayMode, setDisplayMode] = useState<DisplayMode>("list");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [currentPage, setCurrentPage] = useState(1);
  const [filters, setFilters] = useState<OperationLogFilters>({});
  const [searchQuery, setSearchQuery] = useState("");
  const pageSize = 15;

  // LocalStorage key for persisting filters
  const PUBLIC_STORAGE_KEY = "publicOperationLogFilters";

  // Fetch latest date for auto-navigation
  const { data: latestDate } = useLatestOperationLogDate();

  // Load saved filters from localStorage on mount, prefer latest date
  const hasInitialized = useRef(false);
  useEffect(() => {
    if (hasInitialized.current) return;
    
    const saved = localStorage.getItem(PUBLIC_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.viewType) setViewType(parsed.viewType);
        if (parsed.displayMode) setDisplayMode(parsed.displayMode);
        if (parsed.searchQuery) setSearchQuery(parsed.searchQuery);
        if (parsed.currentPage) setCurrentPage(parsed.currentPage);
        if (parsed.currentDate && !latestDate) setCurrentDate(new Date(parsed.currentDate));
        if (parsed.filters) {
          setFilters({
            ...parsed.filters,
            startDate: parsed.filters.startDate ? new Date(parsed.filters.startDate) : undefined,
            endDate: parsed.filters.endDate ? new Date(parsed.filters.endDate) : undefined,
          });
        }
      } catch (e) {
        console.error("Failed to parse saved filters", e);
      }
    }
    
    if (latestDate) {
      setCurrentDate(latestDate);
      hasInitialized.current = true;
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
    localStorage.setItem(PUBLIC_STORAGE_KEY, JSON.stringify(dataToSave));
  }, [viewType, displayMode, searchQuery, currentPage, currentDate, filters]);

  // Parse URL params for filter
  useEffect(() => {
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    if (startDate && endDate) {
      setFilters({
        ...filters,
        startDate: parseISO(startDate),
        endDate: parseISO(endDate),
      });
      setViewType("all");
      setSearchParams({});
    }
  }, [searchParams]);

  // Scroll detection for animated header
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const { data: activeTargets, isLoading: isLoadingTargets } = useActiveTargets(currentDate);
  const { data: monthlyTotals } = useMonthlyProductionTotals(currentDate);
  
  // Fetch per-target production totals using actual date ranges
  const { data: allTargetLogsData } = useAllTargetsProductionTotals(
    (activeTargets || []).map(t => ({ start_date: t.start_date, end_date: t.end_date }))
  );

  // Calculate progress for each active target
  const targetsWithProgress = useMemo(() => {
    if (!activeTargets) return [];
    
    return activeTargets.map((target) => {
      let achieved = 0;
      if (allTargetLogsData) {
        achieved = allTargetLogsData
          .filter(d => d.date >= target.start_date && (!target.end_date || d.date <= target.end_date))
          .reduce((sum, d) => sum + (d.mining_volume || 0), 0);
      } else if (monthlyTotals) {
        achieved = monthlyTotals.totalMining;
      }
      return { target, achieved };
    });
  }, [activeTargets, allTargetLogsData, monthlyTotals]);

  // Calculate date range based on view type
  const getDateRange = () => {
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
        const selectedDay = format(currentDate, "yyyy-MM-dd");
        return { start: selectedDay, end: selectedDay };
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
  
  const { data: queryResult, isLoading } = useOperationLogs({
    startDate: dateRange.start,
    endDate: dateRange.end,
    shift: filters.shift,
    weather: filters.weather,
    pitLocation: filters.pitLocation,
    page: currentPage,
    pageSize,
  });

  // Fetch ALL logs (no pagination) for stats and charts - same as OperationLogList
  const { data: allFilteredLogs } = useAllOperationLogs({
    startDate: dateRange.start,
    endDate: dateRange.end,
    shift: filters.shift,
    weather: filters.weather,
    pitLocation: filters.pitLocation,
  });

  const allLogs = queryResult?.data || [];
  const totalPages = queryResult?.totalPages || 1;
  const totalCount = queryResult?.totalCount || 0;

  // Filter logs by search query (client-side)
  const logs = useMemo(() => {
    if (!searchQuery.trim()) return allLogs;
    const query = searchQuery.toLowerCase();
    return allLogs.filter((log) => {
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
  }, [allLogs, searchQuery]);

  const handleNavigateMonth = (direction: "prev" | "next") => {
    setCurrentDate((prev) =>
      direction === "prev" ? subMonths(prev, 1) : addMonths(prev, 1)
    );
    setCurrentPage(1);
  };

  const handleViewTypeChange = (value: string) => {
    setViewType(value as ViewType);
    setCurrentPage(1);
  };

  const handleFiltersChange = (newFilters: OperationLogFilters) => {
    setFilters(newFilters);
    setCurrentPage(1);
    
    // Auto-switch to "Semua" tab when any filter is applied (consistent with /tools/operation-log)
    const hasNonDateFilter = newFilters.shift || newFilters.weather || newFilters.pitLocation;
    const hasDateFilter = newFilters.startDate || newFilters.endDate;
    if (hasNonDateFilter || hasDateFilter) {
      setViewType("all");
    }
  };

  const clearFilters = () => {
    setFilters({});
    setCurrentPage(1);
  };

  const getWeatherEmoji = (weather: string | null) => {
    if (!weather) return "-";
    // Try to match multiple weather values in the string
    const matched = WEATHER_OPTIONS.filter((w) => weather.toLowerCase().includes(w.value.toLowerCase()));
    if (matched.length > 0) {
      return matched.map((w) => w.label).join(" ");
    }
    return WEATHER_OPTIONS.find((w) => w.value === weather)?.label || "-";
  };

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
    <div className="min-h-screen bg-background">
      {/* Sticky Header with Animated Logo */}
      <header
        className={cn(
          "sticky top-0 z-40 transition-all duration-300 border-b min-h-[56px] md:min-h-[64px] flex items-center",
          isScrolled 
            ? "bg-card/95 backdrop-blur-md shadow-sm" 
            : "bg-card"
        )}
      >
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <PublicAnimatedLogo isScrolled={isScrolled} />
              <div className="hidden sm:block h-6 w-[2px] bg-border mx-1" />
              <div className="hidden sm:block">
                <h1 className={cn(
                  "font-display font-semibold transition-all duration-200",
                  isScrolled ? "text-sm" : "text-base md:text-lg"
                )}>
                  Laporan Operasional
                </h1>
                {!isScrolled && (
                  <p className="text-xs text-muted-foreground">
                    Laporan produksi, BBM, dan HM unit operasi harian
                  </p>
                )}
              </div>
            </div>

            <Badge variant="secondary" className="shrink-0">
              <Eye className="h-3 w-3 mr-1" />
              Public View
            </Badge>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        <FadeIn>
          {/* View Type Tabs */}
          <Tabs value={viewType} onValueChange={handleViewTypeChange} className="mb-6">

            {/* Stats - Target Progress + Operation Log Stats */}
            <div className="mt-4 space-y-4">
              {/* Target Progress Card - Read-only in public view */}
              <ProgressCardMulti 
                targets={targetsWithProgress} 
                currentDate={currentDate}
                isLoading={isLoadingTargets}
                isPublic={true}
              />
              
              <OperationLogStats logs={allFilteredLogs || logs} />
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
                  onMonthChange={setCurrentDate}
                  onDateSelect={(date) => {
                    setCurrentDate(date);
                    setCurrentPage(1);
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

            {/* Content */}
            {displayMode === "chart" ? (
              <div className="mt-6">
                <OperationLogCharts logs={allFilteredLogs || logs} viewType={viewType === "all" ? "monthly" : viewType} isPublicView={true} />
                <OperationalNotesSection logs={allFilteredLogs || logs} />
              </div>
            ) : (
              <>
                {isLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : logs.length === 0 ? (
                  <Card className="mt-6">
                    <CardContent className="py-12 text-center">
                      <p className="text-muted-foreground">
                        {searchQuery 
                          ? `Tidak ada laporan yang cocok dengan "${searchQuery}"`
                          : "Belum ada laporan untuk periode ini"
                        }
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {/* Table */}
                    <Card className="mt-6">
                      <CardContent className="p-0">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Tanggal</TableHead>
                              <TableHead className="text-center">Shift</TableHead>
                              <TableHead className="text-right">Mining</TableHead>
                              <TableHead className="text-right">Washing</TableHead>
                              <TableHead className="text-right">Barging</TableHead>
                              <TableHead className="text-right whitespace-nowrap">BBM+</TableHead>
                              <TableHead className="text-center">Cuaca</TableHead>
                              <TableHead className="text-center">Alat</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {logs.map((log) => (
                              <TableRow key={log.id} className="cursor-pointer hover:bg-muted/50" onClick={() => navigate(`/reports/operation-log/${log.id}`)}>
                                <TableCell className="font-medium">
                                  {format(new Date(log.date), "dd MMM yyyy", { locale: idLocale })}
                                </TableCell>
                                <TableCell className="text-center">
                                  <Badge
                                    variant={log.shift === "pagi" ? "default" : "secondary"}
                                    className="gap-1"
                                  >
                                    {log.shift === "pagi" ? (
                                      <Sun className="h-3 w-3" />
                                    ) : (
                                      <Moon className="h-3 w-3" />
                                    )}
                                    {log.shift === "pagi" ? "Pagi" : "Malam"}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right font-mono">
                                  {log.mining_volume?.toLocaleString() || 0}
                                </TableCell>
                                <TableCell className="text-right font-mono">
                                  {log.washing_volume?.toLocaleString() || 0}
                                </TableCell>
                                <TableCell className="text-right font-mono">
                                  {log.barging_volume?.toLocaleString() || 0}
                                </TableCell>
                                <TableCell className="text-right font-mono whitespace-nowrap">
                                  {(log.equipment_logs?.reduce((sum: number, eq: any) => sum + (eq.fuel_filled || 0), 0) || 0).toLocaleString()} L
                                </TableCell>
                                <TableCell className="text-center text-sm whitespace-nowrap">
                                  {(() => {
                                    const notesMatch = log.notes?.match(/\[Weather Timeline: ([^\]]+)\]/);
                                    const weatherStr = notesMatch?.[1] || log.weather;
                                    if (weatherStr) {
                                      const entries = parseWeatherStringFn(weatherStr, log.shift as "pagi" | "malam");
                                      const summary = calculateWeatherSummaryFn(entries, log.shift as "pagi" | "malam");
                                      const emojiMap: Record<string, string> = {
                                        cerah: "☀️", hujan: "🌧️", hujan_lebat: "⛈️", mendung: "☁️", berawan: "⛅",
                                      };
                                      const parts = Object.entries(summary)
                                        .filter(([, hrs]) => (hrs as number) > 0)
                                        .map(([key, hrs]) => `${emojiMap[key] || "🌤️"}${(hrs as number).toFixed(0)}j`);
                                      if (parts.length > 0) return parts.join(" ");
                                    }
                                    return getWeatherEmoji(log.weather);
                                  })()}
                                </TableCell>
                                <TableCell className="text-center">
                                  <Badge variant="outline">
                                    {(() => {
                                      const eqLogs = (log.equipment_logs || []).map((eq: any) => ({
                                        equipment_name: eq.equipment_name || '',
                                        equipment_code: eq.equipment_code || '',
                                        status: eq.status,
                                        is_production: eq.is_production !== false,
                                      }));
                                      const uniqueOperasiCodes = new Set(
                                        eqLogs.filter(eq => eq.is_production && eq.status === 'operasi')
                                          .map(eq => (eq.equipment_code || eq.equipment_name || '').toLowerCase().trim())
                                          .filter(k => k)
                                      );
                                      const operasiCount = uniqueOperasiCodes.size;
                                      const uniqueProdCodes = new Set<string>();
                                      eqLogs.forEach(eq => {
                                        if (!eq.is_production || eq.status === '-') return;
                                        const key = (eq.equipment_code || eq.equipment_name || '').toLowerCase().trim();
                                        if (key) uniqueProdCodes.add(key);
                                      });
                                      const totalProd = uniqueProdCodes.size;
                                      return totalProd > 0 ? `${operasiCount}/${totalProd}` : '0';
                                    })()}
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </CardContent>
                    </Card>

                    {/* Pagination */}
                    {totalPages > 1 && (
                      <div className="mt-4 flex justify-center">
                        <Pagination>
                          <PaginationContent>
                            <PaginationItem>
                              <PaginationPrevious
                                href="#"
                                onClick={(e) => {
                                  e.preventDefault();
                                  if (currentPage > 1) setCurrentPage(currentPage - 1);
                                }}
                                className={currentPage === 1 ? "pointer-events-none opacity-50" : ""}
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
                                    href="#"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      setCurrentPage(item);
                                    }}
                                    isActive={currentPage === item}
                                  >
                                    {item}
                                  </PaginationLink>
                                </PaginationItem>
                              )
                            )}
                            
                            <PaginationItem>
                              <PaginationNext
                                href="#"
                                onClick={(e) => {
                                  e.preventDefault();
                                  if (currentPage < totalPages) setCurrentPage(currentPage + 1);
                                }}
                                className={currentPage === totalPages ? "pointer-events-none opacity-50" : ""}
                              />
                            </PaginationItem>
                          </PaginationContent>
                        </Pagination>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </Tabs>
        </FadeIn>
      </div>
    </div>
  );
}
