import { useState, useMemo, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  CloudSun, 
  Plus, 
  Trash2, 
  Sun, 
  Cloud, 
  CloudRain, 
  CloudLightning,
  Clock,
  AlertTriangle,
  MapPin,
  Loader2,
  Zap,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Droplets,
  Copy,
  Check,
  Search
} from "lucide-react";
import { cn } from "@/lib/utils";

// SIMPLIFIED: Removed "mendung" - untuk operasional tambang hanya perlu: Cerah/Hujan/Hujan Lebat
export interface WeatherEntry {
  id: string;
  weather: "cerah" | "hujan" | "hujan_lebat";
  start_time: string;
  end_time: string;
  // Precipitation data from Open-Meteo API
  precipitation_mm?: number;
  precipitation_probability?: number;
}

// New: Weather metadata for credibility panel
export interface WeatherMetadata {
  source: string;
  locationName: string;
  coordinates: { lat: number; lng: number };
  fetchedAt: Date;
  isHistorical: boolean;
  dateStr: string;
  shift: "pagi" | "malam";
  totalPrecipitation: number;
  precipitationPeriods: { start: string; end: string; mm: number; probability: number }[];
  apiUrl: string; // URL API yang digunakan untuk fetch data
  verificationUrl: string; // URL untuk verifikasi langsung di Open-Meteo
}

interface WeatherTimelineProps {
  entries: WeatherEntry[];
  onEntriesChange: (entries: WeatherEntry[]) => void;
  shift: "pagi" | "malam";
  readOnly?: boolean;
  onWeatherSourceChange?: (source: string) => void;
  onWeatherMetadataChange?: (metadata: WeatherMetadata | null) => void;
  selectedDate?: Date;
}

// SIMPLIFIED: Removed "mendung" - hanya 3 kategori untuk operasional tambang
export const WEATHER_CONFIG = {
  cerah: { 
    label: "Cerah", 
    icon: Sun, 
    color: "text-green-500", 
    bgColor: "bg-green-100 dark:bg-green-900/30",
    gradient: "bg-gradient-to-r from-green-100 via-emerald-50 to-green-50 dark:from-green-900/40 dark:via-emerald-900/30 dark:to-green-900/30",
    barColor: "bg-gradient-to-r from-green-500 to-emerald-400"
  },
  hujan: { 
    label: "Hujan", 
    icon: CloudRain, 
    color: "text-yellow-500", 
    bgColor: "bg-yellow-100 dark:bg-yellow-900/30",
    gradient: "bg-gradient-to-r from-yellow-200 via-amber-100 to-yellow-100 dark:from-yellow-800/40 dark:via-amber-800/30 dark:to-yellow-800/30",
    barColor: "bg-gradient-to-r from-yellow-500 to-amber-400"
  },
  hujan_lebat: { 
    label: "Hujan Lebat", 
    icon: CloudLightning, 
    color: "text-red-600", 
    bgColor: "bg-red-100 dark:bg-red-900/30",
    gradient: "bg-gradient-to-r from-red-300 via-orange-200 to-red-200 dark:from-red-800/50 dark:via-orange-800/40 dark:to-red-800/40",
    barColor: "bg-gradient-to-r from-red-600 to-orange-500"
  },
};

// Convert time to minutes for comparison (handles overnight shifts)
const timeToMinutes = (time: string, shift: "pagi" | "malam"): number => {
  const [h, m] = time.split(":").map(Number);
  let minutes = h * 60 + m;
  // For night shift, times before 18:00 are next day
  if (shift === "malam" && h < 18) {
    minutes += 24 * 60;
  }
  return minutes;
};

// Generate time options in 30-minute increments
const generateTimeOptions = (shift: "pagi" | "malam") => {
  const options: string[] = [];
  
  if (shift === "pagi") {
    // Shift pagi: 06:00 - 18:00
    for (let h = 6; h <= 18; h++) {
      options.push(`${h.toString().padStart(2, "0")}:00`);
      if (h < 18) options.push(`${h.toString().padStart(2, "0")}:30`);
    }
  } else {
    // Shift malam: 18:00 - 06:00
    for (let h = 18; h <= 23; h++) {
      options.push(`${h.toString().padStart(2, "0")}:00`);
      options.push(`${h.toString().padStart(2, "0")}:30`);
    }
    for (let h = 0; h <= 6; h++) {
      options.push(`${h.toString().padStart(2, "0")}:00`);
      if (h < 6) options.push(`${h.toString().padStart(2, "0")}:30`);
    }
  }
  
  return options;
};

// Check if a time slot is occupied by other entries
const getOccupiedSlots = (
  entries: WeatherEntry[], 
  excludeId: string, 
  shift: "pagi" | "malam"
): { start: number; end: number }[] => {
  return entries
    .filter(e => e.id !== excludeId)
    .map(e => ({
      start: timeToMinutes(e.start_time, shift),
      end: timeToMinutes(e.end_time, shift),
    }));
};

// Check if time is within any occupied slot
const isTimeOccupied = (
  time: string, 
  occupiedSlots: { start: number; end: number }[], 
  shift: "pagi" | "malam"
): boolean => {
  const minutes = timeToMinutes(time, shift);
  return occupiedSlots.some(slot => minutes >= slot.start && minutes < slot.end);
};

// Get next available start time after all entries
const getNextAvailableTime = (entries: WeatherEntry[], shift: "pagi" | "malam"): string => {
  if (entries.length === 0) {
    return shift === "pagi" ? "06:00" : "18:00";
  }
  
  // Find the latest end time
  let latestEnd = 0;
  entries.forEach(e => {
    const endMinutes = timeToMinutes(e.end_time, shift);
    if (endMinutes > latestEnd) {
      latestEnd = endMinutes;
    }
  });
  
  // Convert back to time string
  let hours = Math.floor(latestEnd / 60) % 24;
  const mins = latestEnd % 60;
  return `${hours.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}`;
};

// Calculate duration in hours
export const calculateDuration = (start: string, end: string, shift: "pagi" | "malam"): number => {
  const startMinutes = timeToMinutes(start, shift);
  let endMinutes = timeToMinutes(end, shift);
  
  // Handle overnight for night shift
  if (endMinutes <= startMinutes) {
    endMinutes += 24 * 60;
  }
  
  return (endMinutes - startMinutes) / 60;
};

// Get dominant weather (most hours) for database compatibility
export function getDominantWeather(entries: WeatherEntry[], shift: "pagi" | "malam"): string {
  if (entries.length === 0) return "";
  if (entries.length === 1) return entries[0].weather;
  
  // Calculate hours for each weather type
  const hoursMap: Record<string, number> = {};
  entries.forEach(entry => {
    const duration = calculateDuration(entry.start_time, entry.end_time, shift);
    hoursMap[entry.weather] = (hoursMap[entry.weather] || 0) + duration;
  });
  
  // Return weather with most hours
  return Object.entries(hoursMap).reduce((a, b) => a[1] > b[1] ? a : b)[0];
}

// Serialize entries to string format for storage in notes or separate field
// PERBAIKAN: Sekarang menyimpan precipitation_mm dalam format
// Format: weather:start-end:precip (contoh: hujan:06:00-08:00:2.6)
export function serializeWeatherEntries(entries: WeatherEntry[]): string {
  if (entries.length === 0) return "";
  if (entries.length === 1 && entries[0].start_time && entries[0].end_time) {
    // Check if it covers full shift AND has no precipitation - then just save weather type for backward compatibility
    const duration = calculateDuration(entries[0].start_time, entries[0].end_time, "pagi");
    const hasPrecip = entries[0].precipitation_mm && entries[0].precipitation_mm > 0;
    if (duration >= 11 && !hasPrecip) {
      return entries[0].weather;
    }
  }
  
  return entries
    .map(e => {
      // BARU: Tambah precipitation_mm di akhir jika ada
      const precip = (e.precipitation_mm && e.precipitation_mm > 0) ? `:${e.precipitation_mm.toFixed(1)}` : '';
      return `${e.weather}:${e.start_time}-${e.end_time}${precip}`;
    })
    .join(",");
}

// Get simple weather value that's compatible with database CHECK constraint
export function getCompatibleWeatherValue(entries: WeatherEntry[], shift: "pagi" | "malam"): string | null {
  if (entries.length === 0) return null;
  return getDominantWeather(entries, shift);
}

// Parse string format back to entries
// PERBAIKAN: Sekarang membaca precipitation_mm dari format baru
// Format: weather:start-end:precip (contoh: hujan:06:00-08:00:2.6)
export function parseWeatherString(weatherStr: string, shift: "pagi" | "malam"): WeatherEntry[] {
  if (!weatherStr) return [];
  
  // Check if it's new format (contains colon and dash for time range)
  if (weatherStr.includes(":") && weatherStr.includes("-") && !["cerah", "mendung", "hujan", "hujan_lebat"].includes(weatherStr)) {
    try {
      return weatherStr.split(",").map((segment, index) => {
        // Format baru dengan precipitation: hujan:06:00-08:00:2.6
        // Format lama tanpa precipitation: hujan:06:00-08:00
        const parts = segment.split(":");
        const weather = parts[0];
        
        // Parse time range (parts[1] contains "HH" and parts[2] contains "MM-HH" or "MM-HH:MM:precip")
        // Reconstructed format: HH:MM-HH:MM atau HH:MM-HH:MM:precip
        const timeAndPrecip = parts.slice(1).join(":");
        const timeRangeMatch = timeAndPrecip.match(/^(\d{2}):(\d{2})-(\d{2}):(\d{2})(?::(\d+\.?\d*))?$/);
        
        if (timeRangeMatch) {
          const start_time = `${timeRangeMatch[1]}:${timeRangeMatch[2]}`;
          const end_time = `${timeRangeMatch[3]}:${timeRangeMatch[4]}`;
          const precipitation_mm = timeRangeMatch[5] ? parseFloat(timeRangeMatch[5]) : undefined;
          
          return {
            id: `entry-${index}`,
            weather: weather as WeatherEntry["weather"],
            start_time,
            end_time,
            precipitation_mm,
          };
        }
        
        // Fallback: try simpler parsing for legacy format (hujan:06:00-18:00)
        const colonIndex = segment.indexOf(":");
        const weatherPart = segment.substring(0, colonIndex);
        const rest = segment.substring(colonIndex + 1);
        const [start_time, end_time] = rest.split("-");
        
        return {
          id: `entry-${index}`,
          weather: weatherPart as WeatherEntry["weather"],
          start_time: start_time || (shift === "pagi" ? "06:00" : "18:00"),
          end_time: end_time || (shift === "pagi" ? "18:00" : "06:00"),
        };
      });
    } catch (e) {
      console.error("Error parsing weather string:", e);
      // Fallback to old format parsing
    }
  }
  
  // Old format - single weather for whole shift
  const defaultStart = shift === "pagi" ? "06:00" : "18:00";
  const defaultEnd = shift === "pagi" ? "18:00" : "06:00";
  
  return [{
    id: "entry-0",
    weather: weatherStr as WeatherEntry["weather"],
    start_time: defaultStart,
    end_time: defaultEnd,
  }];
}

// Calculate weather summary for display
export function calculateWeatherSummary(entries: WeatherEntry[], shift: "pagi" | "malam"): Record<string, number> {
  return entries.reduce((acc, entry) => {
    const duration = calculateDuration(entry.start_time, entry.end_time, shift);
    acc[entry.weather] = (acc[entry.weather] || 0) + duration;
    return acc;
  }, {} as Record<string, number>);
}

// Format weather summary as readable string
export function formatWeatherSummary(entries: WeatherEntry[], shift: "pagi" | "malam"): string {
  const summary = calculateWeatherSummary(entries, shift);
  const parts = Object.entries(summary)
    .filter(([_, hours]) => hours > 0)
    .map(([weather, hours]) => {
      const config = WEATHER_CONFIG[weather as keyof typeof WEATHER_CONFIG];
      return `${config?.label || weather} (${hours.toFixed(1)}j)`;
    });
  return parts.join(", ");
}

// Get weather labels sorted by start time for "Cuaca Utama" display
export function getWeatherLabelsOrdered(entries: WeatherEntry[]): string {
  if (entries.length === 0) return "";
  
  // Sort by start_time (lexicographically works for HH:MM format)
  const sorted = [...entries].sort((a, b) => {
    // Handle overnight shift - times after midnight should come after evening times
    const aHour = parseInt(a.start_time.split(":")[0]);
    const bHour = parseInt(b.start_time.split(":")[0]);
    // If one is PM (>=18) and other is AM (<6), PM comes first
    if (aHour >= 18 && bHour < 6) return -1;
    if (bHour >= 18 && aHour < 6) return 1;
    return a.start_time.localeCompare(b.start_time);
  });
  
  // Get unique weather labels in order
  const seen = new Set<string>();
  const labels: string[] = [];
  sorted.forEach(entry => {
    const config = WEATHER_CONFIG[entry.weather];
    const label = config?.label || entry.weather;
    if (!seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  });
  
  return labels.join(", ");
}

// Check for overlapping entries
const hasOverlap = (entries: WeatherEntry[], shift: "pagi" | "malam"): boolean => {
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];
      const aStart = timeToMinutes(a.start_time, shift);
      const aEnd = timeToMinutes(a.end_time, shift);
      const bStart = timeToMinutes(b.start_time, shift);
      const bEnd = timeToMinutes(b.end_time, shift);
      
      // Check overlap
      if (aStart < bEnd && aEnd > bStart) {
        return true;
      }
    }
  }
  return false;
};

// Open-Meteo API configuration - EXPORTED for use in bulk weather fetch
export const SITE_LOCATION = {
  lat: -2.243375,
  lng: 110.453229,
  name: "Sungai Jelayan, Kendawangan"
};

// Indonesia coordinate bounds for validation
const INDONESIA_BOUNDS = {
  lat: { min: -11, max: 6 },
  lng: { min: 95, max: 141 }
};

// Check if coordinates are within Indonesia
const isInIndonesia = (lat: number, lng: number): boolean => {
  return lat >= INDONESIA_BOUNDS.lat.min && 
         lat <= INDONESIA_BOUNDS.lat.max &&
         lng >= INDONESIA_BOUNDS.lng.min && 
         lng <= INDONESIA_BOUNDS.lng.max;
};

// Mapping WMO Weather Code to local weather conditions
// Reference: https://open-meteo.com/en/docs - WMO Weather interpretation codes
// UNTUK OPERASIONAL TAMBANG: Yang penting adalah HUJAN atau TIDAK HUJAN
// Code 0-3 (Clear/Cloudy/Overcast) = CERAH karena tidak ada hujan = operasional normal
// SIMPLIFIED: Hapus "mendung" - fog sekarang = cerah (tidak mengganggu operasional secara signifikan)
const mapWMOToWeather = (code: number): WeatherEntry["weather"] => {
  // WMO Weather Codes untuk operasional tambang:
  // 0-3: Clear to Overcast = cerah (cuaca baik untuk kerja)
  // 45-48: Fog = cerah (visibility concern tapi bukan hujan)
  if (code >= 0 && code <= 3) return 'cerah';
  if (code >= 45 && code <= 48) return 'cerah'; // Fog - tidak hujan
  if ((code >= 51 && code <= 55) || (code >= 61 && code <= 65) || (code >= 80 && code <= 82)) return 'hujan';
  if (code >= 95 && code <= 99) return 'hujan_lebat';
  return 'cerah'; // default - tidak hujan = cuaca baik
};

// NEW: Enhanced weather mapping that PRIORITIZES actual precipitation data
// UNTUK OPERASIONAL TAMBANG: Precipitation adalah data terukur yang paling akurat
// Jika tidak hujan (precip=0), maka Code 0-3 semuanya = CERAH (tidak mengganggu operasional)
// SIMPLIFIED: Hapus "mendung" - hanya 3 kategori cuaca
const mapWeatherWithPrecipitation = (
  code: number, 
  precipMm: number
): WeatherEntry["weather"] => {
  // PRIORITAS 1: Deteksi hujan berdasarkan precipitation aktual
  if (precipMm >= 5) return 'hujan_lebat';
  if (precipMm >= 0.1) return 'hujan';
  
  // PRIORITAS 2: Deteksi badai petir (bahaya meski tidak ada hujan terukur)
  if (code >= 95 && code <= 99) return 'hujan_lebat';
  
  // PRIORITAS 3: Semua kondisi tanpa hujan = CERAH (cuaca baik untuk operasional)
  // Code 0-3: Clear to Overcast = cerah
  // Code 45-48: Fog = cerah (tidak hujan, operasional bisa jalan)
  // Default: cerah
  return 'cerah';
};

// Helper function to format date as YYYY-MM-DD in local timezone (avoid UTC conversion)
const formatDateLocal = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Fetch weather from Open-Meteo API
// FIXED v2: Uses time→code mapping instead of direct array index for accurate data
// FIXED: For night shift (18:00-06:00), fetch 2 days to get accurate weather transitions
// NEW: Fetch precipitation data for credibility
export const fetchWeatherFromAPI = async (
  lat: number, 
  lng: number, 
  date: Date,
  shift: "pagi" | "malam"
): Promise<{ 
  entries: WeatherEntry[]; 
  source: string; 
  isHistorical: boolean;
  metadata: WeatherMetadata;
}> => {
  // CRITICAL FIX: Use local date format to avoid UTC timezone shift
  const dateStr = formatDateLocal(date);
  
  // For night shift, we need data from TWO days (current day 18:00-23:59 + next day 00:00-06:00)
  let endDateStr = dateStr;
  if (shift === 'malam') {
    const nextDay = new Date(date);
    nextDay.setDate(nextDay.getDate() + 1);
    endDateStr = formatDateLocal(nextDay);
  }
  
  // Determine which API endpoint to use based on date difference
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const selectedDay = new Date(date);
  selectedDay.setHours(0, 0, 0, 0);
  
  const daysDiff = Math.floor((selectedDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  
  // Determine if data is historical based on date AND shift timing
  // Ini penting untuk akurasi label data: Historis vs Prakiraan
  // FIX: Tanggal masa depan (daysDiff > 0) SELALU prakiraan
  let isHistorical: boolean;
  
  if (daysDiff > 0) {
    // Tanggal besok atau lebih → SELALU prakiraan
    isHistorical = false;
  } else if (daysDiff < -1) {
    // Lebih dari kemarin → SELALU historis
    isHistorical = true;
  } else if (daysDiff === -1) {
    // Kemarin
    if (shift === 'malam') {
      const now = new Date();
      const currentHour = now.getHours();
      // Shift malam kemarin belum selesai jika sekarang < 06:00
      isHistorical = currentHour >= 6;
    } else {
      isHistorical = true;
    }
  } else {
    // daysDiff === 0 (hari ini)
    const now = new Date();
    const currentHour = now.getHours();
    
    if (shift === 'pagi') {
      // Shift pagi sudah selesai jika sekarang >= 18:00
      isHistorical = currentHour >= 18;
    } else {
      // Shift malam hari ini: sudah lewat jika sekarang siang (06:00-18:00)
      isHistorical = currentHour >= 6 && currentHour < 18;
    }
  }
  
  // TIMEZONE: WIB (Asia/Jakarta) untuk Kendawangan, Ketapang, Kalimantan Barat
  const timezone = 'Asia/Jakarta';
  
  // UPDATED: Include precipitation and precipitation_probability in API call
  let url: string;
  if (daysDiff >= -7 && daysDiff <= 16) {
    // Within forecast API range: 7 days past + 16 days future
    url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=weather_code,precipitation,precipitation_probability&timezone=${timezone}&start_date=${dateStr}&end_date=${endDateStr}`;
  } else if (daysDiff < -7) {
    // Historical data - use CORRECT archive API endpoint for dates older than 7 days
    // CRITICAL FIX: Use archive-api.open-meteo.com instead of api.open-meteo.com
    url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&hourly=weather_code,precipitation,precipitation_probability&timezone=${timezone}&start_date=${dateStr}&end_date=${endDateStr}`;
  } else {
    // More than 16 days in the future - forecast not available
    throw new Error('Forecast tidak tersedia untuk tanggal lebih dari 16 hari ke depan');
  }
  
  console.log(`[Weather API] Fetching: ${url}`);
  console.log(`[Weather API] Date: ${dateStr}, End: ${endDateStr}, Shift: ${shift}, DaysDiff: ${daysDiff}`);
  
  // Fetch with retry logic (1 retry on failure)
  let response: Response;
  let retryCount = 0;
  const maxRetries = 1;
  
  while (true) {
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      break;
    } catch (fetchError) {
      if (retryCount < maxRetries) {
        retryCount++;
        console.warn(`[Weather API] Fetch attempt ${retryCount} failed, retrying...`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        continue;
      }
      throw new Error(`Network error: ${fetchError instanceof Error ? fetchError.message : 'Unknown error'}`);
    }
  }
  
  // Parse error response from API
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const reason = errorData.reason || response.statusText;
    console.error(`[Weather API] Error ${response.status}: ${reason}`);
    throw new Error(`API Error (${response.status}): ${reason}`);
  }
  
  const data = await response.json();
  
  if (!data.hourly?.weather_code || !data.hourly?.time) {
    throw new Error('Invalid weather data: missing hourly data');
  }
  
  // CRITICAL FIX v2: Create time→code map instead of using array index directly
  const timeArray: string[] = data.hourly.time;
  const weatherCodes: number[] = data.hourly.weather_code;
  const precipitationData: number[] = data.hourly.precipitation || [];
  const precipitationProbData: number[] = data.hourly.precipitation_probability || [];
  
  // Build maps from ISO time string to values
  const weatherMap = new Map<string, number>();
  const precipMap = new Map<string, number>();
  const precipProbMap = new Map<string, number>();
  
  timeArray.forEach((timeStr, index) => {
    // timeStr format: "2026-02-05T06:00"
    weatherMap.set(timeStr, weatherCodes[index]);
    if (precipitationData[index] !== undefined) {
      precipMap.set(timeStr, precipitationData[index]);
    }
    if (precipitationProbData[index] !== undefined) {
      precipProbMap.set(timeStr, precipitationProbData[index]);
    }
  });
  
  console.log(`[Weather API] Received ${timeArray.length} hourly data points`);
  console.log(`[Weather API] Time array sample:`, timeArray.slice(0, 5), '...');
  console.log(`[Weather API] Looking for: ${shift === 'pagi' 
    ? `${dateStr}T06:00 to ${dateStr}T17:00`
    : `${dateStr}T18:00 to ${endDateStr}T05:00`}`);
  
  // Group consecutive hours with same weather
  const entries: WeatherEntry[] = [];
  let currentWeather: WeatherEntry["weather"] | null = null;
  let currentStart: string | null = null;
  let currentPrecipTotal = 0;
  let currentPrecipProb = 0;
  let currentPrecipCount = 0;
  
  // Track precipitation periods for metadata
  const precipitationPeriods: { start: string; end: string; mm: number; probability: number }[] = [];
  let totalPrecipitation = 0;
  
  // Collect hourly data using time→code mapping (not index-based!)
  type HourlyDataPoint = { hour: number; weatherCode: number; precip: number; precipProb: number; dateKey: string };
  const hourlyData: HourlyDataPoint[] = [];
  
  if (shift === 'pagi') {
    // Day shift: 06:00 - 17:59 (12 hours before 18:00)
    for (let h = 6; h < 18; h++) {
      // Build the exact time key matching API format
      const timeKey = `${dateStr}T${h.toString().padStart(2, '0')}:00`;
      const weatherCode = weatherMap.get(timeKey);
      const precip = precipMap.get(timeKey) ?? 0;
      const precipProb = precipProbMap.get(timeKey) ?? 0;
      
      hourlyData.push({
        hour: h,
        weatherCode: weatherCode ?? 3, // default to mendung if not found
        precip,
        precipProb,
        dateKey: dateStr
      });
      
      totalPrecipitation += precip;
      
      if (weatherCode === undefined) {
        console.warn(`[Weather API] No data found for ${timeKey}`);
      }
    }
  } else {
    // Night shift: 18:00-23:59 from day 1, 00:00-05:59 from day 2
    // Day 1 hours: 18:00-23:00
    for (let h = 18; h < 24; h++) {
      const timeKey = `${dateStr}T${h.toString().padStart(2, '0')}:00`;
      const weatherCode = weatherMap.get(timeKey);
      const precip = precipMap.get(timeKey) ?? 0;
      const precipProb = precipProbMap.get(timeKey) ?? 0;
      
      hourlyData.push({
        hour: h,
        weatherCode: weatherCode ?? 3,
        precip,
        precipProb,
        dateKey: dateStr
      });
      
      totalPrecipitation += precip;
      
      if (weatherCode === undefined) {
        console.warn(`[Weather API] No data found for ${timeKey}`);
      }
    }
    // Day 2 hours: 00:00-05:00
    for (let h = 0; h < 6; h++) {
      const timeKey = `${endDateStr}T${h.toString().padStart(2, '0')}:00`;
      const weatherCode = weatherMap.get(timeKey);
      const precip = precipMap.get(timeKey) ?? 0;
      const precipProb = precipProbMap.get(timeKey) ?? 0;
      
      hourlyData.push({
        hour: h,
        weatherCode: weatherCode ?? 3,
        precip,
        precipProb,
        dateKey: endDateStr
      });
      
      totalPrecipitation += precip;
      
      if (weatherCode === undefined) {
        console.warn(`[Weather API] No data found for ${timeKey}`);
      }
    }
  }

  // Validate that we got at least some data
  const foundDataCount = hourlyData.filter(h => h.weatherCode !== 3 || weatherMap.has(
    `${h.dateKey}T${h.hour.toString().padStart(2, '0')}:00`
  )).length;
  
  console.log(`[Weather API] Found data for ${foundDataCount}/${hourlyData.length} hours`);
  console.log(`[Weather API] Processing hours:`, 
    hourlyData.map(h => `${h.hour}:00=code${h.weatherCode}`).join(', '));
  console.log(`[Weather API] Total precipitation: ${totalPrecipitation.toFixed(1)}mm`);

  // Process hourly data into weather entries with precipitation
  // UPDATED: Use mapWeatherWithPrecipitation to prioritize actual precipitation data
  for (const { hour, weatherCode, precip, precipProb } of hourlyData) {
    // Use new precipitation-aware mapping instead of code-only mapping
    const mappedWeather = mapWeatherWithPrecipitation(weatherCode, precip);
    const timeStr = `${hour.toString().padStart(2, '0')}:00`;
    
    // Track precipitation periods (any hour with precip > 0)
    if (precip > 0) {
      const lastPeriod = precipitationPeriods[precipitationPeriods.length - 1];
      const nextHour = `${((hour + 1) % 24).toString().padStart(2, '0')}:00`;
      
      if (lastPeriod && lastPeriod.end === timeStr) {
        // Extend existing period
        lastPeriod.end = nextHour;
        lastPeriod.mm += precip;
        lastPeriod.probability = Math.max(lastPeriod.probability, precipProb);
      } else {
        // Start new period
        precipitationPeriods.push({
          start: timeStr,
          end: nextHour,
          mm: precip,
          probability: precipProb
        });
      }
    }
    
    if (currentWeather !== mappedWeather) {
      // Save previous entry with averaged precipitation
      if (currentWeather && currentStart) {
        entries.push({
          id: `entry-${entries.length}`,
          weather: currentWeather,
          start_time: currentStart,
          end_time: timeStr,
          precipitation_mm: currentPrecipTotal,
          precipitation_probability: currentPrecipCount > 0 ? Math.round(currentPrecipProb / currentPrecipCount) : 0,
        });
      }
      currentWeather = mappedWeather;
      currentStart = timeStr;
      currentPrecipTotal = precip;
      currentPrecipProb = precipProb;
      currentPrecipCount = 1;
    } else {
      // Accumulate precipitation data
      currentPrecipTotal += precip;
      currentPrecipProb += precipProb;
      currentPrecipCount++;
    }
  }
  
  // Close the last entry
  if (currentWeather && currentStart) {
    const finalHour = shift === 'pagi' ? '18:00' : '06:00';
    entries.push({
      id: `entry-${entries.length}`,
      weather: currentWeather,
      start_time: currentStart,
      end_time: finalHour,
      precipitation_mm: currentPrecipTotal,
      precipitation_probability: currentPrecipCount > 0 ? Math.round(currentPrecipProb / currentPrecipCount) : 0,
    });
  }
  
  // If no entries (API didn't return data for those hours), create single entry with cerah (default)
  if (entries.length === 0) {
    console.warn('[Weather API] No weather entries generated, falling back to default (cerah)');
    entries.push({
      id: 'entry-0',
      weather: 'cerah',
      start_time: shift === 'pagi' ? '06:00' : '18:00',
      end_time: shift === 'pagi' ? '18:00' : '06:00',
      precipitation_mm: 0,
      precipitation_probability: 0,
    });
  }
  
  console.log(`[Weather API] Generated ${entries.length} weather entries:`, 
    entries.map(e => `${e.weather} ${e.start_time}-${e.end_time} (${e.precipitation_mm?.toFixed(1) || 0}mm)`).join(', '));
  
  // Generate verification URL for Open-Meteo interactive page
  // This URL will open the Open-Meteo docs with pre-filled parameters showing the same data
  const verificationUrl = isHistorical
    ? `https://open-meteo.com/en/docs/historical-weather-api#latitude=${lat}&longitude=${lng}&start_date=${dateStr}&end_date=${endDateStr}&hourly=weather_code,precipitation,precipitation_probability&timezone=Asia%2FJakarta`
    : `https://open-meteo.com/en/docs#latitude=${lat}&longitude=${lng}&hourly=weather_code,precipitation,precipitation_probability&timezone=Asia%2FJakarta&forecast_days=16`;
  
  // Build metadata for credibility panel
  const metadata: WeatherMetadata = {
    source: 'Open-Meteo API',
    locationName: SITE_LOCATION.name,
    coordinates: { lat, lng },
    fetchedAt: new Date(),
    isHistorical,
    dateStr,
    shift,
    totalPrecipitation,
    precipitationPeriods,
    apiUrl: url, // Store the actual API URL used
    verificationUrl, // Store verification URL
  };
  
  return { entries, source: SITE_LOCATION.name, isHistorical, metadata };
};

export function WeatherTimeline({ 
  entries, 
  onEntriesChange, 
  shift, 
  readOnly = false,
  onWeatherSourceChange,
  onWeatherMetadataChange,
  selectedDate = new Date()
}: WeatherTimelineProps) {
  const timeOptions = generateTimeOptions(shift);
  const defaultStart = shift === "pagi" ? "06:00" : "18:00";
  const defaultEnd = shift === "pagi" ? "18:00" : "06:00";
  
  // Loading states for auto-fetch
  const [isAutoFetching, setIsAutoFetching] = useState(false);
  const [isGPSFetching, setIsGPSFetching] = useState(false);
  const [weatherSource, setWeatherSource] = useState<string>("");
  const [weatherMetadata, setWeatherMetadata] = useState<WeatherMetadata | null>(null);
  const [showCredibilityPanel, setShowCredibilityPanel] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  
  // Check for overlaps
  const hasOverlapError = useMemo(() => hasOverlap(entries, shift), [entries, shift]);
  
  const addEntry = () => {
    // If entries are empty, auto-fetch from Jelayan first
    if (entries.length === 0) {
      handleAutoFetch();
      return;
    }
    
    // Get next available time slot
    const newStart = getNextAvailableTime(entries, shift);
    
    const newEntry: WeatherEntry = {
      id: `entry-${Date.now()}`,
      weather: "cerah",
      start_time: newStart,
      end_time: defaultEnd,
    };
    onEntriesChange([...entries, newEntry]);
  };
  
  const updateEntry = (id: string, field: keyof WeatherEntry, value: string) => {
    const updated = entries.map(e => 
      e.id === id ? { ...e, [field]: value } : e
    );
    onEntriesChange(updated);
  };
  
  const removeEntry = (id: string) => {
    onEntriesChange(entries.filter(e => e.id !== id));
  };
  
  // Calculate summary
  const summary = calculateWeatherSummary(entries, shift);
  const totalHours = Object.values(summary).reduce((a, b) => a + b, 0);
  
  // Quick actions
  const setAllWeather = (weather: WeatherEntry["weather"]) => {
    onEntriesChange([{
      id: "entry-0",
      weather,
      start_time: defaultStart,
      end_time: defaultEnd,
    }]);
    setWeatherSource("Manual");
    onWeatherSourceChange?.("Manual");
  };
  
  // Format date for source display
  const formatDateForSource = (d: Date): string => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };
  
  // Determine data type label with accurate historical/forecast detection
  const getDataTypeLabel = useCallback((isHistoricalFromAPI: boolean): string => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selected = new Date(selectedDate);
    selected.setHours(0, 0, 0, 0);
    
    const daysDiff = Math.floor((selected.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    
    // Tanggal kemarin atau sebelumnya → biasanya historis
    // SPECIAL CASE: shift malam kemarin masih berjalan jika sekarang < 06:00
    if (daysDiff < 0) {
      if (daysDiff === -1 && shift === 'malam') {
        const now = new Date();
        const currentHour = now.getHours();
        if (currentHour < 6) {
          // Shift malam kemarin masih berlangsung (18:00 kemarin s/d 06:00 hari ini)
          return `(Historis s/d ${currentHour.toString().padStart(2, '0')}:00 + Prakiraan)`;
        }
      }
      return '(Historis)';
    }
    
    // Tanggal besok atau setelahnya → pasti prakiraan
    if (daysDiff > 0) {
      return '(Prakiraan)';
    }
    
    // Tanggal hari ini - cek jam sekarang vs jam shift
    const now = new Date();
    const currentHour = now.getHours();
    
    if (shift === 'pagi') {
      // Shift pagi: 06:00 - 18:00
      if (currentHour >= 18) {
        // Shift pagi sudah selesai
        return '(Historis)';
      } else if (currentHour >= 6) {
        // Shift pagi sedang berjalan
        return `(Historis s/d ${currentHour}:00 + Prakiraan)`;
      } else {
        // Belum mulai shift pagi
        return '(Prakiraan)';
      }
    } else {
      // Shift malam: 18:00 - 06:00 (besok)
      if (currentHour >= 18) {
        // Shift malam sedang berjalan (malam ini)
        return `(Historis s/d ${currentHour}:00 + Prakiraan)`;
      } else if (currentHour >= 6) {
        // Shift malam kemarin sudah selesai
        return '(Historis)';
      } else {
        // Shift malam sedang berjalan (dini hari)
        return `(Historis s/d ${currentHour}:00 + Prakiraan)`;
      }
    }
  }, [selectedDate, shift]);

  // Auto-fetch from Open-Meteo API with fixed location + localStorage cache
  const handleAutoFetch = useCallback(async (bypassCache = false) => {
    // Validate selectedDate is a valid Date object
    let validDate: Date;
    try {
      validDate = selectedDate instanceof Date && !isNaN(selectedDate.getTime()) 
        ? selectedDate 
        : new Date(selectedDate);
      if (isNaN(validDate.getTime())) {
        console.error('[Weather] Invalid selectedDate:', selectedDate);
        alert('Tanggal tidak valid. Silakan refresh halaman.');
        return;
      }
    } catch (err) {
      console.error('[Weather] Failed to parse selectedDate:', selectedDate, err);
      alert('Tanggal tidak valid. Silakan refresh halaman.');
      return;
    }

    // Check localStorage cache first (15-minute TTL)
    const dateStr = formatDateLocal(validDate);
    const cacheKey = `weather_cache_${dateStr}_${shift}_jelayan`;
    if (!bypassCache) {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
           const { entries: cachedEntries, source: cachedSource, metadata: cachedMetadata, timestamp } = JSON.parse(cached);
           const ageMs = Date.now() - timestamp;
           if (ageMs < 15 * 60 * 1000) { // 15 minutes TTL
             onEntriesChange(cachedEntries);
             setWeatherSource(cachedSource);
             if (cachedMetadata?.fetchedAt && !(cachedMetadata.fetchedAt instanceof Date)) {
               cachedMetadata.fetchedAt = new Date(cachedMetadata.fetchedAt);
             }
             setWeatherMetadata(cachedMetadata);
            onWeatherSourceChange?.(cachedSource);
            onWeatherMetadataChange?.(cachedMetadata);
            setShowCredibilityPanel(true);
            setIsAutoFetching(false);
            return;
          }
        }
      } catch {} // ignore cache errors
    }
    
    setIsAutoFetching(true);
    try {
      const result = await fetchWeatherFromAPI(
        SITE_LOCATION.lat, 
        SITE_LOCATION.lng, 
        validDate, 
        shift
      );
      onEntriesChange(result.entries);
      
      // Enhanced source string with API name, location, date, and accurate data type
      const dataType = getDataTypeLabel(result.isHistorical);
      const dateDisplay = formatDateForSource(validDate);
      const shiftLabel = shift === 'pagi' ? 'Shift Pagi' : 'Shift Malam';
      const source = `API Open-Meteo • ${SITE_LOCATION.name} • ${dateDisplay} ${shiftLabel} • ${dataType}`;
      
      setWeatherSource(source);
      setWeatherMetadata(result.metadata);
      onWeatherSourceChange?.(source);
      onWeatherMetadataChange?.(result.metadata);
      setShowCredibilityPanel(true);
      
      // Save to localStorage cache
      try {
        localStorage.setItem(cacheKey, JSON.stringify({
          entries: result.entries,
          source,
          metadata: result.metadata,
          timestamp: Date.now(),
        }));
      } catch {} // ignore cache write errors
    } catch (error) {
      console.error('Auto-fetch weather failed:', error);
      // JANGAN fallback ke mendung otomatis - biarkan user pilih manual
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      // Set source to indicate API error
      const errorSource = `Manual (API error: ${errorMessage})`;
      setWeatherSource(errorSource);
      setWeatherMetadata(null);
      onWeatherSourceChange?.(errorSource);
      onWeatherMetadataChange?.(null);
      
      // Show toast notification with specific error
      alert(`Gagal mengambil data cuaca: ${errorMessage}\n\nSilakan pilih cuaca secara manual menggunakan tombol di bawah.`);
      
      // TIDAK mengubah entries - biarkan user pilih sendiri
    } finally {
      setIsAutoFetching(false);
    }
  }, [selectedDate, shift, onEntriesChange, onWeatherSourceChange, onWeatherMetadataChange, getDataTypeLabel]);

  // GPS-based fetch
  const handleGPSFetch = useCallback(async () => {
    if (!navigator.geolocation) {
      alert('Browser tidak mendukung geolokasi');
      return;
    }
    
    setIsGPSFetching(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0
        });
      });
      
      const { latitude, longitude } = position.coords;
      const dateDisplay = formatDateForSource(selectedDate);
      const shiftLabel = shift === 'pagi' ? 'Shift Pagi' : 'Shift Malam';
      
      // Validate if coordinates are in Indonesia
      if (!isInIndonesia(latitude, longitude)) {
        // Fallback to default Sungai Jelayan location
        console.warn(`GPS coordinates (${latitude}, ${longitude}) outside Indonesia, using default location`);
        const result = await fetchWeatherFromAPI(
          SITE_LOCATION.lat, 
          SITE_LOCATION.lng, 
          selectedDate, 
          shift
        );
        onEntriesChange(result.entries);
        
        const dataType = getDataTypeLabel(result.isHistorical);
        const source = `API Open-Meteo • GPS Fallback ke ${SITE_LOCATION.name} • ${dateDisplay} ${shiftLabel} • ${dataType}`;
        setWeatherSource(source);
        setWeatherMetadata(result.metadata);
        onWeatherSourceChange?.(source);
        onWeatherMetadataChange?.(result.metadata);
        setShowCredibilityPanel(true);
        alert('Koordinat GPS di luar Indonesia. Menggunakan lokasi default Sungai Jelayan.');
      } else {
        const result = await fetchWeatherFromAPI(latitude, longitude, selectedDate, shift);
        onEntriesChange(result.entries);
        
        // Update metadata with actual GPS coordinates
        const gpsMetadata: WeatherMetadata = {
          ...result.metadata,
          locationName: `GPS (${latitude.toFixed(4)}°, ${longitude.toFixed(4)}°)`,
          coordinates: { lat: latitude, lng: longitude },
        };
        
        // Enhanced source with coordinates and accurate data type
        const dataType = getDataTypeLabel(result.isHistorical);
        const source = `API Open-Meteo • GPS (${latitude.toFixed(4)}°, ${longitude.toFixed(4)}°) • ${dateDisplay} ${shiftLabel} • ${dataType}`;
        setWeatherSource(source);
        setWeatherMetadata(gpsMetadata);
        onWeatherSourceChange?.(source);
        onWeatherMetadataChange?.(gpsMetadata);
        setShowCredibilityPanel(true);
      }
    } catch (error) {
      console.error('GPS fetch failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      // Check if it's a GPS error or API error
      if (errorMessage.includes('API') || errorMessage.includes('Network') || errorMessage.includes('Forecast')) {
        // API error - show specific message and don't fallback
        const errorSource = `Manual (GPS API error: ${errorMessage})`;
        setWeatherSource(errorSource);
        setWeatherMetadata(null);
        onWeatherSourceChange?.(errorSource);
        onWeatherMetadataChange?.(null);
        alert(`Gagal mengambil data cuaca via GPS: ${errorMessage}\n\nSilakan pilih cuaca secara manual.`);
      } else {
        // GPS permission/hardware error
        alert('Gagal mendapatkan lokasi GPS. Pastikan izin lokasi aktif.');
      }
      
      // TIDAK mengubah entries - biarkan user pilih sendiri
    } finally {
      setIsGPSFetching(false);
    }
  }, [selectedDate, shift, onEntriesChange, onWeatherSourceChange, onWeatherMetadataChange, getDataTypeLabel]);
  
  // Calculate timeline bar segments
  const getTimelineSegments = () => {
    if (entries.length === 0) return [];
    
    const shiftStart = shift === "pagi" ? 6 * 60 : 18 * 60; // in minutes
    const totalShiftMinutes = 12 * 60;
    
    return entries.map(entry => {
      const startMinutes = timeToMinutes(entry.start_time, shift);
      const endMinutes = timeToMinutes(entry.end_time, shift);
      
      const startOffset = Math.max(0, (startMinutes - shiftStart) / totalShiftMinutes * 100);
      const width = Math.min(100 - startOffset, (endMinutes - startMinutes) / totalShiftMinutes * 100);
      
      return {
        ...entry,
        left: startOffset,
        width: Math.max(width, 0),
      };
    });
  };

  // Get available time options (filter out occupied times for start)
  const getAvailableStartTimes = (entryId: string) => {
    const occupiedSlots = getOccupiedSlots(entries, entryId, shift);
    return timeOptions.map(time => ({
      time,
      disabled: isTimeOccupied(time, occupiedSlots, shift),
    }));
  };

  // Get available end times for a given start
  const getAvailableEndTimes = (entryId: string, startTime: string) => {
    const startMinutes = timeToMinutes(startTime, shift);
    const occupiedSlots = getOccupiedSlots(entries, entryId, shift);
    
    return timeOptions.map(time => {
      const endMinutes = timeToMinutes(time, shift);
      // End must be after start
      if (endMinutes <= startMinutes && !(shift === "malam" && endMinutes < 18 * 60 && startMinutes >= 18 * 60)) {
        return { time, disabled: true };
      }
      // Check if this would create overlap
      const wouldOverlap = occupiedSlots.some(slot => 
        startMinutes < slot.end && endMinutes > slot.start
      );
      return { time, disabled: wouldOverlap };
    });
  };
  
  return (
    <Card className="glass">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <CloudSun className="h-5 w-5 text-primary" />
            Cuaca
            {hasOverlapError && (
              <Badge variant="destructive" className="ml-2 text-xs">
                <AlertTriangle className="h-3 w-3 mr-1" />
                Waktu Tumpang Tindih!
              </Badge>
            )}
          </CardTitle>
          {!readOnly && (
            <div className="flex items-center gap-1 flex-wrap">
              {/* Refresh button - only show when we already have API data */}
              {weatherMetadata && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs gap-1"
                  onClick={() => handleAutoFetch(true)}
                  disabled={isAutoFetching || isGPSFetching}
                  title="Refresh data cuaca dari API"
                >
                  {isAutoFetching ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <svg className="h-3 w-3" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                      <path d="M21 3v5h-5" />
                      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                      <path d="M3 21v-5h5" />
                    </svg>
                  )}
                </Button>
              )}
              {/* Auto-fetch buttons */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs gap-1"
                onClick={() => handleAutoFetch(false)}
                disabled={isAutoFetching || isGPSFetching}
                title={`Ambil cuaca otomatis dari lokasi tambang ${SITE_LOCATION.name}`}
              >
                {isAutoFetching ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Zap className="h-3 w-3" />
                )}
                Jelayan
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2"
                onClick={handleGPSFetch}
                disabled={isAutoFetching || isGPSFetching}
                title="Ambil cuaca berdasarkan lokasi GPS perangkat Anda"
              >
                {isGPSFetching ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <MapPin className="h-3 w-3" />
                )}
              </Button>
              <div className="w-px h-5 bg-border mx-1" />
              {Object.entries(WEATHER_CONFIG).slice(0, 4).map(([key, config]) => {
                const Icon = config.icon;
                return (
                  <Button
                    type="button"
                    key={key}
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2"
                    title={`Set semua ${config.label}`}
                    onClick={() => setAllWeather(key as WeatherEntry["weather"])}
                  >
                    <Icon className={cn("h-4 w-4", config.color)} />
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Visual Timeline Bar */}
        {entries.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{shift === "pagi" ? "06:00" : "18:00"}</span>
              <span>{shift === "pagi" ? "12:00" : "00:00"}</span>
              <span>{shift === "pagi" ? "18:00" : "06:00"}</span>
            </div>
            <div className={cn(
              "relative h-8 bg-muted rounded-lg overflow-hidden border",
              hasOverlapError && "border-destructive"
            )}>
              {getTimelineSegments().map((segment, idx) => {
                const config = WEATHER_CONFIG[segment.weather];
                const Icon = config.icon;
                return (
                  <div
                    key={segment.id}
                    className={cn(
                      "absolute top-0 h-full flex items-center justify-center transition-all",
                      config.barColor
                    )}
                    style={{
                      left: `${segment.left}%`,
                      width: `${segment.width}%`,
                    }}
                    title={`${config.label}: ${segment.start_time} - ${segment.end_time}`}
                  >
                    {segment.width > 8 && (
                      <Icon className="h-4 w-4 text-white drop-shadow-sm" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Entries List */}
        {entries.length === 0 ? (
          <div className="text-center py-4 text-muted-foreground">
            <CloudSun className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Belum ada data cuaca</p>
            <p className="text-xs">Klik tombol di bawah untuk menambah</p>
          </div>
        ) : (
          <div className="space-y-2">
            {entries.map((entry, index) => {
              const config = WEATHER_CONFIG[entry.weather];
              const Icon = config.icon;
              const duration = calculateDuration(entry.start_time, entry.end_time, shift);
              const availableStartTimes = getAvailableStartTimes(entry.id);
              const availableEndTimes = getAvailableEndTimes(entry.id, entry.start_time);
              
              return (
                <div 
                  key={entry.id}
                  className={cn(
                    "flex flex-col sm:flex-row sm:flex-nowrap items-start sm:items-center gap-2 p-3 rounded-lg border transition-all",
                    config.gradient, "border-transparent"
                  )}
                >
                  {/* Top row: Weather select + duration + delete */}
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    {/* Weather Select */}
                    {readOnly ? (
                      <span className="font-medium">{config.label}</span>
                    ) : (
                      <Select
                        value={entry.weather}
                        onValueChange={(v) => updateEntry(entry.id, "weather", v)}
                      >
                        <SelectTrigger className="w-28 sm:w-32 h-8 bg-background/50">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(WEATHER_CONFIG).map(([key, cfg]) => {
                            const WIcon = cfg.icon;
                            return (
                              <SelectItem key={key} value={key}>
                                <span className="flex items-center gap-2">
                                  <WIcon className={cn("h-4 w-4", cfg.color)} />
                                  {cfg.label}
                                </span>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    )}
                    
                    {/* Duration Badge - visible on mobile in top row */}
                    <Badge variant="secondary" className="text-xs font-mono sm:hidden">
                      {duration.toFixed(1)}j
                    </Badge>
                    
                    {/* Precipitation Badge - mobile */}
                    {entry.precipitation_mm !== undefined && entry.precipitation_mm > 0 && (
                      <Badge 
                        variant="outline" 
                        className={cn(
                          "text-xs font-mono gap-1 sm:hidden",
                          entry.precipitation_mm >= 5 
                            ? "border-destructive/50 text-destructive bg-destructive/10" 
                            : "border-primary/50 text-primary bg-primary/10"
                        )}
                      >
                        <Droplets className="h-3 w-3" />
                        {entry.precipitation_mm.toFixed(1)}mm
                      </Badge>
                    )}
                    
                    <div className="flex-1" />
                    
                    {/* Delete - mobile */}
                    {!readOnly && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive sm:hidden"
                        onClick={() => removeEntry(entry.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  
                  {/* Time Range - stacked on mobile */}
                  <div className="flex items-center gap-1 w-full sm:w-auto sm:flex-1 sm:min-w-0">
                    {readOnly ? (
                      <span className="text-sm text-muted-foreground">
                        {entry.start_time} - {entry.end_time}
                      </span>
                    ) : (
                      <>
                        <Select
                          value={entry.start_time}
                          onValueChange={(v) => updateEntry(entry.id, "start_time", v)}
                        >
                          <SelectTrigger className="w-[72px] sm:w-20 h-8 bg-background/50">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableStartTimes.map(({ time, disabled }) => (
                              <SelectItem 
                                key={time} 
                                value={time}
                                disabled={disabled}
                                className={disabled ? "opacity-50" : ""}
                              >
                                {time}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <span className="text-muted-foreground">-</span>
                        <Select
                          value={entry.end_time}
                          onValueChange={(v) => updateEntry(entry.id, "end_time", v)}
                        >
                          <SelectTrigger className="w-[72px] sm:w-20 h-8 bg-background/50">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableEndTimes.map(({ time, disabled }) => (
                              <SelectItem 
                                key={time} 
                                value={time}
                                disabled={disabled}
                                className={disabled ? "opacity-50" : ""}
                              >
                                {time}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </>
                    )}
                  </div>
                  
                  {/* Duration Badge - desktop only (shown in top row on mobile) */}
                  <Badge variant="secondary" className="text-xs font-mono hidden sm:inline-flex">
                    {duration.toFixed(1)}j
                  </Badge>
                  
                  {/* Precipitation Badge - desktop only */}
                  {entry.precipitation_mm !== undefined && entry.precipitation_mm > 0 && (
                    <Badge 
                      variant="outline" 
                      className={cn(
                        "text-xs font-mono gap-1 hidden sm:inline-flex",
                        entry.precipitation_mm >= 5 
                          ? "border-destructive/50 text-destructive bg-destructive/10" 
                          : "border-primary/50 text-primary bg-primary/10"
                      )}
                      title={`Curah hujan: ${entry.precipitation_mm.toFixed(1)}mm${entry.precipitation_probability ? ` (prob. ${entry.precipitation_probability}%)` : ''}`}
                    >
                      <Droplets className="h-3 w-3" />
                      {entry.precipitation_mm.toFixed(1)}mm
                    </Badge>
                  )}
                  
                  {/* Delete - desktop only */}
                  {!readOnly && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive hidden sm:inline-flex"
                      onClick={() => removeEntry(entry.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        
        {/* Add Button */}
        {!readOnly && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={addEntry}
          >
            <Plus className="h-4 w-4 mr-2" />
            Tambah Kondisi Cuaca
          </Button>
        )}
        
        {/* Summary */}
        {entries.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 pt-2 border-t">
            <div className="flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Ringkasan:</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1 sm:gap-2">
              {Object.entries(summary).map(([weather, hours]) => {
                const config = WEATHER_CONFIG[weather as keyof typeof WEATHER_CONFIG];
                if (!config) return null;
                const Icon = config.icon;
                return (
                  <Badge key={weather} variant="outline" className="text-xs gap-1 w-fit">
                    <Icon className={cn("h-3 w-3", config.color)} />
                    {config.label}: {hours.toFixed(1)}j
                  </Badge>
                );
              })}
              <span className="text-xs text-muted-foreground">
                (Total: {totalHours.toFixed(1)} jam)
              </span>
            </div>
          </div>
        )}
        
        {/* Weather Source Info - Clickable to show credibility panel */}
        {weatherSource && (
          <div className="space-y-2">
            <button
              type="button"
              className="w-full flex items-center justify-between gap-2 text-xs text-muted-foreground bg-muted/50 hover:bg-muted/70 rounded-md px-3 py-2 transition-colors"
              onClick={() => setShowCredibilityPanel(!showCredibilityPanel)}
            >
              <div className="flex items-center gap-2">
                <MapPin className="h-3 w-3" />
                <span>Sumber: {weatherSource.includes('Open-Meteo') ? (
                  <a 
                    href="https://open-meteo.com" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-primary hover:underline inline-flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Open-Meteo API <ExternalLink className="h-3 w-3" />
                  </a>
                ) : weatherSource}</span>
              </div>
              {weatherMetadata && (
                showCredibilityPanel ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
              )}
            </button>
            
            {/* Credibility Panel - Detailed weather source info */}
            {showCredibilityPanel && weatherMetadata && (
              <div className="bg-muted/30 rounded-lg p-4 space-y-3 border">
                <h4 className="font-medium text-sm flex items-center gap-2">
                  📊 Detail Sumber Data Cuaca
                </h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* API Source */}
                  <div className="flex items-start gap-2">
                    <span className="text-muted-foreground">🔗</span>
                    <div>
                      <span className="text-muted-foreground">API: </span>
                      <a 
                        href="https://open-meteo.com/en/docs" 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-primary hover:underline inline-flex items-center gap-1"
                      >
                        Open-Meteo <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                  
                  {/* Location */}
                  <div className="flex items-start gap-2">
                    <span className="text-muted-foreground">📍</span>
                    <div>
                      <span className="text-muted-foreground">Lokasi: </span>
                      <span>{weatherMetadata.locationName}</span>
                    </div>
                  </div>
                  
                  {/* Coordinates */}
                  <div className="flex items-start gap-2">
                    <span className="text-muted-foreground">🌐</span>
                    <div>
                      <span className="text-muted-foreground">Koordinat: </span>
                      <span>{weatherMetadata.coordinates.lat.toFixed(4)}°, {weatherMetadata.coordinates.lng.toFixed(4)}°</span>
                    </div>
                  </div>
                  
                  {/* Date & Shift */}
                  <div className="flex items-start gap-2">
                    <span className="text-muted-foreground">📅</span>
                    <div>
                      <span className="text-muted-foreground">Tanggal: </span>
                      <span>{weatherMetadata.dateStr}, {weatherMetadata.shift === 'pagi' ? 'Shift Pagi' : 'Shift Malam'}</span>
                    </div>
                  </div>
                  
                  {/* Data Type */}
                  <div className="flex items-start gap-2">
                    <span className="text-muted-foreground">📊</span>
                    <div>
                      <span className="text-muted-foreground">Tipe Data: </span>
                      <span>{weatherMetadata.isHistorical ? 'Data Historis' : 'Prakiraan Cuaca'}</span>
                    </div>
                  </div>
                  
                  {/* Fetch Time */}
                  <div className="flex items-start gap-2">
                    <span className="text-muted-foreground">🕐</span>
                    <div>
                      <span className="text-muted-foreground">Diambil: </span>
                      <span>{weatherMetadata.fetchedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span>
                    </div>
                  </div>
                </div>
                
                {/* Verification Button - Direct link to Open-Meteo with same data */}
                <div className="mt-3 pt-3 border-t">
                  <a
                    href={weatherMetadata.verificationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground hover:bg-primary/90 rounded-md text-sm font-medium transition-colors"
                  >
                    <Search className="h-4 w-4" />
                    Verifikasi Data di Open-Meteo
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <p className="text-xs text-muted-foreground mt-2 text-center">
                    Klik untuk melihat data cuaca yang sama di website sumber
                  </p>
                </div>
                
                {/* API URL Display with Copy Button */}
                <div className="mt-3 pt-3 border-t">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      📋 URL API yang Digunakan:
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        navigator.clipboard.writeText(weatherMetadata.apiUrl);
                        setCopiedUrl(true);
                        setTimeout(() => setCopiedUrl(false), 2000);
                      }}
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="h-3 w-3 mr-1 text-primary" />
                          Tersalin!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 mr-1" />
                          Salin
                        </>
                      )}
                    </Button>
                  </div>
                  <div className="bg-muted/50 rounded-md p-2 break-all text-xs font-mono text-muted-foreground">
                    {weatherMetadata.apiUrl}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Paste URL ini di browser untuk melihat data JSON mentah
                  </p>
                </div>
                
                {/* Precipitation Details */}
                {weatherMetadata.totalPrecipitation > 0 && (
                  <div className="mt-3 pt-3 border-t">
                    <div className="flex items-center gap-2 mb-2">
                      <Droplets className="h-4 w-4 text-primary" />
                      <span className="font-medium text-sm">Detail Curah Hujan</span>
                    </div>
                    <div className="space-y-1 text-xs">
                      {weatherMetadata.precipitationPeriods.map((period, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-muted-foreground">
                          <span>•</span>
                          <span>{period.start} - {period.end}: </span>
                          <span className="text-foreground font-medium">{period.mm.toFixed(1)}mm</span>
                          <span className="text-muted-foreground">(prob. {period.probability}%)</span>
                        </div>
                      ))}
                      <div className="flex items-center gap-2 pt-1 font-medium">
                        <span>Total:</span>
                        <span className="text-primary">{weatherMetadata.totalPrecipitation.toFixed(1)}mm</span>
                      </div>
                    </div>
                  </div>
                )}
                
                {weatherMetadata.totalPrecipitation === 0 && (
                  <div className="mt-3 pt-3 border-t text-xs text-muted-foreground flex items-center gap-2">
                    <Droplets className="h-4 w-4" />
                    <span>Tidak ada curah hujan tercatat pada periode ini</span>
                  </div>
                )}
                
                {/* Disclaimer - Data Accuracy Warning */}
                <div className="mt-3 pt-3 border-t bg-destructive/10 border-destructive/30 rounded-md p-3">
                  <div className="flex items-start gap-2 text-xs">
                    <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                    <div className="space-y-1">
                      <p className="font-medium text-destructive">
                        ⚠️ Catatan Penting tentang Akurasi Data
                      </p>
                      <p className="text-muted-foreground">
                        {weatherMetadata.isHistorical 
                          ? 'Data historis dari Open-Meteo berdasarkan model cuaca reanalysis. Bisa berbeda dari kondisi aktual di lapangan, terutama untuk hujan ringan atau cuaca lokal.'
                          : 'Data ini adalah PRAKIRAAN cuaca. Prakiraan bisa berbeda dari kondisi aktual di lapangan. Untuk akurasi lebih tinggi, gunakan pengamatan langsung.'
                        }
                      </p>
                      <p className="text-primary font-medium pt-1">
                        💡 Jika cuaca di lapangan berbeda, Anda bisa edit manual menggunakan tombol cuaca di atas.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
