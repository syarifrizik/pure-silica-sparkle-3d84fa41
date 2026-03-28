export type VisibilityType = 'draft' | 'private' | 'team' | 'published';

export interface OperationLog {
  id: string;
  date: string;
  shift: 'pagi' | 'malam';
  production_volume: number | null;
  production_target: number | null;
  production_unit: string;
  pit_location: string | null;
  fuel_received: number | null;
  fuel_unit: string;
  weather: string | null; // Can be simple type or serialized weather timeline
  notes: string | null;
  visibility: VisibilityType;
  report_title: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  equipment_logs?: EquipmentLog[];
  // New production category fields
  mining_volume: number | null;
  washing_volume: number | null;
  barging_volume: number | null;
  stock_ore: number | null;
  stock_ore_added: number | null;
  // New fuel running balance fields
  fuel_stock_start: number | null;
  fuel_stock_end: number | null;
  fuel_added: number | null;
  // Auto-generated notes
  auto_notes: string | null;
  // Pit breakdown data (JSON from database)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mining_pit_breakdown: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  washing_pit_breakdown: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  barging_pit_breakdown: any;
}

export interface EquipmentLog {
  id: string;
  operation_log_id: string;
  equipment_name: string;
  equipment_code: string | null;
  hm_start: number | null;
  hm_end: number | null;
  fuel_filled: number | null; // BBM Terisi di Tangki (renamed from fuel_used)
  status: 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-';
  operator_name: string | null;
  notes: string | null;
  created_at: string;
  // Fields for non-HM equipment and pending HM
  uses_hm: boolean;
  operating_start_time: string | null;
  operating_end_time: string | null;
  hm_pending: boolean;
  // KM (Kilometer) fields for vehicles
  uses_km: boolean;
  km_start: number | null;
  km_end: number | null;
  km_pending: boolean;
  // BBM pending flag
  fuel_pending: boolean;
  // Fuel usage flag
  uses_fuel: boolean;
  // Vendor info
  vendor: string | null;
  // Production flag: true = Tabel 1 (Produksi), false = Tabel 2 (Unit Pendukung)
  is_production?: boolean | null;
}

export interface EquipmentTemplate {
  id: string;
  equipment_name: string;
  equipment_code: string | null;
  last_hm: number | null;
  default_operator: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  uses_hm: boolean; // Whether this equipment type uses Hour Meter
  uses_km: boolean; // Whether this equipment type uses Kilometer
  last_km: number | null;
  // New fields
  category: string | null; // e.g., "Alat Berat", "Kendaraan Vendor"
  vendor: string | null; // e.g., "UNIQUIP", "SANY", "TRAKINDO"
  uses_fuel: boolean; // Whether this equipment uses fuel
  service_interval_km: number | null; // Service interval in km
  service_interval_hm: number | null; // Service interval in hours
  template_notes: string | null; // Notes about service intervals etc.
  sort_order: number; // For ordering within category
  is_production: boolean | null; // true = Tabel 1 (Produksi), false = Tabel 2 (BBM Lainnya)
  // Status fields for template-level status tracking
  current_status: 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-' | null;
  status_since: string | null;
}

export interface EquipmentLogInput {
  id?: string;
  equipment_name: string;
  equipment_code: string;
  hm_start: number | string;
  hm_end: number | string;
  fuel_used: number | string; // BBM Terisi di Tangki
  status: 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-';
  operator_name: string;
  notes: string;
  is_selected?: boolean; // For template selection
  // Fields for non-HM equipment and pending HM
  uses_hm?: boolean;
  operating_start_time?: string;
  operating_end_time?: string;
  hm_pending?: boolean;
  // KM (Kilometer) fields for vehicles
  uses_km?: boolean;
  km_start?: number | string;
  km_end?: number | string;
  km_pending?: boolean; // KM belum dicatat
  // BBM pending flag
  fuel_pending?: boolean;
  // Fuel usage flag
  uses_fuel?: boolean;
  vendor?: string;
  category?: string;
  operator_pending?: boolean; // Operator belum dicatat
  // Previous status from last shift (for persistence)
  previous_status?: 'operasi' | 'standby' | 'breakdown' | 'maintenance' | '-';
  // Production flag from category settings: true = Tabel 1 (Produksi), false = Tabel 2 (BBM Lainnya)
  is_production?: boolean;
  // Flag for duplicated rows (multi-operator same unit)
  _isDuplicate?: boolean;
}

// SIMPLIFIED: Removed "mendung" - untuk operasional tambang hanya perlu: Cerah/Hujan/Hujan Lebat
export interface WeatherEntry {
  id: string;
  weather: 'cerah' | 'hujan' | 'hujan_lebat';
  start_time: string;
  end_time: string;
  // Precipitation data from Open-Meteo API
  precipitation_mm?: number;
  precipitation_probability?: number;
}

export interface TargetAllocation {
  targetId: string;
  targetName: string;
  miningContribution: number;
  washingContribution: number;
  bargingContribution: number;
  isSelected: boolean;
}

export interface OperationLogFormData {
  date: Date;
  shift: 'pagi' | 'malam';
  production_volume: string;
  production_target: string;
  pit_location: string;
  fuel_received: string;
  weather: string;
  weather_entries: WeatherEntry[]; // New: detailed weather timeline
  notes: string;
  visibility: VisibilityType;
  report_title: string;
  equipments: EquipmentLogInput[];
  // New production fields
  mining_volume: string;
  washing_volume: string;
  barging_volume: string;
  stock_ore: string;
  stock_ore_added: string;
  // New fuel running balance fields
  fuel_stock_start: string;
  fuel_stock_end: string;
  fuel_added: string;
  // Auto notes
  auto_notes: string;
  // Target allocations
  target_allocations: TargetAllocation[];
  // Weather source for auto notes
  weather_source?: string;
  // Pit breakdowns for auto notes and database storage
  mining_pit_breakdown?: { id: string; pitName: string; volume: string }[];
  washing_pit_breakdown?: { id: string; pitName: string; volume: string }[];
  barging_pit_breakdown?: { id: string; pitName: string; volume: string }[];
}

// SIMPLIFIED: Hapus "Mendung" karena dengan logic baru (precip=0 → cerah) jarang terpakai
// Untuk operasional tambang, yang penting: Cerah (tidak hujan), Hujan, Hujan Lebat
export const WEATHER_OPTIONS = [
  { value: 'cerah', label: 'Cerah ☀️' },
  { value: 'hujan', label: 'Hujan 🌧️' },
  { value: 'hujan_lebat', label: 'Hujan Lebat ⛈️' },
];

export const STATUS_OPTIONS = [
  { value: 'operasi', label: 'Operasi', color: 'bg-green-500' },
  { value: 'standby', label: 'Standby', color: 'bg-yellow-500' },
  { value: 'breakdown', label: 'Breakdown', color: 'bg-red-500' },
  { value: 'maintenance', label: 'Maintenance', color: 'bg-blue-500' },
  { value: '-', label: '-', color: 'bg-gray-400' },
];
// Helper to check if equipment should be counted as "Alat" (excludes fuel-only items)
export const isRealEquipment = (eq: { uses_hm?: boolean; uses_km?: boolean; status?: string }) => {
  // Item tanpa HM dan tanpa KM (hanya BBM) tidak dihitung sebagai alat
  if (eq.uses_hm === false && eq.uses_km !== true) return false;
  // Status "-" juga tidak dihitung
  if (eq.status === '-') return false;
  return true;
};

// Helper to check if equipment is production equipment (Tabel 1: is_production=true)
// For legacy data where is_production is null, fallback to isRealEquipment logic
export const isProductionEquipment = (eq: { is_production?: boolean | null; uses_hm?: boolean; uses_km?: boolean; status?: string }) => {
  // Status "-" tidak dihitung
  if (eq.status === '-') return false;
  
  // If is_production flag is explicitly set, use it
  if (typeof eq.is_production === 'boolean') {
    return eq.is_production === true;
  }
  
  // Fallback for legacy data: use HM/KM logic (production = uses HM or KM)
  return eq.uses_hm !== false || eq.uses_km === true;
};

export const SHIFT_OPTIONS = [
  { value: 'pagi', label: 'Pagi (06:00 - 18:00)' },
  { value: 'malam', label: 'Malam (18:00 - 06:00)' },
];

export const VISIBILITY_OPTIONS = [
  { value: 'draft', label: 'Draft', description: 'Hanya Anda yang bisa melihat', icon: '📝' },
  { value: 'private', label: 'Private', description: 'Hanya Anda dan admin', icon: '🔒' },
  { value: 'team', label: 'Tim', description: 'Semua tim bisa melihat', icon: '👥' },
  { value: 'published', label: 'Published', description: 'Semua bisa lihat, hanya pemilik edit', icon: '🌐' },
];
