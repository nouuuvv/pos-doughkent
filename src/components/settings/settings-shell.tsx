'use client';

import * as React from 'react';
import {
  ArrowLeft,
  ChevronRight,
  CreditCard,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Users,
} from 'lucide-react';
import { BusinessProfileSection } from '@/components/settings/business-profile-section';
import { OperationalPreferencesSection } from '@/components/settings/operational-preferences-section';
import { ReceiptSettingsSection } from '@/components/settings/receipt-settings-section';
import { PaymentMethodsSection } from '@/components/settings/payment-methods-section';
import { AccountAccessSection } from '@/components/settings/account-access-section';
import {
  StaffShiftSection,
  type StaffProfileItem,
} from '@/components/settings/staff-shift-section';
import type { StoreSettings } from '@/types/settings';

type SettingsTabId = 'profile' | 'operational' | 'receipt' | 'payments' | 'account' | 'staff';

interface SettingsShellProps {
  initialSettings: StoreSettings | null;
  initialError?: string | null;
  canEdit: boolean;
  canViewStaff: boolean;
  userRoleLabel: string;
  userRoleCode: string;
  displayName: string;
  userEmail: string | null;
  staffList: StaffProfileItem[];
}

const CATEGORIES: Array<{
  id: SettingsTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'profile', label: 'Profil Toko', icon: Store },
  { id: 'operational', label: 'Preferensi Operasional', icon: SlidersHorizontal },
  { id: 'receipt', label: 'Printer & Struk', icon: Printer },
  { id: 'payments', label: 'Metode Pembayaran', icon: CreditCard },
  { id: 'account', label: 'Akun & Hak Akses', icon: ShieldCheck },
  { id: 'staff', label: 'Karyawan & Shift', icon: Users },
];

export function SettingsShell({
  initialSettings,
  initialError,
  canEdit,
  canViewStaff,
  userRoleLabel,
  userRoleCode,
  displayName,
  userEmail,
  staffList,
}: SettingsShellProps) {
  const [activeTab, setActiveTab] = React.useState<SettingsTabId>('profile');
  const [mobileDetailOpen, setMobileDetailOpen] = React.useState(false);
  const [settings, setSettings] = React.useState<StoreSettings | null>(initialSettings);

  const activeCategory = CATEGORIES.find((c) => c.id === activeTab)!;

  const handleSelect = (id: SettingsTabId) => {
    setActiveTab(id);
    setMobileDetailOpen(true);
  };

  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start">
      <nav
        aria-label="Kategori Pengaturan"
        className={`w-full shrink-0 md:w-56 ${mobileDetailOpen ? 'hidden md:block' : 'block'}`}
      >
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface md:divide-y-0 md:space-y-1 md:border-0 md:bg-transparent">
          {CATEGORIES.map((category) => {
            const Icon = category.icon;
            const isActive = activeTab === category.id;
            return (
              <li key={category.id}>
                <button
                  type="button"
                  onClick={() => handleSelect(category.id)}
                  className={`flex h-12 w-full items-center justify-between gap-3 px-4 text-left text-sm transition-colors cursor-pointer md:h-10 md:rounded-lg md:px-3 ${
                    isActive
                      ? 'md:bg-accent-soft md:font-medium md:text-accent'
                      : 'text-ink hover:bg-subtle md:text-ink-muted md:hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{category.label}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-faint md:hidden" />
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={`min-w-0 flex-1 ${mobileDetailOpen ? 'block' : 'hidden md:block'}`}>
        <div className="mb-4 flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => setMobileDetailOpen(false)}
            className="flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="size-4" />
            <span>{activeCategory.label}</span>
          </button>
        </div>

        {activeTab === 'profile' && (
          <BusinessProfileSection
            initialSettings={settings}
            initialError={initialError}
            canEdit={canEdit}
            userRoleLabel={userRoleLabel}
          />
        )}
        {activeTab === 'operational' && settings && (
          <OperationalPreferencesSection
            settings={settings}
            canEdit={canEdit}
            userRoleLabel={userRoleLabel}
            onUpdated={setSettings}
          />
        )}
        {activeTab === 'receipt' && settings && (
          <ReceiptSettingsSection
            settings={settings}
            canEdit={canEdit}
            userRoleLabel={userRoleLabel}
            onUpdated={setSettings}
          />
        )}
        {activeTab === 'payments' && <PaymentMethodsSection />}
        {activeTab === 'account' && (
          <AccountAccessSection
            displayName={displayName}
            email={userEmail}
            roleLabel={userRoleLabel}
            roleCode={userRoleCode}
          />
        )}
        {activeTab === 'staff' && (
          <StaffShiftSection canViewStaff={canViewStaff} staffList={staffList} />
        )}
      </div>
    </div>
  );
}
