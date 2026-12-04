import { RefreshCw, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { CreateCaseInput, CreateCaseResult } from '../hooks/useCrmStore';
import {
  Agent,
  CaseChannel,
  CasePriority,
  CaseQueueType,
  DispatchIncidentRecord,
  Motorist,
  SourceApp,
  Ticket,
  TripRecord,
  ViolationNoticeRecord,
} from '../types/crm';
import {
  formatPhpFromCentavos,
  SLA_HOURS_BY_PRIORITY,
  SOURCE_APP_ENDPOINTS,
  SOURCE_APP_LABELS,
} from '../utils/formatters';

interface NewTicketModalProps {
  open: boolean;
  motorists: Motorist[];
  trips: TripRecord[];
  notices: ViolationNoticeRecord[];
  incidents: DispatchIncidentRecord[];
  agents: Agent[];
  existingTickets: Ticket[];
  defaults?: {
    sourceApp?: SourceApp;
    motoristId?: string | null;
    queueType?: CaseQueueType;
    linkedTripId?: string | null;
    linkedNoticeId?: string | null;
    linkedIncidentId?: string | null;
    linkedLaneId?: string | null;
    subject?: string;
  };
  onClose: () => void;
  onSubmit: (input: CreateCaseInput) => CreateCaseResult;
  onOpenExistingCase: (ticketId: string) => void;
}

const SOURCE_APPS: SourceApp[] = [
  'customer_mobile',
  'command_center',
  'field_officer_app',
  'toll_lane_simulator',
  'crm_direct',
];

const SOURCE_DEFAULT_CHANNEL: Record<SourceApp, CaseChannel> = {
  customer_mobile: 'Customer Mobile',
  command_center: 'Command Center',
  field_officer_app: 'Field Officer App',
  toll_lane_simulator: 'Toll Lane Simulator',
  crm_direct: 'Web Portal',
};

const CHANNELS: CaseChannel[] = [
  'Customer Mobile',
  'Command Center',
  'Field Officer App',
  'Toll Lane Simulator',
  'Web Portal',
  'Email',
  'Phone',
];
const PRIORITIES: CasePriority[] = ['urgent', 'high', 'medium', 'low'];

function generateRequestId(): string {
  return `req_wp_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function NewTicketModal({
  open,
  motorists,
  trips,
  notices,
  incidents,
  agents,
  existingTickets,
  defaults,
  onClose,
  onSubmit,
  onOpenExistingCase,
}: NewTicketModalProps) {
  const [sourceApp, setSourceApp] = useState<SourceApp>(
    defaults?.sourceApp || 'customer_mobile'
  );
  const [motoristId, setMotoristId] = useState(
    defaults?.motoristId === null
      ? ''
      : defaults?.motoristId || motorists[0]?.id || ''
  );
  const [queueType, setQueueType] = useState<CaseQueueType>(
    defaults?.queueType || 'toll_dispute'
  );
  const [linkedTripId, setLinkedTripId] = useState<string>(
    defaults?.linkedTripId || ''
  );
  const [linkedNoticeId, setLinkedNoticeId] = useState<string>(
    defaults?.linkedNoticeId || ''
  );
  const [linkedIncidentId, setLinkedIncidentId] = useState<string>(
    defaults?.linkedIncidentId || ''
  );
  const [linkedLaneId, setLinkedLaneId] = useState<string>(
    defaults?.linkedLaneId || ''
  );
  const [subject, setSubject] = useState(defaults?.subject || '');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<CasePriority>('high');
  const [channel, setChannel] = useState<CaseChannel>('Customer Mobile');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [requestId, setRequestId] = useState<string>(() => generateRequestId());
  const [tagsText, setTagsText] = useState('');
  const [feedback, setFeedback] = useState<{
    kind: 'error' | 'replay';
    message: string;
    ticketId?: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      const nextSource = defaults?.sourceApp || 'customer_mobile';
      setSourceApp(nextSource);
      setMotoristId(
        defaults?.motoristId === null
          ? ''
          : defaults?.motoristId || motorists[0]?.id || ''
      );
      setQueueType(defaults?.queueType || 'toll_dispute');
      setLinkedTripId(defaults?.linkedTripId || '');
      setLinkedNoticeId(defaults?.linkedNoticeId || '');
      setLinkedIncidentId(defaults?.linkedIncidentId || '');
      setLinkedLaneId(defaults?.linkedLaneId || '');
      setSubject(defaults?.subject || '');
      setDescription('');
      setPriority('high');
      setChannel(SOURCE_DEFAULT_CHANNEL[nextSource]);
      setAssigneeId('');
      setRequestId(generateRequestId());
      setTagsText('');
      setFeedback(null);
    }
  }, [open, defaults, motorists]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const motoristTrips = motoristId
    ? trips.filter((t) => t.motoristId === motoristId)
    : [];
  const motoristNotices = motoristId
    ? notices.filter((n) => n.motoristId === motoristId)
    : notices;
  const motoristIncidents = incidents.filter(
    (i) => !motoristId || !i.motoristId || i.motoristId === motoristId
  );

  const handleLoadDuplicateTest = () => {
    const latest = existingTickets[0];
    if (!latest) return;
    setSourceApp(latest.sourceApp);
    setChannel(latest.channel);
    setMotoristId(latest.motoristId ?? '');
    setQueueType(latest.queueType);
    setLinkedTripId(latest.linkedTripId ?? '');
    setLinkedNoticeId(latest.linkedNoticeId ?? '');
    setLinkedIncidentId(latest.linkedIncidentId ?? '');
    setLinkedLaneId(latest.linkedLaneId ?? '');
    setSubject(latest.subject);
    setDescription(latest.description);
    setRequestId(latest.requestId);
    setFeedback(null);
  };

  const handleSourceAppChange = (nextSource: SourceApp) => {
    setSourceApp(nextSource);
    setChannel(SOURCE_DEFAULT_CHANNEL[nextSource]);
    if (nextSource === 'toll_lane_simulator') {
      setQueueType('lane_anomaly');
    } else if (
      nextSource === 'command_center' ||
      nextSource === 'field_officer_app'
    ) {
      setQueueType('field_incident');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setFeedback({
        kind: 'error',
        message: 'Please provide both a case subject and operational details.',
      });
      return;
    }

    const tags = tagsText
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 6);

    const result = onSubmit({
      requestId: requestId.trim(),
      sourceApp,
      subject: subject.trim(),
      description: description.trim(),
      queueType,
      priority,
      channel,
      motoristId: motoristId || null,
      linkedTripId: linkedTripId || null,
      linkedNoticeId: linkedNoticeId || null,
      linkedIncidentId: linkedIncidentId || null,
      linkedLaneId: linkedLaneId.trim() || null,
      assigneeId: assigneeId || null,
      tags,
    });

    if (result.outcome === 'created') {
      onClose();
    } else if (result.outcome === 'duplicate_replay') {
      setFeedback({
        kind: 'replay',
        message: `Idempotent Replay (200 OK): Request ID "${requestId}" already created ${result.ticketId}. Returned existing case without creating a duplicate.`,
        ticketId: result.ticketId,
      });
    } else {
      setFeedback({
        kind: 'error',
        message: result.error,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-case-title"
    >
      <div className="w-full max-w-2xl bg-obsidian-900 border border-obsidian-700 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-obsidian-700 shrink-0">
          <h2
            id="new-case-title"
            className="text-base font-semibold text-zinc-100"
          >
            Log Ticket / Incident ({SOURCE_APP_ENDPOINTS[sourceApp]})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-zinc-500 hover:text-zinc-200 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="overflow-y-auto px-6 py-5 space-y-4"
        >
          {feedback && (
            <div
              className={`px-3.5 py-2.5 text-xs rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                feedback.kind === 'replay'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                  : 'bg-red-950/60 border-red-500/40 text-red-300'
              }`}
            >
              <span>{feedback.message}</span>
              {feedback.ticketId && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenExistingCase(feedback.ticketId!);
                    onClose();
                  }}
                  className="font-semibold text-gold-300 underline underline-offset-2 whitespace-nowrap"
                >
                  Open {feedback.ticketId}
                </button>
              )}
            </div>
          )}

          {/* Idempotency Key Row (Section 3 & 4.5 Exit Test) */}
          <div className="p-3 bg-obsidian-950 border border-obsidian-700 rounded-lg space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="req-id"
                className="text-xs font-medium text-zinc-300"
              >
                Idempotency Request ID
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleLoadDuplicateTest}
                  className="text-xs font-medium text-gold-400 hover:text-gold-300"
                >
                  Load duplicate replay test
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRequestId(generateRequestId());
                    setFeedback(null);
                  }}
                  className="text-xs text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>New key</span>
                </button>
              </div>
            </div>
            <input
              id="req-id"
              type="text"
              value={requestId}
              onChange={(e) => setRequestId(e.target.value)}
              className="w-full h-8 px-2.5 text-xs font-mono bg-obsidian-900 border border-obsidian-700 rounded-md text-gold-300 focus:outline-none focus:border-gold-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="case-source-app"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Source Application
              </label>
              <select
                id="case-source-app"
                value={sourceApp}
                onChange={(e) =>
                  handleSourceAppChange(e.target.value as SourceApp)
                }
                className="w-full h-10 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                {SOURCE_APPS.map((src) => (
                  <option key={src} value={src}>
                    {SOURCE_APP_LABELS[src]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="case-queue"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Case Queue
              </label>
              <select
                id="case-queue"
                value={queueType}
                onChange={(e) => setQueueType(e.target.value as CaseQueueType)}
                className="w-full h-10 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="toll_dispute">Toll Dispute</option>
                <option value="violation_appeal">Violation Appeal</option>
                <option value="field_incident">Field Incident</option>
                <option value="lane_anomaly">Lane Anomaly</option>
                <option value="general_support">General Support</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="case-motorist"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Motorist Account
              </label>
              <select
                id="case-motorist"
                value={motoristId}
                onChange={(e) => {
                  setMotoristId(e.target.value);
                  setLinkedTripId('');
                  setLinkedNoticeId('');
                }}
                className="w-full h-10 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="">None (Operational / Lane Anomaly)</option>
                {motorists.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.vehicles[0]?.plateNumber ?? 'No plate'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="case-lane-id"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Lane ID (Optional)
              </label>
              <input
                id="case-lane-id"
                type="text"
                value={linkedLaneId}
                onChange={(e) => setLinkedLaneId(e.target.value)}
                placeholder="e.g. NLEX-BLT-L03"
                className="w-full h-10 px-3 text-sm font-mono bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
              />
            </div>
          </div>

          {/* Linked Upstream Operations Records */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                Linked Trip (Optional)
              </label>
              <select
                value={linkedTripId}
                onChange={(e) => setLinkedTripId(e.target.value)}
                className="w-full h-9 px-2.5 text-xs bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="">None</option>
                {motoristTrips.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.id} ({formatPhpFromCentavos(tr.amountCentavos)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                Linked Test Notice
              </label>
              <select
                value={linkedNoticeId}
                onChange={(e) => setLinkedNoticeId(e.target.value)}
                className="w-full h-9 px-2.5 text-xs bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="">None</option>
                {motoristNotices.map((nt) => (
                  <option key={nt.id} value={nt.id}>
                    {nt.id} ({nt.plateRead})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                Linked Incident
              </label>
              <select
                value={linkedIncidentId}
                onChange={(e) => setLinkedIncidentId(e.target.value)}
                className="w-full h-9 px-2.5 text-xs bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="">None</option>
                {motoristIncidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.id} ({inc.corridor})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="case-subject"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Subject
            </label>
            <input
              id="case-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Incorrect Class 3 charge on Balintawak–Bocaue trip"
              className="w-full h-10 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
            />
          </div>

          <div>
            <label
              htmlFor="case-desc"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Motorist Statement / Details
            </label>
            <textarea
              id="case-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the disputed toll charge, plate read discrepancy, or support request..."
              className="w-full px-3 py-2 text-sm bg-obsidian-950 border border-obsidian-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-zinc-300">
                  Priority
                </label>
                <span className="font-mono text-[11px] tabular-nums text-gold-400">
                  SLA {SLA_HOURS_BY_PRIORITY[priority]}h
                </span>
              </div>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as CasePriority)}
                className="w-full h-9 px-2.5 text-xs bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p.charAt(0).toUpperCase() + p.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Channel
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as CaseChannel)}
                className="w-full h-9 px-2.5 text-xs bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                {CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Owner
              </label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full h-9 px-2.5 text-xs bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 focus:outline-none focus:border-gold-500"
              >
                <option value="">Unassigned (Queue)</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Tags (comma separated)
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="nlex, class-mismatch, rfid"
              className="w-full h-9 px-3 text-sm bg-obsidian-950 border border-obsidian-700 rounded-md text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-gold-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-obsidian-700">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 rounded-lg hover:bg-obsidian-800 hover:border-gold-500/40 hover:text-gold-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-obsidian-950 bg-gold-500 rounded-lg hover:bg-gold-400 transition-colors"
            >
              Submit Case
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
