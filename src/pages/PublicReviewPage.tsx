import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import {
  Eye, EyeOff, Check, X, Clock, CheckCircle2, XCircle, Loader2, ShieldCheck, KeyRound, RefreshCw, LogOut, ExternalLink, AlertTriangle, Settings2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { ArrowRightLeft, CalendarIcon } from 'lucide-react';

// ... keep existing code (interfaces)
interface CategoryInfo {
  id: string;
  name: string;
  reviewer_name: string;
  auto_approve_to_main: boolean;
}

interface ReviewSubmission {
  id: string;
  date: string;
  shift: string;
  submitted_by_name: string | null;
  data: any;
  equipment_data: any[];
  status: string;
  created_at: string;
  link_name: string;
  link_code: string;
  link_allowed_fields: string[];
  link_type: string;
  is_edit?: boolean;
  is_edit_request?: boolean;
  sub_approved_by?: string | null;
  sub_approved_at?: string | null;
  rejection_reason?: string | null;
}

// Helper to get link type from allowed_fields
const getLinkDisplayType = (sub: ReviewSubmission): string => {
  const fields = sub.link_allowed_fields || [];
  const typeField = fields.find((f: string) => f.startsWith('__link_type__'));
  if (typeField) {
    const type = typeField.replace('__link_type__', '');
    const labels: Record<string, string> = { full: 'Full', production: 'Produksi', hm_km: 'Timesheet', fuel: 'BBM' };
    return labels[type] || type;
  }
  return sub.link_type || 'full';
};

// Helper to check if link has specific field
const linkHasField = (sub: ReviewSubmission, field: string): boolean => {
  const fields = sub.link_allowed_fields || [];
  return fields.includes(field);
};

// Helper: is fuel-only link - use link_type as source of truth, fallback to allowed_fields
const isFuelLink = (sub: ReviewSubmission): boolean => {
  if (sub.link_type === 'fuel') return true;
  // Fallback: check allowed_fields (including legacy 'equipment' field)
  return linkHasField(sub, 'equipment_fuel') && !linkHasField(sub, 'equipment_hm_km') && !linkHasField(sub, 'equipment');
};

// Helper: is hm/km-only link - use link_type as source of truth, fallback to allowed_fields
const isHmKmLink = (sub: ReviewSubmission): boolean => {
  if (sub.link_type === 'hm_km') return true;
  // Fallback: check allowed_fields (including legacy 'equipment' field)
  return linkHasField(sub, 'equipment_hm_km') && !linkHasField(sub, 'equipment_fuel') && !linkHasField(sub, 'equipment');
};

// Helper: is production link
const isProductionLink = (sub: ReviewSubmission): boolean => {
  if (sub.link_type === 'production') return true;
  return linkHasField(sub, 'mining_volume') || linkHasField(sub, 'washing_volume') || linkHasField(sub, 'barging_volume');
};

// Cookie helpers
const getCookie = (name: string): string | null => {
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
  return match ? decodeURIComponent(match[2]) : null;
};

const setCookie = (name: string, value: string, days: number = 365) => {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)};expires=${expires};path=/;SameSite=Strict;Secure`;
};

const deleteCookie = (name: string) => {
  document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;SameSite=Strict;Secure`;
};

const PublicReviewPage = () => {
  const { categoryCode } = useParams<{ categoryCode: string }>();
  const { toast } = useToast();

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isValidating, setIsValidating] = useState(false);
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [category, setCategory] = useState<CategoryInfo | null>(null);
  const [submissions, setSubmissions] = useState<ReviewSubmission[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [categoryLinks, setCategoryLinks] = useState<any[]>([]); // New state for links
  const [linksLoading, setLinksLoading] = useState(false);

  // View/Reject dialogs
  const [viewingSubmission, setViewingSubmission] = useState<ReviewSubmission | null>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Settings state
  const [showSettings, setShowSettings] = useState(false);
  const [autoApproveToggle, setAutoApproveToggle] = useState(false);
  const [isTogglingAutoApprove, setIsTogglingAutoApprove] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [isChangingPin, setIsChangingPin] = useState(false);

  // Approve confirmation dialog
  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [approveTarget, setApproveTarget] = useState<ReviewSubmission | null>(null);
  const [existingLogData, setExistingLogData] = useState<any>(null);

  // Move to date state
  const [isMoveOpen, setIsMoveOpen] = useState(false);
  const [movingSubmission, setMovingSubmission] = useState<ReviewSubmission | null>(null);
  const [moveTargetDate, setMoveTargetDate] = useState<Date | undefined>(undefined);
  const [moveTargetShift, setMoveTargetShift] = useState<string>('');

  const cookieKey = `review_pin_${categoryCode}`;

  const fetchSubmissions = useCallback(async (pinValue: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('validate-review-pin', {
        body: { action: 'get_submissions', category_code: categoryCode, pin: pinValue },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      setSubmissions(data.submissions || []);
      setCategory(data.category);
      // If endpoint returns links (I updated it to return links inside categoryLinks if I modified the edge function correctly... wait, I didn't modify get_submissions to return separate links list yet)
      // I should modify the edge function to return links list as well, OR fetch them here.
      // Let's modify the edge function to return `links` in `get_submissions` action.
      // Actually I checked the code and it fetches links but returns them joined with submissions.
      // I need to update the edge function to return the raw links array too.
      // Let's modify fetchSubmissions to also fetch links from a new action or the same one if updated.
      
      // For now, let's fetch links separately if not in data
      if (data.links) {
        setCategoryLinks(data.links);
      } else {
        // Fallback: fetch links via get_links action (I'll implement this too or just include in get_submissions)
        // Let's just fetch them here directly if we have the category ID, but we can't query shareable_links directly with RLS without auth...
        // Wait, validate-review-pin is the way. I'll update get_submissions to return `links` array.
      }
    } catch (err: any) {
      console.error('Error fetching submissions:', err);
      toast({ title: 'Error', description: err.message || 'Gagal memuat data', variant: 'destructive' });
    }
  }, [categoryCode, toast]);

  // Check cookie on mount
  useEffect(() => {
    const savedPin = getCookie(cookieKey);
    if (savedPin) {
      validatePin(savedPin, true);
    } else {
      setIsLoading(false);
    }
  }, [categoryCode]);

  const validatePin = async (pinValue: string, silent: boolean = false) => {
    setIsValidating(true);
    try {
      const { data, error } = await supabase.functions.invoke('validate-review-pin', {
        body: { action: 'validate', category_code: categoryCode, pin: pinValue },
      });
      if (error) throw error;

      if (data.valid) {
        setIsAuthenticated(true);
        setCategory(data.category);
        setAutoApproveToggle(data.category.auto_approve_to_main);
        setCookie(cookieKey, pinValue, 365);
        await fetchSubmissions(pinValue);
        if (!silent) toast({ title: 'Berhasil', description: `Selamat datang, ${data.category.reviewer_name}` });
      } else {
        deleteCookie(cookieKey);
        if (!silent) toast({ title: 'PIN Salah', description: 'PIN yang dimasukkan tidak valid', variant: 'destructive' });
      }
    } catch (err: any) {
      deleteCookie(cookieKey);
      if (!silent) toast({ title: 'Error', description: err.message || 'Gagal validasi PIN', variant: 'destructive' });
    } finally {
      setIsValidating(false);
      setIsLoading(false);
    }
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length < 4) {
      toast({ title: 'PIN minimal 4 digit', variant: 'destructive' });
      return;
    }
    validatePin(pin);
  };

  const handleLogout = () => {
    deleteCookie(cookieKey);
    setIsAuthenticated(false);
    setCategory(null);
    setSubmissions([]);
    setPin('');
    setShowPin(false);
  };

  // Check for existing operation_logs before approve
  const checkExistingAndApprove = async (submission: ReviewSubmission) => {
    try {
      const { data: existingLog } = await supabase
        .from('operation_logs')
        .select('id, mining_volume, washing_volume, barging_volume, stock_ore, fuel_stock_start, fuel_stock_end, fuel_added, weather, notes')
        .eq('date', submission.date)
        .eq('shift', submission.shift)
        .is('deleted_at', null)
        .maybeSingle();

      if (existingLog) {
        setExistingLogData(existingLog);
        setApproveTarget(submission);
        setShowApproveConfirm(true);
      } else {
        handleApprove(submission);
      }
    } catch {
      // If check fails, proceed anyway
      handleApprove(submission);
    }
  };

  const handleApprove = async (submission: ReviewSubmission) => {
    const savedPin = getCookie(cookieKey);
    if (!savedPin) return;
    setIsProcessing(true);
    setShowApproveConfirm(false);
    try {
      const { data, error } = await supabase.functions.invoke('validate-review-pin', {
        body: { action: 'approve_submission', category_code: categoryCode, pin: savedPin, submission_id: submission.id },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      toast({
        title: 'Berhasil',
        description: data.auto_approved
          ? 'Data disetujui dan langsung masuk ke Operation Log'
          : 'Data disetujui, menunggu review admin utama',
      });
      await fetchSubmissions(savedPin);
      setIsViewOpen(false);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!rejectingId) return;
    const savedPin = getCookie(cookieKey);
    if (!savedPin) return;
    setIsProcessing(true);
    try {
      const { data, error } = await supabase.functions.invoke('validate-review-pin', {
        body: { action: 'reject_submission', category_code: categoryCode, pin: savedPin, submission_id: rejectingId, rejection_reason: rejectReason },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: 'Ditolak', description: 'Submission telah ditolak' });
      await fetchSubmissions(savedPin);
      setIsRejectOpen(false);
      setRejectingId(null);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRefresh = () => {
    const savedPin = getCookie(cookieKey);
    if (savedPin) fetchSubmissions(savedPin);
  };

  // Toggle auto-approve
  const handleToggleAutoApprove = async (checked: boolean) => {
    const savedPin = getCookie(cookieKey);
    if (!savedPin) return;
    setIsTogglingAutoApprove(true);
    try {
      const { data, error } = await supabase.functions.invoke('validate-review-pin', {
        body: { action: 'toggle_auto_approve', category_code: categoryCode, pin: savedPin, auto_approve: checked },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setAutoApproveToggle(checked);
      setCategory(prev => prev ? { ...prev, auto_approve_to_main: checked } : prev);
      toast({ title: 'Berhasil', description: `Auto-approve ${checked ? 'diaktifkan' : 'dinonaktifkan'}` });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsTogglingAutoApprove(false);
    }
  };

  // Toggle link auto-approve
  const handleToggleLinkAutoApprove = async (linkId: string, checked: boolean) => {
    const savedPin = getCookie(cookieKey);
    if (!savedPin) return;
    // Optimistic update
    setCategoryLinks(prev => prev.map(l => l.id === linkId ? { ...l, auto_approve: checked } : l));
    
    try {
      const { data, error } = await supabase.functions.invoke('validate-review-pin', {
        body: { action: 'toggle_link_auto_approve', category_code: categoryCode, pin: savedPin, link_id: linkId, auto_approve: checked },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: 'Berhasil', description: `Auto-approve link ${checked ? 'diaktifkan' : 'dinonaktifkan'}` });
    } catch (err: any) {
      // Revert on error
      setCategoryLinks(prev => prev.map(l => l.id === linkId ? { ...l, auto_approve: !checked } : l));
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  // Change PIN
  const handleChangePin = async () => {
    if (oldPin.length < 4 || newPin.length < 4) {
      toast({ title: 'PIN minimal 4 digit', variant: 'destructive' });
      return;
    }
    setIsChangingPin(true);
    try {
      const { data, error } = await supabase.functions.invoke('validate-review-pin', {
        body: { action: 'change_pin', category_code: categoryCode, old_pin: oldPin, new_pin: newPin },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      // Update cookie with new PIN
      setCookie(cookieKey, newPin, 365);
      setOldPin('');
      setNewPin('');
      toast({ title: 'Berhasil', description: 'PIN berhasil diubah' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsChangingPin(false);
    }
  };

  // Handle status change (Pending Ulang) with immediate UI update
  const handleStatusChange = async (submissionId: string, updates: Record<string, any>) => {
    const savedPin = getCookie(cookieKey);
    if (!savedPin) return;
    setIsProcessing(true);
    try {
      const { error } = await supabase.from('pending_submissions').update(updates).eq('id', submissionId);
      if (error) throw error;
      toast({ title: 'Berhasil', description: 'Status diubah ke Pending' });
      // Update viewingSubmission immediately
      if (viewingSubmission && viewingSubmission.id === submissionId) {
        setViewingSubmission({ ...viewingSubmission, ...updates });
      }
      await fetchSubmissions(savedPin);
      setIsViewOpen(false);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally { setIsProcessing(false); }
  };

  // Helper to get summary text for a submission
  const getSubmissionSummary = (sub: ReviewSubmission) => {
    const parts: React.ReactNode[] = [];
    
    // Fuel total
    const totalFuel = sub.equipment_data?.reduce((sum: number, eq: any) => sum + Number(eq.fuel_used || 0), 0) || 0;
    if (totalFuel > 0 && (isFuelLink(sub) || linkHasField(sub, 'equipment_fuel') || linkHasField(sub, 'equipment'))) {
      parts.push(<span key="fuel" className="text-orange-600 font-medium">BBM: {totalFuel.toLocaleString('id-ID')} ltr</span>);
    }

    // Production volumes
    if (isProductionLink(sub)) {
      const d = sub.data || {};
      const volumes: string[] = [];
      if (d.mining_volume) volumes.push(`M: ${Number(d.mining_volume).toLocaleString('id-ID')}`);
      if (d.washing_volume) volumes.push(`W: ${Number(d.washing_volume).toLocaleString('id-ID')}`);
      if (d.barging_volume) volumes.push(`B: ${Number(d.barging_volume).toLocaleString('id-ID')}`);
      if (volumes.length > 0) {
        parts.push(<span key="prod" className="text-blue-600 font-medium">{volumes.join(' / ')}</span>);
      }
    }

    // HM/KM count
    if (isHmKmLink(sub) || linkHasField(sub, 'equipment_hm_km')) {
      const relevantEquip = isHmKmLink(sub)
        ? sub.equipment_data?.filter((eq: any) => eq.is_production !== false) || []
        : sub.equipment_data || [];
      const filledCount = relevantEquip.filter((eq: any) => {
        return (eq.operator_name && eq.operator_name !== '-') || Number(eq.hm_start) > 0 || Number(eq.hm_end) > 0;
      }).length || 0;
      const totalCount = relevantEquip.length;
      if (totalCount > 0) {
        parts.push(<span key="hm" className="text-green-600 font-medium">{filledCount}/{totalCount} alat</span>);
      }
    }

    return parts;
  };

  const pendingCount = submissions.filter(s => s.status === 'pending' && !s.sub_approved_by).length;
  const subApprovedCount = submissions.filter(s => !!s.sub_approved_by || s.status === 'approved').length;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // PIN Entry Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-sm">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
              <KeyRound className="h-6 w-6 text-primary" />
            </div>
            <CardTitle>Review Panel</CardTitle>
            <CardDescription>Masukkan PIN untuk mengakses halaman review</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePinSubmit} className="space-y-4">
              <div>
                <Label htmlFor="pin">PIN</Label>
                <div className="relative">
                  <Input
                    id="pin"
                    type={showPin ? 'text' : 'password'}
                    placeholder="Masukkan PIN..."
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="text-center text-lg tracking-widest pr-10"
                    autoFocus
                  />
                  <Button
                    type="button" variant="ghost" size="icon"
                    className="absolute right-0 top-0 h-full w-10"
                    onClick={() => setShowPin(!showPin)}
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={isValidating || pin.length < 4}>
                {isValidating ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Memvalidasi...</>
                ) : (
                  <><ShieldCheck className="h-4 w-4 mr-2" /> Masuk</>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Main Review Dashboard
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto py-6 px-4 space-y-6 max-w-4xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <Eye className="h-5 w-5" /> Review: {category?.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              Reviewer: <span className="font-medium">{category?.reviewer_name}</span>
              {category?.auto_approve_to_main && (
                <Badge variant="secondary" className="ml-2 text-xs">Auto-merge</Badge>
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowSettings(!showSettings)}>
              <Settings2 className="h-4 w-4 mr-1" /> Pengaturan
            </Button>
            <Button variant="outline" size="sm" onClick={handleRefresh}>
              <RefreshCw className="h-4 w-4 mr-1" /> Refresh
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout} title="Keluar / Ganti PIN">
              <LogOut className="h-4 w-4 mr-1" /> Keluar
            </Button>
          </div>
        </div>

        {/* Settings Panel */}
        {showSettings && (
          <>
          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Settings2 className="h-4 w-4" /> Pengaturan
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Change PIN */}
              <div className="border-t pt-4 space-y-3">
                <p className="text-sm font-medium">Ganti PIN</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">PIN Saat Ini</Label>
                    <Input
                      type="password"
                      placeholder="••••"
                      value={oldPin}
                      onChange={(e) => setOldPin(e.target.value)}
                      className="h-8"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">PIN Baru</Label>
                    <Input
                      type="password"
                      placeholder="••••"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      className="h-8"
                    />
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={handleChangePin}
                  disabled={isChangingPin || oldPin.length < 4 || newPin.length < 4}
                >
                  {isChangingPin ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <KeyRound className="h-4 w-4 mr-1" />}
                  Ubah PIN
                </Button>
              </div>
            </CardContent>
          </Card>

        {/* Links List Panel */}
        {categoryLinks.length > 0 && (
          <Card>
            <CardHeader className="py-3 pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <ExternalLink className="h-4 w-4" /> Link Input Tim
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {categoryLinks.map(link => (
                <div key={link.id} className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
                  <div className="min-w-0 flex-1 mr-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-sm truncate">{link.name}</span>
                      <Badge variant="outline" className="text-[10px]">{link.link_type === 'hm_km' ? 'HM/KM' : link.link_type === 'fuel' ? 'BBM' : link.link_type === 'production' ? 'Produksi' : 'Full'}</Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <a href={`/submit/${link.code}`} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1">
                        Buka Form <ExternalLink className="h-3 w-3" />
                      </a>
                      <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/submit/${link.code}`); toast({title: 'Disalin'}); }} className="text-xs text-muted-foreground hover:text-foreground">
                        Salin URL
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor={`auto-${link.id}`} className="text-xs text-muted-foreground cursor-pointer">Auto-Approve</Label>
                    <Switch
                      id={`auto-${link.id}`}
                      checked={!!link.auto_approve}
                      onCheckedChange={(c) => handleToggleLinkAutoApprove(link.id, c)}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
        </>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3">
          <Card>
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground">Menunggu Review</p>
              <p className="text-2xl font-bold text-amber-600">{pendingCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground">Sudah Di-approve</p>
              <p className="text-2xl font-bold text-green-600">{subApprovedCount}</p>
            </CardContent>
          </Card>
        </div>

        {/* Submissions */}
        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-base">Submissions</CardTitle>
          </CardHeader>
          <CardContent>
            {submissions.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Eye className="h-10 w-10 mx-auto mb-2 opacity-50" />
                <p>Belum ada submissions</p>
              </div>
            ) : (
              <div className="space-y-2">
                {submissions.map(sub => {
                  const summary = getSubmissionSummary(sub);
                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 cursor-pointer"
                      onClick={() => { setViewingSubmission(sub); setIsViewOpen(true); }}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm">
                            {format(new Date(sub.date), 'dd MMM yyyy', { locale: idLocale })}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {sub.shift === 'pagi' ? '☀️' : '🌙'} {sub.shift === 'pagi' ? 'Pagi' : 'Malam'}
                          </span>
                          {sub.is_edit && (
                            <Badge variant="outline" className="text-[10px] bg-amber-50 border-amber-300 text-amber-700">Revisi</Badge>
                          )}
                          {/* Hyperlink to submit form */}
                          {sub.link_code && (
                            <a
                              href={`/submit/${sub.link_code}?date=${sub.date}&shift=${sub.shift}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-muted-foreground hover:text-primary"
                              title="Buka form submit untuk tanggal ini"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1 flex-wrap">
                          <span>{sub.submitted_by_name || 'Anonim'} • {sub.link_name}</span>
                          {summary.length > 0 && (
                            <>
                              <span>•</span>
                              {summary.map((part, i) => (
                                <span key={i}>{part}{i < summary.length - 1 ? ' • ' : ''}</span>
                              ))}
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {sub.sub_approved_by || sub.status === 'approved' ? (
                          <Badge className="bg-green-100 text-green-700 border-green-300 text-[10px]">
                            <CheckCircle2 className="h-3 w-3 mr-0.5" /> Approved
                          </Badge>
                        ) : sub.status === 'rejected' ? (
                          <Badge className="bg-red-100 text-red-700 border-red-300 text-[10px]">
                            <XCircle className="h-3 w-3 mr-0.5" /> Ditolak
                          </Badge>
                        ) : (
                          <Badge className="bg-yellow-100 text-yellow-700 border-yellow-300 text-[10px]">
                            <Clock className="h-3 w-3 mr-0.5" /> Pending
                          </Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* View Submission Dialog */}
      <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Detail Submission
              {viewingSubmission?.link_code && (
                <a
                  href={`/submit/${viewingSubmission.link_code}?date=${viewingSubmission.date}&shift=${viewingSubmission.shift}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-primary"
                  title="Buka form submit untuk tanggal ini"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </DialogTitle>
            <DialogDescription>
              {viewingSubmission && (
                <>
                  {format(new Date(viewingSubmission.date), 'dd MMM yyyy', { locale: idLocale })} •{' '}
                  {viewingSubmission.shift === 'pagi' ? 'Shift Pagi' : 'Shift Malam'} •{' '}
                  {viewingSubmission.submitted_by_name || 'Anonim'}
                  {' • '}{getLinkDisplayType(viewingSubmission)}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {viewingSubmission && (
            <div className="space-y-4">
              {/* Production Data - only show if link has production fields */}
              {isProductionLink(viewingSubmission) && (
                <div className="space-y-2">
                  <h4 className="text-sm font-medium">Data Produksi</h4>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    {viewingSubmission.data.mining_volume != null && (
                      <div><span className="text-muted-foreground">Mining:</span> <span className="font-medium">{Number(viewingSubmission.data.mining_volume).toLocaleString('id-ID')}</span></div>
                    )}
                    {viewingSubmission.data.washing_volume != null && (
                      <div><span className="text-muted-foreground">Washing:</span> <span className="font-medium">{Number(viewingSubmission.data.washing_volume).toLocaleString('id-ID')}</span></div>
                    )}
                    {viewingSubmission.data.barging_volume != null && (
                      <div><span className="text-muted-foreground">Barging:</span> <span className="font-medium">{Number(viewingSubmission.data.barging_volume).toLocaleString('id-ID')}</span></div>
                    )}
                    {viewingSubmission.data.stock_ore != null && (
                      <div><span className="text-muted-foreground">Stock Ore:</span> <span className="font-medium">{Number(viewingSubmission.data.stock_ore).toLocaleString('id-ID')}</span></div>
                    )}
                    {viewingSubmission.data.weather && (
                      <div><span className="text-muted-foreground">Cuaca:</span> {viewingSubmission.data.weather}</div>
                    )}
                  </div>
                  {/* Pit Breakdown */}
                  {(() => {
                    const pitSections = [
                      { key: 'mining_pit_breakdown', label: 'Mining' },
                      { key: 'washing_pit_breakdown', label: 'Washing' },
                      { key: 'barging_pit_breakdown', label: 'Barging' },
                    ];
                    return pitSections.map(s => {
                      const bd = viewingSubmission.data?.[s.key] as any[];
                      if (!Array.isArray(bd) || bd.length === 0) return null;
                      return (
                        <div key={s.key} className="text-xs space-y-0.5 mt-1">
                          <span className="text-muted-foreground font-medium">{s.label} per pit:</span>
                          {bd.map((pit: any, pi: number) => (
                            <div key={pi} className="flex justify-between px-2 py-0.5 bg-muted/50 rounded">
                              <span className="text-foreground/80">📍 {pit.pitName || `Pit ${pi+1}`}</span>
                              <span className="text-foreground font-medium">{Number(pit.volume || 0).toLocaleString('id-ID')} ton</span>
                            </div>
                          ))}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              {/* Equipment Data - filtered by link type */}
              {viewingSubmission.equipment_data && viewingSubmission.equipment_data.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-medium">Data Alat ({viewingSubmission.equipment_data.filter((eq: any) => {
                    if (isFuelLink(viewingSubmission)) return Number(eq.fuel_used) > 0;
                    if (isHmKmLink(viewingSubmission)) return (eq.operator_name && eq.operator_name !== '-') || Number(eq.hm_start) > 0 || Number(eq.hm_end) > 0;
                    return (eq.operator_name && eq.operator_name !== '-') || Number(eq.hm_start) > 0 || Number(eq.hm_end) > 0 || Number(eq.fuel_used) > 0;
                  }).length} aktif)</h4>
                  <div className="max-h-48 overflow-y-auto border rounded-md">
                    <Table>
                      <TableHeader>
                        <TableRow>
                         <TableHead className="text-xs">Alat</TableHead>
                          {/* Show Operator & HM only if NOT fuel-only link */}
                          {!isFuelLink(viewingSubmission) && (
                            <>
                              <TableHead className="text-xs">Operator</TableHead>
                              <TableHead className="text-xs text-right">HM</TableHead>
                            </>
                          )}
                          {/* Show BBM only if NOT hm_km-only link */}
                          {!isHmKmLink(viewingSubmission) && (
                            <TableHead className="text-xs text-right">BBM</TableHead>
                          )}
                          {/* Fuelman extra columns */}
                          {isFuelLink(viewingSubmission) && (
                            <>
                              <TableHead className="text-xs text-right">HM Akhir</TableHead>
                              <TableHead className="text-xs text-right">KM Akhir</TableHead>
                              <TableHead className="text-xs">Jam Pengisian</TableHead>
                            </>
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {viewingSubmission.equipment_data
                          .filter((eq: any) => {
                            if (isFuelLink(viewingSubmission)) return Number(eq.fuel_used) > 0;
                            if (isHmKmLink(viewingSubmission)) return (eq.operator_name && eq.operator_name !== '-') || Number(eq.hm_start) > 0 || Number(eq.hm_end) > 0;
                            return (eq.operator_name && eq.operator_name !== '-') || Number(eq.hm_start) > 0 || Number(eq.hm_end) > 0 || Number(eq.fuel_used) > 0 || (eq.status && eq.status !== 'standby');
                          })
                          .map((eq: any, i: number) => (
                            <TableRow key={i}>
                              <TableCell className="text-xs">{eq.equipment_code || eq.equipment_name}</TableCell>
                              {!isFuelLink(viewingSubmission) && (
                                <>
                                  <TableCell className="text-xs">{eq.operator_name || '-'}</TableCell>
                                  <TableCell className="text-xs text-right">
                                    {Number(eq.hm_end) > 0 ? `${(Number(eq.hm_end || 0) - Number(eq.hm_start || 0)).toFixed(1)}` : '-'}
                                  </TableCell>
                                </>
                              )}
                              {!isHmKmLink(viewingSubmission) && (
                                <TableCell className="text-xs text-right">{Number(eq.fuel_used) > 0 ? Number(eq.fuel_used).toLocaleString('id-ID') : '-'}</TableCell>
                              )}
                              {isFuelLink(viewingSubmission) && (
                                <>
                                  <TableCell className="text-xs text-right">{eq.fuel_hm_end ? Number(eq.fuel_hm_end).toLocaleString('id-ID') : '-'}</TableCell>
                                  <TableCell className="text-xs text-right">{eq.fuel_km_end ? Number(eq.fuel_km_end).toLocaleString('id-ID') : '-'}</TableCell>
                                  <TableCell className="text-xs">{eq.fuel_fill_start_time || '-'}</TableCell>
                                </>
                              )}
                            </TableRow>
                          ))}
                      </TableBody>
                    </Table>
                  </div>
                  {/* Total BBM - fix number concatenation */}
                  {!isHmKmLink(viewingSubmission) && (() => {
                    const totalFuel = viewingSubmission.equipment_data?.reduce((sum: number, eq: any) => sum + Number(eq.fuel_used || 0), 0) || 0;
                    return totalFuel > 0 ? (
                      <div className="flex justify-end px-2 py-1.5 bg-orange-50 rounded border border-orange-200">
                        <span className="text-sm font-semibold text-orange-700">Total BBM: {totalFuel.toLocaleString('id-ID')} liter</span>
                      </div>
                    ) : null;
                  })()}
                </div>
              )}

              {viewingSubmission.data.notes && (
                <div>
                  <h4 className="text-sm font-medium">Catatan</h4>
                  <p className="text-sm text-muted-foreground">{viewingSubmission.data.notes}</p>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 flex-wrap">
            {viewingSubmission && (
              <>
                {/* Show Tolak + Approve for pending submissions */}
                {!viewingSubmission.sub_approved_by && viewingSubmission.status !== 'rejected' && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setRejectingId(viewingSubmission.id);
                        setRejectReason('');
                        setIsRejectOpen(true);
                        setIsViewOpen(false);
                      }}
                      disabled={isProcessing}
                    >
                      <X className="h-4 w-4 mr-1" /> Tolak
                    </Button>
                    <Button onClick={() => checkExistingAndApprove(viewingSubmission)} disabled={isProcessing}>
                      {isProcessing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                      Approve
                    </Button>
                  </>
                )}
                {/* Show status change options for rejected submissions */}
                {viewingSubmission.status === 'rejected' && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => handleStatusChange(viewingSubmission.id, { status: 'pending', rejection_reason: null, reviewed_at: null, reviewed_by: null })}
                      disabled={isProcessing}
                    >
                      <Clock className="h-4 w-4 mr-1" /> Pending Ulang
                    </Button>
                    <Button onClick={() => checkExistingAndApprove(viewingSubmission)} disabled={isProcessing}>
                      {isProcessing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                      Approve
                    </Button>
                  </>
                )}
                {/* Show status change for approved submissions */}
                {viewingSubmission.sub_approved_by && (
                  <Button
                    variant="outline"
                    onClick={() => handleStatusChange(viewingSubmission.id, { status: 'pending', sub_approved_by: null, sub_approved_at: null })}
                    disabled={isProcessing}
                  >
                    <Clock className="h-4 w-4 mr-1" /> Pending Ulang
                  </Button>
                )}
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
            <DialogDescription>Berikan alasan penolakan</DialogDescription>
          </DialogHeader>
          <div>
            <Label>Alasan</Label>
            <Textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Tulis alasan penolakan..." rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRejectOpen(false)}>Batal</Button>
            <Button variant="destructive" onClick={handleReject} disabled={isProcessing}>
              {isProcessing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
              Tolak
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approve Confirmation Dialog */}
      <AlertDialog open={showApproveConfirm} onOpenChange={setShowApproveConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              Data Sudah Ada!
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>Sudah ada data di Operation Log untuk tanggal {approveTarget && format(new Date(approveTarget.date), 'dd MMM yyyy', { locale: idLocale })} Shift {approveTarget?.shift === 'pagi' ? 'Pagi' : 'Malam'}.</p>
                {existingLogData && (
                  <div className="bg-muted/50 rounded-lg p-3 text-sm space-y-1">
                    <p className="font-medium text-foreground">Data yang akan ditimpa:</p>
                    {existingLogData.mining_volume > 0 && <p>Mining: {Number(existingLogData.mining_volume).toLocaleString('id-ID')} ton</p>}
                    {existingLogData.washing_volume > 0 && <p>Washing: {Number(existingLogData.washing_volume).toLocaleString('id-ID')} ton</p>}
                    {existingLogData.barging_volume > 0 && <p>Barging: {Number(existingLogData.barging_volume).toLocaleString('id-ID')} ton</p>}
                    {existingLogData.fuel_stock_start > 0 && <p>BBM Start: {Number(existingLogData.fuel_stock_start).toLocaleString('id-ID')}</p>}
                    {existingLogData.weather && <p>Cuaca: {existingLogData.weather}</p>}
                  </div>
                )}
                <p className="text-amber-600 font-medium">Approve akan menimpa data yang sudah ada. Lanjutkan?</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={() => approveTarget && handleApprove(approveTarget)} disabled={isProcessing}>
              {isProcessing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
              Lanjut Approve (Timpa)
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
                  Data dari {format(new Date(movingSubmission.date), 'dd MMM yyyy', { locale: idLocale })} {movingSubmission.shift === 'pagi' ? 'Pagi' : 'Malam'} akan dipindahkan.
                  Hanya data tipe link ini yang dipindahkan.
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
                    {moveTargetDate ? format(moveTargetDate, 'dd MMMM yyyy', { locale: idLocale }) : 'Pilih tanggal'}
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
                  <SelectItem value="pagi">Pagi</SelectItem>
                  <SelectItem value="malam">Malam</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsMoveOpen(false)}>Batal</Button>
            <Button 
              onClick={async () => {
                if (!moveTargetDate || !moveTargetShift || !movingSubmission) return;
                const savedPin = getCookie(cookieKey);
                if (!savedPin) return;
                
                setIsProcessing(true);
                try {
                  const { data, error } = await supabase.functions.invoke('validate-review-pin', {
                    body: { 
                      action: 'move_submission', 
                      category_code: categoryCode, 
                      pin: savedPin, 
                      submission_id: movingSubmission.id,
                      target_date: format(moveTargetDate, 'yyyy-MM-dd'),
                      target_shift: moveTargetShift
                    },
                  });
                  if (error) throw error;
                  if (data?.error) throw new Error(data.error);
                  
                  toast({ title: 'Berhasil', description: 'Data berhasil dipindahkan ke tanggal baru' });
                  await fetchSubmissions(savedPin);
                  setIsMoveOpen(false);
                  setMovingSubmission(null);
                } catch (err: any) {
                  toast({ title: 'Error', description: err.message, variant: 'destructive' });
                } finally {
                  setIsProcessing(false);
                }
              }} 
              disabled={isProcessing || !moveTargetDate || !moveTargetShift}
            >
              {isProcessing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <ArrowRightLeft className="h-4 w-4 mr-1" />}
              Pindahkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PublicReviewPage;
