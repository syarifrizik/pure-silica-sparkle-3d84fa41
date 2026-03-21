import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  Target, 
  TrendingUp, 
  TrendingDown,
  CheckCircle2,
  AlertTriangle,
  ArrowRight
} from "lucide-react";
import { Link } from "react-router-dom";
import { ProductionTarget, calculateTargetProgress } from "@/hooks/useProductionTargets";

interface ProgressCardProps {
  target: ProductionTarget | null;
  monthlyTotal: number;
  currentDate: Date;
}

export function ProgressCard({ target, monthlyTotal, currentDate }: ProgressCardProps) {
  if (!target) {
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

  const progress = calculateTargetProgress(target, monthlyTotal, currentDate);
  const formatNumber = (num: number) => num.toLocaleString("id-ID", { maximumFractionDigits: 0 });

  const periodLabels: Record<string, string> = {
    daily: "Harian",
    monthly: "Bulanan",
    yearly: "Tahunan",
  };

  const getStatusColor = () => {
    if (progress.percentage >= 100) return "bg-green-500";
    if (progress.onTrack) return "bg-blue-500";
    return "bg-amber-500";
  };

  const getStatusTextColor = () => {
    if (progress.percentage >= 100) return "text-green-600";
    if (progress.onTrack) return "text-blue-600";
    return "text-amber-600";
  };

  const getStatusIcon = () => {
    if (progress.percentage >= 100) return <CheckCircle2 className="h-4 w-4 text-green-600" />;
    if (progress.onTrack) return <TrendingUp className="h-4 w-4 text-blue-600" />;
    return <AlertTriangle className="h-4 w-4 text-amber-600" />;
  };

  const getStatusText = () => {
    if (progress.percentage >= 100) return "Tercapai!";
    if (progress.onTrack) return "On Track";
    return "Perlu Percepatan";
  };

  return (
    <Card className="overflow-hidden">
      <div className={`h-1 ${getStatusColor()}`} />
      <CardContent className="py-4">
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          {/* Left: Target Info */}
          <div className="flex items-center gap-3 flex-1">
            <div className="p-2 rounded-lg bg-primary/10">
              <Target className="h-5 w-5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="font-medium">Target {periodLabels[target.period_type]}</p>
                <Badge variant="outline" className="text-xs">
                  {target.target_name || `${periodLabels[target.period_type]}`}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {formatNumber(progress.actual)} / {formatNumber(progress.totalTarget)} ton
              </p>
            </div>
          </div>

          {/* Middle: Progress Bar */}
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Progress</span>
              <span className="font-medium">{progress.percentage.toFixed(1)}%</span>
            </div>
            <Progress value={Math.min(progress.percentage, 100)} className="h-2" />
          </div>

          {/* Right: Status & Actions */}
          <div className="flex items-center gap-4">
            <div className="text-center">
              <div className="flex items-center gap-1.5">
                {getStatusIcon()}
                <span className={`text-sm font-medium ${getStatusTextColor()}`}>
                  {getStatusText()}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {progress.daysRemaining > 0 
                  ? `${progress.daysRemaining} hari tersisa`
                  : "Periode berakhir"
                }
              </p>
            </div>

            <div className="hidden md:block text-center border-l pl-4">
              <p className="text-xs text-muted-foreground">Butuh/hari</p>
              <p className="font-semibold">
                {formatNumber(progress.dailyNeeded)}
                <span className="text-xs font-normal text-muted-foreground ml-1">ton</span>
              </p>
            </div>

            <Link to="/tools/operation-log/targets" className="hidden md:block">
              <Badge variant="secondary" className="cursor-pointer hover:bg-accent">
                Detail <ArrowRight className="h-3 w-3 ml-1" />
              </Badge>
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}