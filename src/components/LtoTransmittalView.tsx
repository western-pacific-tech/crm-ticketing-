import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  FileJson,
  Send,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import {
  LtoDivision,
  LtoEndorsementCategory,
  LtoTransmittalRecord,
  LtoTransmittalStatus,
  Motorist,
  Ticket,
} from '../types/crm';
import {
  downloadCsv,
  formatManilaTime,
  getLtoStatusTextClass,
  LTO_CATEGORY_LABELS,
  LTO_DIVISION_LABELS,
  LTO_DIVISION_SHORT,
  LTO_STATUS_LABELS,
  QUEUE_TYPE_LABELS,
  SOURCE_APP_LABELS,
} from '../utils/formatters';

interface LtoTransmittalViewProps {
  transmittals: LtoTransmittalRecord[];
  tickets: Ticket[];
  motorists: Motorist[];
  onOpenTicket: (ticketId: string) => void;
  onBatchTransmit: (input: {
    ticketIds: string[];
    division: LtoDivision;
    category: LtoEndorsementCategory;
    summaryRemarks: string;
  }) => { batchId: string; count: number } | null;
  onUpdateStatus: (
    transmittalId: string,
    nextStatus: LtoTransmittalStatus,
    feedbackNote?: string
  ) => void;
}

const DIVISIONS: LtoDivision[] = [
  'tas_main_office',
  'les_main_office',
  'operations_ltms',
];

const CATEGORIES: LtoEndorsementCategory[] = [
  'violation_alarm',
  'unpaid_toll_evasion',
  'plate_verification',
  'roadside_incident_report',
];

const STATUS_FILTERS: { value: LtoTransmittalStatus | 'all'; label: string }[] =
  [
    { value: 'all', label: 'All' },
    { value: 'queued', label: 'Queued' },
    { value: 'submitted', label: 'Sent' },
    { value: 'acknowledged', label: 'Acknowledged' },
    { value: 'returned', label: 'Returned' },
    { value: 'adjudicated', label: 'Adjudicated' },
  ];

export function LtoTransmittalView({
  transmittals,
  tickets,
  motorists,
  onOpenTicket,
  onBatchTransmit,
  onUpdateStatus,
}: LtoTransmittalViewProps) {
  const [tab, setTab] = useState<'register' | 'prepare'>('register');
  const [statusFilter, setStatusFilter] = useState<
    LtoTransmittalStatus | 'all'
  >('all');
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [division, setDivision] = useState<LtoDivision>('tas_main_office');
  const [category, setCategory] =
    useState<LtoEndorsementCategory>('violation_alarm');
  const [remarks, setRemarks] = useState('');
  const [banner, setBanner] = useState<string | null>(null);

  const ticketById = useMemo(
    () => new Map(tickets.map((t) => [t.id, t])),
    [tickets]
  );
  const motoristById = useMemo(
    () => new Map(motorists.map((m) => [m.id, m])),
    [motorists]
  );

  const transmittedTicketIds = useMemo(
    () => new Set(transmittals.map((r) => r.ticketId)),
    [transmittals]
  );

  const eligibleTickets = useMemo(() => {
    return tickets.filter((t) => !transmittedTicketIds.has(t.id));
  }, [tickets, transmittedTicketIds]);

  const filteredTransmittals = useMemo(() => {
    if (statusFilter === 'all') return transmittals;
    return transmittals.filter((r) => r.status === statusFilter);
  }, [transmittals, statusFilter]);

  const counts = useMemo(() => {
    const queued = transmittals.filter((r) => r.status === 'queued').length;
    const submitted = transmittals.filter(
      (r) => r.status === 'submitted'
    ).length;
    const acknowledged = transmittals.filter(
      (r) => r.status === 'acknowledged' || r.status === 'adjudicated'
    ).length;
    return {
      queued,
      submitted,
      acknowledged,
      eligible: eligibleTickets.length,
    };
  }, [transmittals, eligibleTickets.length]);

  const activeSelectedIds = selectedTicketIds.filter((id) =>
    eligibleTickets.some((t) => t.id === id)
  );

  const toggleSelectTicket = (id: string) => {
    setSelectedTicketIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllEligible = () => {
    if (activeSelectedIds.length === eligibleTickets.length) {
      setSelectedTicketIds([]);
    } else {
      setSelectedTicketIds(eligibleTickets.map((t) => t.id));
    }
  };

  const handleBatchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (activeSelectedIds.length === 0 || !remarks.trim()) return;
    const res = onBatchTransmit({
      ticketIds: activeSelectedIds,
      division,
      category,
      summaryRemarks: remarks.trim(),
    });
    if (res) {
      setBanner(
        `Transmitted ${res.count} ${
          res.count === 1 ? 'case' : 'cases'
        } in ${res.batchId} to ${LTO_DIVISION_LABELS[division]}. Internal CRM notes were excluded from the packet.`
      );
      setSelectedTicketIds([]);
      setRemarks('');
      setTab('register');
      setStatusFilter('all');
    }
  };

  const handleExportManifestCsv = () => {
    const headers = [
      'Transmittal ID',
      'Batch ID',
      'Destination',
      'Endorsement Category',
      'Status',
      'CRM Case ID',
      'Plate Number',
      'Linked Notice',
      'Linked Trip',
      'Linked Incident',
      'LTO Receiving Ref',
      'Prepared By',
      'Transmitted (PHT)',
      'Attachments Included',
      'Remarks',
    ];
    const rows = transmittals.map((r) => [
      r.id,
      r.batchId ?? 'Unbatched (Queued)',
      LTO_DIVISION_LABELS[r.division],
      LTO_CATEGORY_LABELS[r.category],
      LTO_STATUS_LABELS[r.status],
      r.ticketId,
      r.plateNumber ?? '',
      r.linkedNoticeId ?? '',
      r.linkedTripId ?? '',
      r.linkedIncidentId ?? '',
      r.ltoReceivingRef ?? '',
      r.preparedBy,
      r.transmittedAtUtc ? formatManilaTime(r.transmittedAtUtc) : 'Not yet sent',
      r.includedAttachments.join('; '),
      r.summaryRemarks,
    ]);
    downloadCsv('lto-main-office-transmittal-manifest.csv', headers, rows);
  };

  const handleExportManifestJson = () => {
    const payload = {
      recipient: {
        agency: 'Land Transportation Office (LTO)',
        office: 'LTO Main Office — East Avenue, Diliman, Quezon City, Philippines',
        mode: 'Simulated Transmittal Manifest (Test Pack)',
      },
      generatedAtUtc: new Date().toISOString(),
      privacyCompliance:
        'Internal CRM notes strictly excluded; only public evidence references and verified records included.',
      transmittals,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lto-main-office-packet.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-1 flex-col min-h-0 bg-obsidian-950 overflow-hidden">
      {/* Top 4-Column LTO Transmittal KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-obsidian-700 bg-obsidian-900 shrink-0">
        <button
          type="button"
          onClick={() => {
            setTab('register');
            setStatusFilter('queued');
          }}
          className="text-left px-6 py-4 border-r border-b lg:border-b-0 border-obsidian-700 hover:bg-obsidian-850 transition-colors"
        >
          <div className="text-xs font-medium text-zinc-400">
            Queued for LTO Dispatch
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-zinc-100">
              {counts.queued}
            </span>
            <span className="text-xs text-zinc-400">awaiting send</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('register');
            setStatusFilter('submitted');
          }}
          className="text-left px-6 py-4 lg:border-r border-b lg:border-b-0 border-obsidian-700 hover:bg-obsidian-850 transition-colors"
        >
          <div className="text-xs font-medium text-zinc-400">
            Sent to LTO Main Office
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-gold-400">
              {counts.submitted}
            </span>
            <span className="text-xs text-zinc-400">awaiting East Ave. ack</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('register');
            setStatusFilter('acknowledged');
          }}
          className="text-left px-6 py-4 border-r border-obsidian-700 hover:bg-obsidian-850 transition-colors"
        >
          <div className="text-xs font-medium text-zinc-400">
            Acknowledged / Adjudicated
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-emerald-400">
              {counts.acknowledged}
            </span>
            <span className="text-xs text-zinc-400">received by LTO</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('prepare')}
          className="text-left px-6 py-4 hover:bg-obsidian-850 transition-colors"
        >
          <div className="text-xs font-medium text-zinc-400">
            Cases Ready to Endorse
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-gold-300">
              {counts.eligible}
            </span>
            <span className="text-xs text-zinc-400">not yet transmitted</span>
          </div>
        </button>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div className="px-6 py-3 bg-emerald-950/50 border-b border-emerald-500/35 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{banner}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-emerald-300 hover:text-emerald-100 font-medium underline underline-offset-2 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Destination Header & Tab Switch */}
      <div className="px-6 py-4 border-b border-obsidian-700 flex flex-wrap items-center justify-between gap-4 shrink-0 bg-obsidian-950">
        <div className="flex items-start gap-3 min-w-0">
          <Building2 className="w-5 h-5 text-gold-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2">
              <h1 className="text-base font-semibold text-zinc-100">
                LTO Main Office Transmittal Desk
              </h1>
              <span className="text-zinc-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-xs text-gold-400 font-medium">
                Simulated Endorsement
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              Land Transportation Office — Main Office, East Avenue, Diliman, Quezon City · Prepares &amp; transmits verified case packets (internal CRM notes automatically excluded).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="LTO transmittal sections"
            className="flex items-center gap-0.5 p-0.5 bg-obsidian-900 border border-obsidian-700 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              onClick={() => setTab('register')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'register'
                  ? 'bg-obsidian-800 text-gold-300'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Transmittal Register ({transmittals.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'prepare'}
              onClick={() => setTab('prepare')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'prepare'
                  ? 'bg-obsidian-800 text-gold-300'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Batch Send to LTO ({eligibleTickets.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportManifestCsv}
            className="h-8 px-3 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 hover:bg-obsidian-800 hover:border-gold-500/40 hover:text-gold-300 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Manifest CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportManifestJson}
            className="h-8 px-3 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 hover:bg-obsidian-800 hover:border-gold-500/40 hover:text-gold-300 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Packet JSON</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Transmittal Register */}
      {tab === 'register' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="px-6 py-3 border-b border-obsidian-700 bg-obsidian-950 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div
              role="group"
              aria-label="Filter transmittals by status"
              className="flex items-center gap-0.5 p-0.5 bg-obsidian-900 border border-obsidian-700 rounded-lg overflow-x-auto"
            >
              {STATUS_FILTERS.map((sf) => (
                <button
                  key={sf.value}
                  type="button"
                  onClick={() => setStatusFilter(sf.value)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === sf.value
                      ? 'bg-obsidian-800 text-gold-300'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {sf.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setTab('prepare')}
              className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Prepare New Transmittal</span>
            </button>
          </div>

          <div className="flex-1 overflow-auto">
            {filteredTransmittals.length === 0 ? (
              <div className="py-16 px-6 text-center text-sm text-zinc-400">
                No LTO Main Office transmittals match the selected status.
              </div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[1020px]">
                <thead className="sticky top-0 z-10 bg-obsidian-900 border-b border-obsidian-700">
                  <tr className="text-xs font-medium text-zinc-400">
                    <th className="pl-6 pr-3 py-2.5 whitespace-nowrap">
                      Transmittal Ref / Batch
                    </th>
                    <th className="px-3 py-2.5 whitespace-nowrap">
                      Case &amp; Vehicle
                    </th>
                    <th className="px-3 py-2.5">
                      LTO Main Office Division &amp; Packet Scope
                    </th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">
                      Receiving Ref / Sent (PHT)
                    </th>
                    <th className="pl-3 pr-6 py-2.5 text-right whitespace-nowrap">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-obsidian-800 text-xs">
                  {filteredTransmittals.map((rec) => {
                    const ticket = ticketById.get(rec.ticketId);
                    const motorist = ticket?.motoristId
                      ? motoristById.get(ticket.motoristId)
                      : undefined;

                    return (
                      <tr key={rec.id} className="hover:bg-obsidian-900 align-top">
                        <td className="pl-6 pr-3 py-3.5 whitespace-nowrap">
                          <div className="font-mono font-semibold text-gold-300">
                            {rec.id}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-400 mt-0.5">
                            {rec.batchId ?? 'Unbatched'}
                          </div>
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenTicket(rec.ticketId)}
                            className="font-mono font-medium text-gold-400 hover:underline inline-flex items-center gap-0.5"
                          >
                            <span>{rec.ticketId}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                          <div className="text-zinc-200 font-medium mt-0.5">
                            {rec.plateNumber ?? 'No Plate'}{' '}
                            {motorist ? `· ${motorist.name}` : ''}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-500">
                            {[
                              rec.linkedNoticeId,
                              rec.linkedTripId,
                              rec.linkedIncidentId,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Case summary'}
                          </div>
                        </td>

                        <td className="px-3 py-3.5 max-w-md">
                          <div className="font-medium text-zinc-100">
                            {LTO_DIVISION_SHORT[rec.division]} ·{' '}
                            <span className="text-zinc-400 font-normal">
                              {LTO_CATEGORY_LABELS[rec.category]}
                            </span>
                          </div>
                          <p className="text-zinc-300 mt-1 leading-relaxed">
                            {rec.summaryRemarks}
                          </p>
                          <div className="mt-1.5 text-[11px] text-zinc-400">
                            Attachments ({rec.includedAttachments.length}):{' '}
                            <span className="font-mono text-zinc-300">
                              {rec.includedAttachments.join(' · ')}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <div className={getLtoStatusTextClass(rec.status)}>
                            {LTO_STATUS_LABELS[rec.status]}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">
                            By {rec.transmittedBy ?? rec.preparedBy}
                          </div>
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap font-mono tabular-nums">
                          {rec.ltoReceivingRef ? (
                            <div className="text-emerald-400 font-medium">
                              {rec.ltoReceivingRef}
                            </div>
                          ) : (
                            <div className="text-zinc-500">
                              Awaiting East Ave. Ref
                            </div>
                          )}
                          <div className="text-[11px] text-zinc-400 mt-0.5">
                            {rec.transmittedAtUtc
                              ? formatManilaTime(rec.transmittedAtUtc)
                              : `Queued ${formatManilaTime(rec.createdAtUtc)}`}
                          </div>
                        </td>

                        <td className="pl-3 pr-6 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {rec.status === 'queued' && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateStatus(
                                    rec.id,
                                    'submitted',
                                    'Dispatched packet to LTO Main Office, East Avenue.'
                                  );
                                  setBanner(
                                    `Transmittal ${rec.id} sent to ${LTO_DIVISION_LABELS[rec.division]}.`
                                  );
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Send className="w-3 h-3" />
                                <span>Send to LTO</span>
                              </button>
                            )}

                            {rec.status === 'submitted' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdateStatus(
                                      rec.id,
                                      'acknowledged',
                                      'Received and stamped by LTO Main Office Receiving Desk (East Ave.).'
                                    );
                                    setBanner(
                                      `Recorded LTO Main Office acknowledgment for ${rec.id}.`
                                    );
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-medium text-emerald-300 bg-emerald-950/40 border border-emerald-500/35 hover:bg-emerald-950/70 rounded-md whitespace-nowrap"
                                >
                                  Log LTO Ack
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateStatus(
                                      rec.id,
                                      'returned',
                                      'LTO Main Office requested clearer plate capture frame or MV verification.'
                                    )
                                  }
                                  className="px-2.5 py-1.5 text-xs font-medium text-gold-300 bg-obsidian-850 border border-gold-500/35 hover:bg-gold-950 rounded-md whitespace-nowrap"
                                >
                                  Returned
                                </button>
                              </>
                            )}

                            {rec.status === 'acknowledged' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateStatus(
                                    rec.id,
                                    'adjudicated',
                                    'LTO Main Office posted final disposition.'
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 hover:bg-obsidian-800 hover:border-gold-500/40 rounded-md whitespace-nowrap"
                              >
                                Mark Adjudicated
                              </button>
                            )}

                            {rec.status === 'returned' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateStatus(
                                    rec.id,
                                    'submitted',
                                    'Re-submitted supplemental evidence to LTO Main Office.'
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md whitespace-nowrap"
                              >
                                Re-send to LTO
                              </button>
                            )}

                            {rec.status === 'adjudicated' && (
                              <span className="text-zinc-500 font-medium">
                                Completed
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Batch Prepare & Transmit to LTO Main Office */}
      {tab === 'prepare' && (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
          {/* Left: Selectable Eligible Cases */}
          <div className="lg:col-span-7 lg:border-r border-obsidian-700 flex flex-col min-h-0 overflow-hidden">
            <div className="px-6 py-3 border-b border-obsidian-700 bg-obsidian-900 flex items-center justify-between gap-2 shrink-0">
              <div className="text-xs font-medium text-zinc-300">
                Select CRM cases to include in LTO Main Office batch
              </div>
              <span className="font-mono text-xs tabular-nums text-gold-400 font-medium">
                {activeSelectedIds.length} selected
              </span>
            </div>

            <div className="flex-1 overflow-auto">
              {eligibleTickets.length === 0 ? (
                <div className="py-16 px-6 text-center text-sm text-zinc-400">
                  All current CRM cases already have an LTO Main Office transmittal record.
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-obsidian-900 border-b border-obsidian-700">
                    <tr className="text-xs font-medium text-zinc-400">
                      <th className="w-10 pl-6 pr-2 py-2.5">
                        <input
                          type="checkbox"
                          checked={
                            eligibleTickets.length > 0 &&
                            activeSelectedIds.length === eligibleTickets.length
                          }
                          onChange={toggleSelectAllEligible}
                          aria-label="Select all eligible cases"
                          className="w-4 h-4 rounded border-obsidian-700 bg-obsidian-850 accent-gold-500 cursor-pointer"
                        />
                      </th>
                      <th className="px-3 py-2.5">Case &amp; Subject</th>
                      <th className="px-3 py-2.5 whitespace-nowrap">
                        Source / Queue
                      </th>
                      <th className="pl-3 pr-6 py-2.5 whitespace-nowrap">
                        Linked Ref
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-obsidian-800 text-xs">
                    {eligibleTickets.map((t) => {
                      const checked = activeSelectedIds.includes(t.id);
                      const motorist = t.motoristId
                        ? motoristById.get(t.motoristId)
                        : undefined;
                      const ref =
                        t.linkedNoticeId ??
                        t.linkedTripId ??
                        t.linkedIncidentId ??
                        t.linkedLaneId;

                      return (
                        <tr
                          key={t.id}
                          onClick={() => toggleSelectTicket(t.id)}
                          className={`cursor-pointer transition-colors ${
                            checked ? 'bg-gold-950/80' : 'hover:bg-obsidian-900'
                          }`}
                        >
                          <td
                            className="pl-6 pr-2 py-3 align-middle"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelectTicket(t.id)}
                              aria-label={`Select ${t.id} for LTO transmittal`}
                              className="w-4 h-4 rounded border-obsidian-700 bg-obsidian-850 accent-gold-500 cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-3 max-w-sm">
                            <div className="font-mono font-semibold text-gold-300">
                              {t.id}
                              {motorist?.vehicles[0]?.plateNumber
                                ? ` · ${motorist.vehicles[0].plateNumber}`
                                : ''}
                            </div>
                            <div className="text-zinc-100 font-medium truncate mt-0.5">
                              {t.subject}
                            </div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="text-zinc-200 font-medium">
                              {QUEUE_TYPE_LABELS[t.queueType]}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              {SOURCE_APP_LABELS[t.sourceApp]}
                            </div>
                          </td>
                          <td className="pl-3 pr-6 py-3 font-mono text-[11px] text-gold-400 whitespace-nowrap">
                            {ref ?? '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Right: Batch Transmittal Cover Form */}
          <form
            onSubmit={handleBatchSubmit}
            className="lg:col-span-5 p-6 overflow-y-auto space-y-4 bg-obsidian-900"
          >
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                LTO Main Office Transmittal Cover
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Land Transportation Office — East Avenue, Diliman, Quezon City
              </p>
            </div>

            <div>
              <label
                htmlFor="lto-batch-division"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Receiving Division (LTO Main Office)
              </label>
              <select
                id="lto-batch-division"
                value={division}
                onChange={(e) => setDivision(e.target.value as LtoDivision)}
                className="w-full h-9 px-3 text-xs bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                {DIVISIONS.map((div) => (
                  <option key={div} value={div}>
                    {LTO_DIVISION_LABELS[div]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lto-batch-category"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Endorsement Category
              </label>
              <select
                id="lto-batch-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as LtoEndorsementCategory)
                }
                className="w-full h-9 px-3 text-xs bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {LTO_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lto-batch-remarks"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Official Endorsement Remarks
              </label>
              <textarea
                id="lto-batch-remarks"
                rows={4}
                required
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="State the enforcement/verification summary for the LTO Main Office receiving desk..."
                className="w-full px-3 py-2 text-xs bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
            </div>

            <div className="p-3 rounded-lg border border-gold-500/25 bg-obsidian-950 text-xs text-zinc-400 space-y-1">
              <div className="font-medium text-gold-300">
                Packet Privacy &amp; Boundary Guard
              </div>
              <p>
                Only linked simulated notices, trip tariffs, lane capture references, and field incident summaries are included. Internal CRM agent notes are strictly excluded.
              </p>
            </div>

            <button
              type="submit"
              disabled={activeSelectedIds.length === 0 || !remarks.trim()}
              className="w-full py-2.5 px-4 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                Transmit {activeSelectedIds.length}{' '}
                {activeSelectedIds.length === 1 ? 'Case' : 'Cases'} to LTO Main Office
              </span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
