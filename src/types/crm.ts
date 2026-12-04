export type CaseStatus =
  | 'open'
  | 'in_progress'
  | 'waiting_customer'
  | 'resolved'
  | 'closed';

export type CasePriority = 'urgent' | 'high' | 'medium' | 'low';

export type CaseQueueType =
  | 'toll_dispute'
  | 'violation_appeal'
  | 'field_incident'
  | 'lane_anomaly'
  | 'general_support';

export type SourceApp =
  | 'customer_mobile'
  | 'command_center'
  | 'field_officer_app'
  | 'toll_lane_simulator'
  | 'crm_direct';

export type CaseChannel =
  | 'Customer Mobile'
  | 'Command Center'
  | 'Field Officer App'
  | 'Toll Lane Simulator'
  | 'Web Portal'
  | 'Email'
  | 'Phone';

export type ResolutionCode =
  | 'toll_adjusted'
  | 'charge_confirmed'
  | 'notice_dismissed'
  | 'class_reclassified'
  | 'wallet_reconciled'
  | 'incident_resolved'
  | 'lane_recalibrated'
  | 'info_provided'
  | 'duplicate_merged';

export interface Agent {
  id: string;
  name: string;
  role: string;
  email: string;
  avatarUrl: string;
  initials: string;
  canApproveAdjustments: boolean;
}

export interface Vehicle {
  id: string;
  plateNumber: string;
  rfidTag: string;
  tollClass: 1 | 2 | 3;
  makeModel: string;
}

export interface Motorist {
  id: string;
  name: string;
  email: string;
  phone: string;
  accountType: 'Individual' | 'Fleet';
  fleetName?: string;
  walletBalanceCentavos: number;
  vehicles: Vehicle[];
  notes: string;
  createdAtUtc: string;
}

export type TripStatus =
  | 'Open'
  | 'Matched'
  | 'Charged'
  | 'Unpaid'
  | 'Needs Review'
  | 'Adjusted';

export interface TripRecord {
  id: string;
  motoristId: string;
  plateNumber: string;
  rfidTag: string;
  corridor: string;
  entryPlaza: string;
  exitPlaza: string;
  entryAtUtc: string;
  exitAtUtc: string;
  tollClass: 1 | 2 | 3;
  tariffVersion: string;
  amountCentavos: number;
  debitRef: string;
  status: TripStatus;
  isSimulated: true;
}

export type ReviewDecision = 'Pending' | 'Confirmed' | 'Dismissed';

export interface ViolationNoticeRecord {
  id: string;
  observationId: string;
  motoristId: string;
  plateRead: string;
  rfidRead: string | null;
  confidence: number;
  reportedClass: 1 | 2 | 3;
  corridor: string;
  plaza: string;
  laneId: string;
  capturedAtUtc: string;
  ingestedAtUtc: string;
  reason: string;
  reviewerName: string;
  reviewDecision: ReviewDecision;
  penaltyCentavos: number;
  evidenceId: string;
  evidenceSummary: string;
  isSimulated: true;
}

export type DispatchStatus =
  | 'Assigned'
  | 'Acknowledged'
  | 'En Route'
  | 'On Scene'
  | 'Resolved';

export interface DispatchIncidentRecord {
  id: string;
  motoristId?: string;
  linkedPlate?: string;
  corridor: string;
  locationLabel: string;
  coordinates: string;
  priority: 'Urgent' | 'High' | 'Normal';
  officerName: string;
  unitCallsign: string;
  status: DispatchStatus;
  createdAtUtc: string;
  updatedAtUtc: string;
  summary: string;
  evidenceCount: number;
}

export interface MonetaryAdjustment {
  id: string;
  ticketId: string;
  targetType: 'trip' | 'notice';
  targetId: string;
  amountCentavos: number;
  reason: string;
  status: 'pending_approval' | 'approved' | 'rejected';
  requestedBy: string;
  requestedAtUtc: string;
  decidedBy?: string;
  decidedAtUtc?: string;
  decisionNote?: string;
  walletRef?: string;
}

export type AdapterMode = 'local_system_of_record' | 'dynamics_365_sandbox';

export interface DynamicsSyncInfo {
  externalCaseId: string;
  syncState: 'synced' | 'pending_retry' | 'error';
  lastSyncedAtUtc: string | null;
  retryCount: number;
  lastError?: string;
}

export type ThreadEntryType =
  | 'customer_message'
  | 'agent_reply'
  | 'internal_note'
  | 'system_event';

export interface ThreadEntry {
  id: string;
  type: ThreadEntryType;
  authorId: string;
  authorName: string;
  body: string;
  createdAtUtc: string;
}

export interface Ticket {
  id: string;
  version: number;
  requestId: string;
  correlationId: string;
  sourceApp: SourceApp;
  sourceEndpoint: string;
  subject: string;
  description: string;
  queueType: CaseQueueType;
  status: CaseStatus;
  priority: CasePriority;
  channel: CaseChannel;
  motoristId: string | null;
  linkedTripId: string | null;
  linkedNoticeId: string | null;
  linkedIncidentId: string | null;
  linkedLaneId: string | null;
  assigneeId: string | null;
  resolutionCode: ResolutionCode | null;
  reopenReason: string | null;
  tags: string[];
  createdAtUtc: string;
  updatedAtUtc: string;
  slaDueAtUtc: string;
  firstRespondedAtUtc: string | null;
  resolvedAtUtc: string | null;
  closedAtUtc: string | null;
  adjustments: MonetaryAdjustment[];
  dynamicsSync: DynamicsSyncInfo;
  thread: ThreadEntry[];
}

export type LtoDivision =
  | 'tas_main_office'
  | 'les_main_office'
  | 'operations_ltms';

export type LtoEndorsementCategory =
  | 'violation_alarm'
  | 'unpaid_toll_evasion'
  | 'plate_verification'
  | 'roadside_incident_report';

export type LtoTransmittalStatus =
  | 'queued'
  | 'submitted'
  | 'acknowledged'
  | 'returned'
  | 'adjudicated';

export interface LtoTransmittalRecord {
  id: string;
  batchId: string | null;
  ticketId: string;
  division: LtoDivision;
  category: LtoEndorsementCategory;
  status: LtoTransmittalStatus;
  plateNumber: string | null;
  linkedNoticeId: string | null;
  linkedTripId: string | null;
  linkedIncidentId: string | null;
  summaryRemarks: string;
  includedAttachments: string[];
  preparedBy: string;
  transmittedBy: string | null;
  createdAtUtc: string;
  transmittedAtUtc: string | null;
  acknowledgedAtUtc: string | null;
  ltoReceivingRef: string | null;
  ltoFeedbackNote: string | null;
  isSimulated: true;
}

export interface OutboxEvent {
  eventId: string;
  eventType:
    | 'ticket.created.v1'
    | 'ticket.replied.v1'
    | 'ticket.resolved.v1'
    | 'ticket.reopened.v1'
    | 'trip.adjustment.requested.v1'
    | 'trip.adjustment.approved.v1'
    | 'incident.synced.v1'
    | 'lane.anomaly.ingested.v1'
    | 'lto.transmittal.submitted.v1'
    | 'lto.transmittal.updated.v1'
    | 'crm.d365.sync.v1';
  entityId: string;
  entityVersion: number;
  occurredAtUtc: string;
  correlationId: string;
  deliveryState: 'delivered' | 'pending' | 'retrying';
  summary: string;
}

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  entityType: 'ticket' | 'adjustment' | 'motorist' | 'adapter' | 'intake' | 'lto';
  entityId: string;
  reason: string;
  timestampUtc: string;
  correlationId: string;
}

export interface ReplyMacro {
  id: string;
  title: string;
  shortcode: string;
  queueType: CaseQueueType | 'general';
  body: string;
  updatedAtUtc: string;
}

export type NavSection =
  | 'dashboard'
  | 'tickets'
  | 'intake'
  | 'lto'
  | 'motorists'
  | 'records'
  | 'macros'
  | 'adapter'
  | 'reports';

export type TicketQueueView =
  | 'all'
  | 'toll_dispute'
  | 'violation_appeal'
  | 'field_incident'
  | 'lane_anomaly'
  | 'general_support'
  | 'mine'
  | 'unassigned'
  | 'sla_risk'
  | 'resolved';

export interface CrmState {
  agents: Agent[];
  activeAgentId: string;
  adapterMode: AdapterMode;
  simulateAdapterFailure: boolean;
  motorists: Motorist[];
  trips: TripRecord[];
  notices: ViolationNoticeRecord[];
  incidents: DispatchIncidentRecord[];
  tickets: Ticket[];
  ltoTransmittals: LtoTransmittalRecord[];
  macros: ReplyMacro[];
  outbox: OutboxEvent[];
  auditLog: AuditEntry[];
  nextCaseNumber: number;
  nextD365Number: number;
  nextLtoRefNumber: number;
  nextLtoBatchNumber: number;
}
