import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CloudSun, MapPin, Loader2, Check, AlertTriangle, Clock, CalendarIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fetchWeatherFromAPI, SITE_LOCATION, serializeWeatherEntries, getCompatibleWeatherValue, WeatherEntry } from "./WeatherTimeline";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface BulkWeatherFetchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: () => void;
}

interface LogToProcess {
  id: string;
  date: string;
  shift: string;
  auto_notes: string | null;
  notes: string | null;
  weather: string | null;
}

interface ProcessResult {
  id: string;
  date: string;
  shift: string;
  status: 'success' | 'error' | 'skipped';
  message: string;
}

export function BulkWeatherFetchDialog({ open, onOpenChange, onComplete }: BulkWeatherFetchDialogProps) {
  const [startDate, setStartDate] = useState<Date>(new Date(2026, 0, 1));
  const [endDate, setEndDate] = useState<Date>(new Date());
  const [startDateOpen, setStartDateOpen] = useState(false);
  const [endDateOpen, setEndDateOpen] = useState(false);
  const [location, setLocation] = useState<"jelayan" | "gps">("jelayan");
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [logsToProcess, setLogsToProcess] = useState<LogToProcess[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [results, setResults] = useState<ProcessResult[]>([]);
  const [includeExisting, setIncludeExisting] = useState(false);

  // Scan for logs without weather data when dialog opens or dates change
  useEffect(() => {
    if (open) {
      scanLogs();
    } else {
      // Reset state on close
      setLogsToProcess([]);
      setResults([]);
      setCurrentIndex(0);
      setIsProcessing(false);
    }
  }, [open, startDate, endDate, includeExisting]);

  const scanLogs = async () => {
    setIsScanning(true);
    try {
      const startStr = format(startDate, "yyyy-MM-dd");
      const endStr = format(endDate, "yyyy-MM-dd");
      const { data, error } = await supabase
        .from("operation_logs")
        .select("id, date, shift, auto_notes, notes, weather")
        .is("deleted_at", null)
        .gte("date", startStr)
        .lte("date", endStr)
        .order("date", { ascending: true })
        .order("shift", { ascending: true });

      if (error) throw error;

      // Filter logs yang belum punya data cuaca dari API
      const filtered = (data || []).filter(log => {
        if (includeExisting) return true;
        // Check if auto_notes already has weather source data
        const hasWeatherSource = log.auto_notes?.includes("Sumber cuaca:");
        return !hasWeatherSource;
      });

      setLogsToProcess(filtered);
    } catch (error) {
      console.error("Error scanning logs:", error);
      toast.error("Gagal memindai laporan");
    } finally {
      setIsScanning(false);
    }
  };

  const handleGetGPS = () => {
    if (!navigator.geolocation) {
      toast.error("GPS tidak didukung di browser ini");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        toast.success(`GPS: ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`);
      },
      (err) => toast.error(`Gagal mendapatkan GPS: ${err.message}`)
    );
  };

  const handleStartFetch = async () => {
    if (logsToProcess.length === 0) return;

    const lat = location === "gps" && gpsCoords ? gpsCoords.lat : SITE_LOCATION.lat;
    const lng = location === "gps" && gpsCoords ? gpsCoords.lng : SITE_LOCATION.lng;
    const sourceName = location === "gps" && gpsCoords 
      ? `GPS (${gpsCoords.lat.toFixed(4)}, ${gpsCoords.lng.toFixed(4)})` 
      : SITE_LOCATION.name;

    setIsProcessing(true);
    setResults([]);
    setCurrentIndex(0);

    const newResults: ProcessResult[] = [];

    for (let i = 0; i < logsToProcess.length; i++) {
      const log = logsToProcess[i];
      setCurrentIndex(i);

      try {
        // Rate limiting - delay 500ms between requests (Open-Meteo is generous)
        if (i > 0) {
          await new Promise(r => setTimeout(r, 500));
        }

        const logDate = new Date(log.date + "T00:00:00");
        const shift = log.shift as "pagi" | "malam";

        // Fetch weather from API
        const result = await fetchWeatherFromAPI(lat, lng, logDate, shift);

        // Calculate total precipitation
        const totalPrecip = result.entries.reduce((sum, e) => sum + (e.precipitation_mm || 0), 0);
        
        // Calculate rain periods count
        const rainPeriodCount = result.entries
          .filter(e => (e.weather === 'hujan' || e.weather === 'hujan_lebat') && (e.precipitation_mm || 0) > 0)
          .length;

        // Calculate rain hours for intensity
        const rainHours = result.entries
          .filter(e => e.weather === 'hujan' || e.weather === 'hujan_lebat')
          .reduce((sum, e) => {
            const [startH] = e.start_time.split(':').map(Number);
            const [endH] = e.end_time.split(':').map(Number);
            let start = startH * 60;
            let end = endH * 60;
            if (shift === 'malam' && end < start) end += 24 * 60;
            return sum + (end - start) / 60;
          }, 0);

        const avgIntensity = rainHours > 0 ? totalPrecip / rainHours : 0;

        // Build weather source note for auto_notes - FORMAT SAMA DENGAN EDIT PAGE
        const formatDateForSource = (d: Date): string => {
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
          return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
        };
        const dateDisplay = formatDateForSource(logDate);
        const shiftLabel = shift === 'pagi' ? 'Shift Pagi' : 'Shift Malam';
        const dataTypeLabel = '(Historis)'; // Bulk fetch selalu untuk tanggal lampau
        
        let weatherNote = `Sumber cuaca: API Open-Meteo • ${sourceName} • ${dateDisplay} ${shiftLabel} • ${dataTypeLabel}`;
        if (totalPrecip > 0) {
          const shiftIntensityLabel = totalPrecip < 2 ? 'intensitas ringan' : 
                                      totalPrecip < 10 ? 'intensitas sedang' : 'intensitas tinggi';
          weatherNote += `\nCurah hujan: ${totalPrecip.toFixed(1)}mm (${shiftIntensityLabel})`;
          weatherNote += ` • ${rainPeriodCount} periode`;
          weatherNote += ` • avg ${avgIntensity.toFixed(1)}mm/j`;
        }

        // Generate "Cuaca shift:" summary from weather entries
        const weatherDurations: Record<string, number> = {};
        for (const entry of result.entries) {
          const [startH, startM] = entry.start_time.split(':').map(Number);
          const [endH, endM] = entry.end_time.split(':').map(Number);
          let startTotal = startH * 60 + (startM || 0);
          let endTotal = endH * 60 + (endM || 0);
          if (endTotal <= startTotal) endTotal += 24 * 60;
          const hours = (endTotal - startTotal) / 60;
          const label = entry.weather === 'cerah' ? 'Cerah' : entry.weather === 'hujan' ? 'Hujan' : entry.weather === 'hujan_lebat' ? 'Hujan Lebat' : entry.weather;
          weatherDurations[label] = (weatherDurations[label] || 0) + hours;
        }
        const cuacaShiftLine = 'Cuaca shift: ' + Object.entries(weatherDurations)
          .map(([label, hours]) => `${label} ${hours.toFixed(1)}j`)
          .join(', ');

        // Rebuild auto_notes - preserve existing content but replace/add weather section
        let newAutoNotes = log.auto_notes || "";
        // Remove existing "Cuaca shift:" line
        newAutoNotes = newAutoNotes.replace(/Cuaca shift:.*$/gm, "").trim();
        // Remove existing weather source section if present
        newAutoNotes = newAutoNotes.replace(/Sumber cuaca:.*?(?=\n[A-Z]|\n\n|$)/gs, "").trim();
        // Remove existing curah hujan line
        newAutoNotes = newAutoNotes.replace(/Curah hujan:.*$/gm, "").trim();
        // Add cuaca shift + weather note
        const weatherBlock = cuacaShiftLine + "\n" + weatherNote;
        if (newAutoNotes) {
          newAutoNotes = newAutoNotes + "\n" + weatherBlock;
        } else {
          newAutoNotes = weatherBlock;
        }

        // Serialize weather entries for notes storage
        const serialized = serializeWeatherEntries(result.entries);
        let newNotes = log.notes || "";
        // Remove old weather timeline tag
        newNotes = newNotes.replace(/\n?\n?\[Weather Timeline: [^\]]+\]/, "").trim();
        // Add new weather timeline tag
        if (serialized && serialized !== result.entries[0]?.weather) {
          newNotes = newNotes ? `${newNotes}\n\n[Weather Timeline: ${serialized}]` : `[Weather Timeline: ${serialized}]`;
        }

        // Get compatible weather value for the weather column
        const weatherValue = getCompatibleWeatherValue(result.entries, shift);

        // Update database
        const { error: updateError } = await supabase
          .from("operation_logs")
          .update({
            weather: weatherValue,
            auto_notes: newAutoNotes,
            notes: newNotes,
          })
          .eq("id", log.id);

        if (updateError) throw updateError;

        const statusMsg = totalPrecip > 0 
          ? `${totalPrecip.toFixed(1)}mm` 
          : "Cerah";
        
        newResults.push({
          id: log.id,
          date: log.date,
          shift: log.shift,
          status: 'success',
          message: statusMsg,
        });
      } catch (error) {
        console.error(`Error processing ${log.date} ${log.shift}:`, error);
        newResults.push({
          id: log.id,
          date: log.date,
          shift: log.shift,
          status: 'error',
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      }

      setResults([...newResults]);
    }

    setCurrentIndex(logsToProcess.length);
    setIsProcessing(false);

    const successCount = newResults.filter(r => r.status === 'success').length;
    const errorCount = newResults.filter(r => r.status === 'error').length;
    
    if (successCount > 0) {
      toast.success(`Cuaca berhasil diambil untuk ${successCount} laporan${errorCount > 0 ? ` (${errorCount} gagal)` : ''}`);
      onComplete();
    } else if (errorCount > 0) {
      toast.error(`Gagal mengambil cuaca untuk semua ${errorCount} laporan`);
    }
  };

  const progressPercent = logsToProcess.length > 0 ? (currentIndex / logsToProcess.length) * 100 : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CloudSun className="h-5 w-5" />
            Ambil Data Cuaca Otomatis
          </DialogTitle>
          <DialogDescription>
            Ambil data cuaca dari Open-Meteo API untuk banyak laporan sekaligus
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 flex-1 overflow-auto">
          {/* Date Range */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Tanggal Mulai</Label>
              <Popover open={startDateOpen} onOpenChange={setStartDateOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    disabled={isProcessing}
                    className={cn("w-full justify-start text-left font-normal", !startDate && "text-muted-foreground")}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(startDate, "dd MMM yyyy", { locale: idLocale })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={startDate}
                    onSelect={(d) => { if (d) { setStartDate(d); setStartDateOpen(false); } }}
                    locale={idLocale}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <Label className="text-xs">Tanggal Akhir</Label>
              <Popover open={endDateOpen} onOpenChange={setEndDateOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    disabled={isProcessing}
                    className={cn("w-full justify-start text-left font-normal", !endDate && "text-muted-foreground")}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(endDate, "dd MMM yyyy", { locale: idLocale })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={endDate}
                    onSelect={(d) => { if (d) { setEndDate(d); setEndDateOpen(false); } }}
                    locale={idLocale}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* Location Selection */}
          <div>
            <Label className="text-xs mb-2 block">Lokasi</Label>
            <RadioGroup value={location} onValueChange={(v) => setLocation(v as "jelayan" | "gps")} disabled={isProcessing}>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="jelayan" id="loc-jelayan" />
                <Label htmlFor="loc-jelayan" className="text-sm cursor-pointer">
                  Sungai Jelayan (default)
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="gps" id="loc-gps" />
                <Label htmlFor="loc-gps" className="text-sm cursor-pointer">
                  GPS (lokasi perangkat)
                </Label>
                {location === "gps" && (
                  <Button variant="outline" size="sm" onClick={handleGetGPS} className="ml-auto">
                    <MapPin className="h-3 w-3 mr-1" />
                    {gpsCoords ? `${gpsCoords.lat.toFixed(2)}, ${gpsCoords.lng.toFixed(2)}` : "Ambil GPS"}
                  </Button>
                )}
              </div>
            </RadioGroup>
          </div>

          {/* Include existing option */}
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="include-existing"
              checked={includeExisting}
              onChange={(e) => setIncludeExisting(e.target.checked)}
              disabled={isProcessing}
              className="rounded"
            />
            <Label htmlFor="include-existing" className="text-xs text-muted-foreground cursor-pointer">
              Termasuk laporan yang sudah memiliki data cuaca (timpa ulang)
            </Label>
          </div>

          {/* Scan Results */}
          <div className="bg-muted/50 rounded-lg p-3 text-center">
            {isScanning ? (
              <div className="flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">Memindai laporan...</span>
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold text-primary">{logsToProcess.length}</div>
                <div className="text-xs text-muted-foreground">
                  Laporan {includeExisting ? 'ditemukan' : 'tanpa data cuaca'}
                </div>
                {logsToProcess.length > 0 && (
                  <div className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1">
                    <Clock className="h-3 w-3" />
                    Estimasi: ~{Math.ceil(logsToProcess.length * 0.5)} detik
                  </div>
                )}
                {/* PERBAIKAN: Hint saat 0 laporan ditemukan */}
                {logsToProcess.length === 0 && !includeExisting && (
                  <div className="mt-2 p-2 bg-yellow-50 dark:bg-yellow-900/20 rounded border border-yellow-200 dark:border-yellow-800">
                    <div className="text-xs text-yellow-700 dark:text-yellow-400">
                      💡 Semua laporan sudah memiliki data cuaca.
                    </div>
                    <div className="text-xs text-yellow-600 dark:text-yellow-500 mt-1">
                      Centang checkbox di atas untuk mengambil ulang &amp; timpa data cuaca.
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Action Button */}
          {!isProcessing && results.length === 0 && (
            <Button
              onClick={handleStartFetch}
              disabled={logsToProcess.length === 0 || isScanning || (location === "gps" && !gpsCoords)}
              className="w-full"
            >
              <CloudSun className="h-4 w-4 mr-2" />
              Ambil Cuaca untuk {logsToProcess.length} Laporan
            </Button>
          )}

          {/* Progress */}
          {(isProcessing || results.length > 0) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Progress</span>
                <span>{currentIndex}/{logsToProcess.length} ({Math.round(progressPercent)}%)</span>
              </div>
              <Progress value={progressPercent} className="h-2" />
            </div>
          )}

          {/* Results List */}
          {results.length > 0 && (
            <ScrollArea className="h-40 border rounded-lg">
              <div className="p-2 space-y-1">
                {results.map((r, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs py-1 px-2 rounded hover:bg-muted/50">
                    {r.status === 'success' ? (
                      <Check className="h-3 w-3 text-green-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-3 w-3 text-red-500 shrink-0" />
                    )}
                    <span className="text-muted-foreground">
                      {format(new Date(r.date), "dd MMM", { locale: idLocale })} {r.shift === 'pagi' ? 'Pagi' : 'Malam'}
                    </span>
                    <span className={`ml-auto ${r.status === 'success' ? 'text-foreground' : 'text-destructive'}`}>
                      {r.message}
                    </span>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}

          {/* Done */}
          {!isProcessing && results.length > 0 && (
            <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full">
              Selesai
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
