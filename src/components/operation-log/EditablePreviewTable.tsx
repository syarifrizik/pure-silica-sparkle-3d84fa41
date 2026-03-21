import { useState, useCallback } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Check, X, Trash2, Pencil, Save, RotateCcw } from "lucide-react";
import type { ParsedProductionRow, ParsedEquipmentRow } from "./BulkUploadDialog";
import { WEATHER_OPTIONS, STATUS_OPTIONS, SHIFT_OPTIONS } from "@/types/operationLog";

interface EditablePreviewTableProps {
  production: ParsedProductionRow[];
  equipment: ParsedEquipmentRow[];
  onProductionUpdate: (index: number, row: ParsedProductionRow) => void;
  onEquipmentUpdate: (index: number, row: ParsedEquipmentRow) => void;
  onProductionDelete: (index: number) => void;
  onEquipmentDelete: (index: number) => void;
}

export function EditablePreviewTable({
  production,
  equipment,
  onProductionUpdate,
  onEquipmentUpdate,
  onProductionDelete,
  onEquipmentDelete,
}: EditablePreviewTableProps) {
  const [editingProd, setEditingProd] = useState<number | null>(null);
  const [editingEquip, setEditingEquip] = useState<number | null>(null);
  const [editProdData, setEditProdData] = useState<ParsedProductionRow | null>(null);
  const [editEquipData, setEditEquipData] = useState<ParsedEquipmentRow | null>(null);

  const startEditProd = useCallback((index: number) => {
    setEditingProd(index);
    setEditProdData({ ...production[index] });
  }, [production]);

  const startEditEquip = useCallback((index: number) => {
    setEditingEquip(index);
    setEditEquipData({ ...equipment[index] });
  }, [equipment]);

  const saveProdEdit = useCallback(() => {
    if (editingProd !== null && editProdData) {
      // Re-validate
      const errors: string[] = [];
      if (!editProdData.date) errors.push("Tanggal tidak valid");
      if (!editProdData.shift) errors.push("Shift tidak valid");
      
      const updatedRow: ParsedProductionRow = {
        ...editProdData,
        errors,
        isValid: errors.length === 0 && !!editProdData.date && !!editProdData.shift,
      };
      onProductionUpdate(editingProd, updatedRow);
      setEditingProd(null);
      setEditProdData(null);
    }
  }, [editingProd, editProdData, onProductionUpdate]);

  const saveEquipEdit = useCallback(() => {
    if (editingEquip !== null && editEquipData) {
      // Re-validate
      const errors: string[] = [];
      if (!editEquipData.date) errors.push("Tanggal tidak valid");
      if (!editEquipData.shift) errors.push("Shift tidak valid");
      if (!editEquipData.equipmentName) errors.push("Nama alat wajib");
      
      const updatedRow: ParsedEquipmentRow = {
        ...editEquipData,
        errors,
        isValid: errors.length === 0 && !!editEquipData.date && !!editEquipData.shift && !!editEquipData.equipmentName,
      };
      onEquipmentUpdate(editingEquip, updatedRow);
      setEditingEquip(null);
      setEditEquipData(null);
    }
  }, [editingEquip, editEquipData, onEquipmentUpdate]);

  const cancelEdit = useCallback(() => {
    setEditingProd(null);
    setEditingEquip(null);
    setEditProdData(null);
    setEditEquipData(null);
  }, []);

  const validProdCount = production.filter(r => r.isValid).length;
  const validEquipCount = equipment.filter(r => r.isValid).length;
  const invalidProdCount = production.filter(r => !r.isValid).length;
  const invalidEquipCount = equipment.filter(r => !r.isValid).length;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="flex items-center gap-4">
        <Badge variant="default" className="gap-1">
          <Check className="h-3 w-3" />
          {validProdCount + validEquipCount} data valid
        </Badge>
        {(invalidProdCount + invalidEquipCount) > 0 && (
          <Badge variant="destructive" className="gap-1">
            <X className="h-3 w-3" />
            {invalidProdCount + invalidEquipCount} error
          </Badge>
        )}
        <span className="text-sm text-muted-foreground">
          Produksi: {production.length} baris | Alat: {equipment.length} baris
        </span>
      </div>

      <ScrollArea className="border rounded-lg max-h-[450px]">
        <div className="p-3 space-y-6">
          {/* Production Table */}
          {production.length > 0 && (
            <div>
              <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                Data Produksi
                {invalidProdCount > 0 && (
                  <Badge variant="outline" className="text-destructive text-[10px]">
                    {invalidProdCount} perlu diperbaiki
                  </Badge>
                )}
              </h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[50px]"></TableHead>
                    <TableHead className="w-[100px]">Tanggal</TableHead>
                    <TableHead className="w-[80px]">Shift</TableHead>
                    <TableHead>Lokasi</TableHead>
                    <TableHead className="text-right w-[80px]">Mining</TableHead>
                    <TableHead className="text-right w-[80px]">Washing</TableHead>
                    <TableHead className="text-right w-[80px]">Barging</TableHead>
                    <TableHead className="w-[90px]">Cuaca</TableHead>
                    <TableHead className="w-[100px]">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {production.map((row, idx) => (
                    <TableRow 
                      key={idx} 
                      className={!row.isValid ? "bg-destructive/5" : ""}
                    >
                      <TableCell className="py-1">
                        {row.isValid ? (
                          <Check className="h-4 w-4 text-green-600" />
                        ) : (
                          <X className="h-4 w-4 text-destructive" />
                        )}
                      </TableCell>
                      {editingProd === idx && editProdData ? (
                        <>
                          <TableCell className="py-1">
                            <Input
                              value={editProdData.date}
                              onChange={(e) => setEditProdData({ ...editProdData, date: e.target.value })}
                              className="h-7 text-xs w-full"
                              placeholder="YYYY-MM-DD"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Select 
                              value={editProdData.shift} 
                              onValueChange={(v) => setEditProdData({ ...editProdData, shift: v })}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {SHIFT_OPTIONS.map(opt => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              value={editProdData.pitLocation}
                              onChange={(e) => setEditProdData({ ...editProdData, pitLocation: e.target.value })}
                              className="h-7 text-xs"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              type="number"
                              value={editProdData.mining}
                              onChange={(e) => setEditProdData({ ...editProdData, mining: parseFloat(e.target.value) || 0 })}
                              className="h-7 text-xs text-right"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              type="number"
                              value={editProdData.washing}
                              onChange={(e) => setEditProdData({ ...editProdData, washing: parseFloat(e.target.value) || 0 })}
                              className="h-7 text-xs text-right"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              type="number"
                              value={editProdData.barging}
                              onChange={(e) => setEditProdData({ ...editProdData, barging: parseFloat(e.target.value) || 0 })}
                              className="h-7 text-xs text-right"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Select 
                              value={editProdData.weather || "_none"} 
                              onValueChange={(v) => setEditProdData({ ...editProdData, weather: v === "_none" ? "" : v })}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue placeholder="-" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="_none">-</SelectItem>
                                {WEATHER_OPTIONS.map(opt => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="py-1">
                            <div className="flex gap-1">
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={saveProdEdit}>
                                <Save className="h-3 w-3" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={cancelEdit}>
                                <RotateCcw className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell className="py-1 font-mono text-xs">{row.date || "-"}</TableCell>
                          <TableCell className="py-1 text-xs">{row.shift || "-"}</TableCell>
                          <TableCell className="py-1 text-xs">{row.pitLocation || "-"}</TableCell>
                          <TableCell className="py-1 text-xs text-right">{row.mining.toLocaleString()}</TableCell>
                          <TableCell className="py-1 text-xs text-right">{row.washing.toLocaleString()}</TableCell>
                          <TableCell className="py-1 text-xs text-right">{row.barging.toLocaleString()}</TableCell>
                          <TableCell className="py-1 text-xs">{row.weather || "-"}</TableCell>
                          <TableCell className="py-1">
                            <div className="flex gap-1">
                              <Button 
                                size="icon" 
                                variant="ghost" 
                                className="h-7 w-7" 
                                onClick={() => startEditProd(idx)}
                                title="Edit baris ini"
                              >
                                <Pencil className="h-3 w-3" />
                              </Button>
                              <Button 
                                size="icon" 
                                variant="ghost" 
                                className="h-7 w-7 text-destructive hover:text-destructive" 
                                onClick={() => onProductionDelete(idx)}
                                title="Hapus baris ini"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Equipment Table */}
          {equipment.length > 0 && (
            <div>
              <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                Data Alat
                {invalidEquipCount > 0 && (
                  <Badge variant="outline" className="text-destructive text-[10px]">
                    {invalidEquipCount} perlu diperbaiki
                  </Badge>
                )}
              </h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[50px]"></TableHead>
                    <TableHead className="w-[100px]">Tanggal</TableHead>
                    <TableHead className="w-[80px]">Shift</TableHead>
                    <TableHead>Nama Alat</TableHead>
                    <TableHead className="text-right w-[80px]">HM Awal</TableHead>
                    <TableHead className="text-right w-[80px]">HM Akhir</TableHead>
                    <TableHead className="text-right w-[80px]">BBM Terisi</TableHead>
                    <TableHead className="w-[90px]">Status</TableHead>
                    <TableHead className="w-[100px]">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {equipment.map((row, idx) => (
                    <TableRow 
                      key={idx} 
                      className={!row.isValid ? "bg-destructive/5" : ""}
                    >
                      <TableCell className="py-1">
                        {row.isValid ? (
                          <Check className="h-4 w-4 text-green-600" />
                        ) : (
                          <X className="h-4 w-4 text-destructive" />
                        )}
                      </TableCell>
                      {editingEquip === idx && editEquipData ? (
                        <>
                          <TableCell className="py-1">
                            <Input
                              value={editEquipData.date}
                              onChange={(e) => setEditEquipData({ ...editEquipData, date: e.target.value })}
                              className="h-7 text-xs w-full"
                              placeholder="YYYY-MM-DD"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Select 
                              value={editEquipData.shift} 
                              onValueChange={(v) => setEditEquipData({ ...editEquipData, shift: v })}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {SHIFT_OPTIONS.map(opt => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              value={editEquipData.equipmentName}
                              onChange={(e) => setEditEquipData({ ...editEquipData, equipmentName: e.target.value })}
                              className="h-7 text-xs"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              type="number"
                              value={editEquipData.hmStart}
                              onChange={(e) => setEditEquipData({ ...editEquipData, hmStart: parseFloat(e.target.value) || 0 })}
                              className="h-7 text-xs text-right"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              type="number"
                              value={editEquipData.hmEnd}
                              onChange={(e) => setEditEquipData({ ...editEquipData, hmEnd: parseFloat(e.target.value) || 0 })}
                              className="h-7 text-xs text-right"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              type="number"
                              value={editEquipData.fuelUsed}
                              onChange={(e) => setEditEquipData({ ...editEquipData, fuelUsed: parseFloat(e.target.value) || 0 })}
                              className="h-7 text-xs text-right"
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Select 
                              value={editEquipData.status} 
                              onValueChange={(v) => setEditEquipData({ ...editEquipData, status: v })}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {STATUS_OPTIONS.map(opt => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="py-1">
                            <div className="flex gap-1">
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={saveEquipEdit}>
                                <Save className="h-3 w-3" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={cancelEdit}>
                                <RotateCcw className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell className="py-1 font-mono text-xs">{row.date || "-"}</TableCell>
                          <TableCell className="py-1 text-xs">{row.shift || "-"}</TableCell>
                          <TableCell className="py-1 text-xs">{row.equipmentName || "-"}</TableCell>
                          <TableCell className="py-1 text-xs text-right">{row.hmStart}</TableCell>
                          <TableCell className="py-1 text-xs text-right">{row.hmEnd}</TableCell>
                          <TableCell className="py-1 text-xs text-right">{row.fuelUsed} L</TableCell>
                          <TableCell className="py-1 text-xs">{row.status}</TableCell>
                          <TableCell className="py-1">
                            <div className="flex gap-1">
                              <Button 
                                size="icon" 
                                variant="ghost" 
                                className="h-7 w-7" 
                                onClick={() => startEditEquip(idx)}
                                title="Edit baris ini"
                              >
                                <Pencil className="h-3 w-3" />
                              </Button>
                              <Button 
                                size="icon" 
                                variant="ghost" 
                                className="h-7 w-7 text-destructive hover:text-destructive" 
                                onClick={() => onEquipmentDelete(idx)}
                                title="Hapus baris ini"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
