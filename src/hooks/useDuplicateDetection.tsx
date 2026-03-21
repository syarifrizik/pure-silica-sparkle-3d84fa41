import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface DuplicateEquipmentGroup {
  operation_log_id: string;
  equipment_code: string;
  equipment_name: string;
  hm_start: number | null;
  hm_end: number | null;
  km_start: number | null;
  km_end: number | null;
  operator_name: string | null;
  fuel_filled: number | null;
  duplicate_count: number;
  duplicate_ids: string[];
}

export interface DuplicateLogSummary {
  operation_log_id: string;
  date: string;
  shift: string;
  report_title: string | null;
  total_duplicates: number;
  duplicate_groups: DuplicateEquipmentGroup[];
}

/**
 * Hook to detect duplicate equipment logs in the database
 */
export function useDuplicateDetection() {
  return useQuery({
    queryKey: ["duplicate-equipment-logs"],
    queryFn: async () => {
      // First, get all equipment logs with operation log info
      const { data: allLogs, error } = await supabase
        .from("equipment_logs")
        .select(`
          id,
          operation_log_id,
          equipment_code,
          equipment_name,
          hm_start,
          hm_end,
          km_start,
          km_end,
          operator_name,
          fuel_filled,
          operation_logs!inner(id, date, shift, report_title, deleted_at)
        `)
        .is("operation_logs.deleted_at", null)
        .order("operation_log_id", { ascending: true });

      if (error) throw error;

      // Group by operation_log_id and detect duplicates
      const duplicatesByLog = new Map<string, DuplicateLogSummary>();

      // Create a signature for each equipment entry
      const getSignature = (log: typeof allLogs[0]) => {
        return [
          log.operation_log_id,
          (log.equipment_code || "").toLowerCase().trim(),
          (log.equipment_name || "").toLowerCase().trim(),
          log.hm_start?.toString() || "",
          log.hm_end?.toString() || "",
          log.km_start?.toString() || "",
          log.km_end?.toString() || "",
          (log.operator_name || "").toLowerCase().trim(),
        ].join("|");
      };

      // Group by signature
      const signatureGroups = new Map<string, typeof allLogs>();
      
      allLogs.forEach((log) => {
        const sig = getSignature(log);
        if (!signatureGroups.has(sig)) {
          signatureGroups.set(sig, []);
        }
        signatureGroups.get(sig)!.push(log);
      });

      // Find duplicates (groups with more than 1 entry)
      signatureGroups.forEach((group, _sig) => {
        if (group.length > 1) {
          const firstLog = group[0];
          const opLog = firstLog.operation_logs as unknown as { id: string; date: string; shift: string; report_title: string | null };
          const operationLogId = firstLog.operation_log_id;

          if (!duplicatesByLog.has(operationLogId)) {
            duplicatesByLog.set(operationLogId, {
              operation_log_id: operationLogId,
              date: opLog.date,
              shift: opLog.shift,
              report_title: opLog.report_title,
              total_duplicates: 0,
              duplicate_groups: [],
            });
          }

          const summary = duplicatesByLog.get(operationLogId)!;
          summary.total_duplicates += group.length - 1; // Count extra entries
          summary.duplicate_groups.push({
            operation_log_id: operationLogId,
            equipment_code: firstLog.equipment_code || "",
            equipment_name: firstLog.equipment_name,
            hm_start: firstLog.hm_start,
            hm_end: firstLog.hm_end,
            km_start: firstLog.km_start,
            km_end: firstLog.km_end,
            operator_name: firstLog.operator_name,
            fuel_filled: firstLog.fuel_filled,
            duplicate_count: group.length,
            duplicate_ids: group.map((g) => g.id),
          });
        }
      });

      return Array.from(duplicatesByLog.values()).sort((a, b) => 
        new Date(b.date).getTime() - new Date(a.date).getTime()
      );
    },
  });
}

/**
 * Hook to delete duplicate equipment logs (keeps one, deletes the rest)
 */
export function useDeleteDuplicates() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (duplicateIds: string[]) => {
      // Delete all but the first ID
      const idsToDelete = duplicateIds.slice(1);
      
      if (idsToDelete.length === 0) return;

      const { error } = await supabase
        .from("equipment_logs")
        .delete()
        .in("id", idsToDelete);

      if (error) throw error;
      
      return idsToDelete.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["duplicate-equipment-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log"] });
      toast.success(`Berhasil menghapus ${count} duplikat`);
    },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus duplikat: ${error.message}`);
    },
  });
}

/**
 * Hook to delete ALL duplicates from a specific operation log
 */
export function useDeleteAllDuplicatesFromLog() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (duplicateGroups: DuplicateEquipmentGroup[]) => {
      let totalDeleted = 0;

      for (const group of duplicateGroups) {
        // Keep the first, delete the rest
        const idsToDelete = group.duplicate_ids.slice(1);
        
        if (idsToDelete.length > 0) {
          const { error } = await supabase
            .from("equipment_logs")
            .delete()
            .in("id", idsToDelete);

          if (error) throw error;
          totalDeleted += idsToDelete.length;
        }
      }

      return totalDeleted;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["duplicate-equipment-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log"] });
      toast.success(`Berhasil menghapus ${count} duplikat`);
    },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus duplikat: ${error.message}`);
    },
  });
}

/**
 * Hook to delete ALL duplicates across all operation logs
 */
export function useDeleteAllDuplicates() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (allDuplicates: DuplicateLogSummary[]) => {
      let totalDeleted = 0;

      for (const logSummary of allDuplicates) {
        for (const group of logSummary.duplicate_groups) {
          // Keep the first, delete the rest
          const idsToDelete = group.duplicate_ids.slice(1);
          
          if (idsToDelete.length > 0) {
            const { error } = await supabase
              .from("equipment_logs")
              .delete()
              .in("id", idsToDelete);

            if (error) throw error;
            totalDeleted += idsToDelete.length;
          }
        }
      }

      return totalDeleted;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["duplicate-equipment-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log"] });
      toast.success(`Berhasil menghapus ${count} duplikat dari semua laporan`);
    },
    onError: (error: Error) => {
      toast.error(`Gagal menghapus duplikat: ${error.message}`);
    },
  });
}
