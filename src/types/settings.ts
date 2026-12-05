/**
 * Settings Module Types
 * Puri Donuts Operations Portal (POS)
 */

export type PaperSize = '58mm' | '80mm';

export interface ReceiptConfig {
  show_logo: boolean;
  show_address: boolean;
  show_phone: boolean;
  show_cashier_name: boolean;
  show_customer_name: boolean;
  footer_message: string;
  footer_note: string;
  paper_size: PaperSize;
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
  default_tax_rate: number;
  currency_symbol: string;
  timezone: string;
}

export interface StoreSettings extends BusinessProfile, OperationalPreferences {
  id: string;
  singleton_guard: boolean;
  receipt_config: ReceiptConfig;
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
