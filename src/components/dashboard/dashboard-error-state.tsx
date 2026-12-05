'use client';

import * as React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

import type { DashboardServiceError } from '@/types/dashboard';

export interface DashboardErrorStateProps {
  error: DashboardServiceError | string;
  onRetry: () => void;
  isLoading: boolean;
}

export function DashboardErrorState({ error, onRetry, isLoading }: DashboardErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-3 rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-danger sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        <span>{typeof error === 'string' ? error : error.message}</span>
      </div>
      <Button
        variant="secondary"
        size="sm"
        isLoading={isLoading}
        icon={<RotateCcw className="size-3.5" />}
        onClick={onRetry}
      >
        Coba lagi
      </Button>
    </div>
  );
}
