import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import { WEATHER_OPTIONS } from "@/types/operationLog";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { Filter, X, CalendarIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export interface OperationLogFilters {
  shift?: "pagi" | "malam";
  weather?: string;
  pitLocation?: string;
  startDate?: Date;
  endDate?: Date;
}

interface OperationLogFilterProps {
  filters: OperationLogFilters;
  onFiltersChange: (filters: OperationLogFilters) => void;
  onClear: () => void;
}

export function OperationLogFilter({
  filters,
  onFiltersChange,
  onClear,
}: OperationLogFilterProps) {
  const [open, setOpen] = useState(false);
  const [startDateOpen, setStartDateOpen] = useState(false);
  const [endDateOpen, setEndDateOpen] = useState(false);
  const [pitLocations, setPitLocations] = useState<string[]>([]);
  const [pitSearch, setPitSearch] = useState("");

  const activeFiltersCount = Object.values(filters).filter(Boolean).length;

  // Fetch pit locations from DB sorted by last_used_at
  useEffect(() => {
    const fetchPitLocations = async () => {
      const { data } = await supabase
        .from('pit_locations' as any)
        .select('name')
        .order('last_used_at', { ascending: false })
        .limit(50);
      if (data) {
        const unique = [...new Set((data as any[]).map((d: any) => d.name))];
        setPitLocations(unique);
      }
    };
    fetchPitLocations();
  }, []);

  const filteredPitLocations = pitSearch.trim()
    ? pitLocations.filter(p => p.toLowerCase().includes(pitSearch.toLowerCase()))
    : pitLocations;

  const handleShiftChange = (value: string) => {
    if (value === "all") {
      const { shift, ...rest } = filters;
      onFiltersChange(rest);
    } else {
      onFiltersChange({ ...filters, shift: value as "pagi" | "malam" });
    }
  };

  const handleWeatherChange = (value: string) => {
    if (value === "all") {
      const { weather, ...rest } = filters;
      onFiltersChange(rest);
    } else {
      onFiltersChange({ ...filters, weather: value });
    }
  };

  const handlePitLocationChange = (value: string) => {
    onFiltersChange({ ...filters, pitLocation: value || undefined });
  };

  const handleStartDateChange = (date: Date | undefined) => {
    onFiltersChange({ ...filters, startDate: date });
    setStartDateOpen(false);
  };

  const handleEndDateChange = (date: Date | undefined) => {
    onFiltersChange({ ...filters, endDate: date });
    setEndDateOpen(false);
  };

  const handleClear = () => {
    onClear();
    setPitSearch("");
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Filter className="h-4 w-4" />
          Filter
          {activeFiltersCount > 0 && (
            <Badge variant="secondary" className="ml-1 h-5 w-5 p-0 flex items-center justify-center text-xs">
              {activeFiltersCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 bg-card/80 backdrop-blur-xl border border-border/60 shadow-2xl" align="end">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-medium">Filter Laporan</h4>
            {activeFiltersCount > 0 && (
              <Button variant="ghost" size="sm" onClick={handleClear} className="h-8 px-2">
                <X className="h-4 w-4 mr-1" />
                Reset
              </Button>
            )}
          </div>

          {/* Shift Filter */}
          <div className="space-y-2">
            <Label>Shift</Label>
            <Select
              value={filters.shift || "all"}
              onValueChange={handleShiftChange}
            >
              <SelectTrigger>
                <SelectValue placeholder="Semua shift" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua shift</SelectItem>
                <SelectItem value="pagi">Pagi</SelectItem>
                <SelectItem value="malam">Malam</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Weather Filter */}
          <div className="space-y-2">
            <Label>Cuaca</Label>
            <Select
              value={filters.weather || "all"}
              onValueChange={handleWeatherChange}
            >
              <SelectTrigger>
                <SelectValue placeholder="Semua cuaca" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua cuaca</SelectItem>
                {WEATHER_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Pit Location Filter - Dropdown from DB */}
          <div className="space-y-2">
            <Label>Lokasi Pit</Label>
            {pitLocations.length > 0 ? (
              <div className="space-y-1.5">
                <Input
                  placeholder="Cari lokasi..."
                  value={pitSearch}
                  onChange={(e) => setPitSearch(e.target.value)}
                  className="h-8 text-sm"
                />
                <div className="max-h-32 overflow-y-auto border rounded-md">
                  <button
                    type="button"
                    className={`w-full text-left px-2 py-1.5 text-xs hover:bg-accent ${!filters.pitLocation ? 'bg-accent font-medium' : ''}`}
                    onClick={() => handlePitLocationChange("")}
                  >
                    Semua lokasi
                  </button>
                  {filteredPitLocations.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      className={`w-full text-left px-2 py-1.5 text-xs hover:bg-accent ${filters.pitLocation === loc ? 'bg-accent font-medium' : ''}`}
                      onClick={() => handlePitLocationChange(loc)}
                    >
                      {loc}
                    </button>
                  ))}
                  {filteredPitLocations.length === 0 && (
                    <p className="px-2 py-1.5 text-xs text-muted-foreground">Tidak ditemukan</p>
                  )}
                </div>
              </div>
            ) : (
              <Input
                placeholder="Cari lokasi..."
                value={filters.pitLocation || ""}
                onChange={(e) => handlePitLocationChange(e.target.value)}
              />
            )}
          </div>

          {/* Date Range Filter */}
          <div className="space-y-2">
            <Label>Rentang Tanggal</Label>
            <div className="flex gap-2">
              <Popover open={startDateOpen} onOpenChange={setStartDateOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 justify-start text-left font-normal"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {filters.startDate
                      ? format(filters.startDate, "dd MMM", { locale: idLocale })
                      : "Dari"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={filters.startDate}
                    onSelect={handleStartDateChange}
                    defaultMonth={filters.startDate || new Date()}
                    locale={idLocale}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>

              <Popover open={endDateOpen} onOpenChange={setEndDateOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 justify-start text-left font-normal"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {filters.endDate
                      ? format(filters.endDate, "dd MMM", { locale: idLocale })
                      : "Sampai"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={filters.endDate}
                    onSelect={handleEndDateChange}
                    defaultMonth={filters.startDate || filters.endDate || new Date()}
                    locale={idLocale}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
