import { ChevronLeft, ChevronRight, Calendar, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { format, addMonths, subMonths, setMonth, setYear, isSameDay, parseISO } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { useState } from "react";
import { useOperationLogDates } from "@/hooks/useOperationLogs";

interface CalendarNavigationProps {
  currentMonth: Date;
  onMonthChange: (date: Date) => void;
  onDateSelect?: (date: Date) => void;
  className?: string;
}

const MONTHS = [
  { value: "0", label: "Januari" },
  { value: "1", label: "Februari" },
  { value: "2", label: "Maret" },
  { value: "3", label: "April" },
  { value: "4", label: "Mei" },
  { value: "5", label: "Juni" },
  { value: "6", label: "Juli" },
  { value: "7", label: "Agustus" },
  { value: "8", label: "September" },
  { value: "9", label: "Oktober" },
  { value: "10", label: "November" },
  { value: "11", label: "Desember" },
];

// Generate years from 2020 to current year + 5
const generateYears = () => {
  const currentYear = new Date().getFullYear();
  const years = [];
  for (let year = 2020; year <= currentYear + 5; year++) {
    years.push({ value: year.toString(), label: year.toString() });
  }
  return years;
};

export function CalendarNavigation({
  currentMonth,
  onMonthChange,
  onDateSelect,
  className = "",
}: CalendarNavigationProps) {
  const [isOpen, setIsOpen] = useState(false);
  const YEARS = generateYears();

  // Fetch dates with data for this month
  const { data: datesWithData = [] } = useOperationLogDates(currentMonth);

  // Check if currently viewing today's month
  const today = new Date();
  const isCurrentMonth = currentMonth.getMonth() === today.getMonth() && 
                         currentMonth.getFullYear() === today.getFullYear();
  const isToday = isSameDay(currentMonth, today);

  const handlePrevMonth = () => {
    onMonthChange(subMonths(currentMonth, 1));
  };

  const handleNextMonth = () => {
    onMonthChange(addMonths(currentMonth, 1));
  };

  const handleMonthSelect = (monthValue: string) => {
    onMonthChange(setMonth(currentMonth, parseInt(monthValue)));
  };

  const handleYearSelect = (yearValue: string) => {
    onMonthChange(setYear(currentMonth, parseInt(yearValue)));
  };

  const handleGoToToday = () => {
    onMonthChange(new Date());
    setIsOpen(false);
  };

  const handleDateClick = (dateStr: string) => {
    const date = parseISO(dateStr);
    if (onDateSelect) {
      onDateSelect(date);
    }
    onMonthChange(date);
    setIsOpen(false);
  };

  // Group dates by day number for display
  const sortedDates = [...datesWithData].sort();

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <Button
        variant="outline"
        size="icon"
        className="h-8 w-8"
        onClick={handlePrevMonth}
        aria-label="Bulan sebelumnya"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="min-w-[160px] justify-center gap-2 font-medium"
          >
            <Calendar className="h-4 w-4" />
            {format(currentMonth, "MMMM yyyy", { locale: idLocale })}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-4 bg-card/80 backdrop-blur-xl border border-border/60 shadow-2xl rounded-2xl" align="center">
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">
                Bulan
              </label>
              <Select
                value={currentMonth.getMonth().toString()}
                onValueChange={handleMonthSelect}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((month) => (
                    <SelectItem key={month.value} value={month.value}>
                      {month.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">
                Tahun
              </label>
              <Select
                value={currentMonth.getFullYear().toString()}
                onValueChange={handleYearSelect}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {YEARS.map((year) => (
                    <SelectItem key={year.value} value={year.value}>
                      {year.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Today button - always visible */}
            <Button
              variant="default"
              className="w-full"
              onClick={handleGoToToday}
            >
              <CalendarDays className="h-4 w-4 mr-2" />
              Hari Ini ({format(today, "dd MMM", { locale: idLocale })})
            </Button>

            {/* Dates with data */}
            {sortedDates.length > 0 && (
              <>
                <Separator />
                <div className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <CalendarDays className="h-3 w-3" />
                    Tanggal dengan laporan ({sortedDates.length})
                  </label>
                  <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                    {sortedDates.map((dateStr) => {
                      const date = parseISO(dateStr);
                      const isSelected = isSameDay(date, currentMonth);
                      return (
                        <Badge
                          key={dateStr}
                          variant={isSelected ? "default" : "outline"}
                          className="cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
                          onClick={() => handleDateClick(dateStr)}
                        >
                          {format(date, "dd")}
                        </Badge>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {sortedDates.length === 0 && (
              <>
                <Separator />
                <p className="text-xs text-muted-foreground text-center py-2">
                  Tidak ada laporan di bulan ini
                </p>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>

      <Button
        variant="outline"
        size="icon"
        className="h-8 w-8"
        onClick={handleNextMonth}
        aria-label="Bulan berikutnya"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}