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
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      attendance_email_links: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          membership_id: string
          organization_id: string
          revoked_at: string | null
          sent_by_membership_id: string | null
          session_id: string
          token_hash: string
          updated_at: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          membership_id: string
          organization_id: string
          revoked_at?: string | null
          sent_by_membership_id?: string | null
          session_id: string
          token_hash: string
          updated_at?: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          membership_id?: string
          organization_id?: string
          revoked_at?: string | null
          sent_by_membership_id?: string | null
          session_id?: string
          token_hash?: string
          updated_at?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_email_links_membership_id_organization_id_fkey"
            columns: ["membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attendance_email_links_membership_id_organization_id_fkey"
            columns: ["membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attendance_email_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_email_links_sent_by_membership_id_organization__fkey"
            columns: ["sent_by_membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attendance_email_links_sent_by_membership_id_organization__fkey"
            columns: ["sent_by_membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attendance_email_links_session_id_organization_id_fkey"
            columns: ["session_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          created_at: string
          geo_accuracy_m: number | null
          geo_distance_m: number | null
          geo_status:
            Database["public"]["Enums"]["attendance_geo_status"] | null
          id: string
          membership_id: string
          method: Database["public"]["Enums"]["attendance_method"]
          organization_id: string
          reason: string | null
          recorded_at: string
          recorded_by_membership_id: string | null
          session_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          geo_accuracy_m?: number | null
          geo_distance_m?: number | null
          geo_status?:
            Database["public"]["Enums"]["attendance_geo_status"] | null
          id?: string
          membership_id: string
          method: Database["public"]["Enums"]["attendance_method"]
          organization_id: string
          reason?: string | null
          recorded_at?: string
          recorded_by_membership_id?: string | null
          session_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          geo_accuracy_m?: number | null
          geo_distance_m?: number | null
          geo_status?:
            Database["public"]["Enums"]["attendance_geo_status"] | null
          id?: string
          membership_id?: string
          method?: Database["public"]["Enums"]["attendance_method"]
          organization_id?: string
          reason?: string | null
          recorded_at?: string
          recorded_by_membership_id?: string | null
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_membership_id_organization_id_fkey"
            columns: ["membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attendance_records_membership_id_organization_id_fkey"
            columns: ["membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attendance_records_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_recorded_by_membership_id_organization__fkey"
            columns: ["recorded_by_membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attendance_records_recorded_by_membership_id_organization__fkey"
            columns: ["recorded_by_membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attendance_records_session_id_organization_id_fkey"
            columns: ["session_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      billing_accounts: {
        Row: {
          created_at: string
          enabled_modules: Database["public"]["Enums"]["app_module"][]
          extra_organizations: number
          id: string
          included_organizations: number
          owner_id: string
          plan_code: string
          subscription_status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled_modules?: Database["public"]["Enums"]["app_module"][]
          extra_organizations?: number
          id?: string
          included_organizations?: number
          owner_id: string
          plan_code?: string
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled_modules?: Database["public"]["Enums"]["app_module"][]
          extra_organizations?: number
          id?: string
          included_organizations?: number
          owner_id?: string
          plan_code?: string
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_trainers: {
        Row: {
          campus_id: string
          created_at: string
          id: string
          membership_id: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campus_id: string
          created_at?: string
          id?: string
          membership_id: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          campus_id?: string
          created_at?: string
          id?: string
          membership_id?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_trainers_campus_id_organization_id_fkey"
            columns: ["campus_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "campus_trainers_membership_id_organization_id_fkey"
            columns: ["membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "campus_trainers_membership_id_organization_id_fkey"
            columns: ["membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "campus_trainers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      campuses: {
        Row: {
          address_line1: string
          address_line2: string | null
          archived_at: string | null
          attendance_radius_m: number
          city: string
          created_at: string
          id: string
          latitude: number | null
          longitude: number | null
          name: string
          organization_id: string
          postal_code: string
          siret: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line1: string
          address_line2?: string | null
          archived_at?: string | null
          attendance_radius_m?: number
          city: string
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          name: string
          organization_id: string
          postal_code: string
          siret?: string | null
          updated_at?: string
        }
        Update: {
          address_line1?: string
          address_line2?: string | null
          archived_at?: string | null
          attendance_radius_m?: number
          city?: string
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          organization_id?: string
          postal_code?: string
          siret?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campuses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cohort_learners: {
        Row: {
          cohort_id: string
          created_at: string
          id: string
          membership_id: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cohort_id: string
          created_at?: string
          id?: string
          membership_id: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          cohort_id?: string
          created_at?: string
          id?: string
          membership_id?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cohort_learners_cohort_id_organization_id_fkey"
            columns: ["cohort_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "cohort_learners_membership_id_organization_id_fkey"
            columns: ["membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "cohort_learners_membership_id_organization_id_fkey"
            columns: ["membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "cohort_learners_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cohorts: {
        Row: {
          archived_at: string | null
          created_at: string
          default_campus_id: string | null
          ends_on: string | null
          id: string
          name: string
          organization_id: string
          starts_on: string | null
          training_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          default_campus_id?: string | null
          ends_on?: string | null
          id?: string
          name: string
          organization_id: string
          starts_on?: string | null
          training_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          default_campus_id?: string | null
          ends_on?: string | null
          id?: string
          name?: string
          organization_id?: string
          starts_on?: string | null
          training_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cohorts_default_campus_id_organization_id_fkey"
            columns: ["default_campus_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "cohorts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cohorts_training_id_organization_id_fkey"
            columns: ["training_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "trainings"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string
          siret: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          organization_id: string
          siret?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          siret?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "companies_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      funders: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "funders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          company_id: string | null
          created_at: string
          funder_id: string | null
          id: string
          invited_by: string | null
          organization_id: string
          role_id: string
          status: Database["public"]["Enums"]["membership_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          funder_id?: string | null
          id?: string
          invited_by?: string | null
          organization_id: string
          role_id: string
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          funder_id?: string | null
          id?: string
          invited_by?: string | null
          organization_id?: string
          role_id?: string
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_company_id_organization_id_fkey"
            columns: ["company_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "memberships_funder_id_organization_id_fkey"
            columns: ["funder_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "funders"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "memberships_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_role_id_organization_id_fkey"
            columns: ["role_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_settings: {
        Row: {
          afternoon_ends_at: string
          afternoon_starts_at: string
          attendance_geolocation: boolean
          created_at: string
          enabled_modules: Database["public"]["Enums"]["app_module"][]
          id: string
          morning_ends_at: string
          morning_starts_at: string
          organization_id: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          afternoon_ends_at?: string
          afternoon_starts_at?: string
          attendance_geolocation?: boolean
          created_at?: string
          enabled_modules?: Database["public"]["Enums"]["app_module"][]
          id?: string
          morning_ends_at?: string
          morning_starts_at?: string
          organization_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          afternoon_ends_at?: string
          afternoon_starts_at?: string
          attendance_geolocation?: boolean
          created_at?: string
          enabled_modules?: Database["public"]["Enums"]["app_module"][]
          id?: string
          morning_ends_at?: string
          morning_starts_at?: string
          organization_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          billing_account_id: string
          center_type: Database["public"]["Enums"]["center_type"]
          created_at: string
          id: string
          name: string
          nda: string | null
          siren: string | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_account_id: string
          center_type?: Database["public"]["Enums"]["center_type"]
          created_at?: string
          id?: string
          name: string
          nda?: string | null
          siren?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          billing_account_id?: string
          center_type?: Database["public"]["Enums"]["center_type"]
          created_at?: string
          id?: string
          name?: string
          nda?: string | null
          siren?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_billing_account_id_fkey"
            columns: ["billing_account_id"]
            isOneToOne: false
            referencedRelation: "billing_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          first_name?: string
          id: string
          last_name?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          action: Database["public"]["Enums"]["permission_action"]
          created_at: string
          id: string
          organization_id: string
          resource: Database["public"]["Enums"]["permission_resource"]
          role_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["permission_action"]
          created_at?: string
          id?: string
          organization_id: string
          resource: Database["public"]["Enums"]["permission_resource"]
          role_id: string
          updated_at?: string
        }
        Update: {
          action?: Database["public"]["Enums"]["permission_action"]
          created_at?: string
          id?: string
          organization_id?: string
          resource?: Database["public"]["Enums"]["permission_resource"]
          role_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_organization_id_fkey"
            columns: ["role_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          id: string
          is_owner: boolean
          kind: Database["public"]["Enums"]["role_kind"]
          name: string
          organization_id: string
          system_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_owner?: boolean
          kind: Database["public"]["Enums"]["role_kind"]
          name: string
          organization_id: string
          system_key?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_owner?: boolean
          kind?: Database["public"]["Enums"]["role_kind"]
          name?: string
          organization_id?: string
          system_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          archived_at: string | null
          campus_id: string
          capacity: number | null
          created_at: string
          id: string
          is_accessible: boolean
          name: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          campus_id: string
          capacity?: number | null
          created_at?: string
          id?: string
          is_accessible?: boolean
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          campus_id?: string
          capacity?: number | null
          created_at?: string
          id?: string
          is_accessible?: boolean
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_campus_id_organization_id_fkey"
            columns: ["campus_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "rooms_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          campus_id: string | null
          cohort_id: string
          created_at: string
          ends_at: string
          id: string
          modality: Database["public"]["Enums"]["session_modality"]
          module_id: string | null
          notes: string | null
          organization_id: string
          room_id: string | null
          series_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["session_status"]
          trainer_membership_id: string | null
          updated_at: string
          visio_url: string | null
        }
        ComputedFields: never
        Insert: {
          campus_id?: string | null
          cohort_id: string
          created_at?: string
          ends_at: string
          id?: string
          modality?: Database["public"]["Enums"]["session_modality"]
          module_id?: string | null
          notes?: string | null
          organization_id: string
          room_id?: string | null
          series_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["session_status"]
          trainer_membership_id?: string | null
          updated_at?: string
          visio_url?: string | null
        }
        Update: {
          campus_id?: string | null
          cohort_id?: string
          created_at?: string
          ends_at?: string
          id?: string
          modality?: Database["public"]["Enums"]["session_modality"]
          module_id?: string | null
          notes?: string | null
          organization_id?: string
          room_id?: string | null
          series_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          trainer_membership_id?: string | null
          updated_at?: string
          visio_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sessions_campus_id_organization_id_fkey"
            columns: ["campus_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "sessions_cohort_id_organization_id_fkey"
            columns: ["cohort_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "sessions_module_id_organization_id_fkey"
            columns: ["module_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "training_modules"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_room_id_organization_id_fkey"
            columns: ["room_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "sessions_trainer_membership_id_organization_id_fkey"
            columns: ["trainer_membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "sessions_trainer_membership_id_organization_id_fkey"
            columns: ["trainer_membership_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      training_modules: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          name: string
          organization_id: string
          planned_hours: number | null
          position: number
          training_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name: string
          organization_id: string
          planned_hours?: number | null
          position?: number
          training_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          planned_hours?: number | null
          position?: number
          training_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_modules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_modules_training_id_organization_id_fkey"
            columns: ["training_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "trainings"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      trainings: {
        Row: {
          archived_at: string | null
          code: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      team_members: {
        Row: {
          company_id: string | null
          created_at: string | null
          email: string | null
          first_name: string | null
          funder_id: string | null
          id: string | null
          last_name: string | null
          organization_id: string | null
          role_id: string | null
          role_is_owner: boolean | null
          role_kind: Database["public"]["Enums"]["role_kind"] | null
          role_name: string | null
          role_system_key: string | null
          status: Database["public"]["Enums"]["membership_status"] | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "memberships_company_id_organization_id_fkey"
            columns: ["company_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "memberships_funder_id_organization_id_fkey"
            columns: ["funder_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "funders"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_role_id_organization_id_fkey"
            columns: ["role_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      activate_my_invitations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      assignable_role_ids: { Args: { p_org: string }; Returns: string[] }
      attendance_attest: {
        Args: {
          p_membership_id: string
          p_reason: string
          p_session_id: string
        }
        Returns: undefined
      }
      attendance_email_link_confirm: {
        Args: { p_token: string }
        Returns: {
          already_recorded: boolean
          recorded_at: string
        }[]
      }
      attendance_email_link_create: {
        Args: { p_membership_id: string; p_session_id: string }
        Returns: {
          centre_name: string
          cohort_name: string
          expires_at: string
          learner_email: string
          learner_first_name: string
          link_id: string
          module_name: string
          starts_at: string
          time_zone: string
          token: string
        }[]
      }
      attendance_email_link_info: {
        Args: { p_token: string }
        Returns: {
          centre_name: string
          cohort_name: string
          expires_at: string
          learner_first_name: string
          module_name: string
          starts_at: string
          status: string
          time_zone: string
        }[]
      }
      attendance_email_link_revoke: {
        Args: { p_link_id: string }
        Returns: undefined
      }
      attendance_location_wanted: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      attendance_qr: {
        Args: { p_session_id: string }
        Returns: {
          server_now: string
          token: string
          token_expires_at: string
          window_closes_at: string
          window_opens_at: string
        }[]
      }
      attendance_scan: {
        Args: {
          p_accuracy_m?: number
          p_latitude?: number
          p_longitude?: number
          p_token: string
        }
        Returns: {
          already_recorded: boolean
          geo_status: Database["public"]["Enums"]["attendance_geo_status"]
          recorded_at: string
          session_id: string
        }[]
      }
      attendance_sessions: {
        Args: { p_from: string; p_org: string; p_to: string }
        Returns: {
          cohort_name: string
          ends_at: string
          id: string
          module_name: string
          room_name: string
          starts_at: string
          status: Database["public"]["Enums"]["session_status"]
          trainer_name: string
        }[]
      }
      cancel_invitation: { Args: { p_membership_id: string }; Returns: string }
      change_member_role: {
        Args: {
          p_company_id?: string
          p_funder_id?: string
          p_membership_id: string
          p_role_id: string
        }
        Returns: undefined
      }
      create_organization: {
        Args: {
          p_center_type?: Database["public"]["Enums"]["center_type"]
          p_name: string
          p_slug: string
          p_user_id: string
        }
        Returns: string
      }
      mfa_required: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_sessions: {
        Args: { p_from: string; p_to: string }
        Returns: {
          campus_address: string
          campus_name: string
          cohort_name: string
          ends_at: string
          id: string
          modality: Database["public"]["Enums"]["session_modality"]
          module_name: string
          my_role: string
          organization_id: string
          organization_name: string
          room_name: string
          starts_at: string
          status: Database["public"]["Enums"]["session_status"]
          trainer_name: string
          visio_url: string
        }[]
      }
      session_attendance: {
        Args: { p_session_id: string }
        Returns: {
          geo_distance_m: number
          geo_status: Database["public"]["Enums"]["attendance_geo_status"]
          learner_name: string
          link_expires_at: string
          membership_id: string
          method: Database["public"]["Enums"]["attendance_method"]
          recorded_at: string
        }[]
      }
      update_member_name: {
        Args: {
          p_first_name: string
          p_last_name: string
          p_membership_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_module:
        | "planning"
        | "attendance"
        | "documents"
        | "evaluations"
        | "quality"
        | "crm"
        | "billing"
        | "companies"
        | "funders"
        | "news"
      attendance_geo_status:
        "in_zone" | "out_of_zone" | "unavailable" | "campus_unlocated"
      attendance_method: "qr" | "qr_geo" | "email_link" | "trainer_attested"
      center_type: "of" | "cfa" | "regulated"
      membership_status: "invited" | "active" | "suspended"
      permission_action: "create" | "read" | "update" | "delete"
      permission_resource:
        | "planning"
        | "attendance"
        | "documents"
        | "evaluations"
        | "quality"
        | "crm"
        | "billing"
        | "companies"
        | "funders"
        | "news"
        | "team"
        | "roles"
        | "settings"
        | "subscription"
        | "campuses"
        | "rooms"
      role_kind: "staff" | "trainer" | "learner" | "company" | "funder"
      session_modality: "on_site" | "remote"
      session_status: "planned" | "cancelled"
      subscription_status: "trialing" | "active" | "past_due" | "canceled"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_module: [
        "planning",
        "attendance",
        "documents",
        "evaluations",
        "quality",
        "crm",
        "billing",
        "companies",
        "funders",
        "news",
      ],
      attendance_geo_status: [
        "in_zone",
        "out_of_zone",
        "unavailable",
        "campus_unlocated",
      ],
      attendance_method: ["qr", "qr_geo", "email_link", "trainer_attested"],
      center_type: ["of", "cfa", "regulated"],
      membership_status: ["invited", "active", "suspended"],
      permission_action: ["create", "read", "update", "delete"],
      permission_resource: [
        "planning",
        "attendance",
        "documents",
        "evaluations",
        "quality",
        "crm",
        "billing",
        "companies",
        "funders",
        "news",
        "team",
        "roles",
        "settings",
        "subscription",
        "campuses",
        "rooms",
      ],
      role_kind: ["staff", "trainer", "learner", "company", "funder"],
      session_modality: ["on_site", "remote"],
      session_status: ["planned", "cancelled"],
      subscription_status: ["trialing", "active", "past_due", "canceled"],
    },
  },
} as const
