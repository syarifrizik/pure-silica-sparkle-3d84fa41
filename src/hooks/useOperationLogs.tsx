import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { OperationLog, EquipmentLog, EquipmentTemplate } from "@/types/operationLog";
import { format, startOfMonth, endOfMonth, subDays } from "date-fns";

export interface OperationLogQueryParams {
  startDate?: string;
  endDate?: string;
  shift?: string;
  weather?: string;
  pitLocation?: string;
  page?: number;
  pageSize?: number;
}

export function useOperationLogs(params?: OperationLogQueryParams) {
  const { startDate, endDate, shift, weather, pitLocation, page = 1, pageSize = 20 } = params || {};
  
  return useQuery({
    queryKey: ["operation-logs", startDate, endDate, shift, weather, pitLocation, page, pageSize],
    queryFn: async () => {
      let query = supabase
        .from("operation_logs")
        .select("*, equipment_logs(*)", { count: "exact" })
        .is("deleted_at", null) // Filter out soft-deleted records
        .order("date", { ascending: false })
        .order("shift", { ascending: true });

      // Apply date filters
      if (startDate && endDate) {
        query = query.gte("date", startDate).lte("date", endDate);
      }

      // Apply shift filter
      if (shift) {
        query = query.eq("shift", shift);
      }

      // Apply weather filter
      if (weather) {
        query = query.eq("weather", weather);
      }

      // Apply pit location filter (search in notes/auto_notes since pit_location column is often empty)
      if (pitLocation) {
        query = query.or(`pit_location.ilike.%${pitLocation}%,notes.ilike.%${pitLocation}%,auto_notes.ilike.%${pitLocation}%`);
      }

      // Apply pagination
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;
      if (error) throw error;
      
      return {
        data: data as (OperationLog & { equipment_logs: EquipmentLog[] })[],
        totalCount: count || 0,
        page,
        pageSize,
        totalPages: Math.ceil((count || 0) / pageSize),
      };
    },
    refetchOnWindowFocus: false,
    staleTime: 30 * 1000, // 30 seconds - allows realtime invalidation to trigger refetch
    refetchInterval: false,
  });
}

// Hook to fetch ALL operation logs (no pagination) - for stats, export, and charts
export function useAllOperationLogs(params?: Omit<OperationLogQueryParams, "page" | "pageSize">) {
  const { startDate, endDate, shift, weather, pitLocation } = params || {};
  
  return useQuery({
    queryKey: ["operation-logs-all", startDate, endDate, shift, weather, pitLocation],
    queryFn: async () => {
      let query = supabase
        .from("operation_logs")
        .select("*, equipment_logs(*)")
        .is("deleted_at", null)
        .order("date", { ascending: false })
        .order("shift", { ascending: true });

      if (startDate && endDate) {
        query = query.gte("date", startDate).lte("date", endDate);
      }
      if (shift) { query = query.eq("shift", shift); }
      if (weather) { query = query.eq("weather", weather); }
      if (pitLocation) { query = query.or(`pit_location.ilike.%${pitLocation}%,notes.ilike.%${pitLocation}%,auto_notes.ilike.%${pitLocation}%`); }

      const { data, error } = await query;
      if (error) throw error;
      return data as (OperationLog & { equipment_logs: EquipmentLog[] })[];
    },
    refetchOnWindowFocus: false,
    staleTime: 30 * 1000, // 30 seconds - allows realtime invalidation to trigger refetch
    refetchInterval: false, // Manual refresh only
  });
}

// Legacy hook for backward compatibility
export function useOperationLogsLegacy(startDate?: string, endDate?: string) {
  return useQuery({
    queryKey: ["operation-logs-legacy", startDate, endDate],
    queryFn: async () => {
      let query = supabase
        .from("operation_logs")
        .select("*, equipment_logs(*)")
        .is("deleted_at", null) // Filter out soft-deleted records
        .order("date", { ascending: false })
        .order("shift", { ascending: true });

      if (startDate && endDate) {
        query = query.gte("date", startDate).lte("date", endDate);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as (OperationLog & { equipment_logs: EquipmentLog[] })[];
    },
  });
}

export interface OperationLogTargetAllocation {
  id: string;
  production_target_id: string;
  mining_contribution: number | null;
  washing_contribution: number | null;
  barging_contribution: number | null;
}

export function useOperationLog(id: string) {
  return useQuery({
    queryKey: ["operation-log", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operation_logs")
        .select("*, equipment_logs(*), operation_log_targets(*)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as OperationLog & { 
        equipment_logs: EquipmentLog[]; 
        operation_log_targets?: OperationLogTargetAllocation[];
      };
    },
    enabled: !!id,
  });
}

// Hook to fetch report title history for autocomplete
export function useReportTitleHistory() {
  return useQuery({
    queryKey: ["report-title-history"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operation_logs")
        .select("report_title")
        .not("report_title", "is", null)
        .order("created_at", { ascending: false })
        .limit(20);
      
      if (error) throw error;
      
      // Get unique titles
      const uniqueTitles = [...new Set(data.map((d) => d.report_title).filter(Boolean))] as string[];
      return uniqueTitles.slice(0, 10);
    },
  });
}

// Hook to fetch equipment history for autocomplete
export function useEquipmentHistory() {
  return useQuery({
    queryKey: ["equipment-history"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("equipment_logs")
        .select("equipment_name, equipment_code, operator_name, status, notes, hm_end, created_at")
        .order("created_at", { ascending: false })
        .limit(300);
      
      if (error) throw error;
      
      // Get unique values
      const names = [...new Set(data.map((d) => d.equipment_name).filter(Boolean))] as string[];
      const codes = [...new Set(data.map((d) => d.equipment_code).filter(Boolean))] as string[];
      const operators = [...new Set(data.map((d) => d.operator_name).filter(Boolean))] as string[];
      
      // Create name-to-code mapping for auto-fill
      const nameToCode: Record<string, string> = {};
      // Track last HM per equipment
      const nameToLastHM: Record<string, number> = {};
      
      data.forEach((d) => {
        if (d.equipment_name && d.equipment_code && !nameToCode[d.equipment_name]) {
          nameToCode[d.equipment_name] = d.equipment_code;
        }
        if (d.equipment_name && d.hm_end && !nameToLastHM[d.equipment_name]) {
          nameToLastHM[d.equipment_name] = d.hm_end;
        }
      });

      // Track latest status per equipment
      const latestStatus: Record<string, { status: string; date: string; notes: string }> = {};
      data.forEach((d) => {
        if (d.equipment_name && d.status && !latestStatus[d.equipment_name]) {
          latestStatus[d.equipment_name] = {
            status: d.status,
            date: d.created_at || "",
            notes: d.notes || "",
          };
        }
      });
      
      return {
        names: names.slice(0, 30),
        codes: codes.slice(0, 30),
        operators: operators.slice(0, 30),
        nameToCode,
        nameToLastHM,
        latestStatus,
      };
    },
  });
}

// Hook to fetch equipment templates with last HM for auto-populating form
export function useEquipmentTemplates() {
  return useQuery({
    queryKey: ["equipment-templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("equipment_templates")
        .select("*")
        .eq("is_active", true)
        .order("category", { ascending: true, nullsFirst: false })
        .order("sort_order", { ascending: true })
        .order("equipment_code", { ascending: true });
      
      if (error) throw error;
      return data as EquipmentTemplate[];
    },
  });
}

// Hook to create equipment template
export function useCreateEquipmentTemplate() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (template: {
      equipment_name: string;
      equipment_code: string;
      category: string;
      uses_hm?: boolean;
      uses_km?: boolean;
      uses_fuel?: boolean;
      created_by: string;
      sort_order?: number;
    }) => {
      // Get max sort_order for this category
      const { data: maxOrder } = await supabase
        .from("equipment_templates")
        .select("sort_order")
        .eq("category", template.category)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();

      const newSortOrder = (maxOrder?.sort_order ?? -1) + 1;

      const { data, error } = await supabase
        .from("equipment_templates")
        .insert({
          ...template,
          is_active: true,
          sort_order: template.sort_order ?? newSortOrder,
        })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["equipment-templates"] });
      toast({
        title: "Berhasil",
        description: "Template alat berhasil ditambahkan",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Hook to update equipment template
export function useUpdateEquipmentTemplate() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, updates }: { 
      id: string; 
      updates: Partial<Pick<EquipmentTemplate, 'equipment_name' | 'equipment_code' | 'uses_hm' | 'uses_km' | 'uses_fuel' | 'sort_order' | 'vendor' | 'category' | 'is_production' | 'current_status' | 'status_since'>>
    }) => {
      const { error } = await supabase
        .from("equipment_templates")
        .update(updates)
        .eq("id", id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["equipment-templates"] });
      toast({
        title: "Berhasil",
        description: "Template alat berhasil diperbarui",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Hook to bulk update category names (rename category)
export function useBulkUpdateCategory() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (updates: { id: string; category: string }[]) => {
      for (const update of updates) {
        const { error } = await supabase
          .from("equipment_templates")
          .update({ category: update.category })
          .eq("id", update.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["equipment-templates"] });
      toast({
        title: "Berhasil",
        description: "Kategori berhasil diperbarui",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Hook to delete equipment template
export function useDeleteEquipmentTemplate() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("equipment_templates")
        .delete()
        .eq("id", id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["equipment-templates"] });
      toast({
        title: "Berhasil",
        description: "Template alat berhasil dihapus",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Hook to reorder templates within category
export function useReorderEquipmentTemplates() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: { id: string; sort_order: number }[]) => {
      // Update each template's sort_order
      for (const update of updates) {
        const { error } = await supabase
          .from("equipment_templates")
          .update({ sort_order: update.sort_order })
          .eq("id", update.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["equipment-templates"] });
    },
  });
}

// Hook to create/update equipment template (legacy - for compatibility)
export function useUpsertEquipmentTemplate() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (template: Omit<EquipmentTemplate, "id" | "created_at" | "updated_at">) => {
      // Check if template already exists
      const { data: existing } = await supabase
        .from("equipment_templates")
        .select("id")
        .eq("equipment_name", template.equipment_name)
        .maybeSingle();

      if (existing) {
        // Update existing
        const { error } = await supabase
          .from("equipment_templates")
          .update({
            equipment_code: template.equipment_code,
            last_hm: template.last_hm,
            default_operator: template.default_operator,
            is_active: template.is_active,
          })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        // Insert new
        const { error } = await supabase
          .from("equipment_templates")
          .insert(template);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["equipment-templates"] });
    },
  });
}

// Hook to fetch last operation log for pre-fill with running balance data
export function useLastOperationLog() {
  return useQuery({
    queryKey: ["last-operation-log"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operation_logs")
        .select(`
          shift, 
          production_target, 
          fuel_received, 
          pit_location,
          fuel_stock_end,
          fuel_added,
          stock_ore,
          mining_volume,
          washing_volume,
          barging_volume,
          equipment_logs(equipment_name, equipment_code, hm_end, operator_name, status)
        `)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (error) throw error;
      return data;
    },
  });
}

// Hook to fetch the PREVIOUS SHIFT log based on correct logic:
// - If creating NIGHT shift on Date X → fetch DAY shift on Date X
// - If creating DAY shift on Date X → fetch NIGHT shift on Date X-1
export function usePreviousShiftLog(date: Date | null, currentShift: 'pagi' | 'malam') {
  return useQuery({
    queryKey: ["previous-shift-log", date?.toISOString(), currentShift],
    queryFn: async () => {
      if (!date) return null;
      
      let targetDate: string;
      let targetShift: string;
      
      if (currentShift === 'malam') {
        // Night shift → fetch day shift of the same day
        targetDate = format(date, 'yyyy-MM-dd');
        targetShift = 'pagi';
      } else {
        // Day shift → fetch night shift of the previous day
        targetDate = format(subDays(date, 1), 'yyyy-MM-dd');
        targetShift = 'malam';
      }
      
      const { data, error } = await supabase
        .from("operation_logs")
        .select(`
          id,
          date,
          shift,
          pit_location,
          fuel_stock_end,
          stock_ore,
          equipment_logs(
            equipment_name, 
            equipment_code, 
            hm_end, 
            km_end,
            operator_name, 
            status,
            uses_hm,
            uses_km,
            uses_fuel,
            vendor,
            notes,
            breakdown_start_date,
            breakdown_end_date
          )
        `)
        .eq("date", targetDate)
        .eq("shift", targetShift)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (error) throw error;
      return data;
    },
    enabled: !!date,
  });
}

// Hook to get monthly production totals for running balance
export function useMonthlyProductionTotals(month: Date) {
  const start = format(startOfMonth(month), "yyyy-MM-dd");
  const end = format(endOfMonth(month), "yyyy-MM-dd");

  return useQuery({
    queryKey: ["monthly-production-totals", start, end],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operation_logs")
        .select("mining_volume, washing_volume, barging_volume, production_target")
        .gte("date", start)
        .lte("date", end);
      
      if (error) throw error;
      
      const totals = {
        totalMining: data.reduce((sum, d) => sum + (d.mining_volume || 0), 0),
        totalWashing: data.reduce((sum, d) => sum + (d.washing_volume || 0), 0),
        totalBarging: data.reduce((sum, d) => sum + (d.barging_volume || 0), 0),
        monthlyTarget: data.length > 0 ? (data[0]?.production_target || 0) : 0,
      };
      
      return totals;
    },
  });
}

// Hook to fetch production totals for a specific target period
export function useTargetProductionTotals(startDate: string, endDate: string | null) {
  return useQuery({
    queryKey: ["target-production-totals", startDate, endDate],
    queryFn: async () => {
      let query = supabase
        .from("operation_logs")
        .select("mining_volume, washing_volume, barging_volume")
        .is("deleted_at", null)
        .gte("date", startDate);
      
      if (endDate) {
        query = query.lte("date", endDate);
      }
      
      const { data, error } = await query;
      
      if (error) throw error;
      
      return {
        totalMining: data.reduce((sum, d) => sum + (d.mining_volume || 0), 0),
        totalWashing: data.reduce((sum, d) => sum + (d.washing_volume || 0), 0),
        totalBarging: data.reduce((sum, d) => sum + (d.barging_volume || 0), 0),
      };
    },
    enabled: !!startDate,
    refetchInterval: 60 * 1000,
  });
}

// Hook to fetch per-date production totals for computing per-target progress
export function useAllTargetsProductionTotals(targets: Array<{ start_date: string; end_date: string | null }>) {
  // Compute widest date range across all targets
  const startDates = targets.map(t => t.start_date).filter(Boolean).sort();
  const endDates = targets.map(t => t.end_date).filter(Boolean).sort().reverse();
  const widestStart = startDates[0] || format(new Date(), "yyyy-MM-dd");
  const widestEnd = endDates[0] || format(new Date(), "yyyy-MM-dd");

  return useQuery({
    queryKey: ["all-targets-production-totals", widestStart, widestEnd],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operation_logs")
        .select("date, mining_volume, washing_volume, barging_volume")
        .is("deleted_at", null)
        .gte("date", widestStart)
        .lte("date", widestEnd)
        .order("date", { ascending: true });
      
      if (error) throw error;
      return data as Array<{ date: string; mining_volume: number | null; washing_volume: number | null; barging_volume: number | null }>;
    },
    enabled: targets.length > 0,
    refetchInterval: 60 * 1000,
  });
}

// Hook to fetch dates with data for calendar navigation
export function useOperationLogDates(month: Date) {
  const start = format(startOfMonth(month), "yyyy-MM-dd");
  const end = format(endOfMonth(month), "yyyy-MM-dd");

  return useQuery({
    queryKey: ["operation-log-dates", start, end],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operation_logs")
        .select("date")
        .gte("date", start)
        .lte("date", end);
      
      if (error) throw error;
      
      // Get unique dates
      const uniqueDates = [...new Set(data.map((d) => d.date))];
      return uniqueDates;
    },
  });
}

interface TargetAllocationInput {
  production_target_id: string;
  mining_contribution: number;
  washing_contribution: number;
  barging_contribution: number;
}

export function useCreateOperationLog() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      operationLog,
      equipmentLogs,
      targetAllocations = [],
    }: {
      operationLog: Omit<OperationLog, "id" | "created_at" | "updated_at" | "equipment_logs">;
      equipmentLogs: Omit<EquipmentLog, "id" | "operation_log_id" | "created_at">[];
      targetAllocations?: TargetAllocationInput[];
    }) => {
      // Create operation log
      const { data: opLog, error: opError } = await supabase
        .from("operation_logs")
        .insert(operationLog)
        .select()
        .single();

      if (opError) throw opError;

      // Create equipment logs if any
      if (equipmentLogs.length > 0) {
        const { error: eqError } = await supabase
          .from("equipment_logs")
          .insert(
            equipmentLogs.map((eq) => ({
              ...eq,
              operation_log_id: opLog.id,
            }))
          );
        if (eqError) throw eqError;
      }

      // Create target allocations if any
      if (targetAllocations.length > 0) {
        const { error: taError } = await supabase
          .from("operation_log_targets")
          .insert(
            targetAllocations.map((ta) => ({
              ...ta,
              operation_log_id: opLog.id,
            }))
          );
        if (taError) throw taError;
      }

      return opLog;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-logs-all"] });
      queryClient.invalidateQueries({ queryKey: ["report-title-history"] });
      queryClient.invalidateQueries({ queryKey: ["equipment-history"] });
      queryClient.invalidateQueries({ queryKey: ["last-operation-log"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log-dates"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets"] });
      queryClient.invalidateQueries({ queryKey: ["monthly-production-totals"] });
      queryClient.invalidateQueries({ queryKey: ["all-targets-production-totals"] });
      queryClient.invalidateQueries({ queryKey: ["previous-day-stock-ore"] });
      queryClient.invalidateQueries({ queryKey: ["same-day-barging-check"] });
      queryClient.invalidateQueries({ queryKey: ["previous-shift-log"] });
      toast({
        title: "Berhasil",
        description: "Laporan operasional berhasil disimpan",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

export function useUpdateOperationLog() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      id,
      operationLog,
      equipmentLogs,
      targetAllocations = [],
    }: {
      id: string;
      operationLog: Partial<Omit<OperationLog, "id" | "created_at" | "equipment_logs">>;
      equipmentLogs: Omit<EquipmentLog, "id" | "operation_log_id" | "created_at">[];
      targetAllocations?: TargetAllocationInput[];
    }) => {
      // Update operation log
      const { error: opError } = await supabase
        .from("operation_logs")
        .update(operationLog)
        .eq("id", id);

      if (opError) throw opError;

      // CLEAN APPROACH: Delete all old equipment logs first, then insert new ones
      // This ensures clean state and prevents duplicate/stale data issues
      await supabase.from("equipment_logs").delete().eq("operation_log_id", id);
      
      // Insert new equipment logs
      if (equipmentLogs.length > 0) {
        const newEquipmentLogs = equipmentLogs.map((eq) => ({
          ...eq,
          operation_log_id: id,
        }));
        
        const { error: eqError } = await supabase
          .from("equipment_logs")
          .insert(newEquipmentLogs);
        
        if (eqError) throw eqError;
      }

      // Delete existing target allocations
      await supabase.from("operation_log_targets").delete().eq("operation_log_id", id);

      // Create new target allocations
      if (targetAllocations.length > 0) {
        const { error: taError } = await supabase
          .from("operation_log_targets")
          .insert(
            targetAllocations.map((ta) => ({
              ...ta,
              operation_log_id: id,
            }))
          );
        if (taError) throw taError;
      }

      return id;
    },
    onSuccess: async (id, variables) => {
      // Invalidate all related queries
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-logs-all"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log", id] });
      queryClient.invalidateQueries({ queryKey: ["report-title-history"] });
      queryClient.invalidateQueries({ queryKey: ["equipment-history"] });
      queryClient.invalidateQueries({ queryKey: ["last-operation-log"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets"] });
      queryClient.invalidateQueries({ queryKey: ["monthly-production-totals"] });
      queryClient.invalidateQueries({ queryKey: ["all-targets-production-totals"] });
      // FIX: Also invalidate stock ore and barging queries so malam shift picks up pagi edits
      queryClient.invalidateQueries({ queryKey: ["previous-day-stock-ore"] });
      queryClient.invalidateQueries({ queryKey: ["same-day-barging-check"] });
      queryClient.invalidateQueries({ queryKey: ["previous-shift-log"] });
      
      // Stock ore recalculation is now handled by DB trigger (recalculate_malam_stock_ore)
      
      toast({
        title: "Berhasil",
        description: "Laporan operasional berhasil diperbarui",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Soft delete - moves to trash instead of permanent delete
export function useSoftDeleteOperationLog() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, userId }: { id: string; userId: string }) => {
      const { error } = await supabase
        .from("operation_logs")
        .update({ 
          deleted_at: new Date().toISOString(),
          deleted_by: userId 
        })
        .eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log-dates"] });
      queryClient.invalidateQueries({ queryKey: ["deleted-operation-logs"] });
      toast({
        title: "Berhasil",
        description: "Laporan dipindahkan ke riwayat terhapus",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Restore from trash
export function useRestoreOperationLog() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("operation_logs")
        .update({ 
          deleted_at: null,
          deleted_by: null 
        })
        .eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log-dates"] });
      queryClient.invalidateQueries({ queryKey: ["deleted-operation-logs"] });
      toast({
        title: "Berhasil",
        description: "Laporan berhasil dikembalikan",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Fetch deleted operation logs (trash)
export function useDeletedOperationLogs() {
  return useQuery({
    queryKey: ["deleted-operation-logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operation_logs")
        .select("*, equipment_logs(*)")
        .not("deleted_at", "is", null)
        .order("deleted_at", { ascending: false });
      
      if (error) throw error;
      return data as (OperationLog & { equipment_logs: EquipmentLog[]; deleted_at: string; deleted_by: string })[];
    },
  });
}

// Permanent delete (admin only)
export function useDeleteOperationLog() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("operation_logs").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log-dates"] });
      queryClient.invalidateQueries({ queryKey: ["deleted-operation-logs"] });
      toast({
        title: "Berhasil",
        description: "Laporan operasional berhasil dihapus permanen",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// ============== CATEGORY SETTINGS HOOKS ==============

export interface CategorySetting {
  id: string;
  category_name: string;
  is_production: boolean;
  sort_order: number;
  uses_operator: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

// Hook to fetch category settings
export function useCategorySettings() {
  return useQuery({
    queryKey: ["category-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("equipment_category_settings")
        .select("*")
        .order("sort_order", { ascending: true });
      
      if (error) throw error;
      return data as CategorySetting[];
    },
  });
}

// Hook to upsert category setting
export function useUpsertCategorySetting() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (setting: { category_name: string; is_production: boolean; sort_order: number; created_by: string }) => {
      const { data, error } = await supabase
        .from("equipment_category_settings")
        .upsert({
          category_name: setting.category_name,
          is_production: setting.is_production,
          sort_order: setting.sort_order,
          created_by: setting.created_by,
        }, { onConflict: "category_name" })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["category-settings"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Hook to reorder categories - uses upsert to create settings if they don't exist
export function useReorderCategories() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: { category_name: string; sort_order: number; is_production: boolean; created_by: string }[]) => {
      for (const update of updates) {
        // Use upsert to create the record if it doesn't exist
        const { error } = await supabase
          .from("equipment_category_settings")
          .upsert({
            category_name: update.category_name,
            sort_order: update.sort_order,
            is_production: update.is_production,
            created_by: update.created_by,
          }, { onConflict: "category_name" });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["category-settings"] });
      queryClient.invalidateQueries({ queryKey: ["equipment-templates"] });
    },
  });
}

// Hook to delete a category setting
export function useDeleteCategorySetting() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (category_name: string) => {
      const { error } = await supabase
        .from("equipment_category_settings")
        .delete()
        .eq("category_name", category_name);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["category-settings"] });
      toast({
        title: "Berhasil",
        description: "Kategori berhasil dihapus",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Hook to update category production status (Tabel 1/2)
// ALSO updates is_production in all equipment_templates in that category
export function useUpdateCategoryProduction() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ category_name, is_production, created_by, uses_operator }: { category_name: string; is_production: boolean; created_by?: string; uses_operator?: boolean }) => {
      // 1. Update/create category setting
      const upsertData: any = {
        category_name,
        is_production,
        created_by: created_by || '',
        sort_order: 0,
      };
      if (uses_operator !== undefined) upsertData.uses_operator = uses_operator;
      
      const { error: settingError } = await supabase
        .from("equipment_category_settings")
        .upsert(upsertData, { onConflict: "category_name" });
      if (settingError) throw settingError;
      
      // 2. CRITICAL: Also update is_production in ALL equipment_templates in this category
      const templateUpdate: any = { is_production };
      if (uses_operator !== undefined) templateUpdate.uses_operator = uses_operator;
      
      const { error: templateError } = await supabase
        .from("equipment_templates")
        .update(templateUpdate)
        .eq("category", category_name);
      if (templateError) throw templateError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["category-settings"] });
      queryClient.invalidateQueries({ queryKey: ["equipment-templates"] });
      toast({
        title: "Berhasil",
        description: "Kategori dan semua alat di dalamnya berhasil diperbarui",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Hook to bulk update is_production for all templates in a category
export function useBulkUpdateCategoryProduction() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ category_name, is_production }: { category_name: string; is_production: boolean }) => {
      const { error } = await supabase
        .from("equipment_templates")
        .update({ is_production })
        .eq("category", category_name);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["equipment-templates"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

// Hook to fetch the LATEST available stock_ore before current date+shift
// Falls back to most recent available data if previous day has no records
export function usePreviousDayStockOre(date: Date | null, currentShift: 'pagi' | 'malam') {
  return useQuery({
    queryKey: ["previous-day-stock-ore", date?.toISOString(), currentShift],
    queryFn: async () => {
      if (!date) return { stockOre: 0, washingPagi: 0 };
      
      const currentDate = format(date, 'yyyy-MM-dd');
      
      // Strategy: find the latest stock_ore from any previous shift
      // For PAGI on Date X: look for anything before (Date X, pagi)
      // For MALAM on Date X: look for anything before (Date X, malam) including (Date X, pagi)
      
      // Query 1: Get latest stock_ore from previous shifts (not just H-1 malam)
      let stockOreQuery = supabase
        .from("operation_logs")
        .select("stock_ore, date, shift")
        .is("deleted_at", null)
        .not("stock_ore", "is", null)
        .gt("stock_ore", 0);
      
      if (currentShift === 'pagi') {
        // Before today pagi = any shift before today
        stockOreQuery = stockOreQuery.lt("date", currentDate);
      } else {
        // Before today malam = today pagi OR any day before today
        stockOreQuery = stockOreQuery.or(`date.lt.${currentDate},and(date.eq.${currentDate},shift.eq.pagi)`);
      }
      
      const { data: prevStockData, error: prevError } = await stockOreQuery
        .order("date", { ascending: false })
        .order("shift", { ascending: false }) // 'pagi' > 'malam' alphabetically, but we want malam first
        .limit(5); // Get a few to pick the right one
      
      if (prevError) throw prevError;
      
      // Sort properly: date DESC, then malam before pagi
      const sorted = (prevStockData || []).sort((a, b) => {
        if (a.date !== b.date) return a.date > b.date ? -1 : 1;
        // malam should come before pagi (malam is later in the day)
        if (a.shift === 'malam' && b.shift === 'pagi') return -1;
        if (a.shift === 'pagi' && b.shift === 'malam') return 1;
        return 0;
      });
      
      const latestStock = sorted.length > 0 ? sorted[0].stock_ore || 0 : 0;
      
      // For MALAM shift, also get today's PAGI washing volume
      let washingPagi = 0;
      if (currentShift === 'malam') {
        const { data: pagiLog, error: pagiError } = await supabase
          .from("operation_logs")
          .select("washing_volume")
          .eq("date", currentDate)
          .eq("shift", "pagi")
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        
        if (pagiError) throw pagiError;
        washingPagi = pagiLog?.washing_volume || 0;
      }
      
      return {
        stockOre: latestStock,
        washingPagi,
      };
    },
    enabled: !!date,
  });
}

// Hook to check if barging already exists in another shift on the same day
export function useSameDayBargingCheck(date: Date | null, currentShift: 'pagi' | 'malam', excludeLogId?: string) {
  return useQuery({
    queryKey: ["same-day-barging-check", date?.toISOString(), currentShift, excludeLogId],
    queryFn: async () => {
      if (!date) return { hasBargingInOtherShift: false, otherShiftBarging: 0 };
      
      const todayDate = format(date, 'yyyy-MM-dd');
      const otherShift = currentShift === 'pagi' ? 'malam' : 'pagi';
      
      let query = supabase
        .from("operation_logs")
        .select("barging_volume, id")
        .eq("date", todayDate)
        .eq("shift", otherShift)
        .is("deleted_at", null)
        .gt("barging_volume", 0);
      
      // Exclude current log if editing
      if (excludeLogId) {
        query = query.neq("id", excludeLogId);
      }
      
      const { data, error } = await query.limit(1).maybeSingle();
      
      if (error) throw error;
      
      return {
        hasBargingInOtherShift: !!data && (data.barging_volume || 0) > 0,
        otherShiftBarging: data?.barging_volume || 0,
      };
    },
    enabled: !!date,
  });
}

// Hook to fetch the latest operation log date (for auto-navigating to most recent data)
export function useLatestOperationLogDate() {
  return useQuery({
    queryKey: ["latest-operation-log-date"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operation_logs")
        .select("date")
        .is("deleted_at", null)
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (error) throw error;
      return data?.date ? new Date(data.date + "T00:00:00") : null;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}