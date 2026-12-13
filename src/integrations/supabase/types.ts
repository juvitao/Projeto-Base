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
      ad_accounts: {
        Row: {
          access_token: string | null
          account_id: string | null
          business_id: string | null
          created_at: string | null
          currency: string | null
          id: string
          name: string | null
          status: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          account_id?: string | null
          business_id?: string | null
          created_at?: string | null
          currency?: string | null
          id?: string
          name?: string | null
          status?: string | null
          user_id?: string | null
        }
        Update: {
          access_token?: string | null
          account_id?: string | null
          business_id?: string | null
          created_at?: string | null
          currency?: string | null
          id?: string
          name?: string | null
          status?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      agency_access_levels: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          name: string
          permissions_config: NonNullable<Json>
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          permissions_config?: NonNullable<Json>
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          permissions_config?: NonNullable<Json>
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_access_levels_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_clients: {
        Row: {
          assigned_products: string[] | null
          created_at: string | null
          description: string | null
          id: string
          logo_url: string | null
          name: string
          selected_ad_accounts: string[] | null
          shopify_access_token: string | null
          shopify_connected_at: string | null
          shopify_domain: string | null
          shopify_shop_name: string | null
          shopify_status: string | null
          status: string | null
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_products?: string[] | null
          created_at?: string | null
          description?: string | null
          id?: string
          logo_url?: string | null
          name: string
          selected_ad_accounts?: string[] | null
          shopify_access_token?: string | null
          shopify_connected_at?: string | null
          shopify_domain?: string | null
          shopify_shop_name?: string | null
          shopify_status?: string | null
          status?: string | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          assigned_products?: string[] | null
          created_at?: string | null
          description?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          selected_ad_accounts?: string[] | null
          shopify_access_token?: string | null
          shopify_connected_at?: string | null
          shopify_domain?: string | null
          shopify_shop_name?: string | null
          shopify_status?: string | null
          status?: string | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_clients_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_roles: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          name: string
          permissions_config: Json | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          permissions_config?: Json | null
          workspace_id?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          permissions_config?: Json | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_roles_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_folder_items: {
        Row: {
          asset_id: string
          asset_type: string
          created_at: string | null
          folder_id: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          asset_type: string
          created_at?: string | null
          folder_id?: string | null
          id?: string
          user_id: string
        }
        Update: {
          asset_id?: string
          asset_type?: string
          created_at?: string | null
          folder_id?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_folder_items_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "asset_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_folders: {
        Row: {
          created_at: string | null
          id: string
          name: string
          parent_id: string | null
          user_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          parent_id?: string | null
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asset_folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "asset_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_folders_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          created_at: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      campaigns: {
        Row: {
          account_id: string | null
          created_at: string | null
          id: string
          name: string
          objective: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string | null
          id?: string
          name: string
          objective?: string | null
          status?: string | null
        }
        Update: {
          account_id?: string | null
          created_at?: string | null
          id?: string
          name?: string
          objective?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_products: {
        Row: {
          brand_id: string | null
          category: string | null
          created_at: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          brand_id?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "catalog_products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      demands: {
        Row: {
          area: string | null
          checklist: Json | null
          client_id: string | null
          completed_at: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          phase_id: string | null
          priority: string | null
          product_id: string | null
          product_name: string | null
          status: string | null
          step_id: string | null
          title: string
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          checklist?: Json | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          phase_id?: string | null
          priority?: string | null
          product_id?: string | null
          product_name?: string | null
          status?: string | null
          step_id?: string | null
          title: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          area?: string | null
          checklist?: Json | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          phase_id?: string | null
          priority?: string | null
          product_id?: string | null
          product_name?: string | null
          status?: string | null
          step_id?: string | null
          title?: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "demands_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "agency_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demands_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      fb_connections: {
        Row: {
          access_token: string | null
          created_at: string | null
          expires_at: string | null
          id: string
          instagram_actor_id: string | null
          name: string | null
          page_id: string | null
          status: string | null
          user_id: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          instagram_actor_id?: string | null
          name?: string | null
          page_id?: string | null
          status?: string | null
          user_id?: string | null
          workspace_id?: string | null
        }
        Update: {
          access_token?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          instagram_actor_id?: string | null
          name?: string | null
          page_id?: string | null
          status?: string | null
          user_id?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fb_connections_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      insights: {
        Row: {
          clicks: number | null
          conversions: number | null
          date: string
          entity_id: string
          entity_type: string
          id: string
          impressions: number | null
          revenue: number | null
          roas: number | null
          spend: number | null
        }
        ComputedFields: never
        Insert: {
          clicks?: number | null
          conversions?: number | null
          date: string
          entity_id: string
          entity_type: string
          id?: string
          impressions?: number | null
          revenue?: number | null
          roas?: number | null
          spend?: number | null
        }
        Update: {
          clicks?: number | null
          conversions?: number | null
          date?: string
          entity_id?: string
          entity_type?: string
          id?: string
          impressions?: number | null
          revenue?: number | null
          roas?: number | null
          spend?: number | null
        }
        Relationships: []
      }
      master_brands: {
        Row: {
          created_at: string | null
          id: string
          is_custom: boolean | null
          logo_url: string | null
          name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_custom?: boolean | null
          logo_url?: string | null
          name: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_custom?: boolean | null
          logo_url?: string | null
          name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      master_products: {
        Row: {
          brand_id: string | null
          category: string | null
          created_at: string | null
          id: string
          image_url: string | null
          is_custom: boolean | null
          name: string
          sku: string | null
          suggested_price: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          is_custom?: boolean | null
          name: string
          sku?: string | null
          suggested_price?: number | null
          user_id?: string | null
        }
        Update: {
          brand_id?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          is_custom?: boolean | null
          name?: string
          sku?: string | null
          suggested_price?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "master_products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "master_brands"
            referencedColumns: ["id"]
          },
        ]
      }
      member_access_levels: {
        Row: {
          access_level_id: string | null
          created_at: string | null
          id: string
          user_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_level_id?: string | null
          created_at?: string | null
          id?: string
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          access_level_id?: string | null
          created_at?: string | null
          id?: string
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_access_levels_access_level_id_fkey"
            columns: ["access_level_id"]
            isOneToOne: false
            referencedRelation: "agency_access_levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_access_levels_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_dashboards: {
        Row: {
          ad_account_id: string | null
          agency_logo: string | null
          agency_name: string | null
          created_at: string | null
          id: string
          is_active: boolean | null
          share_token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ad_account_id?: string | null
          agency_logo?: string | null
          agency_name?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          share_token: string
          user_id: string
        }
        Update: {
          ad_account_id?: string | null
          agency_logo?: string | null
          agency_name?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          share_token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_dashboards_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      vora_brands: {
        Row: {
          color: string
          created_at: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          color?: string
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      vora_catalog_products: {
        Row: {
          brand_id: string
          category: string | null
          created_at: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          category?: string | null
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          brand_id?: string
          category?: string | null
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "vora_catalog_products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "vora_brands"
            referencedColumns: ["id"]
          },
        ]
      }
      vora_clients: {
        Row: {
          address: string | null
          created_at: string | null
          email: string | null
          gender: string | null
          id: string
          name: string
          notes: string | null
          phone: string
          status: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string | null
          email?: string | null
          gender?: string | null
          id?: string
          name: string
          notes?: string | null
          phone: string
          status?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          address?: string | null
          created_at?: string | null
          email?: string | null
          gender?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string
          status?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      vora_financial_entries: {
        Row: {
          amount: number
          card_fee_percent: number | null
          category: string
          created_at: string | null
          description: string | null
          entry_date: string
          id: string
          net_amount: number | null
          payment_method: string | null
          type: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          card_fee_percent?: number | null
          category: string
          created_at?: string | null
          description?: string | null
          entry_date?: string
          id?: string
          net_amount?: number | null
          payment_method?: string | null
          type: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          card_fee_percent?: number | null
          category?: string
          created_at?: string | null
          description?: string | null
          entry_date?: string
          id?: string
          net_amount?: number | null
          payment_method?: string | null
          type?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      vora_inventory: {
        Row: {
          cost_price: number
          created_at: string | null
          expiration_date: string | null
          id: string
          master_product_id: string
          quantity: number
          sale_price: number
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cost_price?: number
          created_at?: string | null
          expiration_date?: string | null
          id?: string
          master_product_id: string
          quantity?: number
          sale_price?: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          cost_price?: number
          created_at?: string | null
          expiration_date?: string | null
          id?: string
          master_product_id?: string
          quantity?: number
          sale_price?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      vora_payments: {
        Row: {
          amount: number
          client_id: string | null
          created_at: string | null
          id: string
          method: string | null
          payment_date: string | null
          sale_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id?: string | null
          created_at?: string | null
          id?: string
          method?: string | null
          payment_date?: string | null
          sale_id?: string | null
        }
        Update: {
          amount?: number
          client_id?: string | null
          created_at?: string | null
          id?: string
          method?: string | null
          payment_date?: string | null
          sale_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vora_payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "vora_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vora_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "vora_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      vora_plans: {
        Row: {
          created_at: string | null
          features_json: Json | null
          has_ai_access: boolean | null
          id: string
          max_clients: number | null
          name: string
          price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          features_json?: Json | null
          has_ai_access?: boolean | null
          id?: string
          max_clients?: number | null
          name: string
          price?: number
        }
        Update: {
          created_at?: string | null
          features_json?: Json | null
          has_ai_access?: boolean | null
          id?: string
          max_clients?: number | null
          name?: string
          price?: number
        }
        Relationships: []
      }
      vora_products: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          name: string
          sku: string | null
          stock_quantity: number | null
          unit_price: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          sku?: string | null
          stock_quantity?: number | null
          unit_price: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          sku?: string | null
          stock_quantity?: number | null
          unit_price?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      vora_profiles: {
        Row: {
          business_name: string | null
          created_at: string | null
          id: string
          is_active: boolean | null
          phone: string | null
          plan_id: string | null
          role: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          phone?: string | null
          plan_id?: string | null
          role?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          business_name?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          phone?: string | null
          plan_id?: string | null
          role?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vora_profiles_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "vora_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      vora_receivables: {
        Row: {
          amount_due: number
          amount_paid: number | null
          client_name: string
          created_at: string | null
          due_date: string
          id: string
          notes: string | null
          payment_date: string | null
          products: string | null
          sale_id: string | null
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_due: number
          amount_paid?: number | null
          client_name: string
          created_at?: string | null
          due_date: string
          id?: string
          notes?: string | null
          payment_date?: string | null
          products?: string | null
          sale_id?: string | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          amount_due?: number
          amount_paid?: number | null
          client_name?: string
          created_at?: string | null
          due_date?: string
          id?: string
          notes?: string | null
          payment_date?: string | null
          products?: string | null
          sale_id?: string | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vora_receivables_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "vora_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      vora_sale_items: {
        Row: {
          cost_price: number | null
          created_at: string | null
          id: string
          name: string
          needs_ordering: boolean | null
          product_id: string | null
          quantity: number
          sale_id: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          cost_price?: number | null
          created_at?: string | null
          id?: string
          name: string
          needs_ordering?: boolean | null
          product_id?: string | null
          quantity: number
          sale_id?: string | null
          unit_price: number
        }
        Update: {
          cost_price?: number | null
          created_at?: string | null
          id?: string
          name?: string
          needs_ordering?: boolean | null
          product_id?: string | null
          quantity?: number
          sale_id?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "vora_sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "vora_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      vora_sales: {
        Row: {
          client_id: string | null
          created_at: string | null
          discount: number | null
          display_id: number
          first_installment_date: string | null
          id: string
          installments: number | null
          paid: boolean | null
          payment_method: string | null
          sale_date: string | null
          total_amount: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string | null
          discount?: number | null
          display_id?: number
          first_installment_date?: string | null
          id?: string
          installments?: number | null
          paid?: boolean | null
          payment_method?: string | null
          sale_date?: string | null
          total_amount?: number | null
          user_id?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string | null
          discount?: number | null
          display_id?: number
          first_installment_date?: string | null
          id?: string
          installments?: number | null
          paid?: boolean | null
          payment_method?: string | null
          sale_date?: string | null
          total_amount?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vora_sales_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "vora_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_connections: {
        Row: {
          created_at: string | null
          id: string
          instance_name: string
          notification_group_jid: string | null
          notification_group_name: string | null
          status: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          instance_name: string
          notification_group_jid?: string | null
          notification_group_name?: string | null
          status?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          instance_name?: string
          notification_group_jid?: string | null
          notification_group_name?: string | null
          status?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      workspace_members: {
        Row: {
          created_at: string | null
          id: string
          role: string | null
          user_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role?: string | null
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: string | null
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string | null
          id: string
          max_fb_profiles: number | null
          max_members: number | null
          name: string
          owner_id: string
          plan_type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          max_fb_profiles?: number | null
          max_members?: number | null
          name: string
          owner_id: string
          plan_type?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          max_fb_profiles?: number | null
          max_members?: number | null
          name?: string
          owner_id?: string
          plan_type?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bulk_add_to_inventory: { Args: { p_items: Json }; Returns: number }
      create_sale_with_receivables: {
        Args: {
          p_client_id: string
          p_discount: number
          p_first_installment_date: string
          p_installments: number
          p_items: Json
          p_payment_method: string
          p_receivables: Json
          p_sale_date: string
          p_total_amount: number
          p_user_id: string
        }
        Returns: string
      }
      create_workspace_for_user: {
        Args: {
          p_max_fb_profiles: number
          p_max_members: number
          p_name: string
          p_owner_id: string
          p_plan_type: string
        }
        Returns: {
          created_at: string | null
          id: string
          max_fb_profiles: number | null
          max_members: number | null
          name: string
          owner_id: string
          plan_type: string | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "workspaces"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      delete_sale_atomic: {
        Args: { p_sale_id: string; p_user_id: string }
        Returns: undefined
      }
      get_delinquent_clients: {
        Args: { p_limit?: number; p_user_id: string }
        Returns: {
          client_id: string
          client_name: string
          client_phone: string
          overdue_amount: number
          overdue_count: number
        }[]
      }
      get_top_clients: {
        Args: { p_limit?: number; p_user_id: string }
        Returns: {
          client_id: string
          client_name: string
          client_phone: string
          on_time_payments: number
          total_paid: number
          total_purchases: number
        }[]
      }
      get_top_products: {
        Args: { p_limit?: number; p_user_id: string }
        Returns: {
          brand_name: string
          product_name: string
          total_qty: number
          total_revenue: number
        }[]
      }
      vora_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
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
  public: {
    Enums: {},
  },
} as const
