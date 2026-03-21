export interface EquipmentPreset {
  equipment_name: string;
  equipment_code?: string;
  uses_hm?: boolean;
  uses_km?: boolean;
  uses_fuel?: boolean;
  uses_operator?: boolean;
  vendor?: string;
  category?: string;
  is_production?: boolean;
}

export interface LinkCategory {
  id: string;
  name: string;
  code: string;
  pin_hash: string;
  pin_plain?: string | null;
  reviewer_name: string;
  auto_approve_to_main: boolean;
  auto_approve_days_back?: number | null;
  auto_approve_days_forward?: number | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ShareableLink {
  id: string;
  code: string;
  name: string;
  created_by: string;
  shift: 'pagi' | 'malam';
  allowed_fields: string[];
  is_active: boolean;
  auto_approve?: boolean;
  link_type?: string;
  auto_approve_days_back?: number | null;
  auto_approve_days_forward?: number | null;
  category_id?: string | null;
  created_at: string;
  updated_at: string;
  equipment_presets?: EquipmentPreset[];
}

export interface PendingSubmission {
  id: string;
  link_id: string;
  submitted_by_name: string | null;
  date: string;
  shift: 'pagi' | 'malam';
  data: SubmissionData;
  equipment_data: EquipmentSubmission[];
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  // Edit tracking
  is_edit?: boolean; // True if this is an edit/update to existing data
  is_edit_request?: boolean; // True if this is a revision request
  original_submission_id?: string | null;
  previous_submission_id?: string | null;
  // Joined data
  shareable_links?: ShareableLink;
}

export interface SubmissionData {
  mining_volume?: number;
  washing_volume?: number;
  barging_volume?: number;
  production_target?: number;
  stock_ore?: number;
  stock_ore_added?: number;
  weather?: string;
  notes?: string;
  pit_location?: string;
  fuel_stock_start?: number;
  fuel_stock_end?: number;
  fuel_added?: number;
  mining_pit_breakdown?: any[];
  washing_pit_breakdown?: any[];
  barging_pit_breakdown?: any[];
}

export interface EquipmentSubmission {
  equipment_name: string;
  equipment_code?: string;
  operator_name?: string;
  hm_start?: number;
  hm_end?: number;
  fuel_used?: number; // BBM Terisi di Tangki
  status?: string;
  notes?: string;
  uses_hm?: boolean;
  // HM pending
  hm_pending?: boolean;
  // Operator pending
  operator_pending?: boolean;
  // KM fields
  uses_km?: boolean;
  km_start?: number;
  km_end?: number;
  // KM pending
  km_pending?: boolean;
  // BBM pending
  fuel_pending?: boolean;
  // Fuel usage flag
  uses_fuel?: boolean;
  vendor?: string;
  is_production?: boolean;
  // Fuelman-only fields (informational, not synced to equipment_logs)
  fuel_hm_end?: number;
  fuel_km_end?: number;
  fuel_fill_start_time?: string;
  fuel_fill_end_time?: string;
}

export const ALLOWED_FIELD_OPTIONS = [
  // Production
  { id: 'mining_volume', label: 'Mining Volume', category: 'production' },
  { id: 'washing_volume', label: 'Washing Volume', category: 'production' },
  { id: 'barging_volume', label: 'Barging Volume', category: 'production' },
  // General
  { id: 'weather', label: 'Cuaca', category: 'general' },
  { id: 'notes', label: 'Catatan', category: 'general' },
  // Equipment - DIPISAH (HM/KM dan BBM Terisi)
  { id: 'equipment_hm_km', label: 'HM/KM Alat (Operator, HM, KM)', category: 'equipment' },
  { id: 'equipment_fuel', label: 'BBM Terisi per Alat', category: 'equipment' },
  // Legacy support (untuk link yang sudah ada) - ini akan diperlakukan sebagai equipment_hm_km + equipment_fuel
  { id: 'equipment', label: 'Data Alat (Semua)', category: 'equipment', legacy: true },
  // Hidden legacy fields (backward compat - not shown in UI but still functional)
  { id: 'stock_ore', label: 'Stock Ore', category: 'production', legacy: true },
  { id: 'stock_ore_added', label: 'Stock Ore Added', category: 'production', legacy: true },
  { id: 'pit_location', label: 'Lokasi Pit', category: 'general', legacy: true },
] as const;

export type AllowedFieldId = typeof ALLOWED_FIELD_OPTIONS[number]['id'];

export const SHIFT_INFO = {
  pagi: {
    label: 'Shift Pagi',
    timeRange: '07:00 - 18:00',
    startHour: 7,
    endHour: 18,
  },
  malam: {
    label: 'Shift Malam',
    timeRange: '19:00 - 05:00',
    startHour: 19,
    endHour: 5,
  },
} as const;
