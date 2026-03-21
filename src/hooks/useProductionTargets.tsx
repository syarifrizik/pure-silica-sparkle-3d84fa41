import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format, differenceInDays, addDays, startOfMonth, endOfMonth, getDaysInMonth } from "date-fns";

export interface ProductionTarget {
  id: string;
  period_type: "daily" | "weekly" | "monthly" | "yearly";
  target_value: number;
  start_date: string;
  end_date: string | null;
  calculation_method: "fixed" | "distributed";
  notes: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  target_name: string | null;
  daily_mining_target: number | null;
  daily_washing_target: number | null;
  daily_barging_target: number | null;
  auto_fill_enabled: boolean;
  completed_at: string | null;
  completion_reason: "achieved" | "manual" | "expired" | null;
  priority_order: number;
  current_achieved: number;
  split_by_shift: boolean;
}

export interface ProductionTargetInput {
  period_type: "daily" | "weekly" | "monthly" | "yearly";
  target_value: number;
  start_date: Date;
  end_date?: Date | null;
  calculation_method: "fixed" | "distributed";
  notes?: string;
  is_active?: boolean;
  target_name?: string;
  daily_mining_target?: number;
  daily_washing_target?: number;
  daily_barging_target?: number;
  auto_fill_enabled?: boolean;
  daily_overrides?: Record<string, number> | null;
  split_by_shift?: boolean;
}

export interface TargetBreakdown {
  dailyTarget: number;
  miningTarget: number;
  washingTarget: number;
  bargingTarget: number;
  targetName: string;
  targetType: string;
  remainingDays: number;
  daysRemaining: number;
  totalTarget: number;
  autoFillEnabled: boolean;
}

// Fetch all production targets
export function useProductionTargets() {
  return useQuery({
    queryKey: ["production-targets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("production_targets")
        .select("*")
        .order("start_date", { ascending: false });

      if (error) throw error;
      return data as ProductionTarget[];
    },
  });
}

// Fetch active target for a specific date with breakdown calculation
export function useActiveTarget(date: Date) {
  const dateStr = format(date, "yyyy-MM-dd");
  
  return useQuery({
    queryKey: ["production-target-active", dateStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("production_targets")
        .select("*")
        .eq("is_active", true)
        .lte("start_date", dateStr)
        .or(`end_date.gte.${dateStr},end_date.is.null`)
        .order("period_type", { ascending: true }) // daily first, then monthly, then yearly
        .limit(1);

      if (error) throw error;
      return data?.[0] as ProductionTarget | null;
    },
  });
}

// Fetch all active targets for date (including monthly and yearly)
export function useActiveTargets(date: Date) {
  const dateStr = format(date, "yyyy-MM-dd");
  
  return useQuery({
    queryKey: ["production-targets-active", dateStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("production_targets")
        .select("*")
        .eq("is_active", true)
        .lte("start_date", dateStr)
        .or(`end_date.gte.${dateStr},end_date.is.null`)
        .order("priority_order", { ascending: true })
        .order("start_date", { ascending: true });

      if (error) throw error;
      return data as ProductionTarget[];
    },
  });
}

// Fetch all targets (active and inactive) with their current achieved values
export function useAllTargetsWithProgress(date: Date) {
  const dateStr = format(date, "yyyy-MM-dd");
  
  return useQuery({
    queryKey: ["production-targets-with-progress", dateStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("production_targets")
        .select("*")
        .order("priority_order", { ascending: true })
        .order("is_active", { ascending: false })
        .order("start_date", { ascending: false });

      if (error) throw error;
      return data as ProductionTarget[];
    },
  });
}

// Update target priority order
export function useUpdateTargetPriority() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: { id: string; priority_order: number }[]) => {
      const promises = updates.map(({ id, priority_order }) =>
        supabase
          .from("production_targets")
          .update({ priority_order })
          .eq("id", id)
      );
      
      const results = await Promise.all(promises);
      const error = results.find(r => r.error)?.error;
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["production-targets"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets-active"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets-with-progress"] });
      toast.success("Urutan target diperbarui");
    },
    onError: (error) => {
      console.error("Update priority error:", error);
      toast.error("Gagal memperbarui urutan");
    },
  });
}

// Mark target as manually deactivated - moves to bottom of list
export function useDeactivateTarget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: "manual" | "expired" }) => {
      // Get max priority order to move deactivated target to bottom
      const { data: allTargets } = await supabase
        .from("production_targets")
        .select("priority_order")
        .order("priority_order", { ascending: false })
        .limit(1);
      
      const maxPriority = allTargets?.[0]?.priority_order || 0;
      
      const { error } = await supabase
        .from("production_targets")
        .update({
          is_active: false,
          completion_reason: reason,
          completed_at: new Date().toISOString(),
          priority_order: maxPriority + 1, // Move to bottom
        })
        .eq("id", id);

      if (error) throw error;
      return id; // Return id for highlighting
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["production-targets"] });
      queryClient.invalidateQueries({ queryKey: ["production-target-active"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets-active"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets-with-progress"] });
      toast.success("Target dinonaktifkan dan dipindahkan ke bawah");
      return id;
    },
    onError: (error) => {
      console.error("Deactivate target error:", error);
      toast.error("Gagal menonaktifkan target");
    },
  });
}

// Reactivate a deactivated target - moves below last active target
export function useReactivateTarget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      // Get max priority order of ACTIVE targets only
      const { data: activeTargets } = await supabase
        .from("production_targets")
        .select("priority_order")
        .eq("is_active", true)
        .order("priority_order", { ascending: false })
        .limit(1);
      
      const maxActivePriority = activeTargets?.[0]?.priority_order || 0;
      
      const { error } = await supabase
        .from("production_targets")
        .update({
          is_active: true,
          completion_reason: null,
          completed_at: null,
          priority_order: maxActivePriority + 1, // Move below last active
        })
        .eq("id", id);

      if (error) throw error;
      return id; // Return id for highlighting
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["production-targets"] });
      queryClient.invalidateQueries({ queryKey: ["production-target-active"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets-active"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets-with-progress"] });
      toast.success("Target diaktifkan dan dipindahkan di bawah target aktif");
      return id;
    },
    onError: (error) => {
      console.error("Reactivate target error:", error);
      toast.error("Gagal mengaktifkan target");
    },
  });
}

// Map JS getDay() (0=Sun) to day keys used in daily_overrides
const JS_DAY_TO_OVERRIDE_KEY: Record<number, string> = {
  0: 'sunday', 1: 'monday', 2: 'tuesday', 3: 'wednesday',
  4: 'thursday', 5: 'friday', 6: 'saturday',
};

// Calculate daily target from monthly/yearly target
// When daily_overrides exist, use the override for the specific day of the week
export function calculateDailyTarget(target: ProductionTarget, date: Date): number {
  // Check for daily overrides first - these take priority over any calculation method
  const dailyOverrides = (target as any).daily_overrides as Record<string, number> | null;
  if (dailyOverrides && Object.keys(dailyOverrides).length > 0) {
    const dayKey = JS_DAY_TO_OVERRIDE_KEY[date.getDay()];
    if (dayKey && dailyOverrides[dayKey] !== undefined) {
      return dailyOverrides[dayKey];
    }
  }

  if (target.period_type === "daily") {
    return target.target_value;
  }

  if (target.period_type === "weekly") {
    if (target.calculation_method === "fixed") return target.target_value;
    return target.target_value / 7;
  }

  if (target.calculation_method === "fixed") {
    return target.target_value;
  }

  // Distributed calculation
  if (target.period_type === "monthly") {
    const startDate = new Date(target.start_date);
    const endDate = target.end_date ? new Date(target.end_date) : endOfMonth(startDate);
    const totalDays = differenceInDays(endDate, startDate) + 1;
    return target.target_value / totalDays;
  }

  if (target.period_type === "yearly") {
    // Approximate 365 days
    return target.target_value / 365;
  }

  return 0;
}

// Calculate daily target for a specific shift (divides by 2 if split_by_shift is enabled)
export function calculateDailyTargetForShift(target: ProductionTarget, date: Date, shift: string): number {
  const daily = calculateDailyTarget(target, date);
  if (target.split_by_shift) {
    return daily / 2;
  }
  return daily;
}

// Calculate target breakdown for a specific date
export function calculateTargetBreakdown(target: ProductionTarget, date: Date): TargetBreakdown {
  const dailyTarget = calculateDailyTarget(target, date);
  const startDate = new Date(target.start_date);
  const endDate = target.end_date ? new Date(target.end_date) : null;
  const daysRemaining = endDate ? Math.max(0, differenceInDays(endDate, date)) : getDaysInMonth(date);
  
  // When daily_overrides exist, use the daily override as mining target
  const dailyOverrides = (target as any).daily_overrides as Record<string, number> | null;
  const hasDailyOverrides = dailyOverrides && Object.keys(dailyOverrides).length > 0;
  
  // Use daily override for mining target when available, otherwise use custom breakdown or default
  const miningTarget = hasDailyOverrides ? dailyTarget : (target.daily_mining_target || dailyTarget);
  const washingTarget = target.daily_washing_target || 0;
  const bargingTarget = target.daily_barging_target || 0;
  
  const periodLabels: Record<string, string> = {
    daily: "Harian",
    weekly: "Mingguan",
    monthly: "Bulanan",
    yearly: "Tahunan",
  };

  return {
    dailyTarget,
    miningTarget,
    washingTarget,
    bargingTarget,
    targetName: target.target_name || `Target ${periodLabels[target.period_type]}`,
    targetType: target.period_type,
    remainingDays: daysRemaining,
    daysRemaining,
    totalTarget: target.target_value,
    autoFillEnabled: target.auto_fill_enabled ?? true,
  };
}

// Calculate progress and projections
export function calculateTargetProgress(
  target: ProductionTarget,
  actualProduction: number,
  currentDate: Date
): {
  dailyTarget: number;
  totalTarget: number;
  actual: number;
  percentage: number;
  remaining: number;
  daysRemaining: number;
  dailyNeeded: number;
  projectedCompletion: Date | null;
  onTrack: boolean;
} {
  const startDate = new Date(target.start_date);
  const endDate = target.end_date ? new Date(target.end_date) : null;
  
  const totalTarget = target.target_value;
  const dailyTarget = calculateDailyTarget(target, currentDate);
  const remaining = totalTarget - actualProduction;
  const percentage = totalTarget > 0 ? (actualProduction / totalTarget) * 100 : 0;
  
  // Days remaining
  const daysRemaining = endDate ? Math.max(0, differenceInDays(endDate, currentDate)) : 0;
  
  // Daily needed to complete on time
  const dailyNeeded = daysRemaining > 0 ? remaining / daysRemaining : remaining;
  
  // Projected completion date based on current rate
  const daysPassed = differenceInDays(currentDate, startDate) + 1;
  const avgDaily = daysPassed > 0 ? actualProduction / daysPassed : 0;
  const daysToComplete = avgDaily > 0 ? remaining / avgDaily : null;
  const projectedCompletion = daysToComplete !== null && daysToComplete > 0
    ? addDays(currentDate, Math.ceil(daysToComplete))
    : null;
  
  // On track if projected completion is before end date
  const onTrack = !endDate || (projectedCompletion && projectedCompletion <= endDate);

  return {
    dailyTarget,
    totalTarget,
    actual: actualProduction,
    percentage,
    remaining,
    daysRemaining,
    dailyNeeded,
    projectedCompletion,
    onTrack: !!onTrack,
  };
}

// Create production target
export function useCreateProductionTarget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ProductionTargetInput) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("production_targets")
        .insert({
          period_type: input.period_type,
          target_value: input.target_value,
          start_date: format(input.start_date, "yyyy-MM-dd"),
          end_date: input.end_date ? format(input.end_date, "yyyy-MM-dd") : null,
          calculation_method: input.calculation_method,
          notes: input.notes || null,
          is_active: input.is_active ?? true,
          target_name: input.target_name || null,
          daily_mining_target: input.daily_mining_target || 0,
          daily_washing_target: input.daily_washing_target || 0,
          daily_barging_target: input.daily_barging_target || 0,
          auto_fill_enabled: input.auto_fill_enabled ?? true,
          created_by: user.id,
          daily_overrides: input.daily_overrides || null,
          split_by_shift: input.split_by_shift ?? false,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["production-targets"] });
      queryClient.invalidateQueries({ queryKey: ["production-target-active"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets-active"] });
      toast.success("Target berhasil dibuat");
    },
    onError: (error) => {
      console.error("Create target error:", error);
      toast.error("Gagal membuat target");
    },
  });
}

// Update production target
export function useUpdateProductionTarget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...input }: ProductionTargetInput & { id: string }) => {
      const { data, error } = await supabase
        .from("production_targets")
        .update({
          period_type: input.period_type,
          target_value: input.target_value,
          start_date: format(input.start_date, "yyyy-MM-dd"),
          end_date: input.end_date ? format(input.end_date, "yyyy-MM-dd") : null,
          calculation_method: input.calculation_method,
          notes: input.notes || null,
          is_active: input.is_active,
          target_name: input.target_name || null,
          daily_mining_target: input.daily_mining_target || 0,
          daily_washing_target: input.daily_washing_target || 0,
          daily_barging_target: input.daily_barging_target || 0,
          auto_fill_enabled: input.auto_fill_enabled ?? true,
          daily_overrides: input.daily_overrides || null,
          split_by_shift: input.split_by_shift ?? false,
        })
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["production-targets"] });
      queryClient.invalidateQueries({ queryKey: ["production-target-active"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets-active"] });
      toast.success("Target berhasil diperbarui");
    },
    onError: (error) => {
      console.error("Update target error:", error);
      toast.error("Gagal memperbarui target");
    },
  });
}

// Delete production target
export function useDeleteProductionTarget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("production_targets")
        .delete()
        .eq("id", id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["production-targets"] });
      queryClient.invalidateQueries({ queryKey: ["production-target-active"] });
      queryClient.invalidateQueries({ queryKey: ["production-targets-active"] });
      toast.success("Target berhasil dihapus");
    },
    onError: (error) => {
      console.error("Delete target error:", error);
      toast.error("Gagal menghapus target");
    },
  });
}