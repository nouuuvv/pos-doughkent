'use client';

import * as React from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  Lock,
  Package,
  ReceiptText,
  RotateCcw,
  Settings,
  Store,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import { useUser } from '@/context/user-context';
import {
  DEFAULT_PERMISSION_MATRIX,
  MENU_PERMISSION_TREE,
  normalizePermissionsForRole,
  OWNER_ONLY_PERMISSIONS,
  type MenuPermissionKey,
  type PermissionKey,
  type RolePermissionMap,
} from '@/lib/auth/permissions';
import { MENU_ITEMS, type MenuKey } from '@/lib/auth/menu';
import { saveRolePermissionsAction } from '@/app/actions/permissions';
import { handleActionResult } from '@/lib/action-result';
import type { StaffProfileItem } from './staff-shift-section';

type EditableRole = 'manager' | 'cashier';

const ROLE_OPTIONS: readonly { value: EditableRole; label: string }[] = [
  { value: 'manager', label: 'Manajer' },
  { value: 'cashier', label: 'Kasir' },
];

const MENU_ICONS: Record<MenuKey, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  pos: Store,
  preorders: ClipboardList,
  orders: ReceiptText,
  customers: Users,
  products: Package,
  reports: BarChart3,
  settings: Settings,
};

function getIconForPerm(key: MenuPermissionKey) {
  const found = MENU_ITEMS.find((m) => m.permission === key);
  return found ? MENU_ICONS[found.key] : Store;
}

export function AccountAccessSection({ staffList }: { staffList: StaffProfileItem[] }) {
  const { isOwner, permissions } = useUser();
  const [selectedRole, setSelectedRole] = React.useState<EditableRole>('cashier');
  const [saved, setSaved] = React.useState<Record<EditableRole, RolePermissionMap>>(() => ({
    manager: { ...permissions.manager },
    cashier: { ...permissions.cashier },
  }));
  const [draft, setDraft] = React.useState<Record<EditableRole, RolePermissionMap>>(() => ({
    manager: { ...permissions.manager },
    cashier: { ...permissions.cashier },
  }));
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = React.useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const currentDraft = draft[selectedRole];
  const currentSaved = saved[selectedRole];
  const roleLabel = selectedRole === 'manager' ? 'Manajer' : 'Kasir';

  const activeStaffCount = staffList.filter(
    (s) => s.role === selectedRole && s.is_active !== false
  ).length;

  const changedLabels = React.useMemo(() => {
    const list: string[] = [];
    for (const menu of MENU_PERMISSION_TREE) {
      if (currentDraft[menu.key] !== currentSaved[menu.key]) {
        list.push(`${menu.label}: ${currentDraft[menu.key] ? 'Diaktifkan' : 'Dimatikan'}`);
      }
      for (const feat of menu.features) {
        if (currentDraft[feat.key] !== currentSaved[feat.key]) {
          list.push(`${feat.label}: ${currentDraft[feat.key] ? 'Diaktifkan' : 'Dimatikan'}`);
        }
      }
    }
    return list;
  }, [currentDraft, currentSaved]);

  const toggleKey = (key: PermissionKey) => {
    if (!isOwner || key === 'menu.pos') return;
    setDraft((prev) => ({
      ...prev,
      [selectedRole]: normalizePermissionsForRole({
        ...prev[selectedRole],
        [key]: !prev[selectedRole][key],
      }),
    }));
  };

  const handleConfirmSave = async () => {
    setSaving(true);
    try {
      const res = await saveRolePermissionsAction(selectedRole, currentDraft);
      if (handleActionResult(res, { success: `Hak akses ${roleLabel} disimpan.` }) && res.data) {
        setSaved((prev) => ({ ...prev, [selectedRole]: res.data! }));
        setDraft((prev) => ({ ...prev, [selectedRole]: res.data! }));
        setConfirmSaveOpen(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    const defaults = DEFAULT_PERMISSION_MATRIX[selectedRole];
    setSaving(true);
    try {
      const res = await saveRolePermissionsAction(selectedRole, defaults);
      if (
        handleActionResult(res, { success: `Hak akses ${roleLabel} dikembalikan ke bawaan.` }) &&
        res.data
      ) {
        setSaved((prev) => ({ ...prev, [selectedRole]: res.data! }));
        setDraft((prev) => ({ ...prev, [selectedRole]: res.data! }));
        setConfirmResetOpen(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const previewItems = MENU_ITEMS.filter((item) => currentDraft[item.permission]);

  return (
    <div className="space-y-4 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          options={ROLE_OPTIONS}
          value={selectedRole}
          onChange={setSelectedRole}
          aria-label="Pilih peran"
        />
        {isOwner && (
          <Button
            variant="ghost"
            size="sm"
            icon={<RotateCcw className="size-3.5" />}
            onClick={() => setConfirmResetOpen(true)}
          >
            Kembalikan ke bawaan
          </Button>
        )}
      </div>

      <p className="text-xs text-ink-muted">Owner selalu memiliki akses penuh.</p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 lg:col-span-8">
          <Card>
            <ul className="divide-y divide-line">
              {MENU_PERMISSION_TREE.map((menu) => {
                const Icon = getIconForPerm(menu.key);
                const menuOn = currentDraft[menu.key];
                return (
                  <li key={menu.key} className="p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Icon className="size-4 shrink-0 text-ink-muted" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink">{menu.label}</p>
                          <p className="text-xs text-ink-muted">{menu.description}</p>
                        </div>
                      </div>
                      {menu.lockedOn ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-ink-muted">
                          <Lock className="size-3.5" />
                          <span>Selalu aktif</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={menuOn}
                          aria-label={`${menu.label} untuk ${roleLabel}`}
                          disabled={!isOwner || saving}
                          onClick={() => toggleKey(menu.key)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                            menuOn ? 'bg-accent' : 'bg-line'
                          }`}
                        >
                          <span
                            className={`inline-block size-4 rounded-full bg-on-accent transition-transform ${
                              menuOn ? 'translate-x-4' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      )}
                    </div>

                    {menu.features.length > 0 && (
                      <ul className="mt-3 space-y-2.5 border-l-2 border-line pl-4">
                        {menu.features.map((feat) => {
                          const featOn = menuOn && currentDraft[feat.key];
                          return (
                            <li
                              key={feat.key}
                              className={`flex items-center justify-between gap-3 ${
                                menuOn ? '' : 'opacity-45'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-sm text-ink">{feat.label}</p>
                                <p className="text-xs text-ink-muted">{feat.description}</p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={featOn}
                                aria-label={`${feat.label} untuk ${roleLabel}`}
                                disabled={!isOwner || !menuOn || saving}
                                onClick={() => toggleKey(feat.key)}
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                                  featOn ? 'bg-accent' : 'bg-line'
                                }`}
                              >
                                <span
                                  className={`inline-block size-4 rounded-full bg-on-accent transition-transform ${
                                    featOn ? 'translate-x-4' : 'translate-x-0.5'
                                  }`}
                                />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Khusus Pemilik Toko</CardTitle>
            </CardHeader>
            <ul className="divide-y divide-line">
              {OWNER_ONLY_PERMISSIONS.map((item) => (
                <li key={item.label} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-ink">{item.label}</p>
                    <p className="text-xs text-ink-muted">{item.description}</p>
                  </div>
                  <Lock className="size-4 shrink-0 text-ink-faint" />
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-4">
          <Card>
            <button
              type="button"
              onClick={() => setPreviewOpen((o) => !o)}
              className="flex w-full items-center justify-between px-4 py-3 text-left lg:pointer-events-none"
            >
              <span className="text-sm font-semibold text-ink">
                Tampilan sidebar untuk {roleLabel}
              </span>
              <span className="text-ink-muted lg:hidden">
                {previewOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
              </span>
            </button>
            <CardContent className={`${previewOpen ? 'block' : 'hidden'} border-t border-line lg:block`}>
              <div className="space-y-1">
                {previewItems.map((item) => {
                  const Icon = MENU_ICONS[item.key];
                  return (
                    <div
                      key={item.key}
                      className={`flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm ${
                        item.isPrimaryAction
                          ? 'bg-accent font-medium text-on-accent'
                          : 'text-ink-muted'
                      }`}
                    >
                      <Icon className="size-4 shrink-0" />
                      <span>{item.isPrimaryAction ? 'Buka Kasir' : item.label}</span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {isOwner && changedLabels.length > 0 && (
        <div className="sticky bottom-4 z-20 flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-lg">
          <p className="text-sm text-ink-muted">
            {changedLabels.length} perubahan untuk {roleLabel}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={saving}
              onClick={() => setDraft((prev) => ({ ...prev, [selectedRole]: { ...currentSaved } }))}
            >
              Batal
            </Button>
            <Button variant="primary" size="sm" onClick={() => setConfirmSaveOpen(true)}>
              Simpan
            </Button>
          </div>
        </div>
      )}

      <Dialog
        open={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        title={`Simpan hak akses ${roleLabel}?`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setConfirmSaveOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" isLoading={saving} onClick={handleConfirmSave}>
              Simpan
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p className="text-ink-muted">
            Perubahan ini berlaku untuk{' '}
            <span className="font-medium text-ink">
              {activeStaffCount} {roleLabel.toLowerCase()} aktif
            </span>
            :
          </p>
          <ul className="list-disc space-y-1 pl-5 text-xs text-ink">
            {changedLabels.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </Dialog>

      <Dialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title={`Kembalikan bawaan ${roleLabel}?`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setConfirmResetOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" isLoading={saving} onClick={handleConfirmReset}>
              Kembalikan
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          Semua izin untuk {roleLabel} akan dikembalikan ke pengaturan awal sistem.
        </p>
      </Dialog>
    </div>
  );
}
