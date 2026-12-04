import { ArrowUpRight, RefreshCw } from 'lucide-react';
import {
  AdapterMode,
  AuditEntry,
  CaseStatus,
  OutboxEvent,
  Ticket,
} from '../types/crm';
import {
  DYNAMICS_STATUS_MAP,
  formatManilaTime,
  formatUtcCompact,
  STATUS_LABELS,
} from '../utils/formatters';

interface AdapterAuditViewProps {
  adapterMode: AdapterMode;
  simulateAdapterFailure: boolean;
  tickets: Ticket[];
  outbox: OutboxEvent[];
  auditLog: AuditEntry[];
  onSetAdapterMode: (mode: AdapterMode) => void;
  onToggleSimulateFailure: (enabled: boolean) => void;
  onRetrySync: (ticketId?: string) => void;
  onOpenTicket: (ticketId: string) => void;
}

const STATUS_KEYS: CaseStatus[] = [
  'open',
  'in_progress',
  'waiting_customer',
  'resolved',
  'closed',
];

export function AdapterAuditView({
  adapterMode,
  simulateAdapterFailure,
  tickets,
  outbox,
  auditLog,
  onSetAdapterMode,
  onToggleSimulateFailure,
  onRetrySync,
  onOpenTicket,
}: AdapterAuditViewProps) {
  const pendingRetryTickets = tickets.filter(
    (t) => t.dynamicsSync.syncState !== 'synced'
  );

  return (
    <div className="flex-1 overflow-y-auto bg-obsidian-950 divide-y divide-obsidian-700">
      {/* Replaceable Dynamics 365 CRM Adapter Section (PDF Section 4.5.3) */}
      <section className="p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-base font-semibold text-zinc-100">
              Dynamics 365 Replaceable CRM Adapter
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5 max-w-2xl">
              Single case system of record selector with external Dynamics 365 case IDs, status mapping, and retry handling for transient sandbox outages.
            </p>
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-obsidian-900 border border-obsidian-700 rounded-lg">
            <button
              type="button"
              onClick={() => onSetAdapterMode('local_system_of_record')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                adapterMode === 'local_system_of_record'
                  ? 'bg-obsidian-800 text-gold-300'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Local System of Record
            </button>
            <button
              type="button"
              onClick={() => onSetAdapterMode('dynamics_365_sandbox')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                adapterMode === 'dynamics_365_sandbox'
                  ? 'bg-obsidian-800 text-gold-300'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Dynamics 365 Sandbox Adapter
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Status Mapping Table */}
          <div className="border border-obsidian-700 bg-obsidian-900 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-obsidian-850 border-b border-obsidian-700 text-xs font-semibold text-zinc-100">
              Canonical Workflow ↔ Dynamics 365 Status Mapping
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-obsidian-800 text-zinc-400">
                  <th className="px-4 py-2 font-medium">WestPass.AI Status</th>
                  <th className="px-4 py-2 font-medium">
                    Dynamics 365 Case State
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-obsidian-800">
                {STATUS_KEYS.map((st) => (
                  <tr key={st}>
                    <td className="px-4 py-2 font-medium text-zinc-200">
                      {STATUS_LABELS[st]}
                    </td>
                    <td className="px-4 py-2 font-mono text-gold-300">
                      {DYNAMICS_STATUS_MAP[st]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Retry Queue & Fault Injection */}
          <div className="border border-obsidian-700 bg-obsidian-900 rounded-lg flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 bg-obsidian-850 border-b border-obsidian-700 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-100">
                Adapter Sync Queue ({pendingRetryTickets.length} pending retry)
              </span>
              {pendingRetryTickets.length > 0 && (
                <button
                  type="button"
                  onClick={() => onRetrySync()}
                  className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry All</span>
                </button>
              )}
            </div>

            <div className="p-4 flex-1 space-y-3 text-xs">
              <label className="flex items-center justify-between gap-3 pb-3 border-b border-obsidian-800 cursor-pointer">
                <div>
                  <div className="font-medium text-zinc-100">
                    Simulate Dynamics 365 Timeout (HTTP 503)
                  </div>
                  <div className="text-zinc-400">
                    When enabled, new cases and updates queue for retry instead of immediate sync.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={simulateAdapterFailure}
                  onChange={(e) => onToggleSimulateFailure(e.target.checked)}
                  className="w-4 h-4 rounded border-obsidian-700 bg-obsidian-850 accent-gold-500"
                />
              </label>

              {pendingRetryTickets.length === 0 ? (
                <p className="text-zinc-400 py-2">
                  All {tickets.length} CRM cases are synchronized with external Dynamics 365 case IDs.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {pendingRetryTickets.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-start justify-between gap-3 pb-2.5 border-b border-obsidian-800 last:border-b-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-mono">
                          <button
                            type="button"
                            onClick={() => onOpenTicket(t.id)}
                            className="font-semibold text-gold-400 hover:text-gold-300 hover:underline"
                          >
                            {t.id}
                          </button>
                          <span className="text-zinc-500">→</span>
                          <span className="text-zinc-300">
                            {t.dynamicsSync.externalCaseId}
                          </span>
                        </div>
                        <div className="text-amber-400 mt-0.5">
                          {t.dynamicsSync.lastError ?? 'Queued for retry'} (attempt #
                          {t.dynamicsSync.retryCount})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRetrySync(t.id)}
                        className="px-2.5 py-1 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 hover:bg-obsidian-800 hover:border-gold-500/40 hover:text-gold-300 rounded-md whitespace-nowrap shrink-0 transition-colors"
                      >
                        Retry
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Transactional Event Outbox (PDF Section 3) */}
      <section className="p-6 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Transactional Event Outbox
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Events written atomically with state transitions for Customer Mobile, Wallet, and Command Center consumers.
          </p>
        </div>

        <div className="overflow-x-auto border border-obsidian-700 rounded-lg bg-obsidian-900">
          <table className="w-full text-left text-xs border-collapse min-w-[780px]">
            <thead className="bg-obsidian-850 border-b border-obsidian-700 text-zinc-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Event Type</th>
                <th className="px-4 py-2.5 font-medium">Entity / Ver</th>
                <th className="px-4 py-2.5 font-medium">Summary</th>
                <th className="px-4 py-2.5 font-medium">Correlation ID</th>
                <th className="px-4 py-2.5 font-medium">Delivery</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  Timestamp (PHT)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-800">
              {outbox.slice(0, 15).map((ev) => (
                <tr key={ev.eventId} className="hover:bg-obsidian-850 transition-colors">
                  <td className="px-4 py-2.5 font-mono font-medium text-zinc-100 whitespace-nowrap">
                    {ev.eventType}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-zinc-300 whitespace-nowrap">
                    {ev.entityId.startsWith('WP-CASE-') ? (
                      <button
                        type="button"
                        onClick={() => onOpenTicket(ev.entityId)}
                        className="text-gold-400 hover:text-gold-300 hover:underline inline-flex items-center gap-0.5"
                      >
                        <span>{ev.entityId}</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    ) : (
                      ev.entityId
                    )}{' '}
                    <span className="text-zinc-500">v{ev.entityVersion}</span>
                  </td>
                  <td className="px-4 py-2.5 text-zinc-300">{ev.summary}</td>
                  <td className="px-4 py-2.5 font-mono text-zinc-400 whitespace-nowrap">
                    {ev.correlationId}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span
                      className={
                        ev.deliveryState === 'delivered'
                          ? 'text-emerald-400 font-medium'
                          : 'text-amber-400 font-medium'
                      }
                    >
                      {ev.deliveryState}
                    </span>
                  </td>
                  <td
                    title={formatUtcCompact(ev.occurredAtUtc)}
                    className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-400 whitespace-nowrap"
                  >
                    {formatManilaTime(ev.occurredAtUtc)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Audit Trail (PDF Section 2) */}
      <section className="p-6 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Immutable Audit Trail
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Stored in UTC and displayed in Manila time (PHT). Records actor, action, entity, reason, and correlation ID.
          </p>
        </div>

        <div className="overflow-x-auto border border-obsidian-700 rounded-lg bg-obsidian-900">
          <table className="w-full text-left text-xs border-collapse min-w-[780px]">
            <thead className="bg-obsidian-850 border-b border-obsidian-700 text-zinc-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Actor</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Entity</th>
                <th className="px-4 py-2.5 font-medium">Reason</th>
                <th className="px-4 py-2.5 font-medium">Correlation ID</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  Manila Time (UTC hover)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-800">
              {auditLog.slice(0, 20).map((entry) => (
                <tr key={entry.id} className="hover:bg-obsidian-850 transition-colors">
                  <td className="px-4 py-2.5 font-medium text-zinc-100 whitespace-nowrap">
                    {entry.actor}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-gold-300 whitespace-nowrap">
                    {entry.action}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-zinc-300 whitespace-nowrap">
                    {entry.entityId}
                  </td>
                  <td className="px-4 py-2.5 text-zinc-300">{entry.reason}</td>
                  <td className="px-4 py-2.5 font-mono text-zinc-400 whitespace-nowrap">
                    {entry.correlationId}
                  </td>
                  <td
                    title={formatUtcCompact(entry.timestampUtc)}
                    className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-400 whitespace-nowrap"
                  >
                    {formatManilaTime(entry.timestampUtc)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
