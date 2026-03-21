import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import {
  Check,
  X,
  Eye,
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  Link2,
  RefreshCw,
  Filter,
  Undo2,
  History,
  Download,
  ExternalLink,
  CalendarIcon,
  XCircle as XCircleIcon,
  ArrowRightLeft,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { usePendingSubmissions } from '@/hooks/useShareableLinks';
import { SHIFT_INFO, ALLOWED_FIELD_OPTIONS } from '@/types/shareableLink';
import type { PendingSubmission } from '@/types/shareableLink';
import { supabase } from '@/integrations/supabase/client';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const PendingSubmissionsReview = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { submissions, isLoading, fetchSubmissions, approveSubmission, rejectSubmission, deleteSubmissions, revertSubmission, updateSubmissionStatus } = usePendingSubmissions();
  const highlightRef = useRef<HTMLTableRowElement>(null);
  const didScrollRef = useRef(false);
  
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [isRevertOpen, setIsRevertOpen] = useState(false);
  const [viewingSubmission, setViewingSubmission] = useState<PendingSubmission | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [revertingSubmission, setRevertingSubmission] = useState<PendingSubmission | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Move to date state
  const [isMoveOpen, setIsMoveOpen] = useState(false);
  const [movingSubmission, setMovingSubmission] = useState<PendingSubmission | null>(null);
  const [moveTargetDate, setMoveTargetDate] = useState<Date | undefined>(undefined);
  const [moveTargetShift, setMoveTargetShift] = useState<string>('');
  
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

  // Auto-scroll from notification deep link
  const scrollToDate = searchParams.get('scrollTo');
  const highlightShift = searchParams.get('highlightShift');
  const [highlightId, setHighlightId] = useState<string | null>(null);

  useEffect(() => {
    if (!scrollToDate || isLoading || didScrollRef.current) return;
    
    const matched = submissions.find(
      s => s.date === scrollToDate && (!highlightShift || s.shift === highlightShift)
    );
    
    if (matched) {
      didScrollRef.current = true;
      setHighlightId(matched.id);
      setSearchParams({}, { replace: true });
      
      setTimeout(() => {
        const el = document.getElementById(`submission-row-${matched.id}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        setTimeout(() => setHighlightId(null), 3000);
      }, 200);
    }
  }, [scrollToDate, highlightShift, submissions, isLoading, setSearchParams]);

  const filteredSubmissions = useMemo(() => {
    let result = submissions;
    if (statusFilter !== 'all') result = result.filter(s => s.status === statusFilter);
    if (categoryFilter !== 'all') {
      result = result.filter(s => s.shareable_links?.category_id === categoryFilter);
    }
    if (dateFrom) {
      const fromStr = format(dateFrom, 'yyyy-MM-dd');
      result = result.filter(s => s.date >= fromStr);
    }
    if (dateTo) {
      const toStr = format(dateTo, 'yyyy-MM-dd');
      result = result.filter(s => s.date <= toStr);
    }
    return result;
  }, [submissions, statusFilter, categoryFilter, dateFrom, dateTo]);

  const pendingCount = submissions.filter(s => s.status === 'pending').length;
  const approvedCount = submissions.filter(s => s.status === 'approved').length;
  const rejectedCount = submissions.filter(s => s.status === 'rejected').length;

  const handleViewSubmission = (submission: PendingSubmission) => {
    setViewingSubmission(submission);
    setIsViewOpen(true);
  };

  const handleApprove = async (submission: PendingSubmission) => {
    setIsProcessing(true);
    await approveSubmission(submission);
    setIsProcessing(false);
    setIsViewOpen(false);
  };

  const handleOpenReject = (id: string) => {
    setRejectingId(id);
    setRejectReason('');
    setIsRejectOpen(true);
  };

  const handleReject = async () => {
    if (!rejectingId) return;
    setIsProcessing(true);
    await rejectSubmission(rejectingId, rejectReason);
    setIsProcessing(false);
    setIsRejectOpen(false);
    setRejectingId(null);
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const success = await deleteSubmissions(selectedIds);
    if (success) {
      setSelectedIds([]);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === filteredSubmissions.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredSubmissions.map(s => s.id));
    }
  };

  const getStatusBadge = (status: string, submission?: PendingSubmission) => {
    const statusVariants = {
      pending: {
        className: "bg-yellow-50 text-yellow-700 border-yellow-300 hover:bg-yellow-100 cursor-pointer",
        icon: <Clock className="h-3 w-3 mr-1" />,
        label: "Pending",
      },
      approved: {
        className: "bg-green-50 text-green-700 border-green-300 hover:bg-green-100 cursor-pointer",
        icon: <CheckCircle2 className="h-3 w-3 mr-1" />,
        label: "Approved",
      },
      rejected: {
        className: "bg-red-50 text-red-700 border-red-300 hover:bg-red-100 cursor-pointer",
        icon: <XCircle className="h-3 w-3 mr-1" />,
        label: "Rejected",
      },
    };

    const variant = statusVariants[status as keyof typeof statusVariants] || {
      className: "",
      icon: null,
      label: status,
    };

    if (!submission) {
      return (
        <Badge variant="outline" className={variant.className}>
          {variant.icon}
          {variant.label}
        </Badge>
      );
    }

    // Interactive status badge with dropdown
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Badge variant="outline" className={variant.className}>
            {variant.icon}
            {variant.label}
          </Badge>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            onClick={() => handleStatusChange(submission.id, 'pending')}
            disabled={status === 'pending'}
          >
            <Clock className="h-4 w-4 mr-2 text-yellow-600" />
            Pending
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => handleApprove(submission)}
            disabled={status === 'approved'}
          >
            <CheckCircle2 className="h-4 w-4 mr-2 text-green-600" />
            Approved
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => handleOpenReject(submission.id)}
            disabled={status === 'rejected'}
          >
            <XCircle className="h-4 w-4 mr-2 text-red-600" />
            Rejected
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const handleStatusChange = async (id: string, newStatus: 'pending' | 'approved' | 'rejected') => {
    setIsProcessing(true);
    await updateSubmissionStatus(id, newStatus);
    setIsProcessing(false);
  };

  const handleOpenRevert = (submission: PendingSubmission) => {
    setRevertingSubmission(submission);
    setIsRevertOpen(true);
  };

  const handleRevert = async () => {
    if (!revertingSubmission) return;
    setIsProcessing(true);
    await revertSubmission(revertingSubmission, true);
    setIsProcessing(false);
    setIsRevertOpen(false);
    setRevertingSubmission(null);
  };

  const getFieldLabel = (fieldId: string) => {
    return ALLOWED_FIELD_OPTIONS.find(f => f.id === fieldId)?.label || fieldId;
  };

  const formatValue = (key: string, value: unknown) => {
    if (value === null || value === undefined || value === '') return '-';
    if (typeof value === 'number') return value.toLocaleString('id-ID');
    return String(value);
  };

  // Export submissions to Excel
  const handleExportSubmissions = () => {
    const exportData = filteredSubmissions.map(s => ({
      'Tanggal': format(new Date(s.date), 'dd MMM yyyy', { locale: id }),
      'Shift': s.shift === 'pagi' ? 'Pagi' : 'Malam',
      'Pengisi': s.submitted_by_name || 'Anonim',
      'Link': s.shareable_links?.name || '-',
      'Mining': s.data.mining_volume || 0,
      'Washing': s.data.washing_volume || 0,
      'Barging': s.data.barging_volume || 0,
      'Stock Ore': s.data.stock_ore || 0,
      'Status': s.status,
      'Dikirim': format(new Date(s.created_at), 'dd MMM HH:mm', { locale: id }),
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Submissions');
    XLSX.writeFile(wb, `submissions-${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

  return (
    <Layout>
      <div className="container mx-auto pt-24 pb-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Eye className="h-6 w-6" />
              Review Submissions
            </h1>
            <p className="text-muted-foreground">
              Review dan approve data dari tim sebelum masuk ke Operation Log
            </p>
          </div>

          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={() => navigate('/tools/operation-log/share')}>
              <Link2 className="h-4 w-4 mr-2" />
              Manage Links
            </Button>
            <Button variant="outline" onClick={() => navigate('/tools/operation-log/history')}>
              <History className="h-4 w-4 mr-2" />
              Riwayat
            </Button>
            <Button variant="outline" onClick={handleExportSubmissions}>
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
            <Button variant="outline" onClick={fetchSubmissions}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="cursor-pointer hover:bg-muted/50" onClick={() => setStatusFilter('pending')}>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Pending Review</p>
                  <p className="text-3xl font-bold text-yellow-600">{pendingCount}</p>
                </div>
                <Clock className="h-10 w-10 text-yellow-600 opacity-50" />
              </div>
            </CardContent>
          </Card>
          <Card className="cursor-pointer hover:bg-muted/50" onClick={() => setStatusFilter('approved')}>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Approved</p>
                  <p className="text-3xl font-bold text-green-600">{approvedCount}</p>
                </div>
                <CheckCircle2 className="h-10 w-10 text-green-600 opacity-50" />
              </div>
            </CardContent>
          </Card>
          <Card className="cursor-pointer hover:bg-muted/50" onClick={() => setStatusFilter('rejected')}>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Rejected</p>
                  <p className="text-3xl font-bold text-red-600">{rejectedCount}</p>
                </div>
                <XCircle className="h-10 w-10 text-red-600 opacity-50" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bulk Actions */}
        {selectedIds.length > 0 && (
          <Card className="bg-muted/50">
            <CardContent className="py-3 flex items-center justify-between flex-wrap gap-2">
              <span className="text-sm">
                {selectedIds.length} submission dipilih
              </span>
              <div className="flex gap-2 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const approvedIds = selectedIds.filter(sid => {
                      const sub = submissions.find(s => s.id === sid);
                      return sub?.status === 'approved';
                    });
                    if (approvedIds.length === 0) {
                      toast.error('Tidak ada submission approved yang dipilih');
                      return;
                    }
                    setIsProcessing(true);
                    for (const sid of approvedIds) {
                      const sub = submissions.find(s => s.id === sid);
                      if (sub) await revertSubmission(sub, true);
                    }
                    setIsProcessing(false);
                    setSelectedIds([]);
                    toast.success(`${approvedIds.length} submission dibatalkan approval-nya`);
                  }}
                  disabled={isProcessing}
                  className="text-amber-700 border-amber-400"
                >
                  <Undo2 className="h-4 w-4 mr-2" />
                  Batalkan Approval
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const pendingIds = selectedIds.filter(sid => {
                      const sub = submissions.find(s => s.id === sid);
                      return sub?.status === 'pending';
                    });
                    if (pendingIds.length === 0) {
                      toast.error('Tidak ada submission pending yang dipilih');
                      return;
                    }
                    const reason = window.prompt('Alasan penolakan (opsional):') || '';
                    setIsProcessing(true);
                    for (const sid of pendingIds) {
                      await rejectSubmission(sid, reason);
                    }
                    setIsProcessing(false);
                    setSelectedIds([]);
                    toast.success(`${pendingIds.length} submission ditolak`);
                  }}
                  disabled={isProcessing}
                  className="text-red-700 border-red-400"
                >
                  <XCircleIcon className="h-4 w-4 mr-2" />
                  Tolak Semua
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleBulkDelete}
                  disabled={isProcessing}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Hapus Terpilih
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filter & Table */}
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <CardTitle>Daftar Submissions</CardTitle>
                <CardDescription>
                  Data realtime - halaman akan update otomatis saat ada submission baru
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Status</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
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
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                Memuat...
              </div>
            ) : filteredSubmissions.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Eye className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Tidak ada submissions</p>
                <p className="text-sm">Submissions dari tim akan muncul di sini</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">
                      <Checkbox
                        checked={selectedIds.length === filteredSubmissions.length && filteredSubmissions.length > 0}
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                    <TableHead>Tanggal & Shift</TableHead>
                    <TableHead>Pengisi</TableHead>
                    <TableHead>Link</TableHead>
                    <TableHead>Data Preview</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Dikirim</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSubmissions.map(submission => {
                    const submissionLink = submission.shareable_links?.code 
                      ? `/submit/${submission.shareable_links.code}?date=${submission.date}&shift=${submission.shift}`
                      : `/tools/operation-log?filterDate=${submission.date}&filterShift=${submission.shift}`;
                    return (
                    <TableRow key={submission.id} id={`submission-row-${submission.id}`} className={cn("cursor-pointer", highlightId === submission.id && "ring-2 ring-primary bg-primary/10 animate-pulse")} onClick={(e) => {
                      // Don't navigate if clicking on checkbox, status badge, or action buttons
                      const target = e.target as HTMLElement;
                      if (target.closest('button, [role="checkbox"], [data-no-row-click]')) return;
                      handleViewSubmission(submission);
                    }}>
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.includes(submission.id)}
                          onCheckedChange={(checked) => {
                            setSelectedIds(prev =>
                              checked
                                ? [...prev, submission.id]
                                : prev.filter(id => id !== submission.id)
                            );
                          }}
                        />
                      </TableCell>
                      <TableCell>
                          <div className="font-medium">
                            {format(new Date(submission.date), 'dd MMM yyyy', { locale: id })}
                          </div>
                        <Badge variant={submission.shift === 'pagi' ? 'default' : 'secondary'} className="text-xs">
                          {SHIFT_INFO[submission.shift].label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          <span>{submission.submitted_by_name || <span className="text-muted-foreground">Anonim</span>}</span>
                          {submission.is_edit && (
                            <Badge variant="outline" className="text-[10px] bg-amber-50 border-amber-300 text-amber-700">
                              ✏️ Edit
                            </Badge>
                          )}
                          {submission.is_edit_request && (
                            <Badge variant="outline" className="text-[10px] bg-blue-50 border-blue-300 text-blue-700">
                              🔄 Revisi
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground">
                          {submission.shareable_links?.name || '-'}
                        </span>
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const vLinkType = submission.shareable_links?.link_type || 'full';
                          const eqData = submission.equipment_data || [];
                          const subData = submission.data || {};
                          
                          if (vLinkType === 'hm_km') {
                            const filled = eqData.filter((eq: any) => 
                              (eq.operator_name && eq.operator_name !== '-') || 
                              Number(eq.hm_end) > 0 || eq.hm_pending
                            ).length;
                            const total = eqData.filter((eq: any) => eq.is_production !== false).length;
                            return (
                              <span className="text-xs">
                                <span className="font-medium">{filled}</span>
                                <span className="text-muted-foreground">/{total} unit</span>
                              </span>
                            );
                          }
                          if (vLinkType === 'fuel') {
                            const totalFuel = eqData.reduce((sum: number, eq: any) => sum + (Number(eq.fuel_used) || 0), 0);
                            return (
                              <span className="text-xs">
                                <span className="font-medium">{totalFuel > 0 ? totalFuel.toLocaleString('id-ID') : '0'}</span>
                                <span className="text-muted-foreground"> L BBM</span>
                              </span>
                            );
                          }
                          // production or full
                          const m = Number(subData.mining_volume) || 0;
                          const w = Number(subData.washing_volume) || 0;
                          const b = Number(subData.barging_volume) || 0;
                          if (m > 0 || w > 0 || b > 0) {
                            return (
                              <div className="text-xs space-y-0.5">
                                {m > 0 && <div>M: <span className="font-medium">{m.toLocaleString('id-ID')}</span></div>}
                                {w > 0 && <div>W: <span className="font-medium">{w.toLocaleString('id-ID')}</span></div>}
                                {b > 0 && <div>B: <span className="font-medium">{b.toLocaleString('id-ID')}</span></div>}
                              </div>
                            );
                          }
                          return <span className="text-xs text-muted-foreground">-</span>;
                        })()}
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(submission.status, submission)}
                        {submission.rejection_reason && (
                          <p className="text-xs text-red-600 mt-1 max-w-[150px] truncate" title={submission.rejection_reason}>
                            {submission.rejection_reason}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {format(new Date(submission.created_at), 'dd MMM HH:mm', { locale: id })}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {submission.status === 'pending' && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={(e) => { e.stopPropagation(); handleViewSubmission(submission); }}
                                title="Lihat Detail"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={(e) => { e.stopPropagation(); handleApprove(submission); }}
                                disabled={isProcessing}
                                title="Approve"
                                className="text-green-600 hover:text-green-700"
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={(e) => { e.stopPropagation(); handleOpenReject(submission.id); }}
                                title="Reject"
                                className="text-red-600 hover:text-red-700"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          {submission.status === 'approved' && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMovingSubmission(submission);
                                  setMoveTargetDate(undefined);
                                  setMoveTargetShift(submission.shift);
                                  setIsMoveOpen(true);
                                }}
                                disabled={isProcessing}
                                title="Pindahkan ke Tanggal Lain"
                                className="text-blue-600 hover:text-blue-700"
                              >
                                <ArrowRightLeft className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={(e) => { e.stopPropagation(); handleOpenRevert(submission); }}
                                disabled={isProcessing}
                                title="Batalkan Approval"
                                className="text-amber-600 hover:text-amber-700"
                              >
                                <Undo2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                             onClick={async (e) => {
                              e.stopPropagation();
                              const success = await deleteSubmissions([submission.id]);
                              if (success) {
                                navigate('/tools/operation-log/history');
                              }
                            }}
                            title="Hapus"
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* View Detail Dialog - Enhanced with existing data comparison */}
        <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Detail Submission</DialogTitle>
              <DialogDescription>
                Review data sebelum approve ke Operation Log
              </DialogDescription>
            </DialogHeader>

            {viewingSubmission && (
              <div className="space-y-4">
                {/* Submitter Info */}
                <div className="p-3 bg-muted rounded-lg">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <Label className="text-muted-foreground">Pengisi</Label>
                      <p className="font-medium flex items-center gap-2">
                        {viewingSubmission.submitted_by_name || 'Anonim'}
                        {viewingSubmission.shareable_links?.name && (
                          <Badge variant="outline" className="text-xs">
                            {viewingSubmission.shareable_links.name}
                          </Badge>
                        )}
                      </p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Waktu Submit</Label>
                      <p className="font-medium">
                        {format(new Date(viewingSubmission.created_at), 'dd MMM yyyy HH:mm', { locale: id })}
                      </p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Tanggal Data</Label>
                      <p className="font-medium">
                        {format(new Date(viewingSubmission.date), 'dd MMMM yyyy', { locale: id })}
                      </p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Shift</Label>
                      <p className="font-medium">{SHIFT_INFO[viewingSubmission.shift].label}</p>
                    </div>
                  </div>
                </div>

                {/* Data Changes Section */}
                <div className="border-t pt-4">
                  <Label className="text-muted-foreground mb-2 block font-medium">📊 Data yang Disubmit</Label>
                  <div className="space-y-2">
                    {Object.entries(viewingSubmission.data)
                      .filter(([key]) => !['has_edits', 'is_revision', 'has_new_data', 'changed_fields', 'is_edit_request'].includes(key))
                      .map(([key, value]) => {
                      const hasValue = value !== null && value !== undefined && value !== '' && value !== 0;
                      if (!hasValue) return null;
                      return (
                        <div key={key} className="flex justify-between items-center p-2 bg-muted/50 rounded text-sm">
                          <span className="text-muted-foreground">{getFieldLabel(key)}</span>
                          <span className="font-medium text-green-700 flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            {formatValue(key, value)}
                          </span>
                        </div>
                      );
                    })}
                    {Object.entries(viewingSubmission.data).every(([_, v]) => v === null || v === undefined || v === '' || v === 0) && (
                      <p className="text-sm text-muted-foreground italic">Tidak ada data produksi</p>
                    )}
                  </div>
                  {/* Pit Breakdown Display */}
                  {(() => {
                    const pitSections = [
                      { key: 'mining_pit_breakdown', label: 'Mining' },
                      { key: 'washing_pit_breakdown', label: 'Washing' },
                      { key: 'barging_pit_breakdown', label: 'Barging' },
                    ];
                    const hasPits = pitSections.some(s => {
                      const bd = (viewingSubmission.data as any)?.[s.key];
                      return Array.isArray(bd) && bd.length > 0;
                    });
                    if (!hasPits) return null;
                    return (
                      <div className="space-y-1 mt-2">
                        {pitSections.map(s => {
                          const bd = (viewingSubmission.data as any)?.[s.key] as any[];
                          if (!Array.isArray(bd) || bd.length === 0) return null;
                          return (
                            <div key={s.key} className="text-xs space-y-0.5">
                              <span className="text-muted-foreground font-medium">{s.label} per pit:</span>
                              {bd.map((pit: any, pi: number) => (
                                <div key={pi} className="flex justify-between px-2 py-0.5 bg-muted/50 rounded">
                                   <span className="text-foreground/80">📍 {pit.pitName || `Pit ${pi+1}`}</span>
                                   <span className="text-foreground font-medium">{Number(pit.volume || 0).toLocaleString('id-ID')} ton</span>
                                 </div>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Equipment Data */}
                {viewingSubmission.equipment_data && viewingSubmission.equipment_data.length > 0 && (() => {
                  // Detect link type from shareable_links
                  const allowedFields = viewingSubmission.shareable_links?.allowed_fields || [];
                  const vLinkType = viewingSubmission.shareable_links?.link_type || 'full';
                  const vIsFuel = vLinkType === 'fuel' || (allowedFields.includes('equipment_fuel') && !allowedFields.includes('equipment_hm_km'));
                  const vIsHmKm = vLinkType === 'hm_km' || (allowedFields.includes('equipment_hm_km') && !allowedFields.includes('equipment_fuel'));
                  
                  // Filter equipment based on link type
                  const relevantEquip = vIsHmKm
                    ? viewingSubmission.equipment_data.filter(eq => eq.is_production !== false)
                    : viewingSubmission.equipment_data;
                  
                  const filledEquip = relevantEquip.filter(eq => {
                    if (vIsFuel) return Number(eq.fuel_used) > 0;
                    if (vIsHmKm) return (eq.operator_name && eq.operator_name !== '-') || Number(eq.hm_start) > 0 || Number(eq.hm_end) > 0;
                    return eq.operator_name || eq.hm_start || eq.hm_end || eq.fuel_used;
                  });
                  
                  return (
                  <div className="border-t pt-4">
                    <Label className="text-muted-foreground mb-2 block font-medium">
                      🔧 Data Equipment ({filledEquip.length} diisi dari {relevantEquip.length} total)
                      {viewingSubmission.is_edit && (
                        <Badge variant="outline" className="ml-2 text-[10px] bg-amber-50 border-amber-300 text-amber-700">
                          ⚠️ Ada Perubahan
                        </Badge>
                      )}
                    </Label>
                    
                    {/* Show changed fields diff if available */}
                    {viewingSubmission.is_edit && (viewingSubmission.data as any)?.changed_fields?.length > 0 && (
                      <div className="mb-3 p-2 bg-amber-50 rounded-lg border border-amber-200">
                        <p className="text-xs font-semibold text-amber-800 mb-1">Field yang diubah:</p>
                        <div className="flex flex-wrap gap-1">
                          {((viewingSubmission.data as any).changed_fields as string[]).map((field, idx) => (
                            <Badge key={idx} variant="outline" className="text-[10px] bg-white border-amber-300 text-amber-700">
                              {field}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Show backup data diff if available */}
                    {viewingSubmission.is_edit && (viewingSubmission as any).backup_equipment_data && (
                      <div className="mb-3 p-2 bg-blue-50 rounded-lg border border-blue-200">
                        <p className="text-xs font-semibold text-blue-800 mb-1">📋 Data Sebelumnya (Backup):</p>
                        <div className="space-y-1 max-h-32 overflow-y-auto text-xs">
                          {Object.entries((viewingSubmission as any).backup_equipment_data as Record<string, any>).map(([key, pv]) => (
                            <div key={key} className="flex justify-between text-blue-700">
                              <span className="font-medium">{key}</span>
                              <span>
                                {(pv as any).operator_name && `Op: ${(pv as any).operator_name}`}
                                {(pv as any).hm_start && ` | HM: ${(pv as any).hm_start}-${(pv as any).hm_end}`}
                                {(pv as any).fuel_used && ` | BBM: ${(pv as any).fuel_used}L`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Show "Data Baru" badge if has_new_data */}
                    {!viewingSubmission.is_edit && (viewingSubmission.data as any)?.has_new_data && (
                      <div className="mb-3 p-2 bg-green-50 rounded-lg border border-green-200">
                        <Badge variant="outline" className="text-[10px] bg-green-50 border-green-300 text-green-700">
                          ✅ Data Baru (tanpa perubahan data existing)
                        </Badge>
                      </div>
                    )}
                    
                    <div className="max-h-48 overflow-y-auto border rounded-md">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-xs">Alat</TableHead>
                            {vIsFuel ? (
                              <>
                                <TableHead className="text-xs text-right">BBM (L)</TableHead>
                                <TableHead className="text-xs text-right">HM Akhir</TableHead>
                                <TableHead className="text-xs text-right">KM Akhir</TableHead>
                                <TableHead className="text-xs">Jam Pengisian</TableHead>
                              </>
                            ) : (
                              <>
                                <TableHead className="text-xs">Operator</TableHead>
                                <TableHead className="text-xs text-right">HM</TableHead>
                                {!vIsHmKm && <TableHead className="text-xs text-right">BBM</TableHead>}
                              </>
                            )}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filledEquip.map((eq, idx) => (
                            <TableRow key={idx}>
                              <TableCell className="text-xs font-medium">{eq.equipment_code || eq.equipment_name}</TableCell>
                              {vIsFuel ? (
                                <>
                                  <TableCell className="text-xs text-right">{Number(eq.fuel_used) > 0 ? Number(eq.fuel_used).toLocaleString('id-ID') : '-'}</TableCell>
                                  <TableCell className="text-xs text-right">{(eq as any).fuel_hm_end ? Number((eq as any).fuel_hm_end).toLocaleString('id-ID') : '-'}</TableCell>
                                  <TableCell className="text-xs text-right">{(eq as any).fuel_km_end ? Number((eq as any).fuel_km_end).toLocaleString('id-ID') : '-'}</TableCell>
                                  <TableCell className="text-xs">{(eq as any).fuel_fill_start_time || '-'}</TableCell>
                                </>
                              ) : (
                                <>
                                  <TableCell className="text-xs">{eq.operator_name || '-'}</TableCell>
                                  <TableCell className="text-xs text-right">
                                    {Number(eq.hm_end) > 0 ? `${(Number(eq.hm_end || 0) - Number(eq.hm_start || 0)).toFixed(1)}` : '-'}
                                  </TableCell>
                                  {!vIsHmKm && (
                                    <TableCell className="text-xs text-right">{Number(eq.fuel_used) > 0 ? Number(eq.fuel_used).toLocaleString('id-ID') : '-'}</TableCell>
                                  )}
                                </>
                              )}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    {/* Total BBM */}
                    {!vIsHmKm && (() => {
                      const totalFuel = filledEquip.reduce((sum, eq) => sum + Number(eq.fuel_used || 0), 0);
                      return totalFuel > 0 ? (
                        <div className="flex justify-end px-2 py-1.5 bg-orange-50 rounded border border-orange-200 mt-2">
                          <span className="text-sm font-semibold text-orange-700">Total BBM: {totalFuel.toLocaleString('id-ID')} liter</span>
                        </div>
                      ) : null;
                    })()}
                  </div>
                  );
                })()}

                {viewingSubmission.rejection_reason && (
                  <div className="border-t pt-4">
                    <Label className="text-red-800 mb-1 block">Alasan Penolakan</Label>
                    <p className="text-sm bg-red-50 p-2 rounded text-red-800">{viewingSubmission.rejection_reason}</p>
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => {
                  if (viewingSubmission) {
                    const linkCode = viewingSubmission.shareable_links?.code;
                    if (linkCode) {
                      window.open(`/submit/${linkCode}?date=${viewingSubmission.date}&shift=${viewingSubmission.shift}`, '_blank');
                    } else {
                      window.open(`/tools/operation-log?filterDate=${viewingSubmission.date}&filterShift=${viewingSubmission.shift}`, '_blank');
                    }
                  }
                }}
                className="gap-1.5"
              >
                <ExternalLink className="h-4 w-4" />
                Buka di Form Submit
              </Button>
              <div className="flex-1" />
              <Button variant="outline" onClick={() => setIsViewOpen(false)}>
                Tutup
              </Button>
              {viewingSubmission?.status === 'pending' && (
                <>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      setIsViewOpen(false);
                      handleOpenReject(viewingSubmission.id);
                    }}
                  >
                    <X className="h-4 w-4 mr-2" />
                    Reject
                  </Button>
                  <Button
                    onClick={() => handleApprove(viewingSubmission)}
                    disabled={isProcessing}
                  >
                    <Check className="h-4 w-4 mr-2" />
                    {isProcessing ? 'Approving...' : 'Approve & Merge'}
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Reject Dialog */}
        <Dialog open={isRejectOpen} onOpenChange={setIsRejectOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Tolak Submission</DialogTitle>
              <DialogDescription>
                Berikan alasan penolakan (opsional)
              </DialogDescription>
            </DialogHeader>

            <div>
              <Label htmlFor="reject-reason">Alasan Penolakan</Label>
              <Textarea
                id="reject-reason"
                placeholder="contoh: Data tidak lengkap, nilai tidak masuk akal, dll"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsRejectOpen(false)}>
                Batal
              </Button>
              <Button
                variant="destructive"
                onClick={handleReject}
                disabled={isProcessing}
              >
                {isProcessing ? 'Menolak...' : 'Tolak Submission'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Revert Confirmation Dialog */}
        <AlertDialog open={isRevertOpen} onOpenChange={setIsRevertOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Batalkan Approval?</AlertDialogTitle>
              <AlertDialogDescription>
                Submission akan dikembalikan ke status Pending.
                {revertingSubmission && (
                  <span className="block mt-2 font-medium">
                    Operation Log yang sudah dibuat akan dihapus.
                  </span>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleRevert}
                disabled={isProcessing}
                className="bg-amber-600 hover:bg-amber-700"
              >
                {isProcessing ? 'Membatalkan...' : 'Ya, Batalkan'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Move to Date Dialog */}
        <Dialog open={isMoveOpen} onOpenChange={setIsMoveOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Pindahkan ke Tanggal Lain</DialogTitle>
              <DialogDescription>
                {movingSubmission && (
                  <>
                    Data dari {format(new Date(movingSubmission.date), 'dd MMM yyyy', { locale: id })} {SHIFT_INFO[movingSubmission.shift].label} akan dipindahkan ke tanggal/shift baru.
                    Hanya data tipe link ini ({movingSubmission.shareable_links?.link_type || 'full'}) yang dipindahkan. Data lain di tujuan tetap aman.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div>
                <Label className="text-sm mb-2 block">Pilih Tanggal Tujuan</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !moveTargetDate && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {moveTargetDate ? format(moveTargetDate, 'dd MMMM yyyy', { locale: id }) : 'Pilih tanggal'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={moveTargetDate}
                      onSelect={setMoveTargetDate}
                      className="p-3 pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div>
                <Label className="text-sm mb-2 block">Pilih Shift Tujuan</Label>
                <Select value={moveTargetShift} onValueChange={setMoveTargetShift}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih shift" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pagi">Shift Pagi (06:00 - 18:00)</SelectItem>
                    <SelectItem value="malam">Shift Malam (18:00 - 06:00)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsMoveOpen(false)}>Batal</Button>
              <Button
                disabled={!moveTargetDate || !moveTargetShift || isProcessing}
                onClick={async () => {
                  if (!movingSubmission || !moveTargetDate || !moveTargetShift) return;
                  const newDateStr = format(moveTargetDate, 'yyyy-MM-dd');
                  if (newDateStr === movingSubmission.date && moveTargetShift === movingSubmission.shift) {
                    toast.error('Tanggal dan shift tujuan sama dengan asal');
                    return;
                  }
                  setIsProcessing(true);
                  try {
                    // Determine link_type from the submission's shareable_link
                    const linkType = movingSubmission.shareable_links?.link_type || 'full';
                    
                    // Detect actual type from allowed_fields if link_type is 'full'
                    let effectiveType = linkType;
                    if (linkType === 'full' && movingSubmission.shareable_links?.allowed_fields) {
                      const fields = movingSubmission.shareable_links.allowed_fields;
                      const hasLinkTypeField = fields.find((f: string) => f.startsWith('__link_type__'));
                      if (hasLinkTypeField) {
                        effectiveType = (hasLinkTypeField as string).replace('__link_type__', '');
                      }
                    }

                    // 1. Remove this submission's data from source operation_log (partial revert)
                    // Find source operation log
                    const { data: sourceLog } = await supabase
                      .from('operation_logs')
                      .select('*')
                      .eq('date', movingSubmission.date)
                      .eq('shift', movingSubmission.shift)
                      .is('deleted_at', null)
                      .maybeSingle();

                    if (sourceLog) {
                      // Clear only the relevant fields from source based on link type
                      if (effectiveType === 'hm_km' || effectiveType === 'full') {
                        // Clear equipment HM/KM/operator data from source
                        const equipData = movingSubmission.equipment_data || [];
                        for (const eq of equipData) {
                          const eqCode = eq.equipment_code;
                          if (eqCode) {
                            await supabase
                              .from('equipment_logs')
                              .update({ 
                                operator_name: null, 
                                hm_start: null, hm_end: null, 
                                km_start: null, km_end: null,
                                hm_pending: false, km_pending: false,
                                status: 'standby'
                              })
                              .eq('operation_log_id', sourceLog.id)
                              .eq('equipment_code', eqCode);
                          }
                        }
                      }
                      if (effectiveType === 'fuel') {
                        // Clear fuel data from source equipment
                        const equipData = movingSubmission.equipment_data || [];
                        for (const eq of equipData) {
                          const eqCode = eq.equipment_code;
                          if (eqCode) {
                            await supabase
                              .from('equipment_logs')
                              .update({ fuel_filled: null, fuel_pending: false })
                              .eq('operation_log_id', sourceLog.id)
                              .eq('equipment_code', eqCode);
                          }
                        }
                        // Clear fuel balance from source
                        await supabase
                          .from('operation_logs')
                          .update({ fuel_stock_start: null, fuel_stock_end: null, fuel_added: null })
                          .eq('id', sourceLog.id);
                      }
                      if (effectiveType === 'production') {
                        // Clear production data from source
                        await supabase
                          .from('operation_logs')
                          .update({ 
                            mining_volume: null, washing_volume: null, barging_volume: null, 
                            stock_ore: null, mining_pit_breakdown: null, washing_pit_breakdown: null, barging_pit_breakdown: null 
                          })
                          .eq('id', sourceLog.id);
                      }
                    }

                    // 2. Update the pending_submission to the new date/shift and re-approve
                    const { error: updateError } = await supabase
                      .from('pending_submissions')
                      .update({ date: newDateStr, shift: moveTargetShift, status: 'pending' })
                      .eq('id', movingSubmission.id);
                    
                    if (updateError) throw updateError;
                    
                    // 3. Re-approve at the new date/shift (auto_approve trigger will merge data)
                    const updatedSubmission = { ...movingSubmission, date: newDateStr, shift: moveTargetShift as 'pagi' | 'malam', status: 'pending' as const };
                    await approveSubmission(updatedSubmission);
                    
                    toast.success(`Data dipindahkan ke ${format(moveTargetDate, 'dd MMM yyyy', { locale: id })} ${SHIFT_INFO[moveTargetShift as 'pagi' | 'malam'].label}`);
                    setIsMoveOpen(false);
                    setMovingSubmission(null);
                    fetchSubmissions();
                  } catch (err: any) {
                    console.error('Error moving submission:', err);
                    toast.error('Gagal memindahkan data: ' + (err?.message || 'Unknown error'));
                  } finally {
                    setIsProcessing(false);
                  }
                }}
              >
                {isProcessing ? 'Memindahkan...' : 'Pindahkan'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  );
};

export default PendingSubmissionsReview;
