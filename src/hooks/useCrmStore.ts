import { useCallback, useEffect, useRef, useState } from 'react';
import { createSeedData } from '../data/seedData';
import {
  AdapterMode,
  AuditEntry,
  CaseChannel,
  CasePriority,
  CaseQueueType,
  CaseStatus,
  CrmState,
  DispatchIncidentRecord,
  LtoDivision,
  LtoEndorsementCategory,
  LtoTransmittalRecord,
  LtoTransmittalStatus,
  Motorist,
  OutboxEvent,
  ReplyMacro,
  ResolutionCode,
  SourceApp,
  Ticket,
  ViolationNoticeRecord,
} from '../types/crm';
import {
  formatPhpFromCentavos,
  LTO_DIVISION_SHORT,
  LTO_STATUS_LABELS,
  makeCorrelationId,
  PRIORITY_LABELS,
  RESOLUTION_CODE_LABELS,
  SLA_HOURS_BY_PRIORITY,
  SOURCE_APP_ENDPOINTS,
  SOURCE_APP_LABELS,
  STATUS_LABELS,
} from '../utils/formatters';

const STORAGE_KEY = 'westpass_crm_state_v4';

function loadInitialState(): CrmState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedData();
    const parsed = JSON.parse(raw) as CrmState;
    if (
      !parsed ||
      !Array.isArray(parsed.tickets) ||
      !Array.isArray(parsed.motorists) ||
      !Array.isArray(parsed.trips) ||
      !Array.isArray(parsed.notices) ||
      !Array.isArray(parsed.agents) ||
      !Array.isArray(parsed.ltoTransmittals)
    ) {
      return createSeedData();
    }
    return parsed;
  } catch {
    return createSeedData();
  }
}

export interface CreateCaseInput {
  requestId: string;
  sourceApp?: SourceApp;
  subject: string;
  description: string;
  queueType: CaseQueueType;
  priority: CasePriority;
  channel: CaseChannel;
  motoristId: string | null;
  linkedTripId: string | null;
  linkedNoticeId: string | null;
  linkedIncidentId: string | null;
  linkedLaneId?: string | null;
  assigneeId: string | null;
  tags: string[];
}

export type CreateCaseResult =
  | { outcome: 'created'; ticketId: string }
  | { outcome: 'duplicate_replay'; ticketId: string }
  | { outcome: 'conflict'; error: string };

export type UpstreamScenarioId =
  | 'customer_dispute'
  | 'command_dispatch'
  | 'officer_sync'
  | 'lane_outage';

export function useCrmStore() {
  const [state, setState] = useState<CrmState>(() => loadInitialState());
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [state]);

  const activeAgent =
    state.agents.find((a) => a.id === state.activeAgentId) ?? state.agents[0];

  const setActiveAgent = useCallback((agentId: string) => {
    setState((prev) => ({ ...prev, activeAgentId: agentId }));
  }, []);

  const createCase = useCallback((input: CreateCaseInput): CreateCaseResult => {
    const current = stateRef.current;
    const cleanReqId =
      input.requestId.trim() || `req_crm_${Date.now().toString(36)}`;
    const cleanSubject = input.subject.trim();
    const cleanDescription = input.description.trim();

    const existingByReq = current.tickets.find((t) => t.requestId === cleanReqId);
    if (existingByReq) {
      const samePayload =
        existingByReq.subject === cleanSubject &&
        existingByReq.motoristId === input.motoristId &&
        existingByReq.queueType === input.queueType &&
        existingByReq.linkedTripId === input.linkedTripId &&
        existingByReq.linkedNoticeId === input.linkedNoticeId;

      if (samePayload) {
        return { outcome: 'duplicate_replay', ticketId: existingByReq.id };
      }
      return {
        outcome: 'conflict',
        error: `409 Conflict: Request ID "${cleanReqId}" was already used for ${existingByReq.id} with a different payload. Generate a new Request ID or submit identical fields to replay.`,
      };
    }

    const nowUtc = new Date().toISOString();
    const slaHours = SLA_HOURS_BY_PRIORITY[input.priority];
    const slaDueAtUtc = new Date(
      Date.now() + slaHours * 3600 * 1000
    ).toISOString();
    const ticketId = `WP-CASE-${current.nextCaseNumber}`;
    const d365Id = `D365-CAS-${String(current.nextD365Number).padStart(6, '0')}`;
    const correlationId = makeCorrelationId();
    const sourceApp: SourceApp = input.sourceApp ?? 'crm_direct';
    const sourceEndpoint = SOURCE_APP_ENDPOINTS[sourceApp];
    const motorist = input.motoristId
      ? current.motorists.find((m) => m.id === input.motoristId)
      : undefined;
    const actor =
      current.agents.find((a) => a.id === current.activeAgentId)?.name ?? 'Agent';

    const syncFailed = current.simulateAdapterFailure;

    const newTicket: Ticket = {
      id: ticketId,
      version: 1,
      requestId: cleanReqId,
      correlationId,
      sourceApp,
      sourceEndpoint,
      subject: cleanSubject,
      description: cleanDescription,
      queueType: input.queueType,
      status: 'open',
      priority: input.priority,
      channel: input.channel,
      motoristId: input.motoristId,
      linkedTripId: input.linkedTripId,
      linkedNoticeId: input.linkedNoticeId,
      linkedIncidentId: input.linkedIncidentId,
      linkedLaneId: input.linkedLaneId ?? null,
      assigneeId: input.assigneeId,
      resolutionCode: null,
      reopenReason: null,
      tags: input.tags,
      createdAtUtc: nowUtc,
      updatedAtUtc: nowUtc,
      slaDueAtUtc,
      firstRespondedAtUtc: null,
      resolvedAtUtc: null,
      closedAtUtc: null,
      adjustments: [],
      dynamicsSync: {
        externalCaseId: d365Id,
        syncState: syncFailed ? 'pending_retry' : 'synced',
        lastSyncedAtUtc: syncFailed ? null : nowUtc,
        retryCount: syncFailed ? 1 : 0,
        lastError: syncFailed
          ? 'Simulated HTTP 503 timeout from Dynamics 365 sandbox'
          : undefined,
      },
      thread: [
        {
          id: `msg_${Date.now()}_init`,
          type: motorist ? 'customer_message' : 'system_event',
          authorId: motorist?.id ?? 'system',
          authorName: motorist?.name ?? SOURCE_APP_LABELS[sourceApp],
          body: cleanDescription,
          createdAtUtc: nowUtc,
        },
      ],
    };

    const newEvent: OutboxEvent = {
      eventId: `evt_wp_${Date.now().toString(36)}`,
      eventType:
        sourceApp === 'toll_lane_simulator'
          ? 'lane.anomaly.ingested.v1'
          : sourceApp === 'command_center' || sourceApp === 'field_officer_app'
          ? 'incident.synced.v1'
          : 'ticket.created.v1',
      entityId: ticketId,
      entityVersion: 1,
      occurredAtUtc: nowUtc,
      correlationId,
      deliveryState: syncFailed ? 'retrying' : 'delivered',
      summary: `${SOURCE_APP_LABELS[sourceApp]} ingested ${ticketId} via ${sourceEndpoint} (${d365Id}).`,
    };

    const newAudit: AuditEntry = {
      id: `aud_${Date.now()}`,
      actor: sourceApp === 'crm_direct' ? actor : SOURCE_APP_LABELS[sourceApp],
      action: 'ticket.created',
      entityType: 'ticket',
      entityId: ticketId,
      reason: `Ingested from ${SOURCE_APP_LABELS[sourceApp]} (req: ${cleanReqId})`,
      timestampUtc: nowUtc,
      correlationId,
    };

    setState((prev) => ({
      ...prev,
      nextCaseNumber: prev.nextCaseNumber + 1,
      nextD365Number: prev.nextD365Number + 1,
      tickets: [newTicket, ...prev.tickets],
      outbox: [newEvent, ...prev.outbox],
      auditLog: [newAudit, ...prev.auditLog],
    }));

    return { outcome: 'created', ticketId };
  }, []);

  // Live Cross-App Ingestion Simulator (caters to the 4 upstream WestPass.AI apps)
  const ingestFromUpstreamApp = useCallback(
    (scenario: UpstreamScenarioId): { ticketId: string; summary: string } => {
      const current = stateRef.current;
      const nowUtc = new Date().toISOString();
      const ticketId = `WP-CASE-${current.nextCaseNumber}`;
      const d365Id = `D365-CAS-${String(current.nextD365Number).padStart(6, '0')}`;
      const correlationId = makeCorrelationId();
      const suffix = Math.floor(100 + Math.random() * 899);
      const syncFailed = current.simulateAdapterFailure;

      let newTicket: Ticket;
      let newIncident: DispatchIncidentRecord | null = null;
      let newNotice: ViolationNoticeRecord | null = null;
      let outboxEvent: OutboxEvent;
      let auditEntry: AuditEntry;
      let summary = '';

      if (scenario === 'command_dispatch') {
        const incId = `INC-2026-${suffix}`;
        newIncident = {
          id: incId,
          motoristId: 'mot_paolo',
          linkedPlate: 'DAG 5520',
          corridor: 'CAVITEX',
          locationLabel: 'KM 14.8 Southbound — Parañaque Toll Approach',
          coordinates: '14.4892° N, 120.9881° E',
          priority: 'Urgent',
          officerName: 'Officer L. Navarro',
          unitCallsign: 'PATROL-CAV-02',
          status: 'Assigned',
          createdAtUtc: nowUtc,
          updatedAtUtc: nowUtc,
          summary:
            'Command Center dispatched urgent roadside obstruction assist after vehicle overheating in exit merge lane. Separate from toll validity.',
          evidenceCount: 0,
        };
        newTicket = {
          id: ticketId,
          version: 1,
          requestId: `req_cmd_${Date.now().toString(36)}`,
          correlationId,
          sourceApp: 'command_center',
          sourceEndpoint: 'POST /v1/incidents',
          subject: `Emergency dispatch ${incId}: stalled vehicle at CAVITEX KM 14.8 Southbound`,
          description:
            'Command Center created incident and dispatched unit PATROL-CAV-02 (Officer L. Navarro). Logged into CRM Field Incidents queue for operational tracking and motorist follow-up.',
          queueType: 'field_incident',
          status: 'open',
          priority: 'urgent',
          channel: 'Command Center',
          motoristId: 'mot_paolo',
          linkedTripId: null,
          linkedNoticeId: null,
          linkedIncidentId: incId,
          linkedLaneId: null,
          assigneeId: null,
          resolutionCode: null,
          reopenReason: null,
          tags: ['dispatch', 'cavitex', 'urgent-assist'],
          createdAtUtc: nowUtc,
          updatedAtUtc: nowUtc,
          slaDueAtUtc: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
          firstRespondedAtUtc: null,
          resolvedAtUtc: null,
          closedAtUtc: null,
          adjustments: [],
          dynamicsSync: {
            externalCaseId: d365Id,
            syncState: syncFailed ? 'pending_retry' : 'synced',
            lastSyncedAtUtc: syncFailed ? null : nowUtc,
            retryCount: syncFailed ? 1 : 0,
          },
          thread: [
            {
              id: `msg_${Date.now()}_cmd`,
              type: 'system_event',
              authorId: 'system',
              authorName: 'Command Center',
              body: `Command Center dispatched ${incId} to PATROL-CAV-02 (Officer L. Navarro) and linked operational case ${ticketId}.`,
              createdAtUtc: nowUtc,
            },
          ],
        };
        summary = `Ingested Command Center incident ${incId} into Field Incidents (${ticketId}).`;
        outboxEvent = {
          eventId: `evt_wp_${Date.now().toString(36)}`,
          eventType: 'incident.synced.v1',
          entityId: ticketId,
          entityVersion: 1,
          occurredAtUtc: nowUtc,
          correlationId,
          deliveryState: 'delivered',
          summary,
        };
        auditEntry = {
          id: `aud_${Date.now()}`,
          actor: 'Command Center',
          action: 'intake.incident_created',
          entityType: 'intake',
          entityId: ticketId,
          reason: `Dispatched ${incId} to PATROL-CAV-02 via POST /v1/incidents`,
          timestampUtc: nowUtc,
          correlationId,
        };
      } else if (scenario === 'officer_sync') {
        const incId = `INC-2026-${suffix}`;
        newIncident = {
          id: incId,
          motoristId: 'mot_miguel',
          linkedPlate: 'NAA 4821',
          corridor: 'NLEX',
          locationLabel: 'KM 21.6 Northbound — Marilao Shoulder Bay',
          coordinates: '14.7641° N, 120.9612° E',
          priority: 'Normal',
          officerName: 'Officer D. Soriano',
          unitCallsign: 'PATROL-NLEX-07',
          status: 'Resolved',
          createdAtUtc: nowUtc,
          updatedAtUtc: nowUtc,
          summary:
            'Field Officer synced offline evidence bundle (2 photos) after assisting motorist with loose windshield RFID sticker and requesting CRM replacement guidance.',
          evidenceCount: 2,
        };
        newTicket = {
          id: ticketId,
          version: 1,
          requestId: `req_off_${Date.now().toString(36)}`,
          correlationId,
          sourceApp: 'field_officer_app',
          sourceEndpoint: 'POST /v1/assignments/{id}/updates',
          subject: `Officer handoff ${incId}: damaged One RFID tag replacement for plate NAA 4821`,
          description:
            'Field Officer D. Soriano reconnected from offline mode, synced 2 field evidence photos for INC-2026-' +
            suffix +
            ', and escalated a CRM follow-up so Miguel Santos can schedule a windshield RFID replacement.',
          queueType: 'field_incident',
          status: 'open',
          priority: 'medium',
          channel: 'Field Officer App',
          motoristId: 'mot_miguel',
          linkedTripId: null,
          linkedNoticeId: null,
          linkedIncidentId: incId,
          linkedLaneId: null,
          assigneeId: null,
          resolutionCode: null,
          reopenReason: null,
          tags: ['officer-offline-sync', 'rfid-damage', 'nlex'],
          createdAtUtc: nowUtc,
          updatedAtUtc: nowUtc,
          slaDueAtUtc: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          firstRespondedAtUtc: null,
          resolvedAtUtc: null,
          closedAtUtc: null,
          adjustments: [],
          dynamicsSync: {
            externalCaseId: d365Id,
            syncState: syncFailed ? 'pending_retry' : 'synced',
            lastSyncedAtUtc: syncFailed ? null : nowUtc,
            retryCount: syncFailed ? 1 : 0,
          },
          thread: [
            {
              id: `msg_${Date.now()}_off`,
              type: 'system_event',
              authorId: 'system',
              authorName: 'Field Officer App',
              body: `Offline assignment update replayed in order (Acknowledged → En Route → On Scene → Resolved) with 2 field evidence photos attached to ${incId}.`,
              createdAtUtc: nowUtc,
            },
          ],
        };
        summary = `Ingested Field Officer App offline sync (${incId}) into Field Incidents (${ticketId}).`;
        outboxEvent = {
          eventId: `evt_wp_${Date.now().toString(36)}`,
          eventType: 'incident.synced.v1',
          entityId: ticketId,
          entityVersion: 1,
          occurredAtUtc: nowUtc,
          correlationId,
          deliveryState: 'delivered',
          summary,
        };
        auditEntry = {
          id: `aud_${Date.now()}`,
          actor: 'Field Officer App',
          action: 'intake.officer_handoff_synced',
          entityType: 'intake',
          entityId: ticketId,
          reason: `Replayed offline field update and linked ${incId}`,
          timestampUtc: nowUtc,
          correlationId,
        };
      } else if (scenario === 'lane_outage') {
        const noticeId = `NTC-2026-${4420 + (suffix % 500)}`;
        const obsId = `OBS-SLEX-0${suffix}4`;
        newNotice = {
          id: noticeId,
          observationId: obsId,
          motoristId: 'mot_trisha',
          plateRead: 'NGQ 7742',
          rfidRead: null,
          confidence: 0.69,
          reportedClass: 2,
          corridor: 'SLEX',
          plaza: 'Calamba Exit Gantry',
          laneId: 'SLEX-CLB-L02',
          capturedAtUtc: new Date(Date.now() - 18 * 60000).toISOString(),
          ingestedAtUtc: nowUtc,
          reason:
            'Delayed offline SQLite batch upload with 69% OCR read and class sensor conflict',
          reviewerName: 'Pending Command Review',
          reviewDecision: 'Pending',
          penaltyCentavos: 35000,
          evidenceId: `EVD-SLEX-${suffix}-IMG`,
          evidenceSummary:
            'Night glare frame from SLEX-CLB-L02 after 18-minute WAN drop; RFID antenna heartbeat returned warning state.',
          isSimulated: true,
        };
        newTicket = {
          id: ticketId,
          version: 1,
          requestId: `req_lane_${Date.now().toString(36)}`,
          correlationId,
          sourceApp: 'toll_lane_simulator',
          sourceEndpoint: 'POST /v1/lane-observations/batch',
          subject: `Lane SLEX-CLB-L02 WAN recovery replay & low-confidence capture (${obsId})`,
          description:
            `Toll Lane Simulator replayed queued SQLite observations from SLEX-CLB-L02 after connectivity restored. Observation ${obsId} scored 69% plate confidence with missing RFID read and triggered review notice ${noticeId}.`,
          queueType: 'lane_anomaly',
          status: 'open',
          priority: 'high',
          channel: 'Toll Lane Simulator',
          motoristId: 'mot_trisha',
          linkedTripId: null,
          linkedNoticeId: noticeId,
          linkedIncidentId: null,
          linkedLaneId: 'SLEX-CLB-L02',
          assigneeId: null,
          resolutionCode: null,
          reopenReason: null,
          tags: ['lane-recovery', 'sqlite-buffer', 'slex'],
          createdAtUtc: nowUtc,
          updatedAtUtc: nowUtc,
          slaDueAtUtc: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
          firstRespondedAtUtc: null,
          resolvedAtUtc: null,
          closedAtUtc: null,
          adjustments: [],
          dynamicsSync: {
            externalCaseId: d365Id,
            syncState: syncFailed ? 'pending_retry' : 'synced',
            lastSyncedAtUtc: syncFailed ? null : nowUtc,
            retryCount: syncFailed ? 1 : 0,
          },
          thread: [
            {
              id: `msg_${Date.now()}_lane`,
              type: 'system_event',
              authorId: 'system',
              authorName: 'Toll Lane Simulator',
              body: `Batch replay acknowledged from SLEX-CLB-L02. Flagged observation ${obsId} routed to Command review (${noticeId}) and CRM Lane Anomalies (${ticketId}).`,
              createdAtUtc: nowUtc,
            },
          ],
        };
        summary = `Ingested Toll Lane Simulator anomaly (${obsId}) into Lane Anomalies (${ticketId}).`;
        outboxEvent = {
          eventId: `evt_wp_${Date.now().toString(36)}`,
          eventType: 'lane.anomaly.ingested.v1',
          entityId: ticketId,
          entityVersion: 1,
          occurredAtUtc: nowUtc,
          correlationId,
          deliveryState: 'delivered',
          summary,
        };
        auditEntry = {
          id: `aud_${Date.now()}`,
          actor: 'Toll Lane Simulator',
          action: 'intake.lane_anomaly_created',
          entityType: 'intake',
          entityId: ticketId,
          reason: `Replayed delayed observation ${obsId} from SLEX-CLB-L02`,
          timestampUtc: nowUtc,
          correlationId,
        };
      } else {
        // customer_dispute
        newTicket = {
          id: ticketId,
          version: 1,
          requestId: `req_mob_${Date.now().toString(36)}`,
          correlationId,
          sourceApp: 'customer_mobile',
          sourceEndpoint: 'POST /v1/me/tickets',
          subject: `Customer Mobile dispute on trip TRP-2026-8835 (NLEX Mindanao Ave.–Marilao)`,
          description:
            'Submitted from Customer Mobile app: My test wallet deducted ₱79.00 on TRP-2026-8835, but the entry timestamp shows 14 minutes earlier than when I entered Mindanao Ave. Link. Please check the lane clock sync.',
          queueType: 'toll_dispute',
          status: 'open',
          priority: 'medium',
          channel: 'Customer Mobile',
          motoristId: 'mot_miguel',
          linkedTripId: 'TRP-2026-8835',
          linkedNoticeId: null,
          linkedIncidentId: null,
          linkedLaneId: 'NLEX-MAR-L02',
          assigneeId: null,
          resolutionCode: null,
          reopenReason: null,
          tags: ['mobile-dispute', 'clock-sync', 'nlex'],
          createdAtUtc: nowUtc,
          updatedAtUtc: nowUtc,
          slaDueAtUtc: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          firstRespondedAtUtc: null,
          resolvedAtUtc: null,
          closedAtUtc: null,
          adjustments: [],
          dynamicsSync: {
            externalCaseId: d365Id,
            syncState: syncFailed ? 'pending_retry' : 'synced',
            lastSyncedAtUtc: syncFailed ? null : nowUtc,
            retryCount: syncFailed ? 1 : 0,
          },
          thread: [
            {
              id: `msg_${Date.now()}_mob`,
              type: 'customer_message',
              authorId: 'mot_miguel',
              authorName: 'Miguel Santos',
              body: 'My test wallet deducted ₱79.00 on TRP-2026-8835, but the entry timestamp in my mobile app shows 14 minutes earlier than when I entered Mindanao Ave. Link. Can support verify the lane capture time?',
              createdAtUtc: nowUtc,
            },
          ],
        };
        summary = `Ingested Customer Mobile dispute on TRP-2026-8835 into Toll Disputes (${ticketId}).`;
        outboxEvent = {
          eventId: `evt_wp_${Date.now().toString(36)}`,
          eventType: 'ticket.created.v1',
          entityId: ticketId,
          entityVersion: 1,
          occurredAtUtc: nowUtc,
          correlationId,
          deliveryState: 'delivered',
          summary,
        };
        auditEntry = {
          id: `aud_${Date.now()}`,
          actor: 'Customer Mobile',
          action: 'intake.mobile_dispute_created',
          entityType: 'intake',
          entityId: ticketId,
          reason: 'Motorist submitted linked trip dispute via POST /v1/me/tickets',
          timestampUtc: nowUtc,
          correlationId,
        };
      }

      setState((prev) => ({
        ...prev,
        nextCaseNumber: prev.nextCaseNumber + 1,
        nextD365Number: prev.nextD365Number + 1,
        incidents: newIncident ? [newIncident, ...prev.incidents] : prev.incidents,
        notices: newNotice ? [newNotice, ...prev.notices] : prev.notices,
        tickets: [newTicket, ...prev.tickets],
        outbox: [outboxEvent, ...prev.outbox],
        auditLog: [auditEntry, ...prev.auditLog],
      }));

      return { ticketId, summary };
    },
    []
  );

  const updateTicket = useCallback(
    (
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
    ) => {
      const nowUtc = new Date().toISOString();

      setState((prev) => {
        const actor =
          prev.agents.find((a) => a.id === prev.activeAgentId)?.name ?? 'Agent';
        const target = prev.tickets.find((t) => t.id === ticketId);
        if (!target) return prev;

        const nextVersion = target.version + 1;
        const events: string[] = [];
        let actionName = 'ticket.updated';

        if (patch.status && patch.status !== target.status) {
          const isReopen =
            (target.status === 'resolved' || target.status === 'closed') &&
            (patch.status === 'open' || patch.status === 'in_progress');
          if (isReopen) {
            actionName = 'ticket.reopened';
            events.push(
              `${actor} reopened case to ${STATUS_LABELS[patch.status]}${
                patch.reopenReason ? ` — Reason: ${patch.reopenReason}` : ''
              }.`
            );
          } else if (patch.status === 'resolved') {
            actionName = 'ticket.resolved';
            const resCode = patch.resolutionCode ?? target.resolutionCode;
            events.push(
              `${actor} marked case as Resolved${
                resCode ? ` (${RESOLUTION_CODE_LABELS[resCode]})` : ''
              }.`
            );
          } else {
            actionName = 'ticket.status_changed';
            events.push(
              `${actor} changed status from ${STATUS_LABELS[target.status]} to ${STATUS_LABELS[patch.status]}.`
            );
          }
        }
        if (patch.priority && patch.priority !== target.priority) {
          events.push(
            `${actor} changed priority from ${PRIORITY_LABELS[target.priority]} to ${PRIORITY_LABELS[patch.priority]}.`
          );
        }
        if (
          patch.assigneeId !== undefined &&
          patch.assigneeId !== target.assigneeId
        ) {
          const nextAssignee = patch.assigneeId
            ? prev.agents.find((a) => a.id === patch.assigneeId)?.name ?? 'Agent'
            : 'Unassigned';
          events.push(`${actor} assigned case to ${nextAssignee}.`);
        }

        const newThreadEntries = events.map((body, idx) => ({
          id: `evt_${Date.now()}_${idx}`,
          type: 'system_event' as const,
          authorId: 'system',
          authorName: 'System',
          body,
          createdAtUtc: nowUtc,
        }));

        const nextStatus = patch.status ?? target.status;
        const resolvedAtUtc =
          nextStatus === 'resolved' || nextStatus === 'closed'
            ? target.resolvedAtUtc ?? nowUtc
            : null;
        const closedAtUtc =
          nextStatus === 'closed' ? target.closedAtUtc ?? nowUtc : null;

        const syncFailed = prev.simulateAdapterFailure;

        const updatedTickets = prev.tickets.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                ...patch,
                version: nextVersion,
                resolvedAtUtc,
                closedAtUtc,
                updatedAtUtc: nowUtc,
                dynamicsSync: {
                  ...t.dynamicsSync,
                  syncState: syncFailed
                    ? ('pending_retry' as const)
                    : ('synced' as const),
                  lastSyncedAtUtc: syncFailed
                    ? t.dynamicsSync.lastSyncedAtUtc
                    : nowUtc,
                  retryCount: syncFailed ? t.dynamicsSync.retryCount + 1 : 0,
                  lastError: syncFailed
                    ? 'Simulated HTTP 503 timeout from Dynamics 365 sandbox'
                    : undefined,
                },
                thread: [...t.thread, ...newThreadEntries],
              }
            : t
        );

        const nextOutbox = [...prev.outbox];
        if (actionName === 'ticket.resolved') {
          nextOutbox.unshift({
            eventId: `evt_wp_${Date.now().toString(36)}`,
            eventType: 'ticket.resolved.v1',
            entityId: ticketId,
            entityVersion: nextVersion,
            occurredAtUtc: nowUtc,
            correlationId: target.correlationId,
            deliveryState: 'delivered',
            summary: `Public resolution published back to ${SOURCE_APP_LABELS[target.sourceApp]} for ${ticketId}.`,
          });
        } else if (actionName === 'ticket.reopened') {
          nextOutbox.unshift({
            eventId: `evt_wp_${Date.now().toString(36)}`,
            eventType: 'ticket.reopened.v1',
            entityId: ticketId,
            entityVersion: nextVersion,
            occurredAtUtc: nowUtc,
            correlationId: target.correlationId,
            deliveryState: 'delivered',
            summary: `Case ${ticketId} reopened: ${patch.reopenReason ?? 'Agent review'}.`,
          });
        }

        const newAudit: AuditEntry = {
          id: `aud_${Date.now()}`,
          actor,
          action: actionName,
          entityType: 'ticket',
          entityId: ticketId,
          reason:
            auditReason ||
            patch.reopenReason ||
            events[0] ||
            'Case fields updated',
          timestampUtc: nowUtc,
          correlationId: target.correlationId,
        };

        return {
          ...prev,
          tickets: updatedTickets,
          outbox: nextOutbox,
          auditLog: [newAudit, ...prev.auditLog],
        };
      });
    },
    []
  );

  const addThreadMessage = useCallback(
    (
      ticketId: string,
      type: 'agent_reply' | 'internal_note',
      body: string,
      resolveWithCode?: ResolutionCode
    ) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      const nowUtc = new Date().toISOString();

      setState((prev) => {
        const actor =
          prev.agents.find((a) => a.id === prev.activeAgentId) ?? prev.agents[0];
        const target = prev.tickets.find((t) => t.id === ticketId);
        if (!target) return prev;

        const nextVersion = target.version + 1;
        const nextEntries = [
          ...target.thread,
          {
            id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type,
            authorId: actor.id,
            authorName: actor.name,
            body: trimmed,
            createdAtUtc: nowUtc,
          },
        ];

        let nextStatus: CaseStatus = target.status;
        let resolvedAtUtc = target.resolvedAtUtc;
        let resolutionCode = target.resolutionCode;

        if (resolveWithCode) {
          nextStatus = 'resolved';
          resolvedAtUtc = nowUtc;
          resolutionCode = resolveWithCode;
          nextEntries.push({
            id: `evt_${Date.now()}_res`,
            type: 'system_event',
            authorId: 'system',
            authorName: 'System',
            body: `${actor.name} resolved case (${RESOLUTION_CODE_LABELS[resolveWithCode]}).`,
            createdAtUtc: nowUtc,
          });
        } else if (type === 'agent_reply' && target.status === 'open') {
          nextStatus = 'in_progress';
        }

        const nextOutbox = [...prev.outbox];
        if (type === 'agent_reply') {
          nextOutbox.unshift({
            eventId: `evt_wp_${Date.now().toString(36)}`,
            eventType: resolveWithCode
              ? 'ticket.resolved.v1'
              : 'ticket.replied.v1',
            entityId: ticketId,
            entityVersion: nextVersion,
            occurredAtUtc: nowUtc,
            correlationId: target.correlationId,
            deliveryState: 'delivered',
            summary: resolveWithCode
              ? `Public reply and resolution (${resolveWithCode}) published to ${SOURCE_APP_LABELS[target.sourceApp]}.`
              : `Public reply published to Customer Mobile timeline for ${ticketId}.`,
          });
        }

        const newAudit: AuditEntry = {
          id: `aud_${Date.now()}`,
          actor: actor.name,
          action:
            type === 'internal_note'
              ? 'ticket.internal_note_added'
              : resolveWithCode
              ? 'ticket.replied_and_resolved'
              : 'ticket.public_reply_sent',
          entityType: 'ticket',
          entityId: ticketId,
          reason:
            type === 'internal_note'
              ? 'Internal CRM note recorded (restricted from customer timeline)'
              : resolveWithCode
              ? `Resolved with code ${resolveWithCode}`
              : 'Published public response to motorist',
          timestampUtc: nowUtc,
          correlationId: target.correlationId,
        };

        return {
          ...prev,
          tickets: prev.tickets.map((t) =>
            t.id === ticketId
              ? {
                  ...t,
                  version: nextVersion,
                  status: nextStatus,
                  resolutionCode,
                  resolvedAtUtc,
                  firstRespondedAtUtc:
                    type === 'agent_reply'
                      ? t.firstRespondedAtUtc ?? nowUtc
                      : t.firstRespondedAtUtc,
                  updatedAtUtc: nowUtc,
                  thread: nextEntries,
                }
              : t
          ),
          outbox: nextOutbox,
          auditLog: [newAudit, ...prev.auditLog],
        };
      });
    },
    []
  );

  const requestMonetaryAdjustment = useCallback(
    (
      ticketId: string,
      targetType: 'trip' | 'notice',
      targetId: string,
      amountCentavos: number,
      reason: string
    ) => {
      if (amountCentavos <= 0 || !reason.trim()) return;
      const nowUtc = new Date().toISOString();

      setState((prev) => {
        const actor =
          prev.agents.find((a) => a.id === prev.activeAgentId) ?? prev.agents[0];
        const ticket = prev.tickets.find((t) => t.id === ticketId);
        if (!ticket) return prev;

        const adjId = `ADJ-${Math.floor(902 + Math.random() * 890)}`;
        const nextVersion = ticket.version + 1;

        const newAdj = {
          id: adjId,
          ticketId,
          targetType,
          targetId,
          amountCentavos,
          reason: reason.trim(),
          status: 'pending_approval' as const,
          requestedBy: actor.name,
          requestedAtUtc: nowUtc,
        };

        const outboxEvt: OutboxEvent = {
          eventId: `evt_wp_${Date.now().toString(36)}`,
          eventType: 'trip.adjustment.requested.v1',
          entityId: ticketId,
          entityVersion: nextVersion,
          occurredAtUtc: nowUtc,
          correlationId: ticket.correlationId,
          deliveryState: 'delivered',
          summary: `Adjustment ${adjId} (${formatPhpFromCentavos(amountCentavos)}) requested on ${targetId}.`,
        };

        const audit: AuditEntry = {
          id: `aud_${Date.now()}`,
          actor: actor.name,
          action: 'adjustment.requested',
          entityType: 'adjustment',
          entityId: adjId,
          reason: `${formatPhpFromCentavos(amountCentavos)} (${amountCentavos} centavos) on ${targetId}: ${reason.trim()}`,
          timestampUtc: nowUtc,
          correlationId: ticket.correlationId,
        };

        return {
          ...prev,
          tickets: prev.tickets.map((t) =>
            t.id === ticketId
              ? {
                  ...t,
                  version: nextVersion,
                  updatedAtUtc: nowUtc,
                  adjustments: [newAdj, ...t.adjustments],
                  thread: [
                    ...t.thread,
                    {
                      id: `evt_${Date.now()}_adj`,
                      type: 'system_event',
                      authorId: 'system',
                      authorName: 'System',
                      body: `${actor.name} requested a monetary adjustment (${adjId}) of ${formatPhpFromCentavos(amountCentavos)} on ${targetId} — awaiting authorized supervisor approval.`,
                      createdAtUtc: nowUtc,
                    },
                  ],
                }
              : t
          ),
          outbox: [outboxEvt, ...prev.outbox],
          auditLog: [audit, ...prev.auditLog],
        };
      });
    },
    []
  );

  const decideMonetaryAdjustment = useCallback(
    (
      ticketId: string,
      adjustmentId: string,
      decision: 'approved' | 'rejected',
      decisionNote: string
    ) => {
      const nowUtc = new Date().toISOString();

      setState((prev) => {
        const actor =
          prev.agents.find((a) => a.id === prev.activeAgentId) ?? prev.agents[0];
        if (!actor.canApproveAdjustments) return prev;

        const ticket = prev.tickets.find((t) => t.id === ticketId);
        const adj = ticket?.adjustments.find((a) => a.id === adjustmentId);
        if (!ticket || !adj || adj.status !== 'pending_approval') return prev;

        const nextVersion = ticket.version + 1;
        const walletRef =
          decision === 'approved'
            ? `CRD-WP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${adjustmentId.replace('ADJ-', '')}`
            : undefined;

        const updatedMotorists =
          decision === 'approved' && ticket.motoristId
            ? prev.motorists.map((m) =>
                m.id === ticket.motoristId
                  ? {
                      ...m,
                      walletBalanceCentavos:
                        m.walletBalanceCentavos + adj.amountCentavos,
                    }
                  : m
              )
            : prev.motorists;

        const updatedTrips =
          decision === 'approved' && adj.targetType === 'trip'
            ? prev.trips.map((tr) =>
                tr.id === adj.targetId ? { ...tr, status: 'Adjusted' as const } : tr
              )
            : prev.trips;

        const updatedNotices =
          decision === 'approved' && adj.targetType === 'notice'
            ? prev.notices.map((nt) =>
                nt.id === adj.targetId
                  ? { ...nt, reviewDecision: 'Dismissed' as const }
                  : nt
              )
            : prev.notices;

        const outboxEvt: OutboxEvent = {
          eventId: `evt_wp_${Date.now().toString(36)}`,
          eventType: 'trip.adjustment.approved.v1',
          entityId: ticketId,
          entityVersion: nextVersion,
          occurredAtUtc: nowUtc,
          correlationId: ticket.correlationId,
          deliveryState: 'delivered',
          summary:
            decision === 'approved'
              ? `Approved ${adjustmentId} (${formatPhpFromCentavos(adj.amountCentavos)}) — wallet credit ${walletRef} posted.`
              : `Rejected adjustment ${adjustmentId} on ${adj.targetId}.`,
        };

        const audit: AuditEntry = {
          id: `aud_${Date.now()}`,
          actor: actor.name,
          action:
            decision === 'approved'
              ? 'adjustment.approved'
              : 'adjustment.rejected',
          entityType: 'adjustment',
          entityId: adjustmentId,
          reason:
            decision === 'approved'
              ? `Credited ${adj.amountCentavos} centavos (${walletRef}): ${decisionNote || adj.reason}`
              : `Rejected: ${decisionNote || 'Does not qualify under tariff policy'}`,
          timestampUtc: nowUtc,
          correlationId: ticket.correlationId,
        };

        return {
          ...prev,
          motorists: updatedMotorists,
          trips: updatedTrips,
          notices: updatedNotices,
          tickets: prev.tickets.map((t) =>
            t.id === ticketId
              ? {
                  ...t,
                  version: nextVersion,
                  updatedAtUtc: nowUtc,
                  adjustments: t.adjustments.map((a) =>
                    a.id === adjustmentId
                      ? {
                          ...a,
                          status: decision,
                          decidedBy: actor.name,
                          decidedAtUtc: nowUtc,
                          decisionNote: decisionNote.trim() || undefined,
                          walletRef,
                        }
                      : a
                  ),
                  thread: [
                    ...t.thread,
                    {
                      id: `evt_${Date.now()}_adjdec`,
                      type: 'system_event',
                      authorId: 'system',
                      authorName: 'System',
                      body:
                        decision === 'approved'
                          ? `${actor.name} approved adjustment ${adjustmentId} (${formatPhpFromCentavos(adj.amountCentavos)}). Test wallet credit ${walletRef} recorded.`
                          : `${actor.name} rejected adjustment ${adjustmentId}${decisionNote ? `: ${decisionNote}` : '.'}`,
                      createdAtUtc: nowUtc,
                    },
                  ],
                }
              : t
          ),
          outbox: [outboxEvt, ...prev.outbox],
          auditLog: [audit, ...prev.auditLog],
        };
      });
    },
    []
  );

  const bulkUpdateTickets = useCallback(
    (
      ticketIds: string[],
      patch: Partial<Pick<Ticket, 'status' | 'priority' | 'assigneeId'>>
    ) => {
      if (ticketIds.length === 0) return;
      const idSet = new Set(ticketIds);
      const nowUtc = new Date().toISOString();

      setState((prev) => {
        const actor =
          prev.agents.find((a) => a.id === prev.activeAgentId)?.name ?? 'Agent';

        return {
          ...prev,
          tickets: prev.tickets.map((ticket) => {
            if (!idSet.has(ticket.id)) return ticket;
            const nextStatus = patch.status ?? ticket.status;
            const summaryParts: string[] = [];
            if (patch.status && patch.status !== ticket.status) {
              summaryParts.push(`status to ${STATUS_LABELS[patch.status]}`);
            }
            if (patch.priority && patch.priority !== ticket.priority) {
              summaryParts.push(`priority to ${PRIORITY_LABELS[patch.priority]}`);
            }
            if (
              patch.assigneeId !== undefined &&
              patch.assigneeId !== ticket.assigneeId
            ) {
              const name = patch.assigneeId
                ? prev.agents.find((a) => a.id === patch.assigneeId)?.name ??
                  'Agent'
                : 'Unassigned';
              summaryParts.push(`assignee to ${name}`);
            }

            return {
              ...ticket,
              ...patch,
              version: ticket.version + 1,
              resolvedAtUtc:
                nextStatus === 'resolved' || nextStatus === 'closed'
                  ? ticket.resolvedAtUtc ?? nowUtc
                  : null,
              updatedAtUtc: nowUtc,
              thread:
                summaryParts.length > 0
                  ? [
                      ...ticket.thread,
                      {
                        id: `evt_${Date.now()}_${ticket.id}`,
                        type: 'system_event' as const,
                        authorId: 'system',
                        authorName: 'System',
                        body: `${actor} bulk-updated ${summaryParts.join(', ')}.`,
                        createdAtUtc: nowUtc,
                      },
                    ]
                  : ticket.thread,
            };
          }),
        };
      });
    },
    []
  );

  const deleteTickets = useCallback((ticketIds: string[]) => {
    const idSet = new Set(ticketIds);
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.filter((t) => !idSet.has(t.id)),
    }));
  }, []);

  const topUpMotoristWallet = useCallback(
    (motoristId: string, amountCentavos: number) => {
      if (amountCentavos <= 0) return;
      const nowUtc = new Date().toISOString();
      const correlationId = makeCorrelationId();

      setState((prev) => {
        const actor =
          prev.agents.find((a) => a.id === prev.activeAgentId)?.name ?? 'Agent';
        const motorist = prev.motorists.find((m) => m.id === motoristId);
        if (!motorist) return prev;

        return {
          ...prev,
          motorists: prev.motorists.map((m) =>
            m.id === motoristId
              ? {
                  ...m,
                  walletBalanceCentavos: m.walletBalanceCentavos + amountCentavos,
                }
              : m
          ),
          auditLog: [
            {
              id: `aud_${Date.now()}`,
              actor,
              action: 'wallet.simulated_topup',
              entityType: 'motorist',
              entityId: motoristId,
              reason: `Simulated top-up of ${formatPhpFromCentavos(amountCentavos)} (${amountCentavos} centavos) for ${motorist.name}`,
              timestampUtc: nowUtc,
              correlationId,
            },
            ...prev.auditLog,
          ],
        };
      });
    },
    []
  );

  const updateMotoristNotes = useCallback(
    (motoristId: string, notes: string) => {
      setState((prev) => ({
        ...prev,
        motorists: prev.motorists.map((m) =>
          m.id === motoristId ? { ...m, notes } : m
        ),
      }));
    },
    []
  );

  const createMotorist = useCallback(
    (input: Omit<Motorist, 'id' | 'createdAtUtc'>): Motorist => {
      const created: Motorist = {
        ...input,
        id: `mot_${Date.now().toString(36)}`,
        createdAtUtc: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        motorists: [created, ...prev.motorists],
      }));
      return created;
    },
    []
  );

  const setAdapterMode = useCallback((mode: AdapterMode) => {
    const nowUtc = new Date().toISOString();
    setState((prev) => {
      const actor =
        prev.agents.find((a) => a.id === prev.activeAgentId)?.name ?? 'Agent';
      return {
        ...prev,
        adapterMode: mode,
        auditLog: [
          {
            id: `aud_${Date.now()}`,
            actor,
            action: 'adapter.mode_switched',
            entityType: 'adapter',
            entityId: mode,
            reason: `Selected case system of record: ${
              mode === 'dynamics_365_sandbox'
                ? 'Microsoft Dynamics 365 Sandbox Adapter'
                : 'WestPass Local System of Record'
            }`,
            timestampUtc: nowUtc,
            correlationId: makeCorrelationId(),
          },
          ...prev.auditLog,
        ],
      };
    });
  }, []);

  const setSimulateAdapterFailure = useCallback((enabled: boolean) => {
    setState((prev) => ({ ...prev, simulateAdapterFailure: enabled }));
  }, []);

  const retryDynamicsSync = useCallback((ticketId?: string) => {
    const nowUtc = new Date().toISOString();
    setState((prev) => {
      const actor =
        prev.agents.find((a) => a.id === prev.activeAgentId)?.name ?? 'Agent';
      const targets = prev.tickets.filter((t) =>
        ticketId ? t.id === ticketId : t.dynamicsSync.syncState !== 'synced'
      );
      if (targets.length === 0) return prev;
      const targetIds = new Set(targets.map((t) => t.id));

      return {
        ...prev,
        tickets: prev.tickets.map((t) =>
          targetIds.has(t.id)
            ? {
                ...t,
                dynamicsSync: {
                  ...t.dynamicsSync,
                  syncState: 'synced',
                  lastSyncedAtUtc: nowUtc,
                  lastError: undefined,
                },
              }
            : t
        ),
        outbox: prev.outbox.map((ev) =>
          ev.eventType === 'crm.d365.sync.v1' && targetIds.has(ev.entityId)
            ? { ...ev, deliveryState: 'delivered' }
            : ev
        ),
        auditLog: [
          {
            id: `aud_${Date.now()}`,
            actor,
            action: 'adapter.d365_retry_succeeded',
            entityType: 'adapter',
            entityId: ticketId ?? `${targets.length} cases`,
            reason: 'Dynamics 365 external case sync completed on retry',
            timestampUtc: nowUtc,
            correlationId: makeCorrelationId(),
          },
          ...prev.auditLog,
        ],
      };
    });
  }, []);

  const buildAttachmentsForTicket = (
    current: CrmState,
    ticket: Ticket
  ): string[] => {
    const attachments: string[] = [];
    if (ticket.linkedNoticeId) {
      const notice = current.notices.find((n) => n.id === ticket.linkedNoticeId);
      attachments.push(`Notice ${ticket.linkedNoticeId} (Simulated Test Notice)`);
      if (notice?.evidenceId) {
        attachments.push(`Lane Capture Frame ${notice.evidenceId}`);
      }
    }
    if (ticket.linkedTripId) {
      attachments.push(`Trip Tariff Record ${ticket.linkedTripId}`);
    }
    if (ticket.linkedIncidentId) {
      attachments.push(
        `Field Dispatch Summary ${ticket.linkedIncidentId} (Separate from billing validity)`
      );
    }
    if (ticket.linkedLaneId) {
      attachments.push(`Lane Telemetry Log ${ticket.linkedLaneId}`);
    }
    if (attachments.length === 0) {
      attachments.push(`Case Summary ${ticket.id} (Internal CRM notes excluded)`);
    }
    return attachments;
  };

  const createLtoTransmittal = useCallback(
    (input: {
      ticketId: string;
      division: LtoDivision;
      category: LtoEndorsementCategory;
      summaryRemarks: string;
      transmitNow: boolean;
    }): { transmittalId: string; status: LtoTransmittalStatus } | null => {
      const current = stateRef.current;
      const ticket = current.tickets.find((t) => t.id === input.ticketId);
      if (!ticket || !input.summaryRemarks.trim()) return null;

      const actor =
        current.agents.find((a) => a.id === current.activeAgentId)?.name ??
        'Agent';
      const nowUtc = new Date().toISOString();
      const transmittalId = `LTO-MO-2026-${String(current.nextLtoRefNumber).padStart(4, '0')}`;
      const batchId = input.transmitNow
        ? `LTO-BATCH-2026-${String(current.nextLtoBatchNumber).padStart(3, '0')}`
        : null;
      const motorist = ticket.motoristId
        ? current.motorists.find((m) => m.id === ticket.motoristId)
        : undefined;
      const notice = ticket.linkedNoticeId
        ? current.notices.find((n) => n.id === ticket.linkedNoticeId)
        : undefined;
      const plateNumber =
        notice?.plateRead ?? motorist?.vehicles[0]?.plateNumber ?? null;

      const status: LtoTransmittalStatus = input.transmitNow
        ? 'submitted'
        : 'queued';

      const newRecord: LtoTransmittalRecord = {
        id: transmittalId,
        batchId,
        ticketId: ticket.id,
        division: input.division,
        category: input.category,
        status,
        plateNumber,
        linkedNoticeId: ticket.linkedNoticeId,
        linkedTripId: ticket.linkedTripId,
        linkedIncidentId: ticket.linkedIncidentId,
        summaryRemarks: input.summaryRemarks.trim(),
        includedAttachments: buildAttachmentsForTicket(current, ticket),
        preparedBy: actor,
        transmittedBy: input.transmitNow ? actor : null,
        createdAtUtc: nowUtc,
        transmittedAtUtc: input.transmitNow ? nowUtc : null,
        acknowledgedAtUtc: null,
        ltoReceivingRef: null,
        ltoFeedbackNote: null,
        isSimulated: true,
      };

      const threadNote = input.transmitNow
        ? `${actor} transmitted case packet ${transmittalId} (${batchId}) to ${LTO_DIVISION_SHORT[input.division]}. Internal CRM notes excluded.`
        : `${actor} queued case packet ${transmittalId} for transmittal to ${LTO_DIVISION_SHORT[input.division]}.`;

      const outboxEvent: OutboxEvent = {
        eventId: `evt_wp_${Date.now().toString(36)}`,
        eventType: 'lto.transmittal.submitted.v1',
        entityId: ticket.id,
        entityVersion: ticket.version + 1,
        occurredAtUtc: nowUtc,
        correlationId: ticket.correlationId,
        deliveryState: 'delivered',
        summary: input.transmitNow
          ? `Transmittal ${transmittalId} (${batchId}) dispatched to ${LTO_DIVISION_SHORT[input.division]}.`
          : `Transmittal ${transmittalId} queued for LTO Main Office dispatch.`,
      };

      const auditEntry: AuditEntry = {
        id: `aud_${Date.now()}`,
        actor,
        action: input.transmitNow
          ? 'lto.transmittal_submitted'
          : 'lto.transmittal_queued',
        entityType: 'lto',
        entityId: transmittalId,
        reason: `${ticket.id} → ${LTO_DIVISION_SHORT[input.division]}: ${input.summaryRemarks.trim()}`,
        timestampUtc: nowUtc,
        correlationId: ticket.correlationId,
      };

      setState((prev) => ({
        ...prev,
        nextLtoRefNumber: prev.nextLtoRefNumber + 1,
        nextLtoBatchNumber: input.transmitNow
          ? prev.nextLtoBatchNumber + 1
          : prev.nextLtoBatchNumber,
        ltoTransmittals: [newRecord, ...prev.ltoTransmittals],
        tickets: prev.tickets.map((t) =>
          t.id === ticket.id
            ? {
                ...t,
                version: t.version + 1,
                updatedAtUtc: nowUtc,
                thread: [
                  ...t.thread,
                  {
                    id: `evt_${Date.now()}_lto`,
                    type: 'system_event',
                    authorId: 'system',
                    authorName: 'System',
                    body: threadNote,
                    createdAtUtc: nowUtc,
                  },
                ],
              }
            : t
        ),
        outbox: [outboxEvent, ...prev.outbox],
        auditLog: [auditEntry, ...prev.auditLog],
      }));

      return { transmittalId, status };
    },
    []
  );

  const batchTransmitToLto = useCallback(
    (input: {
      ticketIds: string[];
      division: LtoDivision;
      category: LtoEndorsementCategory;
      summaryRemarks: string;
    }): { batchId: string; count: number } | null => {
      const current = stateRef.current;
      const targetTickets = current.tickets.filter((t) =>
        input.ticketIds.includes(t.id)
      );
      if (targetTickets.length === 0 || !input.summaryRemarks.trim()) {
        return null;
      }

      const actor =
        current.agents.find((a) => a.id === current.activeAgentId)?.name ??
        'Agent';
      const nowUtc = new Date().toISOString();
      const batchId = `LTO-BATCH-2026-${String(current.nextLtoBatchNumber).padStart(3, '0')}`;
      const correlationId = makeCorrelationId();

      const createdRecords: LtoTransmittalRecord[] = [];
      let nextRef = current.nextLtoRefNumber;

      for (const ticket of targetTickets) {
        const transmittalId = `LTO-MO-2026-${String(nextRef).padStart(4, '0')}`;
        nextRef += 1;
        const motorist = ticket.motoristId
          ? current.motorists.find((m) => m.id === ticket.motoristId)
          : undefined;
        const notice = ticket.linkedNoticeId
          ? current.notices.find((n) => n.id === ticket.linkedNoticeId)
          : undefined;
        const plateNumber =
          notice?.plateRead ?? motorist?.vehicles[0]?.plateNumber ?? null;

        createdRecords.push({
          id: transmittalId,
          batchId,
          ticketId: ticket.id,
          division: input.division,
          category: input.category,
          status: 'submitted',
          plateNumber,
          linkedNoticeId: ticket.linkedNoticeId,
          linkedTripId: ticket.linkedTripId,
          linkedIncidentId: ticket.linkedIncidentId,
          summaryRemarks: input.summaryRemarks.trim(),
          includedAttachments: buildAttachmentsForTicket(current, ticket),
          preparedBy: actor,
          transmittedBy: actor,
          createdAtUtc: nowUtc,
          transmittedAtUtc: nowUtc,
          acknowledgedAtUtc: null,
          ltoReceivingRef: null,
          ltoFeedbackNote: null,
          isSimulated: true,
        });
      }

      const recordByTicketId = new Map(
        createdRecords.map((r) => [r.ticketId, r])
      );

      const outboxEvent: OutboxEvent = {
        eventId: `evt_wp_${Date.now().toString(36)}`,
        eventType: 'lto.transmittal.submitted.v1',
        entityId: batchId,
        entityVersion: 1,
        occurredAtUtc: nowUtc,
        correlationId,
        deliveryState: 'delivered',
        summary: `Batch ${batchId} (${createdRecords.length} cases) transmitted to ${LTO_DIVISION_SHORT[input.division]}.`,
      };

      const auditEntry: AuditEntry = {
        id: `aud_${Date.now()}`,
        actor,
        action: 'lto.batch_transmitted',
        entityType: 'lto',
        entityId: batchId,
        reason: `Transmitted ${createdRecords.length} case packets to ${LTO_DIVISION_SHORT[input.division]}: ${input.summaryRemarks.trim()}`,
        timestampUtc: nowUtc,
        correlationId,
      };

      setState((prev) => ({
        ...prev,
        nextLtoRefNumber: nextRef,
        nextLtoBatchNumber: prev.nextLtoBatchNumber + 1,
        ltoTransmittals: [...createdRecords, ...prev.ltoTransmittals],
        tickets: prev.tickets.map((t) => {
          const rec = recordByTicketId.get(t.id);
          if (!rec) return t;
          return {
            ...t,
            version: t.version + 1,
            updatedAtUtc: nowUtc,
            thread: [
              ...t.thread,
              {
                id: `evt_${Date.now()}_${t.id}`,
                type: 'system_event',
                authorId: 'system',
                authorName: 'System',
                body: `${actor} transmitted case in ${batchId} (${rec.id}) to ${LTO_DIVISION_SHORT[input.division]}. Internal CRM notes excluded.`,
                createdAtUtc: nowUtc,
              },
            ],
          };
        }),
        outbox: [outboxEvent, ...prev.outbox],
        auditLog: [auditEntry, ...prev.auditLog],
      }));

      return { batchId, count: createdRecords.length };
    },
    []
  );

  const updateLtoTransmittalStatus = useCallback(
    (
      transmittalId: string,
      nextStatus: LtoTransmittalStatus,
      feedbackNote?: string
    ) => {
      const nowUtc = new Date().toISOString();

      setState((prev) => {
        const actor =
          prev.agents.find((a) => a.id === prev.activeAgentId)?.name ?? 'Agent';
        const target = prev.ltoTransmittals.find((r) => r.id === transmittalId);
        if (!target) return prev;

        const ticket = prev.tickets.find((t) => t.id === target.ticketId);
        const batchId =
          nextStatus === 'submitted' && !target.batchId
            ? `LTO-BATCH-2026-${String(prev.nextLtoBatchNumber).padStart(3, '0')}`
            : target.batchId;
        const ltoReceivingRef =
          nextStatus === 'acknowledged' && !target.ltoReceivingRef
            ? `EASTAVE-RCV-2026-${Math.floor(1000 + Math.random() * 8999)}`
            : target.ltoReceivingRef;

        const updatedTransmittals = prev.ltoTransmittals.map((r) =>
          r.id === transmittalId
            ? {
                ...r,
                batchId,
                status: nextStatus,
                transmittedBy:
                  nextStatus === 'submitted' ? r.transmittedBy ?? actor : r.transmittedBy,
                transmittedAtUtc:
                  nextStatus === 'submitted'
                    ? r.transmittedAtUtc ?? nowUtc
                    : r.transmittedAtUtc,
                acknowledgedAtUtc:
                  nextStatus === 'acknowledged'
                    ? r.acknowledgedAtUtc ?? nowUtc
                    : r.acknowledgedAtUtc,
                ltoReceivingRef,
                ltoFeedbackNote: feedbackNote?.trim() || r.ltoFeedbackNote,
              }
            : r
        );

        const outboxEvt: OutboxEvent = {
          eventId: `evt_wp_${Date.now().toString(36)}`,
          eventType:
            nextStatus === 'submitted'
              ? 'lto.transmittal.submitted.v1'
              : 'lto.transmittal.updated.v1',
          entityId: target.ticketId,
          entityVersion: (ticket?.version ?? 1) + 1,
          occurredAtUtc: nowUtc,
          correlationId: ticket?.correlationId ?? makeCorrelationId(),
          deliveryState: 'delivered',
          summary: `${transmittalId} updated to ${LTO_STATUS_LABELS[nextStatus]}${
            ltoReceivingRef ? ` (${ltoReceivingRef})` : ''
          }.`,
        };

        const auditEntry: AuditEntry = {
          id: `aud_${Date.now()}`,
          actor,
          action: `lto.status_${nextStatus}`,
          entityType: 'lto',
          entityId: transmittalId,
          reason:
            feedbackNote?.trim() ||
            `Updated LTO Main Office status to ${LTO_STATUS_LABELS[nextStatus]}${
              ltoReceivingRef ? ` — Receiving Ref ${ltoReceivingRef}` : ''
            }`,
          timestampUtc: nowUtc,
          correlationId: ticket?.correlationId ?? makeCorrelationId(),
        };

        return {
          ...prev,
          nextLtoBatchNumber:
            nextStatus === 'submitted' && !target.batchId
              ? prev.nextLtoBatchNumber + 1
              : prev.nextLtoBatchNumber,
          ltoTransmittals: updatedTransmittals,
          tickets: prev.tickets.map((t) =>
            t.id === target.ticketId
              ? {
                  ...t,
                  version: t.version + 1,
                  updatedAtUtc: nowUtc,
                  thread: [
                    ...t.thread,
                    {
                      id: `evt_${Date.now()}_ltost`,
                      type: 'system_event',
                      authorId: 'system',
                      authorName: 'System',
                      body: `LTO Main Office transmittal ${transmittalId} marked ${LTO_STATUS_LABELS[nextStatus]}${
                        ltoReceivingRef ? ` (East Ave. Ref: ${ltoReceivingRef})` : ''
                      }${feedbackNote?.trim() ? ` — ${feedbackNote.trim()}` : ''}.`,
                      createdAtUtc: nowUtc,
                    },
                  ],
                }
              : t
          ),
          outbox: [outboxEvt, ...prev.outbox],
          auditLog: [auditEntry, ...prev.auditLog],
        };
      });
    },
    []
  );

  const createMacro = useCallback(
    (input: Omit<ReplyMacro, 'id' | 'updatedAtUtc'>) => {
      const newMacro: ReplyMacro = {
        ...input,
        id: `mac_${Date.now()}`,
        updatedAtUtc: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        macros: [newMacro, ...prev.macros],
      }));
    },
    []
  );

  const updateMacro = useCallback(
    (
      macroId: string,
      patch: Partial<Omit<ReplyMacro, 'id' | 'updatedAtUtc'>>
    ) => {
      setState((prev) => ({
        ...prev,
        macros: prev.macros.map((m) =>
          m.id === macroId
            ? { ...m, ...patch, updatedAtUtc: new Date().toISOString() }
            : m
        ),
      }));
    },
    []
  );

  const deleteMacro = useCallback((macroId: string) => {
    setState((prev) => ({
      ...prev,
      macros: prev.macros.filter((m) => m.id !== macroId),
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    setState(createSeedData());
  }, []);

  return {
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
  };
}
