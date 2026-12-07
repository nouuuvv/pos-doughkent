'use client';

import * as React from 'react';
import { VoidReviewDialog } from '@/components/orders/void-review-dialog';
import { useNotifications } from '@/context/notifications-context';

interface VoidReviewContextValue {
  openReview: (requestId: string) => void;
}

const VoidReviewContext = React.createContext<VoidReviewContextValue>({
  openReview: () => {},
});

export function VoidReviewProvider({ children }: { children: React.ReactNode }) {
  const [activeRequestId, setActiveRequestId] = React.useState<string | null>(null);
  const { refresh } = useNotifications();

  const openReview = React.useCallback((requestId: string) => {
    setActiveRequestId(requestId);
  }, []);

  const value = React.useMemo(() => ({ openReview }), [openReview]);

  return (
    <VoidReviewContext.Provider value={value}>
      {children}
      {activeRequestId && (
        <VoidReviewDialog
          requestId={activeRequestId}
          onClose={() => setActiveRequestId(null)}
          onResolved={() => void refresh()}
        />
      )}
    </VoidReviewContext.Provider>
  );
}

export function useVoidReview(): VoidReviewContextValue {
  return React.useContext(VoidReviewContext);
}
