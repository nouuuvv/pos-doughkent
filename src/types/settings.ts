/**
 * Settings Module Types
 * Puri Donuts Operations Portal (POS)
 */

export type PaperSize = '58mm' | '80mm';

export type PermissionKey =
  | 'pos.discount'
  | 'reports.view'
  | 'products.manage'
  | 'customers.manage'
  | 'customers.delete'
  | 'staff.view';

export interface RolePermission {
  role: 'owner' | 'manager' | 'cashier';
  permission: PermissionKey;
  allowed: boolean;
}

export interface TransferBankAccount {
  bank_name: string;
  account_number: string;
  account_holder: string;
}

export interface PaymentConfig {
  methods: {
    TUNAI: { enabled: boolean };
    QRIS: {
      enabled: boolean;
      qris_image_url: string | null;
      merchant_name: string | null;
    };
    TRANSFER: {
      enabled: boolean;
      accounts: TransferBankAccount[];
    };
    LAINNYA: { enabled: boolean };
  };
}

export interface AuditLogEntry {
  id: string;
  created_at: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
}

export interface ReceiptConfig {
  show_logo: boolean;
  show_address: boolean;
  show_phone: boolean;
  show_cashier_name: boolean;
  show_customer_name: boolean;
  footer_message: string;
  footer_note: string;
  paper_size: PaperSize;
  whatsapp_include_link?: boolean;
}

export interface BusinessProfile {
  store_name: string;
  tagline: string | null;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
}

export interface OperationalPreferences {
  tax_enabled?: boolean;
  default_tax_rate: number;
  currency_symbol: string;
  timezone: string;
  auto_lock_minutes?: 0 | 2 | 5 | 10 | 15;
}

export interface WhatsAppGreetTemplate {
  id: string;
  name: string;
  body: string;
}

export interface WhatsAppPreorderTemplates {
  preorder_confirm: string;
  preorder_delivering: string;
  preorder_payment_reminder: string;
  preorder_ready_pickup: string;
}

export interface WhatsAppTemplates {
  receipt_greeting: string;
  greet: WhatsAppGreetTemplate[];
  preorder?: WhatsAppPreorderTemplates;
}

export interface PreorderConfig {
  default_delivery_fee: number;
  daily_capacity: number;
  min_lead_hours: number;
}

export interface LoyaltyThresholds {
  silverMin: number;
  goldMin: number;
}

export interface StoreSettings extends BusinessProfile, OperationalPreferences {
  id: string;
  singleton_guard: boolean;
  receipt_config: ReceiptConfig;
  payment_config?: PaymentConfig;
  whatsapp_templates?: WhatsAppTemplates;
  preorder_config?: PreorderConfig;
  loyalty_silver_min: number;
  loyalty_gold_min: number;
  created_at: string;
  updated_at: string;
}

export type UpdateBusinessProfilePayload = Partial<BusinessProfile>;
export type UpdateReceiptConfigPayload = Partial<ReceiptConfig>;
export type UpdateOperationalPreferencesPayload = Partial<OperationalPreferences>;

export interface UpdateStoreSettingsPayload {
  business_profile?: UpdateBusinessProfilePayload;
  receipt_config?: UpdateReceiptConfigPayload;
  operational_preferences?: UpdateOperationalPreferencesPayload;
}
