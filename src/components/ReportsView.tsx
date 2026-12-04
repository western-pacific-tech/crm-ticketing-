import { Download, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Agent,
  CaseQueueType,
  CaseStatus,
  Motorist,
  ResolutionCode,
  SourceApp,
  Ticket,
} from '../types/crm';
import {
  evaluateSla,
  formatPhpFromCentavos,
  QUEUE_TYPE_LABELS,
  RESOLUTION_CODE_LABELS,
  SOURCE_APP_LABELS,
  STATUS_LABELS,
} from '../utils/formatters';
import { AgentAvatar } from './AgentAvatar';

interface ReportsViewProps {
  tickets: Ticket[];
  motorists: Motorist[];
  agents: Agent[];
  onExportCsv: () => void;
  onExportJson: () => void;
  onResetDemoData: () => void;
}

const STATUSES: CaseStatus[] = [
  'open',
  'in_progress',
  'waiting_customer',
  'resolved',
  'closed',
];

const QUEUES: CaseQueueType[] = [
  'toll_dispute',
  'violation_appeal',
  'field_incident',
  'lane_anomaly',
  'general_support',
];

const SOURCE_APPS: SourceApp[] = [
  'customer_mobile',
  'command_center',
  'field_officer_app',
  'toll_lane_simulator',
  'crm_direct',
];

export function ReportsView({
  tickets,
  motorists,
  agents,
  onExportCsv,
  onExportJson,
  onResetDemoData,
}: ReportsViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const metrics = useMemo(() => {
    const total = tickets.length;
    const resolved = tickets.filter(
      (t) => t.status === 'resolved' || t.status === 'closed'
    );
    const active = tickets.filter(
      (t) => t.status !== 'resolved' && t.status !== 'closed'
    );
    const slaCompliantCount = tickets.filter((t) => {
      const ev = evaluateSla(t);
      return ev.state === 'met' || ev.state === 'on_track';
    }).length;

    const allAdjustments = tickets.flatMap((t) => t.adjustments);
    const approvedCentavos = allAdjustments
      .filter((a) => a.status === 'approved')
      .reduce((sum, a) => sum + a.amountCentavos, 0);
    const pendingCentavos = allAdjustments
      .filter((a) => a.status === 'pending_approval')
      .reduce((sum, a) => sum + a.amountCentavos, 0);

    return {
      total,
      activeCount: active.length,
      resolvedCount: resolved.length,
      slaCompliancePct:
        total > 0 ? Math.round((slaCompliantCount / total) * 100) : 100,
      approvedCentavos,
      pendingCentavos,
    };
  }, [tickets]);

  const byQueue = useMemo(
    () =>
      QUEUES.map((q) => ({
        key: q,
        label: QUEUE_TYPE_LABELS[q],
        count: tickets.filter((t) => t.queueType === q).length,
      })),
    [tickets]
  );

  const bySourceApp = useMemo(
    () =>
      SOURCE_APPS.map((src) => ({
        key: src,
        label: SOURCE_APP_LABELS[src],
        count: tickets.filter((t) => t.sourceApp === src).length,
      })),
    [tickets]
  );

  const byStatus = useMemo(
    () =>
      STATUSES.map((s) => ({
        key: s,
        label: STATUS_LABELS[s],
        count: tickets.filter((t) => t.status === s).length,
      })),
    [tickets]
  );

  const byResolution = useMemo(() => {
    const counts = new Map<ResolutionCode, number>();
    for (const t of tickets) {
      if (t.resolutionCode) {
        counts.set(t.resolutionCode, (counts.get(t.resolutionCode) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [tickets]);

  const agentWorkload = useMemo(
    () =>
      agents.map((agent) => {
        const assigned = tickets.filter((t) => t.assigneeId === agent.id);
        const active = assigned.filter(
          (t) => t.status !== 'resolved' && t.status !== 'closed'
        ).length;
        const resolved = assigned.filter(
          (t) => t.status === 'resolved' || t.status === 'closed'
        ).length;
        return { agent, total: assigned.length, active, resolved };
      }),
    [agents, tickets]
  );

  const maxCount = Math.max(1, tickets.length);

  return (
    <div className="flex-1 overflow-y-auto bg-obsidian-950">
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-obsidian-700 bg-obsidian-900">
        <div className="px-6 py-5 border-r border-b lg:border-b-0 border-obsidian-700">
          <div className="text-xs font-medium text-zinc-400">Total Cases</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-100">
            {metrics.total}
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">
            {metrics.activeCount} active · {metrics.resolvedCount} closed/resolved
          </div>
        </div>

        <div className="px-6 py-5 lg:border-r border-b lg:border-b-0 border-obsidian-700">
          <div className="text-xs font-medium text-zinc-400">
            SLA Compliance
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              metrics.slaCompliancePct >= 85
                ? 'text-emerald-400'
                : metrics.slaCompliancePct >= 70
                ? 'text-amber-400'
                : 'text-red-400'
            }`}
          >
            {metrics.slaCompliancePct}%
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">
            On track or resolved within target
          </div>
        </div>

        <div className="px-6 py-5 border-r border-obsidian-700">
          <div className="text-xs font-medium text-zinc-400">
            Approved Credits (Simulated)
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
            {formatPhpFromCentavos(metrics.approvedCentavos)}
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">
            Posted to motorist test wallets
          </div>
        </div>

        <div className="px-6 py-5">
          <div className="text-xs font-medium text-zinc-400">
            Pending Approval (Simulated)
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-gold-300">
            {formatPhpFromCentavos(metrics.pendingCentavos)}
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">
            Awaiting supervisor review
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 border-b border-obsidian-700">
        <section className="p-6 border-b lg:border-b-0 lg:border-r border-obsidian-700 space-y-7">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Volume by Case Queue
            </h2>
            <div className="mt-4 space-y-3">
              {byQueue.map((row) => {
                const pct = Math.round((row.count / maxCount) * 100);
                return (
                  <div key={row.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200">
                        {row.label}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-400">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-obsidian-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gold-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-6 border-t border-obsidian-800">
            <h2 className="text-sm font-semibold text-zinc-100">
              Volume by Source App
            </h2>
            <div className="mt-4 space-y-3">
              {bySourceApp.map((row) => {
                const pct = Math.round((row.count / maxCount) * 100);
                return (
                  <div key={row.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200">
                        {row.label}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-400">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-obsidian-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gold-300/80 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-6 border-t border-obsidian-800">
            <h2 className="text-sm font-semibold text-zinc-100">
              Workflow State Breakdown
            </h2>
            <div className="mt-4 space-y-3">
              {byStatus.map((row) => {
                const pct = Math.round((row.count / maxCount) * 100);
                return (
                  <div key={row.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200">
                        {row.label}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-400">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-obsidian-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          row.key === 'resolved'
                            ? 'bg-emerald-500'
                            : row.key === 'waiting_customer'
                            ? 'bg-amber-400'
                            : row.key === 'open'
                            ? 'bg-gold-500'
                            : 'bg-zinc-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="p-6 space-y-7">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Resolution Codes Recorded
            </h2>
            {byResolution.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-400">
                No cases resolved with a resolution code yet.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-obsidian-800 text-xs">
                {byResolution.map(([code, count]) => (
                  <li
                    key={code}
                    className="py-2 flex items-center justify-between"
                  >
                    <span className="font-medium text-zinc-200">
                      {RESOLUTION_CODE_LABELS[code]}
                    </span>
                    <span className="font-mono tabular-nums text-gold-300">
                      {count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-6 border-t border-obsidian-800">
            <h2 className="text-sm font-semibold text-zinc-100">
              CRM Team Workload
            </h2>
            <table className="mt-3 w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-obsidian-700 text-zinc-400">
                  <th className="py-2 font-medium">Agent</th>
                  <th className="py-2 text-right font-medium">Active</th>
                  <th className="py-2 text-right font-medium">Resolved</th>
                  <th className="py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-obsidian-800">
                {agentWorkload.map((row) => (
                  <tr key={row.agent.id}>
                    <td className="py-2.5">
                      <div className="flex items-center gap-2.5">
                        <AgentAvatar
                          name={row.agent.name}
                          avatarUrl={row.agent.avatarUrl}
                          size="xs"
                        />
                        <div>
                          <div className="font-medium text-zinc-100">
                            {row.agent.name}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {row.agent.role}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-gold-400 font-medium">
                      {row.active}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-emerald-400">
                      {row.resolved}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-zinc-100 font-medium">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Resettable Synthetic Data Pack Utility (PDF Section 2 & 6) */}
      <section className="p-6 flex flex-wrap items-center justify-between gap-4 bg-obsidian-900">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Synthetic Data Pack &amp; Exports
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            {tickets.length} CRM cases and {motorists.length} test motorist accounts stored locally. Reset restores all QA scenarios cleanly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportCsv}
            className="px-3.5 py-2 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 hover:bg-obsidian-800 hover:border-gold-500/40 hover:text-gold-300 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Cases CSV</span>
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="px-3.5 py-2 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 hover:bg-obsidian-800 hover:border-gold-500/40 hover:text-gold-300 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON Pack</span>
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  setConfirmReset(false);
                }}
                className="px-3.5 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-lg whitespace-nowrap transition-colors"
              >
                Confirm Reset Pack
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 text-xs font-medium text-zinc-300 bg-obsidian-850 border border-obsidian-700 hover:bg-obsidian-800 rounded-lg"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3.5 py-2 text-xs font-medium text-red-400 bg-obsidian-950 border border-red-500/35 hover:bg-red-500/10 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Synthetic Pack</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
