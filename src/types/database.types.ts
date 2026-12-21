export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'owner' | 'manager' | 'cashier';
export type PaymentStatus = 'PAID' | 'UNPAID' | 'VOID';
export type PaymentMethod = 'TUNAI' | 'QRIS' | 'TRANSFER' | 'LAINNYA';
export type ProductCategory = 'Signature' | 'Classic' | 'Box Sets' | 'Seasonal' | 'Beverage';
export type LoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD';

export interface Database {
  public: {
    Tables: {
      store_settings: {
        Row: {
          id: string;
          singleton_guard: boolean;
          store_name: string;
          tagline: string | null;
          logo_url: string | null;
          address: string | null;
          phone: string | null;
          whatsapp: string | null;
          email: string | null;
          website: string | null;
          receipt_config: Json;
          default_tax_rate: number;
          tax_enabled: boolean;
          currency_symbol: string;
          timezone: string;
          loyalty_silver_min: number;
          loyalty_gold_min: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          singleton_guard?: boolean;
          store_name?: string;
          tagline?: string | null;
          logo_url?: string | null;
          address?: string | null;
          phone?: string | null;
          whatsapp?: string | null;
          email?: string | null;
          website?: string | null;
          receipt_config?: Json;
          default_tax_rate?: number;
          tax_enabled?: boolean;
          currency_symbol?: string;
          timezone?: string;
          loyalty_silver_min?: number;
          loyalty_gold_min?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          singleton_guard?: boolean;
          store_name?: string;
          tagline?: string | null;
          logo_url?: string | null;
          address?: string | null;
          phone?: string | null;
          whatsapp?: string | null;
          email?: string | null;
          website?: string | null;
          receipt_config?: Json;
          default_tax_rate?: number;
          tax_enabled?: boolean;
          currency_symbol?: string;
          timezone?: string;
          loyalty_silver_min?: number;
          loyalty_gold_min?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string;
          role: UserRole;
          avatar_url: string | null;
          is_active: boolean;
          has_password: boolean;
          username: string | null;
          phone: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          role?: UserRole;
          avatar_url?: string | null;
          is_active?: boolean;
          username?: string | null;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          role?: UserRole;
          avatar_url?: string | null;
          is_active?: boolean;
          username?: string | null;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          sku: string | null;
          name: string;
          category: ProductCategory;
          description: string | null;
          price: number;
          image_url: string | null;
          is_available: boolean;
          stock: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          sku?: string | null;
          name: string;
          category: ProductCategory;
          description?: string | null;
          price: number;
          image_url?: string | null;
          is_available?: boolean;
          stock?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          sku?: string | null;
          name?: string;
          category?: ProductCategory;
          description?: string | null;
          price?: number;
          image_url?: string | null;
          is_available?: boolean;
          stock?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      customers: {
        Row: {
          id: string;
          customer_code: string | null;
          name: string;
          phone: string | null;
          email: string | null;
          loyalty_tier: LoyaltyTier;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          customer_code?: string | null;
          name: string;
          phone?: string | null;
          email?: string | null;
          loyalty_tier?: LoyaltyTier;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          customer_code?: string | null;
          name?: string;
          phone?: string | null;
          email?: string | null;
          loyalty_tier?: LoyaltyTier;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          order_number: string;
          idempotency_key: string;
          request_fingerprint: string;
          cashier_id: string | null;
          customer_id: string | null;
          customer_name: string;
          customer_phone: string | null;
          subtotal: number;
          discount_type: 'PERCENT' | 'FIXED';
          discount_value: number;
          discount_amount: number;
          tax_rate: number;
          tax_amount: number;
          total_amount: number;
          payment_status: PaymentStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          order_number: string;
          idempotency_key: string;
          request_fingerprint: string;
          cashier_id?: string | null;
          customer_id?: string | null;
          customer_name?: string;
          customer_phone?: string | null;
          subtotal: number;
          discount_type?: 'PERCENT' | 'FIXED';
          discount_value?: number;
          discount_amount?: number;
          tax_rate?: number;
          tax_amount?: number;
          total_amount: number;
          payment_status?: PaymentStatus;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          order_number?: string;
          idempotency_key?: string;
          request_fingerprint?: string;
          cashier_id?: string | null;
          customer_id?: string | null;
          customer_name?: string;
          customer_phone?: string | null;
          subtotal?: number;
          discount_type?: 'PERCENT' | 'FIXED';
          discount_value?: number;
          discount_amount?: number;
          tax_rate?: number;
          tax_amount?: number;
          total_amount?: number;
          payment_status?: PaymentStatus;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'orders_cashier_id_fkey';
            columns: ['cashier_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          }
        ];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          product_id: string | null;
          product_name: string;
          unit_price: number;
          quantity: number;
          subtotal: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          product_id?: string | null;
          product_name: string;
          unit_price: number;
          quantity: number;
          subtotal: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          order_id?: string;
          product_id?: string | null;
          product_name?: string;
          unit_price?: number;
          quantity?: number;
          subtotal?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'order_items_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_items_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          }
        ];
      };
      payments: {
        Row: {
          id: string;
          order_id: string;
          cashier_id: string | null;
          payment_method: PaymentMethod;
          payment_method_label: string;
          payment_method_description: string | null;
          amount: number;
          cash_received: number | null;
          change_amount: number | null;
          paid_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          cashier_id?: string | null;
          payment_method: PaymentMethod;
          payment_method_label: string;
          payment_method_description?: string | null;
          amount: number;
          cash_received?: number | null;
          change_amount?: number | null;
          paid_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          order_id?: string;
          cashier_id?: string | null;
          payment_method?: PaymentMethod;
          payment_method_label?: string;
          payment_method_description?: string | null;
          amount?: number;
          cash_received?: number | null;
          change_amount?: number | null;
          paid_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'payments_cashier_id_fkey';
            columns: ['cashier_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          }
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_pos_checkout: {
        Args: {
          p_idempotency_key: string;
          p_customer_id: string | null;
          p_customer_name: string | null;
          p_customer_phone: string | null;
          p_items: Json;
          p_discount_type?: string;
          p_discount_value?: number;
          p_tax_rate?: number;
          p_payment_method?: string;
          p_payment_method_label?: string;
          p_payment_method_description?: string | null;
          p_cash_received?: number | null;
          p_notes?: string | null;
        };
        Returns: Json;
      };
      get_order_receipt_json: {
        Args: {
          p_order_id: string;
        };
        Returns: Json;
      };
      current_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      get_dashboard_summary: {
        Args: {
          p_start_date: string;
          p_end_date: string;
        };
        Returns: Json;
      };
      get_finance_revenue_batch: {
        Args: {
          p_from?: string | null;
          p_to?: string | null;
          p_limit?: number | null;
          p_cursor_created_at?: string | null;
          p_cursor_id?: string | null;
          p_payment_method?: string | null;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
