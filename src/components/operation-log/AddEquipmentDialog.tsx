import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Gauge, Route, Fuel, Plus, User } from "lucide-react";
import type { EquipmentSubmission } from "@/types/shareableLink";

interface AddEquipmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (equipment: EquipmentSubmission) => void;
}

export function AddEquipmentDialog({ open, onOpenChange, onAdd }: AddEquipmentDialogProps) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [usesHM, setUsesHM] = useState(false);
  const [usesKM, setUsesKM] = useState(false);
  const [usesFuel, setUsesFuel] = useState(true);
  const [usesOperator, setUsesOperator] = useState(true);

  const handleAdd = () => {
    if (!name.trim()) return;
    onAdd({
      equipment_name: name.trim(),
      equipment_code: code.trim() || undefined,
      operator_name: '',
      hm_start: undefined,
      hm_end: undefined,
      km_start: undefined,
      km_end: undefined,
      fuel_used: undefined,
      status: 'standby',
      notes: '',
      uses_hm: usesHM,
      uses_km: usesKM,
      uses_fuel: usesFuel,
      uses_operator: usesOperator,
    } as any);
    // Reset form
    setName("");
    setCode("");
    setUsesHM(false);
    setUsesKM(false);
    setUsesFuel(true);
    setUsesOperator(true);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" />
            Tambah Alat Pendukung
          </DialogTitle>
          <DialogDescription>
            Isi nama alat dan pilih tracking yang diinginkan
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="eq-name">Nama Alat <span className="text-destructive">*</span></Label>
            <Input
              id="eq-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Genset, Pompa Air, dll"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="eq-code">Kode Unit</Label>
            <Input
              id="eq-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Opsional (contoh: GS-01)"
            />
          </div>

          <div className="space-y-3">
            <Label>Tracking</Label>
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Gauge className="h-4 w-4 text-amber-600" />
                  <span className="text-sm">Hour Meter (HM)</span>
                </div>
                <Switch checked={usesHM} onCheckedChange={setUsesHM} />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Route className="h-4 w-4 text-blue-600" />
                  <span className="text-sm">Kilometer (KM)</span>
                </div>
                <Switch checked={usesKM} onCheckedChange={setUsesKM} />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Fuel className="h-4 w-4 text-green-600" />
                  <span className="text-sm">BBM</span>
                </div>
                <Switch checked={usesFuel} onCheckedChange={setUsesFuel} />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-purple-600" />
                  <span className="text-sm">Operator</span>
                </div>
                <Switch checked={usesOperator} onCheckedChange={setUsesOperator} />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={handleAdd} disabled={!name.trim()}>
            <Plus className="h-4 w-4 mr-1" />
            Tambah
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
