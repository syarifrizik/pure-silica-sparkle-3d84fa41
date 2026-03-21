import { useState, useEffect, useMemo } from 'react';
import { format, eachDayOfInterval, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Download, Loader2, CalendarIcon, FileSpreadsheet, FileText, Copy, Check } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { 
  generatePublicExcelWithProduction, 
  generatePublicPDF, 
  type ProductionExportData, 
  type EquipmentExportData 
} from '@/utils/publicExport';

interface PublicExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  linkId: string;
  linkName: string;
  linkType?: string;
  currentDate: string;
  currentShift: 'pagi' | 'malam';
  allowedFields: string[];
  hasEquipmentData: boolean;
  hasProductionData: boolean;
  hideWhatsAppCopy?: boolean;
  currentSort?: string;
}

export function PublicExportDialog({
  open,
  onOpenChange,
  linkId,
  linkName,
  linkType = 'full',
  currentDate,
  currentShift,
  allowedFields,
  hasEquipmentData,
  hasProductionData,
  hideWhatsAppCopy = false,
  currentSort = 'default',
}: PublicExportDialogProps) {
  const [mode, setMode] = useState<'single' | 'range'>('single');
  const [startDate, setStartDate] = useState<Date>(parseISO(currentDate));
  const [endDate, setEndDate] = useState<Date>(parseISO(currentDate));
  const [fileFormat, setFileFormat] = useState<'xlsx' | 'pdf'>('pdf');
  const [exportProduction, setExportProduction] = useState(true);
  const [exportEquipment, setExportEquipment] = useState(true);
  const [includeSupportUnits, setIncludeSupportUnits] = useState(false);
  const [exportNotes, setExportNotes] = useState(true);
  const [exportWeather, setExportWeather] = useState(true);
  const [customFilename, setCustomFilename] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [previewCount, setPreviewCount] = useState({ days: 1, shifts: 0, records: 0 });
  const [messageCopied, setMessageCopied] = useState(false);
  const { toast } = useToast();

  // Check which production fields are allowed
  const hasProductionFields = allowedFields.some(f => 
    ['mining_volume', 'washing_volume', 'barging_volume'].includes(f)
  );
  const hasEquipmentFields = allowedFields.some(f => 
    ['equipment', 'equipment_hm_km', 'equipment_fuel'].includes(f)
  );

  // Equipment label based on linkType
  const equipmentLabel = useMemo(() => {
    if (linkType === 'fuel') return 'Data BBM Unit';
    if (linkType === 'hm_km') return 'Data HM/KM & Operator';
    return 'Data Unit (HM/KM, BBM, Operator)';
  }, [linkType]);

  // Auto-generate filename
  const generateFilename = (start: Date, end: Date, isSingle: boolean) => {
    let prefix = 'Data';
    if (linkType === 'fuel') prefix = 'BBM';
    else if (linkType === 'hm_km') prefix = 'Timesheet';
    else if (hasProductionFields && !hasEquipmentFields) prefix = 'Produksi';
    else if (hasProductionFields) prefix = 'Produksi';

    const startStr = format(start, 'd MMM yyyy', { locale: idLocale });
    if (isSingle) {
      return `${prefix}-SJM-${startStr}`;
    }
    const endStr = format(end, 'd MMM yyyy', { locale: idLocale });
    // Same month?
    if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
      return `${prefix}-SJM-${format(start, 'd')}-${endStr}`;
    }
    return `${prefix}-SJM-${startStr} sd ${endStr}`;
  };

  // Update preview count when dates change
  useEffect(() => {
    if (mode === 'single') {
      setPreviewCount({ days: 1, shifts: 2, records: 0 });
    } else {
      const days = eachDayOfInterval({ start: startDate, end: endDate }).length;
      setPreviewCount({ days, shifts: days * 2, records: 0 });
    }
  }, [mode, startDate, endDate]);

  // Reset state when dialog opens
  useEffect(() => {
    if (open) {
      setMode('single');
      setStartDate(parseISO(currentDate));
      setEndDate(parseISO(currentDate));
      setFileFormat('pdf');
      // Auto-check all available options
      setExportProduction(hasProductionFields);
      setExportEquipment(hasEquipmentFields);
      setIncludeSupportUnits(false);
      setExportNotes(true);
      setExportWeather(true);
      setCustomFilename(generateFilename(parseISO(currentDate), parseISO(currentDate), true));
    }
  }, [open, currentDate, hasProductionFields, hasEquipmentFields]);

  // Update filename when mode/dates change
  useEffect(() => {
    if (open) {
      const isSingle = mode === 'single';
      setCustomFilename(generateFilename(startDate, endDate, isSingle));
    }
  }, [mode, startDate, endDate, open]);

  // Generate greeting based on current time
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 11) return 'Selamat Pagi';
    if (hour >= 11 && hour < 15) return 'Selamat Siang';
    if (hour >= 15 && hour < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  };

  // Generate WhatsApp message
  const generateWhatsAppMessage = (productionData: ProductionExportData[], equipData: EquipmentExportData[]) => {
    const greeting = getGreeting();
    const dateStart = format(startDate, 'dd MMM yyyy', { locale: idLocale });
    const dateEnd = mode === 'range' ? format(endDate, 'dd MMM yyyy', { locale: idLocale }) : null;
    const fmtNum = (n: number) => n.toLocaleString('id-ID');
    const fmtDec = (n: number, d = 1) => n.toLocaleString('id-ID', { maximumFractionDigits: d });
    
    const totalMining = productionData.reduce((sum, d) => sum + (d.mining_volume || 0), 0);
    const totalWashing = productionData.reduce((sum, d) => sum + (d.washing_volume || 0), 0);
    const totalBarging = productionData.reduce((sum, d) => sum + (d.barging_volume || 0), 0);
    let latestStock = 0;
    for (let i = productionData.length - 1; i >= 0; i--) {
      if (productionData[i].stock_ore && productionData[i].stock_ore! > 0) {
        latestStock = productionData[i].stock_ore!;
        break;
      }
    }
    
    let hujanCount = 0, cerahCount = 0, totalRainfallMm = 0;
    productionData.forEach(d => {
      let shiftHasRain = false;
      let shiftRainfall = 0;
      const timelineMatch = d.notes?.match(/\[Weather Timeline:\s*([^\]]+)\]/);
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
      } else if (d.weather) {
        if (d.weather.includes('hujan')) shiftHasRain = true;
      }
      if (shiftHasRain) {
        hujanCount++;
        totalRainfallMm += shiftRainfall;
      } else if (timelineMatch || d.weather) {
        cerahCount++;
      }
    });
    
    const isRange = dateEnd && dateEnd !== dateStart;
    const totalShifts = productionData.length;
    const isDaily = totalShifts <= 2;
    
    let message = `Assalamualaikum, ${greeting}.\n\nBerikut terlampir Laporan Operasional:`;
    if (isRange) {
      message += `\nPeriode: ${dateStart} - ${dateEnd}`;
    } else {
      message += `\nTanggal: ${dateStart}`;
      message += `\nShift: ${currentShift === 'pagi' ? 'Pagi' : 'Malam'}`;
    }
    
    const hasProduction = totalMining > 0 || totalWashing > 0 || totalBarging > 0 || (latestStock && latestStock > 0);
    if (hasProduction) {
      message += `\n\nData Produksi:`;
      if (totalMining > 0) message += `\n- Mining: ${fmtNum(totalMining)} ton`;
      if (totalWashing > 0) message += `\n- Washing: ${fmtNum(totalWashing)} ton`;
      if (totalBarging > 0) message += `\n- Barging: ${fmtNum(totalBarging)} ton`;
      else if (totalMining > 0 || totalWashing > 0) message += `\n- Barging: -`;
      if (latestStock && latestStock > 0) message += `\n- Stock Ore: ${fmtNum(latestStock)} ton`;
    }
    
    if (equipData.length > 0) {
      const uniqueUnits = new Set(equipData.map(e => e.equipment_code || e.equipment_name));
      let totalHM = 0, totalFuel = 0;
      equipData.forEach(eq => {
        if (eq.hm_start && eq.hm_end && eq.hm_end > eq.hm_start) totalHM += (eq.hm_end - eq.hm_start);
        if (eq.fuel_filled) totalFuel += eq.fuel_filled;
      });
      
      message += `\n\nData Unit:`;
      message += `\n- Total Unit: ${uniqueUnits.size} unit`;
      if (totalHM > 0) message += `\n- Total Jam Operasi: ${fmtDec(totalHM)} jam`;
      if (totalFuel > 0) message += `\n- Total BBM Terisi: ${fmtNum(totalFuel)} liter`;
    }
    
    if (hujanCount > 0 || cerahCount > 0) {
      if (isDaily) {
        if (hujanCount > 0 && cerahCount > 0) {
          const rainfallStr = totalRainfallMm > 0 ? ` (${fmtDec(totalRainfallMm)} mm)` : '';
          message += `\n\nCuaca: Cerah & Hujan${rainfallStr}`;
        } else if (hujanCount > 0) {
          const rainfallStr = totalRainfallMm > 0 ? ` (${fmtDec(totalRainfallMm)} mm)` : '';
          message += `\n\nCuaca: Hujan${rainfallStr}`;
        } else {
          message += `\n\nCuaca: Cerah`;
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
    
    message += `\n\nDemikian laporan ini kami sampaikan.\nUntuk detail lengkap, silakan lihat file terlampir.\n\nTerima kasih.`;
    
    return message;
  };

  const handleExport = async () => {
    if (!exportProduction && !exportEquipment) return;
    
    setIsExporting(true);
    try {
      const dateStart = format(startDate, 'yyyy-MM-dd');
      const dateEnd = mode === 'range' ? format(endDate, 'yyyy-MM-dd') : dateStart;
      
      const { data: opLogs, error: opError } = await supabase
        .from('operation_logs')
        .select(`
          id, date, shift, mining_volume, washing_volume, barging_volume, stock_ore,
          weather, pit_location, notes
        `)
        .gte('date', dateStart)
        .lte('date', dateEnd)
        .is('deleted_at', null)
        .order('date', { ascending: true })
        .order('shift', { ascending: false });
      
      if (opError) throw opError;
      
      const productionData: ProductionExportData[] = [];
      const equipmentData: EquipmentExportData[] = [];
      
      for (const log of opLogs || []) {
        if (exportProduction) {
          // Clean notes for display: remove weather tag
          let cleanNotes = log.notes || '';
          const rawNotes = log.notes || ''; // Keep raw notes WITH weather timeline for extractWeatherCompact
          if (!exportNotes) {
            cleanNotes = '';
          } else {
            cleanNotes = cleanNotes.replace(/\[Weather Timeline:.*?\]/g, '').trim();
          }
          
          productionData.push({
            date: log.date,
            shift: log.shift,
            mining_volume: allowedFields.includes('mining_volume') ? log.mining_volume : undefined,
            washing_volume: allowedFields.includes('washing_volume') ? log.washing_volume : undefined,
            barging_volume: allowedFields.includes('barging_volume') ? log.barging_volume : undefined,
            stock_ore: allowedFields.includes('stock_ore') ? log.stock_ore : undefined,
            weather: exportWeather ? (allowedFields.includes('weather') ? log.weather : undefined) : undefined,
            // Pass raw notes (with Weather Timeline tag) so extractWeatherCompact can parse it
            // The clean notes for display are handled separately
            notes: exportWeather ? rawNotes || undefined : (cleanNotes || undefined),
          });
        }
        
        if (exportEquipment && hasEquipmentFields) {
          const { data: equipLogs } = await supabase
            .from('equipment_logs')
            .select('equipment_name, equipment_code, operator_name, hm_start, hm_end, km_start, km_end, fuel_filled, is_production, uses_hm, uses_km, uses_fuel')
            .eq('operation_log_id', log.id);
          
          if (equipLogs) {
            const isFuelOnly = linkType === 'fuel';
            const isHmKmOnly = linkType === 'hm_km';
            
            equipLogs.forEach(eq => {
              // Filter support units if not included
              if (!includeSupportUnits && eq.is_production === false) return;
              
              equipmentData.push({
                date: log.date,
                shift: log.shift,
                equipment_name: eq.equipment_name,
                equipment_code: eq.equipment_code,
                operator_name: isFuelOnly ? null : eq.operator_name,
                hm_start: isFuelOnly ? null : eq.hm_start,
                hm_end: isFuelOnly ? null : eq.hm_end,
                km_start: isFuelOnly ? null : eq.km_start,
                km_end: isFuelOnly ? null : eq.km_end,
                fuel_filled: isHmKmOnly ? null : eq.fuel_filled,
                uses_hm: !isFuelOnly && (eq.uses_hm !== false),
                uses_km: !isFuelOnly && (eq.uses_km === true || (eq.km_start != null || eq.km_end != null)),
                uses_fuel: !isHmKmOnly && (eq.uses_fuel !== false),
                is_production: eq.is_production ?? true,
              });
            });
          }
        }
      }
      
      // Apply current sort order from card view
      if (currentSort && currentSort !== 'default' && equipmentData.length > 0) {
        const sortFn = (a: EquipmentExportData, b: EquipmentExportData) => {
          const getHmTotal = (eq: EquipmentExportData) => {
            if (eq.hm_start == null || eq.hm_end == null) return 0;
            return Math.max(0, eq.hm_end - eq.hm_start);
          };
          const getKmTotal = (eq: EquipmentExportData) => {
            if (eq.km_start == null || eq.km_end == null) return 0;
            return Math.max(0, eq.km_end - eq.km_start);
          };
          switch (currentSort) {
            case 'hm_desc': return getHmTotal(b) - getHmTotal(a);
            case 'hm_asc': return getHmTotal(a) - getHmTotal(b);
            case 'km_desc': return getKmTotal(b) - getKmTotal(a);
            case 'km_asc': return getKmTotal(a) - getKmTotal(b);
            case 'operator_az': return (a.operator_name || '').localeCompare(b.operator_name || '', 'id');
            case 'name_az': return (a.equipment_name || '').localeCompare(b.equipment_name || '', 'id');
            case 'fuel_desc': return (b.fuel_filled || 0) - (a.fuel_filled || 0);
            default: return 0;
          }
        };
        
        if (mode === 'single') {
          equipmentData.sort(sortFn);
        } else {
          // For range mode, sort within each date+shift group
          const groups = new Map<string, EquipmentExportData[]>();
          const order: string[] = [];
          equipmentData.forEach(eq => {
            const key = `${eq.date}|${eq.shift}`;
            if (!groups.has(key)) {
              groups.set(key, []);
              order.push(key);
            }
            groups.get(key)!.push(eq);
          });
          const sorted: EquipmentExportData[] = [];
          order.forEach(key => {
            const group = groups.get(key)!;
            group.sort(sortFn);
            sorted.push(...group);
          });
          equipmentData.length = 0;
          equipmentData.push(...sorted);
        }
      }
      const filename = customFilename.trim() || generateFilename(startDate, endDate, mode === 'single');
      
      if (fileFormat === 'xlsx') {
        generatePublicExcelWithProduction(
          productionData,
          equipmentData,
          allowedFields,
          { start: dateStart, end: dateEnd },
          linkName,
          filename
        );
      } else {
        generatePublicPDF(
          productionData,
          equipmentData,
          allowedFields,
          { start: dateStart, end: dateEnd },
          linkName,
          filename
        );
      }
      
      if (!hideWhatsAppCopy && (productionData.length > 0 || equipmentData.length > 0)) {
        const message = generateWhatsAppMessage(productionData, equipmentData);
        try {
          await navigator.clipboard.writeText(message);
          setMessageCopied(true);
          toast({
            title: 'File Berhasil Diunduh',
            description: 'Pesan untuk WhatsApp sudah disalin ke clipboard',
          });
          setTimeout(() => setMessageCopied(false), 3000);
        } catch (err) {
          console.error('Failed to copy message:', err);
          toast({
            title: 'File Berhasil Diunduh',
            description: 'Pesan untuk WhatsApp gagal disalin',
          });
        }
      } else if (hideWhatsAppCopy) {
        toast({ title: 'File Berhasil Diunduh' });
      }
      
      onOpenChange(false);
    } catch (err) {
      console.error('Export error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="h-5 w-5" />
            Export Data
          </DialogTitle>
          <DialogDescription>
            Download data operasi dalam format Excel atau PDF
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-4">
          {/* Mode Selection */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">Mode Export</Label>
            <RadioGroup value={mode} onValueChange={(v) => setMode(v as 'single' | 'range')}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="single" id="single" />
                <Label htmlFor="single" className="font-normal cursor-pointer">
                  Tanggal Ini ({format(parseISO(currentDate), 'dd MMM yyyy', { locale: idLocale })} - Shift {currentShift === 'pagi' ? 'Pagi' : 'Malam'})
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="range" id="range" />
                <Label htmlFor="range" className="font-normal cursor-pointer">
                  Rentang Tanggal
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Date Range Picker (conditional) */}
          {mode === 'range' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-xs">Dari</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !startDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {startDate ? format(startDate, 'dd/MM/yy') : 'Pilih'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={startDate}
                      onSelect={(d) => d && setStartDate(d)}
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Sampai</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !endDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {endDate ? format(endDate, 'dd/MM/yy') : 'Pilih'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={endDate}
                      onSelect={(d) => d && setEndDate(d)}
                      disabled={(date) => date < startDate}
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          )}

          {/* Format Selection */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">Format File</Label>
            <RadioGroup value={fileFormat} onValueChange={(v) => setFileFormat(v as 'xlsx' | 'pdf')}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="pdf" id="pdf" />
                <Label htmlFor="pdf" className="font-normal cursor-pointer flex items-center gap-2">
                  <FileText className="h-4 w-4 text-red-600" />
                  PDF
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="xlsx" id="xlsx" />
                <Label htmlFor="xlsx" className="font-normal cursor-pointer flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-green-600" />
                  Excel (.xlsx)
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Data Selection - only show available options */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">Data yang Di-export</Label>
            <div className="space-y-2">
              {hasProductionFields && (
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="exportProduction"
                    checked={exportProduction}
                    onCheckedChange={(checked) => setExportProduction(!!checked)}
                  />
                  <Label htmlFor="exportProduction" className="font-normal cursor-pointer">
                    Data Produksi (Mining, Washing, Barging)
                  </Label>
                </div>
              )}
              {hasEquipmentFields && (
                <>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="exportEquipment"
                      checked={exportEquipment}
                      onCheckedChange={(checked) => setExportEquipment(!!checked)}
                    />
                    <Label htmlFor="exportEquipment" className="font-normal cursor-pointer">
                      {equipmentLabel}
                    </Label>
                  </div>
                  {/* Support units checkbox - only for fuel links when equipment is checked */}
                  {linkType === 'fuel' && exportEquipment && (
                    <div className="flex items-center space-x-2 ml-6">
                      <Checkbox
                        id="includeSupportUnits"
                        checked={includeSupportUnits}
                        onCheckedChange={(checked) => setIncludeSupportUnits(!!checked)}
                      />
                      <Label htmlFor="includeSupportUnits" className="font-normal cursor-pointer text-sm text-muted-foreground">
                        Termasuk Unit Pendukung
                      </Label>
                    </div>
                  )}
                 </>
               )}
               {/* Catatan Harian checkbox - only for production links */}
               {linkType !== 'fuel' && linkType !== 'hm_km' && (
                 <div className="flex items-center space-x-2">
                   <Checkbox
                     id="exportNotes"
                     checked={exportNotes}
                     onCheckedChange={(checked) => setExportNotes(!!checked)}
                   />
                   <Label htmlFor="exportNotes" className="font-normal cursor-pointer">
                     Catatan Harian
                   </Label>
                 </div>
               )}
               {/* Data Cuaca checkbox - only for production links */}
               {linkType !== 'fuel' && linkType !== 'hm_km' && (
                 <div className="flex items-center space-x-2">
                   <Checkbox
                     id="exportWeather"
                     checked={exportWeather}
                     onCheckedChange={(checked) => setExportWeather(!!checked)}
                   />
                   <Label htmlFor="exportWeather" className="font-normal cursor-pointer">
                     Data Cuaca
                   </Label>
                 </div>
               )}
             </div>
           </div>

          {/* Filename Input */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Nama File</Label>
            <Input
              value={customFilename}
              onChange={(e) => setCustomFilename(e.target.value)}
              placeholder="Nama file..."
              className="text-sm"
            />
          </div>

          {/* Preview */}
          {mode === 'range' && (
            <div className="bg-muted/50 rounded-lg p-3 text-sm text-muted-foreground">
              Preview: {previewCount.days} hari, maksimal {previewCount.shifts} shift
            </div>
          )}

          {/* WhatsApp Message Preview - only for admin */}
          {!hideWhatsAppCopy && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm">
              <p className="text-xs font-medium text-green-800 mb-1 flex items-center gap-1">
                {messageCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                Pesan WhatsApp akan ter-copy otomatis
              </p>
              <p className="text-xs text-green-700">
                Setelah download, pesan profesional untuk dikirim ke grup akan tersalin ke clipboard
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button 
            onClick={handleExport} 
            disabled={isExporting || (!exportProduction && !exportEquipment)}
            className="gap-2"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Download {fileFormat.toUpperCase()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
