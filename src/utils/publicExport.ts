import * as XLSX from "xlsx";
import { format, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface EquipmentExportData {
  date?: string;
  shift?: string;
  equipment_name: string;
  equipment_code: string | null;
  operator_name: string | null;
  hm_start: number | null;
  hm_end: number | null;
  km_start: number | null;
  km_end: number | null;
  fuel_filled: number | null;
  uses_hm?: boolean;
  uses_km?: boolean;
  uses_fuel?: boolean;
  is_production?: boolean;
  // Fuelman-only fields
  fuel_hm_end?: number | null;
  fuel_km_end?: number | null;
  fuel_fill_start_time?: string | null;
  fuel_fill_end_time?: string | null;
}

export interface ProductionExportData {
  date: string;
  shift: string;
  mining_volume?: number | null;
  washing_volume?: number | null;
  barging_volume?: number | null;
  stock_ore?: number | null;
  weather?: string | null;
  notes?: string | null;
}

export type PublicExportMode = 'fuel' | 'hm_km' | 'production' | 'full';

// Helper: format number with Indonesian locale
const fmtId = (n: number | null | undefined, decimals = 2): string => {
  if (n == null) return '-';
  return n.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
};

// Helper: sanitize strings from Excel formatting codes
const sanitize = (s: string): string => {
  return s.replace(/&"[^"]*"/g, '').replace(/&[A-Z]/g, '').replace(/\s+/g, ' ').trim();
};

// Helper: extract compact weather display from notes (C4, H2 format)
function extractWeatherCompact(notes?: string | null, weather?: string | null): string {
  if (notes) {
    const match = notes.match(/\[Weather Timeline:\s*([^\]]+)\]/);
    if (match) {
      const segments = match[1].split(',').map(s => s.trim());
      const weatherMap: Record<string, number> = {};
      
      segments.forEach(seg => {
        const parts = seg.split(':');
        if (parts.length < 3) return;
        const type = parts[0].trim();
        const startTime = parts[1];
        const endTime = parts[2];
        
        // Calculate duration in hours
        const [sh, sm] = startTime.split(':').map(Number);
        const [eh, em] = endTime.split(':').map(Number);
        let startMin = (sh || 0) * 60 + (sm || 0);
        let endMin = (eh || 0) * 60 + (em || 0);
        if (endMin <= startMin) endMin += 24 * 60; // overnight
        const hours = (endMin - startMin) / 60;
        
        const key = type.toLowerCase();
        weatherMap[key] = (weatherMap[key] || 0) + hours;
      });
      
      const abbrev: Record<string, string> = {
        'cerah': 'C',
        'hujan': 'H',
        'hujan_lebat': 'HL',
        'berawan': 'B',
        'berkabut': 'BK',
      };
      
      const entries = Object.entries(weatherMap);
      // If only cerah, show "C{hours}" format with hours
      if (entries.length === 1 && entries[0][0] === 'cerah') {
        return `C${Math.round(entries[0][1])}`;
      }
      const result = entries
        .map(([type, hours]) => {
          const code = abbrev[type] || type.charAt(0).toUpperCase();
          return `${code}${Math.round(hours)}`;
        })
        .join(', ');
      
      return result || '-';
    }
  }
  if (weather) {
    const w = weather.toLowerCase();
    if (w.includes('hujan_lebat')) return 'HL';
    if (w.includes('hujan')) return 'H';
    if (w.includes('cerah')) return 'Cerah';
    return weather.charAt(0).toUpperCase() + weather.slice(1);
  }
  return '-';
}

/**
 * Generate Excel file for public download based on link type (single date)
 */
export function generatePublicExcel(
  equipmentData: EquipmentExportData[],
  mode: PublicExportMode,
  date: string,
  shift: string,
  linkName: string
): void {
  const wb = XLSX.utils.book_new();
  const validEquipment = equipmentData.filter(eq => eq.equipment_name?.trim());
  
  let sheetData: Record<string, unknown>[] = [];
  let sheetName = "Data";
  let filename = `${linkName}_${date}_${shift}`;
  
  switch (mode) {
    case 'fuel': {
      sheetName = "BBM Terisi";
      filename = `BBM_${date}_${shift}`;
      const extractCodeNum = (code: string | null): number => {
        if (!code) return 99999;
        const m = code.match(/(\d+)/);
        return m ? parseInt(m[1], 10) : 99999;
      };
      const sortedFuel = validEquipment
        .filter(eq => eq.uses_fuel !== false)
        .sort((a, b) => {
          const aHas = (a.fuel_filled || 0) > 0 ? 0 : 1;
          const bHas = (b.fuel_filled || 0) > 0 ? 0 : 1;
          if (aHas !== bHas) return aHas - bHas;
          return extractCodeNum(a.equipment_code) - extractCodeNum(b.equipment_code);
        });
      sheetData = sortedFuel
        .map((eq, idx) => ({
          'No': idx + 1,
          'Kode Unit': eq.equipment_code || '-',
          'Nama Unit': eq.equipment_name,
          'BBM Terisi (Liter)': eq.fuel_filled ?? '-',
          'HM Akhir': eq.fuel_hm_end ?? '-',
          'KM Akhir': eq.fuel_km_end ?? '-',
          'Jam Pengisian': eq.fuel_fill_start_time || '-',
        }));
      break;
    }
      
    case 'hm_km':
      sheetName = "HM-KM Unit";
      filename = `HM_KM_${date}_${shift}`;
      sheetData = validEquipment
        .filter(eq => eq.uses_hm !== false || eq.uses_km === true)
        .map((eq, idx) => {
          const row: Record<string, unknown> = {
            'No': idx + 1,
            'Kode Unit': eq.equipment_code || '-',
            'Nama Unit': eq.equipment_name,
            'Operator': eq.operator_name || '-',
          };
          if (eq.uses_hm !== false) {
            row['HM Awal'] = eq.hm_start ?? '-';
            row['HM Akhir'] = eq.hm_end ?? '-';
            const hmDiff = (eq.hm_start != null && eq.hm_end != null && eq.hm_start > 0 && eq.hm_end > 0)
              ? Math.max(0, eq.hm_end - eq.hm_start) : null;
            row['HM Total'] = hmDiff != null && hmDiff > 0 ? hmDiff : '-';
          }
          if (eq.uses_km === true) {
            row['KM Awal'] = eq.km_start ?? '-';
            row['KM Akhir'] = eq.km_end ?? '-';
            const kmDiff = (eq.km_start != null && eq.km_end != null && eq.km_start > 0 && eq.km_end > 0)
              ? Math.max(0, eq.km_end - eq.km_start) : null;
            row['KM Total'] = kmDiff != null && kmDiff > 0 ? kmDiff : '-';
          }
          return row;
        });
      break;
      
    case 'full':
    default:
      sheetName = "Data Unit Lengkap";
      filename = `Data_Unit_${date}_${shift}`;
      sheetData = validEquipment.map((eq, idx) => {
        const row: Record<string, unknown> = {
          'No': idx + 1,
          'Kode Unit': eq.equipment_code || '-',
          'Nama Unit': eq.equipment_name,
          'Operator': eq.operator_name || '-',
        };
        if (eq.uses_hm !== false) {
          row['HM Awal'] = eq.hm_start ?? '-';
          row['HM Akhir'] = eq.hm_end ?? '-';
        }
        if (eq.uses_km === true) {
          row['KM Awal'] = eq.km_start ?? '-';
          row['KM Akhir'] = eq.km_end ?? '-';
        }
        if (eq.uses_fuel !== false) {
          row['BBM Terisi (L)'] = eq.fuel_filled ?? '-';
        }
        return row;
      });
      break;
  }
  
  const ws = XLSX.utils.json_to_sheet(sheetData);
  const colWidths = Object.keys(sheetData[0] || {}).map(key => ({
    wch: Math.max(key.length, 12)
  }));
  ws['!cols'] = colWidths;
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

/**
 * Generate Excel with both production and equipment data (date range support)
 */
export function generatePublicExcelWithProduction(
  productionData: ProductionExportData[],
  equipmentData: EquipmentExportData[],
  allowedFields: string[],
  dateRange: { start: string; end: string },
  linkName: string,
  filename?: string
): void {
  const wb = XLSX.utils.book_new();
  const isSingleDate = dateRange.start === dateRange.end;
  const defaultDateLabel = isSingleDate 
    ? dateRange.start 
    : `${dateRange.start}_${dateRange.end}`;
  
  // Production Sheet
  if (productionData.length > 0) {
    const productionSheetData = productionData.map((row, idx) => {
      const formattedDate = format(parseISO(row.date), 'dd/MM/yyyy');
      const shiftLabel = row.shift === 'pagi' ? 'Pagi' : 'Malam';
      
      const dataRow: Record<string, unknown> = {
        'No': idx + 1,
        'Tanggal': formattedDate,
        'Shift': shiftLabel,
      };
      
      if (allowedFields.includes('mining_volume')) {
        dataRow['Mining (ton)'] = row.mining_volume ?? '-';
      }
      if (allowedFields.includes('washing_volume')) {
        dataRow['Washing (ton)'] = row.washing_volume ?? '-';
      }
      if (allowedFields.includes('barging_volume')) {
        dataRow['Barging (ton)'] = row.barging_volume ?? '-';
      }
      if (allowedFields.includes('stock_ore')) {
        dataRow['Stock Ore (ton)'] = row.stock_ore ?? '-';
      }
      if (allowedFields.includes('weather')) {
        dataRow['Cuaca'] = extractWeatherCompact(row.notes, row.weather);
      }
      if (row.notes && row.notes.trim()) {
        dataRow['Catatan'] = row.notes;
      }
      
      return dataRow;
    });
    
    const wsProduction = XLSX.utils.json_to_sheet(productionSheetData);
    wsProduction['!cols'] = Object.keys(productionSheetData[0] || {}).map(key => ({
      wch: Math.max(key.length, 12)
    }));
    XLSX.utils.book_append_sheet(wb, wsProduction, 'Data Produksi');
  }
  
  // Equipment Sheet
  if (equipmentData.length > 0) {
    const hasHmKm = allowedFields.includes('equipment') || allowedFields.includes('equipment_hm_km');
    const hasFuel = allowedFields.includes('equipment') || allowedFields.includes('equipment_fuel');
    
    const equipmentSheetData = equipmentData.map((eq, idx) => {
      const row: Record<string, unknown> = { 'No': idx + 1 };
      
      if (!isSingleDate && eq.date) {
        row['Tanggal'] = format(parseISO(eq.date), 'dd/MM/yyyy');
        row['Shift'] = eq.shift === 'pagi' ? 'Pagi' : 'Malam';
      }
      
      row['Kode Unit'] = eq.equipment_code || '-';
      row['Nama Unit'] = eq.equipment_name;
      if (hasHmKm) {
        row['Operator'] = eq.operator_name || '-';
        if (eq.uses_hm !== false) {
          row['HM Awal'] = eq.hm_start ?? '-';
          row['HM Akhir'] = eq.hm_end ?? '-';
          const hmDiff = (eq.hm_start != null && eq.hm_end != null && eq.hm_start > 0 && eq.hm_end > 0)
            ? Math.max(0, eq.hm_end - eq.hm_start) : null;
          row['HM Total'] = hmDiff != null && hmDiff > 0 ? hmDiff : '-';
        }
        if (eq.uses_km) {
          row['KM Awal'] = eq.km_start ?? '-';
          row['KM Akhir'] = eq.km_end ?? '-';
          const kmDiff = (eq.km_start != null && eq.km_end != null && eq.km_start > 0 && eq.km_end > 0)
            ? Math.max(0, eq.km_end - eq.km_start) : null;
          row['KM Total'] = kmDiff != null && kmDiff > 0 ? kmDiff : '-';
        }
      }
      
      if (hasFuel) {
        row['BBM (Liter)'] = eq.fuel_filled ?? '-';
      }
      
      // Fuelman extra columns (fuel-only mode)
      const isFuelOnlyMode = !hasHmKm && hasFuel;
      if (isFuelOnlyMode) {
        row['HM Akhir'] = eq.fuel_hm_end ?? '-';
        row['KM Akhir'] = eq.fuel_km_end ?? '-';
        row['Jam Pengisian'] = eq.fuel_fill_start_time || '-';
      }
      
      return row;
    });
    
    const wsEquipment = XLSX.utils.json_to_sheet(equipmentSheetData);
    wsEquipment['!cols'] = Object.keys(equipmentSheetData[0] || {}).map(key => ({
      wch: Math.max(key.length, 12)
    }));
    XLSX.utils.book_append_sheet(wb, wsEquipment, 'Data Unit');
  }
  
  if (productionData.length === 0 && equipmentData.length === 0) {
    const emptySheet = XLSX.utils.json_to_sheet([{ 'Info': 'Tidak ada data untuk rentang tanggal ini' }]);
    XLSX.utils.book_append_sheet(wb, emptySheet, 'Info');
  }
  
  const finalFilename = filename || `${linkName}_${defaultDateLabel}`;
  XLSX.writeFile(wb, `${finalFilename}.xlsx`);
}

/**
 * Generate PDF with production and equipment data
 * Distinct styling from /tools/operation-log export (no logo, different colors, team footer)
 */
export function generatePublicPDF(
  productionData: ProductionExportData[],
  equipmentData: EquipmentExportData[],
  allowedFields: string[],
  dateRange: { start: string; end: string },
  linkName: string,
  filename?: string
): void {
  const doc = new jsPDF();
  const isSingleDate = dateRange.start === dateRange.end;
  let yPos = 20;
  
  // Title
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(sanitize(`Laporan ${linkName}`), 14, yPos);
  yPos += 7;
  
  // Date range
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  if (isSingleDate) {
    doc.text(`Tanggal: ${format(parseISO(dateRange.start), 'dd MMMM yyyy', { locale: idLocale })}`, 14, yPos);
  } else {
    doc.text(
      `Periode: ${format(parseISO(dateRange.start), 'dd MMM yyyy', { locale: idLocale })} - ${format(parseISO(dateRange.end), 'dd MMM yyyy', { locale: idLocale })}`,
      14, yPos
    );
  }
  yPos += 10;
  
  // Production Table
  if (productionData.length > 0) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Data Produksi', 14, yPos);
    yPos += 5;
    
    const productionHeaders: string[] = ['No', 'Tanggal', 'Shift'];
    if (allowedFields.includes('mining_volume')) productionHeaders.push('Mining');
    if (allowedFields.includes('washing_volume')) productionHeaders.push('Washing');
    if (allowedFields.includes('barging_volume')) productionHeaders.push('Barging');
    if (allowedFields.includes('stock_ore')) productionHeaders.push('Stock Ore');
    if (allowedFields.includes('weather')) productionHeaders.push('Cuaca');
    const hasAnyNotes = productionData.some(r => r.notes && r.notes.trim());
    if (hasAnyNotes) productionHeaders.push('Catatan');
    
    // Calculate totals
    let totalMining = 0, totalWashing = 0, totalBarging = 0;
    
    const productionRows = productionData.map((row, idx) => {
      const rowData: (string | number)[] = [
        idx + 1,
        format(parseISO(row.date), 'dd/MM/yy'),
        row.shift === 'pagi' ? 'Pagi' : 'Malam',
      ];
      if (allowedFields.includes('mining_volume')) {
        rowData.push(fmtId(row.mining_volume));
        totalMining += row.mining_volume || 0;
      }
      if (allowedFields.includes('washing_volume')) {
        rowData.push(fmtId(row.washing_volume));
        totalWashing += row.washing_volume || 0;
      }
      if (allowedFields.includes('barging_volume')) {
        rowData.push(fmtId(row.barging_volume));
        totalBarging += row.barging_volume || 0;
      }
      if (allowedFields.includes('stock_ore')) rowData.push(fmtId(row.stock_ore));
      if (allowedFields.includes('weather')) rowData.push(extractWeatherCompact(row.notes, row.weather));
      if (hasAnyNotes) rowData.push(sanitize(row.notes || '-'));
      return rowData;
    });
    
    // Add TOTAL row
    const totalRow: (string | number)[] = ['', '', 'TOTAL'];
    if (allowedFields.includes('mining_volume')) totalRow.push(totalMining > 0 ? fmtId(totalMining) : '-');
    if (allowedFields.includes('washing_volume')) totalRow.push(totalWashing > 0 ? fmtId(totalWashing) : '-');
    if (allowedFields.includes('barging_volume')) totalRow.push(totalBarging > 0 ? fmtId(totalBarging) : '-');
    if (allowedFields.includes('stock_ore')) totalRow.push(''); // stock ore total doesn't make sense
    if (allowedFields.includes('weather')) totalRow.push('');
    if (hasAnyNotes) totalRow.push('');
    productionRows.push(totalRow);
    
    autoTable(doc, {
      head: [productionHeaders],
      body: productionRows,
      startY: yPos,
      theme: 'striped',
      headStyles: { fillColor: [100, 181, 246] },
      styles: { fontSize: 9 },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === productionRows.length - 1) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [227, 242, 253];
        }
      },
    });
    
    yPos = (doc as any).lastAutoTable.finalY + 3;
    
    // Weather legend
    if (allowedFields.includes('weather')) {
      doc.setFontSize(7);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(120, 120, 120);
      doc.text('Keterangan Cuaca: C = Cerah, H = Hujan, HL = Hujan Lebat, B = Berawan. Angka = durasi (jam)', 14, yPos);
      doc.setTextColor(0, 0, 0);
      yPos += 7;
    }
    
    yPos += 8;
  }
  
  // Equipment Table
  if (equipmentData.length > 0) {
    if (yPos > 200) {
      doc.addPage();
      yPos = 20;
    }
    
    const hasHmKm = allowedFields.includes('equipment') || allowedFields.includes('equipment_hm_km');
    const hasFuel = allowedFields.includes('equipment') || allowedFields.includes('equipment_fuel');
    const isFuelOnly = !hasHmKm && hasFuel;
    const isHmKmOnly = hasHmKm && !hasFuel;
    
    const sectionTitle = isFuelOnly ? 'Data BBM Unit' : isHmKmOnly ? 'Data HM/KM Unit' : 'Data Unit';
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(sectionTitle, 14, yPos);
    yPos += 5;
    
    // Build headers based on link type
    const equipHeaders: string[] = ['No', 'Kode', 'Nama Unit'];
    if (hasHmKm) {
      equipHeaders.push('Operator');
      equipHeaders.push('HM Awal', 'HM Akhir', 'HM Total');
    }
    const anyHasKm = hasHmKm && equipmentData.some(eq => eq.uses_km);
    if (anyHasKm) {
      equipHeaders.push('KM Awal', 'KM Akhir', 'KM Total');
    }
    if (hasFuel) equipHeaders.push('BBM (L)');
    // Fuelman extra columns
    if (isFuelOnly) {
      equipHeaders.push('HM Akhir', 'KM Akhir', 'Jam Pengisian');
    }
    
    // Calculate totals
    let totalHM = 0, totalKM = 0, totalFuel = 0;
    
    const equipRows = equipmentData.map((eq, idx) => {
      const row: (string | number)[] = [
        idx + 1,
        sanitize(eq.equipment_code || '-'),
        sanitize(eq.equipment_name),
      ];
      if (hasHmKm) {
        row.push(sanitize(eq.operator_name || '-'));
        row.push(eq.hm_start != null ? fmtId(eq.hm_start, 1) : '-');
        row.push(eq.hm_end != null ? fmtId(eq.hm_end, 1) : '-');
        const hmDiff = (eq.hm_start != null && eq.hm_end != null && eq.hm_start > 0 && eq.hm_end > 0)
          ? Math.max(0, eq.hm_end - eq.hm_start) : 0;
        row.push(hmDiff > 0 ? fmtId(hmDiff, 1) : '-');
        if (hmDiff > 0) totalHM += hmDiff;
        
        if (anyHasKm) {
          row.push(eq.km_start != null ? fmtId(eq.km_start, 1) : '-');
          row.push(eq.km_end != null ? fmtId(eq.km_end, 1) : '-');
          const kmDiff = (eq.km_start != null && eq.km_end != null && eq.km_start > 0 && eq.km_end > 0)
            ? Math.max(0, eq.km_end - eq.km_start) : 0;
          row.push(kmDiff > 0 ? fmtId(kmDiff, 1) : '-');
          if (kmDiff > 0) totalKM += kmDiff;
        }
      }
      if (hasFuel) {
        row.push(eq.fuel_filled != null ? fmtId(eq.fuel_filled, 0) : '-');
        totalFuel += eq.fuel_filled || 0;
      }
      if (isFuelOnly) {
        row.push(eq.fuel_hm_end != null ? fmtId(eq.fuel_hm_end, 1) : '-');
        row.push(eq.fuel_km_end != null ? fmtId(eq.fuel_km_end, 1) : '-');
        row.push(eq.fuel_fill_start_time || '-');
      }
      return row;
    });
    
    // Add total row
    const totalRow: (string | number)[] = ['', '', 'TOTAL'];
    if (hasHmKm) {
      totalRow.push(''); // operator
      totalRow.push('', ''); // hm start, end
      totalRow.push(totalHM > 0 ? fmtId(totalHM, 1) : '-');
      if (anyHasKm) {
        totalRow.push('', ''); // km start, end
        totalRow.push(totalKM > 0 ? fmtId(totalKM, 1) : '-');
      }
    }
    if (hasFuel) {
      totalRow.push(totalFuel > 0 ? fmtId(totalFuel, 0) : '-');
    }
    if (isFuelOnly) {
      totalRow.push('', '', ''); // fuelman extra columns
    }
    equipRows.push(totalRow);
    
    autoTable(doc, {
      head: [equipHeaders],
      body: equipRows,
      startY: yPos,
      theme: 'striped',
      headStyles: { fillColor: [102, 187, 106] },
      styles: { fontSize: 8 },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === equipRows.length - 1) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [232, 245, 233];
        }
      },
    });
    
    yPos = (doc as any).lastAutoTable.finalY + 10;
  }
  
  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(150, 150, 150);
    doc.text('PT. SILICA JAYARAYA MINERAL - Laporan Operasional', 14, doc.internal.pageSize.height - 10);
    doc.text(`Halaman ${i} dari ${pageCount}`, doc.internal.pageSize.width - 14, doc.internal.pageSize.height - 10, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  }
  
  // Save
  const defaultDateLabel = isSingleDate 
    ? dateRange.start 
    : `${dateRange.start}_${dateRange.end}`;
  const finalFilename = filename || `${linkName}_${defaultDateLabel}`;
  doc.save(`${finalFilename}.pdf`);
}
