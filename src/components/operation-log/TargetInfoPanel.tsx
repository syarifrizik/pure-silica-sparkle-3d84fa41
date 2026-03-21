import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { 
  Target, 
  TrendingUp, 
  TrendingDown, 
  Calendar, 
  Pickaxe, 
  Droplets, 
  Ship,
  CheckCircle2,
  AlertTriangle,
  Info,
  ChevronDown,
  ChevronUp,
  Settings2
} from "lucide-react";
import { ProductionTarget, calculateTargetProgress, calculateTargetBreakdown, calculateDailyTargetForShift } from "@/hooks/useProductionTargets";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";
import { TargetAllocation } from "@/types/operationLog";

interface TargetInfoPanelProps {
  // Support single target (legacy) or multiple targets
  target?: ProductionTarget;
  targets?: ProductionTarget[];
  monthlyMiningTotal: number;
  monthlyWashingTotal: number;
  monthlyBargingTotal: number;
  currentDate: Date;
  // Current shift for split_by_shift calculation
  currentShift?: string;
  // Real-time form values for dynamic calculation
  currentMining?: number;
  currentWashing?: number;
  currentBarging?: number;
  currentTarget?: number;
  // Allocation props (optional - for combined panel)
  allocations?: TargetAllocation[];
  onAllocationsChange?: (allocations: TargetAllocation[]) => void;
}

const PERIOD_LABELS: Record<string, string> = {
  daily: "Harian",
  monthly: "Bulanan",
  yearly: "Tahunan",
};

function differenceInDays(date1: Date, date2: Date): number {
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.round((date1.getTime() - date2.getTime()) / oneDay);
}

export function TargetInfoPanel({
  target,
  targets,
  monthlyMiningTotal,
  monthlyWashingTotal,
  monthlyBargingTotal,
  currentDate,
  currentShift = 'pagi',
  currentMining = 0,
  currentWashing = 0,
  currentBarging = 0,
  currentTarget = 0,
  allocations = [],
  onAllocationsChange,
}: TargetInfoPanelProps) {
  // Use targets array if provided, otherwise wrap single target
  const activeTargets = useMemo(() => {
    if (targets && targets.length > 0) return targets;
    if (target) return [target];
    return [];
  }, [target, targets]);

  const [isAutoMode, setIsAutoMode] = useState(true);
  const [isAllocationOpen, setIsAllocationOpen] = useState(true);

  const formatNumber = (num: number) => num.toLocaleString("id-ID", { maximumFractionDigits: 0 });

  const selectedCount = allocations.filter(a => a.isSelected).length;
  const hasAllocationControls = !!onAllocationsChange;

  // Calculate combined totals from all selected targets - MUST be before early return
  const combinedTotals = useMemo(() => {
    if (activeTargets.length === 0) {
      return { targetValue: 0, achieved: 0, count: 0 };
    }
    const selectedTargets = activeTargets.filter(t => 
      allocations.find(a => a.targetId === t.id && a.isSelected) || 
      (allocations.length === 0) // If no allocations yet, consider all targets
    );
    
    const totalTargetValue = selectedTargets.reduce((sum, t) => sum + t.target_value, 0);
    const totalAchieved = selectedTargets.reduce((sum, t) => sum + (t.current_achieved || 0), 0);
    
    return {
      targetValue: totalTargetValue,
      achieved: totalAchieved,
      count: selectedTargets.length,
    };
  }, [activeTargets, allocations]);

  // Initialize allocations when targets change
  useEffect(() => {
    if (activeTargets.length > 0 && allocations.length === 0 && onAllocationsChange) {
      const initialAllocations: TargetAllocation[] = activeTargets.map((t) => ({
        targetId: t.id,
        targetName: t.target_name || `Target ${PERIOD_LABELS[t.period_type]}`,
        miningContribution: isAutoMode ? currentMining : 0,
        washingContribution: isAutoMode ? currentWashing : 0,
        bargingContribution: isAutoMode ? currentBarging : 0,
        isSelected: true,
      }));
      onAllocationsChange(initialAllocations);
    }
  }, [activeTargets, onAllocationsChange, allocations.length, isAutoMode, currentMining, currentWashing, currentBarging]);

  // Auto-update allocations when production values change in auto mode
  useEffect(() => {
    if (isAutoMode && allocations.length > 0 && onAllocationsChange) {
      const currentSelectedCount = allocations.filter(a => a.isSelected).length;
      if (currentSelectedCount === 0) return;
      
      // In auto mode, all selected targets get the same values
      const updatedAllocations = allocations.map(allocation => ({
        ...allocation,
        miningContribution: allocation.isSelected ? currentMining : 0,
        washingContribution: allocation.isSelected ? currentWashing : 0,
        bargingContribution: allocation.isSelected ? currentBarging : 0,
      }));
      onAllocationsChange(updatedAllocations);
    }
  }, [currentMining, currentWashing, currentBarging, isAutoMode, allocations, onAllocationsChange]);

  const handleToggleTarget = (targetId: string, checked: boolean) => {
    if (!onAllocationsChange) return;
    const updated = allocations.map(a => {
      if (a.targetId === targetId) {
        return { 
          ...a, 
          isSelected: checked,
          miningContribution: checked && isAutoMode ? currentMining : 0,
          washingContribution: checked && isAutoMode ? currentWashing : 0,
          bargingContribution: checked && isAutoMode ? currentBarging : 0,
        };
      }
      return a;
    });
    onAllocationsChange(updated);
  };

  const handleManualChange = (
    targetId: string, 
    field: "miningContribution" | "washingContribution" | "bargingContribution", 
    value: number
  ) => {
    if (!onAllocationsChange) return;
    const updated = allocations.map(a => {
      if (a.targetId === targetId) {
        return { ...a, [field]: value };
      }
      return a;
    });
    onAllocationsChange(updated);
  };

  // Early return for no targets - AFTER all hooks
  if (activeTargets.length === 0) {
    return (
      <Card className="glass border-dashed">
        <CardContent className="py-6">
          <div className="flex flex-col items-center justify-center text-center gap-3">
            <Target className="h-8 w-8 text-muted-foreground" />
            <div>
              <p className="font-medium text-muted-foreground">Belum ada target aktif</p>
              <p className="text-sm text-muted-foreground">
                Buat target di halaman Target Produksi untuk melihat progress
              </p>
            </div>
            <Link to="/tools/operation-log/targets">
              <Button variant="outline" size="sm" className="mt-2">
                <Settings2 className="h-4 w-4 mr-2" />
                Atur Target
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  // For single target display (primary target)
  const primaryTarget = activeTargets[0];
  const breakdown = calculateTargetBreakdown(primaryTarget, currentDate);
  
  // Use monthlyMiningTotal (actual sum from operation_logs) instead of stale current_achieved
  const totalAchieved = monthlyMiningTotal + currentMining;
  const totalTarget = combinedTotals.targetValue;
  const totalPercentage = totalTarget > 0 ? (totalAchieved / totalTarget) * 100 : 0;

  // Calculate remaining days and daily needed based on current_achieved
  const endDate = primaryTarget.end_date ? new Date(primaryTarget.end_date) : null;
  const daysRemaining = endDate ? Math.max(0, differenceInDays(endDate, currentDate)) : 0;
  const remainingTarget = Math.max(0, totalTarget - totalAchieved);
  const dailyNeeded = daysRemaining > 0 ? remainingTarget / daysRemaining : 0;
  const onTrack = totalPercentage >= 100 || (daysRemaining > 0 && dailyNeeded <= breakdown.miningTarget * 1.2);

  const getStatusColor = () => {
    if (totalPercentage >= 100) return "text-green-600";
    if (onTrack) return "text-blue-600";
    return "text-amber-600";
  };

  const getStatusIcon = () => {
    if (totalPercentage >= 100) return <CheckCircle2 className="h-4 w-4 text-green-600" />;
    if (onTrack) return <TrendingUp className="h-4 w-4 text-blue-600" />;
    return <AlertTriangle className="h-4 w-4 text-amber-600" />;
  };

  const getStatusText = () => {
    if (totalPercentage >= 100) return "Target Tercapai! 🎉";
    if (onTrack) return "On Track";
    return "Perlu Dipercepat";
  };

  return (
    <Card className="border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="h-5 w-5 text-primary" />
            <span>Target & Alokasi</span>
          </CardTitle>
          <Badge variant="outline" className="font-normal">
            {breakdown.targetName}
          </Badge>
        </div>
        {hasAllocationControls && (
          <CardDescription className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
            {selectedCount} dari {activeTargets.length} target dipilih
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress Total - konsisten dengan list view */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Progress Total</span>
            <div className="flex items-center gap-2">
              {getStatusIcon()}
              <span className={getStatusColor()}>{getStatusText()}</span>
            </div>
          </div>
          
          <Progress value={Math.min(totalPercentage, 100)} className="h-2" />
          
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">
              {formatNumber(totalAchieved)} / {formatNumber(totalTarget)} ton
            </span>
            <span className="text-muted-foreground">
              {totalPercentage.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Key Metrics: Sisa Hari + Kebutuhan/Hari */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-background/60 rounded-lg p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              Sisa Hari
            </div>
            <p className="text-lg font-semibold">{daysRemaining} hari</p>
          </div>
          
          <div className="bg-background/60 rounded-lg p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {onTrack ? (
                <TrendingUp className="h-3.5 w-3.5 text-green-500" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-amber-500" />
              )}
              Kebutuhan/Hari
            </div>
            <p className="text-lg font-semibold">
              {formatNumber(Math.round(dailyNeeded))} ton
            </p>
          </div>
        </div>

        {/* Target Harian Ringkas - reflects per-shift when split_by_shift is enabled */}
        <div className="grid grid-cols-3 gap-2 text-center">
          {(() => {
            const isSplit = primaryTarget.split_by_shift;
            const shiftDivider = isSplit ? 2 : 1;
            const displayMining = Math.round(breakdown.miningTarget / shiftDivider);
            const displayWashing = Math.round(breakdown.washingTarget / shiftDivider);
            const displayBarging = Math.round(breakdown.bargingTarget / shiftDivider);
            const label = isSplit ? 'per Shift' : 'per Hari';
            
            return (
              <>
                <div className="rounded-lg p-2 bg-green-50 dark:bg-green-950/30">
                  <Pickaxe className="h-3.5 w-3.5 mx-auto text-green-600 mb-0.5" />
                  <p className="text-xs text-muted-foreground">Mining</p>
                  <p className="font-semibold text-sm text-green-700 dark:text-green-400">{formatNumber(displayMining)}</p>
                  {isSplit && <p className="text-[9px] text-muted-foreground">{label}</p>}
                </div>
                <div className="rounded-lg p-2 bg-blue-50 dark:bg-blue-950/30">
                  <Droplets className="h-3.5 w-3.5 mx-auto text-blue-600 mb-0.5" />
                  <p className="text-xs text-muted-foreground">Washing</p>
                  <p className="font-semibold text-sm text-blue-700 dark:text-blue-400">{formatNumber(displayWashing)}</p>
                  {isSplit && <p className="text-[9px] text-muted-foreground">{label}</p>}
                </div>
                <div className="rounded-lg p-2 bg-purple-50 dark:bg-purple-950/30">
                  <Ship className="h-3.5 w-3.5 mx-auto text-purple-600 mb-0.5" />
                  <p className="text-xs text-muted-foreground">Barging</p>
                  <p className="font-semibold text-sm text-purple-700 dark:text-purple-400">{formatNumber(displayBarging)}</p>
                  {isSplit && <p className="text-[9px] text-muted-foreground">{label}</p>}
                </div>
              </>
            );
          })()}
        </div>

        {/* Allocation Controls - Collapsible */}
        {hasAllocationControls && activeTargets.length > 0 && (
          <Collapsible open={isAllocationOpen} onOpenChange={setIsAllocationOpen} className="pt-2 border-t">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="w-full justify-between p-2 h-auto">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Target className="h-4 w-4 text-primary" />
                  Alokasi ke Target
                </span>
                {isAllocationOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 pt-2">
              {/* Auto/Manual Toggle */}
              <div className="flex items-center justify-between p-2 bg-muted/50 rounded-lg">
                <span className="text-sm text-muted-foreground">
                  {isAutoMode ? "Otomatis" : "Manual"}
                </span>
                <Switch
                  id="auto-mode"
                  checked={isAutoMode}
                  onCheckedChange={setIsAutoMode}
                />
              </div>

              {/* Target List */}
              <div className="space-y-2">
                {activeTargets.map((t) => {
                  const allocation = allocations.find(a => a.targetId === t.id);
                  const isSelected = allocation?.isSelected ?? true;
                  const tAchieved = t.current_achieved || 0;
                  const tPercentage = t.target_value > 0 ? (tAchieved / t.target_value) * 100 : 0;
                  
                  return (
                    <div key={t.id} className={cn("p-3 border rounded-lg", isSelected ? "border-primary/30 bg-primary/5" : "opacity-60")}>
                      <div className="flex items-start gap-3">
                        <Checkbox
                          id={`target-${t.id}`}
                          checked={isSelected}
                          onCheckedChange={(checked) => handleToggleTarget(t.id, checked as boolean)}
                          className="mt-1"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <Label htmlFor={`target-${t.id}`} className="font-medium cursor-pointer text-sm">
                              {t.target_name || `Target ${PERIOD_LABELS[t.period_type]}`}
                            </Label>
                            <span className="text-xs text-muted-foreground">{formatNumber(t.target_value)} ton</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Progress value={Math.min(tPercentage, 100)} className="h-1.5 flex-1" />
                            <span className="text-xs text-muted-foreground">{tPercentage.toFixed(0)}%</span>
                          </div>
                          
                          {!isAutoMode && isSelected && (
                            <div className="grid grid-cols-3 gap-2 mt-2">
                              <div className="space-y-1">
                                <Label className="text-xs">Mining</Label>
                                <Input type="number" step="0.01" placeholder="0" value={allocation?.miningContribution || ""} onChange={(e) => handleManualChange(t.id, "miningContribution", parseFloat(e.target.value) || 0)} className="h-7 text-xs" />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs">Washing</Label>
                                <Input type="number" step="0.01" placeholder="0" value={allocation?.washingContribution || ""} onChange={(e) => handleManualChange(t.id, "washingContribution", parseFloat(e.target.value) || 0)} className="h-7 text-xs" />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs">Barging</Label>
                                <Input type="number" step="0.01" placeholder="0" value={allocation?.bargingContribution || ""} onChange={(e) => handleManualChange(t.id, "bargingContribution", parseFloat(e.target.value) || 0)} className="h-7 text-xs" />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )}
      </CardContent>
    </Card>
  );
}
