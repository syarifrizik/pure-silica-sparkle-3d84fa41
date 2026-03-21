import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  Pencil, Gauge, Route, Fuel, Settings2, Package, Trash2, Plus, Check, X, GripVertical, ArrowRight
} from "lucide-react";
import { EquipmentTemplate, STATUS_OPTIONS } from "@/types/operationLog";
import { cn } from "@/lib/utils";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface CategoryDefaults {
  uses_hm: boolean;
  uses_km: boolean;
  uses_fuel: boolean;
  is_production: boolean;
  uses_operator: boolean;
}

interface CategoryEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoryName: string;
  templates: EquipmentTemplate[];
  currentDefaults: CategoryDefaults;
  onSave: (data: {
    oldName: string;
    newName: string;
    defaults: CategoryDefaults;
    templateUpdates: { id: string; updates: Partial<EquipmentTemplate> }[];
    newEquipment?: { name: string; code: string };
  }) => void;
  isPending?: boolean;
  allCategories?: string[];
}

type EquipmentStatus = 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-';

// Sortable equipment item component
function SortableEquipItem({ 
  template, 
  editingId, editName, editCode,
  statusChanges, operatorChanges, hmDefaults, kmDefaults,
  usesOperator, usesHm, usesKm,
  onStartEdit, onSaveEdit, onCancelEdit,
  onStatusChange, onOperatorChange, onHmDefaultChange, onKmDefaultChange,
  onRemove, onMoveToCategory,
  allCategories, currentCategory,
  setEditName, setEditCode,
  getStatusColor,
}: {
  template: EquipmentTemplate;
  editingId: string | null;
  editName: string;
  editCode: string;
  statusChanges: Record<string, EquipmentStatus>;
  operatorChanges: Record<string, string>;
  hmDefaults: Record<string, string>;
  kmDefaults: Record<string, string>;
  usesOperator: boolean;
  usesHm: boolean;
  usesKm: boolean;
  onStartEdit: (t: EquipmentTemplate) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onStatusChange: (id: string, status: EquipmentStatus) => void;
  onOperatorChange: (id: string, value: string) => void;
  onHmDefaultChange: (id: string, value: string) => void;
  onKmDefaultChange: (id: string, value: string) => void;
  onRemove: (id: string) => void;
  onMoveToCategory: (id: string, category: string) => void;
  allCategories?: string[];
  currentCategory: string;
  setEditName: (v: string) => void;
  setEditCode: (v: string) => void;
  getStatusColor: (status: EquipmentStatus | null | undefined) => string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: template.id });
  const [showMoveMenu, setShowMoveMenu] = useState(false);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const otherCategories = (allCategories || []).filter(c => c !== currentCategory);

  const [editMode, setEditMode] = useState<'rename' | 'move' | null>(null);

  return (
    <div ref={setNodeRef} style={style} className={cn("relative", isDragging && "z-50 opacity-80")}>
      <div className={cn(
        "flex flex-col sm:flex-row sm:items-center gap-2 p-2 rounded-lg border bg-muted/30 group",
        isDragging && "shadow-lg border-primary"
      )}>
        {/* Top row: drag + name + code + actions */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {/* Drag handle */}
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing p-1 -m-1 rounded hover:bg-muted touch-none flex-shrink-0"
            title="Drag untuk urutan"
          >
            <GripVertical className="h-4 w-4 text-muted-foreground" />
          </div>

          <Package className="h-3 w-3 text-muted-foreground flex-shrink-0" />
          <span className="text-sm flex-1 truncate min-w-0">{template.equipment_name}</span>
          {template.equipment_code && (
            <Badge variant="outline" className="text-[10px] flex-shrink-0">{template.equipment_code}</Badge>
          )}

          {/* Actions */}
          <div className="flex items-center gap-0.5 flex-shrink-0">
            <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => {
              if (editMode === 'rename') {
                setEditMode(null);
                onCancelEdit();
              } else {
                setEditMode('rename');
                onStartEdit(template);
              }
            }} title="Rename / Pindah">
              <Pencil className="h-3 w-3" />
            </Button>
            <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); e.preventDefault(); onRemove(template.id); }} onPointerDown={(e) => e.stopPropagation()} title="Hapus">
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        </div>

        {/* Expanded edit panel (rename + move) */}
        {editMode === 'rename' && editingId === template.id && (
          <div className="flex flex-col gap-2 pl-6 sm:pl-0 w-full border-t sm:border-t-0 pt-2 sm:pt-0">
            <div className="flex items-center gap-2">
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Nama alat" className="h-7 text-sm flex-1" autoFocus />
              <Input value={editCode} onChange={(e) => setEditCode(e.target.value)} placeholder="Kode" className="h-7 text-sm w-20" />
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => { onSaveEdit(); setEditMode(null); }}><Check className="h-3 w-3 text-green-600" /></Button>
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => { onCancelEdit(); setEditMode(null); }}><X className="h-3 w-3 text-destructive" /></Button>
            </div>
            {/* Move to category */}
            {otherCategories.length > 0 && (
              <div className="flex items-center gap-2">
                <ArrowRight className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                <span className="text-xs text-muted-foreground flex-shrink-0">Pindah ke:</span>
                <Select onValueChange={(cat) => { onMoveToCategory(template.id, cat); setEditMode(null); }}>
                  <SelectTrigger className="h-7 text-xs flex-1">
                    <SelectValue placeholder="Pilih kategori..." />
                  </SelectTrigger>
                  <SelectContent>
                    {otherCategories.map(cat => (
                      <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}

        {/* Bottom row: status + operator (only when NOT editing) */}
        {editMode !== 'rename' && (
          <div className="flex items-center gap-2 pl-6 sm:pl-0 flex-wrap">
            {/* Status Dropdown */}
            <Select
              value={statusChanges[template.id] || template.current_status || 'standby'}
              onValueChange={(value) => onStatusChange(template.id, value as EquipmentStatus)}
            >
              <SelectTrigger className="h-7 w-[100px] text-xs flex-shrink-0">
                <div className="flex items-center gap-1.5">
                  <span className={cn("w-2 h-2 rounded-full", getStatusColor(statusChanges[template.id] || template.current_status))} />
                  <SelectValue />
                </div>
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    <div className="flex items-center gap-2">
                      <span className={cn("w-2 h-2 rounded-full", option.color)} />
                      <span>{option.label}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {/* Operator Input - show when usesOperator is enabled */}
            {usesOperator && (
              <Input
                value={operatorChanges[template.id] ?? template.default_operator ?? ''}
                onChange={(e) => onOperatorChange(template.id, e.target.value)}
                placeholder="Operator"
                className="h-7 text-xs w-[120px] flex-shrink-0"
              />
            )}
            {/* HM Default - show when usesHm is enabled */}
            {usesHm && (
              <Input
                value={hmDefaults[template.id] ?? (template.last_hm ? String(template.last_hm) : '')}
                onChange={(e) => onHmDefaultChange(template.id, e.target.value)}
                placeholder="HM"
                className="h-7 text-xs w-[80px] flex-shrink-0"
                type="number"
              />
            )}
            {/* KM Default - show when usesKm is enabled */}
            {usesKm && (
              <Input
                value={kmDefaults[template.id] ?? (template.last_km ? String(template.last_km) : '')}
                onChange={(e) => onKmDefaultChange(template.id, e.target.value)}
                placeholder="KM"
                className="h-7 text-xs w-[80px] flex-shrink-0"
                type="number"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function CategoryEditDialog({
  open,
  onOpenChange,
  categoryName,
  templates,
  currentDefaults,
  onSave,
  isPending,
  allCategories,
}: CategoryEditDialogProps) {
  const [name, setName] = useState(categoryName);
  const [usesHm, setUsesHm] = useState(currentDefaults.uses_hm);
  const [usesKm, setUsesKm] = useState(currentDefaults.uses_km);
  const [usesFuel, setUsesFuel] = useState(currentDefaults.uses_fuel);
  const [isProduction, setIsProduction] = useState(currentDefaults.is_production);
  const [usesOperator, setUsesOperator] = useState(currentDefaults.uses_operator ?? true);
  
  const [localTemplates, setLocalTemplates] = useState(templates);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  
  const [statusChanges, setStatusChanges] = useState<Record<string, EquipmentStatus>>({});
  const [operatorChanges, setOperatorChanges] = useState<Record<string, string>>({});
  const [hmDefaults, setHmDefaults] = useState<Record<string, string>>({});
  const [kmDefaults, setKmDefaults] = useState<Record<string, string>>({});
  
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newEquipmentName, setNewEquipmentName] = useState("");
  const [newEquipmentCode, setNewEquipmentCode] = useState("");

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 10 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (open) {
      setName(categoryName);
      setUsesHm(currentDefaults.uses_hm);
      setUsesKm(currentDefaults.uses_km);
      setUsesFuel(currentDefaults.uses_fuel);
      setIsProduction(currentDefaults.is_production);
      setUsesOperator(currentDefaults.uses_operator ?? true);
      setLocalTemplates(templates);
      setEditingId(null);
      setIsAddingNew(false);
      setNewEquipmentName("");
      setNewEquipmentCode("");
      const initialStatuses: Record<string, EquipmentStatus> = {};
      const initialOperators: Record<string, string> = {};
      const initialHm: Record<string, string> = {};
      const initialKm: Record<string, string> = {};
      templates.forEach(t => {
        if (t.current_status) initialStatuses[t.id] = t.current_status;
        if (t.default_operator) initialOperators[t.id] = t.default_operator;
        if (t.last_hm != null && t.last_hm > 0) initialHm[t.id] = String(t.last_hm);
        if (t.last_km != null && t.last_km > 0) initialKm[t.id] = String(t.last_km);
      });
      setStatusChanges(initialStatuses);
      setOperatorChanges(initialOperators);
      setHmDefaults(initialHm);
      setKmDefaults(initialKm);
    }
  }, [open, categoryName, currentDefaults, templates]);

  const handleStartEdit = (template: EquipmentTemplate) => {
    setEditingId(template.id);
    setEditName(template.equipment_name);
    setEditCode(template.equipment_code || "");
  };

  const handleSaveEdit = () => {
    if (editingId && editName.trim()) {
      setLocalTemplates(prev => prev.map(t => t.id === editingId ? { ...t, equipment_name: editName.trim(), equipment_code: editCode.trim() || null } : t));
      setEditingId(null);
    }
  };

  const handleCancelEdit = () => { setEditingId(null); };

  const handleRemoveFromCategory = (id: string) => {
    setLocalTemplates(prev => prev.filter(t => t.id !== id));
  };

  const handleMoveToCategory = (id: string, targetCategory: string) => {
    // Remove from local list and add to templateUpdates as category change
    setLocalTemplates(prev => prev.filter(t => t.id !== id));
    // The save handler will detect this as "removed" and we'll override with targetCategory
    // Store the move target in a ref or state
    setMoveTargets(prev => ({ ...prev, [id]: targetCategory }));
  };

  const [moveTargets, setMoveTargets] = useState<Record<string, string>>({});

  const handleStatusChange = (templateId: string, status: EquipmentStatus) => {
    setStatusChanges(prev => ({ ...prev, [templateId]: status }));
    setLocalTemplates(prev => prev.map(t => t.id === templateId ? { ...t, current_status: status } : t));
  };

  const getStatusColor = (status: EquipmentStatus | null | undefined) => {
    switch (status) {
      case 'operasi': return 'bg-green-500';
      case 'standby': return 'bg-yellow-500';
      case 'breakdown': return 'bg-red-500';
      case 'maintenance': return 'bg-blue-500';
      default: return 'bg-gray-400';
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setLocalTemplates(prev => {
        const oldIndex = prev.findIndex(t => t.id === active.id);
        const newIndex = prev.findIndex(t => t.id === over.id);
        return arrayMove(prev, oldIndex, newIndex);
      });
    }
  };

  const handleSave = () => {
    const templateUpdates: { id: string; updates: Partial<EquipmentTemplate> }[] = [];
    
    // Update sort_order based on current position in list
    localTemplates.forEach((localT, index) => {
      const original = templates.find(t => t.id === localT.id);
      if (original) {
        const updates: Partial<EquipmentTemplate> = {};
        
        if (localT.equipment_name !== original.equipment_name) updates.equipment_name = localT.equipment_name;
        if (localT.equipment_code !== original.equipment_code) updates.equipment_code = localT.equipment_code;
        if (name !== categoryName) updates.category = name;
        if (usesHm !== currentDefaults.uses_hm) updates.uses_hm = usesHm;
        if (usesKm !== currentDefaults.uses_km) updates.uses_km = usesKm;
        if (usesFuel !== currentDefaults.uses_fuel) updates.uses_fuel = usesFuel;
        
        // Always update sort_order to reflect drag ordering
        if (index !== original.sort_order) updates.sort_order = index;
        
        const newStatus = statusChanges[localT.id];
        if (newStatus !== undefined && newStatus !== original.current_status) {
          updates.current_status = newStatus;
          updates.status_since = new Date().toISOString();
        }
        
        const newOperator = operatorChanges[localT.id];
        if (newOperator !== undefined && newOperator !== (original.default_operator || '')) {
          updates.default_operator = newOperator || null;
        }
        
        const newHm = hmDefaults[localT.id];
        if (newHm !== undefined) {
          const hmVal = parseFloat(newHm);
          if (!isNaN(hmVal) && hmVal !== (original.last_hm || 0)) {
            updates.last_hm = hmVal;
          }
        }
        
        const newKm = kmDefaults[localT.id];
        if (newKm !== undefined) {
          const kmVal = parseFloat(newKm);
          if (!isNaN(kmVal) && kmVal !== (original.last_km || 0)) {
            updates.last_km = kmVal;
          }
        }
        
        if (Object.keys(updates).length > 0) {
          templateUpdates.push({ id: localT.id, updates });
        }
      }
    });

    // Handle removed templates - either moved to another category or to "Lainnya"
    templates.forEach(original => {
      if (!localTemplates.find(t => t.id === original.id)) {
        const moveTarget = moveTargets[original.id] || "Lainnya";
        templateUpdates.push({ id: original.id, updates: { category: moveTarget } });
      }
    });

    const newTemplate = localTemplates.find(t => t.id.startsWith('new-'));

    onSave({
      oldName: categoryName,
      newName: name.trim(),
      defaults: { uses_hm: usesHm, uses_km: usesKm, uses_fuel: usesFuel, is_production: isProduction, uses_operator: usesOperator },
      templateUpdates,
      newEquipment: newTemplate 
        ? { name: newTemplate.equipment_name, code: newTemplate.equipment_code || "" }
        : newEquipmentName.trim() ? { name: newEquipmentName.trim(), code: newEquipmentCode.trim() } : undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5" />
            Edit Kategori
          </DialogTitle>
          <DialogDescription>
            Edit nama, pengaturan tracking, dan alat dalam kategori ini. Drag untuk mengatur urutan.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 max-h-[70vh] pr-3">
          <div className="space-y-6">
            {/* Category Name */}
            <div className="space-y-2">
              <Label htmlFor="category-name">Nama Kategori</Label>
              <Input id="category-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Motor, Genset, dll" />
            </div>

            {/* Default Tracking Toggles */}
            <div className="space-y-2">
              <Label className="text-sm font-medium flex items-center gap-1">
                <Settings2 className="h-3 w-3" />
                Default Tracking untuk Alat di Kategori Ini
              </Label>
              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <Switch id="edit-cat-hm" checked={usesHm} onCheckedChange={setUsesHm} />
                  <Label htmlFor="edit-cat-hm" className="text-sm flex items-center gap-1 cursor-pointer"><Gauge className="h-3 w-3 text-blue-600" /> HM</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="edit-cat-km" checked={usesKm} onCheckedChange={setUsesKm} />
                  <Label htmlFor="edit-cat-km" className="text-sm flex items-center gap-1 cursor-pointer"><Route className="h-3 w-3 text-green-600" /> KM</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="edit-cat-fuel" checked={usesFuel} onCheckedChange={setUsesFuel} />
                  <Label htmlFor="edit-cat-fuel" className="text-sm flex items-center gap-1 cursor-pointer"><Fuel className="h-3 w-3 text-amber-600" /> BBM</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="edit-cat-operator" checked={usesOperator} onCheckedChange={setUsesOperator} />
                  <Label htmlFor="edit-cat-operator" className="text-sm flex items-center gap-1 cursor-pointer">👤 Operator</Label>
                </div>
              </div>
            </div>

            {/* Table Selection */}
            <div className="space-y-2 pt-2 border-t">
              <Label className="text-sm font-medium">Masuk Tabel</Label>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <input type="radio" id="edit-cat-prod" name="edit-table-type" checked={isProduction} onChange={() => setIsProduction(true)} className="h-4 w-4 accent-primary" />
                  <Label htmlFor="edit-cat-prod" className="text-sm cursor-pointer">Tabel 1 - Alat Produksi (HM/KM)</Label>
                </div>
                <div className="flex items-center gap-2">
                  <input type="radio" id="edit-cat-fuel-only" name="edit-table-type" checked={!isProduction} onChange={() => setIsProduction(false)} className="h-4 w-4 accent-primary" />
                  <Label htmlFor="edit-cat-fuel-only" className="text-sm cursor-pointer">Tabel 2 - BBM Lainnya</Label>
                </div>
              </div>
            </div>

            {/* Equipment List with DnD */}
            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">Alat dalam Kategori ({localTemplates.length})</Label>
                <Button variant="outline" size="sm" onClick={() => setIsAddingNew(true)} disabled={isAddingNew} className="h-7 text-xs">
                  <Plus className="h-3 w-3 mr-1" /> Tambah Alat
                </Button>
              </div>
              
              <div className="max-h-[300px] overflow-y-auto">
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={localTemplates.map(t => t.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-1 pr-1">
                      {localTemplates.map((template) => (
                         <SortableEquipItem
                          key={template.id}
                          template={template}
                          editingId={editingId}
                          editName={editName}
                          editCode={editCode}
                          statusChanges={statusChanges}
                          operatorChanges={operatorChanges}
                          hmDefaults={hmDefaults}
                          kmDefaults={kmDefaults}
                          usesOperator={usesOperator}
                          usesHm={usesHm}
                          usesKm={usesKm}
                          onStartEdit={handleStartEdit}
                          onSaveEdit={handleSaveEdit}
                          onCancelEdit={handleCancelEdit}
                          onStatusChange={handleStatusChange}
                          onOperatorChange={(id, val) => setOperatorChanges(prev => ({ ...prev, [id]: val }))}
                          onHmDefaultChange={(id, val) => setHmDefaults(prev => ({ ...prev, [id]: val }))}
                          onKmDefaultChange={(id, val) => setKmDefaults(prev => ({ ...prev, [id]: val }))}
                          onRemove={handleRemoveFromCategory}
                          onMoveToCategory={handleMoveToCategory}
                          allCategories={allCategories}
                          currentCategory={categoryName}
                          setEditName={setEditName}
                          setEditCode={setEditCode}
                          getStatusColor={getStatusColor}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>

                {localTemplates.length === 0 && !isAddingNew && (
                  <div className="text-sm text-muted-foreground text-center py-4 border border-dashed rounded-lg">
                    Tidak ada alat dalam kategori ini.
                    <br />
                    <span className="text-xs">Tambah minimal 1 alat untuk menyimpan kategori.</span>
                  </div>
                )}

                {/* Add New Equipment */}
                {isAddingNew && (
                  <div className="flex items-center gap-2 p-2 rounded-lg border border-dashed bg-muted/50">
                    <Input value={newEquipmentName} onChange={(e) => setNewEquipmentName(e.target.value)} placeholder="Nama alat baru" className="h-7 text-sm flex-1" autoFocus />
                    <Input value={newEquipmentCode} onChange={(e) => setNewEquipmentCode(e.target.value)} placeholder="Kode" className="h-7 text-sm w-20" />
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => {
                      if (newEquipmentName.trim()) {
                        setLocalTemplates(prev => [...prev, {
                          id: `new-${Date.now()}`,
                          equipment_name: newEquipmentName.trim(),
                          equipment_code: newEquipmentCode.trim() || null,
                          last_hm: null, default_operator: null, is_active: true, created_by: "", created_at: "", updated_at: "",
                          uses_hm: usesHm, uses_km: usesKm, uses_fuel: usesFuel, last_km: null, category: name, vendor: null,
                          service_interval_km: null, service_interval_hm: null, template_notes: null,
                          sort_order: localTemplates.length, is_production: isProduction,
                          current_status: 'standby' as const, status_since: null,
                        }]);
                        setNewEquipmentName(""); setNewEquipmentCode(""); setIsAddingNew(false);
                      }
                    }}><Check className="h-3 w-3 text-green-600" /></Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => { setIsAddingNew(false); setNewEquipmentName(""); setNewEquipmentCode(""); }}>
                      <X className="h-3 w-3 text-destructive" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter className="pt-4 border-t">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
          <Button onClick={handleSave} disabled={!name.trim() || (localTemplates.length === 0 && !newEquipmentName.trim()) || isPending}>
            Simpan Perubahan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
