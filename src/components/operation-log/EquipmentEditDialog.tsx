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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pencil, Gauge, Route, Fuel } from "lucide-react";
import { EquipmentTemplate } from "@/types/operationLog";

interface EquipmentEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: EquipmentTemplate | null;
  categories: string[];
  onSave: (id: string, updates: Partial<EquipmentTemplate>) => void;
  isPending?: boolean;
}

export function EquipmentEditDialog({
  open,
  onOpenChange,
  template,
  categories,
  onSave,
  isPending,
}: EquipmentEditDialogProps) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [vendor, setVendor] = useState("");
  const [category, setCategory] = useState("");
  const [usesHm, setUsesHm] = useState(true);
  const [usesKm, setUsesKm] = useState(false);
  const [usesFuel, setUsesFuel] = useState(true);

  useEffect(() => {
    if (template) {
      setName(template.equipment_name);
      setCode(template.equipment_code || "");
      setVendor(template.vendor || "");
      setCategory(template.category || "");
      setUsesHm(template.uses_hm !== false);
      setUsesKm(template.uses_km || false);
      setUsesFuel(template.uses_fuel !== false);
    }
  }, [template]);

  const handleSave = () => {
    if (!template || !name.trim()) return;
    
    onSave(template.id, {
      equipment_name: name.trim(),
      equipment_code: code.trim() || null,
      vendor: vendor.trim() || null,
      category: category || null,
      uses_hm: usesHm,
      uses_km: usesKm,
      uses_fuel: usesFuel,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5" />
            Edit Template Alat
          </DialogTitle>
          <DialogDescription>
            Ubah informasi dan pengaturan tracking untuk alat ini.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Name & Code */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-2">
              <Label htmlFor="equipment-name">Nama Alat</Label>
              <Input
                id="equipment-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: SHACMAN F3000"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="equipment-code">Kode</Label>
              <Input
                id="equipment-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="DT 01"
              />
            </div>
          </div>

          {/* Vendor */}
          <div className="space-y-2">
            <Label htmlFor="vendor">Vendor</Label>
            <Input
              id="vendor"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="Nama vendor (opsional)"
            />
          </div>

          {/* Category */}
          <div className="space-y-2">
            <Label htmlFor="category">Kategori</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih kategori" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Toggle Switches */}
          <div className="space-y-3 pt-2">
            <Label className="text-sm font-medium">Pengaturan Tracking</Label>
            
            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-blue-600" />
                <div>
                  <span className="font-medium text-sm">Hour Meter (HM)</span>
                  <p className="text-xs text-muted-foreground">Tracking jam operasional</p>
                </div>
              </div>
              <Switch checked={usesHm} onCheckedChange={setUsesHm} />
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div className="flex items-center gap-2">
                <Route className="h-4 w-4 text-green-600" />
                <div>
                  <span className="font-medium text-sm">Kilometer (KM)</span>
                  <p className="text-xs text-muted-foreground">Tracking jarak tempuh</p>
                </div>
              </div>
              <Switch checked={usesKm} onCheckedChange={setUsesKm} />
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div className="flex items-center gap-2">
                <Fuel className="h-4 w-4 text-amber-600" />
                <div>
                  <span className="font-medium text-sm">BBM (Fuel)</span>
                  <p className="text-xs text-muted-foreground">Tracking konsumsi bahan bakar</p>
                </div>
              </div>
              <Switch checked={usesFuel} onCheckedChange={setUsesFuel} />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={handleSave} disabled={!name.trim() || isPending}>
            Simpan Perubahan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
