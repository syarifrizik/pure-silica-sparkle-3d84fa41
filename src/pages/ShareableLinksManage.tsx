import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, ExternalLink, Link2, Plus, Settings2, Trash2, Check, X, Users, FolderOpen, KeyRound, ShieldCheck, Eye, EyeOff, ChevronDown, ChevronRight, Pencil } from 'lucide-react';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { useShareableLinks } from '@/hooks/useShareableLinks';
import { useToast } from '@/hooks/use-toast';
import { ALLOWED_FIELD_OPTIONS, SHIFT_INFO } from '@/types/shareableLink';
import type { ShareableLink, EquipmentPreset, LinkCategory } from '@/types/shareableLink';
import { supabase } from '@/integrations/supabase/client';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { useEquipmentTemplates } from '@/hooks/useOperationLogs';

const ShareableLinksManage = () => {
  const navigate = useNavigate();
  const { links, isLoading, createLink, updateLink, deleteLinks } = useShareableLinks();
  const { toast } = useToast();
  const { data: allTemplates = [] } = useEquipmentTemplates();
  
  const [selectedLinks, setSelectedLinks] = useState<string[]>([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<ShareableLink | null>(null);
  
  // Create form state
  const [newName, setNewName] = useState('');
  const [newShift, setNewShift] = useState<'pagi' | 'malam'>('pagi');
  const [newFields, setNewFields] = useState<string[]>(['mining_volume', 'washing_volume', 'barging_volume', 'weather', 'notes']);
  const [newAutoApprove, setNewAutoApprove] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newLinkType, setNewLinkType] = useState<'production' | 'hm_km' | 'fuel' | 'full'>('full');
  const [editLinkType, setEditLinkType] = useState<'production' | 'hm_km' | 'fuel' | 'full'>('full');
  const [editTrustedSubmitters, setEditTrustedSubmitters] = useState<string>('');
  // Per-link auto-approve date range
  const [editDaysBack, setEditDaysBack] = useState<string>('');
  const [editDaysForward, setEditDaysForward] = useState<string>('');
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null);
  const [preCreateCategoryId, setPreCreateCategoryId] = useState<string | null>(null);

  // Category management state
  const [categories, setCategories] = useState<LinkCategory[]>([]);
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catReviewerName, setCatReviewerName] = useState('');
  const [catPin, setCatPin] = useState('');
  const [catAutoApprove, setCatAutoApprove] = useState(false);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [showCatPin, setShowCatPin] = useState(false);

  // Edit category state
  const [isEditCategoryOpen, setIsEditCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<LinkCategory | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatReviewerName, setEditCatReviewerName] = useState('');
  const [editCatPin, setEditCatPin] = useState('');
  const [editCatAutoApprove, setEditCatAutoApprove] = useState(false);
  const [showEditCatPin, setShowEditCatPin] = useState(false);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [editCatDaysBack, setEditCatDaysBack] = useState<string>('');
  const [editCatDaysForward, setEditCatDaysForward] = useState<string>('');

  // Folder expand state
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());

  // Submitters per link (for display)
  const [submittersMap, setSubmittersMap] = useState<Record<string, string[]>>({});

  // Fetch submitters for all links
  useEffect(() => {
    const fetchSubmitters = async () => {
      if (links.length === 0) return;
      const { data, error } = await supabase
        .from('pending_submissions')
        .select('link_id, submitted_by_name')
        .in('link_id', links.map(l => l.id))
        .not('submitted_by_name', 'is', null);
      if (error) { console.error('Error fetching submitters:', error); return; }
      const map: Record<string, string[]> = {};
      data?.forEach(sub => {
        if (!map[sub.link_id]) map[sub.link_id] = [];
        if (sub.submitted_by_name && !map[sub.link_id].includes(sub.submitted_by_name)) {
          map[sub.link_id].push(sub.submitted_by_name);
        }
      });
      setSubmittersMap(map);
    };
    fetchSubmitters();
  }, [links]);

  // Fetch categories
  const fetchCategories = async () => {
    const { data, error } = await supabase
      .from('link_categories')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) setCategories(data as LinkCategory[]);
  };

  useEffect(() => { fetchCategories(); }, []);

  const handleCreateCategory = async () => {
    if (!catName || !catPin || !catReviewerName) {
      toast({ title: 'Error', description: 'Semua field harus diisi', variant: 'destructive' });
      return;
    }
    if (catPin.length < 4) {
      toast({ title: 'Error', description: 'PIN minimal 4 karakter', variant: 'destructive' });
      return;
    }
    setIsCreatingCategory(true);
    try {
      const { data, error } = await supabase.functions.invoke('validate-review-pin', {
        body: { action: 'create', name: catName, pin: catPin, reviewer_name: catReviewerName, auto_approve_to_main: catAutoApprove },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      setCategories(prev => [data.category, ...prev]);
      setCatName(''); setCatPin(''); setCatReviewerName(''); setCatAutoApprove(false); setShowCatPin(false);
      setIsCategoryDialogOpen(false);
      toast({ title: 'Berhasil', description: 'Kategori berhasil dibuat' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    const { error } = await supabase.from('link_categories').delete().eq('id', catId);
    if (!error) {
      setCategories(prev => prev.filter(c => c.id !== catId));
      toast({ title: 'Berhasil', description: 'Kategori dihapus' });
    }
  };

  const handleEditCategory = (cat: LinkCategory) => {
    setEditingCategory(cat);
    setEditCatName(cat.name);
    setEditCatReviewerName(cat.reviewer_name);
    setEditCatPin('');
    setEditCatAutoApprove(cat.auto_approve_to_main);
    setEditCatDaysBack(cat.auto_approve_days_back != null ? String(cat.auto_approve_days_back) : '');
    setEditCatDaysForward(cat.auto_approve_days_forward != null ? String(cat.auto_approve_days_forward) : '');
    setShowEditCatPin(false);
    setIsEditCategoryOpen(true);
  };

  const handleSaveCategory = async () => {
    if (!editingCategory) return;
    setIsSavingCategory(true);
    try {
      // Update name, reviewer, auto_approve
      const { error } = await supabase
        .from('link_categories')
        .update({
          name: editCatName,
          reviewer_name: editCatReviewerName,
          auto_approve_to_main: editCatAutoApprove,
          auto_approve_days_back: editCatDaysBack === '' ? null : parseInt(editCatDaysBack),
          auto_approve_days_forward: editCatDaysForward === '' ? null : parseInt(editCatDaysForward),
        } as any)
        .eq('id', editingCategory.id);
      if (error) throw error;

      // Update PIN if provided
      if (editCatPin.length >= 4) {
        const { data, error: pinError } = await supabase.functions.invoke('validate-review-pin', {
          body: { action: 'update_pin', category_id: editingCategory.id, pin: editCatPin },
        });
        if (pinError) throw pinError;
        if (data?.error) throw new Error(data.error);
      }

      await fetchCategories();
      setIsEditCategoryOpen(false);
      toast({ title: 'Berhasil', description: editCatPin.length >= 4 ? 'Kategori & PIN diperbarui' : 'Kategori diperbarui' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsSavingCategory(false);
    }
  };

  const handleCopyReviewLink = (code: string) => {
    const url = `${window.location.origin}/review/${code}`;
    navigator.clipboard.writeText(url);
    toast({ title: 'Link Review Disalin', description: url });
  };

  const getBaseUrl = () => window.location.origin;

  // Smart link: generate URL with previous relevant shift based on current time
  const getSmartSubmitUrl = (code: string) => {
    const now = new Date();
    const hour = now.getHours();
    let targetDate: string;
    let targetShift: string;
    
    if (hour >= 19) {
      // After 19:00 → today's pagi shift
      targetDate = format(now, 'yyyy-MM-dd');
      targetShift = 'pagi';
    } else if (hour >= 7) {
      // Between 07:00-19:00 → yesterday's malam shift
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      targetDate = format(yesterday, 'yyyy-MM-dd');
      targetShift = 'malam';
    } else {
      // Before 07:00 → yesterday's pagi shift
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      targetDate = format(yesterday, 'yyyy-MM-dd');
      targetShift = 'pagi';
    }
    return `${getBaseUrl()}/submit/${code}?date=${targetDate}&shift=${targetShift}`;
  };

  const handleCopyLink = (code: string) => {
    const url = getSmartSubmitUrl(code);
    navigator.clipboard.writeText(url);
    toast({ title: 'Link Disalin', description: 'Link telah disalin ke clipboard' });
  };

  const handleCreateLink = async () => {
    if (!newName.trim()) {
      toast({ title: 'Error', description: 'Nama link harus diisi', variant: 'destructive' });
      return;
    }
    if (newFields.length === 0) {
      toast({ title: 'Error', description: 'Pilih minimal satu field', variant: 'destructive' });
      return;
    }
    setIsCreating(true);
    const hasEquipmentField = newFields.includes('equipment') || newFields.includes('equipment_hm_km') || newFields.includes('equipment_fuel');
    const equipmentPresetsData: EquipmentPreset[] = hasEquipmentField
      ? allTemplates.filter(t => t.is_active !== false).map(t => ({
          equipment_name: t.equipment_name, equipment_code: t.equipment_code || '',
          uses_hm: t.uses_hm !== false, uses_km: t.uses_km || false, uses_fuel: t.uses_fuel !== false,
          vendor: t.vendor || undefined, category: t.category || undefined, is_production: t.is_production !== false,
        }))
      : [];
    const fieldsWithMetadata = [
      ...newFields, `__link_type__${newLinkType}`,
      ...(equipmentPresetsData.length > 0 ? [`__equipment_presets__${JSON.stringify(equipmentPresetsData)}`] : []),
    ];
    const result = await createLink(newName, newShift, fieldsWithMetadata, newLinkType, newAutoApprove);
    setIsCreating(false);
    if (result) {
      // If creating from a folder, assign category
      if (preCreateCategoryId) {
        await supabase
          .from('shareable_links')
          .update({ category_id: preCreateCategoryId })
          .eq('id', result.id);
        setPreCreateCategoryId(null);
      }
      setIsCreateOpen(false); setNewName(''); setNewShift('pagi'); setNewLinkType('full');
      setNewFields(['mining_volume', 'washing_volume', 'barging_volume', 'weather', 'notes']);
      handleCopyLink(result.code);
    }
  };

  const handleToggleActive = async (link: ShareableLink) => {
    await updateLink(link.id, { is_active: !link.is_active });
  };

  const handleEditLink = (link: ShareableLink) => {
    setEditingLink(link);
    setNewName(link.name);
    setNewShift(link.shift);
    setNewFields([...link.allowed_fields].filter(f => !f.startsWith('__')));
    setNewAutoApprove(link.auto_approve || false);
    setEditTrustedSubmitters((link as any).trusted_submitters?.join(', ') || '');
    setEditCategoryId((link as any).category_id || null);
    setEditDaysBack((link as any).auto_approve_days_back != null ? String((link as any).auto_approve_days_back) : '');
    setEditDaysForward((link as any).auto_approve_days_forward != null ? String((link as any).auto_approve_days_forward) : '');
    const typeField = link.allowed_fields.find(f => f.startsWith('__link_type__'));
    setEditLinkType(typeField ? typeField.replace('__link_type__', '') as any : 'full');
    setIsEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingLink) return;
    const presetsField = editingLink.allowed_fields.find(f => f.startsWith('__equipment_presets__'));
    const fieldsWithMetadata = [
      ...newFields, `__link_type__${editLinkType}`,
      ...(presetsField ? [presetsField] : []),
    ];
    // Update link fields - always clear trusted_submitters
    const success = await updateLink(editingLink.id, {
      name: newName, shift: newShift, allowed_fields: fieldsWithMetadata,
      auto_approve: newAutoApprove,
      link_type: editLinkType,
      trusted_submitters: null,
      auto_approve_days_back: editDaysBack === '' ? null : parseInt(editDaysBack),
      auto_approve_days_forward: editDaysForward === '' ? null : parseInt(editDaysForward),
    } as any);

    // Update category_id separately
    if (editCategoryId !== ((editingLink as any).category_id || null)) {
      await supabase.from('shareable_links').update({ category_id: editCategoryId }).eq('id', editingLink.id);
    }

    if (success) {
      setIsEditOpen(false); setEditingLink(null); setEditTrustedSubmitters('');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedLinks.length === 0) return;
    const success = await deleteLinks(selectedLinks);
    if (success) setSelectedLinks([]);
  };

  const handleSelectAll = () => {
    if (selectedLinks.length === links.length) setSelectedLinks([]);
    else setSelectedLinks(links.map(l => l.id));
  };

  const toggleFieldSelection = (fieldId: string) => {
    setNewFields(prev => prev.includes(fieldId) ? prev.filter(f => f !== fieldId) : [...prev, fieldId]);
  };

  const getFieldLabel = (fieldId: string) => {
    if (fieldId.startsWith('__')) return null;
    return ALLOWED_FIELD_OPTIONS.find(f => f.id === fieldId)?.label || fieldId;
  };

  const getDisplayFields = (fields: string[]) => fields.filter(f => !f.startsWith('__'));

  const getLinkType = (link: ShareableLink) => {
    const typeField = link.allowed_fields.find(f => f.startsWith('__link_type__'));
    if (!typeField) return null;
    const type = typeField.replace('__link_type__', '');
    const labels: Record<string, string> = { full: 'Full', production: 'Produksi', hm_km: 'HM/KM', fuel: 'BBM' };
    return labels[type] || type;
  };

  const toggleFolderExpand = (catId: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId); else next.add(catId);
      return next;
    });
  };

  const getLinksForCategory = (categoryId: string) => links.filter(l => (l as any).category_id === categoryId);
  const getUncategorizedLinks = () => links.filter(l => !(l as any).category_id);

  // Shared link row renderer
  const renderLinkRow = (link: ShareableLink, compact = false) => (
    <div key={link.id} className="flex items-center justify-between p-2 border rounded-md hover:bg-muted/50 gap-2">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Checkbox
          checked={selectedLinks.includes(link.id)}
          onCheckedChange={(checked) => {
            setSelectedLinks(prev => checked ? [...prev, link.id] : prev.filter(id => id !== link.id));
          }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-medium text-sm truncate">{link.name}</span>
            {getLinkType(link) && <Badge variant="secondary" className="text-[10px]">{getLinkType(link)}</Badge>}
            {link.is_active ? (
              <Badge className="bg-emerald-100 text-emerald-700 border-emerald-300 text-[10px]">Aktif</Badge>
            ) : (
              <Badge variant="outline" className="text-[10px]">Nonaktif</Badge>
            )}
            {(link as any).auto_approve && <Badge variant="secondary" className="text-[10px]">Auto-Approve</Badge>}
          </div>
          <p className="text-xs text-muted-foreground font-mono truncate">/submit/{link.code}</p>
        </div>
      </div>
      <div className="flex gap-0.5 shrink-0">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleCopyLink(link.code)} title="Salin Link">
          <Copy className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => window.open(getSmartSubmitUrl(link.code), '_blank')} title="Buka">
          <ExternalLink className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEditLink(link)} title="Edit">
          <Settings2 className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => deleteLinks([link.id])} title="Hapus">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );

  return (
    <Layout>
      <div className="container mx-auto pt-24 pb-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Link2 className="h-6 w-6" /> Shareable Links
            </h1>
            <p className="text-muted-foreground">Buat dan kelola link untuk tim input data Operation Log</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate('/tools/operation-log/review')}>
              <Settings2 className="h-4 w-4 mr-2" /> Review Submissions
            </Button>
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
              <DialogTrigger asChild>
                <Button><Plus className="h-4 w-4 mr-2" /> Buat Link Baru</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Buat Shareable Link</DialogTitle>
                  <DialogDescription>Link akan dibuat permanen sampai Anda hapus manual</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="name">Nama Link</Label>
                    <Input id="name" placeholder="contoh: Link Tim A - Shift Pagi" value={newName} onChange={(e) => setNewName(e.target.value)} />
                  </div>
                  <div>
                    <Label>Tipe Link (Quick Setup)</Label>
                    <Select value={newLinkType} onValueChange={(v) => {
                      const type = v as 'production' | 'hm_km' | 'fuel' | 'full';
                      setNewLinkType(type);
                      const presets: Record<string, string[]> = {
                        production: ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore', 'weather', 'notes'],
                        hm_km: ['equipment_hm_km'], fuel: ['equipment_fuel'],
                        full: ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore', 'weather', 'notes', 'equipment_hm_km', 'equipment_fuel'],
                      };
                      setNewFields(presets[type] || []);
                    }}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="full">Full Access</SelectItem>
                        <SelectItem value="production">Pencatat Produksi</SelectItem>
                        <SelectItem value="hm_km">Pencatat HM/KM</SelectItem>
                        <SelectItem value="fuel">Fuelman</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Default Shift</Label>
                    <Select value={newShift} onValueChange={(v) => setNewShift(v as 'pagi' | 'malam')}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pagi">{SHIFT_INFO.pagi.label} ({SHIFT_INFO.pagi.timeRange})</SelectItem>
                        <SelectItem value="malam">{SHIFT_INFO.malam.label} ({SHIFT_INFO.malam.timeRange})</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="mb-2 block">Field yang Bisa Diisi Tim</Label>
                    <div className="border rounded-md p-3 space-y-3 max-h-48 overflow-y-auto">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Produksi</p>
                        <div className="space-y-1">
                          {ALLOWED_FIELD_OPTIONS.filter(f => f.category === 'production').map(field => (
                            <div key={field.id} className="flex items-center space-x-2">
                              <Checkbox id={`create-${field.id}`} checked={newFields.includes(field.id)} onCheckedChange={() => toggleFieldSelection(field.id)} />
                              <Label htmlFor={`create-${field.id}`} className="text-sm cursor-pointer">{field.label}</Label>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Umum</p>
                        <div className="space-y-1">
                          {ALLOWED_FIELD_OPTIONS.filter(f => f.category === 'general').map(field => (
                            <div key={field.id} className="flex items-center space-x-2">
                              <Checkbox id={`create-${field.id}`} checked={newFields.includes(field.id)} onCheckedChange={() => toggleFieldSelection(field.id)} />
                              <Label htmlFor={`create-${field.id}`} className="text-sm cursor-pointer">{field.label}</Label>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Data Alat</p>
                        <div className="space-y-1">
                          {ALLOWED_FIELD_OPTIONS.filter(f => f.category === 'equipment' && f.id !== 'equipment').map(field => (
                            <div key={field.id} className="flex items-center space-x-2">
                              <Checkbox id={`create-${field.id}`} checked={newFields.includes(field.id)} onCheckedChange={() => toggleFieldSelection(field.id)} />
                              <Label htmlFor={`create-${field.id}`} className="text-sm cursor-pointer">{field.label}</Label>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    {newFields.length > 0 && <p className="text-xs text-muted-foreground mt-1">{newFields.length} field dipilih</p>}
                  </div>
                  <div className="flex items-center justify-between p-3 border rounded-md">
                    <div className="space-y-0.5">
                      <Label htmlFor="auto-approve">Auto-Approve</Label>
                      <p className="text-xs text-muted-foreground">Data baru otomatis approved. Edit tetap butuh review.</p>
                    </div>
                    <Switch id="auto-approve" checked={newAutoApprove} onCheckedChange={setNewAutoApprove} />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Batal</Button>
                  <Button onClick={handleCreateLink} disabled={isCreating}>{isCreating ? 'Membuat...' : 'Buat Link'}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Bulk actions */}
        {selectedLinks.length > 0 && (
          <Card className="bg-muted/50">
            <CardContent className="py-3 flex items-center justify-between">
              <span className="text-sm">{selectedLinks.length} link dipilih</span>
              <Button variant="destructive" size="sm" onClick={handleBulkDelete}>
                <Trash2 className="h-4 w-4 mr-2" /> Hapus Terpilih
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Categories/Folders with expandable links */}
        <Card>
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <FolderOpen className="h-4 w-4" /> Kategori / Folder
                </CardTitle>
                <CardDescription className="text-xs">Klik folder untuk melihat link di dalamnya</CardDescription>
              </div>
              <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm"><Plus className="h-4 w-4 mr-1" /> Kategori</Button>
                </DialogTrigger>
                <DialogContent className="max-w-sm">
                  <DialogHeader>
                    <DialogTitle>Buat Kategori Baru</DialogTitle>
                    <DialogDescription>Kepala kategori bisa review submissions via PIN tanpa login</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3">
                    <div>
                      <Label>Nama Kategori</Label>
                      <Input placeholder="misal: Fuelman" value={catName} onChange={e => setCatName(e.target.value)} />
                    </div>
                    <div>
                      <Label>Nama Kepala/Reviewer</Label>
                      <Input placeholder="misal: Darmawan" value={catReviewerName} onChange={e => setCatReviewerName(e.target.value)} />
                    </div>
                    <div>
                      <Label>PIN (min 4 karakter)</Label>
                      <div className="relative">
                        <Input
                          type={showCatPin ? 'text' : 'password'}
                          placeholder="PIN untuk akses review"
                          value={catPin}
                          onChange={e => setCatPin(e.target.value)}
                          className="pr-10"
                        />
                        <Button
                          type="button" variant="ghost" size="icon"
                          className="absolute right-0 top-0 h-full w-10"
                          onClick={() => setShowCatPin(!showCatPin)}
                        >
                          {showCatPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsCategoryDialogOpen(false)}>Batal</Button>
                    <Button onClick={handleCreateCategory} disabled={isCreatingCategory}>
                      {isCreatingCategory ? 'Membuat...' : 'Buat'}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          {categories.length > 0 && (
            <CardContent className="pt-0 space-y-2">
              {categories.map(cat => {
                const catLinks = getLinksForCategory(cat.id);
                const isExpanded = expandedCategories.has(cat.id);
                return (
                  <div key={cat.id} className="border rounded-lg overflow-hidden">
                    <div
                      className="flex items-center justify-between p-3 cursor-pointer hover:bg-muted/50"
                      onClick={() => toggleFolderExpand(cat.id)}
                    >
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {isExpanded ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                        <FolderOpen className="h-4 w-4 text-primary shrink-0" />
                        <span className="font-medium text-sm">{cat.name}</span>
                        <Badge variant="outline" className="text-[10px]">{catLinks.length} link</Badge>
                        {cat.auto_approve_to_main && <Badge variant="secondary" className="text-[10px]">Auto-merge</Badge>}
                      </div>
                      <div className="flex gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => {
                          setPreCreateCategoryId(cat.id);
                          setIsCreateOpen(true);
                        }} title="Tambah Link ke Folder">
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleCopyReviewLink(cat.code)} title="Salin Link Review">
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEditCategory(cat)} title="Edit Kategori">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDeleteCategory(cat.id)} title="Hapus">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => window.open(`/review/${cat.code}`, '_blank')} title="Buka Link Review">
                          <Link2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    {isExpanded && (
                      <div className="border-t px-3 py-2 space-y-1.5 bg-muted/30">
                        <div className="text-xs text-muted-foreground mb-1">
                          Kepala: <span className="font-medium">{cat.reviewer_name}</span> • Kode: <span className="font-mono">{cat.code}</span>
                        </div>
                        {catLinks.length === 0 ? (
                          <p className="text-xs text-muted-foreground py-2 text-center">Belum ada link di folder ini</p>
                        ) : (
                          catLinks.map(link => renderLinkRow(link, true))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          )}
        </Card>

        {/* Uncategorized Links */}
        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-base">
              {categories.length > 0 ? 'Link Tanpa Kategori' : 'Daftar Shareable Links'}
            </CardTitle>
            <CardDescription className="text-xs">
              Klik pada link untuk menyalin URL. Link akan tetap aktif sampai Anda nonaktifkan atau hapus.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">Memuat...</div>
            ) : getUncategorizedLinks().length === 0 && categories.length > 0 ? (
              <div className="text-center py-6 text-muted-foreground text-sm">
                Semua link sudah dikategorikan
              </div>
            ) : getUncategorizedLinks().length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Link2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Belum ada shareable link</p>
                <p className="text-sm">Klik "Buat Link Baru" untuk membuat link pertama</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {getUncategorizedLinks().map(link => renderLinkRow(link))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Edit Link Dialog */}
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Edit Shareable Link</DialogTitle>
              <DialogDescription>Ubah pengaturan link untuk tim input data</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="edit-name">Nama Link</Label>
                <Input id="edit-name" value={newName} onChange={(e) => setNewName(e.target.value)} />
              </div>

              {/* Category/Folder dropdown */}
              <div>
                <Label>Kategori / Folder</Label>
                <Select value={editCategoryId || '__none__'} onValueChange={(v) => setEditCategoryId(v === '__none__' ? null : v)}>
                  <SelectTrigger><SelectValue placeholder="Pilih kategori..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Tanpa Kategori</SelectItem>
                    {categories.map(cat => (
                      <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Tipe Link (Quick Setup)</Label>
                <Select value={editLinkType} onValueChange={(v) => {
                  const type = v as 'production' | 'hm_km' | 'fuel' | 'full';
                  setEditLinkType(type);
                  const presets: Record<string, string[]> = {
                    production: ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore', 'weather', 'notes'],
                    hm_km: ['equipment_hm_km'], fuel: ['equipment_fuel'],
                    full: ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore', 'weather', 'notes', 'equipment_hm_km', 'equipment_fuel'],
                  };
                  setNewFields(presets[type] || []);
                }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full">Full Access</SelectItem>
                    <SelectItem value="production">Pencatat Produksi</SelectItem>
                    <SelectItem value="hm_km">Pencatat HM/KM</SelectItem>
                    <SelectItem value="fuel">Fuelman</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Default Shift</Label>
                <Select value={newShift} onValueChange={(v) => setNewShift(v as 'pagi' | 'malam')}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pagi">{SHIFT_INFO.pagi.label} ({SHIFT_INFO.pagi.timeRange})</SelectItem>
                    <SelectItem value="malam">{SHIFT_INFO.malam.label} ({SHIFT_INFO.malam.timeRange})</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="mb-2 block">Field yang Bisa Diisi Tim</Label>
                <div className="border rounded-md p-3 space-y-3 max-h-48 overflow-y-auto">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Produksi</p>
                    <div className="space-y-1">
                      {ALLOWED_FIELD_OPTIONS.filter(f => f.category === 'production').map(field => (
                        <div key={field.id} className="flex items-center space-x-2">
                          <Checkbox id={`edit-${field.id}`} checked={newFields.includes(field.id)} onCheckedChange={() => toggleFieldSelection(field.id)} />
                          <Label htmlFor={`edit-${field.id}`} className="text-sm cursor-pointer">{field.label}</Label>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Umum</p>
                    <div className="space-y-1">
                      {ALLOWED_FIELD_OPTIONS.filter(f => f.category === 'general').map(field => (
                        <div key={field.id} className="flex items-center space-x-2">
                          <Checkbox id={`edit-${field.id}`} checked={newFields.includes(field.id)} onCheckedChange={() => toggleFieldSelection(field.id)} />
                          <Label htmlFor={`edit-${field.id}`} className="text-sm cursor-pointer">{field.label}</Label>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Data Alat</p>
                    <div className="space-y-1">
                      {ALLOWED_FIELD_OPTIONS.filter(f => f.category === 'equipment' && f.id !== 'equipment').map(field => (
                        <div key={field.id} className="flex items-center space-x-2">
                          <Checkbox id={`edit-${field.id}`} checked={newFields.includes(field.id)} onCheckedChange={() => toggleFieldSelection(field.id)} />
                          <Label htmlFor={`edit-${field.id}`} className="text-sm cursor-pointer">{field.label}</Label>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                {newFields.length > 0 && <p className="text-xs text-muted-foreground mt-1">{newFields.length} field dipilih</p>}
              </div>

              <div className="flex items-center justify-between p-3 border rounded-md">
                <div className="space-y-0.5">
                  <Label htmlFor="edit-auto-approve">Auto-Approve</Label>
                  <p className="text-xs text-muted-foreground">Data baru & revisi otomatis approved.</p>
                </div>
                <Switch id="edit-auto-approve" checked={newAutoApprove} onCheckedChange={setNewAutoApprove} />
              </div>

              {/* Per-link auto-approve date range */}
              {newAutoApprove && (
                <div className="space-y-2 p-3 border rounded-md bg-muted/30">
                  <Label className="text-sm font-medium">Batas Auto-Approve</Label>
                  <p className="text-xs text-muted-foreground">Kosongkan = auto-approve semua tanggal. Isi angka = batasi hari.</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">Maks Hari Kebelakang</Label>
                      <Input
                        type="number"
                        min="0"
                        placeholder="∞"
                        value={editDaysBack}
                        onChange={e => setEditDaysBack(e.target.value)}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Maks Hari Kedepan</Label>
                      <Input
                        type="number"
                        min="0"
                        placeholder="∞"
                        value={editDaysForward}
                        onChange={e => setEditDaysForward(e.target.value)}
                        className="h-8"
                      />
                    </div>
                  </div>
                </div>
              )}

            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsEditOpen(false)}>Batal</Button>
              <Button onClick={handleSaveEdit}>Simpan Perubahan</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Category Dialog */}
        <Dialog open={isEditCategoryOpen} onOpenChange={setIsEditCategoryOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Edit Kategori</DialogTitle>
              <DialogDescription>Ubah pengaturan kategori dan PIN reviewer</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Nama Kategori</Label>
                <Input value={editCatName} onChange={e => setEditCatName(e.target.value)} />
              </div>
              <div>
                <Label>Nama Kepala/Reviewer</Label>
                <Input value={editCatReviewerName} onChange={e => setEditCatReviewerName(e.target.value)} />
              </div>
              {/* Current PIN display */}
              {editingCategory && editingCategory.pin_plain && (
                <div>
                  <Label>PIN Saat Ini</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className="font-mono text-sm px-3 py-1">
                      {editingCategory.pin_plain}
                    </Badge>
                  </div>
                </div>
              )}
              <div>
                <Label>PIN Baru (kosongkan jika tidak diubah)</Label>
                <div className="relative">
                  <Input
                    type={showEditCatPin ? 'text' : 'password'}
                    placeholder="Masukkan PIN baru..."
                    value={editCatPin}
                    onChange={e => setEditCatPin(e.target.value)}
                    className="pr-10"
                  />
                  <Button
                    type="button" variant="ghost" size="icon"
                    className="absolute right-0 top-0 h-full w-10"
                    onClick={() => setShowEditCatPin(!showEditCatPin)}
                  >
                    {showEditCatPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
                {editCatPin.length > 0 && editCatPin.length < 4 && (
                  <p className="text-xs text-destructive mt-1">PIN minimal 4 karakter</p>
                )}
              </div>
              {/* Auto-approve date range moved to per-link settings */}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsEditCategoryOpen(false)}>Batal</Button>
              <Button onClick={handleSaveCategory} disabled={isSavingCategory || (editCatPin.length > 0 && editCatPin.length < 4)}>
                {isSavingCategory ? 'Menyimpan...' : 'Simpan'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  );
};

export default ShareableLinksManage;
