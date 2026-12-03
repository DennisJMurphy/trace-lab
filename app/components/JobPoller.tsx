'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const TERMINAL = new Set(['complete', 'failed']);
const POLL_INTERVAL_MS = 2000;

// Polls by calling router.refresh() while the job is in a non-terminal state.
// router.refresh() re-fetches all Server Components on the current route, so
// the rest of the page (status, findings) updates without a full navigation.
// Returns null — this component has no visual output of its own.
export function JobPoller({ status }: { status: string }) {
  const router = useRouter();

  useEffect(() => {
    if (TERMINAL.has(status)) return;
    const id = setInterval(() => router.refresh(), POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [status, router]);

  return null;
}
