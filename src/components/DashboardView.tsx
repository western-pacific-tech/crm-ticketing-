import {
  ArrowRight,
  Check,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  Agent,
  AuditEntry,
  CaseQueueType,
  LtoTransmittalRecord,
  Motorist,
  SourceApp,
  Ticket,
  TicketQueueView,
  TripRecord,
  ViolationNoticeRecord,
} from '../types/crm';
import {
  evaluateSla,
  formatManilaTime,
  formatPhpFromCentavos,
  getPriorityTextClass,
  getSourceAppTextClass,
  getStatusTextClass,
  PRIORITY_LABELS,
  QUEUE_TYPE_LABELS,
  SOURCE_APP_LABELS,
  STATUS_LABELS,
} from '../utils/formatters';
import { AgentAvatar } from './AgentAvatar';

interface DashboardViewProps {
  tickets: Ticket[];
  motorists: Motorist[];
  trips: TripRecord[];
  notices: ViolationNoticeRecord[];
  ltoTransmittals: LtoTransmittalRecord[];
  agents: Agent[];
  activeAgent: Agent;
  auditLog: AuditEntry[];
  onOpenTicket: (ticketId: string) => void;
  onSelectQueue: (queue: TicketQueueView) => void;
  onSelectSourceApp: (sourceApp: SourceApp) => void;
  onOpenIntake: () => void;
  onOpenLto: () => void;
  onOpenAdapter: () => void;
  onOpenRecords: () => void;
  onDecideAdjustment: (
    ticketId: string,
    adjustmentId: string,
    decision: 'approved' | 'rejected',
    decisionNote: string
  ) => void;
  onRetryDynamicsSync: (ticketId?: string) => void;
}

const QUEUE_LIST: CaseQueueType[] = [
  'toll_dispute',
  'violation_appeal',
  'field_incident',
  'lane_anomaly',
  'general_support',
];

const SOURCE_APP_LIST: SourceApp[] = [
  'customer_mobile',
  'command_center',
  'field_officer_app',
  'toll_lane_simulator',
  'crm_direct',
];

export function DashboardView({
  tickets,
  motorists,
  trips,
  notices,
  ltoTransmittals,
  agents,
  activeAgent,
  auditLog,
  onOpenTicket,
  onSelectQueue,
  onSelectSourceApp,
  onOpenIntake,
  onOpenLto,
  onOpenAdapter,
  onOpenRecords,
  onDecideAdjustment,
  onRetryDynamicsSync,
}: DashboardViewProps) {
  const motoristById = useMemo(
    () => new Map(motorists.map((m) => [m.id, m])),
    [motorists]
  );

  const metrics = useMemo(() => {
    const active = tickets.filter(
      (t) => t.status !== 'resolved' && t.status !== 'closed'
    );
    const activeByQueue: Record<CaseQueueType, number> = {
      toll_dispute: active.filter((t) => t.queueType === 'toll_dispute').length,
      violation_appeal: active.filter((t) => t.queueType === 'violation_appeal')
        .length,
      field_incident: active.filter((t) => t.queueType === 'field_incident')
        .length,
      lane_anomaly: active.filter((t) => t.queueType === 'lane_anomaly').length,
      general_support: active.filter((t) => t.queueType === 'general_support')
        .length,
    };

    const bySourceApp = SOURCE_APP_LIST.map((src) => {
      const allSrc = tickets.filter((t) => t.sourceApp === src);
      const activeSrc = allSrc.filter(
        (t) => t.status !== 'resolved' && t.status !== 'closed'
      ).length;
      return { sourceApp: src, total: allSrc.length, active: activeSrc };
    });

    const slaRiskTickets = active.filter((t) => {
      const ev = evaluateSla(t);
      return ev.state === 'breached' || ev.state === 'at_risk';
    });

    const pendingAdjustments = tickets.flatMap((t) =>
      t.adjustments
        .filter((a) => a.status === 'pending_approval')
        .map((adj) => ({ adj, ticket: t }))
    );

    const pendingAdjCentavos = pendingAdjustments.reduce(
      (sum, item) => sum + item.adj.amountCentavos,
      0
    );

    const pendingSyncCount = tickets.filter(
      (t) => t.dynamicsSync.syncState !== 'synced'
    ).length;

    const unassignedCount = active.filter((t) => !t.assigneeId).length;

    return {
      activeCount: active.length,
      activeByQueue,
      bySourceApp,
      slaRiskCount: slaRiskTickets.length,
      pendingAdjustments,
      pendingAdjCentavos,
      pendingSyncCount,
      unassignedCount,
    };
  }, [tickets]);

  // Cases requiring immediate attention: overdue/at-risk SLA or unassigned
  const attentionCases = useMemo(() => {
    return tickets
      .filter((t) => t.status !== 'resolved' && t.status !== 'closed')
      .map((t) => ({ ticket: t, sla: evaluateSla(t) }))
      .sort((a, b) => a.sla.msRemaining - b.sla.msRemaining)
      .slice(0, 5);
  }, [tickets]);

  const agentWorkload = useMemo(() => {
    return agents.map((agent) => {
      const active = tickets.filter(
        (t) =>
          t.assigneeId === agent.id &&
          t.status !== 'resolved' &&
          t.status !== 'closed'
      ).length;
      const resolved = tickets.filter(
        (t) =>
          t.assigneeId === agent.id &&
          (t.status === 'resolved' || t.status === 'closed')
      ).length;
      return { agent, active, resolved };
    });
  }, [agents, tickets]);

  const unpaidTripsCount = useMemo(
    () => trips.filter((tr) => tr.status === 'Unpaid').length,
    [trips]
  );
  const activeNoticesCount = useMemo(
    () => notices.filter((nt) => nt.reviewDecision !== 'Dismissed').length,
    [notices]
  );

  const maxQueueCount = Math.max(
    1,
    ...Object.values(metrics.activeByQueue)
  );

  return (
    <div className="flex-1 overflow-y-auto bg-obsidian-950">
      {/* Top 4-Column Operational KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-obsidian-700 bg-obsidian-900">
        <button
          type="button"
          onClick={() => onSelectQueue('all')}
          className="text-left px-6 py-5 border-r border-b lg:border-b-0 border-obsidian-700 hover:bg-obsidian-850 transition-colors"
        >
          <div className="text-xs font-medium text-zinc-400">Active Cases</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-gold-300">
            {metrics.activeCount}
          </div>
          <div className="mt-1 text-xs text-zinc-400 truncate">
            {metrics.activeByQueue.toll_dispute +
              metrics.activeByQueue.violation_appeal}{' '}
            customer ·{' '}
            {metrics.activeByQueue.field_incident +
              metrics.activeByQueue.lane_anomaly}{' '}
            operational
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectQueue('sla_risk')}
          className="text-left px-6 py-5 lg:border-r border-b lg:border-b-0 border-obsidian-700 hover:bg-obsidian-850 transition-colors"
        >
          <div className="text-xs font-medium text-zinc-400">
            SLA At Risk / Overdue
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              metrics.slaRiskCount > 0 ? 'text-red-400' : 'text-emerald-400'
            }`}
          >
            {metrics.slaRiskCount}
          </div>
          <div className="mt-1 text-xs text-zinc-400">
            {metrics.unassignedCount} unassigned in triage
          </div>
        </button>

        <div className="px-6 py-5 border-r border-obsidian-700">
          <div className="text-xs font-medium text-zinc-400">
            Pending Wallet Credits
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              metrics.pendingAdjustments.length > 0
                ? 'text-gold-400'
                : 'text-zinc-100'
            }`}
          >
            {formatPhpFromCentavos(metrics.pendingAdjCentavos)}
          </div>
          <div className="mt-1 text-xs text-zinc-400">
            {metrics.pendingAdjustments.length} awaiting supervisor approval
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenAdapter}
          className="text-left px-6 py-5 hover:bg-obsidian-850 transition-colors"
        >
          <div className="text-xs font-medium text-zinc-400">
            Dynamics 365 Adapter
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              metrics.pendingSyncCount > 0
                ? 'text-gold-400'
                : 'text-emerald-400'
            }`}
          >
            {metrics.pendingSyncCount > 0
              ? `${metrics.pendingSyncCount} Pending`
              : 'All Synced'}
          </div>
          <div className="mt-1 text-xs text-zinc-400">
            External case sync &amp; outbox
          </div>
        </button>
      </div>

      {/* Main 2-Column Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Column: Attention Queue + Pending Adjustments */}
        <div className="lg:col-span-7 lg:border-r border-obsidian-700 divide-y divide-obsidian-700">
          {/* Priority Attention Queue */}
          <section className="p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Priority Attention Queue
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Active cases ordered by nearest SLA deadline
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectQueue('all')}
                className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>All cases</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {attentionCases.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-400">
                All cases are resolved or closed.
              </p>
            ) : (
              <div className="divide-y divide-obsidian-800 border-t border-obsidian-800">
                {attentionCases.map(({ ticket, sla }) => {
                  const motorist = ticket.motoristId
                    ? motoristById.get(ticket.motoristId)
                    : undefined;
                  const linkedRef =
                    ticket.linkedTripId ??
                    ticket.linkedNoticeId ??
                    ticket.linkedIncidentId ??
                    ticket.linkedLaneId;

                  return (
                    <button
                      key={ticket.id}
                      type="button"
                      onClick={() => onOpenTicket(ticket.id)}
                      className="w-full py-3 text-left flex items-start justify-between gap-4 hover:bg-obsidian-900 -mx-2 px-2 rounded-md transition-colors group"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs">
                          <span className="font-mono font-medium text-gold-300">
                            {ticket.id}
                          </span>
                          <span aria-hidden="true" className="text-zinc-600">
                            ·
                          </span>
                          <span className={getPriorityTextClass(ticket.priority)}>
                            {PRIORITY_LABELS[ticket.priority]}
                          </span>
                          <span aria-hidden="true" className="text-zinc-600">
                            ·
                          </span>
                          <span className={getStatusTextClass(ticket.status)}>
                            {STATUS_LABELS[ticket.status]}
                          </span>
                          <span aria-hidden="true" className="text-zinc-600">
                            ·
                          </span>
                          <span
                            className={`font-medium ${getSourceAppTextClass(
                              ticket.sourceApp
                            )}`}
                          >
                            {SOURCE_APP_LABELS[ticket.sourceApp]}
                          </span>
                          {!ticket.assigneeId && (
                            <>
                              <span aria-hidden="true" className="text-zinc-600">
                                ·
                              </span>
                              <span className="text-gold-400 font-medium">
                                Unassigned
                              </span>
                            </>
                          )}
                        </div>
                        <div className="mt-1 text-sm font-medium text-zinc-100 group-hover:text-gold-300 truncate">
                          {ticket.subject}
                        </div>
                        <div className="mt-0.5 text-xs text-zinc-400 truncate">
                          {motorist?.name ??
                            (ticket.linkedLaneId
                              ? `Lane ${ticket.linkedLaneId}`
                              : 'Operational System')}
                          {motorist?.vehicles[0]?.plateNumber
                            ? ` · ${motorist.vehicles[0].plateNumber}`
                            : ''}
                          {linkedRef && motorist ? ` · ${linkedRef}` : ''}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono text-xs tabular-nums whitespace-nowrap ${sla.textClass}`}
                        >
                          {sla.label}
                        </div>
                        <div className="mt-0.5 text-[11px] text-zinc-500">
                          {QUEUE_TYPE_LABELS[ticket.queueType]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Pending Monetary Adjustments */}
          <section className="p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Pending Monetary Adjustments
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Simulated test wallet credits requiring supervisor approval
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-zinc-400">
                {metrics.pendingAdjustments.length} open
              </span>
            </div>

            {metrics.pendingAdjustments.length === 0 ? (
              <p className="text-xs text-zinc-400 py-3">
                No monetary adjustments waiting for approval.
              </p>
            ) : (
              <ul className="space-y-3">
                {metrics.pendingAdjustments.map(({ adj, ticket }) => {
                  const motorist = ticket.motoristId
                    ? motoristById.get(ticket.motoristId)
                    : undefined;
                  return (
                    <li
                      key={adj.id}
                      className="p-4 rounded-lg border border-obsidian-700 bg-obsidian-900 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => onOpenTicket(ticket.id)}
                            className="font-mono font-semibold text-gold-400 hover:underline"
                          >
                            {ticket.id}
                          </button>
                          <span aria-hidden="true" className="text-zinc-600">
                            ·
                          </span>
                          <span className="font-mono text-zinc-400">
                            {adj.targetId}
                          </span>
                          <span aria-hidden="true" className="text-zinc-600">
                            ·
                          </span>
                          <span className="text-zinc-200 font-medium">
                            {motorist?.name ?? 'Motorist'}
                          </span>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-gold-300">
                          {formatPhpFromCentavos(adj.amountCentavos)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300">{adj.reason}</p>
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-zinc-400">
                          Requested by {adj.requestedBy} ·{' '}
                          {formatManilaTime(adj.requestedAtUtc)}
                        </span>
                        {activeAgent.canApproveAdjustments ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onDecideAdjustment(
                                  ticket.id,
                                  adj.id,
                                  'approved',
                                  'Approved from CRM dashboard review.'
                                )
                              }
                              className="px-3 py-1.5 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve &amp; Credit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onDecideAdjustment(
                                  ticket.id,
                                  adj.id,
                                  'rejected',
                                  'Declined after tariff verification.'
                                )
                              }
                              className="px-2.5 py-1.5 text-xs font-medium text-red-400 bg-obsidian-850 border border-red-500/35 hover:bg-red-500/10 rounded-md"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-gold-400">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Supervisor role required</span>
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right Column: Source App Intake, Queue Mix, Team Load & Recent Activity */}
        <div className="lg:col-span-5 divide-y divide-obsidian-700">
          {/* Tickets & Incidents by Source App */}
          <section className="p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Tickets &amp; Incidents by Source App
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Organized across connected WestPass.AI apps
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenIntake}
                className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>App Intake</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <ul className="divide-y divide-obsidian-800 text-xs">
              {metrics.bySourceApp.map(({ sourceApp, active, total }) => (
                <li key={sourceApp}>
                  <button
                    type="button"
                    onClick={() => onSelectSourceApp(sourceApp)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 hover:bg-obsidian-900 -mx-2 px-2 rounded-md transition-colors group"
                  >
                    <span
                      className={`font-medium group-hover:text-gold-300 ${getSourceAppTextClass(
                        sourceApp
                      )}`}
                    >
                      {SOURCE_APP_LABELS[sourceApp]}
                    </span>
                    <span className="font-mono tabular-nums text-right shrink-0">
                      <span className="font-semibold text-zinc-100">
                        {active} active
                      </span>
                      <span className="text-zinc-600 mx-1.5">/</span>
                      <span className="text-zinc-400">{total} total</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {/* Downstream: LTO Main Office Endorsement Summary */}
            <div className="pt-3 border-t border-obsidian-800 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="font-medium text-zinc-100">
                  LTO Main Office (East Ave., QC)
                </p>
                <p className="text-zinc-400 font-mono tabular-nums mt-0.5">
                  {
                    ltoTransmittals.filter((item) => item.status === 'queued')
                      .length
                  }{' '}
                  queued
                  <span className="text-zinc-600 mx-1.5">·</span>
                  {
                    ltoTransmittals.filter(
                      (item) =>
                        item.status === 'submitted' ||
                        item.status === 'acknowledged'
                    ).length
                  }{' '}
                  sent
                  <span className="text-zinc-600 mx-1.5">·</span>
                  {ltoTransmittals.length} total
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenLto}
                className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>LTO Transmittal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>

          {/* Active Queue Distribution */}
          <section className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">
                Active Queue Distribution
              </h2>
              <button
                type="button"
                onClick={onOpenRecords}
                className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1"
              >
                <span>Trips &amp; Notices</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {QUEUE_LIST.map((q) => {
                const count = metrics.activeByQueue[q];
                const widthPct = Math.round((count / maxQueueCount) * 100);
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onSelectQueue(q)}
                    className="w-full text-left group space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200 group-hover:text-gold-300">
                        {QUEUE_TYPE_LABELS[q]}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-400">
                        {count} active
                      </span>
                    </div>
                    <div className="h-2 w-full bg-obsidian-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gold-500 rounded-full transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-obsidian-800 flex items-center justify-between text-xs text-zinc-400">
              <span>
                Upstream context: {unpaidTripsCount} unpaid trip ·{' '}
                {activeNoticesCount} confirmed test notices
              </span>
              {metrics.pendingSyncCount > 0 && (
                <button
                  type="button"
                  onClick={() => onRetryDynamicsSync()}
                  className="text-gold-400 hover:text-gold-300 font-medium inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry D365</span>
                </button>
              )}
            </div>
          </section>

          {/* Team Workload */}
          <section className="p-6 space-y-3">
            <h2 className="text-sm font-semibold text-zinc-100">
              Team Workload
            </h2>
            <ul className="divide-y divide-obsidian-800 text-xs">
              {agentWorkload.map(({ agent, active, resolved }) => (
                <li
                  key={agent.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AgentAvatar
                      name={agent.name}
                      avatarUrl={agent.avatarUrl}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-100 truncate">
                        {agent.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {agent.role}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-right shrink-0">
                    <span className="font-semibold text-gold-400">
                      {active} active
                    </span>
                    <span className="text-zinc-600 mx-1.5">/</span>
                    <span className="text-zinc-400">{resolved} done</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Recent Audit Activity */}
          <section className="p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">
                Recent Audit Activity
              </h2>
              <button
                type="button"
                onClick={onOpenAdapter}
                className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1"
              >
                <span>Full log</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <ul className="space-y-3 text-xs">
              {auditLog.slice(0, 5).map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-zinc-200">
                      <span className="font-medium">{entry.actor}</span>{' '}
                      <span className="font-mono text-[11px] text-zinc-400">
                        {entry.action}
                      </span>{' '}
                      {entry.entityId.startsWith('WP-CASE-') ? (
                        <button
                          type="button"
                          onClick={() => onOpenTicket(entry.entityId)}
                          className="font-mono font-medium text-gold-400 hover:underline"
                        >
                          {entry.entityId}
                        </button>
                      ) : (
                        <span className="font-mono text-zinc-300">
                          {entry.entityId}
                        </span>
                      )}
                    </div>
                    <div className="text-zinc-400 truncate mt-0.5">
                      {entry.reason}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500 whitespace-nowrap shrink-0">
                    {formatManilaTime(entry.timestampUtc)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
