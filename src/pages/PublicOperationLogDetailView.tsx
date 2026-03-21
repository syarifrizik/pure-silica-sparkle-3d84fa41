import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { FadeIn } from "@/components/animations";
import { WeatherTimeline, parseWeatherString, WEATHER_CONFIG } from "@/components/operation-log/WeatherTimeline";
import { OperationLogCharts } from "@/components/operation-log/OperationLogCharts";
import { useOperationLog } from "@/hooks/useOperationLogs";
import { WEATHER_OPTIONS, STATUS_OPTIONS, SHIFT_OPTIONS } from "@/types/operationLog";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { useMemo } from "react";
import {
  ArrowLeft, Loader2, Sun, Moon, Factory, Fuel, MapPin, Wrench,
  Pickaxe, Droplets, Ship, Package, FileText, BarChart3, CloudSun, Eye,
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function PublicOperationLogDetailView() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { data: log, isLoading } = useOperationLog(id || "");

  const weatherEntries = useMemo(() => {
    if (!log?.shift) return [];
    if (log?.notes) {
      const match = log.notes.match(/\[Weather Timeline: ([^\]]+)\]/);
      if (match && match[1]) {
        return parseWeatherString(match[1], log.shift as "pagi" | "malam");
      }
    }
    if (log?.weather) {
      return parseWeatherString(log.weather, log.shift as "pagi" | "malam");
    }
    return [];
  }, [log?.weather, log?.notes, log?.shift]);

  const hasWeatherTimeline = useMemo(() => {
    if (weatherEntries.length > 1) return true;
    if (weatherEntries.length === 1) {
      return log?.notes?.includes('[Weather Timeline:') || false;
    }
    return false;
  }, [weatherEntries, log?.notes]);

  const getWeatherLabel = (weather: string | null) =>
    WEATHER_OPTIONS.find((w) => w.value === weather)?.label || weather || "-";

  const getStatusBadge = (status: string) => {
    const opt = STATUS_OPTIONS.find((s) => s.value === status);
    const colorMap: Record<string, string> = {
      operasi: "bg-green-500/10 text-green-600 border-green-500/20",
      standby: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
      breakdown: "bg-red-500/10 text-red-600 border-red-500/20",
      maintenance: "bg-blue-500/10 text-blue-600 border-blue-500/20",
      "-": "bg-gray-400/10 text-gray-500 border-gray-400/20",
    };
    return <Badge variant="outline" className={colorMap[status] || ""}>{opt?.label || status}</Badge>;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!log) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Laporan tidak ditemukan</h1>
          <Button onClick={() => navigate("/reports/operation-log")}>Kembali</Button>
        </div>
      </div>
    );
  }

  const miningVolume = log.mining_volume || 0;
  const achievement = log.production_target ? (miningVolume / log.production_target) * 100 : 0;
  const totalHM = (log.equipment_logs || []).reduce((sum, eq) => sum + ((eq.hm_end || 0) - (eq.hm_start || 0)), 0);
  const totalFuelUsed = (log.equipment_logs || []).reduce((sum, eq) => sum + (eq.fuel_filled || 0), 0);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 max-w-4xl">
        <FadeIn>
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" onClick={() => navigate("/reports/operation-log")}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div>
                <h1 className="text-2xl md:text-3xl font-display font-bold">
                  {log.report_title || format(new Date(log.date), "dd MMMM yyyy", { locale: idLocale })}
                </h1>
                <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
                  {log.report_title && (
                    <>
                      <span>{format(new Date(log.date), "dd MMMM yyyy", { locale: idLocale })}</span>
                      <span>•</span>
                    </>
                  )}
                  <Badge variant="outline" className="gap-1">
                    {log.shift === "pagi" ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
                    Shift {SHIFT_OPTIONS.find((s) => s.value === log.shift)?.label.split(" ")[0]}
                  </Badge>
                  <span>•</span>
                  <span>{getWeatherLabel(log.weather)}</span>
                </div>
              </div>
            </div>
            <Badge variant="secondary" className="self-start md:self-center">
              <Eye className="h-3 w-3 mr-1" /> Public View
            </Badge>
          </div>

          {/* Production Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <Card className="glass"><CardContent className="pt-4"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/30"><Pickaxe className="h-5 w-5 text-amber-600" /></div><div><p className="text-xs text-muted-foreground">Mining</p><p className="text-lg font-bold">{(log.mining_volume || 0).toLocaleString()} ton</p></div></div></CardContent></Card>
            <Card className="glass"><CardContent className="pt-4"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30"><Droplets className="h-5 w-5 text-blue-600" /></div><div><p className="text-xs text-muted-foreground">Washing</p><p className="text-lg font-bold">{(log.washing_volume || 0).toLocaleString()} ton</p></div></div></CardContent></Card>
            <Card className="glass"><CardContent className="pt-4"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-cyan-100 dark:bg-cyan-900/30"><Ship className="h-5 w-5 text-cyan-600" /></div><div><p className="text-xs text-muted-foreground">Barging</p><p className="text-lg font-bold">{(log.barging_volume || 0).toLocaleString()} ton</p></div></div></CardContent></Card>
            <Card className="glass"><CardContent className="pt-4"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/30"><Package className="h-5 w-5 text-orange-600" /></div><div><p className="text-xs text-muted-foreground">Stock Ore</p><p className="text-lg font-bold">{(log.stock_ore || 0).toLocaleString()} ton</p></div></div></CardContent></Card>
          </div>

          {/* Operation Hours & Achievement Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <Card className="glass"><CardContent className="pt-4"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><Wrench className="h-5 w-5 text-green-600" /></div><div><p className="text-xs text-muted-foreground">Total Jam Operasi</p><p className="text-lg font-bold">{totalHM.toLocaleString(undefined, { maximumFractionDigits: 1 })} jam</p></div></div></CardContent></Card>
            <Card className="glass"><CardContent className="pt-4"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-900/30"><Factory className="h-5 w-5 text-slate-600" /></div><div><p className="text-xs text-muted-foreground">Target</p><p className="text-lg font-bold">{(log.production_target || 0).toLocaleString()} ton</p></div></div></CardContent></Card>
            <Card className="glass"><CardContent className="pt-4"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30"><Fuel className="h-5 w-5 text-purple-600" /></div><div><p className="text-xs text-muted-foreground">BBM Terisi (Unit)</p><p className="text-lg font-bold">{totalFuelUsed.toLocaleString()} L</p></div></div></CardContent></Card>
            <Card className="glass"><CardContent className="pt-4"><div className="flex items-center justify-between"><div><p className="text-xs text-muted-foreground">Pencapaian Mining</p><p className={`text-2xl font-bold ${achievement >= 100 ? "text-green-600" : achievement >= 80 ? "text-amber-600" : "text-red-600"}`}>{achievement.toFixed(1)}%</p></div></div></CardContent></Card>
          </div>

          {/* Location & Notes */}
          {(log.pit_location || log.notes || log.auto_notes) && (
            <Card className="glass mb-6">
              <CardContent className="pt-4 space-y-3">
                {log.pit_location && (
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">Lokasi:</span>
                    <span>{log.pit_location}</span>
                  </div>
                )}
                {log.auto_notes && (
                  <div>
                    <p className="text-sm font-medium mb-1 flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" /> Catatan Sistem:
                    </p>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap bg-primary/5 p-3 rounded-lg">{log.auto_notes}</p>
                  </div>
                )}
                {log.notes && (
                  <div>
                     <p className="text-sm font-medium mb-1">Catatan / Kendala:</p>
                     <p className="text-sm text-muted-foreground whitespace-pre-wrap">{log.notes?.replace(/\s*\[Weather Timeline:[^\]]*\]/g, '').trim()}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Weather Timeline */}
          {hasWeatherTimeline && (
            <Card className="glass mb-6">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <CloudSun className="h-5 w-5 text-primary" /> Detail Cuaca Shift
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{log.shift === "pagi" ? "06:00" : "18:00"}</span>
                      <span>{log.shift === "pagi" ? "12:00" : "00:00"}</span>
                      <span>{log.shift === "pagi" ? "18:00" : "06:00"}</span>
                    </div>
                    <div className="relative h-8 bg-muted rounded-lg overflow-hidden border">
                      {weatherEntries.map((entry) => {
                        const config = WEATHER_CONFIG[entry.weather];
                        const Icon = config.icon;
                        const shiftStart = log.shift === "pagi" ? 6 * 60 : 18 * 60;
                        const totalShiftMinutes = 12 * 60;
                        const [startH, startM] = entry.start_time.split(":").map(Number);
                        const [endH, endM] = entry.end_time.split(":").map(Number);
                        let startMinutes = startH * 60 + startM;
                        let endMinutes = endH * 60 + endM;
                        if (log.shift === "malam") {
                          if (startMinutes < 18 * 60) startMinutes += 24 * 60;
                          if (endMinutes < 18 * 60) endMinutes += 24 * 60;
                        }
                        const left = Math.max(0, (startMinutes - shiftStart) / totalShiftMinutes * 100);
                        const width = Math.min(100 - left, (endMinutes - startMinutes) / totalShiftMinutes * 100);
                        return (
                          <div key={entry.id} className={cn("absolute top-0 h-full flex items-center justify-center", config.barColor)} style={{ left: `${left}%`, width: `${width}%` }} title={`${config.label}: ${entry.start_time} - ${entry.end_time}`}>
                            {width > 8 && <Icon className="h-4 w-4 text-white drop-shadow-sm" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {weatherEntries.map((entry) => {
                      const config = WEATHER_CONFIG[entry.weather];
                      const Icon = config.icon;
                      const [startH, startM] = entry.start_time.split(":").map(Number);
                      const [endH, endM] = entry.end_time.split(":").map(Number);
                      let duration = (endH * 60 + endM - startH * 60 - startM) / 60;
                      if (duration < 0) duration += 24;
                      return (
                        <div key={entry.id} className={cn("flex items-center gap-2 p-2 rounded-lg", config.gradient)}>
                          <Icon className={cn("h-5 w-5", config.color)} />
                          <div className="flex-1">
                            <p className="text-sm font-medium">{config.label}</p>
                            <p className="text-xs text-muted-foreground">{entry.start_time} - {entry.end_time} ({duration.toFixed(1)}j)</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Charts */}
          <Card className="glass mb-6">
            <CardHeader><CardTitle className="flex items-center gap-2"><BarChart3 className="h-5 w-5 text-primary" /> Grafik Visual</CardTitle></CardHeader>
            <CardContent><OperationLogCharts logs={[log]} viewType="daily" isPublicView={true} /></CardContent>
          </Card>

          {/* Equipment */}
          <Card className="glass">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center gap-2"><Wrench className="h-5 w-5 text-primary" /> Data Unit Operasi</div>
                <Badge variant="outline">{log.equipment_logs?.length || 0} unit</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {log.equipment_logs && log.equipment_logs.length > 0 ? (
                <>
                  <div className="grid grid-cols-2 gap-4 mb-4 p-3 bg-muted/50 rounded-lg">
                    <div><p className="text-xs text-muted-foreground">Total Jam Operasi</p><p className="text-lg font-bold">{totalHM.toFixed(2)} jam</p></div>
                    <div><p className="text-xs text-muted-foreground">Total Pengisian BBM</p><p className="text-lg font-bold">{totalFuelUsed.toLocaleString()} L</p></div>
                  </div>
                  <Separator className="mb-4" />
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Unit Operasi</TableHead>
                          <TableHead>Kode</TableHead>
                          <TableHead className="text-right">HM Awal</TableHead>
                          <TableHead className="text-right">HM Akhir</TableHead>
                          <TableHead className="text-right">HM Total</TableHead>
                          <TableHead className="text-right">BBM (L)</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Operator</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {log.equipment_logs.map((eq) => (
                          <TableRow key={eq.id}>
                            <TableCell className="font-medium">{eq.equipment_name}</TableCell>
                            <TableCell>{eq.equipment_code || "-"}</TableCell>
                            <TableCell className="text-right font-mono">{eq.hm_start || 0}</TableCell>
                            <TableCell className="text-right font-mono">{eq.hm_end || 0}</TableCell>
                            <TableCell className="text-right font-mono font-bold">{((eq.hm_end || 0) - (eq.hm_start || 0)).toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono">{eq.fuel_filled || 0}</TableCell>
                            <TableCell>{getStatusBadge(eq.status)}</TableCell>
                            <TableCell>{eq.operator_name || "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              ) : (
                <div className="text-center py-8 text-muted-foreground">Tidak ada data unit operasi untuk laporan ini</div>
              )}
            </CardContent>
          </Card>
        </FadeIn>
      </div>
    </div>
  );
}