import { ArrowUpDown, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Agent,
  CasePriority,
  CaseQueueType,
  CaseStatus,
  LtoTransmittalRecord,
  Motorist,
  SourceApp,
  Ticket,
  TicketQueueView as QueueViewType,
} from '../types/crm';
import {
  evaluateSla,
  formatPhpFromCentavos,
  formatRelativeTime,
  getLtoStatusTextClass,
  getPriorityTextClass,
  getSourceAppTextClass,
  getStatusTextClass,
  LTO_STATUS_LABELS,
  PRIORITY_LABELS,
  PRIORITY_WEIGHT,
  QUEUE_TYPE_LABELS,
  SOURCE_APP_LABELS,
  STATUS_LABELS,
} from '../utils/formatters';
import { AgentAvatar } from './AgentAvatar';

interface TicketQueueViewProps {
  tickets: Ticket[];
  allTickets: Ticket[];
  motorists: Motorist[];
  agents: Agent[];
  ltoTransmittals: LtoTransmittalRecord[];
  activeQueue: QueueViewType;
  sourceFilter: SourceApp | 'all';
  onChangeSourceFilter: (source: SourceApp | 'all') => void;
  onSelectTicket: (ticketId: string) => void;
  onBulkUpdate: (
    ticketIds: string[],
    patch: Partial<Pick<Ticket, 'status' | 'priority' | 'assigneeId'>>
  ) => void;
  onBulkDelete: (ticketIds: string[]) => void;
  onOpenNewTicket: () => void;
}

type SortOption = 'sla_asc' | 'updated_desc' | 'priority_desc' | 'created_desc';

const STATUS_TABS: { value: CaseStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'waiting_customer', label: 'Waiting' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

const QUEUE_TYPES: CaseQueueType[] = [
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

export function TicketQueueView({
  tickets,
  allTickets,
  motorists,
  agents,
  ltoTransmittals,
  activeQueue,
  sourceFilter,
  onChangeSourceFilter,
  onSelectTicket,
  onBulkUpdate,
  onBulkDelete,
  onOpenNewTicket,
}: TicketQueueViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CaseStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<CasePriority | 'all'>(
    'all'
  );
  const [queueFilter, setQueueFilter] = useState<CaseQueueType | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('sla_asc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const motoristById = useMemo(
    () => new Map(motorists.map((m) => [m.id, m])),
    [motorists]
  );
  const agentById = useMemo(
    () => new Map(agents.map((a) => [a.id, a])),
    [agents]
  );
  const ltoByTicketId = useMemo(
    () => new Map(ltoTransmittals.map((r) => [r.ticketId, r])),
    [ltoTransmittals]
  );

  const summary = useMemo(() => {
    const active = allTickets.filter(
      (t) => t.status !== 'resolved' && t.status !== 'closed'
    );
    const pendingAdjCentavos = allTickets
      .flatMap((t) => t.adjustments)
      .filter((a) => a.status === 'pending_approval')
      .reduce((sum, a) => sum + a.amountCentavos, 0);
    const pendingAdjCount = allTickets
      .flatMap((t) => t.adjustments)
      .filter((a) => a.status === 'pending_approval').length;
    const slaRisk = active.filter((t) => {
      const ev = evaluateSla(t);
      return ev.state === 'breached' || ev.state === 'at_risk';
    }).length;
    const d365Retries = allTickets.filter(
      (t) => t.dynamicsSync.syncState !== 'synced'
    ).length;

    return {
      activeCount: active.length,
      pendingAdjCount,
      pendingAdjCentavos,
      slaRisk,
      d365Retries,
    };
  }, [allTickets]);

  const filteredTickets = useMemo(() => {
    const query = search.trim().toLowerCase();

    return tickets
      .filter((ticket) => {
        if (statusFilter !== 'all' && ticket.status !== statusFilter)
          return false;
        if (priorityFilter !== 'all' && ticket.priority !== priorityFilter)
          return false;
        if (queueFilter !== 'all' && ticket.queueType !== queueFilter)
          return false;
        if (sourceFilter !== 'all' && ticket.sourceApp !== sourceFilter)
          return false;

        if (!query) return true;
        const motorist = ticket.motoristId
          ? motoristById.get(ticket.motoristId)
          : undefined;
        const plates = motorist?.vehicles.map((v) => v.plateNumber).join(' ') ?? '';
        const haystack = [
          ticket.id,
          ticket.dynamicsSync.externalCaseId,
          ticket.subject,
          ticket.description,
          SOURCE_APP_LABELS[ticket.sourceApp],
          ticket.linkedTripId ?? '',
          ticket.linkedNoticeId ?? '',
          ticket.linkedIncidentId ?? '',
          ticket.linkedLaneId ?? '',
          ticket.tags.join(' '),
          motorist?.name ?? '',
          motorist?.fleetName ?? '',
          plates,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(query);
      })
      .sort((a, b) => {
        if (sortBy === 'sla_asc') {
          const aDone = a.status === 'resolved' || a.status === 'closed' ? 1 : 0;
          const bDone = b.status === 'resolved' || b.status === 'closed' ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
          return (
            new Date(a.slaDueAtUtc).getTime() - new Date(b.slaDueAtUtc).getTime()
          );
        }
        if (sortBy === 'priority_desc') {
          const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
          if (diff !== 0) return diff;
          return (
            new Date(b.updatedAtUtc).getTime() -
            new Date(a.updatedAtUtc).getTime()
          );
        }
        if (sortBy === 'created_desc') {
          return (
            new Date(b.createdAtUtc).getTime() -
            new Date(a.createdAtUtc).getTime()
          );
        }
        return (
          new Date(b.updatedAtUtc).getTime() - new Date(a.updatedAtUtc).getTime()
        );
      });
  }, [
    tickets,
    search,
    statusFilter,
    priorityFilter,
    queueFilter,
    sourceFilter,
    sortBy,
    motoristById,
  ]);

  const visibleIds = filteredTickets.map((t) => t.id);
  const activeSelectedIds = selectedIds.filter((id) => visibleIds.includes(id));
  const allVisibleSelected =
    visibleIds.length > 0 && activeSelectedIds.length === visibleIds.length;

  const toggleSelectAll = () => {
    setConfirmDelete(false);
    if (allVisibleSelected) setSelectedIds([]);
    else setSelectedIds(visibleIds);
  };

  const toggleSelectOne = (id: string) => {
    setConfirmDelete(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const hasActiveFilters =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    queueFilter !== 'all' ||
    sourceFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setPriorityFilter('all');
    setQueueFilter('all');
    onChangeSourceFilter('all');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-obsidian-950">
      {/* Hairline-divided 4-column operational KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-obsidian-700 bg-obsidian-900 shrink-0">
        <div className="px-6 py-4 border-r border-b lg:border-b-0 border-obsidian-700">
          <div className="text-xs font-medium text-zinc-400">Active Cases</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-gold-300">
              {summary.activeCount}
            </span>
            <span className="text-xs text-zinc-400">in open queues</span>
          </div>
        </div>

        <div className="px-6 py-4 lg:border-r border-b lg:border-b-0 border-obsidian-700">
          <div className="text-xs font-medium text-zinc-400">
            Pending Adjustments
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                summary.pendingAdjCount > 0 ? 'text-gold-400' : 'text-zinc-100'
              }`}
            >
              {formatPhpFromCentavos(summary.pendingAdjCentavos)}
            </span>
            <span className="text-xs text-zinc-400">
              {summary.pendingAdjCount} awaiting review
            </span>
          </div>
        </div>

        <div className="px-6 py-4 border-r border-obsidian-700">
          <div className="text-xs font-medium text-zinc-400">SLA At Risk</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                summary.slaRisk > 0 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {summary.slaRisk}
            </span>
            <span className="text-xs text-zinc-400">due &lt; 2h or overdue</span>
          </div>
        </div>

        <div className="px-6 py-4">
          <div className="text-xs font-medium text-zinc-400">
            Dynamics 365 Sync
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                summary.d365Retries > 0 ? 'text-gold-400' : 'text-emerald-400'
              }`}
            >
              {summary.d365Retries > 0 ? `${summary.d365Retries} Retry` : 'Synced'}
            </span>
            <span className="text-xs text-zinc-400">adapter queue</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="px-6 py-3.5 border-b border-obsidian-700 flex flex-wrap items-center justify-between gap-3 bg-obsidian-950 shrink-0">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search case, plate, TRP/NTC ref, motorist..."
              aria-label="Search cases"
              className="w-full h-9 pl-9 pr-3 text-sm bg-obsidian-900 border border-obsidian-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:bg-obsidian-850 focus:outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 transition-colors"
            />
          </div>

          {activeQueue !== 'resolved' && (
            <div
              role="group"
              aria-label="Filter by status"
              className="flex items-center gap-0.5 p-0.5 bg-obsidian-900 border border-obsidian-700 rounded-lg overflow-x-auto"
            >
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setStatusFilter(tab.value)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-obsidian-800 text-gold-300'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Filter by source app"
            value={sourceFilter}
            onChange={(e) =>
              onChangeSourceFilter(e.target.value as SourceApp | 'all')
            }
            className="h-9 px-2.5 text-xs font-medium bg-obsidian-900 border border-obsidian-700 rounded-lg text-zinc-200 focus:outline-none focus:border-gold-500"
          >
            <option value="all">All Source Apps</option>
            {SOURCE_APPS.map((src) => (
              <option key={src} value={src}>
                {SOURCE_APP_LABELS[src]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by queue type"
            value={queueFilter}
            onChange={(e) =>
              setQueueFilter(e.target.value as CaseQueueType | 'all')
            }
            className="h-9 px-2.5 text-xs font-medium bg-obsidian-900 border border-obsidian-700 rounded-lg text-zinc-200 focus:outline-none focus:border-gold-500"
          >
            <option value="all">All Queues</option>
            {QUEUE_TYPES.map((qt) => (
              <option key={qt} value={qt}>
                {QUEUE_TYPE_LABELS[qt]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as CasePriority | 'all')
            }
            className="h-9 px-2.5 text-xs font-medium bg-obsidian-900 border border-obsidian-700 rounded-lg text-zinc-200 focus:outline-none focus:border-gold-500"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <div className="relative flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 pointer-events-none" />
            <select
              aria-label="Sort cases"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-9 pl-7 pr-2.5 text-xs font-medium bg-obsidian-900 border border-obsidian-700 rounded-lg text-zinc-200 focus:outline-none focus:border-gold-500"
            >
              <option value="sla_asc">Sort: SLA Due</option>
              <option value="updated_desc">Sort: Updated</option>
              <option value="priority_desc">Sort: Priority</option>
              <option value="created_desc">Sort: Newest</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="h-9 px-2.5 text-xs font-medium text-zinc-400 hover:text-gold-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Contextual Bulk Action Bar */}
      {activeSelectedIds.length > 0 && (
        <div className="px-6 py-2.5 bg-gold-950 border-b border-gold-500/35 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold tabular-nums text-gold-300">
              {activeSelectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setConfirmDelete(false);
              }}
              className="text-xs font-medium text-gold-400 hover:text-gold-200 underline underline-offset-2"
            >
              Clear selection
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk update status"
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                onBulkUpdate(activeSelectedIds, {
                  status: e.target.value as CaseStatus,
                });
                e.target.value = '';
                setSelectedIds([]);
              }}
              className="h-8 px-2.5 text-xs font-medium bg-obsidian-900 border border-gold-500/35 rounded-md text-zinc-100"
            >
              <option value="" disabled>
                Set status...
              </option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting_customer">Waiting for Customer</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>

            <select
              aria-label="Bulk assign agent"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value === '') return;
                const val =
                  e.target.value === '__unassigned__' ? null : e.target.value;
                onBulkUpdate(activeSelectedIds, { assigneeId: val });
                e.target.value = '';
                setSelectedIds([]);
              }}
              className="h-8 px-2.5 text-xs font-medium bg-obsidian-900 border border-gold-500/35 rounded-md text-zinc-100"
            >
              <option value="" disabled>
                Assign to...
              </option>
              <option value="__unassigned__">Unassigned</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Bulk update priority"
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                onBulkUpdate(activeSelectedIds, {
                  priority: e.target.value as CasePriority,
                });
                e.target.value = '';
                setSelectedIds([]);
              }}
              className="h-8 px-2.5 text-xs font-medium bg-obsidian-900 border border-gold-500/35 rounded-md text-zinc-100"
            >
              <option value="" disabled>
                Set priority...
              </option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onBulkDelete(activeSelectedIds);
                    setSelectedIds([]);
                    setConfirmDelete(false);
                  }}
                  className="h-8 px-3 text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-md whitespace-nowrap"
                >
                  Confirm Delete ({activeSelectedIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-8 px-2.5 text-xs font-medium text-zinc-200 bg-obsidian-900 border border-obsidian-700 rounded-md"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="h-8 px-2.5 text-xs font-medium text-red-400 bg-obsidian-900 border border-red-500/35 hover:bg-red-500/10 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* High-Density Case Table */}
      <div className="flex-1 overflow-auto">
        {filteredTickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <p className="text-base font-medium text-zinc-100">
              No cases match the current view
            </p>
            <p className="mt-1 text-sm text-zinc-400 max-w-md">
              {hasActiveFilters
                ? 'Clear your search or queue filters to view all cases.'
                : 'No cases are currently in this queue. Log a motorist dispute, appeal, or support inquiry.'}
            </p>
            <div className="mt-5 flex items-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-4 py-2 text-sm font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 rounded-lg hover:bg-obsidian-800"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={onOpenNewTicket}
                className="px-4 py-2 text-sm font-semibold text-obsidian-950 bg-gold-500 rounded-lg hover:bg-gold-400"
              >
                New Case
              </button>
            </div>
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[980px]">
            <thead className="sticky top-0 z-10 bg-obsidian-900 border-b border-obsidian-700">
              <tr className="text-xs font-medium text-zinc-400">
                <th className="w-11 pl-6 pr-2 py-2.5">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all visible cases"
                    className="w-4 h-4 rounded border-obsidian-700 bg-obsidian-850 accent-gold-500 cursor-pointer"
                  />
                </th>
                <th className="w-32 px-3 py-2.5 whitespace-nowrap">Case ID</th>
                <th className="px-3 py-2.5">Subject &amp; Linked Context</th>
                <th className="w-40 px-3 py-2.5 whitespace-nowrap">
                  Queue &amp; Source App
                </th>
                <th className="w-36 px-3 py-2.5 whitespace-nowrap">Status</th>
                <th className="w-20 px-3 py-2.5 whitespace-nowrap">Priority</th>
                <th className="w-40 px-3 py-2.5 whitespace-nowrap">Owner</th>
                <th className="w-28 px-3 py-2.5 text-right whitespace-nowrap">
                  SLA
                </th>
                <th className="w-24 pl-3 pr-6 py-2.5 text-right whitespace-nowrap">
                  Updated
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-800 text-sm">
              {filteredTickets.map((ticket) => {
                const motorist = ticket.motoristId
                  ? motoristById.get(ticket.motoristId)
                  : undefined;
                const primaryPlate = motorist?.vehicles[0]?.plateNumber;
                const assignee = ticket.assigneeId
                  ? agentById.get(ticket.assigneeId)
                  : null;
                const sla = evaluateSla(ticket);
                const ltoRecord = ltoByTicketId.get(ticket.id);
                const isChecked = activeSelectedIds.includes(ticket.id);
                const linkedRefs = [
                  ticket.linkedTripId,
                  ticket.linkedNoticeId,
                  ticket.linkedIncidentId,
                  motorist ? ticket.linkedLaneId : null,
                ].filter(Boolean);

                return (
                  <tr
                    key={ticket.id}
                    onClick={() => onSelectTicket(ticket.id)}
                    className={`group cursor-pointer transition-colors ${
                      isChecked ? 'bg-gold-950/80' : 'hover:bg-obsidian-900'
                    }`}
                  >
                    <td
                      className="pl-6 pr-2 py-3 align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelectOne(ticket.id)}
                        aria-label={`Select case ${ticket.id}`}
                        className="w-4 h-4 rounded border-obsidian-700 bg-obsidian-850 accent-gold-500 cursor-pointer"
                      />
                    </td>

                    <td className="px-3 py-3 align-middle whitespace-nowrap">
                      <div className="font-mono text-xs font-medium tabular-nums text-gold-300">
                        {ticket.id}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-zinc-500">
                        {ticket.dynamicsSync.externalCaseId}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-middle max-w-md">
                      <div className="font-medium text-zinc-100 group-hover:text-gold-300 transition-colors truncate">
                        {ticket.subject}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-zinc-400 truncate">
                        <span className="font-medium text-zinc-300">
                          {motorist?.name ??
                            (ticket.linkedLaneId
                              ? `Lane ${ticket.linkedLaneId}`
                              : 'Operational System')}
                        </span>
                        {primaryPlate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-zinc-300">
                              {primaryPlate}
                            </span>
                          </>
                        )}
                        {linkedRefs.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-gold-400">
                              {linkedRefs.join(', ')}
                            </span>
                          </>
                        )}
                        {ltoRecord && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={getLtoStatusTextClass(ltoRecord.status)}>
                              LTO: {LTO_STATUS_LABELS[ltoRecord.status]}
                            </span>
                          </>
                        )}
                        {ticket.dynamicsSync.syncState !== 'synced' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-gold-400 font-medium">
                              D365 retry pending
                            </span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-middle text-xs whitespace-nowrap">
                      <div className="text-zinc-200 font-medium">
                        {QUEUE_TYPE_LABELS[ticket.queueType]}
                      </div>
                      <div
                        className={`text-[11px] ${getSourceAppTextClass(
                          ticket.sourceApp
                        )}`}
                      >
                        {SOURCE_APP_LABELS[ticket.sourceApp]}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-middle whitespace-nowrap text-xs">
                      <span className={getStatusTextClass(ticket.status)}>
                        {STATUS_LABELS[ticket.status]}
                      </span>
                    </td>

                    <td className="px-3 py-3 align-middle whitespace-nowrap text-xs">
                      <span className={getPriorityTextClass(ticket.priority)}>
                        {PRIORITY_LABELS[ticket.priority]}
                      </span>
                    </td>

                    <td className="px-3 py-3 align-middle whitespace-nowrap">
                      {assignee ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <AgentAvatar
                            name={assignee.name}
                            avatarUrl={assignee.avatarUrl}
                            size="xs"
                          />
                          <span className="text-xs text-zinc-300 truncate">
                            {assignee.name}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-500">Unassigned</span>
                      )}
                    </td>

                    <td
                      className={`px-3 py-3 align-middle text-right font-mono text-xs tabular-nums whitespace-nowrap ${sla.textClass}`}
                    >
                      {sla.label}
                    </td>

                    <td className="pl-3 pr-6 py-3 align-middle text-right font-mono text-xs tabular-nums text-zinc-400 whitespace-nowrap">
                      {formatRelativeTime(ticket.updatedAtUtc)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Quiet footer */}
      <div className="px-6 py-2.5 border-t border-obsidian-700 bg-obsidian-900 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 shrink-0">
        <span className="font-mono tabular-nums">
          Showing {filteredTickets.length} of {tickets.length} cases · All times displayed in Manila Time (PHT)
        </span>
        <span>Synthetic test data pack — charges and notices are simulated</span>
      </div>
    </div>
  );
}
