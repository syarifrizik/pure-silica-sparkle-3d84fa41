/**
 * Shared auto-notes generator for operation logs.
 * Used by both OperationLogForm and the approval/merge flow in useShareableLinks.
 */
import { parseIndonesianNumber } from '@/lib/indonesianNumber';

export interface AutoNotesEquipment {
  equipment_name: string;
  equipment_code?: string | null;
  operator_name?: string | null;
  hm_start?: number | null;
  hm_end?: number | null;
  km_start?: number | null;
  km_end?: number | null;
  fuel_filled?: number | null;
  status?: string | null;
  notes?: string | null;
  uses_hm?: boolean | null;
  uses_km?: boolean | null;
  uses_fuel?: boolean | null;
  hm_pending?: boolean | null;
  km_pending?: boolean | null;
  fuel_pending?: boolean | null;
  operator_pending?: boolean | null;
  is_production?: boolean | null;
}

export interface AutoNotesPitBreakdown {
  pitName: string;
  volume: number | string;
}

export interface AutoNotesWeatherEntry {
  weather: string;
  start_time: string;
  end_time: string;
  precipitation_mm?: number;
}

export interface AutoNotesInput {
  equipmentLogs: AutoNotesEquipment[];
  shift: string;
  weatherEntries?: AutoNotesWeatherEntry[];
  weatherSource?: string;
  miningPitBreakdown?: AutoNotesPitBreakdown[];
  washingPitBreakdown?: AutoNotesPitBreakdown[];
  bargingPitBreakdown?: AutoNotesPitBreakdown[];
}

/**
 * Generate full auto_notes string matching the format from OperationLogForm.
 */
export function generateFullAutoNotes(input: AutoNotesInput): string {
  const notes: string[] = [];
  const { equipmentLogs, shift, weatherEntries, weatherSource, miningPitBreakdown, washingPitBreakdown, bargingPitBreakdown } = input;

  const validEquipments = equipmentLogs.filter(eq => eq.equipment_name?.trim());

  // Production equipment (Tabel 1)
  const productionEquipments = validEquipments.filter(eq => {
    if (typeof eq.is_production === 'boolean') return eq.is_production === true;
    return eq.uses_hm !== false || eq.uses_km === true;
  });

  // Count unique units by equipment_code (duplicated rows = same unit, different operator)
  const uniqueProductionCodes = new Set(
    productionEquipments.map(eq => (eq.equipment_code || eq.equipment_name).toLowerCase().trim())
  );
  const realEquipmentCount = uniqueProductionCodes.size;

  // Status summary - count unique units per status by equipment_code
  const getUniqueCountByStatus = (status: string) => {
    const codes = new Set(
      productionEquipments
        .filter(eq => eq.status === status)
        .map(eq => (eq.equipment_code || eq.equipment_name).toLowerCase().trim())
    );
    return codes.size;
  };
  const operasiCount = getUniqueCountByStatus('operasi');
  const breakdownCount = getUniqueCountByStatus('breakdown');
  const maintenanceCount = getUniqueCountByStatus('maintenance');
  // Standby = everything else
  const standbyCount = realEquipmentCount - operasiCount - breakdownCount - maintenanceCount;

  const statusParts: string[] = [];
  if (operasiCount > 0) statusParts.push(`${operasiCount} Operasi`);
  if (standbyCount > 0) statusParts.push(`${standbyCount} Standby`);
  if (breakdownCount > 0) statusParts.push(`${breakdownCount} Breakdown`);
  if (maintenanceCount > 0) statusParts.push(`${maintenanceCount} Maintenance`);

  if (statusParts.length > 0 && productionEquipments.length > 0) {
    notes.push(`Ringkasan: ${realEquipmentCount} Unit Produksi (${statusParts.join(", ")})`);
  }

  // Note about duplicated units (same equipment_code with multiple rows)
  const codeCountMap = new Map<string, number>();
  productionEquipments.forEach(eq => {
    const key = (eq.equipment_code || eq.equipment_name).toLowerCase().trim();
    codeCountMap.set(key, (codeCountMap.get(key) || 0) + 1);
  });
  const duplicatedUnits = Array.from(codeCountMap.entries())
    .filter(([_, count]) => count > 1)
    .map(([code, count]) => `${code.toUpperCase()} (${count} operator)`);
  if (duplicatedUnits.length > 0) {
    notes.push(`Unit multi-operator: ${duplicatedUnits.join(", ")}`);
  }

  // Weather summary
  const weatherEntriesResolved = weatherEntries && weatherEntries.length > 0
    ? weatherEntries
    : [{
        weather: "cerah",
        start_time: shift === "pagi" ? "06:00" : "18:00",
        end_time: shift === "pagi" ? "18:00" : "06:00",
      }];

  const weatherSummary: Record<string, number> = {};
  weatherEntriesResolved.forEach(entry => {
    const [startH, startM] = entry.start_time.split(":").map(Number);
    const [endH, endM] = entry.end_time.split(":").map(Number);
    let startMinutes = startH * 60 + startM;
    let endMinutes = endH * 60 + endM;
    if (shift === "malam" && endMinutes < startMinutes) {
      endMinutes += 24 * 60;
    }
    const hours = (endMinutes - startMinutes) / 60;
    const weatherLabel = entry.weather === "cerah" ? "Cerah" :
                        entry.weather === "hujan" ? "Hujan" : "Hujan Lebat";
    weatherSummary[weatherLabel] = (weatherSummary[weatherLabel] || 0) + hours;
  });

  const weatherParts = Object.entries(weatherSummary)
    .filter(([_, hours]) => hours > 0)
    .map(([label, hours]) => `${label} ${hours.toFixed(1)}j`);

  if (weatherParts.length > 0) {
    notes.push(`Cuaca shift: ${weatherParts.join(", ")}`);

    const timelineEntries = weatherEntriesResolved.map(entry => {
      const label = entry.weather === "cerah" ? "Cerah" :
                    entry.weather === "hujan" ? "Hujan" : "Hujan Lebat";
      return `${label} ${entry.start_time}-${entry.end_time}`;
    });
    if (timelineEntries.length > 0) {
      notes.push(`Weather timeline: ${timelineEntries.join(", ")}`);
    }

    if (weatherSummary["Hujan Lebat"] && weatherSummary["Hujan Lebat"] >= 1) {
      notes.push(`⚠️ Hujan lebat ${weatherSummary["Hujan Lebat"].toFixed(1)} jam - potensi gangguan produksi`);
    }
  }

  // Weather source
  if (weatherSource) {
    const totalPrecip = (weatherEntries || []).reduce((sum, e) => sum + (e.precipitation_mm || 0), 0);
    const rainHours = (weatherEntries || [])
      .filter(e => e.weather === 'hujan' || e.weather === 'hujan_lebat')
      .reduce((sum, e) => {
        const [startH, startM] = e.start_time.split(':').map(Number);
        const [endH, endM] = e.end_time.split(':').map(Number);
        let startMinutes = startH * 60 + startM;
        let endMinutes = endH * 60 + endM;
        if (shift === 'malam' && endMinutes < startMinutes) {
          endMinutes += 24 * 60;
        }
        return sum + (endMinutes - startMinutes) / 60;
      }, 0);

    const rainPeriodCount = (weatherEntries || [])
      .filter(e => (e.weather === 'hujan' || e.weather === 'hujan_lebat') && (e.precipitation_mm || 0) > 0)
      .length;

    const avgIntensity = rainHours > 0 ? totalPrecip / rainHours : 0;

    let weatherSourceNote = `Sumber cuaca: ${weatherSource}`;
    if (totalPrecip > 0) {
      const shiftIntensityLabel = totalPrecip < 2 ? 'intensitas ringan' :
                                  totalPrecip < 10 ? 'intensitas sedang' : 'intensitas tinggi';
      weatherSourceNote += `\nCurah hujan: ${totalPrecip.toFixed(1)}mm (${shiftIntensityLabel})`;
      weatherSourceNote += ` • ${rainPeriodCount} periode`;
      weatherSourceNote += ` • avg ${avgIntensity.toFixed(1)}mm/j`;
    }
    notes.push(weatherSourceNote);
  }

  // Pit breakdown locations
  const deduplicateLocations = (parts: AutoNotesPitBreakdown[]) => {
    const merged = new Map<string, number>();
    parts.forEach(p => {
      const name = (typeof p.pitName === 'string' ? p.pitName : '').trim();
      if (!name || /^Pit\s*\d+$/i.test(name)) return;
      const vol = typeof p.volume === 'number' ? p.volume : parseIndonesianNumber(String(p.volume));
      merged.set(name, (merged.get(name) || 0) + vol);
    });
    return merged;
  };

  if (miningPitBreakdown && miningPitBreakdown.length > 0) {
    const merged = deduplicateLocations(miningPitBreakdown);
    if (merged.size > 0) {
      const parts = Array.from(merged.entries()).map(([name, vol]) => `${name} (${vol.toLocaleString('id-ID')} ton)`);
      notes.push(`Lokasi mining: ${parts.join(", ")}`);
    }
  }

  if (washingPitBreakdown && washingPitBreakdown.length > 0) {
    const merged = deduplicateLocations(washingPitBreakdown);
    if (merged.size > 0) {
      const parts = Array.from(merged.entries()).map(([name, vol]) => `${name} (${vol.toLocaleString('id-ID')} ton)`);
      notes.push(`Lokasi washing: ${parts.join(", ")}`);
    }
  }

  if (bargingPitBreakdown && bargingPitBreakdown.length > 0) {
    const merged = deduplicateLocations(bargingPitBreakdown);
    if (merged.size > 0) {
      const parts = Array.from(merged.entries()).map(([name, vol]) => `${name} (${vol.toLocaleString('id-ID')} ton)`);
      notes.push(`Lokasi barging: ${parts.join(", ")}`);
    }
  }

  // HM/KM/Operator pending
  const operatorOnlyEquipment = validEquipments.filter(eq => {
    const hasOperator = String(eq.operator_name || '').trim().length > 0 && String(eq.operator_name || '').trim() !== '-' && !eq.operator_pending;
    const needsHM = eq.uses_hm !== false && eq.hm_pending;
    const needsKM = eq.uses_km === true && eq.km_pending;
    return hasOperator && (needsHM || needsKM);
  });

  if (operatorOnlyEquipment.length > 0) {
    const names = operatorOnlyEquipment.map(eq => eq.equipment_code || eq.equipment_name);
    notes.push(`${names.length} unit: Operator tercatat, HM/KM belum: ${names.join(", ")}`);
  }

  const fullyPendingEquipment = validEquipments.filter(eq => {
    const hasNoOperator = !String(eq.operator_name || '').trim() || String(eq.operator_name || '').trim() === '-' || eq.operator_pending;
    const needsHM = eq.uses_hm !== false && eq.hm_pending;
    const needsKM = eq.uses_km === true && eq.km_pending;
    return hasNoOperator && (needsHM || needsKM);
  });

  if (fullyPendingEquipment.length > 0) {
    const names = fullyPendingEquipment.map(eq => eq.equipment_code || eq.equipment_name);
    notes.push(`${names.length} unit: HM/KM & Operator belum dicatat: ${names.join(", ")}`);
  }

  // Only operator pending
  const onlyOperatorPending = validEquipments.filter(eq => {
    const hmOk = eq.uses_hm === false || !eq.hm_pending;
    const kmOk = eq.uses_km !== true || !eq.km_pending;
    return eq.operator_pending && hmOk && kmOk;
  });

  if (onlyOperatorPending.length > 0) {
    const names = onlyOperatorPending.map(eq => eq.equipment_code || eq.equipment_name);
    notes.push(`${names.length} unit: HM/KM tercatat, Operator belum: ${names.join(", ")}`);
  }

  // HM/KM filled but no operator (operasi status)
  const hmOnlyEquipment = validEquipments.filter(eq => {
    const hmStart = eq.hm_start || 0;
    const hmEnd = eq.hm_end || 0;
    const kmStart = eq.km_start || 0;
    const kmEnd = eq.km_end || 0;

    const hasHMorKM = !eq.hm_pending && !eq.km_pending &&
      ((eq.uses_hm !== false && (hmStart > 0 || hmEnd > 0)) ||
       (eq.uses_km === true && (kmStart > 0 || kmEnd > 0)));
    const noOperator = !String(eq.operator_name || '').trim() || String(eq.operator_name || '').trim() === '-';
    return hasHMorKM && noOperator && !eq.operator_pending && eq.status === 'operasi';
  });

  if (hmOnlyEquipment.length > 0) {
    const names = hmOnlyEquipment.map(eq => eq.equipment_code || eq.equipment_name);
    notes.push(`${names.length} unit: HM/KM tercatat, Operator belum: ${names.join(", ")}`);
  }

  // Partial HM/KM data (only start or only end filled)
  const partialHMEquipment = validEquipments.filter(eq => {
    if (eq.uses_hm === false || eq.hm_pending) return false;
    const hmStart = eq.hm_start || 0;
    const hmEnd = eq.hm_end || 0;
    return (hmStart > 0 && hmEnd === 0) || (hmEnd > 0 && hmStart === 0);
  });

  if (partialHMEquipment.length > 0) {
    const details = partialHMEquipment.map(eq => {
      const name = eq.equipment_code || eq.equipment_name;
      const hmStart = eq.hm_start || 0;
      const hmEnd = eq.hm_end || 0;
      if (hmStart > 0 && hmEnd === 0) {
        return `${name}: HM Awal tercatat (${hmStart.toLocaleString('id-ID')}), HM Akhir belum diisi`;
      }
      return `${name}: HM Akhir tercatat (${hmEnd.toLocaleString('id-ID')}), HM Awal belum diisi`;
    });
    notes.push(`Data HM tidak lengkap: ${details.join("; ")}`);
  }

  const partialKMEquipment = validEquipments.filter(eq => {
    if (eq.uses_km !== true || eq.km_pending) return false;
    const kmStart = eq.km_start || 0;
    const kmEnd = eq.km_end || 0;
    return (kmStart > 0 && kmEnd === 0) || (kmEnd > 0 && kmStart === 0);
  });

  if (partialKMEquipment.length > 0) {
    const details = partialKMEquipment.map(eq => {
      const name = eq.equipment_code || eq.equipment_name;
      const kmStart = eq.km_start || 0;
      const kmEnd = eq.km_end || 0;
      if (kmStart > 0 && kmEnd === 0) {
        return `${name}: KM Awal tercatat (${kmStart.toLocaleString('id-ID')}), KM Akhir belum diisi`;
      }
      return `${name}: KM Akhir tercatat (${kmEnd.toLocaleString('id-ID')}), KM Awal belum diisi`;
    });
    notes.push(`Data KM tidak lengkap: ${details.join("; ")}`);
  }

  // BBM pending
  const pendingFuelEquipment = validEquipments.filter(eq => eq.fuel_pending);
  if (pendingFuelEquipment.length > 0) {
    const names = pendingFuelEquipment.map(eq => eq.equipment_code || eq.equipment_name);
    notes.push(`BBM belum dicatat: ${names.join(", ")}`);
  }

  // Breakdown/Maintenance notes
  const breakdownEquipment = productionEquipments.filter(eq => eq.status === 'breakdown');
  breakdownEquipment.forEach(eq => {
    const equipName = eq.equipment_code || eq.equipment_name;
    let noteText = `🔴 ${equipName} sedang Breakdown`;
    if (eq.notes && eq.notes.trim()) {
      noteText += ` - ${eq.notes.trim()}`;
    }
    notes.push(noteText);
  });

  const maintenanceEquipmentList = productionEquipments.filter(eq => eq.status === 'maintenance');
  maintenanceEquipmentList.forEach(eq => {
    const equipName = eq.equipment_code || eq.equipment_name;
    let noteText = `🔧 ${equipName} sedang Maintenance`;
    if (eq.notes && eq.notes.trim()) {
      noteText += ` - ${eq.notes.trim()}`;
    }
    notes.push(noteText);
  });

  return notes.join("\n");
}
