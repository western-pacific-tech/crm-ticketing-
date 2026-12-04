import {
  CasePriority,
  CaseQueueType,
  CaseStatus,
  LtoDivision,
  LtoEndorsementCategory,
  LtoTransmittalStatus,
  ResolutionCode,
  SourceApp,
  Ticket,
} from '../types/crm';

export const STATUS_LABELS: Record<CaseStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  waiting_customer: 'Waiting for Customer',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const DYNAMICS_STATUS_MAP: Record<CaseStatus, string> = {
  open: 'Active (In Progress)',
  in_progress: 'Active (Researching)',
  waiting_customer: 'Active (Waiting for Details)',
  resolved: 'Resolved (Problem Solved)',
  closed: 'Resolved (Closed / Archived)',
};

export const QUEUE_TYPE_LABELS: Record<CaseQueueType, string> = {
  toll_dispute: 'Toll Dispute',
  violation_appeal: 'Violation Appeal',
  field_incident: 'Field Incident',
  lane_anomaly: 'Lane Anomaly',
  general_support: 'General Support',
};

export const SOURCE_APP_LABELS: Record<SourceApp, string> = {
  customer_mobile: 'Customer Mobile',
  command_center: 'Command Center',
  field_officer_app: 'Field Officer App',
  toll_lane_simulator: 'Toll Lane Simulator',
  crm_direct: 'CRM Direct',
};

export const SOURCE_APP_ENDPOINTS: Record<SourceApp, string> = {
  customer_mobile: 'POST /v1/me/tickets',
  command_center: 'POST /v1/incidents',
  field_officer_app: 'POST /v1/assignments/{id}/updates',
  toll_lane_simulator: 'POST /v1/lane-observations/batch',
  crm_direct: 'POST /v1/tickets',
};

export const PRIORITY_LABELS: Record<CasePriority, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const PRIORITY_WEIGHT: Record<CasePriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export const SLA_HOURS_BY_PRIORITY: Record<CasePriority, number> = {
  urgent: 2,
  high: 8,
  medium: 24,
  low: 48,
};

export const RESOLUTION_CODE_LABELS: Record<ResolutionCode, string> = {
  toll_adjusted: 'Toll Adjusted / Credited',
  charge_confirmed: 'Charge Confirmed Valid',
  notice_dismissed: 'Test Notice Dismissed',
  class_reclassified: 'Vehicle Class Reclassified',
  wallet_reconciled: 'Test Wallet Reconciled',
  incident_resolved: 'Field Incident Closed',
  lane_recalibrated: 'Lane Device Recovered',
  info_provided: 'Information Provided',
  duplicate_merged: 'Duplicate Submission Merged',
};

export function getStatusTextClass(status: CaseStatus): string {
  switch (status) {
    case 'open':
      return 'text-gold-400 font-medium';
    case 'in_progress':
      return 'text-zinc-100 font-medium';
    case 'waiting_customer':
      return 'text-amber-300 font-medium';
    case 'resolved':
      return 'text-emerald-400 font-medium';
    case 'closed':
      return 'text-zinc-400 font-medium';
  }
}

export function getPriorityTextClass(priority: CasePriority): string {
  switch (priority) {
    case 'urgent':
      return 'text-red-400 font-semibold';
    case 'high':
      return 'text-gold-400 font-medium';
    case 'medium':
      return 'text-zinc-200 font-medium';
    case 'low':
      return 'text-zinc-400';
  }
}

export const LTO_DIVISION_LABELS: Record<LtoDivision, string> = {
  tas_main_office: 'Traffic Adjudication Service (TAS) — East Ave.',
  les_main_office: 'Law Enforcement Service (LES) — East Ave.',
  operations_ltms: 'Operations / LTMS Plate Verification — Main Office',
};

export const LTO_DIVISION_SHORT: Record<LtoDivision, string> = {
  tas_main_office: 'LTO Main Office · TAS',
  les_main_office: 'LTO Main Office · LES',
  operations_ltms: 'LTO Main Office · LTMS Ops',
};

export const LTO_CATEGORY_LABELS: Record<LtoEndorsementCategory, string> = {
  violation_alarm: 'Confirmed Violation / Alarm Endorsement',
  unpaid_toll_evasion: 'Unpaid Toll Evasion Escalation',
  plate_verification: 'Plate & MV Registration Verification',
  roadside_incident_report: 'Roadside Enforcement / Field Incident Report',
};

export const LTO_STATUS_LABELS: Record<LtoTransmittalStatus, string> = {
  queued: 'Queued for Transmittal',
  submitted: 'Sent to LTO Main Office',
  acknowledged: 'Acknowledged (East Ave.)',
  returned: 'Returned for Info',
  adjudicated: 'Adjudicated / Closed',
};

export function getLtoStatusTextClass(status: LtoTransmittalStatus): string {
  switch (status) {
    case 'queued':
      return 'text-zinc-300 font-medium';
    case 'submitted':
      return 'text-gold-400 font-medium';
    case 'acknowledged':
      return 'text-emerald-400 font-medium';
    case 'returned':
      return 'text-amber-300 font-medium';
    case 'adjudicated':
      return 'text-zinc-400 font-medium';
  }
}

export function getSourceAppTextClass(sourceApp: SourceApp): string {
  switch (sourceApp) {
    case 'customer_mobile':
      return 'text-gold-300';
    case 'command_center':
      return 'text-zinc-200';
    case 'field_officer_app':
      return 'text-emerald-400';
    case 'toll_lane_simulator':
      return 'text-amber-300';
    case 'crm_direct':
      return 'text-zinc-400';
  }
}

export function formatPhpFromCentavos(centavos: number): string {
  const pesos = centavos / 100;
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(pesos);
}

export function formatManilaTime(isoUtc: string): string {
  return (
    new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(isoUtc)) + ' PHT'
  );
}

export function formatUtcCompact(isoUtc: string): string {
  const d = new Date(isoUtc);
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function formatRelativeTime(isoUtc: string): string {
  const diffMs = Date.now() - new Date(isoUtc).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatManilaTime(isoUtc);
}

export interface SlaEvaluation {
  state: 'breached' | 'at_risk' | 'on_track' | 'met';
  label: string;
  textClass: string;
  msRemaining: number;
}

export function evaluateSla(ticket: Ticket): SlaEvaluation {
  const dueMs = new Date(ticket.slaDueAtUtc).getTime();

  if (ticket.status === 'resolved' || ticket.status === 'closed') {
    const doneMs = ticket.resolvedAtUtc
      ? new Date(ticket.resolvedAtUtc).getTime()
      : Date.now();
    if (doneMs <= dueMs) {
      return {
        state: 'met',
        label: 'SLA Met',
        textClass: 'text-emerald-400',
        msRemaining: Infinity,
      };
    }
    return {
      state: 'breached',
      label: 'Resolved Late',
      textClass: 'text-amber-300',
      msRemaining: doneMs - dueMs,
    };
  }

  const diffMs = dueMs - Date.now();
  const absMins = Math.max(1, Math.round(Math.abs(diffMs) / 60000));

  const formatSpan = (totalMinutes: number): string => {
    if (totalMinutes < 60) return `${totalMinutes}m`;
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (hours < 24) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
  };

  if (diffMs < 0) {
    return {
      state: 'breached',
      label: `Overdue ${formatSpan(absMins)}`,
      textClass: 'text-red-400 font-medium',
      msRemaining: diffMs,
    };
  }

  if (diffMs <= 2 * 3600 * 1000) {
    return {
      state: 'at_risk',
      label: `${formatSpan(absMins)} left`,
      textClass: 'text-gold-400 font-medium',
      msRemaining: diffMs,
    };
  }

  return {
    state: 'on_track',
    label: `${formatSpan(absMins)} left`,
    textClass: 'text-zinc-400',
    msRemaining: diffMs,
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function interpolateMacro(
  template: string,
  vars: {
    motoristName: string;
    plateNumber: string;
    caseId: string;
    linkedRef: string;
    agentName: string;
  }
): string {
  return template
    .replace(/\{\{motorist_name\}\}/g, vars.motoristName)
    .replace(/\{\{plate_number\}\}/g, vars.plateNumber)
    .replace(/\{\{case_id\}\}/g, vars.caseId)
    .replace(/\{\{linked_ref\}\}/g, vars.linkedRef)
    .replace(/\{\{agent_name\}\}/g, vars.agentName);
}

export function makeCorrelationId(): string {
  const hex = Math.random().toString(16).slice(2, 10);
  return `corr_wp_${hex}`;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
