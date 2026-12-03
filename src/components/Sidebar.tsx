import {
  ArrowDownToLine,
  BarChart3,
  Check,
  ChevronsUpDown,
  FileText,
  GitBranch,
  Inbox,
  Layers,
  LayoutDashboard,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Agent, NavSection, TicketQueueView } from '../types/crm';
import { AgentAvatar } from './AgentAvatar';

export interface QueueCounts {
  all: number;
  toll_dispute: number;
  violation_appeal: number;
  field_incident: number;
  lane_anomaly: number;
  general_support: number;
  mine: number;
  unassigned: number;
  sla_risk: number;
  resolved: number;
}

interface SidebarProps {
  activeSection: NavSection;
  activeQueue: TicketQueueView;
  queueCounts: QueueCounts;
  upstreamCasesCount: number;
  motoristsCount: number;
  recordsCount: number;
  macrosCount: number;
  pendingSyncCount: number;
  agents: Agent[];
  activeAgent: Agent;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectSection: (section: NavSection) => void;
  onSelectQueue: (queue: TicketQueueView) => void;
  onSwitchAgent: (agentId: string) => void;
}

const QUEUE_ITEMS: { id: TicketQueueView; label: string }[] = [
  { id: 'all', label: 'All Cases' },
  { id: 'toll_dispute', label: 'Toll Disputes' },
  { id: 'violation_appeal', label: 'Violation Appeals' },
  { id: 'field_incident', label: 'Field Incidents' },
  { id: 'lane_anomaly', label: 'Lane Anomalies' },
  { id: 'general_support', label: 'General Support' },
  { id: 'mine', label: 'Assigned to Me' },
  { id: 'unassigned', label: 'Unassigned' },
  { id: 'sla_risk', label: 'SLA At Risk' },
  { id: 'resolved', label: 'Resolved & Closed' },
];

export function Sidebar({
  activeSection,
  activeQueue,
  queueCounts,
  upstreamCasesCount,
  motoristsCount,
  recordsCount,
  macrosCount,
  pendingSyncCount,
  agents,
  activeAgent,
  mobileOpen,
  onCloseMobile,
  onSelectSection,
  onSelectQueue,
  onSwitchAgent,
}: SidebarProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand header (single clean wordmark) */}
      <div className="flex h-14 items-center justify-between px-5 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectSection('dashboard');
            onCloseMobile();
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          WestPass.AI
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav
        aria-label="Workspace navigation"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {/* Overview Dashboard */}
        <div>
          <button
            type="button"
            onClick={() => {
              onSelectSection('dashboard');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              activeSection === 'dashboard'
                ? 'text-blue-700 bg-blue-50/70'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Dashboard</span>
            </span>
          </button>
        </div>

        {/* Case Queues */}
        <div>
          <button
            type="button"
            onClick={() => {
              onSelectSection('tickets');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              activeSection === 'tickets'
                ? 'text-blue-700 bg-blue-50/70'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Inbox className="w-4 h-4 shrink-0" />
              <span>Case Queues</span>
            </span>
          </button>

          <ul className="mt-1 space-y-0.5 pl-3">
            {QUEUE_ITEMS.map((item) => {
              const isSelected =
                activeSection === 'tickets' && activeQueue === item.id;
              const count = queueCounts[item.id];
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSection('tickets');
                      onSelectQueue(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 text-[13px] rounded-md transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'text-slate-900 font-semibold bg-slate-100'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        item.id === 'sla_risk' && count > 0
                          ? 'text-red-700 font-semibold'
                          : isSelected
                          ? 'text-slate-900'
                          : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* CRM & Platform Context */}
        <div className="pt-4 border-t border-slate-100">
          <div className="px-2.5 pb-1.5 text-xs font-medium text-slate-400">
            Connected Apps &amp; Context
          </div>
          <ul className="space-y-0.5">
            <li>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('intake');
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'intake'
                    ? 'text-blue-700 bg-blue-50/70'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <ArrowDownToLine className="w-4 h-4 shrink-0" />
                  <span>App Intake</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-400">
                  {upstreamCasesCount}
                </span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('motorists');
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'motorists'
                    ? 'text-blue-700 bg-blue-50/70'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Motorists</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-400">
                  {motoristsCount}
                </span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('records');
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'records'
                    ? 'text-blue-700 bg-blue-50/70'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>Trips &amp; Notices</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-400">
                  {recordsCount}
                </span>
              </button>
            </li>
          </ul>
        </div>

        {/* Operations & Integrations */}
        <div className="pt-4 border-t border-slate-100">
          <div className="px-2.5 pb-1.5 text-xs font-medium text-slate-400">
            Operations
          </div>
          <ul className="space-y-0.5">
            <li>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('macros');
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'macros'
                    ? 'text-blue-700 bg-blue-50/70'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>Reply Templates</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-400">
                  {macrosCount}
                </span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('adapter');
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'adapter'
                    ? 'text-blue-700 bg-blue-50/70'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <GitBranch className="w-4 h-4 shrink-0" />
                  <span>D365 &amp; Audit</span>
                </span>
                {pendingSyncCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-amber-700 font-semibold">
                    {pendingSyncCount}
                  </span>
                )}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('reports');
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'reports'
                    ? 'text-blue-700 bg-blue-50/70'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <BarChart3 className="w-4 h-4 shrink-0" />
                  <span>Reports</span>
                </span>
              </button>
            </li>
          </ul>
        </div>
      </nav>

      {/* Active Agent Switcher */}
      <div className="relative p-3 border-t border-slate-200 shrink-0">
        {switcherOpen && (
          <div className="absolute bottom-full left-3 right-3 mb-2 rounded-lg border border-slate-200 bg-white py-1.5 shadow-lg z-30">
            <div className="px-3 py-1 text-xs font-medium text-slate-400">
              Switch CRM role
            </div>
            {agents.map((agent) => {
              const isCurrent = agent.id === activeAgent.id;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => {
                    onSwitchAgent(agent.id);
                    setSwitcherOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AgentAvatar
                      name={agent.name}
                      avatarUrl={agent.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 truncate">
                        {agent.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {agent.role}
                        {agent.canApproveAdjustments ? ' · Approver' : ''}
                      </div>
                    </div>
                  </div>
                  {isCurrent && (
                    <Check className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={() => setSwitcherOpen((o) => !o)}
          className="w-full flex items-center justify-between gap-2.5 px-2 py-2 rounded-md hover:bg-slate-100 transition-colors text-left focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AgentAvatar
              name={activeAgent.name}
              avatarUrl={activeAgent.avatarUrl}
              size="md"
            />
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 truncate">
                {activeAgent.name}
              </div>
              <div className="text-xs text-slate-500 truncate">
                {activeAgent.role}
              </div>
            </div>
          </div>
          <ChevronsUpDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-60 shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
