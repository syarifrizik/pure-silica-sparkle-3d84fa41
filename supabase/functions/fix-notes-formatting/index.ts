import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/**
 * Normalize notes: ensure each non-empty line has exactly one "- " prefix.
 * Mirrors src/lib/notesUtils.ts formatNotesWithDashes.
 */
function formatNotesWithDashes(text: string | null): string | null {
  if (!text || !text.trim()) return text;
  return text
    .split('\n')
    .map((line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      // Skip weather timeline tags
      if (/^\[/.test(trimmed)) return trimmed;
      // Remove existing leading dashes/bullets, then add exactly one
      const cleaned = trimmed.replace(/^[-•]+\s*/, '');
      if (!cleaned) return '';
      return `- ${cleaned}`;
    })
    .join('\n');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Verify authorization
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Verify the caller is an admin
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check admin role
    const { data: roleData } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin')
      .maybeSingle();
    
    if (!roleData) {
      return new Response(JSON.stringify({ error: 'Admin access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch all operation_logs with notes
    let allLogs: any[] = [];
    let offset = 0;
    const batchSize = 500;
    
    while (true) {
      const { data, error } = await supabase
        .from('operation_logs')
        .select('id, notes, auto_notes')
        .not('notes', 'is', null)
        .range(offset, offset + batchSize - 1)
        .order('date', { ascending: false });
      
      if (error) throw error;
      if (!data || data.length === 0) break;
      allLogs = allLogs.concat(data);
      if (data.length < batchSize) break;
      offset += batchSize;
    }

    let updated = 0;
    let skipped = 0;

    for (const log of allLogs) {
      const originalNotes = log.notes;
      if (!originalNotes) {
        skipped++;
        continue;
      }

      const normalizedNotes = formatNotesWithDashes(originalNotes);
      
      // Only update if changed
      if (normalizedNotes === originalNotes) {
        skipped++;
        continue;
      }

      const { error: updateError } = await supabase
        .from('operation_logs')
        .update({ notes: normalizedNotes })
        .eq('id', log.id);
      
      if (updateError) {
        console.error(`Failed to update log ${log.id}:`, updateError);
      } else {
        updated++;
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        total: allLogs.length,
        updated,
        skipped,
        message: `Processed ${allLogs.length} logs: ${updated} updated, ${skipped} unchanged.`,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
