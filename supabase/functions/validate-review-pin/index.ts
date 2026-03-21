import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

async function hashPin(pin: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(pin + '_review_salt_2024')
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

// Safe number parser - returns 0 for NaN/non-numeric values
function safeNumber(val: unknown): number {
  if (val === undefined || val === null || val === '') return 0;
  const n = Number(val);
  return isNaN(n) ? 0 : n;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const body = await req.json()
    const { action, category_code, pin, category_id, name, reviewer_name, auto_approve_to_main, submission_id, rejection_reason } = body

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // ===== VALIDATE PIN =====
    if (action === 'validate') {
      if (!category_code || !pin) {
        return new Response(JSON.stringify({ valid: false, error: 'Missing category_code or pin' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400,
        })
      }

      const { data: category, error } = await supabase
        .from('link_categories')
        .select('id, name, reviewer_name, auto_approve_to_main, pin_hash')
        .eq('code', category_code)
        .single()

      if (error || !category) {
        return new Response(JSON.stringify({ valid: false, error: 'Category not found' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404,
        })
      }

      const pinHash = await hashPin(pin)
      const valid = pinHash === category.pin_hash

      if (valid) {
        return new Response(JSON.stringify({
          valid: true,
          category: { id: category.id, name: category.name, reviewer_name: category.reviewer_name, auto_approve_to_main: category.auto_approve_to_main }
        }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      } else {
        return new Response(JSON.stringify({ valid: false, error: 'PIN salah' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401,
        })
      }
    }

    // ===== CREATE CATEGORY =====
    if (action === 'create') {
      const authHeader = req.headers.get('Authorization')
      if (!authHeader) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })
      }
      const supabaseAuth = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } })
      const { data: { user } } = await supabaseAuth.auth.getUser()
      if (!user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })
      }
      const { data: roleData } = await supabase.from('user_roles').select('role').eq('user_id', user.id).eq('role', 'admin').single()
      if (!roleData) {
        return new Response(JSON.stringify({ error: 'Admin only' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 403 })
      }

      if (!name || !pin || !reviewer_name) {
        return new Response(JSON.stringify({ error: 'Missing required fields' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      const code = category_code || name.toLowerCase().replace(/[^a-z0-9]/g, '') + Math.random().toString(36).substring(2, 6)
      const pinHash = await hashPin(pin)

      const { data: newCategory, error: insertError } = await supabase
        .from('link_categories')
        .insert({ name, code, pin_hash: pinHash, pin_plain: pin, reviewer_name, auto_approve_to_main: auto_approve_to_main || false, created_by: user.id })
        .select()
        .single()

      if (insertError) {
        return new Response(JSON.stringify({ error: insertError.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      return new Response(JSON.stringify({ category: newCategory }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // ===== UPDATE PIN =====
    if (action === 'update_pin') {
      const authHeader = req.headers.get('Authorization')
      if (!authHeader) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })
      }
      const supabaseAuth = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } })
      const { data: { user } } = await supabaseAuth.auth.getUser()
      if (!user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })
      }

      if (!category_id || !pin) {
        return new Response(JSON.stringify({ error: 'Missing category_id or pin' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      const pinHash = await hashPin(pin)
      const { error: updateError } = await supabase.from('link_categories').update({ pin_hash: pinHash, pin_plain: pin }).eq('id', category_id)

      if (updateError) {
        return new Response(JSON.stringify({ error: updateError.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // ===== APPROVE SUBMISSION =====
    if (action === 'approve_submission') {
      if (!category_code || !pin) {
        return new Response(JSON.stringify({ error: 'Missing credentials' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      const { data: category } = await supabase.from('link_categories').select('*').eq('code', category_code).single()
      if (!category) {
        return new Response(JSON.stringify({ error: 'Category not found' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 })
      }

      const pinHash = await hashPin(pin)
      if (pinHash !== category.pin_hash) {
        return new Response(JSON.stringify({ error: 'PIN salah' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })
      }

      if (!submission_id) {
        return new Response(JSON.stringify({ error: 'Missing submission_id' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      const { error: updateError } = await supabase
        .from('pending_submissions')
        .update({
          sub_approved_by: category.reviewer_name,
          sub_approved_at: new Date().toISOString(),
          status: category.auto_approve_to_main ? 'approved' : 'pending',
        })
        .eq('id', submission_id)

      if (updateError) {
        return new Response(JSON.stringify({ error: updateError.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      // If auto_approve_to_main, SMART MERGE to operation_logs
      if (category.auto_approve_to_main) {
        const { data: submission } = await supabase.from('pending_submissions').select('*').eq('id', submission_id).single()

        if (submission) {
          const subData = typeof submission.data === 'string' ? JSON.parse(submission.data) : submission.data
          const eqData = typeof submission.equipment_data === 'string' ? JSON.parse(submission.equipment_data) : (submission.equipment_data || [])

          const { data: existingLog } = await supabase
            .from('operation_logs').select('id, auto_notes').eq('date', submission.date).eq('shift', submission.shift).is('deleted_at', null).maybeSingle()

          let opLogId: string

          if (existingLog) {
            opLogId = existingLog.id

            // SMART MERGE: Only update fields that have actual values (> 0 or non-empty)
            const updateData: Record<string, unknown> = {}
            
            if (safeNumber(subData.mining_volume) > 0) updateData.mining_volume = safeNumber(subData.mining_volume)
            if (safeNumber(subData.washing_volume) > 0) updateData.washing_volume = safeNumber(subData.washing_volume)
            if (safeNumber(subData.barging_volume) > 0) updateData.barging_volume = safeNumber(subData.barging_volume)
            if (safeNumber(subData.stock_ore) > 0) updateData.stock_ore = safeNumber(subData.stock_ore)
            if (safeNumber(subData.stock_ore_added) > 0) updateData.stock_ore_added = safeNumber(subData.stock_ore_added)
            if (safeNumber(subData.fuel_stock_start) > 0) updateData.fuel_stock_start = safeNumber(subData.fuel_stock_start)
            if (safeNumber(subData.fuel_stock_end) > 0) updateData.fuel_stock_end = safeNumber(subData.fuel_stock_end)
            if (safeNumber(subData.fuel_added) > 0) updateData.fuel_added = safeNumber(subData.fuel_added)
            
            if (subData.weather) updateData.weather = subData.weather
            if (subData.notes) updateData.notes = subData.notes
            if (subData.pit_location) updateData.pit_location = subData.pit_location

            if (subData.mining_pit_breakdown) updateData.mining_pit_breakdown = subData.mining_pit_breakdown
            if (subData.washing_pit_breakdown) updateData.washing_pit_breakdown = subData.washing_pit_breakdown
            if (subData.barging_pit_breakdown) updateData.barging_pit_breakdown = subData.barging_pit_breakdown

            const existingNotes = existingLog.auto_notes || ''
            updateData.auto_notes = existingNotes 
              ? `${existingNotes}\n[Merged @ ${new Date().toISOString()}]`
              : `[Merged @ ${new Date().toISOString()}]`
            updateData.updated_at = new Date().toISOString()

            if (Object.keys(updateData).length > 0) {
              await supabase.from('operation_logs').update(updateData).eq('id', opLogId)
            }
          } else {
            const { data: newLog } = await supabase.from('operation_logs').insert({
              date: submission.date, shift: submission.shift, created_by: category.created_by,
              mining_volume: safeNumber(subData.mining_volume), washing_volume: safeNumber(subData.washing_volume),
              barging_volume: safeNumber(subData.barging_volume), stock_ore: safeNumber(subData.stock_ore),
              stock_ore_added: safeNumber(subData.stock_ore_added),
              weather: subData.weather, notes: subData.notes, pit_location: subData.pit_location,
              fuel_stock_start: safeNumber(subData.fuel_stock_start), fuel_stock_end: safeNumber(subData.fuel_stock_end),
              fuel_added: safeNumber(subData.fuel_added),
              mining_pit_breakdown: subData.mining_pit_breakdown || null,
              washing_pit_breakdown: subData.washing_pit_breakdown || null,
              barging_pit_breakdown: subData.barging_pit_breakdown || null,
              auto_notes: `[Created from public submission @ ${new Date().toISOString()}]`, visibility: 'team',
            }).select('id').single()
            opLogId = newLog!.id
          }

          // SMART MERGE for equipment_logs
          if (Array.isArray(eqData) && eqData.length > 0) {
            const { data: existingEquipment } = await supabase
              .from('equipment_logs')
              .select('id, equipment_code, equipment_name')
              .eq('operation_log_id', opLogId)

            const existingByCode = new Map<string, string>()
            if (existingEquipment) {
              for (const eq of existingEquipment) {
                const key = eq.equipment_code || eq.equipment_name
                existingByCode.set(key, eq.id)
              }
            }

            const validEquipment = eqData.filter((eq: any) => {
              return (eq.operator_name && eq.operator_name !== '-') ||
                (safeNumber(eq.hm_start) > 0 || safeNumber(eq.hm_end) > 0) || 
                (safeNumber(eq.km_start) > 0 || safeNumber(eq.km_end) > 0) ||
                (safeNumber(eq.fuel_used) > 0) || eq.hm_pending || eq.km_pending || eq.fuel_pending ||
                (eq.status && eq.status !== 'standby') ||
                eq.status === 'operasi'
            })

            for (const eq of validEquipment) {
              const key = eq.equipment_code || eq.equipment_name || ''
              const existingId = existingByCode.get(key)

              if (existingId) {
                const updateFields: Record<string, unknown> = {}
                
                if (eq.operator_name && eq.operator_name !== '-') updateFields.operator_name = eq.operator_name
                if (safeNumber(eq.hm_start) > 0) updateFields.hm_start = safeNumber(eq.hm_start)
                if (safeNumber(eq.hm_end) > 0) updateFields.hm_end = safeNumber(eq.hm_end)
                if (safeNumber(eq.km_start) > 0) updateFields.km_start = safeNumber(eq.km_start)
                if (safeNumber(eq.km_end) > 0) updateFields.km_end = safeNumber(eq.km_end)
                if (safeNumber(eq.fuel_used) > 0) updateFields.fuel_filled = safeNumber(eq.fuel_used)
                if (eq.status && eq.status !== 'standby') updateFields.status = eq.status
                if (eq.hm_pending) updateFields.hm_pending = true
                if (eq.km_pending) updateFields.km_pending = true
                if (eq.fuel_pending) updateFields.fuel_pending = true
                if (eq.notes) updateFields.notes = eq.notes

                if (Object.keys(updateFields).length > 0) {
                  await supabase.from('equipment_logs').update(updateFields).eq('id', existingId)
                }
              } else {
                await supabase.from('equipment_logs').insert({
                  operation_log_id: opLogId, 
                  equipment_name: eq.equipment_name || '', 
                  equipment_code: eq.equipment_code,
                  operator_name: eq.operator_name, 
                  hm_start: safeNumber(eq.hm_start), 
                  hm_end: safeNumber(eq.hm_end),
                  km_start: safeNumber(eq.km_start), 
                  km_end: safeNumber(eq.km_end), 
                  fuel_filled: safeNumber(eq.fuel_used),
                  status: eq.status || 'standby', 
                  uses_hm: eq.uses_hm ?? true, 
                  uses_km: eq.uses_km ?? false,
                  uses_fuel: eq.uses_fuel ?? true, 
                  hm_pending: eq.hm_pending ?? false,
                  km_pending: eq.km_pending ?? false, 
                  fuel_pending: eq.fuel_pending ?? false,
                  vendor: eq.vendor, 
                  is_production: eq.is_production,
                })
              }
            }
          }
        }
      }

      return new Response(JSON.stringify({ success: true, auto_approved: category.auto_approve_to_main }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // ===== REJECT SUBMISSION =====
    if (action === 'reject_submission') {
      if (!category_code || !pin) {
        return new Response(JSON.stringify({ error: 'Missing credentials' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      const { data: category } = await supabase.from('link_categories').select('*').eq('code', category_code).single()
      if (!category) {
        return new Response(JSON.stringify({ error: 'Category not found' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 })
      }

      const pinHash = await hashPin(pin)
      if (pinHash !== category.pin_hash) {
        return new Response(JSON.stringify({ error: 'PIN salah' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })
      }

      if (!submission_id) {
        return new Response(JSON.stringify({ error: 'Missing submission_id' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      const { error: updateError } = await supabase
        .from('pending_submissions')
        .update({
          status: 'rejected',
          rejection_reason: rejection_reason || 'Ditolak oleh reviewer',
        })
        .eq('id', submission_id)

      if (updateError) {
        return new Response(JSON.stringify({ error: updateError.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // ===== GET SUBMISSIONS =====
    if (action === 'get_submissions') {
      if (!category_code || !pin) {
        return new Response(JSON.stringify({ error: 'Missing credentials' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      const { data: category } = await supabase.from('link_categories').select('*').eq('code', category_code).single()
      if (!category) {
        return new Response(JSON.stringify({ error: 'Category not found' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 })
      }

      const pinHash = await hashPin(pin)
      if (pinHash !== category.pin_hash) {
        return new Response(JSON.stringify({ error: 'PIN salah' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })
      }

      // Fetch all links in this category
      const { data: links } = await supabase
        .from('shareable_links')
        .select('id, code, name, shift, is_active, link_type, allowed_fields, auto_approve, auto_approve_days_back, auto_approve_days_forward')
        .eq('category_id', category.id)
        .eq('is_active', true)

      const linkIds = links?.map(l => l.id) || []

      if (linkIds.length === 0) {
        return new Response(JSON.stringify({ submissions: [], category: { id: category.id, name: category.name, reviewer_name: category.reviewer_name, auto_approve_to_main: category.auto_approve_to_main }, links: [] }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      // Fetch submissions for all category links
      const { data: submissions, error: subError } = await supabase
        .from('pending_submissions')
        .select('*')
        .in('link_id', linkIds)
        .order('created_at', { ascending: false })
        .limit(200)

      if (subError) {
        return new Response(JSON.stringify({ error: subError.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }

      // Map link info into submissions
      const linkMap = new Map(links!.map(l => [l.id, l]))
      const enrichedSubmissions = (submissions || []).map(sub => {
        const link = linkMap.get(sub.link_id)
        return {
          ...sub,
          link_name: link?.name || 'Unknown',
          link_code: link?.code || '',
          link_allowed_fields: link?.allowed_fields || [],
          link_type: link?.link_type || 'full',
        }
      })

      return new Response(JSON.stringify({
        submissions: enrichedSubmissions,
        category: { id: category.id, name: category.name, reviewer_name: category.reviewer_name, auto_approve_to_main: category.auto_approve_to_main },
        links: links || [],
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // ===== TOGGLE AUTO-APPROVE =====
    if (action === 'toggle_auto_approve') {
      if (!category_code || !pin) {
        return new Response(JSON.stringify({ error: 'Missing credentials' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }
      const { data: category } = await supabase.from('link_categories').select('*').eq('code', category_code).single()
      if (!category) return new Response(JSON.stringify({ error: 'Category not found' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 })
      const pinHash = await hashPin(pin)
      if (pinHash !== category.pin_hash) return new Response(JSON.stringify({ error: 'PIN salah' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })

      const { auto_approve } = body
      const { error: updateError } = await supabase.from('link_categories').update({ auto_approve_to_main: auto_approve }).eq('id', category.id)
      if (updateError) return new Response(JSON.stringify({ error: updateError.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // ===== TOGGLE LINK AUTO-APPROVE =====
    if (action === 'toggle_link_auto_approve') {
      if (!category_code || !pin) {
        return new Response(JSON.stringify({ error: 'Missing credentials' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      }
      const { data: category } = await supabase.from('link_categories').select('*').eq('code', category_code).single()
      if (!category) return new Response(JSON.stringify({ error: 'Category not found' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 })
      const pinHash = await hashPin(pin)
      if (pinHash !== category.pin_hash) return new Response(JSON.stringify({ error: 'PIN salah' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })

      const { link_id, auto_approve } = body
      const { error: updateError } = await supabase.from('shareable_links').update({ auto_approve }).eq('id', link_id).eq('category_id', category.id)
      if (updateError) return new Response(JSON.stringify({ error: updateError.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // ===== CHANGE PIN =====
    if (action === 'change_pin') {
      if (!category_code) return new Response(JSON.stringify({ error: 'Missing category_code' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      const { old_pin, new_pin } = body
      if (!old_pin || !new_pin) return new Response(JSON.stringify({ error: 'Missing old_pin or new_pin' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })

      const { data: category } = await supabase.from('link_categories').select('*').eq('code', category_code).single()
      if (!category) return new Response(JSON.stringify({ error: 'Category not found' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 })

      const oldHash = await hashPin(old_pin)
      if (oldHash !== category.pin_hash) return new Response(JSON.stringify({ error: 'PIN lama salah' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 })

      const newHash = await hashPin(new_pin)
      const { error: updateError } = await supabase.from('link_categories').update({ pin_hash: newHash, pin_plain: new_pin }).eq('id', category.id)
      if (updateError) return new Response(JSON.stringify({ error: updateError.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 })
      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400,
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    })
  }
})
