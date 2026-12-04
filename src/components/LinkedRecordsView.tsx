import { ArrowUpRight, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CaseQueueType,
  DispatchIncidentRecord,
  Motorist,
  SourceApp,
  Ticket,
  TripRecord,
  ViolationNoticeRecord,
} from '../types/crm';
import { formatManilaTime, formatPhpFromCentavos } from '../utils/formatters';

interface LinkedRecordsViewProps {
  trips: TripRecord[];
  notices: ViolationNoticeRecord[];
  incidents: DispatchIncidentRecord[];
  motorists: Motorist[];
  tickets: Ticket[];
  onOpenTicket: (ticketId: string) => void;
  onCreateLinkedCase: (defaults: {
    sourceApp?: SourceApp;
    motoristId?: string | null;
    queueType: CaseQueueType;
    linkedTripId?: string | null;
    linkedNoticeId?: string | null;
    linkedIncidentId?: string | null;
    subject: string;
  }) => void;
}

export function LinkedRecordsView({
  trips,
  notices,
  incidents,
  motorists,
  tickets,
  onOpenTicket,
  onCreateLinkedCase,
}: LinkedRecordsViewProps) {
  const [tab, setTab] = useState<'trips' | 'notices' | 'incidents'>('trips');

  const motoristById = useMemo(
    () => new Map(motorists.map((m) => [m.id, m])),
    [motorists]
  );

  return (
    <div className="flex flex-1 flex-col min-h-0 bg-obsidian-950 overflow-hidden">
      {/* Header bar with functional segmented switch */}
      <div className="px-6 py-4 border-b border-obsidian-700 bg-obsidian-900 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-base font-semibold text-zinc-100">
            Permitted Operations Context
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Read-only upstream trips, simulated violation notices, and dispatch incidents linked into CRM cases.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Operations record types"
          className="flex items-center gap-0.5 p-0.5 bg-obsidian-950 border border-obsidian-700 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'trips'}
            onClick={() => setTab('trips')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'trips'
                ? 'bg-obsidian-800 text-gold-300'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Simulated Trips ({trips.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'notices'}
            onClick={() => setTab('notices')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'notices'
                ? 'bg-obsidian-800 text-gold-300'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Test Notices ({notices.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'incidents'}
            onClick={() => setTab('incidents')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'incidents'
                ? 'bg-obsidian-800 text-gold-300'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Dispatch Incidents ({incidents.length})
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {tab === 'trips' && (
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead className="sticky top-0 bg-obsidian-900 border-b border-obsidian-700">
              <tr className="text-xs font-medium text-zinc-400">
                <th className="pl-6 pr-3 py-2.5">Trip ID</th>
                <th className="px-3 py-2.5">Route &amp; Corridor</th>
                <th className="px-3 py-2.5">Motorist &amp; Plate</th>
                <th className="px-3 py-2.5">Tariff &amp; Class</th>
                <th className="px-3 py-2.5 text-right">Simulated Charge</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="pl-3 pr-6 py-2.5 text-right">CRM Case</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-800 text-sm">
              {trips.map((tr) => {
                const motorist = motoristById.get(tr.motoristId);
                const linkedCase = tickets.find(
                  (t) => t.linkedTripId === tr.id
                );

                return (
                  <tr key={tr.id} className="hover:bg-obsidian-900 transition-colors">
                    <td className="pl-6 pr-3 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-zinc-100">
                        {tr.id}
                      </div>
                      <div className="font-mono text-[11px] text-amber-400">
                        Simulated Charge
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <div className="font-medium text-zinc-100">
                        {tr.corridor}: {tr.entryPlaza} → {tr.exitPlaza}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-zinc-500">
                        Exit: {formatManilaTime(tr.exitAtUtc)} · {tr.debitRef}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <div className="font-medium text-zinc-200">
                        {motorist?.name ?? 'Unknown'}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {tr.plateNumber} · {tr.rfidTag}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <div className="text-zinc-200">Class {tr.tollClass}</div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {tr.tariffVersion}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums text-gold-300 whitespace-nowrap">
                      {formatPhpFromCentavos(tr.amountCentavos)}
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          tr.status === 'Unpaid'
                            ? 'text-red-400 font-medium'
                            : tr.status === 'Adjusted'
                            ? 'text-emerald-400 font-medium'
                            : 'text-zinc-300 font-medium'
                        }
                      >
                        {tr.status}
                      </span>
                    </td>
                    <td className="pl-3 pr-6 py-3 text-right whitespace-nowrap">
                      {linkedCase ? (
                        <button
                          type="button"
                          onClick={() => onOpenTicket(linkedCase.id)}
                          className="text-xs font-mono font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1"
                        >
                          <span>{linkedCase.id}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onCreateLinkedCase({
                              motoristId: tr.motoristId,
                              queueType: 'toll_dispute',
                              linkedTripId: tr.id,
                              subject: `Toll dispute on ${tr.id} (${tr.corridor} ${tr.entryPlaza}–${tr.exitPlaza})`,
                            })
                          }
                          className="text-xs font-medium text-zinc-300 hover:text-gold-300 inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Open Dispute</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {tab === 'notices' && (
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead className="sticky top-0 bg-obsidian-900 border-b border-obsidian-700">
              <tr className="text-xs font-medium text-zinc-400">
                <th className="pl-6 pr-3 py-2.5">Test Notice</th>
                <th className="px-3 py-2.5">Observation → Review Trace</th>
                <th className="px-3 py-2.5">Plate / Confidence</th>
                <th className="px-3 py-2.5">Review Decision</th>
                <th className="px-3 py-2.5 text-right">Simulated Penalty</th>
                <th className="pl-3 pr-6 py-2.5 text-right">CRM Appeal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-800 text-sm">
              {notices.map((nt) => {
                const motorist = motoristById.get(nt.motoristId);
                const linkedCase = tickets.find(
                  (t) => t.linkedNoticeId === nt.id
                );

                return (
                  <tr key={nt.id} className="hover:bg-obsidian-900 transition-colors">
                    <td className="pl-6 pr-3 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-zinc-100">
                        {nt.id}
                      </div>
                      <div className="font-mono text-[11px] text-amber-400">
                        Simulated Test Notice
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs max-w-md">
                      <div className="font-medium text-zinc-100">
                        {nt.corridor} · {nt.plaza} ({nt.laneId})
                      </div>
                      <div className="text-zinc-300 mt-0.5">{nt.reason}</div>
                      <div className="font-mono text-[11px] text-zinc-500 mt-0.5">
                        {nt.observationId} → {nt.evidenceId} · Captured{' '}
                        {formatManilaTime(nt.capturedAtUtc)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <div className="font-mono font-medium text-zinc-100">
                        {nt.plateRead} ({Math.round(nt.confidence * 100)}%)
                      </div>
                      <div className="text-zinc-400">
                        {motorist?.name ?? 'Unresolved'}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <div
                        className={
                          nt.reviewDecision === 'Dismissed'
                            ? 'text-emerald-400 font-medium'
                            : 'text-amber-400 font-medium'
                        }
                      >
                        {nt.reviewDecision}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        by {nt.reviewerName}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums text-gold-300 whitespace-nowrap">
                      {formatPhpFromCentavos(nt.penaltyCentavos)}
                    </td>
                    <td className="pl-3 pr-6 py-3 text-right whitespace-nowrap">
                      {linkedCase ? (
                        <button
                          type="button"
                          onClick={() => onOpenTicket(linkedCase.id)}
                          className="text-xs font-mono font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1"
                        >
                          <span>{linkedCase.id}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onCreateLinkedCase({
                              motoristId: nt.motoristId,
                              queueType: 'violation_appeal',
                              linkedNoticeId: nt.id,
                              subject: `Appeal for simulated notice ${nt.id} (${nt.plateRead} at ${nt.plaza})`,
                            })
                          }
                          className="text-xs font-medium text-zinc-300 hover:text-gold-300 inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Open Appeal</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {tab === 'incidents' && (
          <table className="w-full text-left border-collapse min-w-[880px]">
            <thead className="sticky top-0 bg-obsidian-900 border-b border-obsidian-700">
              <tr className="text-xs font-medium text-zinc-400">
                <th className="pl-6 pr-3 py-2.5">Incident ID</th>
                <th className="px-3 py-2.5">Corridor &amp; Location</th>
                <th className="px-3 py-2.5">Assigned Field Unit</th>
                <th className="px-3 py-2.5">Assignment Status</th>
                <th className="pl-3 pr-6 py-2.5 text-right">Linked Case</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-800 text-sm">
              {incidents.map((inc) => {
                const linkedCase = tickets.find(
                  (t) => t.linkedIncidentId === inc.id
                );
                return (
                  <tr key={inc.id} className="hover:bg-obsidian-900 transition-colors">
                    <td className="pl-6 pr-3 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-zinc-100">
                        {inc.id}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Separate from billing validity
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs max-w-md">
                      <div className="font-medium text-zinc-100">
                        {inc.corridor} — {inc.locationLabel}
                      </div>
                      <div className="text-zinc-300 mt-0.5">{inc.summary}</div>
                      <div className="font-mono text-[11px] text-zinc-500 mt-0.5">
                        GPS: {inc.coordinates} · {inc.evidenceCount} field photos
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <div className="font-medium text-zinc-200">
                        {inc.officerName}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {inc.unitCallsign}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <div
                        className={
                          inc.status === 'Resolved'
                            ? 'text-emerald-400 font-medium'
                            : 'text-gold-400 font-medium'
                        }
                      >
                        {inc.status}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-zinc-500">
                        {formatManilaTime(inc.updatedAtUtc)}
                      </div>
                    </td>
                    <td className="pl-3 pr-6 py-3 text-right whitespace-nowrap">
                      {linkedCase ? (
                        <button
                          type="button"
                          onClick={() => onOpenTicket(linkedCase.id)}
                          className="text-xs font-mono font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1"
                        >
                          <span>{linkedCase.id}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onCreateLinkedCase({
                              sourceApp: 'command_center',
                              motoristId: inc.motoristId ?? null,
                              queueType: 'field_incident',
                              linkedIncidentId: inc.id,
                              subject: `Field incident ${inc.id} (${inc.corridor} — ${inc.locationLabel})`,
                            })
                          }
                          className="text-xs font-medium text-zinc-300 hover:text-gold-300 inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Log Incident</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
