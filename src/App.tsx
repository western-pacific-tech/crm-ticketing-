import { Download, Menu, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AdapterAuditView } from './components/AdapterAuditView';
import { AppIntakeView } from './components/AppIntakeView';
import { DashboardView } from './components/DashboardView';
import { LinkedRecordsView } from './components/LinkedRecordsView';
import { LtoTransmittalView } from './components/LtoTransmittalView';
import { MacrosView } from './components/MacrosView';
import { MotoristsView } from './components/MotoristsView';
import { NewTicketModal } from './components/NewTicketModal';
import { ReportsView } from './components/ReportsView';
import { Sidebar } from './components/Sidebar';
import { TicketDetailView } from './components/TicketDetailView';
import { TicketQueueView } from './components/TicketQueueView';
import { useCrmStore } from './hooks/useCrmStore';
import {
  CaseQueueType,
  NavSection,
  SourceApp,
  TicketQueueView as QueueViewType,
} from './types/crm';
import {
  downloadCsv,
  evaluateSla,
  formatManilaTime,
  LTO_STATUS_LABELS,
  PRIORITY_LABELS,
  QUEUE_TYPE_LABELS,
  SOURCE_APP_LABELS,
  STATUS_LABELS,
} from './utils/formatters';

const QUEUE_LABELS: Record<QueueViewType, string> = {
  all: 'All Cases',
  toll_dispute: 'Toll Disputes',
  violation_appeal: 'Violation Appeals',
  field_incident: 'Field Incidents',
  lane_anomaly: 'Lane Anomalies',
  general_support: 'General Support',
  mine: 'Assigned to Me',
  unassigned: 'Unassigned',
  sla_risk: 'SLA At Risk',
  resolved: 'Resolved & Closed',
};

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  tickets: 'Case Queues',
  intake: 'App Intake',
  lto: 'LTO Main Office',
  motorists: 'Motorists',
  records: 'Trips & Notices',
  macros: 'Reply Templates',
  adapter: 'D365 & Audit',
  reports: 'Reports',
};

export default function App() {
  const {
    state,
    activeAgent,
    setActiveAgent,
    createCase,
    ingestFromUpstreamApp,
    updateTicket,
    addThreadMessage,
    requestMonetaryAdjustment,
    decideMonetaryAdjustment,
    bulkUpdateTickets,
    deleteTickets,
    topUpMotoristWallet,
    updateMotoristNotes,
    createMotorist,
    setAdapterMode,
    setSimulateAdapterFailure,
    retryDynamicsSync,
    createLtoTransmittal,
    batchTransmitToLto,
    updateLtoTransmittalStatus,
    createMacro,
    updateMacro,
    deleteMacro,
    resetDemoData,
  } = useCrmStore();

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [activeQueue, setActiveQueue] = useState<QueueViewType>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceApp | 'all'>('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedMotoristId, setSelectedMotoristId] = useState<string | null>(
    null
  );
  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const [newCaseDefaults, setNewCaseDefaults] = useState<
    | {
        sourceApp?: SourceApp;
        motoristId?: string | null;
        queueType?: CaseQueueType;
        linkedTripId?: string | null;
        linkedNoticeId?: string | null;
        linkedIncidentId?: string | null;
        linkedLaneId?: string | null;
        subject?: string;
      }
    | undefined
  >(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isActiveCase = (status: string) =>
    status !== 'resolved' && status !== 'closed';

  const queueCounts = useMemo(() => {
    const all = state.tickets.length;
    const toll_dispute = state.tickets.filter(
      (t) => t.queueType === 'toll_dispute' && isActiveCase(t.status)
    ).length;
    const violation_appeal = state.tickets.filter(
      (t) => t.queueType === 'violation_appeal' && isActiveCase(t.status)
    ).length;
    const field_incident = state.tickets.filter(
      (t) => t.queueType === 'field_incident' && isActiveCase(t.status)
    ).length;
    const lane_anomaly = state.tickets.filter(
      (t) => t.queueType === 'lane_anomaly' && isActiveCase(t.status)
    ).length;
    const general_support = state.tickets.filter(
      (t) => t.queueType === 'general_support' && isActiveCase(t.status)
    ).length;
    const mine = state.tickets.filter(
      (t) => t.assigneeId === activeAgent.id && isActiveCase(t.status)
    ).length;
    const unassigned = state.tickets.filter(
      (t) => t.assigneeId === null && isActiveCase(t.status)
    ).length;
    const sla_risk = state.tickets.filter((t) => {
      if (!isActiveCase(t.status)) return false;
      const ev = evaluateSla(t);
      return ev.state === 'breached' || ev.state === 'at_risk';
    }).length;
    const resolved = state.tickets.filter((t) => !isActiveCase(t.status)).length;

    return {
      all,
      toll_dispute,
      violation_appeal,
      field_incident,
      lane_anomaly,
      general_support,
      mine,
      unassigned,
      sla_risk,
      resolved,
    };
  }, [state.tickets, activeAgent.id]);

  const queueTickets = useMemo(() => {
    switch (activeQueue) {
      case 'toll_dispute':
        return state.tickets.filter(
          (t) => t.queueType === 'toll_dispute' && isActiveCase(t.status)
        );
      case 'violation_appeal':
        return state.tickets.filter(
          (t) => t.queueType === 'violation_appeal' && isActiveCase(t.status)
        );
      case 'field_incident':
        return state.tickets.filter(
          (t) => t.queueType === 'field_incident' && isActiveCase(t.status)
        );
      case 'lane_anomaly':
        return state.tickets.filter(
          (t) => t.queueType === 'lane_anomaly' && isActiveCase(t.status)
        );
      case 'general_support':
        return state.tickets.filter(
          (t) => t.queueType === 'general_support' && isActiveCase(t.status)
        );
      case 'mine':
        return state.tickets.filter(
          (t) => t.assigneeId === activeAgent.id && isActiveCase(t.status)
        );
      case 'unassigned':
        return state.tickets.filter(
          (t) => t.assigneeId === null && isActiveCase(t.status)
        );
      case 'sla_risk':
        return state.tickets.filter((t) => {
          if (!isActiveCase(t.status)) return false;
          const ev = evaluateSla(t);
          return ev.state === 'breached' || ev.state === 'at_risk';
        });
      case 'resolved':
        return state.tickets.filter((t) => !isActiveCase(t.status));
      case 'all':
      default:
        return state.tickets;
    }
  }, [state.tickets, activeQueue, activeAgent.id]);

  const selectedTicket = useMemo(
    () => state.tickets.find((t) => t.id === selectedTicketId) ?? null,
    [state.tickets, selectedTicketId]
  );

  const pendingSyncCount = useMemo(
    () =>
      state.tickets.filter((t) => t.dynamicsSync.syncState !== 'synced').length,
    [state.tickets]
  );

  // Keyboard shortcuts: 'c' to open New Case modal, 'Escape' to return from detail
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isInputFocused || newCaseOpen) return;

      if (e.key === 'c' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setNewCaseDefaults(undefined);
        setNewCaseOpen(true);
      } else if (e.key === 'Escape' && selectedTicketId) {
        setSelectedTicketId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [newCaseOpen, selectedTicketId]);

  const handleExportCasesCsv = () => {
    const motoristMap = new Map(state.motorists.map((m) => [m.id, m]));
    const agentMap = new Map(state.agents.map((a) => [a.id, a]));
    const ltoMap = new Map(state.ltoTransmittals.map((r) => [r.ticketId, r]));

    const headers = [
      'Case ID',
      'D365 External ID',
      'Source App',
      'Subject',
      'Queue',
      'Status',
      'Priority',
      'Motorist / Lane',
      'Plate',
      'Linked Trip',
      'Linked Notice',
      'Linked Incident',
      'LTO Transmittal Ref',
      'LTO Status',
      'Owner',
      'SLA',
      'Updated (PHT)',
    ];

    const rows = state.tickets.map((t) => {
      const mot = t.motoristId ? motoristMap.get(t.motoristId) : undefined;
      const lto = ltoMap.get(t.id);
      return [
        t.id,
        t.dynamicsSync.externalCaseId,
        SOURCE_APP_LABELS[t.sourceApp],
        t.subject,
        QUEUE_TYPE_LABELS[t.queueType],
        STATUS_LABELS[t.status],
        PRIORITY_LABELS[t.priority],
        mot?.name ?? (t.linkedLaneId ? `Lane ${t.linkedLaneId}` : 'Operational System'),
        mot?.vehicles[0]?.plateNumber ?? '',
        t.linkedTripId ?? '',
        t.linkedNoticeId ?? '',
        t.linkedIncidentId ?? '',
        lto?.id ?? '',
        lto ? LTO_STATUS_LABELS[lto.status] : '',
        t.assigneeId ? agentMap.get(t.assigneeId)?.name ?? '' : 'Unassigned',
        evaluateSla(t).label,
        formatManilaTime(t.updatedAtUtc),
      ];
    });

    downloadCsv('westpass-crm-cases.csv', headers, rows);
  };

  const handleExportJsonBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'westpass-crm-synthetic-pack.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleOpenTicket = (ticketId: string) => {
    setActiveSection('tickets');
    setSelectedTicketId(ticketId);
  };

  const handleOpenMotorist = (motoristId: string) => {
    setActiveSection('motorists');
    setSelectedMotoristId(motoristId);
    setSelectedTicketId(null);
  };

  const ticketNav = useMemo(() => {
    if (!selectedTicket) return { prev: null, next: null };
    const idx = queueTickets.findIndex((t) => t.id === selectedTicket.id);
    if (idx === -1) return { prev: null, next: null };
    return {
      prev: idx > 0 ? queueTickets[idx - 1].id : null,
      next: idx < queueTickets.length - 1 ? queueTickets[idx + 1].id : null,
    };
  }, [selectedTicket, queueTickets]);

  const handleFilterQueueBySource = (sourceApp: SourceApp) => {
    setActiveSection('tickets');
    setActiveQueue('all');
    setSourceFilter(sourceApp);
    setSelectedTicketId(null);
  };

  const upstreamCasesCount = useMemo(
    () => state.tickets.filter((t) => t.sourceApp !== 'crm_direct').length,
    [state.tickets]
  );

  const recordsCount =
    state.trips.length + state.notices.length + state.incidents.length;

  return (
    <div className="min-h-screen h-screen flex bg-obsidian-950 text-zinc-100 overflow-hidden">
      <Sidebar
        activeSection={activeSection}
        activeQueue={activeQueue}
        queueCounts={queueCounts}
        upstreamCasesCount={upstreamCasesCount}
        ltoCount={state.ltoTransmittals.length}
        motoristsCount={state.motorists.length}
        recordsCount={recordsCount}
        macrosCount={state.macros.length}
        pendingSyncCount={pendingSyncCount}
        agents={state.agents}
        activeAgent={activeAgent}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          if (sec !== 'tickets') setSelectedTicketId(null);
        }}
        onSelectQueue={(q) => {
          setActiveQueue(q);
          setSourceFilter('all');
          setSelectedTicketId(null);
        }}
        onSwitchAgent={setActiveAgent}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* SaaS Top Bar: Contextual Breadcrumbs Left, 1-2 Actions Right */}
        <header className="h-14 px-4 sm:px-6 bg-obsidian-900 border-b border-obsidian-700 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-zinc-400 hover:text-gold-300 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-sm min-w-0"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveSection('dashboard');
                  setSelectedTicketId(null);
                }}
                className="text-zinc-400 hover:text-gold-300 transition-colors whitespace-nowrap shrink-0"
              >
                CRM Ticketing
              </button>
              <span className="text-zinc-600" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                onClick={() => setSelectedTicketId(null)}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeSection === 'tickets' && selectedTicket
                    ? 'text-zinc-400 hover:text-gold-300'
                    : 'font-semibold text-zinc-100'
                }`}
              >
                {SECTION_LABELS[activeSection]}
              </button>

              {activeSection === 'tickets' && !selectedTicket && (
                <>
                  <span
                    className="text-zinc-600 hidden sm:inline"
                    aria-hidden="true"
                  >
                    /
                  </span>
                  <span className="text-gold-400 hidden sm:inline truncate">
                    {QUEUE_LABELS[activeQueue]}
                  </span>
                </>
              )}

              {activeSection === 'tickets' && selectedTicket && (
                <>
                  <span className="text-zinc-600" aria-hidden="true">
                    /
                  </span>
                  <span className="font-mono text-xs font-semibold text-gold-400 whitespace-nowrap shrink-0">
                    {selectedTicket.id}
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeSection === 'tickets' && !selectedTicket && (
              <button
                type="button"
                onClick={handleExportCasesCsv}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-obsidian-850 border border-obsidian-700 rounded-lg hover:bg-obsidian-800 hover:border-gold-500/40 hover:text-gold-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setNewCaseDefaults(undefined);
                setNewCaseOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-obsidian-950 bg-gold-500 rounded-lg hover:bg-gold-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Case</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {activeSection === 'dashboard' ? (
            <DashboardView
              tickets={state.tickets}
              motorists={state.motorists}
              trips={state.trips}
              notices={state.notices}
              ltoTransmittals={state.ltoTransmittals}
              agents={state.agents}
              activeAgent={activeAgent}
              auditLog={state.auditLog}
              onOpenTicket={handleOpenTicket}
              onSelectQueue={(q) => {
                setActiveSection('tickets');
                setActiveQueue(q);
                setSourceFilter('all');
                setSelectedTicketId(null);
              }}
              onSelectSourceApp={handleFilterQueueBySource}
              onOpenIntake={() => {
                setActiveSection('intake');
                setSelectedTicketId(null);
              }}
              onOpenLto={() => {
                setActiveSection('lto');
                setSelectedTicketId(null);
              }}
              onOpenAdapter={() => {
                setActiveSection('adapter');
                setSelectedTicketId(null);
              }}
              onOpenRecords={() => {
                setActiveSection('records');
                setSelectedTicketId(null);
              }}
              onDecideAdjustment={decideMonetaryAdjustment}
              onRetryDynamicsSync={retryDynamicsSync}
            />
          ) : activeSection === 'intake' ? (
            <AppIntakeView
              tickets={state.tickets}
              onIngestScenario={ingestFromUpstreamApp}
              onOpenTicket={handleOpenTicket}
              onFilterQueueBySource={handleFilterQueueBySource}
            />
          ) : activeSection === 'lto' ? (
            <LtoTransmittalView
              transmittals={state.ltoTransmittals}
              tickets={state.tickets}
              motorists={state.motorists}
              onOpenTicket={handleOpenTicket}
              onBatchTransmit={batchTransmitToLto}
              onUpdateStatus={updateLtoTransmittalStatus}
            />
          ) : activeSection === 'tickets' && selectedTicket ? (
            <TicketDetailView
              ticket={selectedTicket}
              motorist={
                selectedTicket.motoristId
                  ? state.motorists.find(
                      (m) => m.id === selectedTicket.motoristId
                    )
                  : undefined
              }
              linkedTrip={state.trips.find(
                (tr) => tr.id === selectedTicket.linkedTripId
              )}
              linkedNotice={state.notices.find(
                (nt) => nt.id === selectedTicket.linkedNoticeId
              )}
              linkedIncident={state.incidents.find(
                (inc) => inc.id === selectedTicket.linkedIncidentId
              )}
              ltoTransmittal={state.ltoTransmittals.find(
                (r) => r.ticketId === selectedTicket.id
              )}
              relatedTickets={
                selectedTicket.motoristId
                  ? state.tickets.filter(
                      (t) =>
                        t.motoristId === selectedTicket.motoristId &&
                        t.id !== selectedTicket.id
                    )
                  : []
              }
              agents={state.agents}
              activeAgent={activeAgent}
              macros={state.macros}
              prevTicketId={ticketNav.prev}
              nextTicketId={ticketNav.next}
              onBack={() => setSelectedTicketId(null)}
              onNavigateTicket={handleOpenTicket}
              onNavigateMotorist={handleOpenMotorist}
              onOpenLtoDesk={() => {
                setActiveSection('lto');
                setSelectedTicketId(null);
              }}
              onCreateLtoTransmittal={createLtoTransmittal}
              onUpdateLtoStatus={updateLtoTransmittalStatus}
              onUpdateTicket={updateTicket}
              onAddMessage={addThreadMessage}
              onRequestAdjustment={requestMonetaryAdjustment}
              onDecideAdjustment={decideMonetaryAdjustment}
              onRetryDynamicsSync={retryDynamicsSync}
              onDeleteTicket={(id) => {
                deleteTickets([id]);
                setSelectedTicketId(null);
              }}
            />
          ) : activeSection === 'tickets' ? (
            <TicketQueueView
              tickets={queueTickets}
              allTickets={state.tickets}
              motorists={state.motorists}
              agents={state.agents}
              ltoTransmittals={state.ltoTransmittals}
              activeQueue={activeQueue}
              sourceFilter={sourceFilter}
              onChangeSourceFilter={setSourceFilter}
              onSelectTicket={handleOpenTicket}
              onBulkUpdate={bulkUpdateTickets}
              onBulkDelete={deleteTickets}
              onOpenNewTicket={() => {
                setNewCaseDefaults(undefined);
                setNewCaseOpen(true);
              }}
            />
          ) : activeSection === 'motorists' ? (
            <MotoristsView
              motorists={state.motorists}
              trips={state.trips}
              tickets={state.tickets}
              selectedMotoristId={selectedMotoristId}
              onSelectMotorist={setSelectedMotoristId}
              onCreateMotorist={createMotorist}
              onUpdateMotoristNotes={updateMotoristNotes}
              onTopUpWallet={topUpMotoristWallet}
              onOpenTicket={handleOpenTicket}
              onCreateCaseForMotorist={(motoristId) => {
                setNewCaseDefaults({ motoristId });
                setNewCaseOpen(true);
              }}
            />
          ) : activeSection === 'records' ? (
            <LinkedRecordsView
              trips={state.trips}
              notices={state.notices}
              incidents={state.incidents}
              motorists={state.motorists}
              tickets={state.tickets}
              onOpenTicket={handleOpenTicket}
              onCreateLinkedCase={(defs) => {
                setNewCaseDefaults(defs);
                setNewCaseOpen(true);
              }}
            />
          ) : activeSection === 'macros' ? (
            <MacrosView
              macros={state.macros}
              activeAgent={activeAgent}
              onCreateMacro={createMacro}
              onUpdateMacro={updateMacro}
              onDeleteMacro={deleteMacro}
            />
          ) : activeSection === 'adapter' ? (
            <AdapterAuditView
              adapterMode={state.adapterMode}
              simulateAdapterFailure={state.simulateAdapterFailure}
              tickets={state.tickets}
              outbox={state.outbox}
              auditLog={state.auditLog}
              onSetAdapterMode={setAdapterMode}
              onToggleSimulateFailure={setSimulateAdapterFailure}
              onRetrySync={retryDynamicsSync}
              onOpenTicket={handleOpenTicket}
            />
          ) : (
            <ReportsView
              tickets={state.tickets}
              motorists={state.motorists}
              agents={state.agents}
              onExportCsv={handleExportCasesCsv}
              onExportJson={handleExportJsonBackup}
              onResetDemoData={() => {
                resetDemoData();
                setSelectedTicketId(null);
                setSelectedMotoristId(null);
              }}
            />
          )}
        </main>
      </div>

      <NewTicketModal
        open={newCaseOpen}
        motorists={state.motorists}
        trips={state.trips}
        notices={state.notices}
        incidents={state.incidents}
        agents={state.agents}
        existingTickets={state.tickets}
        defaults={newCaseDefaults}
        onClose={() => setNewCaseOpen(false)}
        onSubmit={(input) => {
          const result = createCase(input);
          if (result.outcome === 'created') {
            setActiveSection('tickets');
            setActiveQueue('all');
            setSelectedTicketId(result.ticketId);
          }
          return result;
        }}
        onOpenExistingCase={(ticketId) => {
          setActiveSection('tickets');
          setSelectedTicketId(ticketId);
        }}
      />
    </div>
  );
}
