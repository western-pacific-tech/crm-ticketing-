import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import {
  Agent,
  CaseChannel,
  CasePriority,
  CaseQueueType,
  CaseStatus,
  DispatchIncidentRecord,
  LtoDivision,
  LtoEndorsementCategory,
  LtoTransmittalRecord,
  LtoTransmittalStatus,
  Motorist,
  ReplyMacro,
  ResolutionCode,
  Ticket,
  TripRecord,
  ViolationNoticeRecord,
} from '../types/crm';
import {
  DYNAMICS_STATUS_MAP,
  evaluateSla,
  formatManilaTime,
  formatPhpFromCentavos,
  formatUtcCompact,
  getLtoStatusTextClass,
  getSourceAppTextClass,
  interpolateMacro,
  LTO_CATEGORY_LABELS,
  LTO_DIVISION_LABELS,
  LTO_DIVISION_SHORT,
  LTO_STATUS_LABELS,
  QUEUE_TYPE_LABELS,
  RESOLUTION_CODE_LABELS,
  SOURCE_APP_LABELS,
  STATUS_LABELS,
} from '../utils/formatters';
import { AgentAvatar } from './AgentAvatar';

interface TicketDetailViewProps {
  ticket: Ticket;
  motorist: Motorist | undefined;
  linkedTrip: TripRecord | undefined;
  linkedNotice: ViolationNoticeRecord | undefined;
  linkedIncident: DispatchIncidentRecord | undefined;
  ltoTransmittal: LtoTransmittalRecord | undefined;
  relatedTickets: Ticket[];
  agents: Agent[];
  activeAgent: Agent;
  macros: ReplyMacro[];
  prevTicketId: string | null;
  nextTicketId: string | null;
  onBack: () => void;
  onNavigateTicket: (ticketId: string) => void;
  onNavigateMotorist: (motoristId: string) => void;
  onOpenLtoDesk: () => void;
  onCreateLtoTransmittal: (input: {
    ticketId: string;
    division: LtoDivision;
    category: LtoEndorsementCategory;
    summaryRemarks: string;
    transmitNow: boolean;
  }) => { transmittalId: string; status: LtoTransmittalStatus } | null;
  onUpdateLtoStatus: (
    transmittalId: string,
    nextStatus: LtoTransmittalStatus,
    feedbackNote?: string
  ) => void;
  onUpdateTicket: (
    ticketId: string,
    patch: Partial<
      Pick<
        Ticket,
        | 'subject'
        | 'status'
        | 'priority'
        | 'queueType'
        | 'channel'
        | 'assigneeId'
        | 'resolutionCode'
        | 'reopenReason'
        | 'tags'
      >
    >,
    auditReason?: string
  ) => void;
  onAddMessage: (
    ticketId: string,
    type: 'agent_reply' | 'internal_note',
    body: string,
    resolveWithCode?: ResolutionCode
  ) => void;
  onRequestAdjustment: (
    ticketId: string,
    targetType: 'trip' | 'notice',
    targetId: string,
    amountCentavos: number,
    reason: string
  ) => void;
  onDecideAdjustment: (
    ticketId: string,
    adjustmentId: string,
    decision: 'approved' | 'rejected',
    decisionNote: string
  ) => void;
  onRetryDynamicsSync: (ticketId: string) => void;
  onDeleteTicket: (ticketId: string) => void;
}

const CHANNELS: CaseChannel[] = [
  'Customer Mobile',
  'Command Center',
  'Field Officer App',
  'Toll Lane Simulator',
  'Web Portal',
  'Email',
  'Phone',
];

const RESOLUTION_CODES: ResolutionCode[] = [
  'toll_adjusted',
  'charge_confirmed',
  'notice_dismissed',
  'class_reclassified',
  'wallet_reconciled',
  'incident_resolved',
  'lane_recalibrated',
  'info_provided',
  'duplicate_merged',
];

export function TicketDetailView({
  ticket,
  motorist,
  linkedTrip,
  linkedNotice,
  linkedIncident,
  ltoTransmittal,
  relatedTickets,
  agents,
  activeAgent,
  macros,
  prevTicketId,
  nextTicketId,
  onBack,
  onNavigateTicket,
  onNavigateMotorist,
  onOpenLtoDesk,
  onCreateLtoTransmittal,
  onUpdateLtoStatus,
  onUpdateTicket,
  onAddMessage,
  onRequestAdjustment,
  onDecideAdjustment,
  onRetryDynamicsSync,
  onDeleteTicket,
}: TicketDetailViewProps) {
  const [viewMode, setViewMode] = useState<'agent' | 'customer_preview'>('agent');
  const [composerMode, setComposerMode] = useState<'agent_reply' | 'internal_note'>(
    'agent_reply'
  );
  const [draft, setDraft] = useState('');
  const [resolveCode, setResolveCode] = useState<ResolutionCode>('toll_adjusted');
  const [macroMenuOpen, setMacroMenuOpen] = useState(false);

  const [editingSubject, setEditingSubject] = useState(false);
  const [subjectValue, setSubjectValue] = useState(ticket.subject);
  const [newTag, setNewTag] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Reopen with mandatory reason state
  const [showReopenBox, setShowReopenBox] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  // Private evidence scoped viewer
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  // LTO Main Office endorsement inline form
  const [showLtoForm, setShowLtoForm] = useState(false);
  const [ltoDivision, setLtoDivision] = useState<LtoDivision>('tas_main_office');
  const [ltoCategory, setLtoCategory] =
    useState<LtoEndorsementCategory>('violation_alarm');
  const [ltoRemarks, setLtoRemarks] = useState('');

  // Monetary adjustment form state
  const [showAdjForm, setShowAdjForm] = useState(false);
  const [adjTargetType, setAdjTargetType] = useState<'trip' | 'notice'>(
    linkedTrip ? 'trip' : 'notice'
  );
  const [adjAmountPhp, setAdjAmountPhp] = useState('178.00');
  const [adjReason, setAdjReason] = useState('');

  const threadEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSubjectValue(ticket.subject);
    setEditingSubject(false);
    setConfirmDelete(false);
    setMacroMenuOpen(false);
    setShowReopenBox(false);
    setReopenReason('');
    setEvidenceOpen(false);
    setShowLtoForm(false);
    setLtoRemarks('');
    setShowAdjForm(false);
    setAdjTargetType(linkedTrip ? 'trip' : 'notice');
    if (!motorist) {
      setViewMode('agent');
    }
  }, [ticket.id, ticket.subject, linkedTrip, motorist]);

  const agentById = new Map(agents.map((a) => [a.id, a]));
  const sla = evaluateSla(ticket);
  const isTerminal = ticket.status === 'resolved' || ticket.status === 'closed';

  const handleSend = (andResolve = false) => {
    if (!draft.trim()) return;
    onAddMessage(
      ticket.id,
      composerMode,
      draft,
      andResolve ? resolveCode : undefined
    );
    setDraft('');
    setTimeout(() => {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSend(false);
    }
  };

  const handleInsertMacro = (macro: ReplyMacro) => {
    const linkedRef =
      ticket.linkedTripId ??
      ticket.linkedNoticeId ??
      ticket.linkedIncidentId ??
      ticket.linkedLaneId ??
      ticket.id;
    const interpolated = interpolateMacro(macro.body, {
      motoristName: motorist?.name ?? 'Valued Motorist',
      plateNumber: motorist?.vehicles[0]?.plateNumber ?? 'your vehicle',
      caseId: ticket.id,
      linkedRef,
      agentName: activeAgent.name,
    });
    setDraft((prev) =>
      prev.trim() ? `${prev}\n\n${interpolated}` : interpolated
    );
    setMacroMenuOpen(false);
  };

  const handleSaveSubject = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = subjectValue.trim();
    if (cleaned && cleaned !== ticket.subject) {
      onUpdateTicket(ticket.id, { subject: cleaned }, 'Updated case subject');
    } else {
      setSubjectValue(ticket.subject);
    }
    setEditingSubject(false);
  };

  const handleAddTag = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newTag.trim().toLowerCase().replace(/\s+/g, '-');
    if (!cleaned || ticket.tags.includes(cleaned)) {
      setNewTag('');
      return;
    }
    onUpdateTicket(ticket.id, { tags: [...ticket.tags, cleaned] });
    setNewTag('');
  };

  const handleStatusChange = (nextStatus: CaseStatus) => {
    if (
      (ticket.status === 'resolved' || ticket.status === 'closed') &&
      (nextStatus === 'open' || nextStatus === 'in_progress')
    ) {
      setShowReopenBox(true);
      return;
    }
    if (nextStatus === 'resolved' && !ticket.resolutionCode) {
      onUpdateTicket(
        ticket.id,
        { status: 'resolved', resolutionCode: resolveCode },
        `Resolved case with code ${resolveCode}`
      );
      return;
    }
    onUpdateTicket(ticket.id, { status: nextStatus });
  };

  const handleReopenSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!reopenReason.trim()) return;
    onUpdateTicket(
      ticket.id,
      {
        status: 'in_progress',
        reopenReason: reopenReason.trim(),
      },
      `Reopened case: ${reopenReason.trim()}`
    );
    setShowReopenBox(false);
    setReopenReason('');
  };

  const handleAdjustmentSubmit = (e: FormEvent) => {
    e.preventDefault();
    const pesos = Number(adjAmountPhp);
    const targetId =
      adjTargetType === 'trip'
        ? linkedTrip?.id
        : linkedNotice?.id;
    if (!targetId || Number.isNaN(pesos) || pesos <= 0 || !adjReason.trim()) {
      return;
    }
    const centavos = Math.round(pesos * 100);
    onRequestAdjustment(ticket.id, adjTargetType, targetId, centavos, adjReason);
    setShowAdjForm(false);
    setAdjReason('');
  };

  const customerVisibleEntries = ticket.thread.filter(
    (entry) =>
      entry.type === 'customer_message' || entry.type === 'agent_reply'
  );

  const hiddenInternalCount = ticket.thread.filter(
    (entry) => entry.type === 'internal_note'
  ).length;

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row bg-obsidian-950 overflow-hidden">
      {/* Main Conversation & Reply Workspace */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Sub-header navigation, title & Agent/Customer view switch */}
        <div className="px-6 py-4 border-b border-obsidian-700 bg-obsidian-900 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-gold-300 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Queue</span>
            </button>

            <div className="flex items-center gap-3">
              {/* Functional view toggle: proves Section 4.5 Exit Test */}
              {motorist ? (
                <div
                  role="group"
                  aria-label="Conversation perspective"
                  className="flex items-center gap-0.5 p-0.5 bg-obsidian-950 border border-obsidian-700 rounded-lg"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('agent')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewMode === 'agent'
                        ? 'bg-obsidian-800 text-gold-300'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    Agent Workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('customer_preview')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewMode === 'customer_preview'
                        ? 'bg-obsidian-800 text-gold-300'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    Customer App View
                  </button>
                </div>
              ) : (
                <span className="text-xs font-medium text-zinc-400 whitespace-nowrap">
                  Operational Case (No Motorist Account)
                </span>
              )}

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!prevTicketId}
                  onClick={() => prevTicketId && onNavigateTicket(prevTicketId)}
                  aria-label="Previous case"
                  className="p-1.5 text-zinc-400 hover:text-gold-300 hover:bg-obsidian-800 rounded-md disabled:opacity-35 disabled:pointer-events-none"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!nextTicketId}
                  onClick={() => nextTicketId && onNavigateTicket(nextTicketId)}
                  aria-label="Next case"
                  className="p-1.5 text-zinc-400 hover:text-gold-300 hover:bg-obsidian-800 rounded-md disabled:opacity-35 disabled:pointer-events-none"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {editingSubject ? (
            <form onSubmit={handleSaveSubject} className="flex items-center gap-2">
              <input
                type="text"
                value={subjectValue}
                onChange={(e) => setSubjectValue(e.target.value)}
                autoFocus
                className="flex-1 h-9 px-2.5 text-base font-semibold text-zinc-100 bg-obsidian-950 border border-gold-500 rounded-md focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubjectValue(ticket.subject);
                  setEditingSubject(false);
                }}
                className="px-3 py-1.5 text-xs font-medium text-zinc-300 bg-obsidian-800 rounded-md"
              >
                Cancel
              </button>
            </form>
          ) : (
            <h1
              onClick={() => setEditingSubject(true)}
              title="Click to edit case subject"
              className="text-lg font-semibold text-zinc-100 leading-snug cursor-text hover:text-gold-300 transition-colors"
            >
              {ticket.subject}
            </h1>
          )}

          {/* Unboxed metadata strip */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
            <span className="font-mono font-medium text-gold-300">
              {ticket.id}
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="font-mono text-zinc-400">
              v{ticket.version}
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className={`font-medium ${getSourceAppTextClass(ticket.sourceApp)}`}>
              {SOURCE_APP_LABELS[ticket.sourceApp]}
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span>{QUEUE_TYPE_LABELS[ticket.queueType]}</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span title={formatUtcCompact(ticket.createdAtUtc)}>
              Opened {formatManilaTime(ticket.createdAtUtc)}
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className={`font-mono tabular-nums ${sla.textClass}`}>
              {sla.label}
            </span>
            {ticket.resolutionCode && (
              <>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="text-emerald-400 font-medium">
                  Resolution: {RESOLUTION_CODE_LABELS[ticket.resolutionCode]}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Customer Preview Notice Banner */}
        {viewMode === 'customer_preview' && (
          <div className="px-6 py-2.5 bg-gold-950 border-b border-gold-500/35 flex flex-wrap items-center justify-between gap-2 text-xs text-gold-200 shrink-0">
            <span>
              Customer Mobile timeline preview for {motorist?.name ?? 'Motorist'} —{' '}
              {hiddenInternalCount} internal CRM{' '}
              {hiddenInternalCount === 1 ? 'note is' : 'notes are'} strictly restricted and hidden from this view.
            </span>
            <button
              type="button"
              onClick={() => setViewMode('agent')}
              className="font-medium text-gold-300 hover:text-gold-200 underline underline-offset-2 whitespace-nowrap"
            >
              Return to Agent Workspace
            </button>
          </div>
        )}

        {/* Reopen Reason Prompt (Enforced by Section 3/4 state machine) */}
        {showReopenBox && (
          <form
            onSubmit={handleReopenSubmit}
            className="px-6 py-3.5 bg-gold-950 border-b border-gold-500/35 flex flex-wrap items-center gap-3 shrink-0"
          >
            <div className="text-xs font-medium text-gold-200">
              Reopen requires an audit reason:
            </div>
            <input
              type="text"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. Motorist submitted updated lane entry receipt"
              required
              autoFocus
              className="flex-1 min-w-[220px] h-8 px-2.5 text-xs bg-obsidian-900 border border-gold-500/40 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-400"
            />
            <button
              type="submit"
              className="h-8 px-3 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md whitespace-nowrap"
            >
              Confirm Reopen
            </button>
            <button
              type="button"
              onClick={() => setShowReopenBox(false)}
              className="h-8 px-2.5 text-xs font-medium text-zinc-300 bg-obsidian-900 border border-obsidian-700 rounded-md"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Chronological Thread */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 bg-obsidian-950">
          {viewMode === 'customer_preview' ? (
            <>
              <div className="rounded-lg border border-obsidian-700 bg-obsidian-900 p-4 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-gold-300">
                    Case {ticket.id}
                  </span>
                  <span className="font-medium text-zinc-200">
                    {STATUS_LABELS[ticket.status]}
                  </span>
                </div>
                <div className="text-zinc-400">
                  Linked reference:{' '}
                  <span className="font-mono text-zinc-200">
                    {ticket.linkedTripId ??
                      ticket.linkedNoticeId ??
                      ticket.linkedIncidentId ??
                      'General Account Inquiry'}
                  </span>
                </div>
                {ticket.resolutionCode && (
                  <div className="pt-1 text-emerald-400 font-medium">
                    Public Decision: {RESOLUTION_CODE_LABELS[ticket.resolutionCode]}
                  </div>
                )}
              </div>

              {customerVisibleEntries.map((entry) => {
                const isAgent = entry.type === 'agent_reply';
                return (
                  <article
                    key={entry.id}
                    className={`rounded-lg border p-4 ${
                      isAgent
                        ? 'bg-gold-950/50 border-gold-500/30'
                        : 'bg-obsidian-900 border-obsidian-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-2">
                      <span className="font-semibold text-zinc-100">
                        {isAgent ? 'WestPass.AI Support' : entry.authorName}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                        {formatManilaTime(entry.createdAtUtc)}
                      </span>
                    </div>
                    <p className="text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed">
                      {entry.body}
                    </p>
                  </article>
                );
              })}

              {ticket.adjustments
                .filter((a) => a.status === 'approved')
                .map((adj) => (
                  <div
                    key={adj.id}
                    className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-4 text-xs space-y-1"
                  >
                    <div className="font-semibold text-emerald-300">
                      Simulated Test Wallet Credit Approved —{' '}
                      <span className="font-mono tabular-nums">
                        {formatPhpFromCentavos(adj.amountCentavos)}
                      </span>
                    </div>
                    <div className="text-emerald-200/90">
                      Reference: <span className="font-mono">{adj.walletRef}</span> ·
                      Applied to {adj.targetId}
                    </div>
                  </div>
                ))}
            </>
          ) : (
            ticket.thread.map((entry) => {
              if (entry.type === 'system_event') {
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-4 py-1.5 px-2 text-xs text-zinc-400"
                  >
                    <span>{entry.body}</span>
                    <span
                      title={formatUtcCompact(entry.createdAtUtc)}
                      className="font-mono text-[11px] tabular-nums text-zinc-500 whitespace-nowrap shrink-0"
                    >
                      {formatManilaTime(entry.createdAtUtc)}
                    </span>
                  </div>
                );
              }

              const isInternal = entry.type === 'internal_note';
              const isAgent = entry.type === 'agent_reply' || isInternal;
              const agent = isAgent ? agentById.get(entry.authorId) : undefined;

              return (
                <article
                  key={entry.id}
                  className={`rounded-lg border p-4 ${
                    isInternal
                      ? 'bg-gold-950/70 border-gold-500/35'
                      : isAgent
                      ? 'bg-obsidian-850 border-obsidian-700'
                      : 'bg-obsidian-900 border-obsidian-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AgentAvatar
                        name={entry.authorName}
                        avatarUrl={agent?.avatarUrl}
                        size="sm"
                      />
                      <div className="flex flex-wrap items-center gap-x-2 text-xs min-w-0">
                        <span className="font-semibold text-zinc-100 truncate">
                          {entry.authorName}
                        </span>
                        <span aria-hidden="true" className="text-zinc-600">
                          ·
                        </span>
                        {isInternal ? (
                          <span className="inline-flex items-center gap-1 font-medium text-gold-300">
                            <Lock className="w-3 h-3" />
                            <span>Internal Note (CRM Only)</span>
                          </span>
                        ) : isAgent ? (
                          <span className="text-zinc-400">
                            Public Reply (Visible in Customer App)
                          </span>
                        ) : (
                          <span className="text-zinc-400">
                            Motorist ({motorist?.accountType ?? 'Customer'})
                          </span>
                        )}
                      </div>
                    </div>

                    <time
                      dateTime={entry.createdAtUtc}
                      title={formatUtcCompact(entry.createdAtUtc)}
                      className="font-mono text-[11px] tabular-nums text-zinc-500 whitespace-nowrap shrink-0"
                    >
                      {formatManilaTime(entry.createdAtUtc)}
                    </time>
                  </div>

                  <div className="text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap pl-8">
                    {entry.body}
                  </div>
                </article>
              );
            })
          )}
          <div ref={threadEndRef} />
        </div>

        {/* Agent Composer (only shown in Agent Workspace mode) */}
        {viewMode === 'agent' && (
          <div
            className={`px-6 py-4 border-t border-obsidian-700 shrink-0 transition-colors ${
              composerMode === 'internal_note' ? 'bg-gold-950/40' : 'bg-obsidian-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-1 p-0.5 bg-obsidian-950 border border-obsidian-700 rounded-lg">
                <button
                  type="button"
                  onClick={() => setComposerMode('agent_reply')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    composerMode === 'agent_reply'
                      ? 'bg-obsidian-800 text-gold-300'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  Public Reply
                </button>
                <button
                  type="button"
                  onClick={() => setComposerMode('internal_note')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                    composerMode === 'internal_note'
                      ? 'bg-gold-500/20 text-gold-300'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  <Lock className="w-3 h-3" />
                  <span>Internal Note</span>
                </button>
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMacroMenuOpen((o) => !o)}
                  className="px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-gold-300 hover:bg-obsidian-800 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Insert Template</span>
                </button>

                {macroMenuOpen && (
                  <div className="absolute right-0 bottom-full mb-1.5 w-72 bg-obsidian-850 border border-obsidian-700 rounded-lg shadow-2xl py-1.5 z-20">
                    <div className="px-3 py-1 text-[11px] font-medium text-zinc-500">
                      Insert WestPass.AI template
                    </div>
                    <div className="max-h-56 overflow-y-auto">
                      {macros.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleInsertMacro(m)}
                          className="w-full px-3 py-2 text-left hover:bg-obsidian-800"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-zinc-100 truncate">
                              {m.title}
                            </span>
                            <span className="font-mono text-[11px] text-gold-400 shrink-0">
                              {m.shortcode}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <textarea
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder={
                composerMode === 'internal_note'
                  ? 'Internal CRM note — strictly restricted from Customer Mobile timeline...'
                  : `Public reply to ${motorist?.name ?? 'motorist'} (publishes to Customer Mobile)...`
              }
              className={`w-full px-3.5 py-2.5 text-sm rounded-lg border text-zinc-100 placeholder:text-zinc-500 focus:outline-none resize-none ${
                composerMode === 'internal_note'
                  ? 'bg-obsidian-950 border-gold-500/45 focus:border-gold-400'
                  : 'bg-obsidian-950 border-obsidian-700 focus:border-gold-500'
              }`}
            />

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                {composerMode === 'agent_reply' && !isTerminal ? (
                  <>
                    <label htmlFor="resolve-code" className="whitespace-nowrap">
                      Resolution code:
                    </label>
                    <select
                      id="resolve-code"
                      value={resolveCode}
                      onChange={(e) =>
                        setResolveCode(e.target.value as ResolutionCode)
                      }
                      className="h-8 px-2 text-xs bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-200"
                    >
                      {RESOLUTION_CODES.map((code) => (
                        <option key={code} value={code}>
                          {RESOLUTION_CODE_LABELS[code]}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <span>
                    {composerMode === 'internal_note'
                      ? 'Restricted to CRM — never exposed to motorist'
                      : `Acting as ${activeAgent.name}`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {composerMode === 'agent_reply' && !isTerminal && (
                  <button
                    type="button"
                    disabled={!draft.trim()}
                    onClick={() => handleSend(true)}
                    className="px-3.5 py-2 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 rounded-lg hover:bg-obsidian-800 hover:border-gold-500/40 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
                  >
                    Reply &amp; Resolve
                  </button>
                )}
                <button
                  type="button"
                  disabled={!draft.trim()}
                  onClick={() => handleSend(false)}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap ${
                    composerMode === 'internal_note'
                      ? 'text-gold-200 bg-obsidian-800 border border-gold-500/50 hover:bg-gold-950'
                      : 'text-obsidian-950 bg-gold-500 hover:bg-gold-400'
                  }`}
                >
                  {composerMode === 'internal_note' ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {composerMode === 'internal_note'
                      ? 'Save Internal Note'
                      : 'Send Public Reply'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right WestPass.AI Operations & CRM Inspector */}
      <aside className="w-full lg:w-88 xl:w-96 border-t lg:border-t-0 lg:border-l border-obsidian-700 bg-obsidian-900 overflow-y-auto shrink-0 divide-y divide-obsidian-700">
        {/* Case Properties */}
        <section className="p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-zinc-100">
              Case Properties
            </h2>
            {isTerminal && (
              <button
                type="button"
                onClick={() => setShowReopenBox(true)}
                className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reopen</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Status</label>
              <select
                value={ticket.status}
                onChange={(e) =>
                  handleStatusChange(e.target.value as CaseStatus)
                }
                className="w-full h-9 px-2.5 text-xs font-medium bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting_customer">Waiting for Customer</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Priority
              </label>
              <select
                value={ticket.priority}
                onChange={(e) =>
                  onUpdateTicket(ticket.id, {
                    priority: e.target.value as CasePriority,
                  })
                }
                className="w-full h-9 px-2.5 text-xs font-medium bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Owner</label>
            <select
              value={ticket.assigneeId ?? ''}
              onChange={(e) =>
                onUpdateTicket(ticket.id, {
                  assigneeId: e.target.value || null,
                })
              }
              className="w-full h-9 px-2.5 text-xs font-medium bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
            >
              <option value="">Unassigned</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} — {a.role}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Queue</label>
              <select
                value={ticket.queueType}
                onChange={(e) =>
                  onUpdateTicket(ticket.id, {
                    queueType: e.target.value as CaseQueueType,
                  })
                }
                className="w-full h-9 px-2.5 text-xs font-medium bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="toll_dispute">Toll Dispute</option>
                <option value="violation_appeal">Violation Appeal</option>
                <option value="field_incident">Field Incident</option>
                <option value="lane_anomaly">Lane Anomaly</option>
                <option value="general_support">General Support</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Channel</label>
              <select
                value={ticket.channel}
                onChange={(e) =>
                  onUpdateTicket(ticket.id, {
                    channel: e.target.value as CaseChannel,
                  })
                }
                className="w-full h-9 px-2.5 text-xs font-medium bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                {CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Traceability & Dynamics 365 Mapping */}
          <dl className="pt-2 space-y-1.5 text-xs border-t border-obsidian-800">
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-400">Source App</dt>
              <dd className={`font-medium ${getSourceAppTextClass(ticket.sourceApp)}`}>
                {SOURCE_APP_LABELS[ticket.sourceApp]}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-400">API Contract</dt>
              <dd className="font-mono text-[11px] text-zinc-300 truncate max-w-[180px]">
                {ticket.sourceEndpoint}
              </dd>
            </div>
            {ticket.linkedLaneId && (
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Lane ID</dt>
                <dd className="font-mono text-zinc-200">{ticket.linkedLaneId}</dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-400">Correlation ID</dt>
              <dd className="font-mono text-zinc-300">{ticket.correlationId}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-400">Request ID</dt>
              <dd className="font-mono text-zinc-300 truncate max-w-[170px]">
                {ticket.requestId}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-400">D365 Case ID</dt>
              <dd className="font-mono text-zinc-300">
                {ticket.dynamicsSync.externalCaseId}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-400">D365 Status</dt>
              <dd className="text-zinc-300 text-right">
                {DYNAMICS_STATUS_MAP[ticket.status]}
              </dd>
            </div>
            {ticket.dynamicsSync.syncState !== 'synced' && (
              <div className="pt-1.5 flex items-center justify-between gap-2">
                <span className="text-gold-400 font-medium">
                  Sync retry queued (#{ticket.dynamicsSync.retryCount})
                </span>
                <button
                  type="button"
                  onClick={() => onRetryDynamicsSync(ticket.id)}
                  className="text-gold-300 hover:text-gold-200 font-medium inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry Now</span>
                </button>
              </div>
            )}
          </dl>

          {/* Tags */}
          <div className="pt-2 border-t border-obsidian-800">
            <div className="text-xs text-zinc-400 mb-1.5">Tags</div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs mb-2">
              {ticket.tags.length === 0 ? (
                <span className="text-zinc-500">No tags</span>
              ) : (
                ticket.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 font-mono text-xs text-zinc-300"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTicket(ticket.id, {
                          tags: ticket.tags.filter((t) => t !== tag),
                        })
                      }
                      aria-label={`Remove tag ${tag}`}
                      className="text-zinc-500 hover:text-red-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
            <form onSubmit={handleAddTag} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="Add tag..."
                className="flex-1 h-8 px-2.5 text-xs bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
              <button
                type="submit"
                aria-label="Add tag"
                className="h-8 px-2.5 text-xs text-zinc-200 bg-obsidian-850 border border-obsidian-700 hover:border-gold-500/40 hover:text-gold-300 rounded-md inline-flex items-center"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </section>

        {/* Linked Trip Context (Visible Simulation Label per PDF p.1) */}
        {linkedTrip && (
          <section className="p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-zinc-100">
                Linked Trip
              </h2>
              <span className="font-mono text-[11px] text-gold-400 font-medium">
                Simulated Charge
              </span>
            </div>
            <div className="text-xs">
              <div className="font-mono font-semibold text-gold-300">
                {linkedTrip.id} · {linkedTrip.corridor}
              </div>
              <div className="text-zinc-400 mt-0.5">
                {linkedTrip.entryPlaza} → {linkedTrip.exitPlaza}
              </div>
            </div>
            <dl className="space-y-1 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Charge</dt>
                <dd className="font-mono font-semibold tabular-nums text-zinc-100">
                  {formatPhpFromCentavos(linkedTrip.amountCentavos)} ({linkedTrip.status})
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Toll Class / Plate</dt>
                <dd className="font-mono text-zinc-200">
                  Class {linkedTrip.tollClass} · {linkedTrip.plateNumber}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Test Tariff</dt>
                <dd className="font-mono text-[11px] text-zinc-300">
                  {linkedTrip.tariffVersion}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Debit Ref</dt>
                <dd className="font-mono text-[11px] text-zinc-300">
                  {linkedTrip.debitRef}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Exit Time</dt>
                <dd className="font-mono tabular-nums text-zinc-300">
                  {formatManilaTime(linkedTrip.exitAtUtc)}
                </dd>
              </div>
            </dl>
          </section>
        )}

        {/* Linked Simulated Violation Notice + Private Evidence Access */}
        {linkedNotice && (
          <section className="p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-zinc-100">
                Linked Violation Notice
              </h2>
              <span className="font-mono text-[11px] text-gold-400 font-medium">
                Simulated Test Notice
              </span>
            </div>
            <div className="text-xs">
              <div className="font-mono font-semibold text-gold-300">
                {linkedNotice.id} · {linkedNotice.plaza}
              </div>
              <div className="text-zinc-400 mt-0.5">{linkedNotice.reason}</div>
            </div>
            <dl className="space-y-1 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Observation / Lane</dt>
                <dd className="font-mono text-zinc-200">
                  {linkedNotice.observationId} ({linkedNotice.laneId})
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">OCR Read / Confidence</dt>
                <dd className="font-mono tabular-nums text-zinc-100">
                  {linkedNotice.plateRead} · {Math.round(linkedNotice.confidence * 100)}%
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Capture vs Ingestion</dt>
                <dd className="font-mono text-[11px] tabular-nums text-zinc-300 text-right">
                  {formatManilaTime(linkedNotice.capturedAtUtc)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Review Decision</dt>
                <dd className="font-medium text-zinc-100">
                  {linkedNotice.reviewDecision} ({linkedNotice.reviewerName})
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Test Penalty</dt>
                <dd className="font-mono font-semibold tabular-nums text-gold-300">
                  {formatPhpFromCentavos(linkedNotice.penaltyCentavos)}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => setEvidenceOpen((v) => !v)}
              className="w-full py-1.5 px-3 text-xs font-medium text-gold-300 bg-obsidian-850 hover:bg-obsidian-800 border border-gold-500/35 rounded-md inline-flex items-center justify-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>
                {evidenceOpen
                  ? 'Hide Scoped Private Evidence'
                  : `Inspect Private Evidence (${linkedNotice.evidenceId})`}
              </span>
            </button>

            {evidenceOpen && (
              <div className="p-3 rounded-lg border border-gold-500/30 bg-obsidian-950 text-zinc-100 space-y-2 text-xs">
                <div className="flex items-center justify-between text-[11px] font-mono text-gold-400">
                  <span>SIMULATED LANE CAPTURE</span>
                  <span>TTL 5m · Scoped Access</span>
                </div>
                {/* Crisp technical capture frame schematic */}
                <div className="rounded border border-obsidian-700 bg-black p-3 font-mono text-center space-y-1">
                  <div className="text-[10px] text-zinc-400">
                    {linkedNotice.laneId} · IR SHUTTER FRAME
                  </div>
                  <div className="text-lg font-semibold tracking-widest text-gold-300">
                    {linkedNotice.plateRead}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    RFID: {linkedNotice.rfidRead ?? 'NO TAG READ'} · CONF{' '}
                    {(linkedNotice.confidence * 100).toFixed(0)}% · CLASS{' '}
                    {linkedNotice.reportedClass}
                  </div>
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  {linkedNotice.evidenceSummary}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Linked Field Dispatch Incident (Separate from validity per PDF p.2) */}
        {linkedIncident && (
          <section className="p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-zinc-100">
                Linked Dispatch Incident
              </h2>
              <span className="font-mono text-[11px] text-zinc-400">
                {linkedIncident.status}
              </span>
            </div>
            <div className="text-xs text-zinc-200 font-medium">
              {linkedIncident.id} · {linkedIncident.locationLabel}
            </div>
            <div className="text-xs text-zinc-400">
              {linkedIncident.officerName} ({linkedIncident.unitCallsign}) ·{' '}
              {linkedIncident.evidenceCount} field photos
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              {linkedIncident.summary}
            </p>
          </section>
        )}

        {/* Monetary Adjustment Workflow (Section 4.5.2) */}
        {(linkedTrip || linkedNotice) && (
          <section className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-zinc-100">
                Monetary Adjustments
              </h2>
              <button
                type="button"
                onClick={() => setShowAdjForm((v) => !v)}
                className="text-xs font-medium text-gold-400 hover:text-gold-300"
              >
                {showAdjForm ? 'Cancel' : '+ Request Credit'}
              </button>
            </div>

            {showAdjForm && (
              <form
                onSubmit={handleAdjustmentSubmit}
                className="p-3 bg-obsidian-950 border border-obsidian-700 rounded-lg space-y-2.5 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-zinc-400 mb-1">Target</label>
                    <select
                      value={adjTargetType}
                      onChange={(e) =>
                        setAdjTargetType(e.target.value as 'trip' | 'notice')
                      }
                      className="w-full h-8 px-2 bg-obsidian-900 border border-obsidian-700 rounded-md text-zinc-100"
                    >
                      {linkedTrip && (
                        <option value="trip">{linkedTrip.id}</option>
                      )}
                      {linkedNotice && (
                        <option value="notice">{linkedNotice.id}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-zinc-400 mb-1">
                      Amount (PHP)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={adjAmountPhp}
                      onChange={(e) => setAdjAmountPhp(e.target.value)}
                      required
                      className="w-full h-8 px-2 font-mono tabular-nums bg-obsidian-900 border border-obsidian-700 rounded-md text-zinc-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">
                    Adjustment Reason
                  </label>
                  <input
                    type="text"
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value)}
                    placeholder="Tariff reclassification or misread waiver..."
                    required
                    className="w-full h-8 px-2 bg-obsidian-900 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md"
                >
                  Submit to Review Workflow
                </button>
              </form>
            )}

            {ticket.adjustments.length === 0 ? (
              <p className="text-xs text-zinc-400">
                No toll credits or waivers requested on this case.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {ticket.adjustments.map((adj) => (
                  <li
                    key={adj.id}
                    className="p-3 rounded-lg border border-obsidian-700 bg-obsidian-950 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold tabular-nums text-gold-300">
                        {formatPhpFromCentavos(adj.amountCentavos)}
                      </span>
                      <span
                        className={
                          adj.status === 'approved'
                            ? 'text-emerald-400 font-medium'
                            : adj.status === 'rejected'
                            ? 'text-red-400 font-medium'
                            : 'text-gold-400 font-medium'
                        }
                      >
                        {adj.status === 'pending_approval'
                          ? 'Awaiting Supervisor'
                          : adj.status === 'approved'
                          ? 'Approved & Credited'
                          : 'Rejected'}
                      </span>
                    </div>
                    <div className="text-zinc-300">{adj.reason}</div>
                    <div className="text-[11px] text-zinc-400">
                      {adj.id} · Target {adj.targetId} · Requested by{' '}
                      {adj.requestedBy}
                    </div>
                    {adj.walletRef && (
                      <div className="font-mono text-[11px] text-emerald-400">
                        Wallet Credit Ref: {adj.walletRef}
                      </div>
                    )}

                    {adj.status === 'pending_approval' && (
                      <div className="pt-1.5">
                        {activeAgent.canApproveAdjustments ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onDecideAdjustment(
                                  ticket.id,
                                  adj.id,
                                  'approved',
                                  'Verified against lane telemetry and test tariff.'
                                )
                              }
                              className="flex-1 py-1.5 px-2.5 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md inline-flex items-center justify-center gap-1"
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
                                  'Charge matches verified toll class.'
                                )
                              }
                              className="py-1.5 px-2.5 text-xs font-medium text-red-400 bg-obsidian-900 border border-red-500/35 hover:bg-red-500/10 rounded-md"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-start gap-1.5 text-[11px] text-gold-400">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>
                              Switch to a Supervisor role in the sidebar to approve monetary adjustments.
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* LTO Main Office Endorsement / Transmittal */}
        <section className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-zinc-100">
              LTO Main Office Transmittal
            </h2>
            {ltoTransmittal ? (
              <button
                type="button"
                onClick={onOpenLtoDesk}
                className="text-xs font-medium text-gold-400 hover:text-gold-300"
              >
                Open LTO Desk
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowLtoForm((v) => !v)}
                className="text-xs font-medium text-gold-400 hover:text-gold-300"
              >
                {showLtoForm ? 'Cancel' : '+ Send to LTO'}
              </button>
            )}
          </div>

          {ltoTransmittal ? (
            <div className="p-3 rounded-lg border border-obsidian-700 bg-obsidian-950 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-gold-300">
                  {ltoTransmittal.id}
                </span>
                <span className={getLtoStatusTextClass(ltoTransmittal.status)}>
                  {LTO_STATUS_LABELS[ltoTransmittal.status]}
                </span>
              </div>
              <div className="text-zinc-200 font-medium">
                {LTO_DIVISION_SHORT[ltoTransmittal.division]}
              </div>
              <div className="text-zinc-400">
                {LTO_CATEGORY_LABELS[ltoTransmittal.category]}
              </div>
              <p className="text-zinc-300 leading-relaxed">
                {ltoTransmittal.summaryRemarks}
              </p>
              <dl className="pt-1.5 border-t border-obsidian-800 space-y-1 text-[11px]">
                {ltoTransmittal.batchId && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-zinc-400">Batch ID</dt>
                    <dd className="font-mono text-zinc-300">
                      {ltoTransmittal.batchId}
                    </dd>
                  </div>
                )}
                {ltoTransmittal.ltoReceivingRef && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-zinc-400">East Ave. Ref</dt>
                    <dd className="font-mono text-emerald-400 font-medium">
                      {ltoTransmittal.ltoReceivingRef}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-400">Attachments</dt>
                  <dd className="font-mono text-zinc-300">
                    {ltoTransmittal.includedAttachments.length} files (no internal notes)
                  </dd>
                </div>
              </dl>

              {ltoTransmittal.status === 'queued' && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLtoStatus(
                      ltoTransmittal.id,
                      'submitted',
                      'Transmitted from case workspace to LTO Main Office, East Avenue.'
                    )
                  }
                  className="w-full mt-1 py-1.5 px-3 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md"
                >
                  Transmit Now to LTO Main Office
                </button>
              )}

              {ltoTransmittal.status === 'submitted' && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLtoStatus(
                      ltoTransmittal.id,
                      'acknowledged',
                      'Stamped received by LTO Main Office Receiving Desk (East Ave.).'
                    )
                  }
                  className="w-full mt-1 py-1.5 px-3 text-xs font-medium text-emerald-300 bg-emerald-950/40 border border-emerald-500/35 hover:bg-emerald-950/70 rounded-md"
                >
                  Record LTO Main Office Acknowledgment
                </button>
              )}
            </div>
          ) : showLtoForm ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!ltoRemarks.trim()) return;
                onCreateLtoTransmittal({
                  ticketId: ticket.id,
                  division: ltoDivision,
                  category: ltoCategory,
                  summaryRemarks: ltoRemarks,
                  transmitNow: true,
                });
                setShowLtoForm(false);
                setLtoRemarks('');
              }}
              className="p-3 bg-obsidian-950 border border-obsidian-700 rounded-lg space-y-2.5 text-xs"
            >
              <div className="text-[11px] text-zinc-400">
                Recipient: LTO Main Office — East Avenue, Diliman, Quezon City
              </div>
              <div>
                <label className="block text-zinc-300 mb-1">
                  LTO Main Office Division
                </label>
                <select
                  value={ltoDivision}
                  onChange={(e) =>
                    setLtoDivision(e.target.value as LtoDivision)
                  }
                  className="w-full h-8 px-2 bg-obsidian-900 border border-obsidian-700 rounded-md text-zinc-100"
                >
                  <option value="tas_main_office">
                    {LTO_DIVISION_LABELS.tas_main_office}
                  </option>
                  <option value="les_main_office">
                    {LTO_DIVISION_LABELS.les_main_office}
                  </option>
                  <option value="operations_ltms">
                    {LTO_DIVISION_LABELS.operations_ltms}
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-zinc-300 mb-1">
                  Endorsement Category
                </label>
                <select
                  value={ltoCategory}
                  onChange={(e) =>
                    setLtoCategory(e.target.value as LtoEndorsementCategory)
                  }
                  className="w-full h-8 px-2 bg-obsidian-900 border border-obsidian-700 rounded-md text-zinc-100"
                >
                  <option value="violation_alarm">
                    {LTO_CATEGORY_LABELS.violation_alarm}
                  </option>
                  <option value="unpaid_toll_evasion">
                    {LTO_CATEGORY_LABELS.unpaid_toll_evasion}
                  </option>
                  <option value="plate_verification">
                    {LTO_CATEGORY_LABELS.plate_verification}
                  </option>
                  <option value="roadside_incident_report">
                    {LTO_CATEGORY_LABELS.roadside_incident_report}
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-zinc-300 mb-1">
                  Endorsement Remarks
                </label>
                <textarea
                  rows={2}
                  required
                  value={ltoRemarks}
                  onChange={(e) => setLtoRemarks(e.target.value)}
                  placeholder="Summary for LTO Main Office desk (internal CRM notes excluded)..."
                  className="w-full px-2 py-1.5 bg-obsidian-900 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 py-1.5 px-2.5 text-xs font-semibold text-obsidian-950 bg-gold-500 hover:bg-gold-400 rounded-md whitespace-nowrap"
                >
                  Send to LTO Now
                </button>
                <button
                  type="button"
                  disabled={!ltoRemarks.trim()}
                  onClick={() => {
                    if (!ltoRemarks.trim()) return;
                    onCreateLtoTransmittal({
                      ticketId: ticket.id,
                      division: ltoDivision,
                      category: ltoCategory,
                      summaryRemarks: ltoRemarks,
                      transmitNow: false,
                    });
                    setShowLtoForm(false);
                    setLtoRemarks('');
                  }}
                  className="py-1.5 px-2.5 text-xs font-medium text-zinc-200 bg-obsidian-900 border border-obsidian-700 hover:bg-obsidian-800 rounded-md disabled:opacity-40 whitespace-nowrap"
                >
                  Queue Only
                </button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-zinc-400">
              Not yet endorsed to LTO Main Office (East Avenue, Quezon City).
            </p>
          )}
        </section>

        {/* Motorist Profile Context */}
        {motorist && (
          <section className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-zinc-100">Motorist</h2>
              <button
                type="button"
                onClick={() => onNavigateMotorist(motorist.id)}
                className="text-xs font-medium text-gold-400 hover:text-gold-300"
              >
                Open profile
              </button>
            </div>
            <div>
              <div className="text-sm font-semibold text-zinc-100">
                {motorist.name}
              </div>
              <div className="text-xs text-zinc-400">
                {motorist.fleetName
                  ? `${motorist.fleetName} (Fleet)`
                  : 'Individual Account'}
              </div>
            </div>
            <dl className="space-y-1 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Test Wallet</dt>
                <dd className="font-mono font-semibold tabular-nums text-gold-300">
                  {formatPhpFromCentavos(motorist.walletBalanceCentavos)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Plates</dt>
                <dd className="font-mono text-zinc-200 text-right">
                  {motorist.vehicles.map((v) => v.plateNumber).join(', ')}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Email</dt>
                <dd className="text-zinc-300 truncate">{motorist.email}</dd>
              </div>
            </dl>

            {relatedTickets.length > 0 && (
              <div className="pt-3 border-t border-obsidian-800">
                <div className="text-xs font-medium text-zinc-400 mb-2">
                  Other cases for {motorist.name}
                </div>
                <ul className="space-y-2">
                  {relatedTickets.map((rel) => (
                    <li key={rel.id}>
                      <button
                        type="button"
                        onClick={() => onNavigateTicket(rel.id)}
                        className="w-full text-left group"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-gold-400">
                            {rel.id}
                          </span>
                          <span className="text-[11px] text-zinc-400">
                            {STATUS_LABELS[rel.status]}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-zinc-200 group-hover:text-gold-300 truncate">
                          {rel.subject}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Delete Case */}
        <section className="p-5">
          {confirmDelete ? (
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">
                Remove {ticket.id} from the synthetic test pack?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onDeleteTicket(ticket.id)}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-md"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-300 bg-obsidian-800 hover:bg-obsidian-700 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="text-xs font-medium text-red-400 hover:text-red-300 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete case</span>
            </button>
          )}
        </section>
      </aside>
    </div>
  );
}
