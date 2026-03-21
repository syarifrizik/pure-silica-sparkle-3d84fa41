import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FadeIn } from "@/components/animations";
import { BatteryProgress } from "@/components/operation-log/BatteryProgress";
import {
  useProductionTargets,
  useCreateProductionTarget,
  useUpdateProductionTarget,
  useDeleteProductionTarget,
  useUpdateTargetPriority,
  useDeactivateTarget,
  useReactivateTarget,
  ProductionTarget,
  ProductionTargetInput,
  calculateDailyTarget,
  calculateTargetProgress,
} from "@/hooks/useProductionTargets";
import { useMonthlyProductionTotals, useAllTargetsProductionTotals } from "@/hooks/useOperationLogs";
import { useUserRole } from "@/hooks/useUserRole";
import { format, differenceInDays, eachDayOfInterval, getDay } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Target,
  Calendar as CalendarIcon,
  Loader2,
  Calculator,
  TrendingUp,
  ChevronUp,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Pause,
  Play,
  Clock,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type PeriodType = "daily" | "weekly" | "monthly" | "yearly";
type CalculationMethod = "fixed" | "distributed";

// Daily override type for per-day targets
type DailyOverrides = Record<string, number>;

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

const DAY_LABELS: Record<string, string> = {
  monday: "Senin",
  tuesday: "Selasa",
  wednesday: "Rabu",
  thursday: "Kamis",
  friday: "Jumat",
  saturday: "Sabtu",
  sunday: "Minggu",
};

// Map JS getDay() (0=Sun) to our day keys
const JS_DAY_TO_KEY: Record<number, string> = {
  0: 'sunday', 1: 'monday', 2: 'tuesday', 3: 'wednesday',
  4: 'thursday', 5: 'friday', 6: 'saturday',
};

// Calculate total target from daily overrides across a date range
function calculateTotalFromDailyOverrides(
  startDate: Date,
  endDate: Date,
  overrides: DailyOverrides
): number {
  const days = eachDayOfInterval({ start: startDate, end: endDate });
  let total = 0;
  for (const day of days) {
    const key = JS_DAY_TO_KEY[getDay(day)];
    total += overrides[key] ?? 0;
  }
  return Math.round(total);
}

interface FormData {
  period_type: PeriodType;
  target_value: string;
  start_date: Date | undefined;
  end_date: Date | undefined;
  calculation_method: CalculationMethod;
  notes: string;
  is_active: boolean;
  use_daily_overrides: boolean;
  daily_overrides: DailyOverrides;
  default_daily_target: string;
  split_by_shift: boolean;
}

const defaultFormData: FormData = {
  period_type: "monthly",
  target_value: "",
  start_date: new Date(),
  end_date: undefined,
  calculation_method: "distributed",
  notes: "",
  is_active: true,
  use_daily_overrides: false,
  daily_overrides: {},
  default_daily_target: "1996",
  split_by_shift: false,
};

const PERIOD_LABELS: Record<PeriodType, string> = {
  daily: "Harian",
  weekly: "Mingguan",
  monthly: "Bulanan",
  yearly: "Tahunan",
};

const PERIOD_COLORS: Record<PeriodType, string> = {
  daily: "bg-green-100 text-green-700 border-green-200",
  weekly: "bg-teal-100 text-teal-700 border-teal-200",
  monthly: "bg-blue-100 text-blue-700 border-blue-200",
  yearly: "bg-purple-100 text-purple-700 border-purple-200",
};

export default function ProductionTargets() {
  const navigate = useNavigate();
  const { isAdmin } = useUserRole();
  const { data: targets, isLoading } = useProductionTargets();
  const { data: monthlyTotals } = useMonthlyProductionTotals(new Date());
  // Fetch production data for all target date ranges
  const { data: allLogsData } = useAllTargetsProductionTotals(
    (targets || []).map(t => ({ start_date: t.start_date, end_date: t.end_date }))
  );
  
  // Compute per-target achieved mining totals
  const targetAchievedMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!targets || !allLogsData) return map;
    for (const target of targets) {
      const achieved = allLogsData
        .filter(d => d.date >= target.start_date && (!target.end_date || d.date <= target.end_date))
        .reduce((sum, d) => sum + (d.mining_volume || 0), 0);
      map.set(target.id, achieved);
    }
    return map;
  }, [targets, allLogsData]);
  const createTarget = useCreateProductionTarget();
  const updateTarget = useUpdateProductionTarget();
  const deleteTarget = useDeleteProductionTarget();
  const updatePriority = useUpdateTargetPriority();
  const deactivateTarget = useDeactivateTarget();
  const reactivateTarget = useReactivateTarget();

  const [showDialog, setShowDialog] = useState(false);
  const [editingTarget, setEditingTarget] = useState<ProductionTarget | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [formData, setFormData] = useState<FormData>(defaultFormData);

  // Calculator state
  const [showCalculator, setShowCalculator] = useState(false);
  const [calcMode, setCalcMode] = useState<"target-to-daily" | "daily-to-target">("target-to-daily");
  const [calcTarget, setCalcTarget] = useState("");
  const [calcDays, setCalcDays] = useState("");
  const [calcDaily, setCalcDaily] = useState("");

  const openCreateDialog = () => {
    setEditingTarget(null);
    setFormData(defaultFormData);
    setShowDialog(true);
  };

  const openEditDialog = (target: ProductionTarget) => {
    setEditingTarget(target);
    const dailyOverrides = (target as any).daily_overrides as DailyOverrides | null;
    setFormData({
      period_type: target.period_type,
      target_value: target.target_value.toString(),
      start_date: new Date(target.start_date),
      end_date: target.end_date ? new Date(target.end_date) : undefined,
      calculation_method: target.calculation_method,
      notes: target.notes || "",
      is_active: target.is_active,
      use_daily_overrides: !!dailyOverrides && Object.keys(dailyOverrides).length > 0,
      daily_overrides: dailyOverrides || {},
      default_daily_target: target.daily_mining_target?.toString() || "1996",
      split_by_shift: (target as any).split_by_shift || false,
    });
    setShowDialog(true);
  };

  const handleSubmit = async () => {
    if (!formData.start_date) return;

    // Calculate target_value from daily overrides if enabled
    let targetValue: number;
    if (formData.use_daily_overrides) {
      const weeklyTotal = DAY_KEYS.reduce((sum, day) => sum + (formData.daily_overrides[day] || 0), 0);
      if (formData.start_date && formData.end_date) {
        targetValue = calculateTotalFromDailyOverrides(formData.start_date, formData.end_date, formData.daily_overrides);
      } else if (formData.period_type === 'weekly') {
        targetValue = weeklyTotal;
      } else if (formData.period_type === 'monthly') {
        targetValue = Math.round(weeklyTotal * 4.33);
      } else if (formData.period_type === 'yearly') {
        targetValue = Math.round(weeklyTotal * 52.14);
      } else {
        targetValue = weeklyTotal;
      }
    } else {
      if (!formData.target_value) return;
      targetValue = parseFloat(formData.target_value);
    }

    // Auto-calculate daily targets based on period
    let dailyMiningTarget = 0;
    if (formData.calculation_method === "distributed" && formData.end_date) {
      const totalDays = differenceInDays(formData.end_date, formData.start_date) + 1;
      dailyMiningTarget = targetValue / totalDays;
    }
    
    // If using daily overrides, use the default daily target instead
    if (formData.use_daily_overrides && formData.default_daily_target) {
      dailyMiningTarget = parseFloat(formData.default_daily_target);
    }

    const input: ProductionTargetInput = {
      period_type: formData.period_type,
      target_value: targetValue,
      start_date: formData.start_date,
      end_date: formData.end_date || null,
      calculation_method: formData.calculation_method,
      notes: formData.notes || undefined,
      is_active: formData.is_active,
      daily_mining_target: dailyMiningTarget,
      daily_washing_target: Math.round(dailyMiningTarget * 0.8),
      daily_barging_target: Math.round(dailyMiningTarget * 0.7),
      daily_overrides: formData.use_daily_overrides ? formData.daily_overrides : null,
      split_by_shift: formData.split_by_shift,
    };

    if (editingTarget) {
      await updateTarget.mutateAsync({ id: editingTarget.id, ...input });
    } else {
      await createTarget.mutateAsync(input);
    }
    setShowDialog(false);
  };

  const handleDelete = async () => {
    if (deleteId) {
      await deleteTarget.mutateAsync(deleteId);
      setDeleteId(null);
    }
  };

  // Calculator functions
  const calculateResult = () => {
    if (calcMode === "target-to-daily") {
      const target = parseFloat(calcTarget);
      const days = parseInt(calcDays);
      if (target && days) {
        return (target / days).toFixed(2);
      }
    } else {
      const daily = parseFloat(calcDaily);
      const days = parseInt(calcDays);
      if (daily && days) {
        return (daily * days).toFixed(0);
      }
    }
    return null;
  };

  const getDailyTargetDisplay = (target: ProductionTarget) => {
    const daily = calculateDailyTarget(target, new Date());
    return daily.toLocaleString("id-ID", { maximumFractionDigits: 0 });
  };

  // Get target progress and status - uses actual operation log data for the target's date range
  const getTargetStatus = (target: ProductionTarget) => {
    // Use per-target computed achieved from actual operation logs, fallback to stored value
    const achieved = targetAchievedMap.get(target.id) || target.current_achieved || monthlyTotals?.totalMining || 0;
    const progress = calculateTargetProgress(target, achieved, new Date());
    
    if (target.completion_reason === "achieved" || progress.percentage >= 100) {
      return { label: "Tercapai", icon: CheckCircle2, color: "text-green-600", bgColor: "bg-green-100", percentage: progress.percentage };
    }
    if (target.completion_reason === "expired") {
      return { label: "Expired", icon: XCircle, color: "text-red-600", bgColor: "bg-red-100", percentage: progress.percentage };
    }
    if (!target.is_active) {
      return { label: "Nonaktif", icon: Pause, color: "text-muted-foreground", bgColor: "bg-muted", percentage: progress.percentage };
    }
    return { label: "Aktif", icon: Target, color: "text-primary", bgColor: "bg-primary/10", percentage: progress.percentage };
  };

  // Move target priority up/down
  const handleMovePriority = (targetId: string, direction: "up" | "down") => {
    if (!targets) return;
    const idx = targets.findIndex(t => t.id === targetId);
    if ((direction === "up" && idx <= 0) || (direction === "down" && idx >= targets.length - 1)) return;
    
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    const updates = [
      { id: targets[idx].id, priority_order: targets[swapIdx].priority_order },
      { id: targets[swapIdx].id, priority_order: targets[idx].priority_order },
    ];
    updatePriority.mutate(updates);
  };

  return (
    <Layout>
      <div className="min-h-screen pt-24 pb-16">
        <div className="container-custom max-w-5xl">
          <FadeIn>
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
              <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => navigate("/tools/operation-log")}>
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div>
                  <h1 className="text-2xl md:text-3xl font-display font-bold flex items-center gap-2">
                    <Target className="h-7 w-7 text-primary" />
                    Target Produksi
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Kelola target harian, bulanan, dan tahunan
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => setShowCalculator(true)}>
                  <Calculator className="h-4 w-4 mr-2" />
                  Kalkulator
                </Button>
                {isAdmin && (
                  <Button onClick={openCreateDialog}>
                    <Plus className="h-4 w-4 mr-2" />
                    Tambah Target
                  </Button>
                )}
              </div>
            </div>

            {/* Info Card */}
            <Card className="mb-6 bg-gradient-to-r from-primary/10 to-primary/5 border-primary/20">
              <CardContent className="pt-4">
                <div className="flex items-start gap-3">
                  <TrendingUp className="h-5 w-5 text-primary mt-0.5" />
                  <div>
                    <p className="font-medium text-primary">Cara Kerja Target</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Target bulanan/tahunan akan otomatis dihitung menjadi target harian berdasarkan metode perhitungan. 
                      Target ini akan muncul di form laporan operasional sebagai panduan.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Targets Table */}
            <Card>
              <CardHeader>
                <CardTitle>Daftar Target</CardTitle>
                <CardDescription>
                  {targets?.length || 0} target terdaftar
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : targets && targets.length > 0 ? (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10">#</TableHead>
                          <TableHead>Periode</TableHead>
                          <TableHead className="text-right">Target</TableHead>
                          <TableHead>Progress</TableHead>
                          <TableHead>Tanggal</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="w-[180px]">Aksi</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {targets.map((target, index) => {
                          const status = getTargetStatus(target);
                          const StatusIcon = status.icon;
                          return (
                            <TableRow key={target.id} className={cn(!target.is_active && "opacity-60")}>
                              <TableCell>
                                {isAdmin && (
                                  <div className="flex flex-col gap-0.5">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-5 w-5"
                                      disabled={index === 0}
                                      onClick={() => handleMovePriority(target.id, "up")}
                                    >
                                      <ChevronUp className="h-3 w-3" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-5 w-5"
                                      disabled={index === targets.length - 1}
                                      onClick={() => handleMovePriority(target.id, "down")}
                                    >
                                      <ChevronDown className="h-3 w-3" />
                                    </Button>
                                  </div>
                                )}
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col gap-1">
                                  <Badge variant="outline" className={PERIOD_COLORS[target.period_type]}>
                                    {PERIOD_LABELS[target.period_type]}
                                  </Badge>
                                  {target.target_name && (
                                    <span className="text-xs text-muted-foreground">{target.target_name}</span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="font-mono font-medium">
                                  {target.target_value.toLocaleString("id-ID")} ton
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {getDailyTargetDisplay(target)} ton/hari
                                </div>
                              </TableCell>
                              <TableCell>
                                <BatteryProgress
                                  percentage={status.percentage}
                                  size="sm"
                                  showPercentage={true}
                                  isCharging={target.is_active && status.percentage < 100}
                                />
                              </TableCell>
                              <TableCell className="text-sm">
                                {format(new Date(target.start_date), "dd MMM", { locale: idLocale })}
                                {target.end_date && (
                                  <> - {format(new Date(target.end_date), "dd MMM", { locale: idLocale })}</>
                                )}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className={cn("text-xs", status.color, status.bgColor)}>
                                  <StatusIcon className="h-3 w-3 mr-1" />
                                  {status.label}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  {/* View Logs Button - Always visible */}
                                  <TooltipProvider>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-7 w-7 text-primary hover:text-primary"
                                          onClick={() => {
                                            const startDate = format(new Date(target.start_date), "yyyy-MM-dd");
                                            const endDate = target.end_date 
                                              ? format(new Date(target.end_date), "yyyy-MM-dd")
                                              : format(new Date(), "yyyy-MM-dd");
                                            navigate(`/tools/operation-log?startDate=${startDate}&endDate=${endDate}`);
                                          }}
                                        >
                                          <ExternalLink className="h-3.5 w-3.5" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>Lihat Laporan</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>

                                  {isAdmin && (
                                    <>
                                      {target.is_active ? (
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-7 w-7"
                                          title="Nonaktifkan"
                                          onClick={() => deactivateTarget.mutate({ id: target.id, reason: "manual" })}
                                        >
                                          <Pause className="h-3.5 w-3.5" />
                                        </Button>
                                      ) : (
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-7 w-7"
                                          title="Aktifkan"
                                          onClick={() => reactivateTarget.mutate(target.id)}
                                        >
                                          <Play className="h-3.5 w-3.5" />
                                        </Button>
                                      )}
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7"
                                        onClick={() => openEditDialog(target)}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-destructive hover:text-destructive"
                                        onClick={() => setDeleteId(target.id)}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    Belum ada target. {isAdmin && "Klik tombol Tambah Target untuk membuat."}
                  </div>
                )}
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="sm:max-w-md max-h-[90vh] flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle>
              {editingTarget ? "Edit Target" : "Tambah Target Baru"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4 overflow-y-auto flex-1 pr-1">
            {/* Period Type */}
            <div className="space-y-2">
              <Label>Tipe Periode</Label>
              <Select
                value={formData.period_type}
                onValueChange={(v) => setFormData({ ...formData, period_type: v as PeriodType })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Harian</SelectItem>
                  <SelectItem value="weekly">Mingguan</SelectItem>
                  <SelectItem value="monthly">Bulanan</SelectItem>
                  <SelectItem value="yearly">Tahunan</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Target Value with Auto-Calculate Preview */}
            <div className="space-y-2">
              <Label>Target Total (Ton)</Label>
              {formData.use_daily_overrides ? (
                <>
                  {/* Auto-calculated summaries per period */}
                  {(() => {
                    const weeklyTotal = DAY_KEYS.reduce((sum, day) => sum + (formData.daily_overrides[day] || 0), 0);
                    const hasDateRange = formData.start_date && formData.end_date;
                    const totalFromRange = hasDateRange 
                      ? calculateTotalFromDailyOverrides(formData.start_date!, formData.end_date!, formData.daily_overrides)
                      : 0;
                    const totalDays = hasDateRange ? differenceInDays(formData.end_date!, formData.start_date!) + 1 : 0;
                    const weeksInRange = totalDays / 7;
                    
                    // Display value based on period type
                    let displayTotal = totalFromRange;
                    if (!hasDateRange) {
                      if (formData.period_type === 'daily') displayTotal = 0;
                      else if (formData.period_type === 'weekly') displayTotal = weeklyTotal;
                      else if (formData.period_type === 'monthly') displayTotal = Math.round(weeklyTotal * 4.33);
                      else if (formData.period_type === 'yearly') displayTotal = Math.round(weeklyTotal * 52.14);
                    }
                    
                    return (
                      <>
                        <Input
                          type="text"
                          readOnly
                          value={displayTotal.toLocaleString("id-ID")}
                          className="bg-muted cursor-not-allowed font-bold"
                        />
                        <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg text-sm space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Otomatis dihitung dari:</span>
                            <span className="font-medium text-amber-600 dark:text-amber-400">Target per Hari ↓</span>
                          </div>
                          <div className="text-xs text-muted-foreground space-y-0.5">
                            <div className="flex justify-between">
                              <span>Mingguan (Sen-Min):</span>
                              <span className="font-medium">{weeklyTotal.toLocaleString("id-ID")} ton</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Bulanan (~4.33 minggu):</span>
                              <span className="font-medium">{Math.round(weeklyTotal * 4.33).toLocaleString("id-ID")} ton</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Tahunan (~52 minggu):</span>
                              <span className="font-medium">{Math.round(weeklyTotal * 52.14).toLocaleString("id-ID")} ton</span>
                            </div>
                            {hasDateRange && (
                              <div className="flex justify-between border-t pt-1 mt-1">
                                <span className="font-medium">Rentang aktual ({totalDays} hari):</span>
                                <span className="font-bold text-foreground">{totalFromRange.toLocaleString("id-ID")} ton</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </>
              ) : (
                <>
                  <Input
                    type="text"
                    inputMode="decimal"
                    placeholder="6000"
                    value={formData.target_value}
                    onChange={(e) => setFormData({ ...formData, target_value: e.target.value })}
                  />
                  {/* Auto-calculated daily target preview */}
                  {formData.target_value && formData.start_date && formData.end_date && formData.calculation_method === "distributed" && (
                    <div className="p-2 bg-primary/10 rounded-lg text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Target Harian (auto):</span>
                        <span className="font-bold text-primary">
                          {(() => {
                            const totalDays = differenceInDays(formData.end_date!, formData.start_date!) + 1;
                            const daily = parseFloat(formData.target_value) / totalDays;
                            const perShift = formData.split_by_shift ? daily / 2 : daily;
                            return formData.split_by_shift 
                              ? `${perShift.toFixed(0)} ton/shift (${daily.toFixed(0)}/hari)`
                              : `${daily.toFixed(0)} ton/hari`;
                          })()}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {differenceInDays(formData.end_date!, formData.start_date!) + 1} hari × Target = {parseFloat(formData.target_value).toLocaleString("id-ID")} ton
                        {formData.split_by_shift && ' (÷2 per shift)'}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Date Range */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tanggal Mulai</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.start_date && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.start_date ? format(formData.start_date, "dd/MM/yyyy") : "Pilih"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={formData.start_date}
                      onSelect={(date) => setFormData({ ...formData, start_date: date })}
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label>Tanggal Selesai</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.end_date && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.end_date ? format(formData.end_date, "dd/MM/yyyy") : "Pilih"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={formData.end_date}
                      onSelect={(date) => setFormData({ ...formData, end_date: date })}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Calculation Method - disabled when daily overrides active */}
            <div className={cn("space-y-2 transition-opacity", formData.use_daily_overrides && "opacity-50 pointer-events-none")}>
              <Label>Metode Perhitungan</Label>
              <Select
                value={formData.calculation_method}
                onValueChange={(v) => setFormData({ ...formData, calculation_method: v as CalculationMethod })}
                disabled={formData.use_daily_overrides}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="distributed">Terdistribusi (dibagi rata per hari)</SelectItem>
                  <SelectItem value="fixed">Tetap (nilai sama setiap hari)</SelectItem>
                </SelectContent>
              </Select>
              {formData.use_daily_overrides && (
                <p className="text-xs text-muted-foreground italic">
                  Diabaikan — menggunakan target per hari di bawah
                </p>
              )}
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label>Catatan</Label>
              <Textarea
                placeholder="Catatan tambahan..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </div>

            {/* Daily Overrides Section */}
            <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-2">
                  <CalendarIcon className="h-4 w-4" />
                  Target Harian Berbeda per Hari
                </Label>
                <Switch
                  checked={formData.use_daily_overrides}
                  onCheckedChange={(checked) => {
                    const defaultVal = parseFloat(formData.default_daily_target) || 1996;
                    const newOverrides = checked ? {
                      monday: defaultVal,
                      tuesday: defaultVal,
                      wednesday: defaultVal,
                      thursday: defaultVal,
                      friday: defaultVal,
                      saturday: defaultVal,
                      sunday: 0,
                    } : {};
                    setFormData({ 
                      ...formData, 
                      use_daily_overrides: checked,
                      daily_overrides: newOverrides,
                    });
                  }}
                />
              </div>
              
              {formData.use_daily_overrides && (
                <div className="space-y-2 mt-3">
                  <div className="grid grid-cols-2 gap-2">
                    {DAY_KEYS.map(day => (
                      <div key={day} className="flex items-center gap-2">
                        <Label className="text-xs w-14 shrink-0">{DAY_LABELS[day]}</Label>
                        <Input
                          type="number"
                          value={formData.daily_overrides[day] ?? ''}
                          onChange={(e) => setFormData({
                            ...formData,
                            daily_overrides: {
                              ...formData.daily_overrides,
                              [day]: parseFloat(e.target.value) || 0
                            }
                          })}
                          className="h-7 text-sm"
                          placeholder="ton"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Split by Shift Toggle */}
            <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/30">
              <Label className="flex flex-col gap-0.5">
                <span>Bagi 2 per Shift (Pagi/Malam)</span>
                <span className="text-xs text-muted-foreground font-normal">Target harian dibagi 2 untuk tiap shift</span>
              </Label>
              <Switch
                checked={formData.split_by_shift}
                onCheckedChange={(checked) => setFormData({ ...formData, split_by_shift: checked })}
              />
            </div>

            {/* Active Toggle */}
            <div className="flex items-center justify-between">
              <Label>Status Aktif</Label>
              <Switch
                checked={formData.is_active}
                onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
              />
            </div>
          </div>

          <DialogFooter className="flex-shrink-0">
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Batal
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={createTarget.isPending || updateTarget.isPending}
            >
              {(createTarget.isPending || updateTarget.isPending) && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              {editingTarget ? "Simpan" : "Buat"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Calculator Dialog */}
      <Dialog open={showCalculator} onOpenChange={setShowCalculator}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calculator className="h-5 w-5" />
              Kalkulator Target
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Mode Selection */}
            <div className="space-y-2">
              <Label>Mode</Label>
              <Select value={calcMode} onValueChange={(v) => setCalcMode(v as typeof calcMode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="target-to-daily">Target Total → Target Harian</SelectItem>
                  <SelectItem value="daily-to-target">Target Harian → Target Total</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {calcMode === "target-to-daily" ? (
              <>
                <div className="space-y-2">
                  <Label>Target Total (Ton)</Label>
                  <Input
                    type="number"
                    placeholder="50000"
                    value={calcTarget}
                    onChange={(e) => setCalcTarget(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Jumlah Hari</Label>
                  <Input
                    type="number"
                    placeholder="30"
                    value={calcDays}
                    onChange={(e) => setCalcDays(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <Label>Target Harian (Ton)</Label>
                  <Input
                    type="number"
                    placeholder="1667"
                    value={calcDaily}
                    onChange={(e) => setCalcDaily(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Jumlah Hari</Label>
                  <Input
                    type="number"
                    placeholder="30"
                    value={calcDays}
                    onChange={(e) => setCalcDays(e.target.value)}
                  />
                </div>
              </>
            )}

            {/* Result */}
            {calculateResult() && (
              <div className="p-4 bg-primary/10 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Hasil:</p>
                <p className="text-2xl font-bold text-primary">
                  {parseFloat(calculateResult()!).toLocaleString("id-ID")} ton
                  <span className="text-sm font-normal text-muted-foreground ml-2">
                    {calcMode === "target-to-daily" ? "per hari" : "total"}
                  </span>
                </p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Target?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini tidak dapat dibatalkan. Target produksi ini akan dihapus permanen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteTarget.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
