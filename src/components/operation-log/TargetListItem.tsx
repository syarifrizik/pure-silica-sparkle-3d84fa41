import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { BatteryProgress } from "./BatteryProgress";
import { ProductionTarget, calculateTargetProgress } from "@/hooks/useProductionTargets";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { CheckCircle2, Clock, Pause, Target, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface TargetListItemProps {
  target: ProductionTarget;
  currentAchieved: number;
  currentDate: Date;
  isSelectable?: boolean;
  isSelected?: boolean;
  onSelect?: (targetId: string, selected: boolean) => void;
  compact?: boolean;
}

const PERIOD_LABELS: Record<string, string> = {
  daily: "Harian",
  monthly: "Bulanan",
  yearly: "Tahunan",
};

export function TargetListItem({
  target,
  currentAchieved,
  currentDate,
  isSelectable = false,
  isSelected = false,
  onSelect,
  compact = false,
}: TargetListItemProps) {
  const progress = calculateTargetProgress(target, currentAchieved, currentDate);
  const formatNumber = (num: number) => num.toLocaleString("id-ID", { maximumFractionDigits: 0 });

  // Determine status
  const getStatus = () => {
    if (target.completion_reason === "achieved" || progress.percentage >= 100) {
      return { label: "Tercapai", icon: CheckCircle2, color: "text-green-600", bgColor: "bg-green-100" };
    }
    if (target.completion_reason === "expired") {
      return { label: "Expired", icon: XCircle, color: "text-red-600", bgColor: "bg-red-100" };
    }
    if (!target.is_active) {
      return { label: "Nonaktif", icon: Pause, color: "text-muted-foreground", bgColor: "bg-muted" };
    }
    return { label: "Aktif", icon: Target, color: "text-primary", bgColor: "bg-primary/10" };
  };

  const status = getStatus();
  const StatusIcon = status.icon;

  if (compact) {
    return (
      <div className={cn(
        "flex items-center gap-3 p-2 rounded-lg transition-colors",
        isSelectable && "hover:bg-muted/50 cursor-pointer",
        isSelected && "bg-primary/5 border border-primary/20"
      )}>
        {isSelectable && (
          <Checkbox
            checked={isSelected}
            onCheckedChange={(checked) => onSelect?.(target.id, !!checked)}
          />
        )}
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm truncate">
              {target.target_name || `Target ${PERIOD_LABELS[target.period_type]}`}
            </span>
            <Badge variant="outline" className="text-xs shrink-0">
              {formatNumber(target.target_value)} ton
            </Badge>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <BatteryProgress
              percentage={progress.percentage}
              size="sm"
              showPercentage={true}
              isCharging={target.is_active && progress.percentage < 100}
            />
            <span className="text-xs text-muted-foreground">
              {formatNumber(currentAchieved)} / {formatNumber(target.target_value)}
            </span>
          </div>
        </div>

        <Badge variant="outline" className={cn("text-xs", status.color, status.bgColor)}>
          <StatusIcon className="h-3 w-3 mr-1" />
          {status.label}
        </Badge>
      </div>
    );
  }

  return (
    <div className={cn(
      "flex items-center gap-4 p-3 rounded-lg border transition-colors",
      isSelectable && "hover:bg-muted/50 cursor-pointer",
      isSelected && "bg-primary/5 border-primary/30",
      !target.is_active && "opacity-60"
    )}>
      {isSelectable && (
        <Checkbox
          checked={isSelected}
          onCheckedChange={(checked) => onSelect?.(target.id, !!checked)}
          className="shrink-0"
        />
      )}
      
      {/* Target Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <StatusIcon className={cn("h-4 w-4", status.color)} />
          <span className="font-medium truncate">
            {target.target_name || `Target ${PERIOD_LABELS[target.period_type]}`}
          </span>
          <Badge variant="outline" className="text-xs">
            {PERIOD_LABELS[target.period_type]}
          </Badge>
        </div>
        
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <span>Target: {formatNumber(target.target_value)} ton</span>
          <span>•</span>
          <span>Tercapai: {formatNumber(currentAchieved)} ton</span>
          {target.end_date && (
            <>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {progress.daysRemaining > 0 
                  ? `${progress.daysRemaining} hari lagi`
                  : "Berakhir"
                }
              </span>
            </>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-32 shrink-0">
        <BatteryProgress
          percentage={progress.percentage}
          size="md"
          showPercentage={true}
          showIcon={true}
          isCharging={target.is_active && progress.percentage < 100}
          label={`${formatNumber(currentAchieved)} / ${formatNumber(target.target_value)} ton`}
        />
      </div>

      {/* Status Badge */}
      <Badge variant="outline" className={cn("shrink-0", status.color, status.bgColor)}>
        {status.label}
      </Badge>
    </div>
  );
}
