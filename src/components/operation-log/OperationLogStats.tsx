import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { OperationLog, EquipmentLog, isProductionEquipment } from "@/types/operationLog";
import { TrendingUp, Fuel, Clock, Target, Pickaxe, Droplets, Ship, Package, Wrench } from "lucide-react";

interface OperationLogStatsProps {
  logs: (OperationLog & { equipment_logs: EquipmentLog[] })[];
}

export function OperationLogStats({ logs }: OperationLogStatsProps) {
  const totalMining = logs.reduce((sum, log) => sum + (log.mining_volume || 0), 0);
  const totalWashing = logs.reduce((sum, log) => sum + (log.washing_volume || 0), 0);
  const totalBarging = logs.reduce((sum, log) => sum + (log.barging_volume || 0), 0);
  const totalTarget = logs.reduce((sum, log) => sum + (log.production_target || 0), 0);
  
  // Resolve stock_ore chain: sort ascending, propagate last valid value forward
  const shiftRank = (s?: string) => s === 'malam' ? 1 : 0;
  const resolvedLogs = [...logs]
    .sort((a, b) => a.date === b.date ? shiftRank(a.shift) - shiftRank(b.shift) : a.date.localeCompare(b.date))
    .reduce((acc, log) => {
      const prevStock = acc.length > 0 ? acc[acc.length - 1].resolved : 0;
      const resolved = (log.stock_ore != null && log.stock_ore !== 0) ? log.stock_ore : prevStock;
      acc.push({ ...log, resolved });
      return acc;
    }, [] as (typeof logs[0] & { resolved: number })[]);
  const latestStockOre = resolvedLogs.length > 0 ? resolvedLogs[resolvedLogs.length - 1].resolved : 0;

  const allEquipmentLogs = logs.flatMap((log) => log.equipment_logs || []);
  const totalHM = allEquipmentLogs.reduce(
    (sum, eq) => {
      if (eq.hm_pending) return sum;
      const hmStart = eq.hm_start || 0;
      const hmEnd = eq.hm_end || 0;
      if ((hmStart > 0 && hmEnd === 0) || (hmEnd > 0 && hmStart === 0)) return sum;
      const delta = hmEnd - hmStart;
      return sum + Math.max(0, delta);
    },
    0
  );
  const totalFuelUsed = allEquipmentLogs.reduce((sum, eq) => sum + (eq.fuel_filled || 0), 0);
  const productionEquipment = allEquipmentLogs.filter(eq => eq.is_production === true);
  const totalFuelAlat = productionEquipment.reduce((sum, eq) => sum + (eq.fuel_filled || 0), 0);

  const achievementPercent = totalTarget > 0 ? (totalMining / totalTarget) * 100 : 0;

  // Helper to format large numbers compactly
  const fmt = (v: number) => v.toLocaleString();

  const stats = [
    { title: "Mining", value: `${fmt(totalMining)} ton`, icon: Pickaxe, color: "text-amber-600", bgColor: "bg-amber-100 dark:bg-amber-900/30" },
    { title: "Washing", value: `${fmt(totalWashing)} ton`, icon: Droplets, color: "text-blue-600", bgColor: "bg-blue-100 dark:bg-blue-900/30" },
    { title: "Barging", value: `${fmt(totalBarging)} ton`, icon: Ship, color: "text-cyan-600", bgColor: "bg-cyan-100 dark:bg-cyan-900/30" },
    { title: "Stock Ore", value: `${fmt(latestStockOre)} ton`, icon: Package, color: "text-orange-600", bgColor: "bg-orange-100 dark:bg-orange-900/30" },
  ];

  const secondaryStats = [
    { title: "Target", value: `${fmt(totalTarget)} ton`, icon: Target, color: "text-slate-600", bgColor: "bg-slate-100 dark:bg-slate-900/30" },
    { title: "Pengisian BBM", value: `${fmt(totalFuelUsed)} L`, icon: Fuel, color: "text-red-600", bgColor: "bg-red-100 dark:bg-red-900/30" },
    { title: "BBM Produksi", value: `${fmt(totalFuelAlat)} L`, icon: Wrench, color: "text-emerald-600", bgColor: "bg-emerald-100 dark:bg-emerald-900/30" },
    { title: "Jam Operasi", value: `${totalHM.toFixed(1)} jam`, icon: Clock, color: "text-purple-600", bgColor: "bg-purple-100 dark:bg-purple-900/30" },
  ];

  return (
    <div className="space-y-3">
      {/* Primary Production Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4">
        {stats.map((stat) => (
          <Card key={stat.title} className="glass">
            <CardContent className="p-2.5 md:pt-4 md:p-4">
              <div className="flex items-center gap-2 md:gap-3">
                <div className={`p-1.5 md:p-2 rounded-lg ${stat.bgColor} shrink-0`}>
                  <stat.icon className={`h-3.5 w-3.5 md:h-5 md:w-5 ${stat.color}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] md:text-xs text-muted-foreground truncate">{stat.title}</p>
                  <p className="text-sm md:text-lg font-bold truncate">{stat.value}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4">
        {secondaryStats.map((stat) => (
          <Card key={stat.title} className="glass">
            <CardContent className="p-2.5 md:pt-4 md:p-4">
              <div className="flex items-center gap-2 md:gap-3">
                <div className={`p-1.5 md:p-2 rounded-lg ${stat.bgColor} shrink-0`}>
                  <stat.icon className={`h-3 w-3 md:h-4 md:w-4 ${stat.color}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] md:text-xs text-muted-foreground truncate">{stat.title}</p>
                  <p className="text-xs md:text-sm font-semibold truncate">{stat.value}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Achievement Progress */}
      <Card className="glass">
        <CardHeader className="pb-2 px-3 md:px-6 pt-3 md:pt-6">
          <CardTitle className="text-xs md:text-sm font-medium flex items-center gap-2">
            <TrendingUp className="h-3.5 w-3.5 md:h-4 md:w-4 text-primary" />
            Pencapaian Mining vs Target
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 md:px-6 pb-3 md:pb-6">
          <div className="flex items-center gap-3 md:gap-4">
            <Progress value={Math.min(achievementPercent, 100)} className="flex-1" />
            <span
              className={`text-sm md:text-lg font-bold whitespace-nowrap ${
                achievementPercent >= 100
                  ? "text-green-600"
                  : achievementPercent >= 80
                  ? "text-amber-600"
                  : "text-red-600"
              }`}
            >
              {achievementPercent.toFixed(1)}%
            </span>
          </div>
          {/* Stacked on mobile, inline on desktop */}
          <div className="flex flex-col md:flex-row md:justify-between gap-0.5 md:gap-0 text-[10px] md:text-xs text-muted-foreground mt-2">
            <span>Mining: {fmt(totalMining)} ton</span>
            <span>Target: {fmt(totalTarget)} ton</span>
            <span className={achievementPercent >= 100 ? "text-green-600" : "text-amber-600"}>
              Selisih: {fmt(totalMining - totalTarget)} ton
            </span>
          </div>
          <div className="text-[10px] md:text-xs text-muted-foreground mt-1">
            <span>Pengisian BBM: {fmt(totalFuelUsed)} L</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
