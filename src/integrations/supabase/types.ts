export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      attendance_records: {
        Row: {
          check_in_time: string | null
          check_out_time: string | null
          created_at: string
          date: string
          id: string
          location_lat: number | null
          location_lng: number | null
          location_name: string | null
          notes: string | null
          status: Database["public"]["Enums"]["attendance_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          check_in_time?: string | null
          check_out_time?: string | null
          created_at?: string
          date?: string
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          location_name?: string | null
          notes?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          check_in_time?: string | null
          check_out_time?: string | null
          created_at?: string
          date?: string
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          location_name?: string | null
          notes?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_notes: {
        Row: {
          color: string | null
          created_at: string | null
          created_by: string
          date: string
          id: string
          note: string | null
          task_id: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          color?: string | null
          created_at?: string | null
          created_by: string
          date: string
          id?: string
          note?: string | null
          task_id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          color?: string | null
          created_at?: string | null
          created_by?: string
          date?: string
          id?: string
          note?: string | null
          task_id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_notes_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      draught_survey_reports: {
        Row: {
          applicant: string | null
          cargo_loaded_discharged: number | null
          consignment: string | null
          constant: number | null
          created_at: string
          created_by: string
          deadweight: number | null
          deduct_weights_final: Json | null
          deduct_weights_initial: Json | null
          density_correction_final: number | null
          density_correction_initial: number | null
          displacement_final: number | null
          displacement_initial: number | null
          file_order_no: string | null
          final_date_time: string | null
          final_readings: Json | null
          id: string
          initial_date_time: string | null
          initial_readings: Json | null
          light_ship: number | null
          list_correction_final: number | null
          list_correction_initial: number | null
          master_name: string | null
          nationality_flag: string | null
          net_displacement_final: number | null
          net_displacement_initial: number | null
          port: string | null
          port_of_registry: string | null
          remarks: string | null
          sea_state: string | null
          status: Database["public"]["Enums"]["report_status"]
          surveyor_name: string | null
          trim_correction_final: number | null
          trim_correction_initial: number | null
          updated_at: string
          vessel_name: string
          voyage: string | null
        }
        Insert: {
          applicant?: string | null
          cargo_loaded_discharged?: number | null
          consignment?: string | null
          constant?: number | null
          created_at?: string
          created_by: string
          deadweight?: number | null
          deduct_weights_final?: Json | null
          deduct_weights_initial?: Json | null
          density_correction_final?: number | null
          density_correction_initial?: number | null
          displacement_final?: number | null
          displacement_initial?: number | null
          file_order_no?: string | null
          final_date_time?: string | null
          final_readings?: Json | null
          id?: string
          initial_date_time?: string | null
          initial_readings?: Json | null
          light_ship?: number | null
          list_correction_final?: number | null
          list_correction_initial?: number | null
          master_name?: string | null
          nationality_flag?: string | null
          net_displacement_final?: number | null
          net_displacement_initial?: number | null
          port?: string | null
          port_of_registry?: string | null
          remarks?: string | null
          sea_state?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          surveyor_name?: string | null
          trim_correction_final?: number | null
          trim_correction_initial?: number | null
          updated_at?: string
          vessel_name: string
          voyage?: string | null
        }
        Update: {
          applicant?: string | null
          cargo_loaded_discharged?: number | null
          consignment?: string | null
          constant?: number | null
          created_at?: string
          created_by?: string
          deadweight?: number | null
          deduct_weights_final?: Json | null
          deduct_weights_initial?: Json | null
          density_correction_final?: number | null
          density_correction_initial?: number | null
          displacement_final?: number | null
          displacement_initial?: number | null
          file_order_no?: string | null
          final_date_time?: string | null
          final_readings?: Json | null
          id?: string
          initial_date_time?: string | null
          initial_readings?: Json | null
          light_ship?: number | null
          list_correction_final?: number | null
          list_correction_initial?: number | null
          master_name?: string | null
          nationality_flag?: string | null
          net_displacement_final?: number | null
          net_displacement_initial?: number | null
          port?: string | null
          port_of_registry?: string | null
          remarks?: string | null
          sea_state?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          surveyor_name?: string | null
          trim_correction_final?: number | null
          trim_correction_initial?: number | null
          updated_at?: string
          vessel_name?: string
          voyage?: string | null
        }
        Relationships: []
      }
      equipment_category_settings: {
        Row: {
          category_name: string
          created_at: string
          created_by: string
          id: string
          is_production: boolean
          sort_order: number
          updated_at: string
          uses_operator: boolean
        }
        Insert: {
          category_name: string
          created_at?: string
          created_by: string
          id?: string
          is_production?: boolean
          sort_order?: number
          updated_at?: string
          uses_operator?: boolean
        }
        Update: {
          category_name?: string
          created_at?: string
          created_by?: string
          id?: string
          is_production?: boolean
          sort_order?: number
          updated_at?: string
          uses_operator?: boolean
        }
        Relationships: []
      }
      equipment_logs: {
        Row: {
          breakdown_end_date: string | null
          breakdown_start_date: string | null
          created_at: string | null
          equipment_code: string | null
          equipment_name: string
          fuel_filled: number | null
          fuel_pending: boolean | null
          hm_end: number | null
          hm_pending: boolean | null
          hm_start: number | null
          id: string
          is_production: boolean | null
          km_end: number | null
          km_pending: boolean | null
          km_start: number | null
          notes: string | null
          operating_end_time: string | null
          operating_start_time: string | null
          operation_log_id: string
          operator_name: string | null
          status: string | null
          uses_fuel: boolean | null
          uses_hm: boolean | null
          uses_km: boolean | null
          vendor: string | null
        }
        Insert: {
          breakdown_end_date?: string | null
          breakdown_start_date?: string | null
          created_at?: string | null
          equipment_code?: string | null
          equipment_name: string
          fuel_filled?: number | null
          fuel_pending?: boolean | null
          hm_end?: number | null
          hm_pending?: boolean | null
          hm_start?: number | null
          id?: string
          is_production?: boolean | null
          km_end?: number | null
          km_pending?: boolean | null
          km_start?: number | null
          notes?: string | null
          operating_end_time?: string | null
          operating_start_time?: string | null
          operation_log_id: string
          operator_name?: string | null
          status?: string | null
          uses_fuel?: boolean | null
          uses_hm?: boolean | null
          uses_km?: boolean | null
          vendor?: string | null
        }
        Update: {
          breakdown_end_date?: string | null
          breakdown_start_date?: string | null
          created_at?: string | null
          equipment_code?: string | null
          equipment_name?: string
          fuel_filled?: number | null
          fuel_pending?: boolean | null
          hm_end?: number | null
          hm_pending?: boolean | null
          hm_start?: number | null
          id?: string
          is_production?: boolean | null
          km_end?: number | null
          km_pending?: boolean | null
          km_start?: number | null
          notes?: string | null
          operating_end_time?: string | null
          operating_start_time?: string | null
          operation_log_id?: string
          operator_name?: string | null
          status?: string | null
          uses_fuel?: boolean | null
          uses_hm?: boolean | null
          uses_km?: boolean | null
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_logs_operation_log_id_fkey"
            columns: ["operation_log_id"]
            isOneToOne: false
            referencedRelation: "operation_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_templates: {
        Row: {
          category: string | null
          created_at: string | null
          created_by: string
          current_status: string | null
          default_operator: string | null
          equipment_code: string | null
          equipment_name: string
          id: string
          is_active: boolean | null
          is_production: boolean | null
          last_hm: number | null
          last_km: number | null
          service_interval_hm: number | null
          service_interval_km: number | null
          sort_order: number | null
          status_notes: string | null
          status_since: string | null
          template_notes: string | null
          updated_at: string | null
          uses_fuel: boolean | null
          uses_hm: boolean | null
          uses_km: boolean | null
          uses_operator: boolean | null
          vendor: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string | null
          created_by: string
          current_status?: string | null
          default_operator?: string | null
          equipment_code?: string | null
          equipment_name: string
          id?: string
          is_active?: boolean | null
          is_production?: boolean | null
          last_hm?: number | null
          last_km?: number | null
          service_interval_hm?: number | null
          service_interval_km?: number | null
          sort_order?: number | null
          status_notes?: string | null
          status_since?: string | null
          template_notes?: string | null
          updated_at?: string | null
          uses_fuel?: boolean | null
          uses_hm?: boolean | null
          uses_km?: boolean | null
          uses_operator?: boolean | null
          vendor?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string | null
          created_by?: string
          current_status?: string | null
          default_operator?: string | null
          equipment_code?: string | null
          equipment_name?: string
          id?: string
          is_active?: boolean | null
          is_production?: boolean | null
          last_hm?: number | null
          last_km?: number | null
          service_interval_hm?: number | null
          service_interval_km?: number | null
          sort_order?: number | null
          status_notes?: string | null
          status_since?: string | null
          template_notes?: string | null
          updated_at?: string | null
          uses_fuel?: boolean | null
          uses_hm?: boolean | null
          uses_km?: boolean | null
          uses_operator?: boolean | null
          vendor?: string | null
        }
        Relationships: []
      }
      link_categories: {
        Row: {
          auto_approve_days_back: number | null
          auto_approve_days_forward: number | null
          auto_approve_to_main: boolean
          code: string
          created_at: string
          created_by: string
          id: string
          name: string
          pin_hash: string
          pin_plain: string | null
          reviewer_name: string
          updated_at: string
        }
        Insert: {
          auto_approve_days_back?: number | null
          auto_approve_days_forward?: number | null
          auto_approve_to_main?: boolean
          code: string
          created_at?: string
          created_by: string
          id?: string
          name: string
          pin_hash: string
          pin_plain?: string | null
          reviewer_name: string
          updated_at?: string
        }
        Update: {
          auto_approve_days_back?: number | null
          auto_approve_days_forward?: number | null
          auto_approve_to_main?: boolean
          code?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          pin_hash?: string
          pin_plain?: string | null
          reviewer_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string | null
          id: string
          is_read: boolean | null
          link: string | null
          message: string | null
          metadata: Json | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          link?: string | null
          message?: string | null
          metadata?: Json | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          link?: string | null
          message?: string | null
          metadata?: Json | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      operation_log_targets: {
        Row: {
          barging_contribution: number | null
          created_at: string | null
          id: string
          mining_contribution: number | null
          operation_log_id: string
          production_target_id: string
          washing_contribution: number | null
        }
        Insert: {
          barging_contribution?: number | null
          created_at?: string | null
          id?: string
          mining_contribution?: number | null
          operation_log_id: string
          production_target_id: string
          washing_contribution?: number | null
        }
        Update: {
          barging_contribution?: number | null
          created_at?: string | null
          id?: string
          mining_contribution?: number | null
          operation_log_id?: string
          production_target_id?: string
          washing_contribution?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "operation_log_targets_operation_log_id_fkey"
            columns: ["operation_log_id"]
            isOneToOne: false
            referencedRelation: "operation_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operation_log_targets_production_target_id_fkey"
            columns: ["production_target_id"]
            isOneToOne: false
            referencedRelation: "production_targets"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_logs: {
        Row: {
          auto_notes: string | null
          barging_pit_breakdown: Json | null
          barging_volume: number | null
          created_at: string | null
          created_by: string
          date: string
          deleted_at: string | null
          deleted_by: string | null
          fuel_added: number | null
          fuel_received: number | null
          fuel_stock_end: number | null
          fuel_stock_start: number | null
          fuel_unit: string | null
          id: string
          mining_pit_breakdown: Json | null
          mining_volume: number | null
          notes: string | null
          pit_location: string | null
          production_target: number | null
          production_unit: string | null
          production_volume: number | null
          report_title: string | null
          shift: string
          stock_ore: number | null
          stock_ore_added: number | null
          updated_at: string | null
          visibility: string
          washing_pit_breakdown: Json | null
          washing_volume: number | null
          weather: string | null
        }
        Insert: {
          auto_notes?: string | null
          barging_pit_breakdown?: Json | null
          barging_volume?: number | null
          created_at?: string | null
          created_by: string
          date: string
          deleted_at?: string | null
          deleted_by?: string | null
          fuel_added?: number | null
          fuel_received?: number | null
          fuel_stock_end?: number | null
          fuel_stock_start?: number | null
          fuel_unit?: string | null
          id?: string
          mining_pit_breakdown?: Json | null
          mining_volume?: number | null
          notes?: string | null
          pit_location?: string | null
          production_target?: number | null
          production_unit?: string | null
          production_volume?: number | null
          report_title?: string | null
          shift: string
          stock_ore?: number | null
          stock_ore_added?: number | null
          updated_at?: string | null
          visibility?: string
          washing_pit_breakdown?: Json | null
          washing_volume?: number | null
          weather?: string | null
        }
        Update: {
          auto_notes?: string | null
          barging_pit_breakdown?: Json | null
          barging_volume?: number | null
          created_at?: string | null
          created_by?: string
          date?: string
          deleted_at?: string | null
          deleted_by?: string | null
          fuel_added?: number | null
          fuel_received?: number | null
          fuel_stock_end?: number | null
          fuel_stock_start?: number | null
          fuel_unit?: string | null
          id?: string
          mining_pit_breakdown?: Json | null
          mining_volume?: number | null
          notes?: string | null
          pit_location?: string | null
          production_target?: number | null
          production_unit?: string | null
          production_volume?: number | null
          report_title?: string | null
          shift?: string
          stock_ore?: number | null
          stock_ore_added?: number | null
          updated_at?: string | null
          visibility?: string
          washing_pit_breakdown?: Json | null
          washing_volume?: number | null
          weather?: string | null
        }
        Relationships: []
      }
      pending_submissions: {
        Row: {
          backup_equipment_data: Json | null
          created_at: string
          data: Json
          date: string
          equipment_data: Json | null
          id: string
          is_edit: boolean | null
          is_edit_request: boolean | null
          link_id: string
          original_submission_id: string | null
          previous_submission_id: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          shift: string
          status: string
          sub_approved_at: string | null
          sub_approved_by: string | null
          submitted_by_name: string | null
        }
        Insert: {
          backup_equipment_data?: Json | null
          created_at?: string
          data?: Json
          date?: string
          equipment_data?: Json | null
          id?: string
          is_edit?: boolean | null
          is_edit_request?: boolean | null
          link_id: string
          original_submission_id?: string | null
          previous_submission_id?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          shift: string
          status?: string
          sub_approved_at?: string | null
          sub_approved_by?: string | null
          submitted_by_name?: string | null
        }
        Update: {
          backup_equipment_data?: Json | null
          created_at?: string
          data?: Json
          date?: string
          equipment_data?: Json | null
          id?: string
          is_edit?: boolean | null
          is_edit_request?: boolean | null
          link_id?: string
          original_submission_id?: string | null
          previous_submission_id?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          shift?: string
          status?: string
          sub_approved_at?: string | null
          sub_approved_by?: string | null
          submitted_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pending_submissions_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "shareable_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_submissions_original_submission_id_fkey"
            columns: ["original_submission_id"]
            isOneToOne: false
            referencedRelation: "pending_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_submissions_previous_submission_id_fkey"
            columns: ["previous_submission_id"]
            isOneToOne: false
            referencedRelation: "pending_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      pit_locations: {
        Row: {
          category: string
          created_at: string
          created_by: string
          id: string
          last_used_at: string
          name: string
          usage_count: number
        }
        Insert: {
          category: string
          created_at?: string
          created_by: string
          id?: string
          last_used_at?: string
          name: string
          usage_count?: number
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string
          id?: string
          last_used_at?: string
          name?: string
          usage_count?: number
        }
        Relationships: []
      }
      production_targets: {
        Row: {
          auto_fill_enabled: boolean | null
          calculation_method: string
          completed_at: string | null
          completion_reason: string | null
          created_at: string | null
          created_by: string
          current_achieved: number | null
          daily_barging_target: number | null
          daily_mining_target: number | null
          daily_overrides: Json | null
          daily_washing_target: number | null
          end_date: string | null
          id: string
          is_active: boolean | null
          notes: string | null
          period_type: string
          priority_order: number | null
          split_by_shift: boolean
          start_date: string
          target_name: string | null
          target_value: number
          updated_at: string | null
        }
        Insert: {
          auto_fill_enabled?: boolean | null
          calculation_method?: string
          completed_at?: string | null
          completion_reason?: string | null
          created_at?: string | null
          created_by: string
          current_achieved?: number | null
          daily_barging_target?: number | null
          daily_mining_target?: number | null
          daily_overrides?: Json | null
          daily_washing_target?: number | null
          end_date?: string | null
          id?: string
          is_active?: boolean | null
          notes?: string | null
          period_type: string
          priority_order?: number | null
          split_by_shift?: boolean
          start_date: string
          target_name?: string | null
          target_value?: number
          updated_at?: string | null
        }
        Update: {
          auto_fill_enabled?: boolean | null
          calculation_method?: string
          completed_at?: string | null
          completion_reason?: string | null
          created_at?: string | null
          created_by?: string
          current_achieved?: number | null
          daily_barging_target?: number | null
          daily_mining_target?: number | null
          daily_overrides?: Json | null
          daily_washing_target?: number | null
          end_date?: string | null
          id?: string
          is_active?: boolean | null
          notes?: string | null
          period_type?: string
          priority_order?: number | null
          split_by_shift?: boolean
          start_date?: string
          target_name?: string | null
          target_value?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          position: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          position?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          position?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      shareable_links: {
        Row: {
          allowed_fields: Json
          auto_approve: boolean | null
          auto_approve_days_back: number | null
          auto_approve_days_forward: number | null
          category_id: string | null
          code: string
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          link_type: string | null
          name: string
          shift: string
          trusted_submitters: string[] | null
          updated_at: string
        }
        Insert: {
          allowed_fields?: Json
          auto_approve?: boolean | null
          auto_approve_days_back?: number | null
          auto_approve_days_forward?: number | null
          category_id?: string | null
          code: string
          created_at?: string
          created_by: string
          id?: string
          is_active?: boolean
          link_type?: string | null
          name: string
          shift?: string
          trusted_submitters?: string[] | null
          updated_at?: string
        }
        Update: {
          allowed_fields?: Json
          auto_approve?: boolean | null
          auto_approve_days_back?: number | null
          auto_approve_days_forward?: number | null
          category_id?: string | null
          code?: string
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          link_type?: string | null
          name?: string
          shift?: string
          trusted_submitters?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shareable_links_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "link_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      submission_history: {
        Row: {
          action: string | null
          changed_by: string | null
          created_at: string | null
          id: string
          new_data: Json | null
          previous_data: Json | null
          submission_id: string | null
        }
        Insert: {
          action?: string | null
          changed_by?: string | null
          created_at?: string | null
          id?: string
          new_data?: Json | null
          previous_data?: Json | null
          submission_id?: string | null
        }
        Update: {
          action?: string | null
          changed_by?: string | null
          created_at?: string | null
          id?: string
          new_data?: Json | null
          previous_data?: Json | null
          submission_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "submission_history_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "pending_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      task_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          task_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          task_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          task_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          id: string
          is_public: boolean
          priority: Database["public"]["Enums"]["task_priority"]
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_public?: boolean
          priority?: Database["public"]["Enums"]["task_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_public?: boolean
          priority?: Database["public"]["Enums"]["task_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          created_at: string | null
          id: string
          reminder_enabled: boolean | null
          reminder_message: string | null
          reminder_title: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          reminder_enabled?: boolean | null
          reminder_message?: string | null
          reminder_title?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          reminder_enabled?: boolean | null
          reminder_message?: string | null
          reminder_title?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_notification: {
        Args: {
          p_link?: string
          p_message: string
          p_metadata?: Json
          p_title: string
          p_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["user_role"]
          _user_id: string
        }
        Returns: boolean
      }
      safe_to_numeric: { Args: { val: string }; Returns: number }
    }
    Enums: {
      attendance_status: "present" | "sick" | "leave" | "permit"
      report_status: "draft" | "completed"
      task_priority: "low" | "medium" | "high" | "urgent"
      task_status: "todo" | "in_progress" | "review" | "done"
      user_role: "admin" | "surveyor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      attendance_status: ["present", "sick", "leave", "permit"],
      report_status: ["draft", "completed"],
      task_priority: ["low", "medium", "high", "urgent"],
      task_status: ["todo", "in_progress", "review", "done"],
      user_role: ["admin", "surveyor"],
    },
  },
} as const
