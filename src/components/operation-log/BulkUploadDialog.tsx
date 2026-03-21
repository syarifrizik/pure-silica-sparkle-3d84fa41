import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Upload, FileSpreadsheet, AlertTriangle, Loader2, Download, ClipboardPaste, Link2 } from "lucide-react";
import * as XLSX from "xlsx";
import { format, parse, isValid } from "date-fns";
import { BulkPasteForm } from "./BulkPasteForm";
import { ShareableLinkForm } from "./ShareableLinkForm";
import { EditablePreviewTable } from "./EditablePreviewTable";
import { useUserRole } from "@/hooks/useUserRole";
import { useEquipmentTemplates, useCategorySettings } from "@/hooks/useOperationLogs";

interface ParsedProductionRow {
  rowNum: number;
  date: string;
  shift: string;
  pitLocation: string;
  mining: number;
  washing: number;
  barging: number;
  stockOre: number;
  target: number;
  weather: string;
  notes: string;
  errors: string[];
  isValid: boolean;
}

interface ParsedEquipmentRow {
  rowNum: number;
  date: string;
  shift: string;
  equipmentName: string;
  equipmentCode: string;
  hmStart: number;
  hmEnd: number;
  kmStart?: number;
  kmEnd?: number;
  usesKm?: boolean;
  fuelUsed: number;
  status: string;
  operatorName: string;
  notes: string;
  errors: string[];
  isValid: boolean;
}

interface ParsedData {
  production: ParsedProductionRow[];
  equipment: ParsedEquipmentRow[];
  validCount: number;
  errorCount: number;
}

interface BulkUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpload: (data: ParsedData) => Promise<void>;
  isUploading: boolean;
}

const WEATHER_MAP: Record<string, string> = {
  "cerah": "cerah",
  "sunny": "cerah",
  "mendung": "mendung",
  "cloudy": "mendung",
  "berawan": "mendung",
  "hujan": "hujan",
  "rain": "hujan",
  "rainy": "hujan",
  "hujan lebat": "hujan_lebat",
  "hujan_lebat": "hujan_lebat",
  "heavy rain": "hujan_lebat",
  "storm": "hujan_lebat",
};

const STATUS_MAP: Record<string, string> = {
  "operasi": "operasi",
  "o": "operasi",
  "op": "operasi",
  "operating": "operasi",
  "standby": "standby",
  "s": "standby",
  "sb": "standby",
  "idle": "standby",
  "breakdown": "breakdown",
  "b": "breakdown",
  "bd": "breakdown",
  "rusak": "breakdown",
  "maintenance": "maintenance",
  "m": "maintenance",
  "mt": "maintenance",
  "service": "maintenance",
};

const SHIFT_MAP: Record<string, string> = {
  "pagi": "pagi",
  "p": "pagi",
  "day": "pagi",
  "siang": "pagi",
  "malam": "malam",
  "m": "malam",
  "night": "malam",
};

function parseDate(value: unknown): string | null {
  if (!value) return null;
  
  // Handle empty or dash values
  const strValue = String(value).trim();
  if (!strValue || strValue === "-" || strValue === "0") return null;
  
  // If it's already a Date object from Excel
  if (value instanceof Date && isValid(value)) {
    return format(value, "yyyy-MM-dd");
  }
  
  // If it's a number (Excel serial date)
  if (typeof value === "number") {
    const date = new Date((value - 25569) * 86400 * 1000);
    if (isValid(date)) return format(date, "yyyy-MM-dd");
  }
  
  const str = strValue;
  const currentYear = new Date().getFullYear();
  
  // Handle Indonesian short month format: "01-Jan" or "1-Jan" (without year)
  const shortMonthPattern = /^(\d{1,2})-([A-Za-z]{3})$/i;
  const shortMatch = str.match(shortMonthPattern);
  if (shortMatch) {
    const fullDate = `${shortMatch[1]}/${shortMatch[2]}/${currentYear}`;
    try {
      const parsed = parse(fullDate, "d/MMM/yyyy", new Date());
      if (isValid(parsed)) {
        return format(parsed, "yyyy-MM-dd");
      }
    } catch { /* continue */ }
  }
  
  // Handle "01-Jan-2026" format
  const fullMonthPattern = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/i;
  const fullMatch = str.match(fullMonthPattern);
  if (fullMatch) {
    try {
      const parsed = parse(str, "d-MMM-yyyy", new Date());
      if (isValid(parsed)) {
        return format(parsed, "yyyy-MM-dd");
      }
    } catch { /* continue */ }
  }
  
  // Try common date formats
  const formats = [
    "yyyy-MM-dd",
    "dd/MM/yyyy",
    "dd-MM-yyyy",
    "d/M/yyyy",
    "d-M-yyyy",
    "MM/dd/yyyy",
    "dd MMM yyyy",
    "d MMM yyyy",
  ];
  
  for (const fmt of formats) {
    try {
      const parsed = parse(str, fmt, new Date());
      if (isValid(parsed)) {
        return format(parsed, "yyyy-MM-dd");
      }
    } catch {
      // Continue to next format
    }
  }
  
  return null;
}

function parseNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (!value) return 0;
  const str = String(value).replace(/[^\d.-]/g, "");
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

function normalizeWeather(value: unknown): string {
  if (!value) return "";
  const str = String(value).toLowerCase().trim();
  return WEATHER_MAP[str] || "";
}

function normalizeStatus(value: unknown): string {
  if (!value) return "operasi";
  const str = String(value).toLowerCase().trim();
  return STATUS_MAP[str] || "operasi";
}

function normalizeShift(value: unknown): string {
  if (!value) return "";
  const str = String(value).toLowerCase().trim();
  return SHIFT_MAP[str] || "";
}

export function BulkUploadDialog({
  open,
  onOpenChange,
  onUpload,
  isUploading,
}: BulkUploadDialogProps) {
  const navigate = useNavigate();
  const { isAdmin } = useUserRole();
  const { data: templates = [] } = useEquipmentTemplates();
  const { data: categorySettings = [] } = useCategorySettings();
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<"upload" | "paste" | "share">("upload");
  const [pastedFields, setPastedFields] = useState<string[]>([]);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const processFile = useCallback((file: File) => {
    setParseError(null);
    setParsedData(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array", cellDates: true });

        // Parse production sheet
        const prodSheet = workbook.Sheets[workbook.SheetNames[0]];
        const prodRaw = XLSX.utils.sheet_to_json(prodSheet, { header: 1, defval: "" }) as unknown[][];

        // Parse equipment sheet (if exists)
        const equipSheet = workbook.SheetNames.length > 1 
          ? workbook.Sheets[workbook.SheetNames[1]] 
          : null;
        const equipRaw = equipSheet 
          ? XLSX.utils.sheet_to_json(equipSheet, { header: 1, defval: "" }) as unknown[][]
          : [];

        // Find header row for production (look for "Tanggal" or "Date")
        let prodStartRow = 0;
        for (let i = 0; i < Math.min(10, prodRaw.length); i++) {
          const row = prodRaw[i];
          if (row.some((cell) => 
            String(cell).toLowerCase().includes("tanggal") || 
            String(cell).toLowerCase().includes("date") ||
            String(cell).toLowerCase().includes("mining")
          )) {
            prodStartRow = i + 1; // Data starts after header
            break;
          }
        }

        // Parse production rows
        const productionRows: ParsedProductionRow[] = [];
        for (let i = prodStartRow; i < prodRaw.length; i++) {
          const row = prodRaw[i];
          if (!row || row.every((cell) => !cell)) continue; // Skip empty rows

          const errors: string[] = [];
          const date = parseDate(row[0]);
          const shift = normalizeShift(row[1]);

          if (!date) errors.push("Format tanggal tidak valid");
          if (!shift) errors.push("Shift harus 'Pagi' atau 'Malam'");

          const weather = normalizeWeather(row[9]);
          if (row[9] && !weather) errors.push(`Cuaca '${row[9]}' tidak dikenali`);

          productionRows.push({
            rowNum: i + 1,
            date: date || "",
            shift: shift || "",
            pitLocation: String(row[2] || "").trim(),
            mining: parseNumber(row[3]),
            washing: parseNumber(row[4]),
            barging: parseNumber(row[5]),
            stockOre: parseNumber(row[6]),
            target: parseNumber(row[7]),
            weather: weather,
            notes: String(row[10] || "").trim(),
            errors,
            isValid: errors.length === 0 && !!date && !!shift,
          });
        }

        // Find header row for equipment
        let equipStartRow = 0;
        for (let i = 0; i < Math.min(10, equipRaw.length); i++) {
          const row = equipRaw[i];
          if (row && row.some((cell) => 
            String(cell).toLowerCase().includes("nama alat") || 
            String(cell).toLowerCase().includes("equipment") ||
            String(cell).toLowerCase().includes("hm awal")
          )) {
            equipStartRow = i + 1;
            break;
          }
        }

        // Parse equipment rows
        const equipmentRows: ParsedEquipmentRow[] = [];
        for (let i = equipStartRow; i < equipRaw.length; i++) {
          const row = equipRaw[i];
          if (!row || row.every((cell) => !cell)) continue;

          const errors: string[] = [];
          const date = parseDate(row[0]);
          const shift = normalizeShift(row[1]);
          const equipmentName = String(row[2] || "").trim();

          if (!date) errors.push("Format tanggal tidak valid");
          if (!shift) errors.push("Shift harus 'Pagi' atau 'Malam'");
          if (!equipmentName) errors.push("Nama alat wajib diisi");

          const kmStartVal = parseNumber(row[8]);
          const kmEndVal = parseNumber(row[9]);
          const usesKm = kmStartVal > 0 || kmEndVal > 0;

          equipmentRows.push({
            rowNum: i + 1,
            date: date || "",
            shift: shift || "",
            equipmentName,
            equipmentCode: String(row[3] || "").trim(),
            hmStart: parseNumber(row[4]),
            hmEnd: parseNumber(row[5]),
            fuelUsed: parseNumber(row[6]),
            status: normalizeStatus(row[7]),
            kmStart: kmStartVal,
            kmEnd: kmEndVal,
            usesKm,
            operatorName: String(row[10] || "").trim(),
            notes: String(row[11] || "").trim(),
            errors,
            isValid: errors.length === 0 && !!date && !!shift && !!equipmentName,
          });
        }

        const validProduction = productionRows.filter((r) => r.isValid);
        const invalidProduction = productionRows.filter((r) => !r.isValid);
        const validEquipment = equipmentRows.filter((r) => r.isValid);
        const invalidEquipment = equipmentRows.filter((r) => !r.isValid);

        setParsedData({
          production: productionRows,
          equipment: equipmentRows,
          validCount: validProduction.length,
          errorCount: invalidProduction.length + invalidEquipment.length,
        });
      } catch (err) {
        setParseError("Gagal membaca file Excel. Pastikan format file benar.");
        console.error(err);
      }
    };

    reader.readAsArrayBuffer(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);

      const file = e.dataTransfer.files[0];
      if (file && (file.name.endsWith(".xlsx") || file.name.endsWith(".xls"))) {
        processFile(file);
      } else {
        setParseError("Hanya file Excel (.xlsx, .xls) yang didukung");
      }
    },
    [processFile]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        processFile(file);
      }
    },
    [processFile]
  );

  const handleUpload = async () => {
    if (!parsedData) return;
    await onUpload(parsedData);
    setParsedData(null);
  };

  const handleClose = () => {
    setParsedData(null);
    setParseError(null);
    setInputMode("upload");
    setPastedFields([]);
    onOpenChange(false);
  };

  const handlePasteData = (data: ParsedData) => {
    setParsedData(data);
    // Track which fields were pasted for shareable link preselection
    const fields: string[] = [];
    if (data.production.some(r => r.mining > 0)) fields.push('mining_volume');
    if (data.production.some(r => r.washing > 0)) fields.push('washing_volume');
    if (data.production.some(r => r.barging > 0)) fields.push('barging_volume');
    if (data.production.some(r => r.stockOre > 0)) fields.push('stock_ore');
    if (data.production.some(r => r.weather)) fields.push('weather');
    if (data.production.some(r => r.notes)) fields.push('notes');
    if (data.equipment.length > 0) fields.push('equipment');
    setPastedFields(fields);
  };

  const handleNavigateManage = () => {
    handleClose();
    navigate("/tools/operation-log/share");
  };

  const handleNavigateReview = () => {
    handleClose();
    navigate("/tools/operation-log/review");
  };

  const downloadTemplate = () => {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Data Produksi
    const prodData = [
      ["TEMPLATE UPLOAD DATA PRODUKSI"],
      ["Petunjuk: Isi data mulai dari baris 4. Jangan mengubah header."],
      [""],
      ["Tanggal", "Shift", "Lokasi", "Mining", "Washing", "Barging", "Stock Ore", "Target", "Capaian (%)", "Cuaca", "Catatan"],
      ["2026-01-19", "pagi", "Pit A", 185, 120, 100, 5000, 194, "", "mendung", ""],
      ["2026-01-19", "malam", "Pit A", 210, 130, 110, 5090, 194, "", "hujan", "Sedikit hujan"],
      ["01-Jan-2026", "pagi", "Pit B", 200, 150, 120, 5200, 200, "", "cerah", "Format tanggal alternatif"],
      ["", "", "", "", "", "", "", "", "", "", ""],
      [""],
      ["KETERANGAN:"],
      ["Tanggal: Format YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, atau DD-MMM-YYYY (01-Jan-2026)"],
      ["Shift: pagi / malam (atau P / M)"],
      ["Cuaca: cerah / mendung / hujan / hujan_lebat"],
      ["Sel kosong atau '-' akan diabaikan"],
    ];

    const wsProd = XLSX.utils.aoa_to_sheet(prodData);
    wsProd["!cols"] = [
      { wch: 14 }, // Tanggal
      { wch: 8 },  // Shift
      { wch: 15 }, // Lokasi
      { wch: 10 }, // Mining
      { wch: 10 }, // Washing
      { wch: 10 }, // Barging
      { wch: 12 }, // Stock Ore
      { wch: 10 }, // Target
      { wch: 12 }, // Capaian
      { wch: 12 }, // Cuaca
      { wch: 35 }, // Catatan
    ];
    XLSX.utils.book_append_sheet(wb, wsProd, "Data Produksi");

    // Sheet 2: Data Alat - DYNAMICALLY GENERATED FROM DATABASE
    // Group templates by category and sort by categorySettings order
    const sortOrderMap: Record<string, number> = {};
    categorySettings.forEach(setting => {
      sortOrderMap[setting.category_name] = setting.sort_order;
    });

    const groupedTemplates: Record<string, typeof templates> = {};
    templates.forEach(t => {
      const cat = t.category || "Lainnya";
      if (!groupedTemplates[cat]) groupedTemplates[cat] = [];
      groupedTemplates[cat].push(t);
    });

    // Sort categories by sort_order
    const sortedCategories = Object.keys(groupedTemplates).sort((a, b) => {
      const orderA = sortOrderMap[a] ?? 999;
      const orderB = sortOrderMap[b] ?? 999;
      return orderA - orderB;
    });

    // Build equipment data with all templates from database
    const equipHeader = ["Tanggal", "Shift", "Nama Alat", "Kode", "HM Awal", "HM Akhir", "BBM Terisi (L)", "Status", "KM Awal", "KM Akhir", "Operator", "Catatan"];
    
    const equipData: (string | number)[][] = [
      ["TEMPLATE UPLOAD DATA ALAT"],
      ["Petunjuk: Isi data mulai dari baris 4. Link ke produksi menggunakan Tanggal+Shift."],
      ["Template ini dihasilkan dari database kategori Anda."],
      equipHeader,
    ];

    // Add example row for each category with actual equipment names
    const exampleDate = format(new Date(), "yyyy-MM-dd");
    sortedCategories.forEach((category, catIdx) => {
      const catTemplates = groupedTemplates[category] || [];
      // Add category separator comment
      if (catIdx > 0) {
        equipData.push(["", "", `--- ${category} ---`, "", "", "", "", "", "", "", "", ""]);
      }
      
      // Add first 3 templates as examples for this category
      catTemplates.slice(0, 3).forEach((t) => {
        equipData.push([
          exampleDate,
          "pagi",
          t.equipment_name,
          t.equipment_code || "",
          t.uses_hm !== false ? (t.last_hm || 0) : 0,
          t.uses_hm !== false ? ((t.last_hm || 0) + 4) : 0,
          50,
          "operasi",
          t.uses_km ? (t.last_km || 0) : "",
          t.uses_km ? ((t.last_km || 0) + 50) : "",
          t.default_operator || "",
          ""
        ]);
      });
    });

    // Add empty rows and instructions
    equipData.push(["", "", "", "", "", "", "", "", "", "", "", ""]);
    equipData.push([""]);
    equipData.push(["KETERANGAN:"]);
    equipData.push(["Tanggal: YYYY-MM-DD, DD/MM/YYYY, DD-MMM (01-Jan), atau DD-MMM-YYYY (01-Jan-2026)"]);
    equipData.push(["Shift: pagi / malam (atau P / M)"]);
    equipData.push(["Status: operasi (O) / standby (S) / breakdown (B) / maintenance (M)"]);
    equipData.push(["HM = Hour Meter. Kosongkan atau isi 0 jika alat tidak menggunakan HM."]);
    equipData.push(["KM = Kilometer. Isi jika alat menggunakan KM (seperti Dump Truck)."]);
    equipData.push(["BBM Terisi = Jumlah BBM yang diisi dalam Liter"]);
    equipData.push(["Sel kosong, '-', atau 0 akan diabaikan/dianggap tidak ada data"]);
    equipData.push([""]);
    equipData.push(["DAFTAR KATEGORI & ALAT:"]);
    
    // Add full list of all equipment by category
    sortedCategories.forEach(category => {
      const catTemplates = groupedTemplates[category] || [];
      const catSetting = categorySettings.find(s => s.category_name === category);
      const tableLabel = catSetting?.is_production !== false ? "Tabel 1" : "Tabel 2";
      equipData.push([`${category} (${tableLabel}) - ${catTemplates.length} alat:`]);
      catTemplates.forEach(t => {
        equipData.push(["", "", `  • ${t.equipment_name}`, t.equipment_code || "", "", "", "", "", "", "", "", ""]);
      });
    });

    const wsEquip = XLSX.utils.aoa_to_sheet(equipData);
    wsEquip["!cols"] = [
      { wch: 14 }, // Tanggal
      { wch: 8 },  // Shift
      { wch: 25 }, // Nama Alat (wider for category comments)
      { wch: 10 }, // Kode
      { wch: 10 }, // HM Awal
      { wch: 10 }, // HM Akhir
      { wch: 14 }, // BBM Terisi
      { wch: 12 }, // Status
      { wch: 10 }, // KM Awal
      { wch: 10 }, // KM Akhir
      { wch: 15 }, // Operator
      { wch: 30 }, // Catatan
    ];
    XLSX.utils.book_append_sheet(wb, wsEquip, "Data Alat");

    XLSX.writeFile(wb, "template-upload-laporan.xlsx");
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Import Data Bulk
          </DialogTitle>
          <DialogDescription>
            Import banyak laporan sekaligus. Data yang sudah ada (Tanggal+Shift sama) akan diupdate.
          </DialogDescription>
        </DialogHeader>

        {!parsedData ? (
          <div className="flex-1 overflow-hidden">
            <Tabs value={inputMode} onValueChange={(v) => setInputMode(v as "upload" | "paste" | "share")} className="h-full flex flex-col">
              <TabsList className={`grid w-full mb-4 ${isAdmin ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <TabsTrigger value="upload" className="gap-2">
                  <FileSpreadsheet className="h-4 w-4" />
                  Upload File
                </TabsTrigger>
                <TabsTrigger value="paste" className="gap-2">
                  <ClipboardPaste className="h-4 w-4" />
                  Copy-Paste
                </TabsTrigger>
                {isAdmin && (
                  <TabsTrigger value="share" className="gap-2">
                    <Link2 className="h-4 w-4" />
                    Buat Link Tim
                  </TabsTrigger>
                )}
              </TabsList>

              <TabsContent value="upload" className="flex-1 space-y-4 mt-0">
                {/* Download Template */}
                <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div className="flex items-center gap-2 text-sm">
                    <FileSpreadsheet className="h-4 w-4 text-green-600" />
                    <span>Belum punya template? Download di sini</span>
                  </div>
                  <Button variant="outline" size="sm" onClick={downloadTemplate}>
                    <Download className="h-4 w-4 mr-2" />
                    Download Template
                  </Button>
                </div>

                {/* Drop Zone - Entire area is clickable and droppable */}
                <label
                  htmlFor="excel-upload"
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                  className={`
                    block border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer
                    ${dragActive 
                      ? "border-primary bg-primary/10" 
                      : "border-muted-foreground/25 hover:border-primary hover:bg-primary/5"
                    }
                  `}
                >
                  <Upload className={`h-10 w-10 mx-auto mb-4 transition-colors ${dragActive ? "text-primary" : "text-muted-foreground"}`} />
                  <p className="text-sm text-muted-foreground mb-2">
                    {dragActive ? "Lepaskan file di sini..." : "Drag & drop file Excel di sini"}
                  </p>
                  <p className="text-sm text-muted-foreground mb-3">atau</p>
                  <Button variant="outline" type="button" asChild>
                    <span>Pilih File</span>
                  </Button>
                  <input
                    id="excel-upload"
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                  <p className="text-xs text-muted-foreground mt-3">
                    Format: .xlsx atau .xls
                  </p>
                </label>

                {parseError && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>{parseError}</AlertDescription>
                  </Alert>
                )}
              </TabsContent>

              <TabsContent value="paste" className="flex-1 mt-0 overflow-auto">
                <ScrollArea className="h-[calc(70vh-180px)]">
                  <BulkPasteForm onDataParsed={handlePasteData} />
                </ScrollArea>
              </TabsContent>

              {isAdmin && (
                <TabsContent value="share" className="flex-1 mt-0 overflow-auto">
                  <ScrollArea className="h-[calc(70vh-180px)]">
                    <div className="p-1">
                      <div className="bg-muted/50 rounded-lg p-3 mb-4">
                        <p className="text-sm text-muted-foreground">
                          Buat link untuk tim agar mereka bisa input data langsung tanpa login.
                          {pastedFields.length > 0 && (
                            <span className="block mt-1 text-primary font-medium">
                              ✓ Field dari data yang di-paste akan terpilih otomatis
                            </span>
                          )}
                        </p>
                      </div>
                      <ShareableLinkForm 
                        preselectedFields={pastedFields}
                        compact
                        showManageLinks
                        onNavigateManage={handleNavigateManage}
                        onNavigateReview={handleNavigateReview}
                      />
                    </div>
                  </ScrollArea>
                </TabsContent>
              )}
            </Tabs>
          </div>
        ) : (
          <div className="flex-1 overflow-hidden flex flex-col">
            <EditablePreviewTable
              production={parsedData.production}
              equipment={parsedData.equipment}
              onProductionUpdate={(index, row) => {
                const newProduction = [...parsedData.production];
                newProduction[index] = row;
                const validCount = newProduction.filter(r => r.isValid).length + 
                                   parsedData.equipment.filter(r => r.isValid).length;
                const errorCount = newProduction.filter(r => !r.isValid).length +
                                   parsedData.equipment.filter(r => !r.isValid).length;
                setParsedData({ ...parsedData, production: newProduction, validCount, errorCount });
              }}
              onEquipmentUpdate={(index, row) => {
                const newEquipment = [...parsedData.equipment];
                newEquipment[index] = row;
                const validCount = parsedData.production.filter(r => r.isValid).length + 
                                   newEquipment.filter(r => r.isValid).length;
                const errorCount = parsedData.production.filter(r => !r.isValid).length +
                                   newEquipment.filter(r => !r.isValid).length;
                setParsedData({ ...parsedData, equipment: newEquipment, validCount, errorCount });
              }}
              onProductionDelete={(index) => {
                const newProduction = parsedData.production.filter((_, i) => i !== index);
                const validCount = newProduction.filter(r => r.isValid).length + 
                                   parsedData.equipment.filter(r => r.isValid).length;
                const errorCount = newProduction.filter(r => !r.isValid).length +
                                   parsedData.equipment.filter(r => !r.isValid).length;
                setParsedData({ ...parsedData, production: newProduction, validCount, errorCount });
              }}
              onEquipmentDelete={(index) => {
                const newEquipment = parsedData.equipment.filter((_, i) => i !== index);
                const validCount = parsedData.production.filter(r => r.isValid).length + 
                                   newEquipment.filter(r => r.isValid).length;
                const errorCount = parsedData.production.filter(r => !r.isValid).length +
                                   newEquipment.filter(r => !r.isValid).length;
                setParsedData({ ...parsedData, equipment: newEquipment, validCount, errorCount });
              }}
            />
          </div>
        )}

        <DialogFooter className="flex-shrink-0">
          <Button variant="outline" onClick={handleClose}>
            Batal
          </Button>
          {parsedData && (
            <Button
              onClick={handleUpload}
              disabled={parsedData.validCount === 0 || isUploading}
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Mengupload...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Upload {parsedData.validCount} Data
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export type { ParsedData, ParsedProductionRow, ParsedEquipmentRow };
