import { EquipmentLogInput } from "@/types/operationLog";
import { parseIndonesianNumber } from "@/lib/indonesianNumber";

/**
 * Check if equipment has any filled data (HM, KM, Operator, or Fuel)
 */
export function hasFilledData(eq: EquipmentLogInput): boolean {
  const hasHM = eq.uses_hm !== false && (
    parseIndonesianNumber(String(eq.hm_start)) > 0 || 
    parseIndonesianNumber(String(eq.hm_end)) > 0 ||
    eq.hm_pending
  );
  const hasKM = eq.uses_km === true && (
    parseIndonesianNumber(String(eq.km_start)) > 0 || 
    parseIndonesianNumber(String(eq.km_end)) > 0 ||
    eq.km_pending
  );
  const hasOperator = String(eq.operator_name).trim().length > 0;
  const hasFuel = parseIndonesianNumber(String(eq.fuel_used)) > 0 || eq.fuel_pending;
  
  return hasHM || hasKM || hasOperator || hasFuel;
}

export interface DuplicateWarning {
  type: 'hm' | 'km' | 'operator';
  message: string;
  otherIndices: number[];
}

/**
 * Detect duplicate entries for the same equipment within the same shift
 * Returns a map of equipment index -> list of duplicate warnings
 * Note: Fuel (BBM) is excluded from duplicate detection as multiple fuel fills are valid
 */
export function detectDuplicates(equipments: EquipmentLogInput[]): Record<number, DuplicateWarning[]> {
  const duplicates: Record<number, DuplicateWarning[]> = {};
  
  // Group by equipment_code/equipment_name
  const byEquipment: Record<string, number[]> = {};
  
  equipments.forEach((eq, idx) => {
    const key = (eq.equipment_code || eq.equipment_name || '').toLowerCase().trim();
    if (!key) return;
    if (!byEquipment[key]) byEquipment[key] = [];
    byEquipment[key].push(idx);
  });
  
  // Check for duplicates within same equipment
  Object.entries(byEquipment).forEach(([equipmentKey, indices]) => {
    if (indices.length <= 1) return; // No duplicates possible with single entry
    
    // Check duplicate HM values
    const hmValues = new Map<string, number[]>();
    indices.forEach(idx => {
      const eq = equipments[idx];
      if (eq.uses_hm === false || eq.hm_pending) return;
      
      const hmStart = parseIndonesianNumber(String(eq.hm_start));
      const hmEnd = parseIndonesianNumber(String(eq.hm_end));
      
      if (hmStart > 0 && hmEnd > 0) {
        const hmKey = `${hmStart.toFixed(2)}-${hmEnd.toFixed(2)}`;
        if (!hmValues.has(hmKey)) hmValues.set(hmKey, []);
        hmValues.get(hmKey)!.push(idx);
      }
    });
    
    hmValues.forEach((idxList, hmKey) => {
      if (idxList.length > 1) {
        idxList.forEach(idx => {
          if (!duplicates[idx]) duplicates[idx] = [];
          const otherIndices = idxList.filter(i => i !== idx);
          duplicates[idx].push({
            type: 'hm',
            message: `HM ${hmKey} sama dengan alat ${equipmentKey.toUpperCase()} lainnya (baris ${otherIndices.map(i => i + 1).join(', ')})`,
            otherIndices
          });
        });
      }
    });
    
    // Check duplicate KM values
    const kmValues = new Map<string, number[]>();
    indices.forEach(idx => {
      const eq = equipments[idx];
      if (eq.uses_km !== true || eq.km_pending) return;
      
      const kmStart = parseIndonesianNumber(String(eq.km_start));
      const kmEnd = parseIndonesianNumber(String(eq.km_end));
      
      if (kmStart > 0 && kmEnd > 0) {
        const kmKey = `${kmStart.toFixed(0)}-${kmEnd.toFixed(0)}`;
        if (!kmValues.has(kmKey)) kmValues.set(kmKey, []);
        kmValues.get(kmKey)!.push(idx);
      }
    });
    
    kmValues.forEach((idxList, kmKey) => {
      if (idxList.length > 1) {
        idxList.forEach(idx => {
          if (!duplicates[idx]) duplicates[idx] = [];
          const otherIndices = idxList.filter(i => i !== idx);
          duplicates[idx].push({
            type: 'km',
            message: `KM ${kmKey} sama dengan alat ${equipmentKey.toUpperCase()} lainnya (baris ${otherIndices.map(i => i + 1).join(', ')})`,
            otherIndices
          });
        });
      }
    });
    
    // Check duplicate Operator names
    const operatorValues = new Map<string, number[]>();
    indices.forEach(idx => {
      const eq = equipments[idx];
      const opName = String(eq.operator_name || '').toLowerCase().trim();
      if (!opName) return;
      
      if (!operatorValues.has(opName)) operatorValues.set(opName, []);
      operatorValues.get(opName)!.push(idx);
    });
    
    operatorValues.forEach((idxList, opName) => {
      if (idxList.length > 1) {
        idxList.forEach(idx => {
          if (!duplicates[idx]) duplicates[idx] = [];
          const otherIndices = idxList.filter(i => i !== idx);
          duplicates[idx].push({
            type: 'operator',
            message: `Operator "${opName}" sama dengan alat ${equipmentKey.toUpperCase()} lainnya (baris ${otherIndices.map(i => i + 1).join(', ')})`,
            otherIndices
          });
        });
      }
    });
  });
  
  return duplicates;
}

/**
 * Get unique equipment count (same equipment used multiple times = counted as 1)
 */
export function getUniqueEquipmentCount(equipments: EquipmentLogInput[], productionOnly: boolean = false): number {
  const uniqueCodes = new Set<string>();
  
  equipments.forEach(eq => {
    // Skip if checking production only and this is not production equipment
    if (productionOnly && eq.is_production !== true) return;
    // Skip status "-" entries ONLY for non-production equipment
    if (eq.status === '-' && eq.is_production !== true) return;
    
    const key = (eq.equipment_code || eq.equipment_name || '').toLowerCase().trim();
    if (key) uniqueCodes.add(key);
  });
  
  return uniqueCodes.size;
}

/**
 * Detect EXACT duplicates in form data (completely identical entries)
 * Returns a map of equipment index -> indices of other identical entries
 */
export interface ExactDuplicate {
  indices: number[];
  equipment_code: string;
  equipment_name: string;
  hm_start: number | string;
  hm_end: number | string;
  km_start: number | string;
  km_end: number | string;
  operator_name: string;
}

export function detectExactDuplicates(equipments: EquipmentLogInput[]): ExactDuplicate[] {
  const signatureToIndices = new Map<string, number[]>();
  
  equipments.forEach((eq, idx) => {
    // Skip empty entries
    if (!eq.equipment_name.trim() && !eq.equipment_code?.trim()) return;
    
    // Create signature from all relevant fields
    const signature = [
      (eq.equipment_code || '').toLowerCase().trim(),
      (eq.equipment_name || '').toLowerCase().trim(),
      String(eq.hm_start || '').trim(),
      String(eq.hm_end || '').trim(),
      String(eq.km_start || '').trim(),
      String(eq.km_end || '').trim(),
      (eq.operator_name || '').toLowerCase().trim(),
    ].join('|');
    
    if (!signatureToIndices.has(signature)) {
      signatureToIndices.set(signature, []);
    }
    signatureToIndices.get(signature)!.push(idx);
  });
  
  // Return groups with more than 1 entry
  const duplicates: ExactDuplicate[] = [];
  
  signatureToIndices.forEach((indices, _sig) => {
    if (indices.length > 1) {
      const firstEq = equipments[indices[0]];
      duplicates.push({
        indices,
        equipment_code: firstEq.equipment_code || '',
        equipment_name: firstEq.equipment_name,
        hm_start: firstEq.hm_start,
        hm_end: firstEq.hm_end,
        km_start: firstEq.km_start || '',
        km_end: firstEq.km_end || '',
        operator_name: firstEq.operator_name,
      });
    }
  });
  
  return duplicates;
}

/**
 * Remove exact duplicates from form data, keeping only the first occurrence
 */
export function removeExactDuplicates(equipments: EquipmentLogInput[]): EquipmentLogInput[] {
  const exactDuplicates = detectExactDuplicates(equipments);
  
  if (exactDuplicates.length === 0) return equipments;
  
  // Collect all indices to remove (all but the first in each group)
  const indicesToRemove = new Set<number>();
  
  exactDuplicates.forEach(dup => {
    // Keep first, remove rest
    dup.indices.slice(1).forEach(idx => indicesToRemove.add(idx));
  });
  
  return equipments.filter((_, idx) => !indicesToRemove.has(idx));
}
