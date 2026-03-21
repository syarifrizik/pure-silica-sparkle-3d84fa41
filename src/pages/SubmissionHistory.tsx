import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import {
  History,
  ArrowLeft,
  Filter,
  RefreshCw,
  Clock,
  CheckCircle2,
  XCircle,
  Eye,
  Download,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  CalendarIcon,
  X,
  Trash2,
} from 'lucide-react';
import { EquipmentSubmission, SubmissionData } from '@/types/shareableLink';
import { Layout } from '@/components/layout/Layout';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { SHIFT_INFO } from '@/types/shareableLink';
import * as XLSX from 'xlsx';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';

interface SubmissionHistoryEntry {
  id: string;
  submission_id: string | null;
  changed_by: string | null;
  action: string | null;
  previous_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string | null;
  pending_submissions?: {
    date: string;
    shift: string;
    submitted_by_name: string | null;
    shareable_links?: {
      name: string;
      category_id?: string | null;
    } | null;
  } | null;
}

const SubmissionHistory = () => {
  const navigate = useNavigate();
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  
  // Hidden bulk delete feature
  const [titleClicks, setTitleClicks] = useState<number[]>([]);
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<string[]>([]);
  const [isDeletingHistory, setIsDeletingHistory] = useState(false);
  
  // Category filter
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  
  // Date range filter
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);
  
  // Fetch categories
  useEffect(() => {
    const fetchCategories = async () => {
      const { data } = await supabase.from('link_categories').select('id, name').order('name');
      if (data) setCategories(data);
    };
    fetchCategories();
  }, []);

  const { data: history = [], isLoading, refetch } = useQuery({
    queryKey: ['submission-history'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('submission_history')
        .select(`
          *,
          pending_submissions (
            date,
            shift,
            submitted_by_name,
            shareable_links (name, category_id)
          )
        `)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      return (data || []) as SubmissionHistoryEntry[];
    },
  });

  // Format history data to human-readable format
  const formatHistoryData = (data: Record<string, unknown> | null, action?: string | null): React.ReactNode => {
    if (!data) return <span className="text-muted-foreground">Tidak ada data</span>;
    
    // Special formatting for link_deleted action
    if (action === 'link_deleted') {
      return (
        <div className="text-xs space-y-1">
          {data.link_name && (
            <div className="flex gap-2">
              <span className="text-muted-foreground">Nama Link:</span>
              <span className="font-medium">{String(data.link_name)}</span>
            </div>
          )}
          {data.shift && (
            <div className="flex gap-2">
              <span className="text-muted-foreground">Shift:</span>
              <span className="font-medium">{data.shift === 'pagi' ? 'Pagi' : 'Malam'}</span>
            </div>
          )}
          {data.auto_approve !== undefined && (
            <div className="flex gap-2">
              <span className="text-muted-foreground">Auto-Approve:</span>
              <span className="font-medium">{data.auto_approve ? 'Ya' : 'Tidak'}</span>
            </div>
          )}
          {data.link_code && (
            <div className="flex gap-2">
              <span className="text-muted-foreground">Kode:</span>
              <span className="font-mono text-xs">{String(data.link_code)}</span>
            </div>
          )}
          {data.created_at && (
            <div className="flex gap-2">
              <span className="text-muted-foreground">Dibuat:</span>
              <span>{format(new Date(String(data.created_at)), 'dd MMM yyyy', { locale: id })}</span>
            </div>
          )}
        </div>
      );
    }
    
    const lines: React.ReactNode[] = [];
    
    // Handle equipment_logs (from operation log backup)
    if (data.equipment_logs && Array.isArray(data.equipment_logs)) {
      const eqLogs = data.equipment_logs as Array<Record<string, unknown>>;
      lines.push(
        <div key="eq-header" className="font-semibold text-xs uppercase text-muted-foreground mb-1">
          Data Alat ({eqLogs.length})
        </div>
      );
      eqLogs.slice(0, 10).forEach((eq, i) => {
        const hmRange = eq.hm_start && eq.hm_end 
          ? `HM ${Number(eq.hm_start).toLocaleString('id-ID')}-${Number(eq.hm_end).toLocaleString('id-ID')}`
          : '';
        const fuel = eq.fuel_filled ? `BBM: ${Number(eq.fuel_filled).toLocaleString('id-ID')}L` : '';
        const parts = [eq.equipment_code || eq.equipment_name, hmRange, fuel, eq.operator_name ? `Op: ${eq.operator_name}` : ''].filter(Boolean);
        lines.push(
          <div key={`eq-${i}`} className="text-xs pl-2 py-0.5 border-l-2 border-muted">
            {parts.join(' | ')}
          </div>
        );
      });
      if (eqLogs.length > 10) {
        lines.push(<div key="eq-more" className="text-xs text-muted-foreground pl-2">...dan {eqLogs.length - 10} alat lainnya</div>);
      }
    }
    
    // Handle equipment_data (from submission)
    if (data.equipment_data && Array.isArray(data.equipment_data)) {
      const eqData = data.equipment_data as EquipmentSubmission[];
      lines.push(
        <div key="eqd-header" className="font-semibold text-xs uppercase text-muted-foreground mb-1 mt-2">
          Data Alat Baru ({eqData.length})
        </div>
      );
      eqData.slice(0, 10).forEach((eq, i) => {
        const hmRange = eq.hm_start && eq.hm_end 
          ? `HM ${Number(eq.hm_start).toLocaleString('id-ID')}-${Number(eq.hm_end).toLocaleString('id-ID')}`
          : '';
        const fuel = eq.fuel_used ? `BBM: ${Number(eq.fuel_used).toLocaleString('id-ID')}L` : '';
        const parts = [eq.equipment_code || eq.equipment_name, hmRange, fuel, eq.operator_name ? `Op: ${eq.operator_name}` : ''].filter(Boolean);
        lines.push(
          <div key={`eqd-${i}`} className="text-xs pl-2 py-0.5 border-l-2 border-primary/30">
            {parts.join(' | ')}
          </div>
        );
      });
      if (eqData.length > 10) {
        lines.push(<div key="eqd-more" className="text-xs text-muted-foreground pl-2">...dan {eqData.length - 10} alat lainnya</div>);
      }
    }
    
    // Handle production data
    const subData = data.data as SubmissionData | undefined;
    if (subData || data.mining_volume || data.washing_volume || data.barging_volume) {
      const prodData = subData || data;
      const prodLines: string[] = [];
      if (prodData.mining_volume) prodLines.push(`Mining: ${Number(prodData.mining_volume).toLocaleString('id-ID')} ton`);
      if (prodData.washing_volume) prodLines.push(`Washing: ${Number(prodData.washing_volume).toLocaleString('id-ID')} ton`);
      if (prodData.barging_volume) prodLines.push(`Barging: ${Number(prodData.barging_volume).toLocaleString('id-ID')} ton`);
      if (prodData.stock_ore) prodLines.push(`Stock Ore: ${Number(prodData.stock_ore).toLocaleString('id-ID')} ton`);
      
      if (prodLines.length > 0) {
        lines.push(
          <div key="prod-header" className="font-semibold text-xs uppercase text-muted-foreground mb-1 mt-2">
            Data Produksi
          </div>
        );
        prodLines.forEach((line, i) => (
          lines.push(<div key={`prod-${i}`} className="text-xs pl-2">{line}</div>)
        ));
      }
    }
    
    // If no structured data found, show simplified key-value
    if (lines.length === 0) {
      const keys = Object.keys(data).filter(k => !['id', 'created_at', 'updated_at', 'operation_log_id'].includes(k));
      if (keys.length === 0) {
        return <span className="text-muted-foreground text-xs">Tidak ada perubahan signifikan</span>;
      }
      return (
        <div className="text-xs space-y-0.5">
          {keys.slice(0, 5).map(key => (
            <div key={key} className="flex gap-2">
              <span className="text-muted-foreground">{key}:</span>
              <span className="font-medium">{String(data[key]).slice(0, 50)}</span>
            </div>
          ))}
          {keys.length > 5 && <div className="text-muted-foreground">...dan {keys.length - 5} field lainnya</div>}
        </div>
      );
    }
    
    return <div className="space-y-0.5">{lines}</div>;
  };

  const filteredHistory = useMemo(() => {
    let result = history;
    if (actionFilter !== 'all') result = result.filter(h => h.action === actionFilter);
    if (categoryFilter !== 'all') {
      result = result.filter(h => {
        const linkCatId = (h.pending_submissions?.shareable_links as any)?.category_id;
        return linkCatId === categoryFilter;
      });
    }
    if (dateFrom) {
      result = result.filter(h => {
        if (!h.pending_submissions?.date) return false;
        return h.pending_submissions.date >= format(dateFrom, 'yyyy-MM-dd');
      });
    }
    if (dateTo) {
      result = result.filter(h => {
        if (!h.pending_submissions?.date) return false;
        return h.pending_submissions.date <= format(dateTo, 'yyyy-MM-dd');
      });
    }
    return result;
  }, [history, actionFilter, categoryFilter, dateFrom, dateTo]);

  const toggleExpand = (id: string) => {
    setExpandedRows(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const getActionBadge = (action: string | null) => {
    switch (action) {
      case 'approved':
        return (
          <Badge className="bg-green-100 text-green-700 border-green-300">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Approved
          </Badge>
        );
      case 'rejected':
        return (
          <Badge className="bg-red-100 text-red-700 border-red-300">
            <XCircle className="h-3 w-3 mr-1" />
            Rejected
          </Badge>
        );
      case 'reverted':
        return (
          <Badge className="bg-amber-100 text-amber-700 border-amber-300">
            <History className="h-3 w-3 mr-1" />
            Reverted
          </Badge>
        );
      case 'deleted':
        return (
          <Badge className="bg-gray-100 text-gray-700 border-gray-300">
            <Trash2 className="h-3 w-3 mr-1" />
            Dihapus
          </Badge>
        );
      case 'restored':
        return (
          <Badge className="bg-blue-100 text-blue-700 border-blue-300">
            <RotateCcw className="h-3 w-3 mr-1" />
            Dikembalikan
          </Badge>
        );
      case 'link_deleted':
        return (
          <Badge className="bg-purple-100 text-purple-700 border-purple-300">
            <XCircle className="h-3 w-3 mr-1" />
            Link Dihapus
          </Badge>
        );
      default:
        return (
          <Badge variant="outline">
            <Clock className="h-3 w-3 mr-1" />
            {action || 'Unknown'}
          </Badge>
        );
    }
  };

  const handleExportHistory = () => {
    const exportData = filteredHistory.map(h => ({
      'Waktu': h.created_at ? format(new Date(h.created_at), 'dd MMM yyyy HH:mm', { locale: id }) : '-',
      'Aksi': h.action || '-',
      'Diubah Oleh': h.changed_by || '-',
      'Tanggal Data': h.pending_submissions?.date || '-',
      'Shift': h.pending_submissions?.shift === 'pagi' ? 'Pagi' : 'Malam',
      'Link': h.pending_submissions?.shareable_links?.name || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'History');
    XLSX.writeFile(wb, `submission-history-${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

  return (
    <Layout>
      <div className="container mx-auto pt-24 pb-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate('/tools/operation-log/review')}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold flex items-center gap-2">
                <History className="h-6 w-6" />
                Riwayat Submission
              </h1>
              <p className="text-muted-foreground">
                Lihat riwayat perubahan data dari tim
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={handleExportHistory}>
              <Download className="h-4 w-4 mr-2" />
              Export Excel
            </Button>
            <Button variant="outline" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </div>

        {/* Filter */}
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <CardTitle 
                  className="cursor-default select-none"
                  onClick={() => {
                    const now = Date.now();
                    setTitleClicks(prev => {
                      const recent = [...prev, now].filter(t => now - t < 2000);
                      if (recent.length >= 3) {
                        setShowBulkDelete(true);
                        return [];
                      }
                      return recent;
                    });
                  }}
                >
                  Riwayat Perubahan
                </CardTitle>
                <CardDescription>
                  {filteredHistory.length} entri riwayat
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <Select value={actionFilter} onValueChange={setActionFilter}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Aksi</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                    <SelectItem value="reverted">Reverted</SelectItem>
                    <SelectItem value="deleted">Dihapus</SelectItem>
                    <SelectItem value="restored">Dikembalikan</SelectItem>
                    <SelectItem value="link_deleted">Link Dihapus</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-[160px]">
                    <SelectValue placeholder="Kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Kategori</SelectItem>
                    {categories.map(cat => (
                      <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className={cn("gap-1.5", dateFrom && "text-primary")}>
                      <CalendarIcon className="h-3.5 w-3.5" />
                      {dateFrom ? format(dateFrom, 'dd/MM') : 'Dari'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={dateFrom} onSelect={setDateFrom} className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className={cn("gap-1.5", dateTo && "text-primary")}>
                      <CalendarIcon className="h-3.5 w-3.5" />
                      {dateTo ? format(dateTo, 'dd/MM') : 'Sampai'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={dateTo} onSelect={setDateTo} className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
                {(dateFrom || dateTo || categoryFilter !== 'all') && (
                  <Button variant="ghost" size="sm" onClick={() => { setDateFrom(undefined); setDateTo(undefined); setCategoryFilter('all'); }}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {/* Bulk delete controls */}
            {showBulkDelete && (
              <div className="flex items-center gap-2 mb-4 p-2 bg-destructive/10 rounded-lg border border-destructive/20">
                <Checkbox
                  checked={selectedHistoryIds.length === filteredHistory.length && filteredHistory.length > 0}
                  onCheckedChange={(checked) => {
                    setSelectedHistoryIds(checked ? filteredHistory.map(h => h.id) : []);
                  }}
                />
                <span className="text-sm text-destructive font-medium flex-1">
                  {selectedHistoryIds.length > 0 ? `${selectedHistoryIds.length} dipilih` : 'Pilih semua'}
                </span>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={selectedHistoryIds.length === 0 || isDeletingHistory}
                  onClick={async () => {
                    if (!window.confirm(`Hapus ${selectedHistoryIds.length} riwayat?`)) return;
                    setIsDeletingHistory(true);
                    try {
                      const { error } = await supabase
                        .from('submission_history')
                        .delete()
                        .in('id', selectedHistoryIds);
                      if (error) throw error;
                      setSelectedHistoryIds([]);
                      refetch();
                    } catch (err) {
                      console.error(err);
                    } finally {
                      setIsDeletingHistory(false);
                    }
                  }}
                >
                  <Trash2 className="h-3 w-3 mr-1" />
                  Hapus ({selectedHistoryIds.length})
                </Button>
                <Button variant="ghost" size="sm" onClick={() => { setShowBulkDelete(false); setSelectedHistoryIds([]); }}>
                  <X className="h-3 w-3" />
                </Button>
              </div>
            )}
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                Memuat...
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <History className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Belum ada riwayat</p>
                <p className="text-sm">Riwayat perubahan akan muncul di sini</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    {showBulkDelete && <TableHead className="w-10"></TableHead>}
                    <TableHead className="w-12"></TableHead>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Aksi</TableHead>
                    <TableHead>Diubah Oleh</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Link</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHistory.map(entry => (
                    <Collapsible key={entry.id} asChild>
                      <>
                        <TableRow className="cursor-pointer hover:bg-muted/50" onClick={() => toggleExpand(entry.id)}>
                          {showBulkDelete && (
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              <Checkbox
                                checked={selectedHistoryIds.includes(entry.id)}
                                onCheckedChange={(checked) => {
                                  setSelectedHistoryIds(prev => 
                                    checked ? [...prev, entry.id] : prev.filter(id => id !== entry.id)
                                  );
                                }}
                              />
                            </TableCell>
                          )}
                          <TableCell>
                            <CollapsibleTrigger asChild>
                              <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
                                {expandedRows.has(entry.id) ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </Button>
                            </CollapsibleTrigger>
                          </TableCell>
                          <TableCell className="text-sm">
                            {entry.created_at
                              ? format(new Date(entry.created_at), 'dd MMM yyyy HH:mm', { locale: id })
                              : '-'}
                          </TableCell>
                          <TableCell>
                            {getActionBadge(entry.action)}
                          </TableCell>
                          <TableCell>
                            {entry.changed_by || 'System'}
                          </TableCell>
                          <TableCell>
                            {entry.action === 'link_deleted' && entry.previous_data ? (
                              <div className="text-sm">
                                <span className="font-medium text-purple-700">
                                  {(entry.previous_data as any).link_name || 'Link'}
                                </span>
                                <Badge variant="secondary" className="ml-2 text-xs">
                                  {(entry.previous_data as any).shift === 'pagi' ? 'Pagi' : 'Malam'}
                                </Badge>
                              </div>
                            ) : entry.action === 'deleted' && entry.previous_data ? (
                              <div className="text-sm">
                                <span className="font-medium">
                                  {(entry.previous_data as any).date 
                                    ? format(new Date((entry.previous_data as any).date), 'dd MMM yyyy', { locale: id })
                                    : '-'}
                                </span>
                                <Badge variant={(entry.previous_data as any).shift === 'pagi' ? 'default' : 'secondary'} className="ml-2 text-xs">
                                  {(entry.previous_data as any).shift === 'pagi' ? 'Pagi' : 'Malam'}
                                </Badge>
                                {(entry.previous_data as any).submitted_by_name && (
                                  <span className="ml-2 text-muted-foreground text-xs">
                                    oleh {(entry.previous_data as any).submitted_by_name}
                                  </span>
                                )}
                              </div>
                            ) : entry.pending_submissions ? (
                              <div className="text-sm">
                                <span className="font-medium">
                                  {format(new Date(entry.pending_submissions.date), 'dd MMM yyyy', { locale: id })}
                                </span>
                                <Badge variant={entry.pending_submissions.shift === 'pagi' ? 'default' : 'secondary'} className="ml-2 text-xs">
                                  {entry.pending_submissions.shift === 'pagi' ? 'Pagi' : 'Malam'}
                                </Badge>
                              </div>
                            ) : (
                              '-'
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {(entry.action === 'link_deleted' || entry.action === 'deleted') && entry.previous_data
                              ? (entry.previous_data as any).link_name || '-'
                              : entry.pending_submissions?.shareable_links?.name || '-'}
                          </TableCell>
                        </TableRow>
                        {expandedRows.has(entry.id) && (
                          <TableRow>
                            <TableCell colSpan={showBulkDelete ? 7 : 6} className="bg-muted/30 p-4">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {entry.previous_data && (
                                  <div>
                                    <p className="font-medium text-sm mb-2 text-muted-foreground">Data Sebelumnya:</p>
                                    <div className="bg-background p-3 rounded border max-h-48 overflow-auto">
                                      {formatHistoryData(entry.previous_data, entry.action)}
                                    </div>
                                  </div>
                                )}
                                {entry.new_data && (
                                  <div>
                                    <p className="font-medium text-sm mb-2 text-muted-foreground">Data Baru:</p>
                                    <div className="bg-background p-3 rounded border max-h-48 overflow-auto">
                                      {formatHistoryData(entry.new_data, entry.action)}
                                    </div>
                                  </div>
                                )}
                              </div>
                              {/* Restore button for deleted links */}
                              {entry.action === 'link_deleted' && entry.previous_data && (
                                <div className="mt-3 pt-3 border-t">
                                  <Button 
                                    variant="outline" 
                                    size="sm"
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      try {
                                        const linkData = entry.previous_data as any;
                                        const { data: userData } = await supabase.auth.getUser();
                                        if (!userData.user) return;
                                        
                                        // Generate new code
                                        const newCode = Math.random().toString(36).substring(2, 12);
                                        const { error } = await supabase
                                          .from('shareable_links')
                                          .insert({
                                            code: newCode,
                                            name: linkData.link_name || 'Restored Link',
                                            shift: linkData.shift || 'pagi',
                                            allowed_fields: linkData.allowed_fields || [],
                                            created_by: userData.user.id,
                                            auto_approve: linkData.auto_approve || false,
                                          });
                                        if (error) throw error;
                                        
                                        // Record restore in history
                                        await supabase.from('submission_history').insert({
                                          submission_id: null,
                                          changed_by: 'Admin',
                                          action: 'link_restored',
                                          previous_data: linkData,
                                          new_data: { link_name: linkData.link_name, new_code: newCode },
                                        });
                                        
                                        refetch();
                                        alert(`Link "${linkData.link_name}" berhasil dipulihkan dengan kode baru: ${newCode}`);
                                      } catch (err) {
                                        console.error('Error restoring link:', err);
                                        alert('Gagal memulihkan link');
                                      }
                                    }}
                                  >
                                    <RotateCcw className="h-3 w-3 mr-1" />
                                    Pulihkan Link
                                  </Button>
                                </div>
                              )}
                              {/* Restore button for deleted submissions */}
                              {entry.action === 'deleted' && entry.previous_data && (
                                <div className="mt-3 pt-3 border-t">
                                  <Button 
                                    variant="outline" 
                                    size="sm"
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      try {
                                        const prevData = entry.previous_data as any;
                                        const { data: userData } = await supabase.auth.getUser();
                                        if (!userData.user) return;
                                        
                                        // Re-insert the submission into pending_submissions
                                        const { error } = await supabase
                                          .from('pending_submissions')
                                          .insert({
                                            link_id: prevData.link_id,
                                            date: prevData.date,
                                            shift: prevData.shift,
                                            status: 'pending',
                                            submitted_by_name: prevData.submitted_by_name || null,
                                            data: prevData.data || {},
                                            equipment_data: prevData.equipment_data || [],
                                          });
                                        if (error) throw error;
                                        
                                        // Record restore in history
                                        await supabase.from('submission_history').insert({
                                          submission_id: null,
                                          changed_by: userData.user.email || 'Admin',
                                          action: 'restored',
                                          previous_data: JSON.parse(JSON.stringify(prevData)),
                                          new_data: JSON.parse(JSON.stringify({ restored_date: prevData.date, restored_shift: prevData.shift })),
                                        });
                                        
                                        refetch();
                                        alert(`Submission ${prevData.date} Shift ${prevData.shift === 'pagi' ? 'Pagi' : 'Malam'} berhasil dikembalikan ke Review`);
                                      } catch (err) {
                                        console.error('Error restoring submission:', err);
                                        alert('Gagal mengembalikan submission');
                                      }
                                    }}
                                  >
                                    <RotateCcw className="h-3 w-3 mr-1" />
                                    Kembalikan ke Review
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        )}
                      </>
                    </Collapsible>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
};

export default SubmissionHistory;
