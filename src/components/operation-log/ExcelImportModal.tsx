import { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EquipmentLogInput } from "@/types/operationLog";
import { parseIndonesianNumber } from "@/lib/indonesianNumber";
import { cn } from "@/lib/utils";
import { Check, X, AlertTriangle, FileSpreadsheet } from "lucide-react";

interface ExcelImportModalProps {
  open: boolean;
  onClose: () => void;
  equipments: EquipmentLogInput[];
  onApply: (updatedEquipments: EquipmentLogInput[]) => void;
}

interface ParsedRow {
  no?: string;
  nama_alat: string;
  kode: string;
  operator: string;
  hm_awal: string;
  hm_akhir: string;
  total_jam?: string;
  km_awal?: string;
  km_akhir?: string;
  total_km?: string;
  bbm: string;
  status?: string;
  matchedIndex: number | null;
  matchConfidence: "exact" | "partial" | "none";
}

// Column mapping - flexible untuk berbagai format Excel
const COLUMN_MAPPING: Record<string, keyof ParsedRow> = {
  "no": "no",
  "nama alat": "nama_alat",
  "nama": "nama_alat",
  "alat": "nama_alat",
  "equipment": "nama_alat",
  "kode": "kode",
  "code": "kode",
  "kode alat": "kode",
  "operator": "operator",
  "nama operator": "operator",
  "hm awal": "hm_awal",
  "hm start": "hm_awal",
  "hm mulai": "hm_awal",
  "hm akhir": "hm_akhir",
  "hm end": "hm_akhir",
  "hm selesai": "hm_akhir",
  "total jam": "total_jam",
  "jam": "total_jam",
  "km awal": "km_awal",
  "km start": "km_awal",
  "km akhir": "km_akhir",
  "km end": "km_akhir",
  "total km": "total_km",
  "bbm": "bbm",
  "bbm terisi": "bbm",
  "fuel": "bbm",
  "solar": "bbm",
  "status": "status",
};

// Default column order jika tidak ada header
const DEFAULT_COLUMNS = ["no", "nama_alat", "kode", "operator", "hm_awal", "hm_akhir", "total_jam", "km_awal", "km_akhir", "total_km", "bbm", "status"];

export function ExcelImportModal({ open, onClose, equipments, onApply }: ExcelImportModalProps) {
  const [rawText, setRawText] = useState("");
  const [includesHeader, setIncludesHeader] = useState(true);

  // Parse Excel text (tab-separated)
  const parsedData = useMemo((): ParsedRow[] => {
    if (!rawText.trim()) return [];

    const lines = rawText.split("\n").filter((line) => line.trim());
    if (lines.length === 0) return [];

    // Detect columns from first line or use defaults
    let columnOrder: string[] = DEFAULT_COLUMNS;
    let dataStartIndex = 0;

    if (includesHeader && lines.length > 0) {
      const headerCells = lines[0].split("\t").map((h) => h.trim().toLowerCase());
      
      // Check if first line looks like a header
      const hasHeaderWords = headerCells.some((h) => 
        Object.keys(COLUMN_MAPPING).some((key) => h.includes(key))
      );
      
      if (hasHeaderWords) {
        columnOrder = headerCells.map((h) => {
          for (const [key, value] of Object.entries(COLUMN_MAPPING)) {
            if (h.includes(key)) return value;
          }
          return "unknown";
        });
        dataStartIndex = 1;
      }
    }

    // Parse data rows
    const result: ParsedRow[] = [];
    for (let i = dataStartIndex; i < lines.length; i++) {
      const cells = lines[i].split("\t").map((c) => c.trim());
      
      const row: ParsedRow = {
        nama_alat: "",
        kode: "",
        operator: "",
        hm_awal: "",
        hm_akhir: "",
        bbm: "",
        matchedIndex: null,
        matchConfidence: "none",
      };

      cells.forEach((cell, colIdx) => {
        const colName = columnOrder[colIdx] || DEFAULT_COLUMNS[colIdx];
        if (colName && colName in row) {
          (row as any)[colName] = cell;
        }
      });

      // Skip empty rows (no kode or nama)
      if (!row.kode && !row.nama_alat) return;

      // Try to match with existing equipment
      const { index, confidence } = matchEquipment(row, equipments);
      row.matchedIndex = index;
      row.matchConfidence = confidence;

      result.push(row);
    }

    return result;
  }, [rawText, includesHeader, equipments]);

  // Match parsed row with existing equipment
  function matchEquipment(
    row: ParsedRow,
    equipments: EquipmentLogInput[]
  ): { index: number | null; confidence: "exact" | "partial" | "none" } {
    const kode = (row.kode || "").toLowerCase().trim().replace(/\s+/g, " ");
    const nama = (row.nama_alat || "").toLowerCase().trim().replace(/\s+/g, " ");

    // Try exact match by code first
    for (let i = 0; i < equipments.length; i++) {
      const eqCode = (equipments[i].equipment_code || "").toLowerCase().trim().replace(/\s+/g, " ");
      if (eqCode && eqCode === kode) {
        return { index: i, confidence: "exact" };
      }
    }

    // Try exact match by name
    for (let i = 0; i < equipments.length; i++) {
      const eqName = (equipments[i].equipment_name || "").toLowerCase().trim().replace(/\s+/g, " ");
      if (eqName && eqName === nama) {
        return { index: i, confidence: "exact" };
      }
    }

    // Try partial match (contains)
    for (let i = 0; i < equipments.length; i++) {
      const eqCode = (equipments[i].equipment_code || "").toLowerCase().trim();
      const eqName = (equipments[i].equipment_name || "").toLowerCase().trim();
      
      if (
        (kode && eqCode && (eqCode.includes(kode) || kode.includes(eqCode))) ||
        (nama && eqName && (eqName.includes(nama) || nama.includes(eqName)))
      ) {
        return { index: i, confidence: "partial" };
      }
    }

    return { index: null, confidence: "none" };
  }

  // Apply parsed data to equipments
  const handleApply = () => {
    const updated = [...equipments];

    parsedData.forEach((row) => {
      if (row.matchedIndex === null) return;

      const idx = row.matchedIndex;
      const eq = { ...updated[idx] };

      // Update operator
      if (row.operator) {
        eq.operator_name = row.operator
          .split(" ")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ");
      }

      // Update HM
      if (row.hm_awal && eq.uses_hm !== false) {
        const parsed = parseIndonesianNumber(row.hm_awal);
        if (!isNaN(parsed)) eq.hm_start = parsed.toString();
      }
      if (row.hm_akhir && eq.uses_hm !== false) {
        const parsed = parseIndonesianNumber(row.hm_akhir);
        if (!isNaN(parsed)) eq.hm_end = parsed.toString();
      }

      // Update KM
      if (row.km_awal && eq.uses_km === true) {
        const parsed = parseIndonesianNumber(row.km_awal);
        if (!isNaN(parsed)) eq.km_start = parsed.toString();
      }
      if (row.km_akhir && eq.uses_km === true) {
        const parsed = parseIndonesianNumber(row.km_akhir);
        if (!isNaN(parsed)) eq.km_end = parsed.toString();
      }

      // Update BBM
      if (row.bbm && eq.uses_fuel !== false) {
        const parsed = parseIndonesianNumber(row.bbm);
        if (!isNaN(parsed)) eq.fuel_used = parsed.toString();
      }

      // Auto-calculate status
      const hasHM = eq.uses_hm !== false && (eq.hm_start || eq.hm_end);
      const hasKM = eq.uses_km === true && (eq.km_start || eq.km_end);
      const hasOperator = (eq.operator_name || "").trim().length > 0;
      
      if (hasHM || hasKM || hasOperator) {
        eq.status = "operasi";
      }

      updated[idx] = eq;
    });

    onApply(updated);
    setRawText("");
    onClose();
  };

  const matchedCount = parsedData.filter((r) => r.matchedIndex !== null).length;
  const unmatchedCount = parsedData.filter((r) => r.matchedIndex === null).length;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Import dari Excel
          </DialogTitle>
          <DialogDescription>
            Copy data dari Excel (Ctrl+C), lalu paste di bawah ini (Ctrl+V). Data akan
            di-match dengan alat berdasarkan Kode/Nama Alat.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-hidden">
          {/* Paste Area */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">Paste Data Excel:</label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={includesHeader}
                  onChange={(e) => setIncludesHeader(e.target.checked)}
                  className="rounded"
                />
                Baris pertama adalah header
              </label>
            </div>
            <Textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Paste data dari Excel di sini...

Contoh format:
No\tNama Alat\tKode\tOperator\tHM Awal\tHM Akhir\tBBM Terisi
1\tDump Truck 01\tDT 01\tAri\t1000\t1008\t50
2\tExcavator 03\tEXC 03\tBudi\t2500\t2510\t80`}
              className="min-h-[120px] font-mono text-sm"
            />
          </div>

          {/* Preview */}
          {parsedData.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-4">
                <span className="text-sm font-medium">Preview ({parsedData.length} baris):</span>
                <Badge variant="secondary" className="bg-green-50 text-green-700">
                  <Check className="h-3 w-3 mr-1" />
                  {matchedCount} matched
                </Badge>
                {unmatchedCount > 0 && (
                  <Badge variant="secondary" className="bg-amber-50 text-amber-700">
                    <AlertTriangle className="h-3 w-3 mr-1" />
                    {unmatchedCount} tidak ditemukan
                  </Badge>
                )}
              </div>
              
              <ScrollArea className="h-[250px] rounded border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="w-[60px] text-xs">Match</TableHead>
                      <TableHead className="text-xs">Kode</TableHead>
                      <TableHead className="text-xs">Nama Alat</TableHead>
                      <TableHead className="text-xs">Operator</TableHead>
                      <TableHead className="text-xs">HM Awal</TableHead>
                      <TableHead className="text-xs">HM Akhir</TableHead>
                      <TableHead className="text-xs">BBM</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsedData.map((row, i) => (
                      <TableRow
                        key={i}
                        className={cn(
                          row.matchConfidence === "exact" && "bg-green-50",
                          row.matchConfidence === "partial" && "bg-amber-50",
                          row.matchConfidence === "none" && "bg-red-50 opacity-60"
                        )}
                      >
                        <TableCell>
                          {row.matchConfidence === "exact" && (
                            <Check className="h-4 w-4 text-green-600" />
                          )}
                          {row.matchConfidence === "partial" && (
                            <AlertTriangle className="h-4 w-4 text-amber-600" />
                          )}
                          {row.matchConfidence === "none" && (
                            <X className="h-4 w-4 text-red-400" />
                          )}
                        </TableCell>
                        <TableCell className="text-xs font-mono">{row.kode || "-"}</TableCell>
                        <TableCell className="text-xs">{row.nama_alat || "-"}</TableCell>
                        <TableCell className="text-xs">{row.operator || "-"}</TableCell>
                        <TableCell className="text-xs font-mono">{row.hm_awal || "-"}</TableCell>
                        <TableCell className="text-xs font-mono">{row.hm_akhir || "-"}</TableCell>
                        <TableCell className="text-xs font-mono">{row.bbm || "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button
            onClick={handleApply}
            disabled={matchedCount === 0}
            className="gap-2"
          >
            <Check className="h-4 w-4" />
            Terapkan ({matchedCount} alat)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
