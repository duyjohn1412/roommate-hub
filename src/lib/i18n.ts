/**
 * Externalized UI strings (v2.0 Section 15 — Global Readiness).
 * English is the default demo language; structure makes future translations straightforward.
 */
export const strings = {
  appName: 'Roommate Hub',
  tagline: 'Live Together. Share Better.',
  tabs: {
    room: 'Room',
    chores: 'Chores',
    split: 'Split',
    activity: 'Activity',
  },
  statusLabels: {
    available: 'Available',
    studying: 'Studying',
    sleeping: 'Sleeping',
    away: 'Away',
    do_not_disturb: 'Do Not Disturb',
  },
  choreStatus: {
    assigned: 'Assigned',
    in_progress: 'In Progress',
    completed: 'Completed',
    overdue: 'Overdue',
  },
  choreEvidenceNote:
    'User-submitted completion evidence. No automated cleaning-quality verification is claimed.',
  paymentSelfReportNote:
    'Manual self-report status — Roommate Hub does not verify bank transfers.',
  demoBannerPrefix: 'DEMO',
} as const;
