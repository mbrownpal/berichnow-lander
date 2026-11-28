'use client';

import { useEffect } from 'react';
import { readStoredLeadSource } from '@/lib/lead-source-client';

/** Record first-touch attribution on the first page of the session, before any navigation. */
export function LeadSourceCapture() {
  useEffect(() => {
    readStoredLeadSource();
  }, []);
  return null;
}
