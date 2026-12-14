'use client';

import * as React from 'react';
import {
  Activity,
  ArrowLeft,
  ChevronRight,
  CreditCard,
  KeyRound,
  MessageCircle,
  Printer,
  SlidersHorizontal,
  Store,
  Users,
} from 'lucide-react';
import { Segmented } from '@/components/ui/segmented';
import { BusinessProfileSection } from '@/components/settings/business-profile-section';
import { OperationalPreferencesSection } from '@/components/settings/operational-preferences-section';
import { ReceiptSettingsSection } from '@/components/settings/receipt-settings-section';
import { WhatsAppTemplatesSection } from '@/components/settings/whatsapp-templates-section';
import { PaymentMethodsSection } from '@/components/settings/payment-methods-section';
import { AccountAccessSection } from '@/components/settings/account-access-section';
import { ActivityLogSection } from '@/components/settings/activity-log-section';
import { IntegrationsSection } from '@/components/settings/integrations-section';
import {
  StaffShiftSection,
  type StaffProfileItem,
} from '@/components/settings/staff-shift-section';
import { usePinReset } from '@/context/pin-reset-context';
import type { AuditLogEntry, StoreSettings } from '@/types/settings';

type SettingsTabId =
  | 'toko'
  | 'struk'
  | 'whatsapp'
  | 'pembayaran'
  | 'tim'
  | 'preferensi'
  | 'integrasi'
  | 'aktivitas';
type TeamSubTab = 'karyawan' | 'hak_akses';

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
  auditLogs?: AuditLogEntry[];
}

const ALL_CATEGORIES: Array<{
  id: SettingsTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
}> = [
  { id: 'toko', label: 'Toko', icon: Store },
  { id: 'struk', label: 'Struk', icon: Printer },
  { id: 'whatsapp', label: 'Pesan WhatsApp', icon: MessageCircle },
  { id: 'pembayaran', label: 'Pembayaran', icon: CreditCard },
  { id: 'tim', label: 'Tim', icon: Users },
  { id: 'preferensi', label: 'Preferensi', icon: SlidersHorizontal },
  { id: 'integrasi', label: 'Integrasi', icon: KeyRound, ownerOnly: true },
  { id: 'aktivitas', label: 'Aktivitas', icon: Activity, ownerOnly: true },
];

const TEAM_TABS: readonly { value: TeamSubTab; label: string }[] = [
  { value: 'karyawan', label: 'Karyawan' },
  { value: 'hak_akses', label: 'Hak Akses' },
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
  auditLogs = [],
}: SettingsShellProps) {
  const [activeTab, setActiveTab] = React.useState<SettingsTabId>('toko');
  const [teamTab, setTeamTab] = React.useState<TeamSubTab>('karyawan');
  const [mobileDetailOpen, setMobileDetailOpen] = React.useState(false);
  const [settings, setSettings] = React.useState<StoreSettings | null>(initialSettings);
  const { requests: pinResetRequests } = usePinReset();

  const visibleCategories = ALL_CATEGORIES.filter((c) => !c.ownerOnly || canEdit);
  const activeCategory = visibleCategories.find((c) => c.id === activeTab) ?? visibleCategories[0];

  const handleSelect = (id: SettingsTabId) => {
    setActiveTab(id);
    setMobileDetailOpen(true);
  };

  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start">
      <nav
        aria-label="Kategori Pengaturan"
        className={`w-full shrink-0 md:w-52 ${mobileDetailOpen ? 'hidden md:block' : 'block'}`}
      >
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface md:divide-y-0 md:space-y-1 md:border-0 md:bg-transparent">
          {visibleCategories.map((category) => {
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
                    {category.id === 'tim' && pinResetRequests.length > 0 && (
                      <span
                        aria-label={`${pinResetRequests.length} permintaan reset PIN`}
                        className="size-2 shrink-0 rounded-full bg-danger"
                      />
                    )}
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

        <div
          key={activeTab}
          className="animate-[motion-fade-in_150ms_ease-out_forwards] motion-reduce:animate-none"
        >
        {activeTab === 'toko' && (
          <BusinessProfileSection
            initialSettings={settings}
            initialError={initialError}
            canEdit={canEdit}
            userRoleLabel={userRoleLabel}
          />
        )}

        {activeTab === 'struk' && settings && (
          <ReceiptSettingsSection
            settings={settings}
            canEdit={canEdit}
            userRoleLabel={userRoleLabel}
            onUpdated={setSettings}
          />
        )}

        {activeTab === 'whatsapp' && settings && (
          <WhatsAppTemplatesSection
            settings={settings}
            canEdit={canEdit}
            onUpdated={setSettings}
          />
        )}

        {activeTab === 'pembayaran' && (
          <PaymentMethodsSection
            initialConfig={settings?.payment_config}
            canEdit={canEdit}
            onUpdated={(next) =>
              setSettings((prev) => (prev ? { ...prev, payment_config: next } : prev))
            }
          />
        )}

        {activeTab === 'tim' && (
          <div className="space-y-4">
            {canEdit && (
              <Segmented
                variant="tabs"
                options={TEAM_TABS}
                value={teamTab}
                onChange={setTeamTab}
                aria-label="Bagian Tim"
              />
            )}
            {!canEdit || teamTab === 'karyawan' ? (
              <StaffShiftSection
                canViewStaff={canViewStaff}
                canManageStaff={canEdit}
                staffList={staffList}
              />
            ) : (
              <AccountAccessSection staffList={staffList} />
            )}
          </div>
        )}

        {activeTab === 'preferensi' && settings && (
          <OperationalPreferencesSection
            settings={settings}
            canEdit={canEdit}
            userRoleLabel={userRoleLabel}
            onUpdated={setSettings}
          />
        )}

        {activeTab === 'integrasi' && canEdit && <IntegrationsSection />}

        {activeTab === 'aktivitas' && canEdit && <ActivityLogSection logs={auditLogs} />}
        </div>
      </div>
    </div>
  );
}
