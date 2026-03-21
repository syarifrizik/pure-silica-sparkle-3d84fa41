import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { BatteryProgress } from "./BatteryProgress";
import { 
  ProductionTarget, 
  calculateTargetProgress 
} from "@/hooks/useProductionTargets";
import { Target, Info, CheckCircle2, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";

export interface TargetAllocation {
  targetId: string;
  targetName: string;
  miningContribution: number;
  washingContribution: number;
  bargingContribution: number;
  isSelected: boolean;
}

interface TargetAllocationPanelProps {
  activeTargets: ProductionTarget[];
  currentMining: number;
  currentWashing: number;
  currentBarging: number;
  allocations: TargetAllocation[];
  onAllocationsChange: (allocations: TargetAllocation[]) => void;
  currentDate: Date;
}

const PERIOD_LABELS: Record<string, string> = {
  daily: "Harian",
  monthly: "Bulanan",
  yearly: "Tahunan",
};

export function TargetAllocationPanel({
  activeTargets,
  currentMining,
  currentWashing,
  currentBarging,
  allocations,
  onAllocationsChange,
  currentDate,
}: TargetAllocationPanelProps) {
  const [isAutoMode, setIsAutoMode] = useState(true);
  
  // Initialize allocations when targets change
  useEffect(() => {
    if (activeTargets.length > 0 && allocations.length === 0) {
      const initialAllocations: TargetAllocation[] = activeTargets.map((target) => ({
        targetId: target.id,
        targetName: target.target_name || `Target ${PERIOD_LABELS[target.period_type]}`,
        miningContribution: isAutoMode ? currentMining : 0,
        washingContribution: isAutoMode ? currentWashing : 0,
        bargingContribution: isAutoMode ? currentBarging : 0,
        isSelected: true,
      }));
      onAllocationsChange(initialAllocations);
    }
  }, [activeTargets]);
  
  // Auto-update allocations when production values change in auto mode
  useEffect(() => {
    if (isAutoMode && allocations.length > 0) {
      const selectedCount = allocations.filter(a => a.isSelected).length;
      if (selectedCount === 0) return;
      
      // In auto mode, all selected targets get the same values (not divided)
      const updatedAllocations = allocations.map(allocation => ({
        ...allocation,
        miningContribution: allocation.isSelected ? currentMining : 0,
        washingContribution: allocation.isSelected ? currentWashing : 0,
        bargingContribution: allocation.isSelected ? currentBarging : 0,
      }));
      onAllocationsChange(updatedAllocations);
    }
  }, [currentMining, currentWashing, currentBarging, isAutoMode]);
  
  const handleToggleTarget = (targetId: string, checked: boolean) => {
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
    const updated = allocations.map(a => {
      if (a.targetId === targetId) {
        return { ...a, [field]: value };
      }
      return a;
    });
    onAllocationsChange(updated);
  };
  
  const selectedCount = allocations.filter(a => a.isSelected).length;
  const formatNumber = (num: number) => num.toLocaleString("id-ID", { maximumFractionDigits: 0 });
  
  if (activeTargets.length === 0) {
    return (
      <Card className="glass border-dashed">
        <CardContent className="py-6">
          <div className="flex flex-col items-center justify-center text-center gap-3">
            <Target className="h-8 w-8 text-muted-foreground" />
            <div>
              <p className="font-medium text-muted-foreground">Belum ada target aktif</p>
              <p className="text-sm text-muted-foreground">
                Buat target di halaman Target Produksi untuk mengaktifkan alokasi otomatis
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
  
  return (
    <Card className="glass">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Target className="h-5 w-5 text-primary" />
              Alokasi ke Target
            </CardTitle>
            <CardDescription>
              {selectedCount} dari {activeTargets.length} target dipilih
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="auto-mode" className="text-sm text-muted-foreground">
              Otomatis
            </Label>
            <Switch
              id="auto-mode"
              checked={isAutoMode}
              onCheckedChange={setIsAutoMode}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Info Banner */}
        <div className="flex items-start gap-2 p-3 bg-primary/5 rounded-lg text-sm">
          <Info className="h-4 w-4 text-primary mt-0.5 shrink-0" />
          <p className="text-muted-foreground">
            {isAutoMode 
              ? "Mode otomatis: Produksi akan dialokasikan ke semua target yang dipilih"
              : "Mode manual: Masukkan jumlah alokasi untuk setiap target"
            }
          </p>
        </div>
        
        {/* Target List */}
        <div className="space-y-2">
          {activeTargets.map((target) => {
            const allocation = allocations.find(a => a.targetId === target.id);
            const isSelected = allocation?.isSelected ?? true;
            const progress = calculateTargetProgress(
              target, 
              target.current_achieved || 0, 
              currentDate
            );
            
            return (
              <div
                key={target.id}
                className={cn(
                  "p-3 border rounded-lg transition-all",
                  isSelected 
                    ? "border-primary/30 bg-primary/5" 
                    : "border-border bg-muted/30 opacity-60"
                )}
              >
                <div className="flex items-start gap-3">
                  {/* Checkbox */}
                  <Checkbox
                    id={`target-${target.id}`}
                    checked={isSelected}
                    onCheckedChange={(checked) => 
                      handleToggleTarget(target.id, checked as boolean)
                    }
                    className="mt-1"
                  />
                  
                  {/* Target Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <Label 
                          htmlFor={`target-${target.id}`}
                          className="font-medium cursor-pointer"
                        >
                          {target.target_name || `Target ${PERIOD_LABELS[target.period_type]}`}
                        </Label>
                        <Badge variant="outline" className="text-xs">
                          {PERIOD_LABELS[target.period_type]}
                        </Badge>
                      </div>
                      <span className="text-sm font-mono text-muted-foreground">
                        {formatNumber(target.target_value)} ton
                      </span>
                    </div>
                    
                    {/* Progress */}
                    <div className="flex items-center gap-2 mb-2">
                      <BatteryProgress
                        percentage={progress.percentage}
                        size="sm"
                        showPercentage
                        isCharging={progress.percentage < 100}
                      />
                      <span className="text-xs text-muted-foreground">
                        {formatNumber(target.current_achieved || 0)} / {formatNumber(target.target_value)}
                      </span>
                    </div>
                    
                    {/* Manual Input (only if not auto mode and selected) */}
                    {!isAutoMode && isSelected && (
                      <div className="grid grid-cols-3 gap-2 mt-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Mining</Label>
                          <Input
                            type="number"
                            step="0.01"
                            placeholder="0"
                            value={allocation?.miningContribution || ""}
                            onChange={(e) => handleManualChange(
                              target.id, 
                              "miningContribution", 
                              parseFloat(e.target.value) || 0
                            )}
                            className="h-8 text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Washing</Label>
                          <Input
                            type="number"
                            step="0.01"
                            placeholder="0"
                            value={allocation?.washingContribution || ""}
                            onChange={(e) => handleManualChange(
                              target.id, 
                              "washingContribution", 
                              parseFloat(e.target.value) || 0
                            )}
                            className="h-8 text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Barging</Label>
                          <Input
                            type="number"
                            step="0.01"
                            placeholder="0"
                            value={allocation?.bargingContribution || ""}
                            onChange={(e) => handleManualChange(
                              target.id, 
                              "bargingContribution", 
                              parseFloat(e.target.value) || 0
                            )}
                            className="h-8 text-sm"
                          />
                        </div>
                      </div>
                    )}
                    
                    {/* Auto mode preview */}
                    {isAutoMode && isSelected && (currentMining > 0 || currentWashing > 0 || currentBarging > 0) && (
                      <div className="flex items-center gap-1 mt-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                        <span className="text-xs text-muted-foreground">
                          Akan menerima: 
                          {currentMining > 0 && ` Mining ${formatNumber(currentMining)}`}
                          {currentWashing > 0 && ` | Washing ${formatNumber(currentWashing)}`}
                          {currentBarging > 0 && ` | Barging ${formatNumber(currentBarging)}`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
