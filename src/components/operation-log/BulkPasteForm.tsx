import { useState, useMemo, useCallback } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PasteableColumn } from "./PasteableColumn";
import { Check, X, AlertTriangle, Trash2, Upload } from "lucide-react";
import { format, parse, isValid } from "date-fns";
import type { ParsedProductionRow, ParsedEquipmentRow } from "./BulkUploadDialog";

interface BulkPasteFormProps {
  onDataParsed: (data: {
    production: ParsedProductionRow[];
    equipment: ParsedEquipmentRow[];
    validCount: number;
    errorCount: number;
  }) => void;
}

type DataTab = "production" | "equipment";

// Parse Indonesian number format: 2.235,00 → 2235
function parseIndonesianNumber(value: string): number {
  if (!value || !value.trim()) return 0;
  // Remove thousand separators (dots), replace comma with dot for decimal
  const cleaned = value.trim()
    .replace(/\./g, "")  // Remove dots (thousand separator)
    .replace(/,/g, ".");  // Replace comma with dot (decimal separator)
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

// Parse date from text - supports Indonesian formats
function parseDate(value: string): string | null {
  if (!value || !value.trim()) return null;
  const str = value.trim();
  
  // Handle empty or dash values
  if (str === "-" || str === "0") return null;
  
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
  
  const formats = [
    "yyyy-MM-dd",
    "dd/MM/yyyy",
    "dd-MM-yyyy",
    "d/M/yyyy",
    "d-M-yyyy",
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
      continue;
    }
  }
  
  return null;
}

// Normalize shift
function normalizeShift(value: string): string {
  if (!value) return "";
  const lower = value.toLowerCase().trim();
  if (lower === "pagi" || lower === "p" || lower === "day" || lower === "siang") return "pagi";
  if (lower === "malam" || lower === "m" || lower === "night") return "malam";
  return "";
}

// Normalize weather
function normalizeWeather(value: string): string {
  if (!value) return "";
  const lower = value.toLowerCase().trim();
  const map: Record<string, string> = {
    "cerah": "cerah", "sunny": "cerah",
    "mendung": "mendung", "cloudy": "mendung", "berawan": "mendung",
    "hujan": "hujan", "rain": "hujan", "rainy": "hujan",
    "hujan lebat": "hujan_lebat", "hujan_lebat": "hujan_lebat", "heavy rain": "hujan_lebat",
  };
  return map[lower] || "";
}

// Normalize status
function normalizeStatus(value: string): string {
  if (!value) return "operasi";
  const lower = value.toLowerCase().trim();
  const map: Record<string, string> = {
    "operasi": "operasi", "o": "operasi", "op": "operasi", "operating": "operasi",
    "standby": "standby", "s": "standby", "sb": "standby", "idle": "standby",
    "breakdown": "breakdown", "b": "breakdown", "bd": "breakdown", "rusak": "breakdown",
    "maintenance": "maintenance", "m": "maintenance", "mt": "maintenance", "service": "maintenance",
  };
  return map[lower] || "operasi";
}

// Split pasted text into lines
function splitLines(text: string): string[] {
  return text.split(/[\r\n]+/).filter(line => line.trim() !== "");
}

export function BulkPasteForm({ onDataParsed }: BulkPasteFormProps) {
  const [activeTab, setActiveTab] = useState<DataTab>("production");
  
  // Production columns
  const [prodDate, setProdDate] = useState("");
  const [prodShift, setProdShift] = useState("");
  const [prodLocation, setProdLocation] = useState("");
  const [prodMining, setProdMining] = useState("");
  const [prodWashing, setProdWashing] = useState("");
  const [prodBarging, setProdBarging] = useState("");
  const [prodStockOre, setProdStockOre] = useState("");
  const [prodTarget, setProdTarget] = useState("");
  const [prodWeather, setProdWeather] = useState("");
  const [prodNotes, setProdNotes] = useState("");
  
  // Equipment columns
  const [equipDate, setEquipDate] = useState("");
  const [equipShift, setEquipShift] = useState("");
  const [equipName, setEquipName] = useState("");
  const [equipCode, setEquipCode] = useState("");
  const [equipHmStart, setEquipHmStart] = useState("");
  const [equipHmEnd, setEquipHmEnd] = useState("");
  const [equipKmStart, setEquipKmStart] = useState("");
  const [equipKmEnd, setEquipKmEnd] = useState("");
  const [equipFuel, setEquipFuel] = useState("");
  const [equipStatus, setEquipStatus] = useState("");
  const [equipOperator, setEquipOperator] = useState("");
  const [equipNotes, setEquipNotes] = useState("");

  // Parse production data
  const productionData = useMemo(() => {
    const dates = splitLines(prodDate);
    const shifts = splitLines(prodShift);
    const locations = splitLines(prodLocation);
    const minings = splitLines(prodMining);
    const washings = splitLines(prodWashing);
    const bargings = splitLines(prodBarging);
    const stockOres = splitLines(prodStockOre);
    const targets = splitLines(prodTarget);
    const weathers = splitLines(prodWeather);
    const notes = splitLines(prodNotes);
    
    const maxRows = Math.max(dates.length, shifts.length, minings.length);
    if (maxRows === 0) return { rows: [], rowCount: 0 };
    
    const rows: ParsedProductionRow[] = [];
    
    for (let i = 0; i < maxRows; i++) {
      const errors: string[] = [];
      const date = parseDate(dates[i] || "");
      const shift = normalizeShift(shifts[i] || "");
      const weather = normalizeWeather(weathers[i] || "");
      
      if (!date) errors.push("Tanggal tidak valid");
      if (!shift) errors.push("Shift tidak valid");
      if (weathers[i] && !weather) errors.push("Cuaca tidak dikenali");
      
      rows.push({
        rowNum: i + 1,
        date: date || "",
        shift: shift,
        pitLocation: (locations[i] || "").trim(),
        mining: parseIndonesianNumber(minings[i] || ""),
        washing: parseIndonesianNumber(washings[i] || ""),
        barging: parseIndonesianNumber(bargings[i] || ""),
        stockOre: parseIndonesianNumber(stockOres[i] || ""),
        target: parseIndonesianNumber(targets[i] || ""),
        weather: weather,
        notes: (notes[i] || "").trim(),
        errors,
        isValid: errors.length === 0 && !!date && !!shift,
      });
    }
    
    return { rows, rowCount: maxRows };
  }, [prodDate, prodShift, prodLocation, prodMining, prodWashing, prodBarging, prodStockOre, prodTarget, prodWeather, prodNotes]);

  // Parse equipment data
  const equipmentData = useMemo(() => {
    const dates = splitLines(equipDate);
    const shifts = splitLines(equipShift);
    const names = splitLines(equipName);
    const codes = splitLines(equipCode);
    const hmStarts = splitLines(equipHmStart);
    const hmEnds = splitLines(equipHmEnd);
    const kmStarts = splitLines(equipKmStart);
    const kmEnds = splitLines(equipKmEnd);
    const fuels = splitLines(equipFuel);
    const statuses = splitLines(equipStatus);
    const operators = splitLines(equipOperator);
    const notes = splitLines(equipNotes);
    
    const maxRows = Math.max(dates.length, shifts.length, names.length);
    if (maxRows === 0) return { rows: [], rowCount: 0 };
    
    const rows: ParsedEquipmentRow[] = [];
    
    for (let i = 0; i < maxRows; i++) {
      const errors: string[] = [];
      const date = parseDate(dates[i] || "");
      const shift = normalizeShift(shifts[i] || "");
      const name = (names[i] || "").trim();
      
      if (!date) errors.push("Tanggal tidak valid");
      if (!shift) errors.push("Shift tidak valid");
      if (!name) errors.push("Nama alat wajib");
      
      const kmStartVal = parseIndonesianNumber(kmStarts[i] || "");
      const kmEndVal = parseIndonesianNumber(kmEnds[i] || "");
      const usesKm = kmStartVal > 0 || kmEndVal > 0;
      
      rows.push({
        rowNum: i + 1,
        date: date || "",
        shift: shift,
        equipmentName: name,
        equipmentCode: (codes[i] || "").trim(),
        hmStart: parseIndonesianNumber(hmStarts[i] || ""),
        hmEnd: parseIndonesianNumber(hmEnds[i] || ""),
        kmStart: kmStartVal,
        kmEnd: kmEndVal,
        usesKm,
        fuelUsed: parseIndonesianNumber(fuels[i] || ""),
        status: normalizeStatus(statuses[i] || ""),
        operatorName: (operators[i] || "").trim(),
        notes: (notes[i] || "").trim(),
        errors,
        isValid: errors.length === 0 && !!date && !!shift && !!name,
      });
    }
    
    return { rows, rowCount: maxRows };
  }, [equipDate, equipShift, equipName, equipCode, equipHmStart, equipHmEnd, equipKmStart, equipKmEnd, equipFuel, equipStatus, equipOperator, equipNotes]);

  // Column counts for validation
  const prodCounts = useMemo(() => ({
    date: splitLines(prodDate).length,
    shift: splitLines(prodShift).length,
    location: splitLines(prodLocation).length,
    mining: splitLines(prodMining).length,
    washing: splitLines(prodWashing).length,
    barging: splitLines(prodBarging).length,
    stockOre: splitLines(prodStockOre).length,
    target: splitLines(prodTarget).length,
    weather: splitLines(prodWeather).length,
    notes: splitLines(prodNotes).length,
  }), [prodDate, prodShift, prodLocation, prodMining, prodWashing, prodBarging, prodStockOre, prodTarget, prodWeather, prodNotes]);
  
  const equipCounts = useMemo(() => ({
    date: splitLines(equipDate).length,
    shift: splitLines(equipShift).length,
    name: splitLines(equipName).length,
    code: splitLines(equipCode).length,
    hmStart: splitLines(equipHmStart).length,
    hmEnd: splitLines(equipHmEnd).length,
    kmStart: splitLines(equipKmStart).length,
    kmEnd: splitLines(equipKmEnd).length,
    fuel: splitLines(equipFuel).length,
    status: splitLines(equipStatus).length,
    operator: splitLines(equipOperator).length,
    notes: splitLines(equipNotes).length,
  }), [equipDate, equipShift, equipName, equipCode, equipHmStart, equipHmEnd, equipKmStart, equipKmEnd, equipFuel, equipStatus, equipOperator, equipNotes]);

  // Get expected row count (max of required fields)
  const prodExpectedRows = Math.max(prodCounts.date, prodCounts.shift, prodCounts.mining);
  const equipExpectedRows = Math.max(equipCounts.date, equipCounts.shift, equipCounts.name);

  // Statistics
  const validProduction = productionData.rows.filter(r => r.isValid).length;
  const invalidProduction = productionData.rows.filter(r => !r.isValid).length;
  const validEquipment = equipmentData.rows.filter(r => r.isValid).length;
  const invalidEquipment = equipmentData.rows.filter(r => !r.isValid).length;

  // Clear all fields
  const clearProduction = useCallback(() => {
    setProdDate("");
    setProdShift("");
    setProdLocation("");
    setProdMining("");
    setProdWashing("");
    setProdBarging("");
    setProdStockOre("");
    setProdTarget("");
    setProdWeather("");
    setProdNotes("");
  }, []);
  
  const clearEquipment = useCallback(() => {
    setEquipDate("");
    setEquipShift("");
    setEquipName("");
    setEquipCode("");
    setEquipHmStart("");
    setEquipHmEnd("");
    setEquipKmStart("");
    setEquipKmEnd("");
    setEquipFuel("");
    setEquipStatus("");
    setEquipOperator("");
    setEquipNotes("");
  }, []);

  // Generate parsed data for parent
  const handleGenerateData = useCallback(() => {
    onDataParsed({
      production: productionData.rows,
      equipment: equipmentData.rows,
      validCount: validProduction + validEquipment,
      errorCount: invalidProduction + invalidEquipment,
    });
  }, [productionData.rows, equipmentData.rows, validProduction, validEquipment, invalidProduction, invalidEquipment, onDataParsed]);

  const hasAnyData = productionData.rowCount > 0 || equipmentData.rowCount > 0;

  return (
    <div className="space-y-4">
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription className="text-xs">
          Copy kolom dari Excel lalu paste ke masing-masing field. Format angka Indonesia (2.235,00) didukung.
        </AlertDescription>
      </Alert>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DataTab)}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="production" className="gap-2">
            Data Produksi
            {productionData.rowCount > 0 && (
              <Badge variant={invalidProduction > 0 ? "destructive" : "default"} className="h-5 text-[10px]">
                {validProduction}/{productionData.rowCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="equipment" className="gap-2">
            Data Alat
            {equipmentData.rowCount > 0 && (
              <Badge variant={invalidEquipment > 0 ? "destructive" : "default"} className="h-5 text-[10px]">
                {validEquipment}/{equipmentData.rowCount}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="production" className="space-y-4">
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={clearProduction} disabled={productionData.rowCount === 0}>
              <Trash2 className="h-3 w-3 mr-1" />
              Clear
            </Button>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <PasteableColumn
              label="Tanggal"
              placeholder="2025-01-19&#10;2025-01-19&#10;2025-01-20"
              type="date"
              value={prodDate}
              onChange={setProdDate}
              rowCount={prodCounts.date}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
              required
            />
            <PasteableColumn
              label="Shift"
              placeholder="Pagi&#10;Malam&#10;Pagi"
              type="shift"
              value={prodShift}
              onChange={setProdShift}
              rowCount={prodCounts.shift}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
              required
            />
            <PasteableColumn
              label="Lokasi"
              placeholder="Pit A&#10;Pit A&#10;Pit B"
              type="text"
              value={prodLocation}
              onChange={setProdLocation}
              rowCount={prodCounts.location}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
            />
            <PasteableColumn
              label="Mining"
              placeholder="2.235,00&#10;2.245,00&#10;2.254,00"
              type="number"
              value={prodMining}
              onChange={setProdMining}
              rowCount={prodCounts.mining}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
              required
            />
            <PasteableColumn
              label="Washing"
              placeholder="1.500,00&#10;1.600,00&#10;1.700,00"
              type="number"
              value={prodWashing}
              onChange={setProdWashing}
              rowCount={prodCounts.washing}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
            />
            <PasteableColumn
              label="Barging"
              placeholder="1.200,00&#10;1.300,00&#10;1.400,00"
              type="number"
              value={prodBarging}
              onChange={setProdBarging}
              rowCount={prodCounts.barging}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
            />
            <PasteableColumn
              label="Stock Ore"
              placeholder="5.000,00&#10;5.100,00&#10;5.200,00"
              type="number"
              value={prodStockOre}
              onChange={setProdStockOre}
              rowCount={prodCounts.stockOre}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
            />
            <PasteableColumn
              label="Target"
              placeholder="2.000,00&#10;2.000,00&#10;2.000,00"
              type="number"
              value={prodTarget}
              onChange={setProdTarget}
              rowCount={prodCounts.target}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
            />
            <PasteableColumn
              label="Cuaca"
              placeholder="Cerah&#10;Mendung&#10;Hujan"
              type="text"
              value={prodWeather}
              onChange={setProdWeather}
              rowCount={prodCounts.weather}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
            />
            <PasteableColumn
              label="Catatan"
              placeholder="&#10;Sedikit hujan&#10;"
              type="text"
              value={prodNotes}
              onChange={setProdNotes}
              rowCount={prodCounts.notes}
              expectedRows={prodExpectedRows > 0 ? prodExpectedRows : undefined}
            />
          </div>

          {/* Production Preview */}
          {productionData.rowCount > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Preview Data Produksi</h4>
              <ScrollArea className="h-[200px] border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[40px]"></TableHead>
                      <TableHead className="text-xs">Tanggal</TableHead>
                      <TableHead className="text-xs">Shift</TableHead>
                      <TableHead className="text-xs">Lokasi</TableHead>
                      <TableHead className="text-xs text-right">Mining</TableHead>
                      <TableHead className="text-xs text-right">Washing</TableHead>
                      <TableHead className="text-xs text-right">Barging</TableHead>
                      <TableHead className="text-xs">Cuaca</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {productionData.rows.slice(0, 50).map((row, idx) => (
                      <TableRow key={idx} className={!row.isValid ? "bg-destructive/5" : ""}>
                        <TableCell className="py-1">
                          {row.isValid ? (
                            <Check className="h-3 w-3 text-green-600" />
                          ) : (
                            <X className="h-3 w-3 text-destructive" />
                          )}
                        </TableCell>
                        <TableCell className="py-1 text-xs font-mono">{row.date || "-"}</TableCell>
                        <TableCell className="py-1 text-xs">{row.shift || "-"}</TableCell>
                        <TableCell className="py-1 text-xs">{row.pitLocation || "-"}</TableCell>
                        <TableCell className="py-1 text-xs text-right">{row.mining.toLocaleString()}</TableCell>
                        <TableCell className="py-1 text-xs text-right">{row.washing.toLocaleString()}</TableCell>
                        <TableCell className="py-1 text-xs text-right">{row.barging.toLocaleString()}</TableCell>
                        <TableCell className="py-1 text-xs">{row.weather || "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
          )}
        </TabsContent>

        <TabsContent value="equipment" className="space-y-4">
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={clearEquipment} disabled={equipmentData.rowCount === 0}>
              <Trash2 className="h-3 w-3 mr-1" />
              Clear
            </Button>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <PasteableColumn
              label="Tanggal"
              placeholder="2025-01-19&#10;2025-01-19&#10;2025-01-20"
              type="date"
              value={equipDate}
              onChange={setEquipDate}
              rowCount={equipCounts.date}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
              required
            />
            <PasteableColumn
              label="Shift"
              placeholder="Pagi&#10;Pagi&#10;Malam"
              type="shift"
              value={equipShift}
              onChange={setEquipShift}
              rowCount={equipCounts.shift}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
              required
            />
            <PasteableColumn
              label="Nama Alat"
              placeholder="Excavator CAT 320&#10;Dump Truck Hino&#10;Excavator CAT 320"
              type="text"
              value={equipName}
              onChange={setEquipName}
              rowCount={equipCounts.name}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
              required
            />
            <PasteableColumn
              label="Kode"
              placeholder="EXC-01&#10;DT-01&#10;EXC-01"
              type="text"
              value={equipCode}
              onChange={setEquipCode}
              rowCount={equipCounts.code}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
            />
            <PasteableColumn
              label="HM Awal"
              placeholder="1.000,00&#10;2.500,00&#10;1.012,00"
              type="number"
              value={equipHmStart}
              onChange={setEquipHmStart}
              rowCount={equipCounts.hmStart}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
            />
            <PasteableColumn
              label="HM Akhir"
              placeholder="1.012,00&#10;2.508,00&#10;1.024,00"
              type="number"
              value={equipHmEnd}
              onChange={setEquipHmEnd}
              rowCount={equipCounts.hmEnd}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
            />
            <PasteableColumn
              label="KM Awal"
              placeholder="50.000&#10;45.000&#10;55.000"
              type="number"
              value={equipKmStart}
              onChange={setEquipKmStart}
              rowCount={equipCounts.kmStart}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
            />
            <PasteableColumn
              label="KM Akhir"
              placeholder="50.150&#10;45.120&#10;55.200"
              type="number"
              value={equipKmEnd}
              onChange={setEquipKmEnd}
              rowCount={equipCounts.kmEnd}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
            />
            <PasteableColumn
              label="BBM Terisi (L)"
              placeholder="80,00&#10;60,00&#10;85,00"
              type="number"
              value={equipFuel}
              onChange={setEquipFuel}
              rowCount={equipCounts.fuel}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
            />
            <PasteableColumn
              label="Status"
              placeholder="Operasi&#10;Operasi&#10;Standby"
              type="status"
              value={equipStatus}
              onChange={setEquipStatus}
              rowCount={equipCounts.status}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
            />
            <PasteableColumn
              label="Operator"
              placeholder="Budi&#10;Andi&#10;Budi"
              type="text"
              value={equipOperator}
              onChange={setEquipOperator}
              rowCount={equipCounts.operator}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
            />
            <PasteableColumn
              label="Catatan"
              placeholder="&#10;&#10;Service ringan"
              type="text"
              value={equipNotes}
              onChange={setEquipNotes}
              rowCount={equipCounts.notes}
              expectedRows={equipExpectedRows > 0 ? equipExpectedRows : undefined}
            />
          </div>

          {/* Equipment Preview */}
          {equipmentData.rowCount > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Preview Data Alat</h4>
              <ScrollArea className="h-[200px] border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[40px]"></TableHead>
                      <TableHead className="text-xs">Tanggal</TableHead>
                      <TableHead className="text-xs">Shift</TableHead>
                      <TableHead className="text-xs">Nama Alat</TableHead>
                      <TableHead className="text-xs text-right">HM</TableHead>
                      <TableHead className="text-xs text-right">KM</TableHead>
                      <TableHead className="text-xs text-right">BBM Terisi</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {equipmentData.rows.slice(0, 50).map((row, idx) => (
                      <TableRow key={idx} className={!row.isValid ? "bg-destructive/5" : ""}>
                        <TableCell className="py-1">
                          {row.isValid ? (
                            <Check className="h-3 w-3 text-green-600" />
                          ) : (
                            <X className="h-3 w-3 text-destructive" />
                          )}
                        </TableCell>
                        <TableCell className="py-1 text-xs font-mono">{row.date || "-"}</TableCell>
                        <TableCell className="py-1 text-xs">{row.shift || "-"}</TableCell>
                        <TableCell className="py-1 text-xs">{row.equipmentName || "-"}</TableCell>
                        <TableCell className="py-1 text-xs text-right">
                          {row.hmStart} - {row.hmEnd}
                        </TableCell>
                        <TableCell className="py-1 text-xs text-right">
                          {row.usesKm ? `${row.kmStart} - ${row.kmEnd}` : "-"}
                        </TableCell>
                        <TableCell className="py-1 text-xs text-right">{row.fuelUsed} L</TableCell>
                        <TableCell className="py-1 text-xs">{row.status}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Summary and Action - ALWAYS VISIBLE */}
      <div className="flex items-center justify-between pt-4 border-t bg-background sticky bottom-0">
        <div className="flex items-center gap-3">
          {hasAnyData ? (
            <>
              {validProduction + validEquipment > 0 && (
                <Badge variant="default" className="gap-1">
                  <Check className="h-3 w-3" />
                  {validProduction + validEquipment} data valid
                </Badge>
              )}
              {invalidProduction + invalidEquipment > 0 && (
                <Badge variant="destructive" className="gap-1">
                  <X className="h-3 w-3" />
                  {invalidProduction + invalidEquipment} error
                </Badge>
              )}
            </>
          ) : (
            <span className="text-sm text-muted-foreground">Paste data dari Excel ke kolom di atas</span>
          )}
        </div>
        <Button
          onClick={handleGenerateData}
          disabled={validProduction + validEquipment === 0}
          size="lg"
          className="gap-2"
        >
          <Upload className="h-4 w-4" />
          Import {validProduction + validEquipment > 0 ? `${validProduction + validEquipment} Data` : 'Data'}
        </Button>
      </div>
    </div>
  );
}
