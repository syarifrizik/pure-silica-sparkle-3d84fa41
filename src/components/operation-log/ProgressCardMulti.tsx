import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BatteryProgress } from "./BatteryProgress";
import { TargetListItem } from "./TargetListItem";
import { 
  Target, 
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ProductionTarget, calculateTargetProgress } from "@/hooks/useProductionTargets";
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";

interface TargetWithProgress {
  target: ProductionTarget;
  achieved: number;
}

interface ProgressCardMultiProps {
  targets: TargetWithProgress[];
  currentDate: Date;
  isLoading?: boolean;
  isPublic?: boolean;
}

export function ProgressCardMulti({ targets, currentDate, isLoading, isPublic }: ProgressCardMultiProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  // If loading
  if (isLoading) {
    return (
      <Card className="bg-muted/30 border-dashed">
        <CardContent className="py-4">
          <div className="flex items-center justify-center gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Memuat target...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  // No targets - hide entirely in public view
  if (!targets || targets.length === 0) {
    if (isPublic) return null;
    return (
      <Card className="bg-muted/30 border-dashed">
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Target className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium text-muted-foreground">Belum ada target aktif</p>
                <p className="text-xs text-muted-foreground">
                  Buat target produksi untuk melihat progress
                </p>
              </div>
            </div>
            <Link to="/tools/operation-log/targets">
              <Badge variant="outline" className="cursor-pointer hover:bg-accent">
                Atur Target <ArrowRight className="h-3 w-3 ml-1" />
              </Badge>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Calculate totals
  const totalTarget = targets.reduce((sum, t) => sum + t.target.target_value, 0);
  const totalAchieved = targets.reduce((sum, t) => sum + t.achieved, 0);
  const overallPercentage = totalTarget > 0 ? (totalAchieved / totalTarget) * 100 : 0;
  
  // Count by status
  const activeCount = targets.filter(t => t.target.is_active).length;
  const completedCount = targets.filter(t => 
    t.target.completion_reason === "achieved" || 
    calculateTargetProgress(t.target, t.achieved, currentDate).percentage >= 100
  ).length;

  const formatNumber = (num: number) => num.toLocaleString("id-ID", { maximumFractionDigits: 0 });

  // Get overall status
  const getOverallStatus = () => {
    if (overallPercentage >= 100) return { color: "bg-green-500", text: "Semua Tercapai!" };
    if (overallPercentage >= 75) return { color: "bg-green-500", text: "Hampir Tercapai" };
    if (overallPercentage >= 50) return { color: "bg-yellow-500", text: "Setengah Jalan" };
    if (overallPercentage >= 25) return { color: "bg-orange-500", text: "Perlu Percepatan" };
    return { color: "bg-red-500", text: "Baru Mulai" };
  };

  const status = getOverallStatus();

  return (
    <Card className="overflow-hidden">
      <div className={cn("h-1 transition-colors", status.color)} />
      <CardContent className="py-3 md:py-4 px-3 md:px-6">
        {/* Summary Header */}
        <div className="flex flex-col gap-3 md:gap-4">
          {/* Top row: Icon + Summary + Actions */}
          <div className="flex items-center gap-2 md:gap-3">
            <div className="p-1.5 md:p-2 rounded-lg bg-primary/10 shrink-0">
              <Target className="h-4 w-4 md:h-5 md:w-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 md:gap-2 flex-wrap">
                <p className="font-medium text-sm md:text-base">Target Aktif</p>
                <Badge variant="outline" className="text-[10px] md:text-xs">
                  {activeCount} target
                </Badge>
                {completedCount > 0 && (
                  <Badge variant="secondary" className="text-[10px] md:text-xs bg-green-100 text-green-700">
                    {completedCount} tercapai
                  </Badge>
                )}
              </div>
              <p className="text-xs md:text-sm text-muted-foreground">
                {formatNumber(totalAchieved)} / {formatNumber(totalTarget)} ton
              </p>
            </div>
            {/* Actions */}
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsExpanded(!isExpanded)}
                className="text-muted-foreground h-7 md:h-8 px-2 text-[10px] md:text-xs"
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5 mr-0.5" />
                    <span className="hidden md:inline">Sembunyikan</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5 mr-0.5" />
                    <span className="hidden md:inline">Detail</span>
                  </>
                )}
              </Button>
              {!isPublic && (
                <Link to="/tools/operation-log/targets">
                  <Badge variant="secondary" className="cursor-pointer hover:bg-accent text-[10px] md:text-xs">
                    Kelola <ArrowRight className="h-2.5 w-2.5 md:h-3 md:w-3 ml-0.5" />
                  </Badge>
                </Link>
              )}
            </div>
          </div>

          {/* Progress bar */}
          <div>
            <div className="flex items-center justify-between text-xs md:text-sm mb-1">
              <span className="text-muted-foreground">Progress</span>
              <span className="font-medium">{overallPercentage.toFixed(1)}%</span>
            </div>
            <BatteryProgress
              percentage={overallPercentage}
              size="md"
              showPercentage={false}
              isCharging={activeCount > 0 && overallPercentage < 100}
              className="w-full"
            />
          </div>
        </div>

        {/* Expanded: Individual Targets */}
        {isExpanded && (
          <div className="mt-4 pt-4 border-t space-y-2">
            {targets.map((item) => (
              <TargetListItem
                key={item.target.id}
                target={item.target}
                currentAchieved={item.achieved}
                currentDate={currentDate}
                compact={true}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
