import { useState, useEffect, useCallback, useMemo } from 'react';
import { parseWeatherString, WEATHER_CONFIG } from '@/components/operation-log/WeatherTimeline';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { parseIndonesianNumber } from '@/lib/indonesianNumber';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import {
  CheckCircle2,
  Loader2,
  Factory,
  Fuel,
  Wrench,
  CloudSun,
  FileText,
  Edit3,
  Pickaxe,
  Droplets,
  Ship,
  Package,
  CalendarIcon,
  Download,
  User,
  Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

import { usePublicLink } from '@/hooks/useShareableLinks';
import { useEquipmentTemplates, useCategorySettings } from '@/hooks/useOperationLogs';
import { SHIFT_INFO } from '@/types/shareableLink';
import type { EquipmentPreset } from '@/types/shareableLink';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { generatePublicExcel, type PublicExportMode } from '@/utils/publicExport';
import { useToast } from '@/hooks/use-toast';
import { PublicExportDialog } from '@/components/operation-log/PublicExportDialog';

// Existing equipment log entry (same as in PublicSubmitForm)
interface ExistingEquipmentLog {
  equipment_name: string;
  equipment_code: string | null;
  operator_name: string | null;
  hm_start: number | null;
  hm_end: number | null;
  km_start: number | null;
  km_end: number | null;
  fuel_filled: number | null;
  status: string | null;
  is_production: boolean | null;
  fuel_hm_end: number | null;
  fuel_km_end: number | null;
  fuel_fill_start_time: string | null;
  fuel_fill_end_time: string | null;
  hm_pending: boolean | null;
  km_pending: boolean | null;
  fuel_pending: boolean | null;
}

interface ExistingOperationData {
  mining_volume?: number;
  washing_volume?: number;
  barging_volume?: number;
  stock_ore?: number;
  fuel_stock_start?: number;
  fuel_stock_end?: number;
  fuel_added?: number;
  weather?: string;
  notes?: string;
}

interface PitBreakdownEntry {
  pitName: string;
  volume: string | number;
}

const extractPresets = (allowedFields: string[]): EquipmentPreset[] => {
  const presetField = allowedFields.find(f => f.startsWith('__equipment_presets__'));
  if (!presetField) return [];
  try {
    return JSON.parse(presetField.replace('__equipment_presets__', ''));
  } catch {
    return [];
  }
};

// Non-production categories (hardcoded fallback when RLS blocks)
const NON_PRODUCTION_CATEGORIES = [
  'Wheel Loader (WL)',
  'Kendaraan Mobil Roda 4',
  'Kendaraan Motor Roda 2',
  'Lainnya',
  'UNIT TAMBAHAN',
];

const PublicCardViewsOnly = () => {
  const { code } = useParams<{ code: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { link, isLoading: linkLoading, error: linkError } = usePublicLink(code || '');
  const { toast } = useToast();
  const { data: categorySettings } = useCategorySettings();
  const { data: allTemplates = [] } = useEquipmentTemplates();

  const urlDate = searchParams.get('date');
  const urlShift = searchParams.get('shift');
  const date = urlDate || format(new Date(), 'yyyy-MM-dd');
  const shift = (urlShift === 'malam' ? 'malam' : urlShift === 'pagi' ? 'pagi' : 'pagi') as 'pagi' | 'malam';
  const [hasAutoNavigated, setHasAutoNavigated] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [existingData, setExistingData] = useState<ExistingOperationData | null>(null);
  const [existingEquipmentLogs, setExistingEquipmentLogs] = useState<ExistingEquipmentLog[]>([]);
  const [existingAutoNotes, setExistingAutoNotes] = useState('');
  const [existingPitBreakdowns, setExistingPitBreakdowns] = useState<{
    mining: PitBreakdownEntry[];
    washing: PitBreakdownEntry[];
    barging: PitBreakdownEntry[];
  }>({ mining: [], washing: [], barging: [] });
  const [cardviewSort, setCardviewSort] = useState('default');
  const [hasApprovedData, setHasApprovedData] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [submitterName, setSubmitterName] = useState<string | null>(null);
  const [showExportDialog, setShowExportDialog] = useState(false);

  const linkType = useMemo((): string => {
    if (!link) return 'full';
    const typeField = link.allowed_fields.find(f => f.startsWith('__link_type__'));
    if (typeField) return typeField.replace('__link_type__', '');
    if (link.link_type && link.link_type !== 'full') return link.link_type;
    return 'full';
  }, [link]);

  // Reconcile presets with live templates (same logic as PublicSubmitForm)
  const equipmentPresets = useMemo(() => {
    if (!link) return [];
    const presetsFromLink = extractPresets(link.allowed_fields);
    
    if (presetsFromLink.length > 0) {
      const correctedPresets = presetsFromLink.map(preset => {
        const template = allTemplates.find(t => 
          t.equipment_name === preset.equipment_name && 
          (t.equipment_code || '') === (preset.equipment_code || '')
        );
        let corrected = { ...preset };
        if (template) {
          corrected.uses_hm = template.uses_hm !== false;
          corrected.uses_km = template.uses_km === true;
          corrected.uses_fuel = template.uses_fuel !== false;
          corrected.uses_operator = (template as any).uses_operator !== false;
        }
        if (categorySettings && categorySettings.length > 0) {
          const categorySetting = categorySettings.find(cs => cs.category_name === preset.category);
          if (categorySetting) {
            corrected.is_production = categorySetting.is_production;
            return corrected;
          }
        }
        if (preset.category && NON_PRODUCTION_CATEGORIES.includes(preset.category)) {
          corrected.is_production = false;
        }
        return corrected;
      });
      
      // Append NEW active templates not in preset list
      const existingKeys = new Set(correctedPresets.map(p => `${p.equipment_name}|${p.equipment_code || ''}`));
      const newFromTemplates: EquipmentPreset[] = allTemplates
        .filter(t => t.is_active !== false)
        .filter(t => !existingKeys.has(`${t.equipment_name}|${t.equipment_code || ''}`))
        .map(t => {
          const categorySetting = categorySettings?.find(cs => cs.category_name === t.category);
          const isProduction = categorySetting 
            ? categorySetting.is_production 
            : (t.uses_hm !== false || t.uses_km === true);
          return {
            equipment_name: t.equipment_name,
            equipment_code: t.equipment_code || '',
            uses_hm: t.uses_hm !== false,
            uses_km: t.uses_km === true,
            uses_fuel: t.uses_fuel !== false,
            uses_operator: (t as any).uses_operator !== false,
            vendor: t.vendor || undefined,
            category: t.category || undefined,
            is_production: isProduction,
          };
        });
      
      // Remove presets whose templates are no longer active
      const activeKeys = new Set(allTemplates.filter(t => t.is_active !== false).map(t => `${t.equipment_name}|${t.equipment_code || ''}`));
      const filteredPresets = correctedPresets.filter(p => activeKeys.has(`${p.equipment_name}|${p.equipment_code || ''}`));
      
      return [...filteredPresets, ...newFromTemplates];
    }
    
    // Fallback to all templates
    if (allTemplates.length > 0) {
      return allTemplates
        .filter(t => t.is_active !== false)
        .map(t => {
          const categorySetting = categorySettings?.find(cs => cs.category_name === t.category);
          const isProduction = categorySetting 
            ? categorySetting.is_production 
            : (t.uses_hm !== false || t.uses_km === true);
          return {
            equipment_name: t.equipment_name,
            equipment_code: t.equipment_code || '',
            uses_hm: t.uses_hm !== false,
            uses_km: t.uses_km === true,
            uses_fuel: t.uses_fuel !== false,
            vendor: t.vendor || undefined,
            category: t.category || undefined,
            is_production: isProduction,
          };
        });
    }
    
    return [];
  }, [link, allTemplates, categorySettings]);

  // Count production presets vs all presets (live from templates)
  const productionPresetsCount = useMemo(() => {
    return equipmentPresets.filter(p => p.is_production !== false).length;
  }, [equipmentPresets]);

  const nonProductionPresetsCount = useMemo(() => {
    return equipmentPresets.filter(p => p.is_production === false).length;
  }, [equipmentPresets]);

  const allPresetsCount = equipmentPresets.length;

  // Section visibility based on linkType
  const showProduction = linkType === 'production' || linkType === 'full';
  const showFuelStok = linkType === 'full';
  const showEquipment = linkType !== 'production';
  const showCuaca = linkType === 'production' || linkType === 'full';
  const showCatatan = linkType === 'production' || linkType === 'full';
  const showCatatanSistem = linkType === 'production' || linkType === 'full' || linkType === 'fuel';

  // Fetch data
  const fetchData = useCallback(async () => {
    if (!link) return;
    setIsLoading(true);
    try {
      // Parallel fetch: approved submission + operation_logs at the same time
      const [approvedSubResult, opLogResult] = await Promise.all([
        supabase
          .from('pending_submissions')
          .select('id, equipment_data, data, submitted_by_name')
          .eq('link_id', link.id)
          .eq('date', date)
          .eq('shift', shift)
          .eq('status', 'approved')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('operation_logs')
          .select('*')
          .eq('date', date)
          .eq('shift', shift)
          .is('deleted_at', null)
          .maybeSingle(),
      ]);

      const approvedSub = approvedSubResult.data;
      const opLog = opLogResult.data;

      if (!opLog && !approvedSub) {
        setHasApprovedData(false);
        setExistingData(null);
        setExistingEquipmentLogs([]);
        setSubmitterName(null);
        setIsLoading(false);
        navigate(`/submit/${code}?date=${date}&shift=${shift}`, { replace: true });
        return;
      }

      // Check if opLog exists but has all zeroed/null values (after a "Kosongkan" clear)
      if (opLog && !approvedSub) {
        const hasProductionData = (opLog.mining_volume != null && opLog.mining_volume > 0) ||
          (opLog.washing_volume != null && opLog.washing_volume > 0) ||
          (opLog.barging_volume != null && opLog.barging_volume > 0);
        const hasFuelData = (opLog.fuel_stock_start != null && opLog.fuel_stock_start > 0) ||
          (opLog.fuel_stock_end != null && opLog.fuel_stock_end > 0) ||
          (opLog.fuel_added != null && opLog.fuel_added > 0);
        const hasNotes = opLog.notes != null && opLog.notes.trim().length > 0 && 
          !opLog.notes.match(/^\[Weather Timeline:.*?\]$/);
        const hasWeather = opLog.weather != null && opLog.weather.trim().length > 0;
        
        // Check equipment logs
        const { data: eqCheck } = await supabase
          .from('equipment_logs')
          .select('id, operator_name, hm_start, hm_end, km_start, km_end, fuel_filled')
          .eq('operation_log_id', opLog.id)
          .limit(1);
        const hasEquipment = eqCheck && eqCheck.some(e => 
          (e.operator_name && e.operator_name.trim()) ||
          (e.hm_start != null && e.hm_start > 0) ||
          (e.hm_end != null && e.hm_end > 0) ||
          (e.km_start != null && e.km_start > 0) ||
          (e.km_end != null && e.km_end > 0) ||
          (e.fuel_filled != null && e.fuel_filled > 0)
        );
        
        if (!hasProductionData && !hasFuelData && !hasNotes && !hasWeather && !hasEquipment) {
          setHasApprovedData(false);
          setExistingData(null);
          setExistingEquipmentLogs([]);
          setSubmitterName(null);
          setIsLoading(false);
          navigate(`/submit/${code}?date=${date}&shift=${shift}`, { replace: true });
          return;
        }
      }

      setHasApprovedData(true);
      setSubmitterName(approvedSub?.submitted_by_name || null);

      if (opLog) {
        // Parallel fetch: equipment logs + stock ore (for pagi) at the same time
        const equipLogsPromise = supabase.from('equipment_logs').select('*').eq('operation_log_id', opLog.id);
        const malamLogPromise = shift === 'pagi'
          ? supabase.from('operation_logs').select('stock_ore')
              .eq('date', date).eq('shift', 'malam').is('deleted_at', null)
              .order('created_at', { ascending: false }).limit(1).maybeSingle()
          : Promise.resolve({ data: null });
        const [equipLogsResult, malamLogResult] = await Promise.all([equipLogsPromise, malamLogPromise]);
        
        let stockOreValue = opLog.stock_ore;
        if (shift === 'pagi' && malamLogResult?.data?.stock_ore != null) {
          stockOreValue = (malamLogResult.data as any).stock_ore;
        }
        
        setExistingData({
          mining_volume: opLog.mining_volume,
          washing_volume: opLog.washing_volume,
          barging_volume: opLog.barging_volume,
          stock_ore: stockOreValue,
          fuel_stock_start: opLog.fuel_stock_start,
          fuel_stock_end: opLog.fuel_stock_end,
          fuel_added: opLog.fuel_added,
          weather: opLog.weather,
          notes: opLog.notes,
        });
        setExistingAutoNotes(opLog.auto_notes || '');

        const parsePB = (raw: any) => {
          if (!raw) return [];
          try {
            const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (Array.isArray(data)) return data.map((item: any) => ({
              pitName: item.pitName || item.pit_name || '',
              volume: typeof item.volume === 'number' 
                ? item.volume.toLocaleString('id-ID', { maximumFractionDigits: 3 })
                : (item.volume || ''),
            }));
            return [];
          } catch { return []; }
        };
        setExistingPitBreakdowns({
          mining: parsePB(opLog.mining_pit_breakdown),
          washing: parsePB(opLog.washing_pit_breakdown),
          barging: parsePB(opLog.barging_pit_breakdown),
        });

        const equipLogs = equipLogsResult?.data;

        if (equipLogs && equipLogs.length > 0) {
          const meaningfulLogs = equipLogs.filter(e => {
            const hasRealData = 
              (e.operator_name && e.operator_name.trim()) ||
              (e.hm_start != null && e.hm_start > 0) ||
              (e.hm_end != null && e.hm_end > 0) ||
              (e.km_start != null && e.km_start > 0) ||
              (e.km_end != null && e.km_end > 0) ||
              (e.fuel_filled != null && e.fuel_filled > 0) ||
              (e as any).hm_pending === true || (e as any).km_pending === true || (e as any).fuel_pending === true;
            
            // breakdown/maintenance/operasi are meaningful even without data
            const isMeaningfulStatus = e.status === 'breakdown' || e.status === 'maintenance' || e.status === 'operasi';
            
            return hasRealData || isMeaningfulStatus;
          });

          let fuelEnrichMap: Record<string, any> = {};
          try {
            const { data: latestSub } = await supabase
              .from('pending_submissions')
              .select('equipment_data')
              .eq('link_id', link.id)
              .eq('date', date)
              .eq('shift', shift)
              .in('status', ['approved', 'pending'])
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();
            if (latestSub?.equipment_data) {
              const eqArr = Array.isArray(latestSub.equipment_data) ? latestSub.equipment_data : [];
              (eqArr as any[]).forEach((peq: any) => {
                const key = peq.equipment_code || peq.equipment_name;
                if (key && (peq.fuel_hm_end || peq.fuel_km_end || peq.fuel_fill_start_time)) {
                  fuelEnrichMap[key] = {
                    fuel_hm_end: peq.fuel_hm_end ?? undefined,
                    fuel_km_end: peq.fuel_km_end ?? undefined,
                    fuel_fill_start_time: peq.fuel_fill_start_time ?? undefined,
                    fuel_fill_end_time: peq.fuel_fill_end_time ?? undefined,
                  };
                }
              });
            }
          } catch {}
          
          setExistingEquipmentLogs(meaningfulLogs.map(e => {
            const key = e.equipment_code || e.equipment_name;
            const enrich = fuelEnrichMap[key];
            return {
              equipment_name: e.equipment_name,
              equipment_code: e.equipment_code,
              operator_name: e.operator_name,
              hm_start: e.hm_start,
              hm_end: e.hm_end,
              km_start: e.km_start,
              km_end: e.km_end,
              fuel_filled: e.fuel_filled,
              status: e.status,
              is_production: e.is_production,
              fuel_hm_end: enrich?.fuel_hm_end ?? null,
              fuel_km_end: enrich?.fuel_km_end ?? null,
              fuel_fill_start_time: enrich?.fuel_fill_start_time ?? null,
              fuel_fill_end_time: enrich?.fuel_fill_end_time ?? null,
              hm_pending: (e as any).hm_pending ?? null,
              km_pending: (e as any).km_pending ?? null,
              fuel_pending: (e as any).fuel_pending ?? null,
            };
          }));
        } else {
          setExistingEquipmentLogs([]);
        }
      } else if (approvedSub) {
        const subData = (approvedSub.data as any) || {};
        setExistingData({
          mining_volume: subData.mining_volume,
          washing_volume: subData.washing_volume,
          barging_volume: subData.barging_volume,
          stock_ore: subData.stock_ore,
          fuel_stock_start: subData.fuel_stock_start,
          fuel_stock_end: subData.fuel_stock_end,
          fuel_added: subData.fuel_added,
          weather: subData.weather,
          notes: subData.notes,
        });

        const approvedEqArr = Array.isArray(approvedSub.equipment_data) ? approvedSub.equipment_data : [];
        setExistingEquipmentLogs((approvedEqArr as any[])
          .filter((peq: any) => peq.equipment_name?.trim())
          .map((peq: any) => ({
            equipment_name: peq.equipment_name || '',
            equipment_code: peq.equipment_code || null,
            operator_name: peq.operator_name || null,
            hm_start: peq.hm_start ?? null,
            hm_end: peq.hm_end ?? null,
            km_start: peq.km_start ?? null,
            km_end: peq.km_end ?? null,
            fuel_filled: peq.fuel_used ?? null,
            status: peq.status || null,
            is_production: peq.is_production ?? null,
            fuel_hm_end: peq.fuel_hm_end ?? null,
            fuel_km_end: peq.fuel_km_end ?? null,
            fuel_fill_start_time: peq.fuel_fill_start_time ?? null,
            fuel_fill_end_time: peq.fuel_fill_end_time ?? null,
            hm_pending: peq.hm_pending ?? null,
            km_pending: peq.km_pending ?? null,
            fuel_pending: peq.fuel_pending ?? null,
          })));
      }
    } catch (err) {
      console.error('Error fetching card view data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [link, date, shift, code, navigate]);

  useEffect(() => {
    if (link) fetchData();
  }, [link, date, shift, fetchData]);

  // Auto-navigate to last approved date for this specific link on first visit
  // Validates that operation_logs still exists (not deleted)
  useEffect(() => {
    if (!link || hasAutoNavigated || urlDate) return;
    
    const fetchLastApproved = async () => {
      // Get recent approved submissions for this link
      const { data: approvedList } = await supabase
        .from('pending_submissions')
        .select('date, shift')
        .eq('link_id', link.id)
        .eq('status', 'approved')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(20);
      
      if (approvedList && approvedList.length > 0) {
        // Check each candidate to see if operation_logs still exists
        for (const candidate of approvedList) {
          const { data: opLog } = await supabase
            .from('operation_logs')
            .select('id')
            .eq('date', candidate.date)
            .eq('shift', candidate.shift)
            .is('deleted_at', null)
            .limit(1)
            .maybeSingle();
          
          if (opLog) {
            setHasAutoNavigated(true);
            setSearchParams({ date: candidate.date, shift: candidate.shift }, { replace: true });
            return;
          }
        }
      }
      
      // Fallback: navigate to latest operation_logs entry
      const { data: latestLog } = await supabase
        .from('operation_logs')
        .select('date, shift')
        .is('deleted_at', null)
        .order('date', { ascending: false })
        .order('shift', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (latestLog) {
        setHasAutoNavigated(true);
        setSearchParams({ date: latestLog.date, shift: latestLog.shift }, { replace: true });
      } else {
        setHasAutoNavigated(true);
      }
    };
    
    fetchLastApproved();
  }, [link, hasAutoNavigated, urlDate, setSearchParams]);

  // Realtime subscription for live updates from /tools/operation-log edits
  useEffect(() => {
    if (!link) return;
    
    const channel = supabase
      .channel(`public-cards-${date}-${shift}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'operation_logs',
        filter: `date=eq.${date}`,
      }, (payload) => {
        const record = payload.new as any;
        if (record && record.shift === shift && !record.deleted_at) {
          fetchData();
        }
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'equipment_logs',
      }, () => {
        // Equipment changed, refresh
        fetchData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [link, date, shift, fetchData]);

  const handleMintaPerubahan = () => {
    navigate(`/submit/${code}?date=${date}&shift=${shift}&revision=true`);
  };

  const handleDateChange = (newDate: Date | undefined) => {
    if (!newDate) return;
    const formatted = format(newDate, 'yyyy-MM-dd');
    setSearchParams({ date: formatted, shift });
    setCalendarOpen(false);
  };

  const handleShiftChange = (newShift: string) => {
    setSearchParams({ date, shift: newShift });
  };

  const handleDownload = useCallback(async () => {
    if (!existingEquipmentLogs || existingEquipmentLogs.length === 0) {
      toast({ title: 'Tidak ada data', description: 'Tidak ada data alat untuk diunduh', variant: 'destructive' });
      return;
    }
    setIsDownloading(true);
    try {
      generatePublicExcel(
        existingEquipmentLogs.map(eq => ({
          ...eq,
          uses_hm: true,
          uses_km: eq.km_start != null || eq.km_end != null,
          uses_fuel: true,
        })),
        linkType as PublicExportMode,
        date,
        shift,
        link?.name || 'data'
      );
    } catch (err) {
      console.error('Download error:', err);
      toast({ title: 'Gagal download', description: 'Terjadi kesalahan saat mengunduh data', variant: 'destructive' });
    } finally {
      setIsDownloading(false);
    }
  }, [existingEquipmentLogs, linkType, date, shift, link?.name, toast]);

  if (linkLoading || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-green-400" />
          <p className="text-sm text-slate-400">Memuat data...</p>
        </div>
      </div>
    );
  }

  if (linkError || !link) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <p className="text-muted-foreground">Link tidak ditemukan atau sudah tidak aktif.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Sort equipment
  let sortedEquipmentLogs = [...existingEquipmentLogs].sort((a, b) => {
    const presetA = equipmentPresets.findIndex(p => (p.equipment_code || p.equipment_name) === (a.equipment_code || a.equipment_name));
    const presetB = equipmentPresets.findIndex(p => (p.equipment_code || p.equipment_name) === (b.equipment_code || b.equipment_name));
    return (presetA >= 0 ? presetA : 9999) - (presetB >= 0 ? presetB : 9999);
  });

  if (cardviewSort !== 'default') {
    sortedEquipmentLogs = [...sortedEquipmentLogs].sort((a, b) => {
      const getHmTotal = (eq: typeof a) => {
        if (eq.hm_start == null || eq.hm_end == null) return 0;
        return Math.max(0, eq.hm_end - eq.hm_start);
      };
      const getKmTotal = (eq: typeof a) => {
        if (eq.km_start == null || eq.km_end == null) return 0;
        return Math.max(0, eq.km_end - eq.km_start);
      };
      switch (cardviewSort) {
        case 'hm_desc': return getHmTotal(b) - getHmTotal(a);
        case 'hm_asc': return getHmTotal(a) - getHmTotal(b);
        case 'km_desc': return getKmTotal(b) - getKmTotal(a);
        case 'km_asc': return getKmTotal(a) - getKmTotal(b);
        case 'operator_az': return (a.operator_name || '').localeCompare(b.operator_name || '', 'id');
        case 'name_az': return (a.equipment_name || '').localeCompare(b.equipment_name || '', 'id');
        case 'fuel_desc': return (b.fuel_filled || 0) - (a.fuel_filled || 0);
        default: return 0;
      }
    });
  }

  // Equipment count label based on linkType - use live template counts
  const getEquipmentCountLabel = (filledCount: number, section?: 'production' | 'support') => {
    if (linkType === 'hm_km') {
      return `Alat (${filledCount} dari ${productionPresetsCount} unit produksi)`;
    }
    if (linkType === 'fuel') {
      if (section === 'support') {
        return `Alat Pendukung (${filledCount} dari ${nonProductionPresetsCount} unit)`;
      }
      return `BBM Alat Produksi (${filledCount} dari ${productionPresetsCount} unit)`;
    }
    return `Alat (${filledCount} unit)`;
  };

  const renderTimesheetTable = (eqList: ExistingEquipmentLog[], title: string, startNum: number = 1) => {
    if (eqList.length === 0) return null;
    const hmkmHasKm = eqList.some(eq =>
      (eq.km_start != null && eq.km_start > 0) || (eq.km_end != null && eq.km_end > 0) || eq.km_pending
    );
    return (
      <div>
        <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2 flex items-center gap-1">
          <Wrench className="h-3 w-3" /> {getEquipmentCountLabel(eqList.length)}
        </p>
        <div className="bg-white rounded-lg border border-green-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-green-50">
                  <th className="text-center py-1.5 px-1.5 font-semibold text-green-700 w-8">No</th>
                  <th className="text-left py-1.5 px-2 font-semibold text-green-700">Alat</th>
                  <th className="text-left py-1.5 px-2 font-semibold text-green-700">Kode</th>
                  <th className="text-left py-1.5 px-2 font-semibold text-green-700">Operator</th>
                   <th className="text-right py-1.5 px-1.5 font-semibold text-green-700 whitespace-nowrap">HM Awal</th>
                   <th className="text-right py-1.5 px-1.5 font-semibold text-green-700 whitespace-nowrap">HM Akhir</th>
                   <th className="text-right py-1.5 px-1.5 font-semibold text-green-700 whitespace-nowrap">Total</th>
                   {hmkmHasKm && (
                     <>
                       <th className="text-right py-1.5 px-1.5 font-semibold text-green-700 whitespace-nowrap">KM Awal</th>
                       <th className="text-right py-1.5 px-1.5 font-semibold text-green-700 whitespace-nowrap">KM Akhir</th>
                       <th className="text-right py-1.5 px-1.5 font-semibold text-green-700 whitespace-nowrap">Total</th>
                    </>
                  )}
                  <th className="text-center py-1.5 px-2 font-semibold text-green-700">Status</th>
                </tr>
              </thead>
              <tbody>
                {eqList.map((eq, idx) => {
                  const hmTotal = (eq.hm_end != null && eq.hm_start != null) ? (eq.hm_end - eq.hm_start) : null;
                  const kmTotal = (eq.km_end != null && eq.km_start != null) ? (eq.km_end - eq.km_start) : null;
                  return (
                    <tr key={idx} className={cn("border-t border-green-100", idx % 2 === 0 ? "bg-white" : "bg-green-50/30")}>
                      <td className="py-1 px-1.5 text-center text-slate-500">{startNum + idx}</td>
                      <td className="py-1 px-2 font-medium text-slate-800">{eq.equipment_name}</td>
                      <td className="py-1 px-2 text-slate-600">{eq.equipment_code || '-'}</td>
                      <td className="py-1 px-2 text-slate-700">{eq.operator_name || '-'}</td>
                      <td className="py-1 px-1.5 text-right text-slate-700">
                        {eq.hm_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.hm_start != null && eq.hm_start > 0 ? Number(eq.hm_start).toLocaleString('id-ID') : '-')}
                      </td>
                      <td className="py-1 px-1.5 text-right text-slate-700">
                        {eq.hm_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.hm_end != null && eq.hm_end > 0 ? Number(eq.hm_end).toLocaleString('id-ID') : '-')}
                      </td>
                      <td className="py-1 px-1.5 text-right font-semibold text-slate-800">
                        {eq.hm_pending ? <span className="text-yellow-600 italic">pending</span> : (hmTotal != null && hmTotal > 0 ? hmTotal.toLocaleString('id-ID', { maximumFractionDigits: 1 }) : '-')}
                      </td>
                      {hmkmHasKm && (
                        <>
                          <td className="py-1 px-1.5 text-right text-slate-700">
                            {eq.km_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.km_start != null && eq.km_start > 0 ? Number(eq.km_start).toLocaleString('id-ID') : '-')}
                          </td>
                          <td className="py-1 px-1.5 text-right text-slate-700">
                            {eq.km_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.km_end != null && eq.km_end > 0 ? Number(eq.km_end).toLocaleString('id-ID') : '-')}
                          </td>
                          <td className="py-1 px-1.5 text-right font-semibold text-slate-800">
                            {eq.km_pending ? <span className="text-yellow-600 italic">pending</span> : (kmTotal != null && kmTotal > 0 ? kmTotal.toLocaleString('id-ID') : '-')}
                          </td>
                        </>
                      )}
                      <td className="py-1 px-2 text-center">
                        <Badge variant="outline" className={cn(
                          "text-[9px] px-1.5 py-0",
                          eq.status === 'operasi' && "text-green-700 border-green-300",
                          eq.status === 'standby' && "text-slate-500 border-slate-300",
                          eq.status === 'breakdown' && "text-red-600 border-red-300",
                          eq.status === 'maintenance' && "text-amber-600 border-amber-300",
                        )}>
                          {eq.status || '-'}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
                {/* TOTAL Row */}
                {(() => {
                  const totalHM = eqList.reduce((sum, eq) => {
                    if (eq.hm_pending) return sum;
                    const t = (eq.hm_end != null && eq.hm_start != null) ? (eq.hm_end - eq.hm_start) : 0;
                    return sum + (t > 0 ? t : 0);
                  }, 0);
                  const totalKM = eqList.reduce((sum, eq) => {
                    if (eq.km_pending) return sum;
                    const t = (eq.km_end != null && eq.km_start != null) ? (eq.km_end - eq.km_start) : 0;
                    return sum + (t > 0 ? t : 0);
                  }, 0);
                  return (
                    <tr className="border-t-2 border-green-300 bg-green-50 font-bold">
                      <td colSpan={3} className="py-1.5 px-2 text-right text-green-800 uppercase text-[10px] tracking-wider">TOTAL</td>
                      <td className="py-1.5 px-2 text-slate-500 text-[10px]">{eqList.length} unit</td>
                      <td className="py-1.5 px-1.5 text-right text-slate-400">-</td>
                      <td className="py-1.5 px-1.5 text-right text-slate-400">-</td>
                      <td className="py-1.5 px-1.5 text-right text-green-800">{totalHM > 0 ? totalHM.toLocaleString('id-ID', { maximumFractionDigits: 1 }) : '-'}</td>
                      {hmkmHasKm && (
                        <>
                          <td className="py-1.5 px-1.5 text-right text-slate-400">-</td>
                          <td className="py-1.5 px-1.5 text-right text-slate-400">-</td>
                          <td className="py-1.5 px-1.5 text-right text-green-800">{totalKM > 0 ? totalKM.toLocaleString('id-ID') : '-'}</td>
                        </>
                      )}
                      <td className="py-1.5 px-2 text-center text-[9px] text-slate-400">-</td>
                    </tr>
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderFuelTableSection = (eqList: ExistingEquipmentLog[], sectionLabel: string, startNum: number = 1) => {
    if (eqList.length === 0) return null;

    const fuelHasHmData = eqList.some(eq => eq.fuel_hm_end != null && eq.fuel_hm_end > 0);
    const fuelHasKmData = eqList.some(eq => eq.fuel_km_end != null && eq.fuel_km_end > 0);
    const fuelHasTimeData = eqList.some(eq => eq.fuel_fill_start_time || eq.fuel_fill_end_time);

    return (
      <div>
        <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2 flex items-center gap-1">
          <Wrench className="h-3 w-3" /> {sectionLabel}
        </p>
        <div className="bg-white rounded-lg border border-green-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-green-50">
                  <th className="text-center py-1.5 px-1.5 font-semibold text-green-700 w-8">No</th>
                  <th className="text-left py-1.5 px-2 font-semibold text-green-700">Alat</th>
                  <th className="text-left py-1.5 px-2 font-semibold text-green-700">Kode</th>
                  {fuelHasTimeData && <th className="text-center py-1.5 px-2 font-semibold text-green-700 whitespace-nowrap">Jam Pengisian</th>}
                  {fuelHasHmData && <th className="text-right py-1.5 px-2 font-semibold text-green-700 whitespace-nowrap">HM Terakhir</th>}
                  {fuelHasKmData && <th className="text-right py-1.5 px-2 font-semibold text-green-700 whitespace-nowrap">KM Terakhir</th>}
                  <th className="text-right py-1.5 px-2 font-semibold text-green-700 whitespace-nowrap">BBM (L)</th>
                </tr>
              </thead>
              <tbody>
                {eqList.map((eq, idx) => (
                  <tr key={idx} className={cn("border-t border-green-100", idx % 2 === 0 ? "bg-white" : "bg-green-50/30")}>
                    <td className="py-1 px-1.5 text-center text-slate-500">{startNum + idx}</td>
                    <td className="py-1 px-2 font-medium text-slate-800">{eq.equipment_name}</td>
                    <td className="py-1 px-2 text-slate-600">{eq.equipment_code || '-'}</td>
                    {fuelHasTimeData && (
                      <td className="py-1 px-2 text-center text-slate-700">
                        {eq.fuel_fill_start_time || '-'}
                      </td>
                    )}
                    {fuelHasHmData && (
                      <td className="py-1 px-2 text-right text-slate-700">
                        {eq.fuel_hm_end != null && eq.fuel_hm_end > 0 ? Number(eq.fuel_hm_end).toLocaleString('id-ID') : '-'}
                      </td>
                    )}
                    {fuelHasKmData && (
                      <td className="py-1 px-2 text-right text-slate-700">
                        {eq.fuel_km_end != null && eq.fuel_km_end > 0 ? Number(eq.fuel_km_end).toLocaleString('id-ID') : '-'}
                      </td>
                    )}
                    <td className="py-1 px-2 text-right font-semibold text-slate-800">
                      {eq.fuel_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.fuel_filled ? Number(eq.fuel_filled).toLocaleString('id-ID') : '-')}
                    </td>
                  </tr>
                ))}
                {(() => {
                  const totalBBM = eqList.reduce((sum, eq) => sum + (eq.fuel_filled || 0), 0);
                  const colSpan = 3 + (fuelHasTimeData ? 1 : 0) + (fuelHasHmData ? 1 : 0) + (fuelHasKmData ? 1 : 0);
                  return totalBBM > 0 ? (
                    <tr className="border-t-2 border-green-300 bg-green-50 font-bold">
                      <td colSpan={colSpan} className="py-1.5 px-2 text-right text-green-800 uppercase text-[10px] tracking-wider">TOTAL BBM</td>
                      <td className="py-1.5 px-2 text-right text-green-800 whitespace-nowrap">{totalBBM.toLocaleString('id-ID')} L</td>
                    </tr>
                  ) : null;
                })()}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderEquipmentSection = () => {
    if (linkType === 'hm_km') {
      // Only show production equipment for timesheet
      const mainEquipment = sortedEquipmentLogs.filter(eq => {
        const isProduction = eq.is_production === true || (eq.is_production == null && (eq.hm_start != null || eq.hm_end != null));
        if (!isProduction) return false;
        return (eq.operator_name && eq.operator_name.trim()) ||
          (eq.hm_start != null && eq.hm_start > 0) ||
          (eq.hm_end != null && eq.hm_end > 0) ||
          (eq.km_start != null && eq.km_start > 0) ||
          (eq.km_end != null && eq.km_end > 0) ||
          eq.hm_pending || eq.km_pending ||
          eq.status === 'operasi';
      });
      if (mainEquipment.length === 0) return null;
      return renderTimesheetTable(mainEquipment, 'Alat');
    }

    if (linkType === 'fuel') {
      // Split into production + support for fuel view
      const filteredEquipment = sortedEquipmentLogs.filter(eq =>
        (eq.fuel_filled != null && eq.fuel_filled > 0) || eq.fuel_pending
      );
      const productionFuel = filteredEquipment.filter(eq => eq.is_production !== false);
      const supportFuel = filteredEquipment.filter(eq => eq.is_production === false);
      
      if (filteredEquipment.length === 0) return null;
      return (
        <div className="space-y-4">
          {renderFuelTableSection(productionFuel, getEquipmentCountLabel(productionFuel.length, 'production'))}
          {supportFuel.length > 0 && renderFuelTableSection(supportFuel, getEquipmentCountLabel(supportFuel.length, 'support'))}
        </div>
      );
    }

    // Full view
    const filteredEquipment = sortedEquipmentLogs.filter(eq =>
      (eq.operator_name && eq.operator_name.trim()) ||
      (eq.hm_start != null && eq.hm_start > 0) ||
      (eq.hm_end != null && eq.hm_end > 0) ||
      (eq.km_start != null && eq.km_start > 0) ||
      (eq.km_end != null && eq.km_end > 0) ||
      (eq.fuel_filled != null && eq.fuel_filled > 0) ||
      eq.hm_pending || eq.km_pending || eq.fuel_pending
    );
    if (filteredEquipment.length === 0) return null;

    return (
      <div>
        <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2 flex items-center gap-1">
          <Wrench className="h-3 w-3" /> {getEquipmentCountLabel(filteredEquipment.length)}
        </p>
        <div className="bg-white rounded-lg border border-green-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-green-50">
                  <th className="text-center py-1.5 px-1.5 font-semibold text-green-700 w-8">No</th>
                  <th className="text-left py-1.5 px-2 font-semibold text-green-700">Alat</th>
                  <th className="text-left py-1.5 px-2 font-semibold text-green-700">Operator</th>
                  <th className="text-right py-1.5 px-2 font-semibold text-green-700">HM Akhir</th>
                  <th className="text-right py-1.5 px-2 font-semibold text-green-700">BBM (L)</th>
                  <th className="text-center py-1.5 px-2 font-semibold text-green-700">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredEquipment.map((eq, idx) => (
                  <tr key={idx} className={cn("border-t border-green-100", idx % 2 === 0 ? "bg-white" : "bg-green-50/30")}>
                    <td className="py-1 px-1.5 text-center text-slate-500">{idx + 1}</td>
                    <td className="py-1 px-2 font-medium text-slate-800">{eq.equipment_name}</td>
                    <td className="py-1 px-2 text-slate-700">{eq.operator_name || '-'}</td>
                    <td className="py-1 px-2 text-right text-slate-700">
                      {eq.hm_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.hm_end ? Number(eq.hm_end).toLocaleString('id-ID') : '-')}
                    </td>
                    <td className="py-1 px-2 text-right text-slate-700">
                      {eq.fuel_pending ? <span className="text-yellow-600 italic">pending</span> : (eq.fuel_filled ? Number(eq.fuel_filled).toLocaleString('id-ID') : '-')}
                    </td>
                    <td className="py-1 px-2 text-center">
                      <Badge variant="outline" className={cn(
                        "text-[9px] px-1.5 py-0",
                        eq.status === 'operasi' && "text-green-700 border-green-300",
                        eq.status === 'standby' && "text-slate-500 border-slate-300",
                        eq.status === 'breakdown' && "text-red-600 border-red-300",
                        eq.status === 'maintenance' && "text-amber-600 border-amber-300",
                      )}>
                        {eq.status || '-'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // Get the link type label for the header
  const linkTypeLabel = linkType === 'hm_km' ? 'Timesheet' : linkType === 'fuel' ? 'BBM' : linkType === 'production' ? 'Produksi' : '';

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900">
      <div className="max-w-4xl mx-auto p-3 sm:p-6">
        {/* Header */}
        <div className="mb-4">
          <h1 className="text-lg font-bold text-white">{link.name}</h1>
          <p className="text-xs text-slate-400">
            {linkTypeLabel ? `Data ${linkTypeLabel} yang sudah disetujui` : 'Data yang sudah disetujui'}
          </p>
        </div>

        {/* Date/Shift Selector */}
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5 text-xs bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-white">
                <CalendarIcon className="h-3.5 w-3.5" />
                {format(new Date(date), 'dd MMM yyyy', { locale: idLocale })}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={new Date(date)}
                onSelect={handleDateChange}
                initialFocus
              />
            </PopoverContent>
          </Popover>

          <Select value={shift} onValueChange={handleShiftChange}>
            <SelectTrigger className="h-8 w-auto min-w-[120px] text-xs bg-slate-800 border-slate-600 text-slate-200">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pagi">Shift Pagi</SelectItem>
              <SelectItem value="malam">Shift Malam</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs ml-auto bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-white"
            onClick={() => setShowExportDialog(true)}
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </Button>
        </div>

        {/* Card View */}
        <Card className="border-2 border-green-400/50 bg-gradient-to-br from-green-50 to-emerald-50 shadow-xl shadow-green-900/10">
          <CardHeader className="py-3 pb-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-green-500 rounded-lg shadow-md">
                <CheckCircle2 className="h-4 w-4 text-white" />
              </div>
              <div className="flex-1">
                <CardTitle className="text-sm font-semibold text-green-800">
                  Hasil Input {linkTypeLabel || ''} — {format(new Date(date), 'dd MMM yyyy', { locale: idLocale })} {SHIFT_INFO[shift].label}
                </CardTitle>
                <CardDescription className="text-xs text-green-600">
                  Revisi? Klik "Edit Perubahan" di bawah.
                </CardDescription>
              </div>
            </div>
            {/* Submitter name */}
            {submitterName && (
              <div className="flex items-center gap-1.5 mt-1.5 pl-1">
                <User className="h-3 w-3 text-green-600" />
                <span className="text-[11px] text-green-700 font-medium">Pengisi: {submitterName}</span>
              </div>
            )}
          </CardHeader>
          <CardContent className="pt-0 pb-3 space-y-3">
            {/* Production Data Summary - only for production/full */}
            {showProduction && (existingData?.mining_volume != null || existingData?.washing_volume != null || existingData?.barging_volume != null || existingData?.stock_ore != null) && (
              <div>
                <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2 flex items-center gap-1">
                  <Factory className="h-3 w-3" /> Produksi
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {existingData?.mining_volume != null && (
                    <div className="bg-white rounded-lg p-2 text-center shadow-sm border border-green-200">
                      <p className="text-[10px] text-green-600 uppercase flex items-center justify-center gap-1"><Pickaxe className="h-2.5 w-2.5" /> Mining</p>
                      <p className="text-sm font-bold text-green-800">{Number(existingData.mining_volume).toLocaleString('id-ID')} <span className="text-[10px] font-normal">ton</span></p>
                      {existingPitBreakdowns.mining.length > 0 && (
                        <div className="mt-1 space-y-0.5">
                          {existingPitBreakdowns.mining.filter(p => p.pitName?.trim()).map((p, i) => (
                            <p key={i} className="text-[9px] text-slate-600">{p.pitName} {p.volume ? `(${typeof p.volume === 'string' ? p.volume : parseIndonesianNumber(String(p.volume)).toLocaleString('id-ID')} ton)` : ''}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {existingData?.washing_volume != null && (
                    <div className="bg-white rounded-lg p-2 text-center shadow-sm border border-green-200">
                      <p className="text-[10px] text-green-600 uppercase flex items-center justify-center gap-1"><Droplets className="h-2.5 w-2.5" /> Washing</p>
                      <p className="text-sm font-bold text-green-800">{Number(existingData.washing_volume).toLocaleString('id-ID')} <span className="text-[10px] font-normal">ton</span></p>
                      {existingPitBreakdowns.washing.length > 0 && (
                        <div className="mt-1 space-y-0.5">
                          {existingPitBreakdowns.washing.filter(p => p.pitName?.trim()).map((p, i) => (
                            <p key={i} className="text-[9px] text-slate-600">{p.pitName} {p.volume ? `(${typeof p.volume === 'string' ? p.volume : parseIndonesianNumber(String(p.volume)).toLocaleString('id-ID')} ton)` : ''}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {existingData?.barging_volume != null && (
                    <div className="bg-white rounded-lg p-2 text-center shadow-sm border border-green-200">
                      <p className="text-[10px] text-green-600 uppercase flex items-center justify-center gap-1"><Ship className="h-2.5 w-2.5" /> Barging</p>
                      <p className="text-sm font-bold text-green-800">{Number(existingData.barging_volume).toLocaleString('id-ID')} <span className="text-[10px] font-normal">ton</span></p>
                      {existingPitBreakdowns.barging.length > 0 && (
                        <div className="mt-1 space-y-0.5">
                          {existingPitBreakdowns.barging.filter(p => p.pitName?.trim()).map((p, i) => (
                            <p key={i} className="text-[9px] text-slate-600">{p.pitName} {p.volume ? `(${typeof p.volume === 'string' ? p.volume : parseIndonesianNumber(String(p.volume)).toLocaleString('id-ID')} ton)` : ''}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {existingData?.stock_ore != null && (
                    <div className="bg-white rounded-lg p-2 text-center shadow-sm border border-green-200">
                      <p className="text-[10px] text-green-600 uppercase flex items-center justify-center gap-1"><Package className="h-2.5 w-2.5" /> Stock</p>
                      <p className="text-sm font-bold text-green-800">{Number(existingData.stock_ore).toLocaleString('id-ID')} <span className="text-[10px] font-normal">ton</span></p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Fuel Summary - only for full */}
            {showFuelStok && (existingData?.fuel_stock_start != null || existingData?.fuel_stock_end != null || existingData?.fuel_added != null) && (
              <div className="bg-white rounded-lg p-3 shadow-sm border border-green-200">
                <p className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide mb-2 flex items-center gap-1">
                  <Fuel className="h-3 w-3" /> BBM
                </p>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Stok Awal:</span>
                    <span className="font-semibold text-slate-800">{existingData?.fuel_stock_start?.toLocaleString('id-ID') || '0'} L</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">BBM Masuk:</span>
                    <span className="font-semibold text-green-600">+{existingData?.fuel_added?.toLocaleString('id-ID') || '0'} L</span>
                  </div>
                  <div className="flex justify-between border-t pt-1 border-green-200">
                    <span className="text-slate-500">Stok Akhir:</span>
                    <span className="font-semibold text-slate-800">{existingData?.fuel_stock_end?.toLocaleString('id-ID') || '0'} L</span>
                  </div>
                </div>
              </div>
            )}

            {/* Sort/Filter for Equipment - only when equipment is shown */}
            {showEquipment && existingEquipmentLogs.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-500">Urutkan:</span>
                <Select value={cardviewSort} onValueChange={setCardviewSort}>
                  <SelectTrigger className="h-7 text-[11px] w-auto min-w-[130px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Default (Template)</SelectItem>
                    <SelectItem value="hm_desc">HM Tertinggi</SelectItem>
                    <SelectItem value="hm_asc">HM Terendah</SelectItem>
                    {existingEquipmentLogs.some(eq => eq.km_start != null || eq.km_end != null) && (
                      <>
                        <SelectItem value="km_desc">KM Tertinggi</SelectItem>
                        <SelectItem value="km_asc">KM Terendah</SelectItem>
                      </>
                    )}
                    <SelectItem value="operator_az">Operator (A-Z)</SelectItem>
                    <SelectItem value="name_az">Nama Alat (A-Z)</SelectItem>
                    {linkType === 'fuel' && <SelectItem value="fuel_desc">BBM Terbanyak</SelectItem>}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Equipment Section - only when equipment is shown */}
            {showEquipment && renderEquipmentSection()}

            {/* Weather - only for production/full - parse timeline from notes/auto_notes */}
            {showCuaca && existingData?.weather && (() => {
              // Parse weather timeline: notes tag > auto_notes tag > weather string
              const notesStr = existingData.notes || '';
              const autoNotesStr = existingAutoNotes || '';
              const tlFromNotes = notesStr.match(/\[Weather Timeline:\s*([^\]]+)\]/)?.[1];
              const tlFromAutoNotes = autoNotesStr.match(/\[Weather Timeline:\s*([^\]]+)\]/)?.[1];
              
              let weatherEntries = tlFromNotes 
                ? parseWeatherString(tlFromNotes, shift)
                : tlFromAutoNotes
                  ? parseWeatherString(tlFromAutoNotes, shift)
                  : parseWeatherString(existingData.weather || '', shift);
              
              if (weatherEntries.length > 1 || (weatherEntries.length === 1 && weatherEntries[0].start_time !== (shift === 'pagi' ? '06:00' : '18:00'))) {
                // Show timeline with time ranges
                return (
                  <div className="bg-white rounded-lg p-2 shadow-sm border border-green-200">
                    <p className="text-[10px] font-semibold text-blue-600 uppercase tracking-wide mb-1.5 flex items-center gap-1">
                      <CloudSun className="h-3 w-3" /> Cuaca
                    </p>
                    <div className="space-y-1">
                      {weatherEntries.map((entry, idx) => {
                        const config = WEATHER_CONFIG[entry.weather];
                        const Icon = config?.icon || CloudSun;
                        return (
                          <div key={idx} className="flex items-center gap-2 text-xs">
                            <Icon className={cn("h-3.5 w-3.5", config?.color || "text-slate-500")} />
                            <span className="font-medium text-slate-800">{config?.label || entry.weather}</span>
                            <span className="text-slate-400">{entry.start_time} - {entry.end_time}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }
              
              // Single weather, show simple display
              const config = weatherEntries.length > 0 ? WEATHER_CONFIG[weatherEntries[0].weather] : null;
              const Icon = config?.icon || CloudSun;
              return (
                <div className="bg-white rounded-lg p-2 shadow-sm border border-green-200 flex items-center justify-center gap-2">
                  <Icon className={cn("h-4 w-4", config?.color || "text-blue-500")} />
                  <span className="text-xs text-slate-500">Cuaca:</span>
                  <span className="text-xs font-semibold text-slate-800">{config?.label || existingData.weather}</span>
                </div>
              );
            })()}

            {/* Notes - only for production/full */}
            {showCatatan && existingData?.notes && (() => {
              const cleanNotes = String(existingData.notes).replace(/\[Weather Timeline:.*?\]/g, '').trim();
              if (!cleanNotes) return null;
              const lines = cleanNotes.split('\n');
              return (
                <div className="bg-white rounded-lg p-3 shadow-sm border border-green-200">
                  <p className="text-[10px] font-semibold text-green-700 uppercase tracking-wide mb-1 flex items-center gap-1">
                    <FileText className="h-3 w-3" /> Catatan
                  </p>
                  <div className="space-y-0.5">
                    {lines.map((line, idx) => {
                      const trimmed = line.trim();
                      if (!trimmed) return null;
                      if (/^[-•]\s/.test(trimmed)) {
                        return (
                          <div key={idx} className="flex items-start gap-1.5">
                            <span className="text-xs text-slate-400 shrink-0">-</span>
                            <span className="text-xs text-slate-800">{trimmed.replace(/^[-•]\s*/, '')}</span>
                          </div>
                        );
                      }
                      return <p key={idx} className="text-xs text-slate-800">{trimmed}</p>;
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Auto Notes - filtered by linkType */}
            {showCatatanSistem && existingAutoNotes && (() => {
              let filteredNotes = existingAutoNotes.split('\n').filter(n => n.trim());
              if (linkType === 'fuel') {
                filteredNotes = filteredNotes.filter(n => /bbm|fuel|pending/i.test(n));
                if (filteredNotes.length === 0) return null;
              }
              return (
                <div className="bg-white rounded-lg p-3 shadow-sm border border-green-200">
                  <p className="text-[10px] font-semibold text-green-700 uppercase tracking-wide mb-1 flex items-center gap-1">
                    <FileText className="h-3 w-3" /> Catatan Sistem
                  </p>
                  <div className="space-y-0.5">
                    {filteredNotes.map((note, idx) => {
                      const cleanNote = note.replace(/^\[Auto-(?:approved|merged)\s+/i, '').replace(/\]$/, '').trim();
                      if (/^[-•]\s/.test(cleanNote)) {
                        return (
                          <div key={idx} className="flex items-start gap-1.5">
                            <span className="text-xs text-slate-400 shrink-0">-</span>
                            <span className="text-xs text-slate-600">{cleanNote.replace(/^[-•]\s*/, '')}</span>
                          </div>
                        );
                      }
                      return <p key={idx} className="text-xs text-slate-600">{cleanNote}</p>;
                    })}
                  </div>
                </div>
              );
            })()}
          </CardContent>
        </Card>

        {/* Action Buttons */}
        <div className="mt-4 flex flex-col items-center gap-3">
          {/* Edit Langsung toggle with Popover for mobile support */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="bg-amber-100 border-amber-300 text-amber-800 hover:bg-amber-200 hover:text-amber-900 gap-1.5"
              onClick={() => {
                const bypassKey = `bypass_card_views_${code}`;
                localStorage.setItem(bypassKey, JSON.stringify({ enabled: true, timestamp: Date.now() }));
                navigate(`/submit/${code}?date=${date}&shift=${shift}&revision=true`);
              }}
            >
              <Eye className="h-3.5 w-3.5" />
              Sembunyikan Hasil Input &amp; Edit
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-200 text-amber-800 text-[10px] font-bold hover:bg-amber-300 transition-colors"
                  onClick={(e) => e.stopPropagation()}
                >
                  ?
                </button>
              </PopoverTrigger>
              <PopoverContent side="top" className="max-w-[260px] text-xs p-3">
                <p className="font-semibold mb-1">Mode Edit Langsung</p>
                <p>Sembunyikan tampilan hasil input dan langsung edit data. Berguna saat perlu edit banyak field tanggal sebelumnya tanpa harus masuk tampilan card hasil input.</p>
                <p className="mt-1 text-muted-foreground">Otomatis reset setelah 24 jam.</p>
              </PopoverContent>
            </Popover>
          </div>

          <Button
            size="lg"
            className="min-h-[48px] bg-amber-500 hover:bg-amber-600 text-white gap-2 shadow-lg"
            onClick={handleMintaPerubahan}
          >
            <Edit3 className="h-4 w-4" />
            Edit Perubahan
          </Button>
        </div>
      </div>
      {link && (
        <PublicExportDialog
          open={showExportDialog}
          onOpenChange={setShowExportDialog}
          linkId={link.id}
          linkName={link.name}
          linkType={linkType}
          currentDate={date}
          currentShift={shift}
          allowedFields={link.allowed_fields}
          hasEquipmentData={existingEquipmentLogs.length > 0}
          hasProductionData={!!existingData && (
            (existingData.mining_volume != null && existingData.mining_volume > 0) ||
            (existingData.washing_volume != null && existingData.washing_volume > 0) ||
            (existingData.barging_volume != null && existingData.barging_volume > 0)
          )}
          hideWhatsAppCopy={true}
          currentSort={cardviewSort}
        />
      )}
    </div>
  );
};

export default PublicCardViewsOnly;
