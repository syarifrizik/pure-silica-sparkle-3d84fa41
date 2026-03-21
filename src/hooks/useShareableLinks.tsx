import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import type { ShareableLink, PendingSubmission, SubmissionData, EquipmentSubmission } from '@/types/shareableLink';
import type { Json } from '@/integrations/supabase/types';
import { generateFullAutoNotes } from '@/utils/autoNotesGenerator';
import { parseWeatherString } from '@/components/operation-log/WeatherTimeline';

// Generate random alphanumeric code
const generateCode = (length: number = 8): string => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const useShareableLinks = () => {
  const [links, setLinks] = useState<ShareableLink[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchLinks = useCallback(async () => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('shareable_links')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      // Parse allowed_fields from JSONB
      const parsedLinks = (data || []).map(link => ({
        ...link,
        allowed_fields: Array.isArray(link.allowed_fields) 
          ? link.allowed_fields 
          : JSON.parse(link.allowed_fields as string || '[]'),
      })) as ShareableLink[];
      
      setLinks(parsedLinks);
    } catch (error: any) {
      console.error('Error fetching links:', error);
      toast({
        title: 'Error',
        description: 'Gagal memuat daftar link',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  const createLink = async (
    name: string,
    shift: 'pagi' | 'malam',
    allowedFields: string[],
    linkType: 'production' | 'hm_km' | 'fuel' | 'full' = 'full',
    autoApprove: boolean = false
  ): Promise<ShareableLink | null> => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error('Not authenticated');

      const code = generateCode(10);
      
      const { data, error } = await supabase
        .from('shareable_links')
        .insert({
          code,
          name,
          shift,
          allowed_fields: allowedFields,
          created_by: userData.user.id,
          link_type: linkType,
          auto_approve: autoApprove,
        })
        .select()
        .single();

      if (error) throw error;

      const newLink = {
        ...data,
        allowed_fields: allowedFields,
      } as ShareableLink;

      setLinks(prev => [newLink, ...prev]);
      
      toast({
        title: 'Berhasil',
        description: 'Link berhasil dibuat',
      });

      return newLink;
    } catch (error: any) {
      console.error('Error creating link:', error);
      toast({
        title: 'Error',
        description: error.message || 'Gagal membuat link',
        variant: 'destructive',
      });
      return null;
    }
  };

  const updateLink = async (
    id: string,
    updates: Partial<Pick<ShareableLink, 'name' | 'shift' | 'allowed_fields' | 'is_active' | 'auto_approve' | 'link_type'>>
  ): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from('shareable_links')
        .update(updates)
        .eq('id', id);

      if (error) throw error;

      setLinks(prev =>
        prev.map(link =>
          link.id === id ? { ...link, ...updates } : link
        )
      );

      toast({
        title: 'Berhasil',
        description: 'Link berhasil diperbarui',
      });

      return true;
    } catch (error: any) {
      console.error('Error updating link:', error);
      toast({
        title: 'Error',
        description: 'Gagal memperbarui link',
        variant: 'destructive',
      });
      return false;
    }
  };

  const deleteLinks = async (ids: string[]): Promise<boolean> => {
    try {
      // Step 0: Fetch link details for history before deleting
      const { data: linksToDelete } = await supabase
        .from('shareable_links')
        .select('*')
        .in('id', ids);

      // Record deletion history
      if (linksToDelete && linksToDelete.length > 0) {
        const historyRecords = linksToDelete.map(link => ({
          submission_id: null,
          changed_by: 'Admin',
          action: 'link_deleted',
          previous_data: {
            link_id: link.id,
            link_name: link.name,
            link_code: link.code,
            shift: link.shift,
            auto_approve: link.auto_approve,
            allowed_fields: link.allowed_fields,
            created_at: link.created_at,
          },
          new_data: null,
        }));
        
        await supabase
          .from('submission_history')
          .insert(historyRecords);
      }

      // Step 1: Get all pending_submissions from these links
      const { data: submissions } = await supabase
        .from('pending_submissions')
        .select('id')
        .in('link_id', ids);
      
      const submissionIds = submissions?.map(s => s.id) || [];
      
      // Step 2: Delete submission_history related to these submissions first
      if (submissionIds.length > 0) {
        await supabase
          .from('submission_history')
          .delete()
          .in('submission_id', submissionIds);
      }
      
      // Step 3: Now delete the links (CASCADE will delete pending_submissions)
      const { error } = await supabase
        .from('shareable_links')
        .delete()
        .in('id', ids);

      if (error) throw error;

      setLinks(prev => prev.filter(link => !ids.includes(link.id)));

      toast({
        title: 'Berhasil',
        description: `${ids.length} link berhasil dihapus`,
      });

      return true;
    } catch (error: any) {
      console.error('Error deleting links:', error);
      toast({
        title: 'Error',
        description: 'Gagal menghapus link',
        variant: 'destructive',
      });
      return false;
    }
  };

  useEffect(() => {
    fetchLinks();
  }, [fetchLinks]);

  return {
    links,
    isLoading,
    fetchLinks,
    createLink,
    updateLink,
    deleteLinks,
  };
};

// Hook for public form - get link by code
export const usePublicLink = (code: string) => {
  const [link, setLink] = useState<ShareableLink | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const fetchLink = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const { data, error: fetchError } = await supabase
          .from('shareable_links')
          .select('*')
          .eq('code', code)
          .eq('is_active', true)
          .single();

        if (fetchError) {
          if (fetchError.code === 'PGRST116') {
            setError('Link tidak ditemukan atau sudah tidak aktif');
          } else {
            throw fetchError;
          }
          return;
        }

        setLink({
          ...data,
          allowed_fields: Array.isArray(data.allowed_fields)
            ? data.allowed_fields
            : JSON.parse(data.allowed_fields as string || '[]'),
        } as ShareableLink);
      } catch (err: any) {
        console.error('Error fetching link:', err);
        setError('Gagal memuat link');
      } finally {
        setIsLoading(false);
      }
    };

    if (code) {
      fetchLink();
    }
  }, [code]);

  const submitData = async (
    date: string,
    shift: 'pagi' | 'malam',
    data: SubmissionData,
    equipmentData: EquipmentSubmission[],
    submittedByName?: string
  ): Promise<boolean> => {
    if (!link) return false;

    try {
      // Check if same date+shift already has an approved submission from this link
      const { data: approvedSubmissions, error: existingSubmissionError } = await supabase
        .from('pending_submissions')
        .select('id, status')
        .eq('link_id', link.id)
        .eq('date', date)
        .eq('shift', shift)
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(1);

      if (existingSubmissionError) throw existingSubmissionError;

      const existingSubmission = approvedSubmissions?.[0] || null;
      const isEdit = !!existingSubmission;

      // DON'T auto-inject is_revision here - let the client control it
      // The client sets is_revision: true only when user explicitly clicks "Minta Perubahan"
      // This prevents complementary submissions (BBM after Timesheet) from being treated as revisions
      const enrichedData = { ...data } as Record<string, unknown>;
      // Only keep is_revision if client already set it (from revision mode button)
      // Don't auto-set it just because an operation_log exists

      const insertData: {
        link_id: string;
        submitted_by_name: string | null;
        date: string;
        shift: string;
        data: Json;
        equipment_data: Json;
        is_edit?: boolean;
        is_edit_request?: boolean;
        original_submission_id?: string | null;
      } = {
        link_id: link.id,
        submitted_by_name: submittedByName || null,
        date,
        shift,
        data: enrichedData as Json,
        equipment_data: equipmentData as unknown as Json,
        is_edit: isEdit,
        // Only mark as edit_request if client explicitly set is_revision (user clicked "Minta Perubahan")
        is_edit_request: isEdit && !!(data as any).is_revision,
        original_submission_id: existingSubmission?.id || null,
      };
      
      const { error } = await supabase
        .from('pending_submissions')
        .insert(insertData);

      if (error) throw error;

      // Create notification for the admin who created the link
      try {
        const shiftLabel = shift === 'pagi' ? 'Shift Pagi' : 'Shift Malam';
        const editTag = isEdit ? ' (Edit)' : '';
        const notificationData = {
          user_id: link.created_by,
          type: 'submission_received',
          title: `Data ${isEdit ? 'Edit' : 'Baru'} dari Tim`,
          message: `${submittedByName || 'Seseorang'} mengirim data${editTag} dari "${link.name}" - ${date} ${shiftLabel}`,
          link: '/tools/operation-log/review',
          metadata: {
            link_id: link.id,
            link_name: link.name,
            date,
            shift,
            submitted_by: submittedByName,
            is_edit: isEdit,
          },
        };
        
        await supabase.rpc('create_notification', {
          p_user_id: link.created_by,
          p_type: 'submission_received',
          p_title: notificationData.title,
          p_message: notificationData.message,
          p_link: notificationData.link,
          p_metadata: notificationData.metadata,
        });
      } catch (notifyError) {
        // Don't fail if notification fails
        console.error('Failed to send notification:', notifyError);
      }

      // Determine feedback based on link's auto_approve flag
      const linkAutoApprove = (link as any).auto_approve === true;
      
      if (linkAutoApprove && !isEdit) {
        toast({
          title: 'Berhasil',
          description: 'Data berhasil dikirim dan otomatis diproses ke Operation Log',
        });
      } else {
        toast({
          title: 'Berhasil',
          description: isEdit 
            ? 'Permintaan edit dikirim, menunggu persetujuan admin'
            : 'Data berhasil dikirim, menunggu persetujuan admin',
        });
      }

      return true;
    } catch (err: any) {
      console.error('Error submitting data:', err);
      const errorDetail = err?.message || err?.details || '';
      toast({
        title: 'Gagal mengirim data',
        description: errorDetail 
          ? `Error: ${errorDetail}` 
          : 'Terjadi kesalahan saat mengirim data. Silakan coba lagi.',
        variant: 'destructive',
      });
      return false;
    }
  };

  return {
    link,
    isLoading,
    error,
    submitData,
  };
};

// Hook for admin - manage pending submissions with realtime
export const usePendingSubmissions = () => {
  const [submissions, setSubmissions] = useState<PendingSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchSubmissions = useCallback(async () => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('pending_submissions')
        .select(`
          *,
          shareable_links (*)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const parsed = (data || []).map(sub => ({
        ...sub,
        data: typeof sub.data === 'string' ? JSON.parse(sub.data) : sub.data,
        equipment_data: typeof sub.equipment_data === 'string' 
          ? JSON.parse(sub.equipment_data) 
          : (sub.equipment_data || []),
        shareable_links: sub.shareable_links ? {
          ...sub.shareable_links,
          allowed_fields: Array.isArray(sub.shareable_links.allowed_fields)
            ? sub.shareable_links.allowed_fields
            : JSON.parse(sub.shareable_links.allowed_fields as string || '[]'),
        } : undefined,
      })) as PendingSubmission[];

      setSubmissions(parsed);
    } catch (error: any) {
      console.error('Error fetching submissions:', error);
      toast({
        title: 'Error',
        description: 'Gagal memuat submissions',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  // Setup realtime subscription
  useEffect(() => {
    fetchSubmissions();

    const channel = supabase
      .channel('pending_submissions_realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pending_submissions',
        },
        (payload) => {
          console.log('Realtime update:', payload);
          // Refetch to get joined data
          fetchSubmissions();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchSubmissions]);

  const approveSubmission = async (submission: PendingSubmission): Promise<boolean> => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error('Not authenticated');

      // SMART MERGE: Check if operation_log for this date+shift already exists
      const { data: existingLog, error: findError } = await supabase
        .from('operation_logs')
        .select('id')
        .eq('date', submission.date)
        .eq('shift', submission.shift)
        .is('deleted_at', null)
        .maybeSingle();

      if (findError) throw findError;

      let operationLogId: string;
      const submitterLabel = submission.submitted_by_name && submission.submitted_by_name.trim() && submission.submitted_by_name.trim() !== 'Anonim' 
        ? submission.submitted_by_name 
        : null;
      const submissionNote = submitterLabel 
        ? `${submitterLabel} (${new Date().toLocaleString('id-ID')})` 
        : `(${new Date().toLocaleString('id-ID')})`;

      if (existingLog) {
        // BACKUP: Save current equipment data before merge
        const { data: currentEquipmentLogs } = await supabase
          .from('equipment_logs')
          .select('*')
          .eq('operation_log_id', existingLog.id);

        // Store backup in submission for potential revert
        if (currentEquipmentLogs && currentEquipmentLogs.length > 0) {
          await supabase
            .from('pending_submissions')
            .update({ backup_equipment_data: currentEquipmentLogs })
            .eq('id', submission.id);
        }

        // Record history
        try {
          await supabase
            .from('submission_history')
            .insert([{
              submission_id: submission.id,
              changed_by: submission.submitted_by_name || 'Anonim',
              action: 'approved',
              previous_data: currentEquipmentLogs 
                ? JSON.parse(JSON.stringify({ equipment_logs: currentEquipmentLogs })) 
                : null,
              new_data: JSON.parse(JSON.stringify({ 
                equipment_data: submission.equipment_data, 
                data: submission.data 
              })),
            }]);
        } catch (historyError) {
          // Don't fail if history insert fails
          console.error('Failed to record history:', historyError);
        }

        // MODE: MERGE - Update existing operation_log
        const updateData: Record<string, unknown> = {};
        
        // Merge numeric fields: Only update if new value > 0
        if (submission.data.mining_volume && submission.data.mining_volume > 0) {
          updateData.mining_volume = submission.data.mining_volume;
        }
        if (submission.data.washing_volume && submission.data.washing_volume > 0) {
          updateData.washing_volume = submission.data.washing_volume;
        }
        if (submission.data.barging_volume && submission.data.barging_volume > 0) {
          updateData.barging_volume = submission.data.barging_volume;
        }
        if (submission.data.production_target && submission.data.production_target > 0) {
          updateData.production_target = submission.data.production_target;
          updateData.production_unit = 'ton';
        }
        // Pit breakdown support (Issue 4)
        if (submission.data.mining_pit_breakdown && Array.isArray(submission.data.mining_pit_breakdown) && submission.data.mining_pit_breakdown.length > 0) {
          updateData.mining_pit_breakdown = submission.data.mining_pit_breakdown;
        }
        if (submission.data.washing_pit_breakdown && Array.isArray(submission.data.washing_pit_breakdown) && submission.data.washing_pit_breakdown.length > 0) {
          updateData.washing_pit_breakdown = submission.data.washing_pit_breakdown;
        }
        if (submission.data.barging_pit_breakdown && Array.isArray(submission.data.barging_pit_breakdown) && submission.data.barging_pit_breakdown.length > 0) {
          updateData.barging_pit_breakdown = submission.data.barging_pit_breakdown;
        }
        if (submission.data.stock_ore && submission.data.stock_ore > 0) {
          updateData.stock_ore = submission.data.stock_ore;
        }
        if (submission.data.stock_ore_added && submission.data.stock_ore_added > 0) {
          updateData.stock_ore_added = submission.data.stock_ore_added;
        }
        if (submission.data.fuel_stock_start && submission.data.fuel_stock_start > 0) {
          updateData.fuel_stock_start = submission.data.fuel_stock_start;
        }
        if (submission.data.fuel_stock_end && submission.data.fuel_stock_end > 0) {
          updateData.fuel_stock_end = submission.data.fuel_stock_end;
        }
        if (submission.data.fuel_added && submission.data.fuel_added > 0) {
          updateData.fuel_added = submission.data.fuel_added;
        }
        
        // Merge text fields: Only update if value exists
        if (submission.data.weather) {
          updateData.weather = submission.data.weather;
        }
        if (submission.data.notes) {
          updateData.notes = submission.data.notes;
        }
        if (submission.data.pit_location) {
          updateData.pit_location = submission.data.pit_location;
        }

        // Append to auto_notes for tracking
        const { data: currentLog } = await supabase
          .from('operation_logs')
          .select('auto_notes')
          .eq('id', existingLog.id)
          .single();
        
        const existingNotes = currentLog?.auto_notes || '';
        const mergeTimestamp = `[Merged from pending submission @ ${new Date().toISOString()}]`;
        updateData.auto_notes = existingNotes 
          ? `${existingNotes}\n${mergeTimestamp}` 
          : mergeTimestamp;
        updateData.updated_at = new Date().toISOString();

        // Update the existing operation_log
        if (Object.keys(updateData).length > 0) {
          const { error: updateLogError } = await supabase
            .from('operation_logs')
            .update(updateData)
            .eq('id', existingLog.id);

          if (updateLogError) throw updateLogError;
        }

        operationLogId = existingLog.id;

        // MERGE equipment logs: Update or insert based on equipment_code
        if (submission.equipment_data && submission.equipment_data.length > 0) {
          // Get existing equipment logs
          const { data: existingEquipment } = await supabase
            .from('equipment_logs')
            .select('*')
            .eq('operation_log_id', existingLog.id);

          for (const eq of submission.equipment_data) {
            // Find matching equipment by code or name
            const existingEq = existingEquipment?.find(e => 
              (e.equipment_code && e.equipment_code === eq.equipment_code) ||
              (e.equipment_name === eq.equipment_name)
            );

            if (existingEq) {
              // UPDATE existing equipment log - merge data
              const eqUpdateData: Record<string, unknown> = {};
              const eqClearFields: string[] = (eq as any).__clear_fields || [];
              
              // Handle __clear_fields: explicitly null out cleared fields
              if (eqClearFields.includes('operator_name')) eqUpdateData.operator_name = null;
              else if (eq.operator_name) eqUpdateData.operator_name = eq.operator_name;
              
              if (eqClearFields.includes('hm_start')) eqUpdateData.hm_start = null;
              else if (eq.hm_start !== undefined && eq.hm_start > 0) eqUpdateData.hm_start = eq.hm_start;
              
              if (eqClearFields.includes('hm_end')) eqUpdateData.hm_end = null;
              else if (eq.hm_end !== undefined && eq.hm_end > 0) eqUpdateData.hm_end = eq.hm_end;
              
              if (eqClearFields.includes('km_start')) eqUpdateData.km_start = null;
              else if (eq.km_start !== undefined && eq.km_start > 0) eqUpdateData.km_start = eq.km_start;
              
              if (eqClearFields.includes('km_end')) eqUpdateData.km_end = null;
              else if (eq.km_end !== undefined && eq.km_end > 0) eqUpdateData.km_end = eq.km_end;
              
              if (eqClearFields.includes('fuel_filled')) eqUpdateData.fuel_filled = null;
              else if (eq.fuel_used !== undefined && eq.fuel_used > 0) eqUpdateData.fuel_filled = eq.fuel_used;
              
              // Always pass status through (handles standby revert from __clear_fields)
              if (eqClearFields.includes('status')) eqUpdateData.status = eq.status || 'standby';
              else if (eq.status) eqUpdateData.status = eq.status;
              
              if (eq.notes) eqUpdateData.notes = eq.notes;
              // Persist ALL pending flags (clear if in __clear_fields)
              if (eqClearFields.includes('hm_pending')) eqUpdateData.hm_pending = false;
              else if (eq.hm_pending !== undefined) eqUpdateData.hm_pending = eq.hm_pending;
              if (eqClearFields.includes('km_pending')) eqUpdateData.km_pending = false;
              else if (eq.km_pending !== undefined) eqUpdateData.km_pending = eq.km_pending;
              if (eqClearFields.includes('fuel_pending')) eqUpdateData.fuel_pending = false;
              else if (eq.fuel_pending !== undefined) eqUpdateData.fuel_pending = eq.fuel_pending;

              if (Object.keys(eqUpdateData).length > 0) {
                await supabase
                  .from('equipment_logs')
                  .update(eqUpdateData)
                  .eq('id', existingEq.id);
              }
            } else {
              // INSERT new equipment log
              await supabase
                .from('equipment_logs')
                .insert({
                  operation_log_id: existingLog.id,
                  equipment_name: eq.equipment_name,
                  equipment_code: eq.equipment_code || null,
                  operator_name: eq.operator_name || null,
                  hm_start: eq.hm_start || 0,
                  hm_end: eq.hm_end || 0,
                  km_start: eq.km_start || 0,
                  km_end: eq.km_end || 0,
                  fuel_filled: eq.fuel_used || 0,
                  status: eq.status || (
                    // Only default to 'operasi' if has HM/KM/operator data, not fuel-only
                    ((eq.operator_name && eq.operator_name !== '-') || eq.hm_start || eq.hm_end || eq.km_start || eq.km_end || eq.hm_pending || eq.km_pending)
                      ? 'operasi'
                      : (eq.fuel_used ? 'standby' : 'standby')
                  ),
                  notes: eq.notes || null,
                  uses_hm: eq.uses_hm ?? true,
                  uses_km: eq.uses_km ?? false,
                  uses_fuel: eq.uses_fuel ?? true,
                  hm_pending: eq.hm_pending ?? false,
                  km_pending: eq.km_pending ?? false,
                  fuel_pending: eq.fuel_pending ?? false,
                  vendor: eq.vendor || null,
                  is_production: eq.is_production ?? null,
                });
            }
          }
        }

        toast({
          title: 'Data Berhasil Dimerge',
          description: `Data dari ${submission.submitted_by_name || 'Anonim'} berhasil digabung ke Operation Log yang sudah ada`,
        });

      } else {
        // MODE: INSERT - Create new operation_log
        const { data: operationLog, error: createError } = await supabase
          .from('operation_logs')
          .insert({
            date: submission.date,
            shift: submission.shift,
            created_by: userData.user.id,
            mining_volume: submission.data.mining_volume || 0,
            washing_volume: submission.data.washing_volume || 0,
            barging_volume: submission.data.barging_volume || 0,
            production_target: submission.data.production_target || 0,
            production_unit: 'ton',
            stock_ore: submission.data.stock_ore || 0,
            stock_ore_added: submission.data.stock_ore_added || 0,
            weather: submission.data.weather || null,
            notes: submission.data.notes || null,
            pit_location: submission.data.pit_location || null,
            fuel_stock_start: submission.data.fuel_stock_start || 0,
            fuel_stock_end: submission.data.fuel_stock_end || 0,
            fuel_added: submission.data.fuel_added || 0,
            mining_pit_breakdown: submission.data.mining_pit_breakdown || null,
            washing_pit_breakdown: submission.data.washing_pit_breakdown || null,
            barging_pit_breakdown: submission.data.barging_pit_breakdown || null,
            auto_notes: `[Created from pending submission @ ${new Date().toISOString()}]`,
            visibility: 'team',
          })
          .select()
          .single();

        if (createError) throw createError;
        operationLogId = operationLog.id;

        // Create equipment logs if any
        if (submission.equipment_data && submission.equipment_data.length > 0) {
          const equipmentLogs = submission.equipment_data.map(eq => ({
            operation_log_id: operationLogId,
            equipment_name: eq.equipment_name,
            equipment_code: eq.equipment_code || null,
            operator_name: eq.operator_name || null,
            hm_start: eq.hm_start || 0,
            hm_end: eq.hm_end || 0,
            km_start: eq.km_start || 0,
            km_end: eq.km_end || 0,
            fuel_filled: eq.fuel_used || 0,
            status: eq.status || (
              ((eq.operator_name && eq.operator_name !== '-') || eq.hm_start || eq.hm_end || eq.km_start || eq.km_end || eq.hm_pending || eq.km_pending)
                ? 'operasi'
                : 'standby'
            ),
            notes: eq.notes || null,
            uses_hm: eq.uses_hm ?? true,
            uses_km: eq.uses_km ?? false,
            uses_fuel: eq.uses_fuel ?? true,
            hm_pending: eq.hm_pending ?? false,
            km_pending: eq.km_pending ?? false,
            fuel_pending: eq.fuel_pending ?? false,
            vendor: eq.vendor || null,
            is_production: eq.is_production ?? null,
          }));

          const { error: eqError } = await supabase
            .from('equipment_logs')
            .insert(equipmentLogs);

          if (eqError) console.error('Error creating equipment logs:', eqError);
        }

        toast({
          title: 'Berhasil',
          description: 'Submission disetujui dan Operation Log baru dibuat',
        });
      }

      // Update submission status
      const { error: updateError } = await supabase
        .from('pending_submissions')
        .update({
          status: 'approved',
          reviewed_by: userData.user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', submission.id);

      if (updateError) throw updateError;

      // Regenerate full auto_notes after approval (matching OperationLogForm format)
      if (operationLogId) {
        try {
          // Fetch the final equipment logs from DB
          const { data: finalEquipLogs } = await supabase
            .from('equipment_logs')
            .select('*')
            .eq('operation_log_id', operationLogId);

          // Fetch the final operation log for weather/pit data
          const { data: finalOpLog } = await supabase
            .from('operation_logs')
            .select('weather, notes, shift, mining_pit_breakdown, washing_pit_breakdown, barging_pit_breakdown, auto_notes')
            .eq('id', operationLogId)
            .single();

          if (finalEquipLogs && finalOpLog) {
            // Parse weather entries from notes
            let weatherEntries: any[] = [];
            let weatherSource = '';
            const notesStr = finalOpLog.notes || '';
            const weatherMatch = notesStr.match(/\[Weather Timeline: ([^\]]+)\]/);
            if (weatherMatch?.[1]) {
              weatherEntries = parseWeatherString(weatherMatch[1], finalOpLog.shift as 'pagi' | 'malam');
            }
            
            // Extract weather source from existing auto_notes
            const existingAutoLines = (finalOpLog.auto_notes || '').split('\n');
            const sourceLine = existingAutoLines.find((l: string) => l.startsWith('Sumber cuaca:'));
            if (sourceLine) {
              weatherSource = sourceLine.replace('Sumber cuaca: ', '');
            }

            const parsePB = (raw: any) => {
              if (!raw) return [];
              try {
                const arr = Array.isArray(raw) ? raw : JSON.parse(raw);
                return arr.map((p: any) => ({ pitName: p.pitName || '', volume: p.volume || 0 }));
              } catch { return []; }
            };

            const fullAutoNotes = generateFullAutoNotes({
              equipmentLogs: finalEquipLogs.map(eq => ({
                ...eq,
                operator_pending: false,
              })),
              shift: finalOpLog.shift,
              weatherEntries: weatherEntries.length > 0 ? weatherEntries : undefined,
              weatherSource: weatherSource || undefined,
              miningPitBreakdown: parsePB(finalOpLog.mining_pit_breakdown),
              washingPitBreakdown: parsePB(finalOpLog.washing_pit_breakdown),
              bargingPitBreakdown: parsePB(finalOpLog.barging_pit_breakdown),
            });

            if (fullAutoNotes) {
              await supabase
                .from('operation_logs')
                .update({ auto_notes: fullAutoNotes })
                .eq('id', operationLogId);
            }
          }
        } catch (err) {
          console.warn('Failed to regenerate auto_notes after approval:', err);
        }
        }

        // Auto-allocate active production targets
        try {
          const { data: finalLog } = await supabase
            .from('operation_logs')
            .select('mining_volume, washing_volume, barging_volume, date')
            .eq('id', operationLogId)
            .single();

          if (finalLog) {
            const hasProdData = (finalLog.mining_volume || 0) > 0 || (finalLog.washing_volume || 0) > 0 || (finalLog.barging_volume || 0) > 0;
            if (hasProdData) {
              // Check if targets already allocated
              const { data: existingTargets } = await supabase
                .from('operation_log_targets')
                .select('id')
                .eq('operation_log_id', operationLogId)
                .limit(1);

              if (!existingTargets || existingTargets.length === 0) {
                // Find active targets that overlap this date
                const { data: activeTargets } = await supabase
                  .from('production_targets')
                  .select('*')
                  .eq('is_active', true)
                  .lte('start_date', finalLog.date)
                  .or(`end_date.is.null,end_date.gte.${finalLog.date}`);

                if (activeTargets && activeTargets.length > 0) {
                  const targetAllocations = activeTargets.map(t => ({
                    operation_log_id: operationLogId,
                    production_target_id: t.id,
                    mining_contribution: finalLog.mining_volume || 0,
                    washing_contribution: finalLog.washing_volume || 0,
                    barging_contribution: finalLog.barging_volume || 0,
                  }));

                  await supabase
                    .from('operation_log_targets')
                    .insert(targetAllocations);
                }
              }
            }
          }
        } catch (err) {
          console.warn('Failed to auto-allocate production targets:', err);
        }

      return true;
    } catch (error: any) {
      console.error('Error approving submission:', error);
      toast({
        title: 'Error',
        description: error.message || 'Gagal menyetujui submission',
        variant: 'destructive',
      });
      return false;
    }
  };

  const rejectSubmission = async (id: string, reason: string): Promise<boolean> => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error('Not authenticated');

      const { error } = await supabase
        .from('pending_submissions')
        .update({
          status: 'rejected' as const,
          rejection_reason: reason,
          reviewed_by: userData.user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (error) throw error;

      toast({
        title: 'Submission Ditolak',
        description: 'Submission telah ditolak',
      });

      return true;
    } catch (error: any) {
      console.error('Error rejecting submission:', error);
      toast({
        title: 'Error',
        description: 'Gagal menolak submission',
        variant: 'destructive',
      });
      return false;
    }
  };

  const deleteSubmissions = async (ids: string[]): Promise<boolean> => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const changedBy = userData?.user?.email || 'Admin';

      // Fetch full submission data before deleting (for history)
      const { data: subsToDelete } = await supabase
        .from('pending_submissions')
        .select('*, shareable_links(name, shift, category_id)')
        .in('id', ids);

      // Record deletion in submission_history FIRST (before deleting, to avoid FK issues)
      if (subsToDelete && subsToDelete.length > 0) {
        const historyEntries = subsToDelete.map((sub: any) => ({
          submission_id: null as string | null,
          changed_by: changedBy,
          action: 'deleted',
          previous_data: JSON.parse(JSON.stringify({
            original_id: sub.id,
            date: sub.date,
            shift: sub.shift,
            status: sub.status,
            submitted_by_name: sub.submitted_by_name,
            link_name: sub.shareable_links?.name || null,
            link_id: sub.link_id,
            data: sub.data,
            equipment_data: sub.equipment_data,
          })),
          new_data: null as null,
        }));

        const { error: histInsertError } = await supabase.from('submission_history').insert(historyEntries);
        if (histInsertError) {
          console.warn('Error inserting deletion history:', histInsertError);
        }
      }

      // Delete related submission_history entries that reference these submissions (FK constraint)
      const { error: historyError } = await supabase
        .from('submission_history')
        .delete()
        .in('submission_id', ids);

      if (historyError) {
        console.warn('Error deleting submission history:', historyError);
      }

      // Then delete the submissions
      const { error } = await supabase
        .from('pending_submissions')
        .delete()
        .in('id', ids);

      if (error) throw error;

      toast({
        title: 'Berhasil',
        description: `${ids.length} submission berhasil dihapus`,
      });

      return true;
    } catch (error: any) {
      console.error('Error deleting submissions:', error);
      toast({
        title: 'Error',
        description: 'Gagal menghapus submissions: ' + (error?.message || ''),
        variant: 'destructive',
      });
      return false;
    }
  };

  // Revert approved submission back to pending (and optionally delete created operation log)
  const revertSubmission = async (submission: PendingSubmission, deleteOperationLog: boolean = true): Promise<boolean> => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error('Not authenticated');

      // If deleteOperationLog is true, try to find and clean up the operation log
      if (deleteOperationLog) {
        // Find operation log with matching date and shift
        const { data: operationLogs, error: findError } = await supabase
          .from('operation_logs')
          .select('id')
          .eq('date', submission.date)
          .eq('shift', submission.shift)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(1);

        if (!findError && operationLogs && operationLogs.length > 0) {
          const opLogId = operationLogs[0].id;
          
          // Delete equipment logs that match this submission's equipment
          const submissionEquipNames = (submission.equipment_data || []).map(eq => eq.equipment_name);
          if (submissionEquipNames.length > 0) {
            await supabase
              .from('equipment_logs')
              .delete()
              .eq('operation_log_id', opLogId)
              .in('equipment_name', submissionEquipNames);
          }

          // Check if any other approved submissions exist for same date/shift
          const { data: otherApproved } = await supabase
            .from('pending_submissions')
            .select('id')
            .eq('date', submission.date)
            .eq('shift', submission.shift)
            .eq('status', 'approved')
            .neq('id', submission.id)
            .limit(1);

          // Check remaining equipment logs
          const { data: remainingEqLogs } = await supabase
            .from('equipment_logs')
            .select('id')
            .eq('operation_log_id', opLogId)
            .limit(1);

          const hasOtherApproved = otherApproved && otherApproved.length > 0;
          const hasRemainingEquipment = remainingEqLogs && remainingEqLogs.length > 0;

          // If no other approved submissions and no remaining equipment, delete the operation log
          if (!hasOtherApproved && !hasRemainingEquipment) {
            // Check if operation log has any meaningful production data
            const { data: logData } = await supabase
              .from('operation_logs')
              .select('mining_volume, washing_volume, barging_volume, fuel_stock_start, fuel_stock_end, fuel_added')
              .eq('id', opLogId)
              .single();

            const hasProductionData = logData && (
              (logData.mining_volume ?? 0) > 0 ||
              (logData.washing_volume ?? 0) > 0 ||
              (logData.barging_volume ?? 0) > 0 ||
              (logData.fuel_stock_start ?? 0) > 0 ||
              (logData.fuel_stock_end ?? 0) > 0 ||
              (logData.fuel_added ?? 0) > 0
            );

            if (!hasProductionData) {
              await supabase
                .from('operation_logs')
                .delete()
                .eq('id', opLogId);
            }
          }
        }
      }

      // Clear pending flags from equipment_data before reverting
      const clearedEquipmentData = (submission.equipment_data || []).map(eq => ({
        ...eq,
        hm_pending: false,
        km_pending: false,
        fuel_pending: false,
      }));

      // Revert submission status to pending and clear pending flags
      const { error: updateError } = await supabase
        .from('pending_submissions')
        .update({
          status: 'pending' as const,
          reviewed_by: null,
          reviewed_at: null,
          rejection_reason: null,
          equipment_data: clearedEquipmentData as any,
        })
        .eq('id', submission.id);

      if (updateError) throw updateError;

      toast({
        title: 'Berhasil',
        description: 'Submission dikembalikan ke status pending',
      });

      return true;
    } catch (error: any) {
      console.error('Error reverting submission:', error);
      toast({
        title: 'Error',
        description: error.message || 'Gagal membatalkan approval',
        variant: 'destructive',
      });
      return false;
    }
  };

  // Update submission status directly
  const updateSubmissionStatus = async (id: string, status: 'pending' | 'approved' | 'rejected'): Promise<boolean> => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error('Not authenticated');

      // If changing FROM approved TO pending/rejected, clean up operation_log data
      const currentSubmission = submissions.find(s => s.id === id);
      if (currentSubmission && currentSubmission.status === 'approved' && (status === 'pending' || status === 'rejected')) {
        // Find and remove the operation log data created from this submission
        const { data: operationLogs } = await supabase
          .from('operation_logs')
          .select('id')
          .eq('date', currentSubmission.date)
          .eq('shift', currentSubmission.shift)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(1);

        if (operationLogs && operationLogs.length > 0) {
          const opLogId = operationLogs[0].id;
          // Delete equipment logs first (foreign key)
          await supabase
            .from('equipment_logs')
            .delete()
            .eq('operation_log_id', opLogId);
          // Delete the operation log
          await supabase
            .from('operation_logs')
            .delete()
            .eq('id', opLogId);
        }
      }

      const updateData: Record<string, unknown> = {
        status,
        reviewed_by: status === 'pending' ? null : userData.user.id,
        reviewed_at: status === 'pending' ? null : new Date().toISOString(),
      };

      if (status === 'pending') {
        updateData.rejection_reason = null;
      }

      const { error } = await supabase
        .from('pending_submissions')
        .update(updateData)
        .eq('id', id);

      if (error) throw error;

      toast({
        title: 'Status Diperbarui',
        description: `Status diubah menjadi ${status}`,
      });

      return true;
    } catch (error: any) {
      console.error('Error updating submission status:', error);
      toast({
        title: 'Error',
        description: 'Gagal mengubah status',
        variant: 'destructive',
      });
      return false;
    }
  };

  return {
    submissions,
    isLoading,
    fetchSubmissions,
    approveSubmission,
    rejectSubmission,
    deleteSubmissions,
    revertSubmission,
    updateSubmissionStatus,
  };
};
