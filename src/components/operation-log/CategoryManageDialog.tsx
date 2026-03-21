import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { 
  FolderPlus, Pencil, Trash2, Check, X, AlertCircle, 
  Truck, Wrench, Car, Package, Gauge, Route, Fuel, Settings2,
  GripVertical
} from "lucide-react";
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
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

export interface CategoryDefaults {
  uses_hm: boolean;
  uses_km: boolean;
  uses_fuel: boolean;
  is_production: boolean; // true = Tabel 1 (Produksi), false = Tabel 2 (BBM Lainnya)
  uses_operator: boolean;
}

interface CategoryManageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: string[];
  categoryCounts: Record<string, number>;
  categoryDefaults: Record<string, CategoryDefaults>;
  onRenameCategory: (oldName: string, newName: string) => void;
  onDeleteCategory: (category: string) => void;
  onAddCategory: (name: string, defaults: CategoryDefaults, firstEquipment?: { name: string; code: string }) => void;
  onEditCategory: (category: string) => void;
  onReorderCategories?: (orderedCategories: string[]) => void;
  isPending?: boolean;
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

interface SortableCategoryItemProps {
  category: string;
  count: number;
  onEditClick: () => void;
  onDeleteClick: () => void;
  isPending?: boolean;
  isProduction?: boolean; // true = Tabel 1, false = Tabel 2
}

function SortableCategoryItem({
  category,
  count,
  onEditClick,
  onDeleteClick,
  isProduction = true,
}: SortableCategoryItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: category });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const Icon = CATEGORY_ICONS[category] || Package;
  const colorClass = CATEGORY_COLORS[category] || "bg-muted text-muted-foreground";

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-2 p-3 rounded-lg border bg-card"
    >
      {/* Drag Handle */}
      <div
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing p-1 -m-1 hover:bg-muted rounded"
      >
        <GripVertical className="h-4 w-4 text-muted-foreground" />
      </div>

      <div className="flex items-center gap-1.5 flex-1">
        <Badge variant="outline" className={colorClass}>
          <Icon className="h-3 w-3 mr-1" />
          {category}
        </Badge>
        <Badge 
          variant="secondary" 
          className={cn(
            "text-[10px] px-1.5 py-0",
            isProduction 
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" 
              : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
          )}
        >
          {isProduction ? "Produksi" : "BBM"}
        </Badge>
        <span className="text-xs text-muted-foreground ml-auto">
          {count} alat
        </span>
      </div>
      <Button
        size="sm"
        variant="ghost"
        className="h-7 w-7 p-0 relative z-10"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onEditClick();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        title="Edit kategori"
      >
        <Pencil className="h-3 w-3" />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-7 w-7 p-0 text-destructive hover:text-destructive relative z-10"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onDeleteClick();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        title="Hapus kategori"
      >
        <Trash2 className="h-3 w-3" />
      </Button>
    </div>
  );
}

export function CategoryManageDialog({
  open,
  onOpenChange,
  categories,
  categoryCounts,
  categoryDefaults,
  onRenameCategory,
  onDeleteCategory,
  onAddCategory,
  onEditCategory,
  onReorderCategories,
  isPending,
}: CategoryManageDialogProps) {
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [orderedCategories, setOrderedCategories] = useState<string[]>(categories);
  
  // New category form state
  const [isAdding, setIsAdding] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newUsesHm, setNewUsesHm] = useState(true);
  const [newUsesKm, setNewUsesKm] = useState(false);
  const [newUsesFuel, setNewUsesFuel] = useState(true);
  const [newIsProduction, setNewIsProduction] = useState(true); // Default Tabel 1 (Produksi)
  const [newFirstEquipmentName, setNewFirstEquipmentName] = useState("");
  const [newFirstEquipmentCode, setNewFirstEquipmentCode] = useState("");

  // Sync orderedCategories when categories prop changes
  useEffect(() => {
    setOrderedCategories(categories);
  }, [categories]);

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = orderedCategories.indexOf(String(active.id));
      const newIndex = orderedCategories.indexOf(String(over.id));
      
      const newOrder = arrayMove(orderedCategories, oldIndex, newIndex);
      setOrderedCategories(newOrder);
      
      // Notify parent about reorder
      onReorderCategories?.(newOrder);
    }
  };

  const startEdit = (category: string) => {
    setEditingCategory(category);
    setEditValue(category);
  };

  const saveEdit = () => {
    if (editingCategory && editValue.trim() && editValue !== editingCategory) {
      onRenameCategory(editingCategory, editValue.trim());
    }
    setEditingCategory(null);
    setEditValue("");
  };

  const cancelEdit = () => {
    setEditingCategory(null);
    setEditValue("");
  };

  const resetAddForm = () => {
    setIsAdding(false);
    setNewCategoryName("");
    setNewUsesHm(true);
    setNewUsesKm(false);
    setNewUsesFuel(true);
    setNewIsProduction(true);
    setNewFirstEquipmentName("");
    setNewFirstEquipmentCode("");
  };

  const handleAddCategory = () => {
    if (newCategoryName.trim() && newFirstEquipmentName.trim()) {
      onAddCategory(
        newCategoryName.trim(),
        { uses_hm: newUsesHm, uses_km: newUsesKm, uses_fuel: newUsesFuel, is_production: newIsProduction, uses_operator: true },
        { name: newFirstEquipmentName.trim(), code: newFirstEquipmentCode.trim() }
      );
      resetAddForm();
    }
  };

  const handleDeleteConfirm = () => {
    if (deleteConfirm) {
      onDeleteCategory(deleteConfirm);
      setDeleteConfirm(null);
    }
  };

  // Use orderedCategories for display, fallback to categories prop
  const displayCategories = orderedCategories.length > 0 ? orderedCategories : categories;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderPlus className="h-5 w-5" />
              Kelola Kategori
            </DialogTitle>
            <DialogDescription>
              Tambah, edit, atau hapus kategori untuk template alat. 
              <span className="block mt-1 text-xs">Drag & drop untuk mengubah urutan tampilan di PDF/Export.</span>
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[400px]">
            <div className="space-y-2 pr-3">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={displayCategories}
                  strategy={verticalListSortingStrategy}
                >
                  {displayCategories.map((category) => (
                    <SortableCategoryItem
                      key={category}
                      category={category}
                      count={categoryCounts?.[category] || 0}
                      onEditClick={() => onEditCategory(category)}
                      onDeleteClick={() => setDeleteConfirm(category)}
                      isPending={isPending}
                      isProduction={categoryDefaults?.[category]?.is_production ?? true}
                    />
                  ))}
                </SortableContext>
              </DndContext>

              {/* Add New Category Form */}
              {isAdding ? (
                <div className="p-4 rounded-lg border border-dashed bg-muted/30 space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="new-category-name">Nama Kategori Baru</Label>
                    <Input
                      id="new-category-name"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Contoh: Motor, Genset, dll"
                      autoFocus
                    />
                  </div>

                  {/* Default Toggles for New Category */}
                  <div className="space-y-2">
                    <Label className="text-sm font-medium flex items-center gap-1">
                      <Settings2 className="h-3 w-3" />
                      Default Tracking untuk Alat di Kategori Ini
                    </Label>
                    <div className="flex items-center gap-4 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Switch
                          id="new-cat-hm"
                          checked={newUsesHm}
                          onCheckedChange={setNewUsesHm}
                        />
                        <Label htmlFor="new-cat-hm" className="text-sm flex items-center gap-1 cursor-pointer">
                          <Gauge className="h-3 w-3 text-blue-600" />
                          HM
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          id="new-cat-km"
                          checked={newUsesKm}
                          onCheckedChange={setNewUsesKm}
                        />
                        <Label htmlFor="new-cat-km" className="text-sm flex items-center gap-1 cursor-pointer">
                          <Route className="h-3 w-3 text-green-600" />
                          KM
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          id="new-cat-fuel"
                          checked={newUsesFuel}
                          onCheckedChange={setNewUsesFuel}
                        />
                        <Label htmlFor="new-cat-fuel" className="text-sm flex items-center gap-1 cursor-pointer">
                          <Fuel className="h-3 w-3 text-amber-600" />
                          BBM
                        </Label>
                      </div>
                    </div>
                  </div>

                  {/* Pilih Tabel (Produksi vs BBM Lainnya) */}
                  <div className="space-y-2 pt-2 border-t">
                    <Label className="text-sm font-medium">Masuk Tabel</Label>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          id="new-cat-prod"
                          name="table-type"
                          checked={newIsProduction}
                          onChange={() => setNewIsProduction(true)}
                          className="h-4 w-4"
                        />
                        <Label htmlFor="new-cat-prod" className="text-sm cursor-pointer">
                          Tabel 1 - Alat Produksi (HM/KM)
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          id="new-cat-fuel-only"
                          name="table-type"
                          checked={!newIsProduction}
                          onChange={() => setNewIsProduction(false)}
                          className="h-4 w-4"
                        />
                        <Label htmlFor="new-cat-fuel-only" className="text-sm cursor-pointer">
                          Tabel 2 - BBM Lainnya
                        </Label>
                      </div>
                    </div>
                  </div>

                  {/* First Equipment */}
                  <div className="space-y-2 pt-2 border-t">
                    <Label className="text-sm font-medium">Alat Pertama (Wajib)</Label>
                    <p className="text-xs text-muted-foreground">
                      Kategori baru membutuhkan minimal 1 alat
                    </p>
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="Nama alat"
                        value={newFirstEquipmentName}
                        onChange={(e) => setNewFirstEquipmentName(e.target.value)}
                        className="flex-1"
                      />
                      <Input
                        placeholder="Kode"
                        value={newFirstEquipmentCode}
                        onChange={(e) => setNewFirstEquipmentCode(e.target.value)}
                        className="w-24"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <Button
                      onClick={handleAddCategory}
                      disabled={!newCategoryName.trim() || !newFirstEquipmentName.trim() || isPending}
                      className="flex-1"
                    >
                      <Check className="h-4 w-4 mr-1" />
                      Tambah Kategori
                    </Button>
                    <Button
                      variant="outline"
                      onClick={resetAddForm}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  variant="outline"
                  className="w-full border-dashed"
                  onClick={() => setIsAdding(true)}
                >
                  <FolderPlus className="h-4 w-4 mr-2" />
                  Tambah Kategori Baru
                </Button>
              )}
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive" />
              Hapus Kategori?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteConfirm && (categoryCounts?.[deleteConfirm] || 0) > 0
                ? `Kategori "${deleteConfirm}" memiliki ${categoryCounts[deleteConfirm!]} alat. Semua alat dalam kategori ini akan dihapus. Tindakan ini tidak bisa dibatalkan.`
                : `Kategori "${deleteConfirm}" akan dihapus. Tindakan ini tidak bisa dibatalkan.`
              }
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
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
