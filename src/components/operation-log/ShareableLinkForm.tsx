import { useState, useMemo } from 'react';
import { Copy, Link2, ExternalLink, Settings2, ClipboardCheck, Plus, X, Wrench, Info, Truck, Package, Fuel } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { useShareableLinks, usePendingSubmissions } from '@/hooks/useShareableLinks';
import { useEquipmentTemplates, useCategorySettings } from '@/hooks/useOperationLogs';
import { useToast } from '@/hooks/use-toast';
import { ALLOWED_FIELD_OPTIONS, SHIFT_INFO } from '@/types/shareableLink';
import type { ShareableLink, EquipmentPreset } from '@/types/shareableLink';
import type { EquipmentTemplate } from '@/types/operationLog';

interface ShareableLinkFormProps {
  preselectedFields?: string[];
  onSuccess?: (link: ShareableLink) => void;
  compact?: boolean;
  showManageLinks?: boolean;
  onNavigateManage?: () => void;
  onNavigateReview?: () => void;
}

export function ShareableLinkForm({
  preselectedFields = [],
  onSuccess,
  compact = false,
  showManageLinks = true,
  onNavigateManage,
  onNavigateReview,
}: ShareableLinkFormProps) {
  const { createLink } = useShareableLinks();
  const { submissions } = usePendingSubmissions();
  const { data: equipmentTemplates = [] } = useEquipmentTemplates();
  const { data: categorySettings = [] } = useCategorySettings();
  const { toast } = useToast();
  
  const [name, setName] = useState('');
  const [shift, setShift] = useState<'pagi' | 'malam'>('pagi');
  const [linkType, setLinkType] = useState<'production' | 'hm_km' | 'fuel' | 'full'>('full');
  // Start with empty fields - user must select manually (no auto-select)
  const [selectedFields, setSelectedFields] = useState<string[]>(
    preselectedFields.length > 0 ? preselectedFields : []
  );
  const [equipmentPresets, setEquipmentPresets] = useState<EquipmentPreset[]>([]);
  const [showEquipmentPresets, setShowEquipmentPresets] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createdLink, setCreatedLink] = useState<ShareableLink | null>(null);
  
  // Link type presets - auto-select fields based on type
  // Dipisah: equipment_hm_km (HM/KM saja) dan equipment_fuel (BBM Terisi saja)
  const LINK_TYPE_PRESETS = {
    production: ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore', 'weather', 'notes'],
    hm_km: ['equipment_hm_km'], // HM/KM saja - tanpa BBM
    fuel: ['equipment_fuel'], // BBM Terisi per alat saja
    full: ['mining_volume', 'washing_volume', 'barging_volume', 'stock_ore', 'weather', 'notes', 'equipment_hm_km', 'equipment_fuel'],
  };
  
  // Helper: check if any equipment field is selected
  const hasEquipmentField = (fields: string[]) => {
    return fields.includes('equipment') || fields.includes('equipment_hm_km') || fields.includes('equipment_fuel');
  };
  
  // Handle link type change
  const handleLinkTypeChange = (type: 'production' | 'hm_km' | 'fuel' | 'full') => {
    setLinkType(type);
    // Don't auto-select fields - let user choose manually
  };

  const pendingCount = submissions.filter(s => s.status === 'pending').length;

  // Group templates by production flag
  const productionTemplates = useMemo(() => 
    equipmentTemplates.filter(t => {
      if (t.is_active === false) return false;
      const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
      return categorySetting?.is_production ?? true;
    }), [equipmentTemplates, categorySettings]);

  const fuelOnlyTemplates = useMemo(() => 
    equipmentTemplates.filter(t => {
      if (t.is_active === false) return false;
      const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
      return !(categorySetting?.is_production ?? true);
    }), [equipmentTemplates, categorySettings]);

  const getBaseUrl = () => window.location.origin;

  const handleCopyLink = (code: string) => {
    const url = `${getBaseUrl()}/submit/${code}`;
    navigator.clipboard.writeText(url);
    toast({
      title: 'Link Disalin! ✓',
      description: 'Link sudah di clipboard, tinggal paste ke WhatsApp/chat',
    });
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      toast({
        title: 'Error',
        description: 'Nama link harus diisi',
        variant: 'destructive',
      });
      return;
    }

    if (selectedFields.length === 0) {
      toast({
        title: 'Error',
        description: 'Pilih minimal satu field',
        variant: 'destructive',
      });
      return;
    }

    setIsCreating(true);
    
    // AUTO-EMBED: If any equipment field is selected, embed templates
    // This bypasses RLS issues for public users who can't access equipment_templates
    let presetsToEmbed: EquipmentPreset[] = [];
    const hasEquipment = hasEquipmentField(selectedFields);
    if (hasEquipment) {
      // Use all active PRODUCTION templates if no manual presets selected
      // Non-production equipment (Genset, Pompa, dll) not embedded - user adds via "Tambah" button
      const templatesForEmbed = equipmentPresets.length > 0 
        ? equipmentPresets 
        : equipmentTemplates.filter(t => {
            if (t.is_active === false) return false;
            const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
            const isProduction = categorySetting?.is_production ?? true;
            return isProduction;
          }).map(t => {
            const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
            return {
              equipment_name: t.equipment_name,
              equipment_code: t.equipment_code || '',
              uses_hm: t.uses_hm !== false,
              uses_km: t.uses_km || false,
              uses_fuel: t.uses_fuel !== false,
              uses_operator: (categorySetting as any)?.uses_operator !== false,
              vendor: t.vendor || undefined,
              category: t.category || undefined,
              is_production: true,
            };
          });
      presetsToEmbed = templatesForEmbed;
    }
    
    // Pass equipment presets and link_type as part of allowed_fields JSON
    const fieldsWithMetadata = [
      ...selectedFields,
      `__link_type__${linkType}`,
      ...(hasEquipment && presetsToEmbed.length > 0
        ? [`__equipment_presets__${JSON.stringify(presetsToEmbed)}`]
        : [])
    ];
    
    const result = await createLink(name, shift, fieldsWithMetadata, linkType);
    setIsCreating(false);

    if (result) {
      setCreatedLink(result);
      handleCopyLink(result.code);
      onSuccess?.(result);
      
      // Reset form for next use
      setName('');
      setEquipmentPresets([]);
    }
  };

  const addEquipmentPreset = () => {
    setEquipmentPresets(prev => [...prev, { equipment_name: '', equipment_code: '' }]);
  };

  const removeEquipmentPreset = (index: number) => {
    setEquipmentPresets(prev => prev.filter((_, i) => i !== index));
  };

  const updateEquipmentPreset = (index: number, field: keyof EquipmentPreset, value: string) => {
    setEquipmentPresets(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const addFromTemplate = (template: EquipmentTemplate) => {
    // Use unique ID (template.id) for checking duplicates to prevent false positives
    const uniqueKey = `${template.equipment_name}__${template.equipment_code || ''}`;
    const exists = equipmentPresets.some(p => 
      `${p.equipment_name}__${p.equipment_code || ''}` === uniqueKey
    );
    if (!exists) {
      setEquipmentPresets(prev => [...prev, { 
        equipment_name: template.equipment_name, 
        equipment_code: template.equipment_code || '',
        uses_hm: template.uses_hm !== false,
        uses_km: template.uses_km || false,
        uses_fuel: template.uses_fuel !== false,
        vendor: template.vendor || undefined,
        category: template.category || undefined,
      }]);
    }
  };

  const toggleField = (fieldId: string) => {
    setSelectedFields(prev =>
      prev.includes(fieldId)
        ? prev.filter(f => f !== fieldId)
        : [...prev, fieldId]
    );
  };

  // Group fields by category (fuel fields removed - BBM Terisi is per-equipment)
  const fieldsByCategory = {
    production: ALLOWED_FIELD_OPTIONS.filter(f => f.category === 'production'),
    general: ALLOWED_FIELD_OPTIONS.filter(f => f.category === 'general'),
    equipment: ALLOWED_FIELD_OPTIONS.filter(f => f.category === 'equipment'),
  };

  if (createdLink) {
    return (
      <div className="space-y-4">
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <div className="flex items-center gap-2 text-green-700 font-medium mb-2">
            <Link2 className="h-4 w-4" />
            Link Berhasil Dibuat!
          </div>
          <p className="text-sm text-green-600 mb-3">
            Link sudah disalin ke clipboard. Bagikan ke tim Anda:
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs bg-white p-2 rounded border font-mono truncate">
              {getBaseUrl()}/submit/{createdLink.code}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleCopyLink(createdLink.code)}
            >
              <Copy className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(`/submit/${createdLink.code}`, '_blank')}
            >
              <ExternalLink className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <Button
          variant="outline"
          className="w-full"
          onClick={() => setCreatedLink(null)}
        >
          Buat Link Baru
        </Button>

        {showManageLinks && (
          <div className="border-t pt-4 space-y-2">
            {onNavigateManage && (
              <Button
                variant="ghost"
                className="w-full justify-start"
                onClick={onNavigateManage}
              >
                <Settings2 className="h-4 w-4 mr-2" />
                Kelola Semua Link
              </Button>
            )}
            {onNavigateReview && (
              <Button
                variant="ghost"
                className="w-full justify-start"
                onClick={onNavigateReview}
              >
                <ClipboardCheck className="h-4 w-4 mr-2" />
                Review Submissions
                {pendingCount > 0 && (
                  <Badge variant="destructive" className="ml-2">
                    {pendingCount}
                  </Badge>
                )}
              </Button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${compact ? '' : 'max-w-md'}`}>
      {/* Link Name */}
      <div>
        <Label htmlFor="link-name">Nama Link</Label>
        <Input
          id="link-name"
          placeholder="contoh: Link Tim A - Shift Pagi"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <p className="text-xs text-muted-foreground mt-1">
          Nama untuk identifikasi link ini
        </p>
      </div>

      {/* Link Type Selection - Quick Setup */}
      <div>
        <Label>Tipe Link (Quick Setup)</Label>
        <Select value={linkType} onValueChange={(v) => handleLinkTypeChange(v as 'production' | 'hm_km' | 'fuel' | 'full')}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="full">
              <div className="flex flex-col">
                <span>Full Access</span>
                <span className="text-xs text-muted-foreground">Semua field: Produksi, HM/KM, BBM</span>
              </div>
            </SelectItem>
            <SelectItem value="production">
              <div className="flex flex-col">
                <span>Pencatat Produksi</span>
                <span className="text-xs text-muted-foreground">Mining, Washing, Barging, Stock Ore, Cuaca</span>
              </div>
            </SelectItem>
            <SelectItem value="hm_km">
              <div className="flex flex-col">
                <span>Pencatat HM/KM</span>
                <span className="text-xs text-muted-foreground">Operator, HM Awal/Akhir, KM Awal/Akhir</span>
              </div>
            </SelectItem>
            <SelectItem value="fuel">
              <div className="flex flex-col">
                <span>Fuelman</span>
                <span className="text-xs text-muted-foreground">BBM Terisi per Alat saja</span>
              </div>
            </SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground mt-1">
          Pilih tipe untuk auto-select fields, atau atur manual di bawah
        </p>
      </div>

      {/* Shift Selection */}
      <div>
        <Label>Default Shift</Label>
        <Select value={shift} onValueChange={(v) => setShift(v as 'pagi' | 'malam')}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pagi">
              {SHIFT_INFO.pagi.label} ({SHIFT_INFO.pagi.timeRange})
            </SelectItem>
            <SelectItem value="malam">
              {SHIFT_INFO.malam.label} ({SHIFT_INFO.malam.timeRange})
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Field Selection */}
      <div>
        <Label className="mb-2 block">Field yang Bisa Diisi Tim</Label>
        <div className="border rounded-md p-3 space-y-3 max-h-48 overflow-y-auto">
          {/* Production */}
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Produksi</p>
            <div className="space-y-1">
              {fieldsByCategory.production.map(field => (
                <div key={field.id} className="flex items-center space-x-2">
                  <Checkbox
                    id={`field-${field.id}`}
                    checked={selectedFields.includes(field.id)}
                    onCheckedChange={() => toggleField(field.id)}
                  />
                  <Label htmlFor={`field-${field.id}`} className="text-sm cursor-pointer">
                    {field.label}
                  </Label>
                </div>
              ))}
            </div>
          </div>

          {/* BBM - Note: BBM Terisi per alat sudah termasuk di field 'equipment' */}

          {/* General */}
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Umum</p>
            <div className="space-y-1">
              {fieldsByCategory.general.map(field => (
                <div key={field.id} className="flex items-center space-x-2">
                  <Checkbox
                    id={`field-${field.id}`}
                    checked={selectedFields.includes(field.id)}
                    onCheckedChange={() => toggleField(field.id)}
                  />
                  <Label htmlFor={`field-${field.id}`} className="text-sm cursor-pointer">
                    {field.label}
                  </Label>
                </div>
              ))}
            </div>
          </div>

          {/* Equipment - hide legacy "equipment" field, only show new split fields */}
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Data Alat</p>
            <div className="space-y-1">
              {fieldsByCategory.equipment
                .filter(field => field.id !== 'equipment') // Hide legacy combined field
                .map(field => (
                <div key={field.id} className="flex items-center space-x-2">
                  <Checkbox
                    id={`field-${field.id}`}
                    checked={selectedFields.includes(field.id)}
                    onCheckedChange={() => {
                      toggleField(field.id);
                      if (!selectedFields.includes(field.id)) {
                        setShowEquipmentPresets(true);
                      }
                    }}
                  />
                  <Label htmlFor={`field-${field.id}`} className="text-sm cursor-pointer">
                    {field.label}
                  </Label>
                </div>
              ))}
            </div>
          </div>
        </div>
        {selectedFields.length > 0 && (
          <p className="text-xs text-muted-foreground mt-1">
            {selectedFields.length} field dipilih
          </p>
        )}
      </div>

      {/* Equipment Presets Section - show if any equipment field is selected */}
      {hasEquipmentField(selectedFields) && (
        <Collapsible open={showEquipmentPresets} onOpenChange={setShowEquipmentPresets}>
          <CollapsibleTrigger asChild>
            <Button variant="outline" size="sm" className="w-full justify-between">
              <span className="flex items-center gap-2">
                <Wrench className="h-4 w-4" />
                Preset Alat untuk Tim ({equipmentPresets.length})
              </span>
              <Badge variant="secondary" className="text-xs">Opsional</Badge>
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 space-y-3">
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-700 flex gap-2">
              <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <span>Tambahkan daftar alat yang sudah ada. Tim Anda bisa langsung mengisi data alat ini, dan tetap bisa menghapus/mengubah sesuai kebutuhan.</span>
            </div>
            
            {/* Bulk import buttons - Tabel 1 & Tabel 2 */}
            {equipmentTemplates.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {/* Tabel 1 - Produksi */}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="text-xs"
                    onClick={() => {
                      const presets: EquipmentPreset[] = productionTemplates.map(t => ({
                        equipment_name: t.equipment_name,
                        equipment_code: t.equipment_code || '',
                        uses_hm: t.uses_hm !== false,
                        uses_km: t.uses_km || false,
                        uses_fuel: t.uses_fuel !== false,
                        vendor: t.vendor || undefined,
                        category: t.category || undefined,
                      }));
                      setEquipmentPresets(prev => {
                        // Merge without duplicates
                        const existing = new Set(prev.map(p => `${p.equipment_name}__${p.equipment_code}`));
                        const newItems = presets.filter(p => !existing.has(`${p.equipment_name}__${p.equipment_code}`));
                        return [...prev, ...newItems];
                      });
                      toast({
                        title: 'Tabel 1 Diimport',
                        description: `${presets.length} alat produksi ditambahkan`,
                      });
                    }}
                  >
                    <Package className="h-3 w-3 mr-1" />
                    Tabel 1 - Produksi ({productionTemplates.length})
                  </Button>

                  {/* Tabel 2 - BBM */}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="text-xs"
                    onClick={() => {
                      const presets: EquipmentPreset[] = fuelOnlyTemplates.map(t => ({
                        equipment_name: t.equipment_name,
                        equipment_code: t.equipment_code || '',
                        uses_hm: t.uses_hm !== false,
                        uses_km: t.uses_km || false,
                        uses_fuel: t.uses_fuel !== false,
                        vendor: t.vendor || undefined,
                        category: t.category || undefined,
                      }));
                      setEquipmentPresets(prev => {
                        const existing = new Set(prev.map(p => `${p.equipment_name}__${p.equipment_code}`));
                        const newItems = presets.filter(p => !existing.has(`${p.equipment_name}__${p.equipment_code}`));
                        return [...prev, ...newItems];
                      });
                      toast({
                        title: 'Tabel 2 Diimport',
                        description: `${presets.length} alat BBM ditambahkan`,
                      });
                    }}
                  >
                    <Fuel className="h-3 w-3 mr-1" />
                    Tabel 2 - BBM ({fuelOnlyTemplates.length})
                  </Button>

                  {/* Import Semua */}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    onClick={() => {
                      const allPresets: EquipmentPreset[] = equipmentTemplates
                        .filter(t => t.is_active !== false)
                        .map(t => ({
                          equipment_name: t.equipment_name,
                          equipment_code: t.equipment_code || '',
                          uses_hm: t.uses_hm !== false,
                          uses_km: t.uses_km || false,
                          uses_fuel: t.uses_fuel !== false,
                          vendor: t.vendor || undefined,
                          category: t.category || undefined,
                        }));
                      setEquipmentPresets(allPresets);
                      toast({
                        title: 'Semua Diimport',
                        description: `${allPresets.length} alat berhasil ditambahkan`,
                      });
                    }}
                  >
                    <Package className="h-3 w-3 mr-1" />
                    Import Semua ({equipmentTemplates.filter(t => t.is_active !== false).length})
                  </Button>
                  
                  {equipmentPresets.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-xs text-destructive"
                      onClick={() => setEquipmentPresets([])}
                    >
                      <X className="h-3 w-3 mr-1" />
                      Hapus Semua ({equipmentPresets.length})
                    </Button>
                  )}
                </div>


                {/* Quick add from templates - grouped by category */}
                <div>
                  <Label className="text-xs">Atau pilih per-alat:</Label>
                  <ScrollArea className="h-40 border rounded-md p-2 mt-1">
                    {(() => {
                      // Group templates by category
                      const grouped: Record<string, EquipmentTemplate[]> = {};
                      equipmentTemplates.forEach(t => {
                        const cat = t.category || 'Lainnya';
                        if (!grouped[cat]) grouped[cat] = [];
                        grouped[cat].push(t);
                      });
                      
                      const categoryIcons: Record<string, typeof Truck> = {
                        "Dump Truck": Truck,
                        "Excavator": Wrench,
                        "Alat Berat": Package,
                      };
                      
                      return Object.entries(grouped).map(([category, items]) => {
                        const Icon = categoryIcons[category] || Wrench;
                        const categoryPresetCount = items.filter(t => 
                          equipmentPresets.some(p => p.equipment_name === t.equipment_name || p.equipment_code === t.equipment_code)
                        ).length;
                        
                        return (
                          <div key={category} className="mb-3">
                            <div className="flex items-center gap-1 mb-1">
                              <Icon className="h-3 w-3 text-muted-foreground" />
                              <span className="text-xs font-medium text-muted-foreground">{category}</span>
                              <span className="text-[10px] text-muted-foreground">
                                ({categoryPresetCount}/{items.length})
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {items.map(t => {
                                // Use unique key (name + code) to check if added
                                const uniqueKey = `${t.equipment_name}__${t.equipment_code || ''}`;
                                const isAdded = equipmentPresets.some(p => 
                                  `${p.equipment_name}__${p.equipment_code || ''}` === uniqueKey
                                );
                                return (
                                  <Button
                                    key={t.id}
                                    type="button"
                                    variant={isAdded ? "secondary" : "outline"}
                                    size="sm"
                                    className="text-xs h-6 px-2"
                                    onClick={() => addFromTemplate(t)}
                                    disabled={isAdded}
                                  >
                                    {!isAdded && <Plus className="h-3 w-3 mr-0.5" />}
                                    {t.equipment_code || t.equipment_name}
                                  </Button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </ScrollArea>
                </div>
              </div>
            )}

            {/* Preset list */}
            {equipmentPresets.map((preset, index) => (
              <div key={index} className="flex gap-2 items-center">
                <Input
                  placeholder="Nama alat"
                  value={preset.equipment_name}
                  onChange={e => updateEquipmentPreset(index, 'equipment_name', e.target.value)}
                  className="flex-1 text-sm h-8"
                />
                <Input
                  placeholder="Kode"
                  value={preset.equipment_code || ''}
                  onChange={e => updateEquipmentPreset(index, 'equipment_code', e.target.value)}
                  className="w-24 text-sm h-8"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeEquipmentPreset(index)}
                  className="h-8 w-8 p-0 text-destructive"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            
            <Button type="button" variant="outline" size="sm" onClick={addEquipmentPreset} className="w-full">
              <Plus className="h-4 w-4 mr-2" />
              Tambah Alat Manual
            </Button>
          </CollapsibleContent>
        </Collapsible>
      )}

      {/* Create Button */}
      <Button
        className="w-full"
        onClick={handleCreate}
        disabled={isCreating || !name.trim() || selectedFields.length === 0}
      >
        {isCreating ? 'Membuat Link...' : 'Buat Link & Salin'}
      </Button>

      {/* Manage Links Section */}
      {showManageLinks && (onNavigateManage || onNavigateReview) && (
        <div className="border-t pt-4 space-y-2">
          {onNavigateManage && (
            <Button
              variant="ghost"
              className="w-full justify-start"
              onClick={onNavigateManage}
            >
              <Settings2 className="h-4 w-4 mr-2" />
              Kelola Semua Link
            </Button>
          )}
          {onNavigateReview && (
            <Button
              variant="ghost"
              className="w-full justify-start"
              onClick={onNavigateReview}
            >
              <ClipboardCheck className="h-4 w-4 mr-2" />
              Review Submissions
              {pendingCount > 0 && (
                <Badge variant="destructive" className="ml-2">
                  {pendingCount}
                </Badge>
              )}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
