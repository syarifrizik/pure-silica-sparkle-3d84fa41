import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import type { ParsedData, ParsedProductionRow, ParsedEquipmentRow } from "@/components/operation-log/BulkUploadDialog";

export function useBulkUpsertOperationLogs() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (data: ParsedData) => {
      if (!user?.id) throw new Error("User not authenticated");

      const validProduction = data.production.filter((r) => r.isValid);
      const validEquipment = data.equipment.filter((r) => r.isValid);

      let insertedCount = 0;
      let updatedCount = 0;
      let errorCount = 0;

      // Group equipment by date+shift for matching
      const equipmentByKey: Record<string, ParsedEquipmentRow[]> = {};
      validEquipment.forEach((eq) => {
        const key = `${eq.date}_${eq.shift}`;
        if (!equipmentByKey[key]) equipmentByKey[key] = [];
        equipmentByKey[key].push(eq);
      });

      // Process each production row
      for (const prod of validProduction) {
        try {
          const key = `${prod.date}_${prod.shift}`;

          // Check if log exists
          const { data: existing } = await supabase
            .from("operation_logs")
            .select("id")
            .eq("date", prod.date)
            .eq("shift", prod.shift)
            .maybeSingle();

          if (existing) {
            // Update existing log
            const { error: updateError } = await supabase
              .from("operation_logs")
              .update({
                pit_location: prod.pitLocation || null,
                mining_volume: prod.mining,
                washing_volume: prod.washing,
                barging_volume: prod.barging,
                stock_ore: prod.stockOre,
                production_target: prod.target,
                weather: prod.weather || null,
                notes: prod.notes || null,
                updated_at: new Date().toISOString(),
              })
              .eq("id", existing.id);

            if (updateError) throw updateError;

            // Delete old equipment logs and insert new ones
            await supabase.from("equipment_logs").delete().eq("operation_log_id", existing.id);

            const equipForThis = equipmentByKey[key] || [];
            if (equipForThis.length > 0) {
              const { error: eqError } = await supabase.from("equipment_logs").insert(
                equipForThis.map((eq) => ({
                  operation_log_id: existing.id,
                  equipment_name: eq.equipmentName,
                  equipment_code: eq.equipmentCode || null,
                  hm_start: eq.hmStart,
                  hm_end: eq.hmEnd,
                  fuel_filled: eq.fuelUsed,
                  status: eq.status,
                  operator_name: eq.operatorName || null,
                  notes: eq.notes || null,
                }))
              );
              if (eqError) throw eqError;
            }

            updatedCount++;
          } else {
            // Insert new log
            const { data: newLog, error: insertError } = await supabase
              .from("operation_logs")
              .insert({
                created_by: user.id,
                date: prod.date,
                shift: prod.shift,
                pit_location: prod.pitLocation || null,
                mining_volume: prod.mining,
                washing_volume: prod.washing,
                barging_volume: prod.barging,
                stock_ore: prod.stockOre,
                production_target: prod.target,
                weather: prod.weather || null,
                notes: prod.notes || null,
                visibility: "team",
              })
              .select()
              .single();

            if (insertError) throw insertError;

            // Insert equipment logs
            const equipForThis = equipmentByKey[key] || [];
            if (equipForThis.length > 0) {
              const { error: eqError } = await supabase.from("equipment_logs").insert(
                equipForThis.map((eq) => ({
                  operation_log_id: newLog.id,
                  equipment_name: eq.equipmentName,
                  equipment_code: eq.equipmentCode || null,
                  hm_start: eq.hmStart,
                  hm_end: eq.hmEnd,
                  fuel_filled: eq.fuelUsed,
                  status: eq.status,
                  operator_name: eq.operatorName || null,
                  notes: eq.notes || null,
                }))
              );
              if (eqError) throw eqError;
            }

            insertedCount++;
          }
        } catch (err) {
          console.error("Error processing row:", prod, err);
          errorCount++;
        }
      }

      return { insertedCount, updatedCount, errorCount };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log-dates"] });
      queryClient.invalidateQueries({ queryKey: ["equipment-history"] });
      queryClient.invalidateQueries({ queryKey: ["last-operation-log"] });

      let message = "";
      if (result.insertedCount > 0) message += `${result.insertedCount} baru, `;
      if (result.updatedCount > 0) message += `${result.updatedCount} diupdate, `;
      if (result.errorCount > 0) message += `${result.errorCount} gagal`;
      message = message.replace(/, $/, "");

      toast({
        title: "Upload Selesai",
        description: message || "Tidak ada data yang diproses",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal Upload",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

export function useBulkDeleteOperationLogs() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) throw new Error("No IDs provided");

      // Delete all selected logs (equipment_logs will cascade)
      const { error } = await supabase
        .from("operation_logs")
        .delete()
        .in("id", ids);

      if (error) throw error;

      return ids.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["operation-logs"] });
      queryClient.invalidateQueries({ queryKey: ["operation-log-dates"] });
      toast({
        title: "Berhasil",
        description: `${count} laporan berhasil dihapus`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal Menghapus",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}
