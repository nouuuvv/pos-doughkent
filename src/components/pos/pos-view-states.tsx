'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/empty-state';

export function POSLoadingSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className="flex-1 space-y-4 overflow-hidden p-4 md:p-6">
        <div className="flex gap-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-6 w-20" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="space-y-2">
              <Skeleton className="aspect-[4/3] w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      </div>
      <div className="hidden w-80 shrink-0 border-l border-line bg-surface p-4 md:block lg:w-96">
        <Skeleton className="h-full w-full" />
      </div>
    </div>
  );
}

export function POSLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-base font-medium text-ink">Gagal memuat data kasir</p>
      <p className="max-w-md text-sm text-ink-muted">{message}</p>
      <Button variant="primary" size="md" onClick={onRetry}>
        Coba lagi
      </Button>
    </div>
  );
}
