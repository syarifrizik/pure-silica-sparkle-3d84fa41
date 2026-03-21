import { useState, useMemo, useRef } from "react";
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { 
  Search, Truck, Wrench, Car, Package, CheckCircle2, Plus, 
  Trash2, GripVertical, Pencil, X, Check, Settings, Gauge, Route, Fuel,
  MoreVertical, FolderCog
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  useEquipmentTemplates, 
  useCreateEquipmentTemplate, 
  useUpdateEquipmentTemplate, 
  useDeleteEquipmentTemplate,
  useReorderEquipmentTemplates,
  useBulkUpdateCategory,
  useCategorySettings,
  useUpdateCategoryProduction,
  useReorderCategories,
  useBulkUpdateCategoryProduction,
  useDeleteCategorySetting,
} from "@/hooks/useOperationLogs";
import { useAuth } from "@/hooks/useAuth";
import { EquipmentLogInput, EquipmentTemplate } from "@/types/operationLog";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EquipmentEditDialog } from "./EquipmentEditDialog";
import { CategoryManageDialog, CategoryDefaults } from "./CategoryManageDialog";
import { CategoryEditDialog } from "./CategoryEditDialog";

interface EquipmentTemplateSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (equipments: EquipmentLogInput[]) => void;
  existingEquipmentNames?: string[];
}

const CATEGORY_ICONS: Record<string, typeof Truck> = {
  "Dump Truck": Truck,
  "Excavator": Wrench,
  "Wheel Loader": Package,
  "Kendaraan": Car,
  "Motor": Car,
  "Pendukung": Wrench,
  "Alat Berat": Wrench,
};

const CATEGORY_COLORS: Record<string, string> = {
  "Dump Truck": "bg-amber-100 text-amber-800 border-amber-200",
  "Excavator": "bg-blue-100 text-blue-800 border-blue-200",
  "Wheel Loader": "bg-green-100 text-green-800 border-green-200",
  "Kendaraan": "bg-purple-100 text-purple-800 border-purple-200",
  "Motor": "bg-pink-100 text-pink-800 border-pink-200",
  "Pendukung": "bg-gray-100 text-gray-800 border-gray-200",
  "Alat Berat": "bg-orange-100 text-orange-800 border-orange-200",
};

// Sortable Template Item Component
function SortableTemplateItem({
  template,
  isSelected,
  alreadyAdded,
  onToggle,
  onEdit,
  onDelete,
}: {
  template: EquipmentTemplate;
  isSelected: boolean;
  alreadyAdded: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: template.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition-colors group",
        isSelected ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50",
        alreadyAdded && "opacity-50",
        isDragging && "opacity-50 z-50"
      )}
    >
      {/* Drag Handle */}
      <div
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground"
      >
        <GripVertical className="h-4 w-4" />
      </div>

      {/* Checkbox */}
      <Checkbox
        checked={isSelected}
        disabled={alreadyAdded}
        onCheckedChange={onToggle}
        onClick={(e) => e.stopPropagation()}
      />

      {/* Content */}
      <div className="flex-1 min-w-0" onClick={() => !alreadyAdded && onToggle()}>
        <div className="flex items-center gap-2">
          <span className="font-medium truncate">{template.equipment_name}</span>
          {template.equipment_code && (
            <Badge variant="secondary" className="text-[10px]">
              {template.equipment_code}
            </Badge>
          )}
          {alreadyAdded && (
            <Badge variant="outline" className="text-[10px] text-green-600 border-green-200">
              <CheckCircle2 className="h-3 w-3 mr-1" />
              Sudah ada
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
          {template.vendor && <span>Vendor: {template.vendor}</span>}
          {template.uses_km && (
            <Badge variant="outline" className="text-[9px] border-green-300 text-green-700">
              <Route className="h-2.5 w-2.5 mr-0.5" />
              KM
            </Badge>
          )}
          {template.uses_hm !== false && (
            <Badge variant="outline" className="text-[9px] border-blue-300 text-blue-700">
              <Gauge className="h-2.5 w-2.5 mr-0.5" />
              HM
            </Badge>
          )}
          {template.uses_fuel !== false && (
            <Badge variant="outline" className="text-[9px] border-amber-300 text-amber-700">
              <Fuel className="h-2.5 w-2.5 mr-0.5" />
              BBM
            </Badge>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-7 p-0"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
        >
          <Pencil className="h-3 w-3" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-7 p-0 text-destructive hover:text-destructive"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}

export function EquipmentTemplateSelector({
  open,
  onOpenChange,
  onImport,
  existingEquipmentNames = [],
}: EquipmentTemplateSelectorProps) {
  const { data: templates = [] } = useEquipmentTemplates();
  const { data: categorySettings = [] } = useCategorySettings();
  const createTemplate = useCreateEquipmentTemplate();
  const updateTemplate = useUpdateEquipmentTemplate();
  const deleteTemplate = useDeleteEquipmentTemplate();
  const reorderTemplates = useReorderEquipmentTemplates();
  const bulkUpdateCategory = useBulkUpdateCategory();
  const updateCategoryProduction = useUpdateCategoryProduction();
  const reorderCategories = useReorderCategories();
  const bulkUpdateCategoryProduction = useBulkUpdateCategoryProduction();
  const deleteCategorySetting = useDeleteCategorySetting();
  const { user } = useAuth();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [addingToCategory, setAddingToCategory] = useState<string | null>(null);
  
  // New equipment form state with toggles
  const [newEquipmentName, setNewEquipmentName] = useState("");
  const [newEquipmentCode, setNewEquipmentCode] = useState("");
  const [newEquipmentUsesHm, setNewEquipmentUsesHm] = useState(true);
  const [newEquipmentUsesKm, setNewEquipmentUsesKm] = useState(false);
  const [newEquipmentUsesFuel, setNewEquipmentUsesFuel] = useState(true);
  
  // Edit dialog state
  const [editingTemplate, setEditingTemplate] = useState<EquipmentTemplate | null>(null);
  
  // Category manage dialog state
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  
  const categoryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Group templates by category
  const groupedTemplates = useMemo(() => {
    const groups: Record<string, EquipmentTemplate[]> = {};
    templates.forEach((t) => {
      const category = t.category || "Lainnya";
      if (!groups[category]) groups[category] = [];
      groups[category].push(t);
    });
    // Sort by sort_order within each category
    Object.keys(groups).forEach(cat => {
      groups[cat].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    });
    return groups;
  }, [templates]);

  // Get all unique categories, sorted by sort_order from categorySettings
  const allCategories = useMemo(() => {
    const categories = Object.keys(groupedTemplates);
    
    // Build a sort_order lookup from categorySettings
    const sortOrderMap: Record<string, number> = {};
    categorySettings.forEach(setting => {
      sortOrderMap[setting.category_name] = setting.sort_order;
    });
    
    // Sort categories: first by sort_order (if exists), then alphabetically for those without settings
    return categories.sort((a, b) => {
      const orderA = sortOrderMap[a] ?? 999;
      const orderB = sortOrderMap[b] ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      // Fallback to alphabetical
      return a.localeCompare(b);
    });
  }, [groupedTemplates, categorySettings]);

  // Category counts for manage dialog
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allCategories.forEach(cat => {
      counts[cat] = groupedTemplates[cat]?.length || 0;
    });
    return counts;
  }, [allCategories, groupedTemplates]);

  // Category defaults - derive from equipment_category_settings or first item
  const categoryDefaults = useMemo(() => {
    const defaults: Record<string, CategoryDefaults> = {};
    // Build a lookup map from category settings
    const settingsMap: Record<string, { is_production: boolean; uses_operator: boolean }> = {};
    categorySettings.forEach(setting => {
      settingsMap[setting.category_name] = { is_production: setting.is_production, uses_operator: setting.uses_operator ?? true };
    });
    
    allCategories.forEach(cat => {
      const firstItem = groupedTemplates[cat]?.[0];
      const categorySetting = settingsMap[cat];
      defaults[cat] = {
        uses_hm: firstItem?.uses_hm ?? true,
        uses_km: firstItem?.uses_km ?? false,
        uses_fuel: firstItem?.uses_fuel ?? true,
        // Use setting from equipment_category_settings if exists, otherwise derive from equipment
        is_production: categorySetting?.is_production ?? (firstItem?.uses_hm !== false || firstItem?.uses_km === true),
        uses_operator: categorySetting?.uses_operator ?? true,
      };
    });
    return defaults;
  }, [allCategories, groupedTemplates, categorySettings]);

  // NEW: Group templates by Tabel 1 (Production) and Tabel 2 (Fuel Only)
  const productionTemplates = useMemo(() => 
    templates.filter(t => {
      const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
      return categorySetting?.is_production ?? (t.uses_hm !== false || t.uses_km === true);
    }), [templates, categorySettings]);

  const fuelOnlyTemplates = useMemo(() => 
    templates.filter(t => {
      const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
      return !(categorySetting?.is_production ?? (t.uses_hm !== false || t.uses_km === true));
    }), [templates, categorySettings]);

  // Check if all production items are selected
  const isTable1FullySelected = useMemo(() => {
    return productionTemplates.length > 0 && productionTemplates.every(t => selectedIds.has(t.id));
  }, [productionTemplates, selectedIds]);

  // Check if all fuel-only items are selected
  const isTable2FullySelected = useMemo(() => {
    return fuelOnlyTemplates.length > 0 && fuelOnlyTemplates.every(t => selectedIds.has(t.id));
  }, [fuelOnlyTemplates, selectedIds]);

  // Toggle entire table selection
  const toggleTable = (isProduction: boolean) => {
    const tableTemplates = isProduction ? productionTemplates : fuelOnlyTemplates;
    const tableIds = tableTemplates.map(t => t.id);
    
    const allSelected = tableIds.every(id => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds(prev => {
        const next = new Set(prev);
        tableIds.forEach(id => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds(prev => {
        const next = new Set(prev);
        tableIds.forEach(id => next.add(id));
        return next;
      });
    }
  };

  // Get production categories (for grouping in list)
  const productionCategories = useMemo(() => {
    const cats = new Set(productionTemplates.map(t => t.category || "Lainnya"));
    return allCategories.filter(c => cats.has(c));
  }, [productionTemplates, allCategories]);

  // Get fuel-only categories (for grouping in list)
  const fuelOnlyCategories = useMemo(() => {
    const cats = new Set(fuelOnlyTemplates.map(t => t.category || "Lainnya"));
    return allCategories.filter(c => cats.has(c));
  }, [fuelOnlyTemplates, allCategories]);

  // Filter by search
  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return groupedTemplates;
    
    const query = searchQuery.toLowerCase();
    const filtered: Record<string, EquipmentTemplate[]> = {};
    
    Object.entries(groupedTemplates).forEach(([category, items]) => {
      const matchedItems = items.filter(
        (t) =>
          t.equipment_name.toLowerCase().includes(query) ||
          t.equipment_code?.toLowerCase().includes(query) ||
          t.vendor?.toLowerCase().includes(query)
      );
      if (matchedItems.length > 0) {
        filtered[category] = matchedItems;
      }
    });
    
    return filtered;
  }, [groupedTemplates, searchQuery]);

  // Check if all items in category are selected
  const isCategoryFullySelected = (category: string) => {
    const categoryItems = groupedTemplates[category] || [];
    return categoryItems.length > 0 && categoryItems.every(t => selectedIds.has(t.id));
  };

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleCategory = (category: string) => {
    const categoryItems = groupedTemplates[category] || [];
    const categoryIds = categoryItems.map(t => t.id);
    
    if (isCategoryFullySelected(category)) {
      setSelectedIds(prev => {
        const next = new Set(prev);
        categoryIds.forEach(id => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds(prev => {
        const next = new Set(prev);
        categoryIds.forEach(id => next.add(id));
        return next;
      });
      setTimeout(() => {
        categoryRefs.current[category]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  };

  const selectAll = () => {
    const allIds = templates.map((t) => t.id);
    setSelectedIds(new Set(allIds));
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  const handleImport = () => {
    // First, sort selected templates by category sort_order, then by item sort_order
    const sortOrderMap: Record<string, number> = {};
    categorySettings.forEach(setting => {
      sortOrderMap[setting.category_name] = setting.sort_order;
    });
    
    const selectedTemplates = templates
      .filter((t) => selectedIds.has(t.id))
      .sort((a, b) => {
        // First sort by category sort_order
        const catA = a.category || "Lainnya";
        const catB = b.category || "Lainnya";
        const catOrderA = sortOrderMap[catA] ?? 999;
        const catOrderB = sortOrderMap[catB] ?? 999;
        if (catOrderA !== catOrderB) return catOrderA - catOrderB;
        // Then by item sort_order within category
        return (a.sort_order || 0) - (b.sort_order || 0);
      });
    
    const equipments: EquipmentLogInput[] = selectedTemplates.map((t) => {
      // Get is_production from category settings if available, otherwise from template
      const categorySetting = categorySettings?.find(cs => cs.category_name === t.category);
      const isProduction = categorySetting?.is_production ?? t.is_production ?? (t.uses_hm !== false || t.uses_km === true);
      
      // Tentukan status default:
      // 1. Jika template punya current_status, gunakan itu
      // 2. Jika fuel-only (tidak produksi), gunakan "-"
      // 3. Jika ada operator, gunakan "operasi"
      // 4. Default ke "standby"
      const isFuelOnly = !isProduction;
      let defaultStatus: 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-';
      
      if (t.current_status) {
        // Gunakan status dari template (yang sudah disimpan user)
        defaultStatus = t.current_status;
      } else if (isFuelOnly) {
        defaultStatus = "-";
      } else {
        const hasOperator = !!t.default_operator?.trim();
        defaultStatus = hasOperator ? "operasi" : "standby";
      }
      
      return {
        equipment_name: t.equipment_name,
        equipment_code: t.equipment_code || "",
        hm_start: "", // Kosong untuk laporan baru
        hm_end: "",
        fuel_used: "",
        status: defaultStatus,
        operator_name: t.default_operator || "",
        notes: "",
        uses_hm: t.uses_hm !== false,
        uses_km: t.uses_km || false,
        km_start: "", // Kosong untuk laporan baru
        km_end: "",
        operating_start_time: "",
        operating_end_time: "",
        hm_pending: false,
        fuel_pending: false,
        uses_fuel: t.uses_fuel !== false,
        vendor: t.vendor || undefined,
        category: t.category || undefined,
        is_production: isProduction, // Include is_production from category/template settings
        previous_status: defaultStatus, // Track original status from template
      };
    });
    
    onImport(equipments);
    onOpenChange(false);
    setSelectedIds(new Set());
    setSearchQuery("");
  };

  const isAlreadyAdded = (name: string) => existingEquipmentNames.includes(name);

  // Handle drag end for reordering
  const handleDragEnd = (event: DragEndEvent, category: string) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const categoryItems = groupedTemplates[category] || [];
    const oldIndex = categoryItems.findIndex(t => t.id === active.id);
    const newIndex = categoryItems.findIndex(t => t.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      const reordered = arrayMove(categoryItems, oldIndex, newIndex);
      const updates = reordered.map((t, index) => ({
        id: t.id,
        sort_order: index,
      }));
      reorderTemplates.mutate(updates);
    }
  };

  // Delete handler
  const confirmDelete = () => {
    if (deleteConfirmId) {
      deleteTemplate.mutate(deleteConfirmId);
      setDeleteConfirmId(null);
    }
  };

  // Reset add form
  const resetAddForm = () => {
    setAddingToCategory(null);
    setNewEquipmentName("");
    setNewEquipmentCode("");
    setNewEquipmentUsesHm(true);
    setNewEquipmentUsesKm(false);
    setNewEquipmentUsesFuel(true);
  };

  // Add new equipment handler with toggles
  const handleAddEquipment = () => {
    if (!addingToCategory || !newEquipmentName.trim() || !user) return;

    createTemplate.mutate({
      equipment_name: newEquipmentName.trim(),
      equipment_code: newEquipmentCode.trim(),
      category: addingToCategory,
      uses_hm: newEquipmentUsesHm,
      uses_km: newEquipmentUsesKm,
      uses_fuel: newEquipmentUsesFuel,
      created_by: user.id,
    });

    resetAddForm();
  };

  // Edit template handler
  const handleSaveEdit = (id: string, updates: Partial<EquipmentTemplate>) => {
    updateTemplate.mutate({ id, updates });
  };

  // Category management handlers
  const handleRenameCategory = (oldName: string, newName: string) => {
    const templatesInCategory = templates.filter(t => t.category === oldName);
    const updates = templatesInCategory.map(t => ({
      id: t.id,
      category: newName,
    }));
    bulkUpdateCategory.mutate(updates);
  };

  const handleDeleteCategory = async (category: string) => {
    // Delete all templates in the category first, then delete category setting
    const templatesInCategory = templates.filter(t => t.category === category);
    for (const t of templatesInCategory) {
      deleteTemplate.mutate(t.id);
    }
    // Delete from equipment_category_settings
    deleteCategorySetting.mutate(category);
  };

  // Handle reordering categories from drag-drop in manage dialog
  const handleReorderCategories = (orderedCategories: string[]) => {
    if (!user) return;
    
    // Build updates with sort_order based on new order
    const updates = orderedCategories.map((categoryName, index) => ({
      category_name: categoryName,
      sort_order: index,
      is_production: categoryDefaults[categoryName]?.is_production ?? true,
      created_by: user.id,
    }));
    
    reorderCategories.mutate(updates);
  };

  const handleAddCategory = (
    name: string, 
    defaults: CategoryDefaults,
    firstEquipment?: { name: string; code: string }
  ) => {
    // Create the first equipment with the category - this implicitly creates the category
    if (firstEquipment && user) {
      createTemplate.mutate({
        equipment_name: firstEquipment.name,
        equipment_code: firstEquipment.code,
        category: name,
        uses_hm: defaults.uses_hm,
        uses_km: defaults.uses_km,
        uses_fuel: defaults.uses_fuel,
        created_by: user.id,
      });
    }
  };

  // Handle opening category edit dialog
  const handleEditCategory = (category: string) => {
    setEditingCategory(category);
  };

  // Handle saving category edits - NOW PROPERLY SYNCS is_production
  const handleSaveCategoryEdit = async (data: {
    oldName: string;
    newName: string;
    defaults: CategoryDefaults;
    templateUpdates: { id: string; updates: Partial<EquipmentTemplate> }[];
    newEquipment?: { name: string; code: string };
  }) => {
    const templatesInCategory = templates.filter(t => t.category === data.oldName);
    
    // 1. First update equipment_category_settings (this now also updates templates)
    const categoryName = data.oldName === data.newName ? data.oldName : data.newName;
    await updateCategoryProduction.mutateAsync({
      category_name: categoryName,
      is_production: data.defaults.is_production,
      uses_operator: data.defaults.uses_operator,
      created_by: user?.id || '',
    });
    
    // 2. Apply category name change if needed
    if (data.oldName !== data.newName) {
      templatesInCategory.forEach(template => {
        updateTemplate.mutate({ id: template.id, updates: { category: data.newName } });
      });
    }
    
    // 3. Apply other template-specific updates (name/code changes)
    data.templateUpdates.forEach(({ id, updates }) => {
      // Only apply non-category updates
      const cleanUpdates = { ...updates };
      delete cleanUpdates.is_production; // Already handled by updateCategoryProduction
      if (Object.keys(cleanUpdates).length > 0) {
        updateTemplate.mutate({ id, updates: cleanUpdates });
      }
    });
    
    // 4. Create new equipment if provided
    if (data.newEquipment && user) {
      createTemplate.mutate({
        equipment_name: data.newEquipment.name,
        equipment_code: data.newEquipment.code,
        category: data.newName,
        uses_hm: data.defaults.uses_hm,
        uses_km: data.defaults.uses_km,
        uses_fuel: data.defaults.uses_fuel,
        created_by: user.id,
      });
    }
    
    setEditingCategory(null);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Import Alat dari Template
            </DialogTitle>
            <DialogDescription>
              Pilih alat yang ingin ditambahkan ke laporan. Total {templates.length} alat tersedia.
            </DialogDescription>
          </DialogHeader>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Cari nama alat, kode, atau vendor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Quick Actions - 2 Table Groups */}
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={selectAll}>
              Pilih Semua
            </Button>
            <Button variant="outline" size="sm" onClick={deselectAll}>
              Hapus Semua
            </Button>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => setCategoryDialogOpen(true)}
              className="gap-1"
            >
              <FolderCog className="h-3 w-3" />
              Kelola Kategori
            </Button>
            <div className="h-4 w-px bg-border" />
            
            {/* 2 Main Table Buttons */}
            <Button
              variant={isTable1FullySelected ? "default" : "outline"}
              size="sm"
              onClick={() => toggleTable(true)}
              className={cn("text-xs", isTable1FullySelected && "bg-primary text-primary-foreground")}
            >
              {isTable1FullySelected && <Check className="h-3 w-3 mr-1" />}
              Tabel 1 - Produksi ({productionTemplates.length})
            </Button>
            <Button
              variant={isTable2FullySelected ? "default" : "outline"}
              size="sm"
              onClick={() => toggleTable(false)}
              className={cn("text-xs", isTable2FullySelected && "bg-primary text-primary-foreground")}
            >
              {isTable2FullySelected && <Check className="h-3 w-3 mr-1" />}
              Tabel 2 - BBM ({fuelOnlyTemplates.length})
            </Button>
          </div>

          {/* Template List - Grouped by Table 1 & Table 2 */}
          <ScrollArea className="h-[350px] border rounded-lg" ref={scrollAreaRef}>
            <div className="p-4 space-y-6">
              {/* Tabel 1 - Produksi */}
              {productionCategories.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 py-2 border-b sticky top-0 bg-background z-10">
                    <span className="font-medium text-sm text-foreground">Tabel 1 - Alat Produksi</span>
                    <Badge variant="secondary">{productionTemplates.length} alat</Badge>
                  </div>
                  {productionCategories.map((category) => {
                    const items = (filteredGroups[category] || []).filter(t => {
                      const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
                      return categorySetting?.is_production ?? (t.uses_hm !== false || t.uses_km === true);
                    });
                    if (items.length === 0) return null;
                    
                    const Icon = CATEGORY_ICONS[category] || Package;
                    const colorClass = CATEGORY_COLORS[category] || "bg-muted text-muted-foreground";
                    
                    return (
                      <div 
                        key={`prod-${category}`} 
                        ref={(el) => { categoryRefs.current[category] = el; }}
                      >
                        <div className="flex items-center gap-2 mb-3">
                          <Badge variant="outline" className={colorClass}>
                            <Icon className="h-3 w-3 mr-1" />
                            {category}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            ({items.length} alat)
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0 ml-auto"
                            onClick={() => {
                              setAddingToCategory(category);
                              const isExcavator = category.toLowerCase().includes('excavator');
                              const isDumpTruck = category.toLowerCase().includes('dump truck');
                              setNewEquipmentUsesHm(!isDumpTruck);
                              setNewEquipmentUsesKm(isDumpTruck);
                              setNewEquipmentUsesFuel(true);
                            }}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>

                        {/* Add New Equipment Form */}
                        {addingToCategory === category && (
                          <div className="mb-3 p-3 bg-muted/50 rounded-lg border border-dashed space-y-3">
                            <div className="flex items-center gap-2">
                              <Input
                                placeholder="Nama alat"
                                value={newEquipmentName}
                                onChange={(e) => setNewEquipmentName(e.target.value)}
                                className="flex-1 h-9"
                                autoFocus
                              />
                              <Input
                                placeholder="Kode"
                                value={newEquipmentCode}
                                onChange={(e) => setNewEquipmentCode(e.target.value)}
                                className="w-24 h-9"
                              />
                            </div>
                            <div className="flex items-center gap-4 flex-wrap">
                              <div className="flex items-center gap-2">
                                <Switch id={`new-hm-${category}`} checked={newEquipmentUsesHm} onCheckedChange={setNewEquipmentUsesHm} />
                                <Label htmlFor={`new-hm-${category}`} className="text-sm flex items-center gap-1">
                                  <Gauge className="h-3 w-3 text-blue-600" /> HM
                                </Label>
                              </div>
                              <div className="flex items-center gap-2">
                                <Switch id={`new-km-${category}`} checked={newEquipmentUsesKm} onCheckedChange={setNewEquipmentUsesKm} />
                                <Label htmlFor={`new-km-${category}`} className="text-sm flex items-center gap-1">
                                  <Route className="h-3 w-3 text-green-600" /> KM
                                </Label>
                              </div>
                              <div className="flex items-center gap-2">
                                <Switch id={`new-fuel-${category}`} checked={newEquipmentUsesFuel} onCheckedChange={setNewEquipmentUsesFuel} />
                                <Label htmlFor={`new-fuel-${category}`} className="text-sm flex items-center gap-1">
                                  <Fuel className="h-3 w-3 text-amber-600" /> BBM
                                </Label>
                              </div>
                              <div className="flex-1" />
                              <Button size="sm" className="h-8" onClick={handleAddEquipment} disabled={!newEquipmentName.trim() || createTemplate.isPending}>
                                <Check className="h-4 w-4 mr-1" /> Tambah
                              </Button>
                              <Button size="sm" variant="ghost" className="h-8" onClick={resetAddForm}>
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        )}
                        
                        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleDragEnd(e, category)}>
                          <SortableContext items={items.map(t => t.id)} strategy={verticalListSortingStrategy}>
                            <div className="grid grid-cols-1 gap-2">
                              {items.map((template) => (
                                <SortableTemplateItem
                                  key={template.id}
                                  template={template}
                                  isSelected={selectedIds.has(template.id)}
                                  alreadyAdded={isAlreadyAdded(template.equipment_name)}
                                  onToggle={() => !isAlreadyAdded(template.equipment_name) && toggleSelection(template.id)}
                                  onEdit={() => setEditingTemplate(template)}
                                  onDelete={() => setDeleteConfirmId(template.id)}
                                />
                              ))}
                            </div>
                          </SortableContext>
                        </DndContext>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Tabel 2 - BBM Lainnya */}
              {fuelOnlyCategories.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 py-2 border-b sticky top-0 bg-background z-10">
                    <span className="font-medium text-sm text-foreground">Tabel 2 - BBM Lainnya</span>
                    <Badge variant="secondary">{fuelOnlyTemplates.length} alat</Badge>
                  </div>
                  {fuelOnlyCategories.map((category) => {
                    const items = (filteredGroups[category] || []).filter(t => {
                      const categorySetting = categorySettings.find(cs => cs.category_name === t.category);
                      return !(categorySetting?.is_production ?? (t.uses_hm !== false || t.uses_km === true));
                    });
                    if (items.length === 0) return null;
                    
                    const Icon = CATEGORY_ICONS[category] || Package;
                    const colorClass = CATEGORY_COLORS[category] || "bg-muted text-muted-foreground";
                    
                    return (
                      <div 
                        key={`fuel-${category}`} 
                        ref={(el) => { categoryRefs.current[category] = el; }}
                      >
                        <div className="flex items-center gap-2 mb-3">
                          <Badge variant="outline" className={colorClass}>
                            <Icon className="h-3 w-3 mr-1" />
                            {category}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            ({items.length} alat)
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0 ml-auto"
                            onClick={() => {
                              setAddingToCategory(category);
                              setNewEquipmentUsesHm(false);
                              setNewEquipmentUsesKm(false);
                              setNewEquipmentUsesFuel(true);
                            }}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>

                        {/* Add New Equipment Form */}
                        {addingToCategory === category && (
                          <div className="mb-3 p-3 bg-muted/50 rounded-lg border border-dashed space-y-3">
                            <div className="flex items-center gap-2">
                              <Input
                                placeholder="Nama alat"
                                value={newEquipmentName}
                                onChange={(e) => setNewEquipmentName(e.target.value)}
                                className="flex-1 h-9"
                                autoFocus
                              />
                              <Input
                                placeholder="Kode"
                                value={newEquipmentCode}
                                onChange={(e) => setNewEquipmentCode(e.target.value)}
                                className="w-24 h-9"
                              />
                            </div>
                            <div className="flex items-center gap-4 flex-wrap">
                              <div className="flex items-center gap-2">
                                <Switch id={`new-hm-fuel-${category}`} checked={newEquipmentUsesHm} onCheckedChange={setNewEquipmentUsesHm} />
                                <Label htmlFor={`new-hm-fuel-${category}`} className="text-sm flex items-center gap-1">
                                  <Gauge className="h-3 w-3 text-blue-600" /> HM
                                </Label>
                              </div>
                              <div className="flex items-center gap-2">
                                <Switch id={`new-km-fuel-${category}`} checked={newEquipmentUsesKm} onCheckedChange={setNewEquipmentUsesKm} />
                                <Label htmlFor={`new-km-fuel-${category}`} className="text-sm flex items-center gap-1">
                                  <Route className="h-3 w-3 text-green-600" /> KM
                                </Label>
                              </div>
                              <div className="flex items-center gap-2">
                                <Switch id={`new-fuel-fuel-${category}`} checked={newEquipmentUsesFuel} onCheckedChange={setNewEquipmentUsesFuel} />
                                <Label htmlFor={`new-fuel-fuel-${category}`} className="text-sm flex items-center gap-1">
                                  <Fuel className="h-3 w-3 text-amber-600" /> BBM
                                </Label>
                              </div>
                              <div className="flex-1" />
                              <Button size="sm" className="h-8" onClick={handleAddEquipment} disabled={!newEquipmentName.trim() || createTemplate.isPending}>
                                <Check className="h-4 w-4 mr-1" /> Tambah
                              </Button>
                              <Button size="sm" variant="ghost" className="h-8" onClick={resetAddForm}>
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        )}
                        
                        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleDragEnd(e, category)}>
                          <SortableContext items={items.map(t => t.id)} strategy={verticalListSortingStrategy}>
                            <div className="grid grid-cols-1 gap-2">
                              {items.map((template) => (
                                <SortableTemplateItem
                                  key={template.id}
                                  template={template}
                                  isSelected={selectedIds.has(template.id)}
                                  alreadyAdded={isAlreadyAdded(template.equipment_name)}
                                  onToggle={() => !isAlreadyAdded(template.equipment_name) && toggleSelection(template.id)}
                                  onEdit={() => setEditingTemplate(template)}
                                  onDelete={() => setDeleteConfirmId(template.id)}
                                />
                              ))}
                            </div>
                          </SortableContext>
                        </DndContext>
                      </div>
                    );
                  })}
                </div>
              )}
              
              {productionCategories.length === 0 && fuelOnlyCategories.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  Tidak ada alat yang cocok dengan pencarian "{searchQuery}"
                </div>
              )}
            </div>
          </ScrollArea>

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <div className="flex-1 text-sm text-muted-foreground">
              {selectedIds.size} alat dipilih
            </div>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button onClick={handleImport} disabled={selectedIds.size === 0}>
              Import {selectedIds.size} Alat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Equipment Edit Dialog */}
      <EquipmentEditDialog
        open={!!editingTemplate}
        onOpenChange={(open) => !open && setEditingTemplate(null)}
        template={editingTemplate}
        categories={allCategories}
        onSave={handleSaveEdit}
        isPending={updateTemplate.isPending}
      />

      {/* Category Management Dialog */}
      <CategoryManageDialog
        open={categoryDialogOpen}
        onOpenChange={setCategoryDialogOpen}
        categories={allCategories}
        categoryCounts={categoryCounts}
        categoryDefaults={categoryDefaults}
        onRenameCategory={handleRenameCategory}
        onDeleteCategory={handleDeleteCategory}
        onAddCategory={handleAddCategory}
        onEditCategory={handleEditCategory}
        onReorderCategories={handleReorderCategories}
        isPending={bulkUpdateCategory.isPending || reorderCategories.isPending}
      />

      {/* Category Edit Dialog */}
      {editingCategory && (
        <CategoryEditDialog
          open={!!editingCategory}
          onOpenChange={(open) => !open && setEditingCategory(null)}
          categoryName={editingCategory}
          templates={groupedTemplates[editingCategory] || []}
          currentDefaults={categoryDefaults[editingCategory] || { uses_hm: true, uses_km: false, uses_fuel: true, is_production: true, uses_operator: true }}
          onSave={handleSaveCategoryEdit}
          isPending={updateTemplate.isPending}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteConfirmId} onOpenChange={() => setDeleteConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Template?</AlertDialogTitle>
            <AlertDialogDescription>
              Template alat ini akan dihapus permanen dari database. Tindakan ini tidak bisa dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
