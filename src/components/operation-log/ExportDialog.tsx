import { useState, useEffect, useMemo } from "react";
import { format as formatDate, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { FileSpreadsheet, FileText, Download, Loader2, RotateCcw, Sparkles, Fuel, Gauge, Package, MessageCircle, Copy, Check } from "lucide-react";
import { OperationLog, EquipmentLog, isProductionEquipment } from "@/types/operationLog";
import { generateAutoRecommendations } from "@/utils/operationLogExport";
import { useToast } from "@/hooks/use-toast";

export interface ExportOptions {
  filename: string;
  format: "xlsx" | "pdf";
  includeTable: boolean;
  includeCharts: boolean;
  includeSummary: boolean;
  includeEquipment: boolean;
  includeWeather: boolean;
  includeRecommendations: boolean;
  /** Include Table 2: Unit Pendukung & lainnya (default: false) */
  includeTable2: boolean;
  /** Include data verification notes section (default: true) */
  includeDataNotes: boolean;
  /** Optional: allow user to override recommendation rows before export (PDF only) */
  recommendationsOverride?: string;
  periodType?: "daily" | "weekly" | "monthly" | "all" | "custom";
  /** Equipment data mode: 'summary' for aggregated view (1 page), 'detail' for per-shift view (many pages) */
  equipmentMode?: "summary" | "detail";
}

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (options: ExportOptions) => void;
  defaultFilename: string;
  periodLabel: string;
  periodType?: "daily" | "weekly" | "monthly" | "all";
  isExporting?: boolean;
  /** Operation logs data for generating auto recommendations preview */
  logs?: (OperationLog & { equipment_logs?: EquipmentLog[] })[];
  /** Total count of all logs (for showing warning on "all" export) */
  totalCount?: number;
}

export function ExportDialog({
  open,
  onOpenChange,
  onExport,
  defaultFilename,
  periodLabel,
  periodType = "daily",
  isExporting = false,
  logs = [],
  totalCount = 0,
}: ExportDialogProps) {
  const [filename, setFilename] = useState(defaultFilename);
  const [format, setFormat] = useState<"xlsx" | "pdf">("pdf");
  const [includeTable, setIncludeTable] = useState(true);
  const [includeCharts, setIncludeCharts] = useState(true);
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeEquipment, setIncludeEquipment] = useState(true);
  const [includeWeather, setIncludeWeather] = useState(true);
  const [includeRecommendations, setIncludeRecommendations] = useState(true);
  const [includeTable2, setIncludeTable2] = useState(false); // Default unchecked
  const [includeDataNotes, setIncludeDataNotes] = useState(false); // Default unchecked
  const [recommendationsOverride, setRecommendationsOverride] = useState<string>("");
  const [isCustomized, setIsCustomized] = useState(false);
  
  // Preset type for quick selection
  type ExportPreset = 'all' | 'production' | 'fuel' | 'hm_km';
  const [preset, setPreset] = useState<ExportPreset>('all');
  
  // WhatsApp message state
  const [waMessage, setWaMessage] = useState<string>("");
  const [isWaCustomized, setIsWaCustomized] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [waMessageMode, setWaMessageMode] = useState<'formal' | 'lengkap'>('formal');
  const { toast } = useToast();

  // Generate auto recommendations when logs change, passing periodType for context
  const autoRecommendations = useMemo(() => {
    if (logs.length === 0) return "";
    return generateAutoRecommendations(logs, periodType);
  }, [logs, periodType]);

  // Generate WhatsApp message based on logs data
  const generateWhatsAppMessage = useMemo(() => {
    if (logs.length === 0) return "";
    const isMultiShift = logs.length > 2;
    const isFormal = waMessageMode === 'formal';
    
    // Get current time for greeting
    const now = new Date();
    const hour = now.getHours();
    let greeting = 'Selamat Pagi';
    if (hour >= 5 && hour < 11) greeting = 'Selamat Pagi';
    else if (hour >= 11 && hour < 15) greeting = 'Selamat Siang';
    else if (hour >= 15 && hour < 18) greeting = 'Selamat Sore';
    else greeting = 'Selamat Malam';
    
    // Calculate date range
    const dates = logs.map(l => l.date).filter(Boolean).sort();
    if (dates.length === 0) return "";
    const startDate = dates[0];
    const endDate = dates[dates.length - 1];
    const totalShifts = logs.length;
    
    const fmtNum = (n: number) => n.toLocaleString('id-ID');
    const fmtDec = (n: number, d = 1) => n.toLocaleString('id-ID', { maximumFractionDigits: d });
    
    // Calculate totals
    let totalMining = 0, totalWashing = 0, totalBarging = 0, latestStock = 0;
    let totalHM = 0, totalFuel = 0;
    const allProductionUnits = new Set<string>();
    const operasiUnits = new Set<string>();
    const bargingDays = new Set<string>();
    let hujanCount = 0, cerahCount = 0;
    let totalRainfallMm = 0;
    
    // Pit breakdown aggregation
    const aggregatePitBreakdown = (field: 'mining_pit_breakdown' | 'washing_pit_breakdown' | 'barging_pit_breakdown') => {
      const locationTotals = new Map<string, number>();
      logs.forEach(log => {
        const breakdown = (log as any)[field] as Array<{pitName: string, volume: number}> | null;
        if (!breakdown) return;
        breakdown.forEach(p => {
          const vol = Number(p.volume) || 0;
          if (p.pitName?.trim() && !/^Pit\s*\d+$/i.test(p.pitName.trim()) && vol > 0) {
            locationTotals.set(p.pitName.trim(), (locationTotals.get(p.pitName.trim()) || 0) + vol);
          }
        });
      });
      return locationTotals;
    };

    // Format pit breakdown: always inline in parentheses
    const formatPitSuffix = (total: number, pits: Map<string, number>) => {
      if (pits.size === 0) return '';
      if (pits.size === 1) {
        const [name, vol] = Array.from(pits.entries())[0];
        return Math.abs(vol - total) < 0.01 ? ` (${name})` : ` (${name}: ${fmtNum(vol)} ton)`;
      }
      // Check if pit totals match the main total
      const pitTotal = Array.from(pits.values()).reduce((s, v) => s + v, 0);
      const prefix = Math.abs(pitTotal - total) > 0.5 ? 'termasuk ' : '';
      return ` (${prefix}${Array.from(pits.entries()).map(([n, v]) => `${n}: ${fmtNum(v)} ton`).join(', ')})`;
    };

    // Helper: clean user notes (remove [Weather Timeline: ...] tags and visible "Weather timeline:" lines)
    const cleanUserNotes = (notes: string | null): string => {
      if (!notes) return '';
      return notes
        .replace(/\[Weather Timeline:\s*[^\]]*\]/g, '')
        .replace(/^Weather timeline:.*$/gm, '')
        .replace(/\n{2,}/g, '\n')
        .trim();
    };

    // Helper: format notes with bullet points for each line (no double-adding)
    const formatNotesWithBullets = (notes: string): string => {
      const lines = notes.split('\n').map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length <= 1) return notes;
      return '\n' + lines.map(l => {
        // Already has a bullet prefix — leave as-is
        if (/^[-•]/.test(l)) return l;
        return `- ${l}`;
      }).join('\n');
    };
    
    // Per-shift weather tracking for daily reports
    const shiftWeatherMap: Record<string, { hasRain: boolean; rainfall: number }> = {};
    
    logs.forEach(log => {
      totalMining += log.mining_volume || 0;
      totalWashing += log.washing_volume || 0;
      totalBarging += log.barging_volume || 0;
      if (log.stock_ore && latestStock === 0) latestStock = log.stock_ore;
      if (log.barging_volume && log.barging_volume > 0) bargingDays.add(log.date);
      
      // Weather - parse from [Weather Timeline: ...] in notes first, fallback to weather column
      let shiftHasRain = false;
      let shiftRainfall = 0;
      const timelineMatch = log.notes?.match(/\[Weather Timeline:\s*([^\]]+)\]/);
      if (timelineMatch) {
        const segments = timelineMatch[1].split(',');
        segments.forEach(seg => {
          const trimmed = seg.trim();
          if (trimmed.startsWith('hujan')) {
            shiftHasRain = true;
            const parts = trimmed.split(':');
            if (parts.length >= 5) {
              shiftRainfall += Number(parts[4]) || 0;
            }
          }
        });
      } else if (log.weather) {
        if (log.weather.includes('hujan')) shiftHasRain = true;
      }
      if (shiftHasRain) {
        hujanCount++;
        totalRainfallMm += shiftRainfall;
      } else if (timelineMatch || log.weather) {
        cerahCount++;
      }
      
      // Track per-shift weather for daily
      const shiftLabel = log.shift === 'pagi' ? 'Pagi' : 'Malam';
      shiftWeatherMap[shiftLabel] = { hasRain: shiftHasRain, rainfall: shiftRainfall };
      
      // Equipment
      if (log.equipment_logs) {
        log.equipment_logs.forEach(eq => {
          if (isProductionEquipment(eq)) {
            const key = eq.equipment_code || eq.equipment_name;
            allProductionUnits.add(key);
            if (eq.status === 'operasi') operasiUnits.add(key);
          }
          if (eq.hm_start && eq.hm_end && eq.hm_end > eq.hm_start) totalHM += (eq.hm_end - eq.hm_start);
          if (eq.fuel_filled) totalFuel += eq.fuel_filled;
        });
      }
    });
    
    const totalUnits = allProductionUnits.size;
    const operasiCount = operasiUnits.size;
    const isDaily = totalShifts <= 2;
    
    // --- BUILD MESSAGE ---
    let message = `Assalamualaikum, ${greeting}.\n\nBerikut terlampir Laporan Operasional:`;
    
    if (isDaily) {
      message += `\nTanggal: ${formatDate(parseISO(startDate), 'EEEE, dd MMMM yyyy', { locale: idLocale })}`;
      if (logs.length === 1 && logs[0].shift) {
        message += `\nShift: ${logs[0].shift === 'pagi' ? 'Pagi' : 'Malam'}`;
      }
    } else {
      message += `\nPeriode: ${formatDate(parseISO(startDate), 'dd MMM yyyy', { locale: idLocale })} - ${formatDate(parseISO(endDate), 'dd MMM yyyy', { locale: idLocale })}`;
    }
    
    // Data Produksi
    const hasProduction = totalMining > 0 || totalWashing > 0 || totalBarging > 0 || latestStock > 0;
    if (hasProduction) {
      message += `\n\nData Produksi:`;
      // Always show all production fields when hasProduction, use "-" for zero values
      const miningPits = aggregatePitBreakdown('mining_pit_breakdown');
      const pitSuffixMining = formatPitSuffix(totalMining, miningPits);
      message += `\n- Mining: ${totalMining > 0 ? fmtNum(totalMining) + ' ton' + pitSuffixMining : '-'}`;
      
      const washingPits = aggregatePitBreakdown('washing_pit_breakdown');
      const pitSuffixWashing = formatPitSuffix(totalWashing, washingPits);
      message += `\n- Washing: ${totalWashing > 0 ? fmtNum(totalWashing) + ' ton' + pitSuffixWashing : '-'}`;
      
      // Barging: formal mode hides LOT details for multi-shift
      const bargingPits = aggregatePitBreakdown('barging_pit_breakdown');
      const pitSuffixBarging = (isFormal && isMultiShift) ? '' : formatPitSuffix(totalBarging, bargingPits);
      message += `\n- Barging: ${totalBarging > 0 ? fmtNum(totalBarging) + ' ton' + pitSuffixBarging : '-'}`;
      
      if (latestStock > 0) {
        // Stock Ore - never show parenthetical details (both modes)
        message += `\n- Stock Ore: ${fmtNum(latestStock)} ton`;
      }
    }
    
    // Ringkasan Periode (only for multi-shift)
    if (!isDaily && totalShifts > 2) {
      message += `\n\nRingkasan Periode (${totalShifts} shift):`;
      if (totalMining > 0) message += `\n- Rata-rata Mining: ${fmtDec(totalMining / totalShifts)} ton/shift`;
      if (totalWashing > 0) message += `\n- Rata-rata Washing: ${fmtDec(totalWashing / totalShifts)} ton/shift`;
      if (totalBarging > 0) {
        const uniqueDays = new Set(logs.map(l => l.date));
        const totalDays = uniqueDays.size;
        message += `\n- Frekuensi Barging: ${bargingDays.size}/${totalDays} hari (${Math.round(bargingDays.size / totalDays * 100)}%) ada pengiriman`;
      }
    }
    
    // Data Unit
    if (totalUnits > 0) {
      message += `\n\nData Unit:`;
      if (isDaily) {
        message += `\n- Total Unit Operasi: ${operasiCount} dari ${totalUnits} unit`;
      } else {
        message += `\n- Total Unit Operasi: ${operasiCount} dari ${totalUnits} unit (${Math.round(operasiCount / totalUnits * 100)}%)`;
      }
      if (totalHM > 0) message += `\n- Total Jam Operasi: ${fmtDec(totalHM)} jam`;
      if (totalFuel > 0) message += `\n- Total BBM Terisi: ${fmtNum(totalFuel)} liter`;
      if (!isDaily && totalFuel > 0) {
        const totalProd = totalMining + totalWashing;
        if (totalProd > 0) message += `\n- Efisiensi BBM: ${fmtDec(totalFuel / totalProd, 2)} L/ton`;
        if (totalHM > 0) message += `\n- Rata-rata Jam/Shift: ${fmtDec(totalHM / totalShifts, 1)} jam`;
      }
    }
    
    // Cuaca (1 line)
    if (hujanCount > 0 || cerahCount > 0) {
      if (isDaily) {
        // Per-shift weather for daily (show which shift had which weather)
        const shiftEntries = Object.entries(shiftWeatherMap);
        if (shiftEntries.length === 1) {
          const [shiftName, data] = shiftEntries[0];
          const rainfallStr = data.rainfall > 0 ? ` (${fmtDec(data.rainfall)} mm)` : '';
          message += `\n\nCuaca: ${data.hasRain ? 'Hujan' + rainfallStr : 'Cerah'}`;
      } else if (shiftEntries.length === 2) {
          // Ensure Pagi first, then Malam (chronological order)
          const orderedEntries = ['Pagi', 'Malam']
            .filter(s => shiftWeatherMap[s])
            .map(s => [s, shiftWeatherMap[s]] as [string, { hasRain: boolean; rainfall: number }]);
          const parts = orderedEntries.map(([shiftName, data]) => {
            const rainfallStr = data.rainfall > 0 ? ` (${fmtDec(data.rainfall)} mm)` : '';
            return `${shiftName} ${data.hasRain ? 'Hujan' + rainfallStr : 'Cerah'}`;
          });
          message += `\n\nCuaca: ${parts.join(', ')}`;
        }
      } else {
        const parts: string[] = [];
        if (cerahCount > 0) parts.push(`${cerahCount} shift cerah`);
        if (hujanCount > 0) {
          const rainfallStr = totalRainfallMm > 0 ? ` (total ${fmtDec(totalRainfallMm)} mm)` : '';
          parts.push(`${hujanCount} shift hujan${rainfallStr}`);
        }
        message += `\n\nCuaca: ${parts.join(', ')}`;
      }
    }
    
    // Catatan & Kendala from user notes
    const logsWithNotes = logs.filter(l => {
      const cleaned = cleanUserNotes(l.notes);
      return cleaned.length > 0;
    });
    
    if (isDaily) {
      // Daily: always show both shifts for balanced look
      const malamLog = logs.find(l => l.shift === 'malam');
      const pagiLog = logs.find(l => l.shift === 'pagi');
      const malamNote = cleanUserNotes(malamLog?.notes || null);
      const pagiNote = cleanUserNotes(pagiLog?.notes || null);
      
      // Only show section if at least one shift has notes
      if (malamNote || pagiNote) {
        const malamText = malamNote
          ? (isFormal && malamNote.length > 150 ? malamNote.substring(0, 150) + '...' : formatNotesWithBullets(malamNote))
          : 'Tidak ada catatan';
        const pagiText = pagiNote
          ? (isFormal && pagiNote.length > 150 ? pagiNote.substring(0, 150) + '...' : formatNotesWithBullets(pagiNote))
          : 'Tidak ada catatan';
        
        // If only 1 shift in data, show just that shift
        if (logs.length === 1) {
          const shiftLabel = logs[0].shift === 'pagi' ? 'Pagi' : 'Malam';
          const noteText = logs[0].shift === 'pagi' ? pagiText : malamText;
          if (noteText !== 'Tidak ada catatan') {
            message += `\n\nCatatan ${shiftLabel}: ${noteText}`;
          }
        } else {
          message += `\n\nCatatan Pagi: ${pagiText}`;
          message += `\nCatatan Malam: ${malamText}`;
        }
      }
    } else if (logsWithNotes.length > 0) {
      if (isFormal) {
        // Formal: just count
        message += `\n\nCatatan: ${logsWithNotes.length} shift memiliki catatan/kendala (lihat file terlampir)`;
      } else {
        // Lengkap: show actual notes with dates + created_at
        message += `\n\nCatatan/Kendala:`;
        logsWithNotes.forEach(l => {
          const dateStr = formatDate(parseISO(l.date), 'dd MMM', { locale: idLocale });
          const shiftLabel = l.shift === 'pagi' ? 'Pagi' : 'Malam';
          const createdStr = l.created_at ? ` (${formatDate(parseISO(l.created_at), 'dd/MM HH:mm', { locale: idLocale })})` : '';
          const cleaned = cleanUserNotes(l.notes);
          const formatted = formatNotesWithBullets(cleaned);
          message += `\n- ${dateStr} ${shiftLabel}${createdStr}: ${formatted}`;
        });
      }
    }
    
    // Formal closing
    message += `\n\nDemikian laporan ini kami sampaikan.\nUntuk detail lengkap, silakan lihat file terlampir.\n\nTerima kasih.`;
    
    return message;
  }, [logs, waMessageMode]);

  // Update WA message when dialog opens or logs change
  useEffect(() => {
    if (open && generateWhatsAppMessage && !isWaCustomized) {
      setWaMessage(generateWhatsAppMessage);
    }
  }, [open, generateWhatsAppMessage, isWaCustomized]);

  const handleWaMessageChange = (value: string) => {
    setWaMessage(value);
    setIsWaCustomized(true);
  };

  const handleResetWaMessage = () => {
    setWaMessage(generateWhatsAppMessage);
    setIsWaCustomized(false);
  };

  const handleCopyWaMessage = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      setIsCopied(true);
      toast({
        title: "Tersalin!",
        description: "Pesan WhatsApp berhasil disalin ke clipboard",
      });
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      toast({
        title: "Gagal menyalin",
        description: "Tidak dapat menyalin ke clipboard",
        variant: "destructive",
      });
    }
  };
  
  // Handle preset change
  const handlePresetChange = (newPreset: ExportPreset) => {
    setPreset(newPreset);
    switch (newPreset) {
      case 'production':
        setIncludeSummary(true);
        setIncludeWeather(true);
        setIncludeEquipment(false);
        setIncludeTable2(false);
        break;
      case 'fuel':
        setIncludeSummary(false);
        setIncludeWeather(false);
        setIncludeEquipment(true);
        setIncludeTable2(true); // Include Table 2 for BBM
        break;
      case 'hm_km':
        setIncludeSummary(false);
        setIncludeWeather(false);
        setIncludeEquipment(true);
        setIncludeTable2(false); // Only production equipment
        break;
      case 'all':
      default:
        setIncludeSummary(true);
        setIncludeWeather(true);
        setIncludeEquipment(true);
        setIncludeTable2(false);
        break;
    }
  };

  // Calculate number of unique days from logs
  const uniqueDays = useMemo(() => {
    if (logs.length === 0) return 0;
    const uniqueDates = new Set(logs.map(log => log.date?.split('T')[0] || log.date));
    return uniqueDates.size;
  }, [logs]);

  // Auto-select equipment mode based on date range: < 3 days = detail, >= 3 days = summary
  const [equipmentMode, setEquipmentMode] = useState<"summary" | "detail">("summary");
  
  // Update equipmentMode when dialog opens based on date range
  useEffect(() => {
    if (open) {
      setEquipmentMode(uniqueDays < 3 ? "detail" : "summary");
    }
  }, [open, uniqueDays]);

  // Update filename when defaultFilename changes
  useEffect(() => {
    setFilename(defaultFilename);
  }, [defaultFilename]);

  // Auto-fill recommendations when dialog opens and logs are available
  useEffect(() => {
    if (open && autoRecommendations && !isCustomized) {
      setRecommendationsOverride(autoRecommendations);
    }
  }, [open, autoRecommendations, isCustomized]);

  // Track if user has customized the recommendations
  const handleRecommendationsChange = (value: string) => {
    setRecommendationsOverride(value);
    setIsCustomized(true);
  };

  // Reset to auto-generated recommendations
  const handleResetRecommendations = () => {
    setRecommendationsOverride(autoRecommendations);
    setIsCustomized(false);
  };

  const handleExport = () => {
    // Auto-copy WA message when exporting
    if (waMessage) {
      navigator.clipboard.writeText(waMessage).catch(() => {});
    }
    
    onExport({
      filename: filename.trim() || defaultFilename,
      format,
      includeTable,
      includeCharts,
      includeSummary,
      includeEquipment,
      includeWeather,
      includeRecommendations,
      includeTable2,
      includeDataNotes,
      equipmentMode,
      recommendationsOverride: format === "pdf" && includeRecommendations ? recommendationsOverride : undefined,
      periodType,
    });
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      // Reset to defaults when closing
      setFilename(defaultFilename);
      setRecommendationsOverride("");
      setIsCustomized(false);
      setIncludeTable2(false); // Reset Table 2 checkbox
      setWaMessage("");
      setIsWaCustomized(false);
      setIsCopied(false);
    }
    onOpenChange(open);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto w-[calc(100%-2rem)] mx-auto rounded-2xl sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="h-5 w-5" />
            Export Laporan
          </DialogTitle>
          <DialogDescription>
            {periodLabel}
            {periodType === "all" && totalCount > logs.length && (
              <span className="block mt-1 text-amber-600 font-medium">
                ⚠️ Akan mengexport semua {totalCount} laporan (bukan hanya {logs.length} yang ditampilkan)
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Filename Input */}
          <div className="space-y-2">
            <Label htmlFor="filename">Nama File</Label>
            <Input
              id="filename"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder={defaultFilename}
            />
            <p className="text-xs text-muted-foreground">
              File akan disimpan sebagai: {filename || defaultFilename}.{format}
            </p>
          </div>

          {/* Format Selection */}
          <div className="space-y-3">
            <Label>Format File</Label>
            <RadioGroup value={format} onValueChange={(v) => setFormat(v as "xlsx" | "pdf")}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="xlsx" id="xlsx" />
                <Label htmlFor="xlsx" className="flex items-center gap-2 cursor-pointer font-normal">
                  <FileSpreadsheet className="h-4 w-4 text-green-600" />
                  Excel (.xlsx) - Tabel dengan styling profesional
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="pdf" id="pdf" />
                <Label htmlFor="pdf" className="flex items-center gap-2 cursor-pointer font-normal">
                  <FileText className="h-4 w-4 text-red-600" />
                  PDF - Laporan dengan kop surat
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Quick Preset Selection */}
          <div className="space-y-3">
            <Label>Template Cepat</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={preset === 'all' ? 'default' : 'outline'}
                size="sm"
                onClick={() => handlePresetChange('all')}
                className="justify-start gap-2"
              >
                <Package className="h-4 w-4" />
                Semua Data
              </Button>
              <Button
                type="button"
                variant={preset === 'production' ? 'default' : 'outline'}
                size="sm"
                onClick={() => handlePresetChange('production')}
                className="justify-start gap-2"
              >
                <FileText className="h-4 w-4" />
                Produksi + Cuaca
              </Button>
              <Button
                type="button"
                variant={preset === 'fuel' ? 'default' : 'outline'}
                size="sm"
                onClick={() => handlePresetChange('fuel')}
                className="justify-start gap-2"
              >
                <Fuel className="h-4 w-4" />
                BBM Alat
              </Button>
              <Button
                type="button"
                variant={preset === 'hm_km' ? 'default' : 'outline'}
                size="sm"
                onClick={() => handlePresetChange('hm_km')}
                className="justify-start gap-2"
              >
                <Gauge className="h-4 w-4" />
                HM/KM Alat
              </Button>
            </div>
          </div>

          {/* Content Options */}
          <div className="space-y-3">
            <Label>Konten Export <span className="text-xs text-muted-foreground font-normal">(sesuaikan jika perlu)</span></Label>
            <div className="space-y-3">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="includeSummary"
                  checked={includeSummary}
                  onCheckedChange={(c) => setIncludeSummary(c === true)}
                />
                <Label htmlFor="includeSummary" className="cursor-pointer font-normal">
                  Ringkasan Produksi
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="includeTable"
                  checked={includeTable}
                  onCheckedChange={(c) => setIncludeTable(c === true)}
                />
                <Label htmlFor="includeTable" className="cursor-pointer font-normal">
                  Data Tabel Harian
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="includeEquipment"
                  checked={includeEquipment}
                  onCheckedChange={(c) => setIncludeEquipment(c === true)}
                />
                <Label htmlFor="includeEquipment" className="cursor-pointer font-normal">
                  Data Alat Produksi (Jam Operasi & BBM)
                </Label>
              </div>
              {/* Equipment Mode Options - only show when includeEquipment is checked and format is PDF */}
              {includeEquipment && format === "pdf" && (
                <div className="pl-6 border-l border-primary/20 ml-2 space-y-2">
                  <Label className="text-xs text-muted-foreground">Mode Tabel Alat:</Label>
                  <RadioGroup 
                    value={equipmentMode} 
                    onValueChange={(v) => setEquipmentMode(v as "summary" | "detail")}
                    className="space-y-1"
                  >
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="summary" id="eq-summary" />
                      <Label htmlFor="eq-summary" className="cursor-pointer font-normal text-sm">
                        Ringkasan per Unit (hemat halaman)
                        <span className="text-xs text-muted-foreground ml-1">- 1 halaman</span>
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="detail" id="eq-detail" />
                      <Label htmlFor="eq-detail" className="cursor-pointer font-normal text-sm">
                        Detail per Shift (lengkap)
                        <span className="text-xs text-muted-foreground ml-1">- banyak halaman</span>
                      </Label>
                    </div>
                  </RadioGroup>
                </div>
              )}
              <div className="flex items-center space-x-2 pl-6 border-l border-muted">
                <Checkbox
                  id="includeTable2"
                  checked={includeTable2}
                  onCheckedChange={(c) => setIncludeTable2(c === true)}
                />
                <Label htmlFor="includeTable2" className="cursor-pointer font-normal text-muted-foreground">
                  Tabel 2: Unit Pendukung & lainnya
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="includeWeather"
                  checked={includeWeather}
                  onCheckedChange={(c) => setIncludeWeather(c === true)}
                />
                <Label htmlFor="includeWeather" className="cursor-pointer font-normal">
                  Data Cuaca
                </Label>
              </div>
              {format === "pdf" && (
                <>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="includeCharts"
                      checked={includeCharts}
                      onCheckedChange={(c) => setIncludeCharts(c === true)}
                    />
                    <Label htmlFor="includeCharts" className="cursor-pointer font-normal">
                      Grafik Visual (hanya PDF)
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="includeRecommendations"
                      checked={includeRecommendations}
                      onCheckedChange={(c) => setIncludeRecommendations(c === true)}
                    />
                    <Label htmlFor="includeRecommendations" className="cursor-pointer font-normal">
                      Rekomendasi & Tindak Lanjut (hanya PDF)
                    </Label>
                  </div>

                  {includeRecommendations && (
                    <div className="space-y-2 pl-6 border-l-2 border-primary/20 ml-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm font-medium flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-primary" />
                          Preview Rekomendasi
                          {isCustomized && (
                            <span className="text-xs text-muted-foreground ml-1">(diedit)</span>
                          )}
                        </Label>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleResetRecommendations}
                                className="h-7 px-2 text-xs"
                                disabled={!isCustomized}
                              >
                                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                                Reset
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Kembalikan ke rekomendasi otomatis</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                      <Textarea
                        value={recommendationsOverride}
                        onChange={(e) => handleRecommendationsChange(e.target.value)}
                        placeholder={logs.length === 0 
                          ? "Tidak ada data log untuk generate rekomendasi. Masukkan manual jika diperlukan."
                          : "Contoh:\nTARGET | Percepat hauling untuk mengejar target.\nALAT BREAKDOWN | Prioritaskan perbaikan alat A."
                        }
                        className="min-h-[140px] text-sm font-mono"
                      />
                      <p className="text-xs text-muted-foreground">
                        Format: <span className="font-mono bg-muted px-1 rounded">KATEGORI | isi rekomendasi</span> per baris.
                        {logs.length > 0 && !isCustomized && " Rekomendasi di atas sudah auto-generate berdasarkan data."}
                      </p>
                    </div>
                  )}
                  
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="includeDataNotes"
                      checked={includeDataNotes}
                      onCheckedChange={(c) => setIncludeDataNotes(c === true)}
                    />
                    <Label htmlFor="includeDataNotes" className="cursor-pointer font-normal">
                      Catatan Data (verifikasi anomali)
                    </Label>
                  </div>
                  
                  {/* WhatsApp Message Section */}
                  <div className="space-y-2 border-t pt-4 mt-4">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium flex items-center gap-1.5">
                        <MessageCircle className="h-3.5 w-3.5 text-green-600" />
                        Pesan WhatsApp
                        {isWaCustomized && (
                          <span className="text-xs text-muted-foreground ml-1">(diedit)</span>
                        )}
                      </Label>
                      <div className="flex gap-1">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleResetWaMessage}
                                className="h-7 px-2 text-xs"
                                disabled={!isWaCustomized}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Reset ke pesan otomatis</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        <Button
                          type="button"
                          variant={isCopied ? "default" : "outline"}
                          size="sm"
                          onClick={handleCopyWaMessage}
                          className="h-7 px-2 text-xs gap-1"
                        >
                          {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {isCopied ? "Tersalin" : "Copy"}
                        </Button>
                      </div>
                    </div>
                    {/* Format Toggle: Formal vs Lengkap */}
                    <div className="flex items-center gap-3 p-2 bg-muted/50 rounded-md">
                      <Label className="text-xs text-muted-foreground">Format:</Label>
                      <RadioGroup
                        value={waMessageMode}
                        onValueChange={(v) => {
                          setWaMessageMode(v as 'formal' | 'lengkap');
                          setIsWaCustomized(false);
                        }}
                        className="flex gap-4"
                      >
                        <div className="flex items-center gap-1.5">
                          <RadioGroupItem value="formal" id="wa-formal" />
                          <Label htmlFor="wa-formal" className="text-xs cursor-pointer">Formal (ringkas)</Label>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <RadioGroupItem value="lengkap" id="wa-lengkap" />
                          <Label htmlFor="wa-lengkap" className="text-xs cursor-pointer">Lengkap (detail)</Label>
                        </div>
                      </RadioGroup>
                    </div>
                    <Textarea
                      value={waMessage}
                      onChange={(e) => handleWaMessageChange(e.target.value)}
                      placeholder={logs.length === 0 
                        ? "Tidak ada data untuk generate pesan. Masukkan manual jika diperlukan."
                        : "Pesan akan di-generate otomatis berdasarkan data..."
                      }
                      className="min-h-[120px] text-sm"
                    />
                    <p className="text-xs text-muted-foreground">
                      💡 Pesan akan otomatis ter-copy setelah klik Export. Anda juga bisa edit pesan di atas sesuai kebutuhan.
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={handleExport} disabled={isExporting}>
            {isExporting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Mengexport...
              </>
            ) : (
              <>
                <Download className="h-4 w-4 mr-2" />
                Export {format.toUpperCase()}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
