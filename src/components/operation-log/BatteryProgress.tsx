import { cn } from "@/lib/utils";
import { Battery, BatteryCharging, BatteryFull, BatteryLow, BatteryMedium, BatteryWarning, Zap } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface BatteryProgressProps {
  percentage: number;
  size?: "sm" | "md" | "lg";
  showPercentage?: boolean;
  showIcon?: boolean;
  isCharging?: boolean;
  className?: string;
  label?: string;
}

export function BatteryProgress({
  percentage,
  size = "md",
  showPercentage = true,
  showIcon = false,
  isCharging = false,
  className,
  label,
}: BatteryProgressProps) {
  const clampedPercentage = Math.min(Math.max(percentage, 0), 100);
  
  // Determine color based on percentage
  const getColor = () => {
    if (clampedPercentage >= 100) return "bg-green-500";
    if (clampedPercentage >= 75) return "bg-green-500";
    if (clampedPercentage >= 50) return "bg-yellow-500";
    if (clampedPercentage >= 25) return "bg-orange-500";
    return "bg-red-500";
  };

  const getBgColor = () => {
    if (clampedPercentage >= 100) return "bg-green-500/20";
    if (clampedPercentage >= 75) return "bg-green-500/20";
    if (clampedPercentage >= 50) return "bg-yellow-500/20";
    if (clampedPercentage >= 25) return "bg-orange-500/20";
    return "bg-red-500/20";
  };

  const getTextColor = () => {
    if (clampedPercentage >= 100) return "text-green-600";
    if (clampedPercentage >= 75) return "text-green-600";
    if (clampedPercentage >= 50) return "text-yellow-600";
    if (clampedPercentage >= 25) return "text-orange-600";
    return "text-red-600";
  };

  const getIcon = () => {
    if (isCharging) return <BatteryCharging className={iconSize} />;
    if (clampedPercentage >= 100) return <BatteryFull className={iconSize} />;
    if (clampedPercentage >= 75) return <BatteryMedium className={iconSize} />;
    if (clampedPercentage >= 25) return <BatteryLow className={iconSize} />;
    return <BatteryWarning className={iconSize} />;
  };

  // Size configurations
  const sizeConfig = {
    sm: { height: "h-3", width: "w-16", iconSize: "h-3 w-3", text: "text-xs" },
    md: { height: "h-4", width: "w-24", iconSize: "h-4 w-4", text: "text-sm" },
    lg: { height: "h-6", width: "w-32", iconSize: "h-5 w-5", text: "text-base" },
  };

  const { height, width, iconSize, text } = sizeConfig[size];

  const content = (
    <div className={cn("flex items-center gap-2", className)}>
      {showIcon && (
        <span className={getTextColor()}>
          {getIcon()}
        </span>
      )}
      
      {/* Battery bar */}
      <div className={cn("relative rounded-full overflow-hidden", height, width, getBgColor())}>
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full transition-all duration-500",
            getColor(),
            isCharging && "animate-pulse"
          )}
          style={{ width: `${clampedPercentage}%` }}
        />
        
        {/* Charging indicator */}
        {isCharging && clampedPercentage < 100 && (
          <Zap className="absolute inset-0 m-auto h-3 w-3 text-white drop-shadow-sm" />
        )}
      </div>
      
      {showPercentage && (
        <span className={cn("font-medium tabular-nums", text, getTextColor())}>
          {clampedPercentage.toFixed(0)}%
        </span>
      )}
    </div>
  );

  if (label) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            {content}
          </TooltipTrigger>
          <TooltipContent>
            <p>{label}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return content;
}
