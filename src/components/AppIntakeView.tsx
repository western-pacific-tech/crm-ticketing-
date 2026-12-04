import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Radio,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { UpstreamScenarioId } from '../hooks/useCrmStore';
import { SourceApp, Ticket } from '../types/crm';
import {
  formatManilaTime,
  getPriorityTextClass,
  getSourceAppTextClass,
  getStatusTextClass,
  PRIORITY_LABELS,
  QUEUE_TYPE_LABELS,
  SOURCE_APP_LABELS,
  STATUS_LABELS,
} from '../utils/formatters';

interface AppIntakeViewProps {
  tickets: Ticket[];
  onIngestScenario: (scenario: UpstreamScenarioId) => {
    ticketId: string;
    summary: string;
  };
  onOpenTicket: (ticketId: string) => void;
  onFilterQueueBySource: (sourceApp: SourceApp) => void;
}

interface UpstreamAppSpec {
  sourceApp: SourceApp;
  scenario: UpstreamScenarioId;
  name: string;
  endpoint: string;
  targetQueues: string;
  defaultSla: string;
  boundaryRule: string;
  summary: string;
  actionLabel: string;
  icon: typeof Smartphone;
}

const UPSTREAM_APPS: UpstreamAppSpec[] = [
  {
    sourceApp: 'customer_mobile',
    scenario: 'customer_dispute',
    name: 'Customer Mobile App',
    endpoint: 'POST /v1/me/tickets',
    targetQueues: 'Toll Disputes · Violation Appeals · General Support',
    defaultSla: '8h–24h',
    boundaryRule:
      'Motorists only view public replies & approved credits; internal CRM notes stay hidden.',
    summary:
      'Captures motorist toll disputes, violation notice appeals, and test wallet inquiries linked to specific trips or notices.',
    actionLabel: 'Ingest Mobile Dispute',
    icon: Smartphone,
  },
  {
    sourceApp: 'command_center',
    scenario: 'command_dispatch',
    name: 'Command Center',
    endpoint: 'POST /v1/incidents',
    targetQueues: 'Field Incidents · Violation Appeals',
    defaultSla: '2h–8h',
    boundaryRule:
      'Operational dispatch cases stay strictly decoupled from toll billing and notice validity.',
    summary:
      'Organizes operator-dispatched roadside incidents, patrol unit assignments, and confirmed review escalations.',
    actionLabel: 'Ingest Dispatch Incident',
    icon: Radio,
  },
  {
    sourceApp: 'field_officer_app',
    scenario: 'officer_sync',
    name: 'Field Officer Mobile App',
    endpoint: 'POST /v1/assignments/{id}/updates',
    targetQueues: 'Field Incidents',
    defaultSla: '8h–24h',
    boundaryRule:
      'Offline assignment updates replay in order and attach field photos without altering wallet ledgers.',
    summary:
      'Receives replayed offline field updates, roadside evidence bundles, and motorist follow-up handoffs from patrol officers.',
    actionLabel: 'Ingest Officer Sync',
    icon: ShieldCheck,
  },
  {
    sourceApp: 'toll_lane_simulator',
    scenario: 'lane_outage',
    name: 'Toll Lane Simulator',
    endpoint: 'POST /v1/lane-observations/batch',
    targetQueues: 'Lane Anomalies',
    defaultSla: '2h–8h',
    boundaryRule:
      'Hardware anomalies route to engineering/ops without requiring a motorist account or billing debit.',
    summary:
      'Ingests offline SQLite replay bursts, OCR confidence drops, RFID reader faults, and lane heartbeat warnings.',
    actionLabel: 'Ingest Lane Anomaly',
    icon: Cpu,
  },
];

export function AppIntakeView({
  tickets,
  onIngestScenario,
  onOpenTicket,
  onFilterQueueBySource,
}: AppIntakeViewProps) {
  const [lastIngested, setLastIngested] = useState<{
    ticketId: string;
    summary: string;
  } | null>(null);

  const statsBySource = useMemo(() => {
    const map = new Map<SourceApp, { total: number; active: number }>();
    const sources: SourceApp[] = [
      'customer_mobile',
      'command_center',
      'field_officer_app',
      'toll_lane_simulator',
      'crm_direct',
    ];
    for (const s of sources) {
      const matching = tickets.filter((t) => t.sourceApp === s);
      const active = matching.filter(
        (t) => t.status !== 'resolved' && t.status !== 'closed'
      ).length;
      map.set(s, { total: matching.length, active });
    }
    return map;
  }, [tickets]);

  const recentUpstreamTickets = useMemo(() => {
    return [...tickets]
      .filter((t) => t.sourceApp !== 'crm_direct')
      .sort(
        (a, b) =>
          new Date(b.createdAtUtc).getTime() - new Date(a.createdAtUtc).getTime()
      )
      .slice(0, 8);
  }, [tickets]);

  const handleIngest = (scenario: UpstreamScenarioId) => {
    const result = onIngestScenario(scenario);
    setLastIngested(result);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-obsidian-950">
      {/* Top 4-Column Upstream App Volume Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-obsidian-700 bg-obsidian-900">
        {UPSTREAM_APPS.map((app, index) => {
          const stat = statsBySource.get(app.sourceApp) ?? {
            total: 0,
            active: 0,
          };
          return (
            <button
              key={app.sourceApp}
              type="button"
              onClick={() => onFilterQueueBySource(app.sourceApp)}
              className={`text-left px-6 py-4 hover:bg-obsidian-850 transition-colors ${
                index < 3 ? 'lg:border-r border-obsidian-700' : ''
              } ${index % 2 === 0 ? 'border-r lg:border-r' : ''} ${
                index < 2 ? 'border-b lg:border-b-0' : ''
              } border-obsidian-700`}
            >
              <div className="text-xs font-medium text-zinc-400">
                {app.name}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums text-gold-300">
                  {stat.active}
                </span>
                <span className="text-xs text-zinc-400">
                  active · {stat.total} total
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Ingestion Feedback Banner */}
      {lastIngested && (
        <div className="px-6 py-3 bg-emerald-950/50 border-b border-emerald-500/35 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{lastIngested.summary}</span>
          </div>
          <button
            type="button"
            onClick={() => onOpenTicket(lastIngested.ticketId)}
            className="font-mono font-semibold text-gold-300 hover:text-gold-200 inline-flex items-center gap-1 underline underline-offset-2 whitespace-nowrap shrink-0"
          >
            <span>Open {lastIngested.ticketId}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Section Header */}
      <div className="px-6 py-5 border-b border-obsidian-700 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-semibold text-zinc-100">
            Cross-App Ticket &amp; Incident Intake
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5 max-w-2xl">
            Central organization hub for tickets, operational incidents, and lane anomalies originating from all four connected WestPass.AI platform applications.
          </p>
        </div>
        <div className="text-xs font-mono text-gold-400 whitespace-nowrap">
          4 connected upstream apps · Idempotent API contracts
        </div>
      </div>

      {/* Hairline-Divided 2x2 Upstream App Connectors Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 border-b border-obsidian-700">
        {UPSTREAM_APPS.map((app, index) => {
          const Icon = app.icon;
          const stat = statsBySource.get(app.sourceApp) ?? {
            total: 0,
            active: 0,
          };
          const isLeft = index % 2 === 0;
          const isTop = index < 2;

          return (
            <section
              key={app.sourceApp}
              className={`p-6 flex flex-col justify-between gap-4 bg-obsidian-950 ${
                isLeft ? 'lg:border-r border-obsidian-700' : ''
              } ${isTop ? 'border-b border-obsidian-700' : 'border-b lg:border-b-0 border-obsidian-700'}`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-gold-400 shrink-0" />
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-zinc-100">
                        {app.name}
                      </h2>
                      <div className="font-mono text-[11px] text-zinc-400 truncate">
                        {app.endpoint}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onFilterQueueBySource(app.sourceApp)}
                    className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <span>View {stat.total} cases</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed">
                  {app.summary}
                </p>

                <dl className="pt-1 space-y-1 text-xs">
                  <div className="flex justify-between gap-4">
                    <dt className="text-zinc-400 shrink-0">Routed Queues</dt>
                    <dd className="text-zinc-200 font-medium text-right">
                      {app.targetQueues}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-zinc-400 shrink-0">Target SLA</dt>
                    <dd className="font-mono tabular-nums text-gold-300">
                      {app.defaultSla}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-zinc-400 shrink-0">Boundary</dt>
                    <dd className="text-zinc-400 text-right">
                      {app.boundaryRule}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="pt-3 border-t border-obsidian-800 flex items-center justify-between gap-3">
                <span className="font-mono text-xs tabular-nums text-zinc-400">
                  {stat.active} active in queue
                </span>
                <button
                  type="button"
                  onClick={() => handleIngest(app.scenario)}
                  className="px-3.5 py-2 text-xs font-medium text-gold-300 bg-obsidian-900 border border-gold-500/35 hover:bg-gold-500 hover:text-obsidian-950 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>{app.actionLabel}</span>
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {/* Recently Ingested Cross-App Tickets & Incidents */}
      <section className="p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Recent Cross-App Intake Stream
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Latest tickets, field incidents, and lane anomalies organized into CRM queues
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-zinc-400">
            {recentUpstreamTickets.length} latest records
          </span>
        </div>

        <div className="overflow-x-auto border-t border-obsidian-700">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-obsidian-700 text-xs font-medium text-zinc-400">
                <th className="py-2.5 pr-3 whitespace-nowrap">Case ID</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Source App</th>
                <th className="py-2.5 px-3">Subject &amp; Linked Ref</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Organized Queue</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Priority / Status</th>
                <th className="py-2.5 pl-3 text-right whitespace-nowrap">
                  Ingested (PHT)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-800 text-xs">
              {recentUpstreamTickets.map((ticket) => {
                const ref =
                  ticket.linkedIncidentId ??
                  ticket.linkedNoticeId ??
                  ticket.linkedTripId ??
                  ticket.linkedLaneId;

                return (
                  <tr
                    key={ticket.id}
                    onClick={() => onOpenTicket(ticket.id)}
                    className="hover:bg-obsidian-900 cursor-pointer group"
                  >
                    <td className="py-3 pr-3 font-mono font-medium text-gold-400 whitespace-nowrap">
                      {ticket.id}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div
                        className={`font-medium ${getSourceAppTextClass(
                          ticket.sourceApp
                        )}`}
                      >
                        {SOURCE_APP_LABELS[ticket.sourceApp]}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {ticket.sourceEndpoint}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-md">
                      <div className="font-medium text-zinc-100 group-hover:text-gold-300 truncate">
                        {ticket.subject}
                      </div>
                      {ref && (
                        <div className="font-mono text-[11px] text-zinc-400 mt-0.5">
                          Ref: {ref}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-zinc-300 whitespace-nowrap">
                      {QUEUE_TYPE_LABELS[ticket.queueType]}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={getPriorityTextClass(ticket.priority)}>
                        {PRIORITY_LABELS[ticket.priority]}
                      </span>
                      <span className="text-zinc-600 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className={getStatusTextClass(ticket.status)}>
                        {STATUS_LABELS[ticket.status]}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right font-mono tabular-nums text-zinc-400 whitespace-nowrap">
                      {formatManilaTime(ticket.createdAtUtc)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
