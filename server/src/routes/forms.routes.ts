import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ApiError, asyncHandler } from '../lib/errors.js';
import { requireAuth, requireRole, type AuthedRequest } from '../lib/auth.js';
import { createOsTicket, ticketMessage } from '../services/osticket.service.js';
import { allocateNumber, withNumberRetry } from '../lib/requestNumbers.js';

// ---------------------------------------------------------------------------
// /api/forms — the digital IT forms beyond the DMR, each modelled on its real
// paper template:
//   wifi          MIS-FORM-010 Network Wireless (SEID user)
//   share-folder  MIS-FORM-027 Sharing Folder Permission Changes
//   net           MIS-FORM-012 Network Connection for non-SEID users
//   vpn           MIS-FORM-024 FortiClient usage
//   accident      MIS-FORM-28 Incident Report (admin only)
// All follow Pending -> In Progress -> Done / Rejected and push an osTicket
// job ticket on submission when the integration is configured.
// ---------------------------------------------------------------------------

const SERVICE_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'] as const;
const SHARE_ACCESS = ['READ_ONLY', 'WRITE_ONLY', 'FULL_ACCESS'] as const;

const requesterFields = {
  requesterName: z.string().trim().max(120).nullish(),
  requesterEmail: z.string().trim().max(200).nullish(),
  globalId: z.string().trim().max(60).nullish(),
  department: z.string().trim().max(120).nullish(),
  branchName: z.string().trim().max(120).nullish(),
  employeeNo: z.string().trim().max(40).nullish(),
};
const periodFields = {
  usePeriodFrom: z.string().trim().nullish(),
  usePeriodTo: z.string().trim().nullish(),
};

const wifiSchema = z.object({
  deviceName: z.string().trim().min(1, 'Device name is required').max(120),
  computerModel: z.string().trim().max(120).nullish(),
  computerId: z.string().trim().max(120).nullish(),
  macAddress: z.string().trim().max(60).nullish(),
  location: z.string().trim().max(160).nullish(),
  purpose: z.string().trim().max(2000).nullish(),
  justification: z.string().trim().max(2000).nullish(),
  ...requesterFields,
  ...periodFields,
});

const accessRow = z.object({
  division: z.string().trim().max(120).nullish(),
  name: z.string().trim().max(120),
  globalId: z.string().trim().max(60).nullish(),
  permission: z.enum(['FA', 'RO', 'WO']),
});

const shareSchema = z.object({
  directoryPath: z.string().trim().min(1, 'Sharing folder address is required').max(300),
  folderName: z.string().trim().max(200).nullish(),
  accessType: z.enum(SHARE_ACCESS),
  bulk: z.boolean().optional(),
  accessList: z.array(accessRow).max(200).optional(),
  targetName: z.string().trim().max(120).nullish(),
  targetDept: z.string().trim().max(120).nullish(),
  targetGlobalId: z.string().trim().max(60).nullish(),
  justification: z.string().trim().max(2000).nullish(),
  ...requesterFields,
});

const guestRow = z.object({
  name: z.string().trim().max(120),
  employeeNo: z.string().trim().max(40).nullish(),
  macAddress: z.string().trim().max(60).nullish(),
  antivirus: z.boolean().optional(),
});

const netSchema = z.object({
  venue: z.string().trim().min(1, 'Venue is required').max(200),
  companyName: z.string().trim().max(200).nullish(),
  purpose: z.string().trim().max(2000).nullish(),
  needPrinter: z.boolean().optional(),
  needEmail: z.boolean().optional(),
  needInternet: z.boolean().optional(),
  qtyUtpCable: z.number().int().min(0).max(500).nullish(),
  qtyHub: z.number().int().min(0).max(100).nullish(),
  guests: z.array(guestRow).min(1, 'At least one non-SEID user row is required').max(5),
  ...requesterFields,
  ...periodFields,
});

const vpnSchema = z.object({
  mode: z.enum(['CREATE_NEW', 'ACTIVATE']),
  targetGlobalId: z.string().trim().max(60).nullish(),
  purpose: z.string().trim().max(2000).nullish(),
  ...requesterFields,
  ...periodFields,
});

const chronologyRow = z.object({ time: z.string().trim().max(60), note: z.string().trim().max(2000) });

const accidentSchema = z.object({
  incidentStart: z.string().trim().min(1),
  incidentEnd: z.string().trim().nullish(),
  affectedSystem: z.string().trim().min(1, 'Affected system is required').max(200),
  description: z.string().trim().max(4000).nullish(),
  incidentType: z.enum(['HARDWARE', 'APPLICATION', 'MIXED']).optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  initialActions: z.string().trim().max(4000).nullish(),
  assignedOwner: z.string().trim().max(160).nullish(),
  resolutionSteps: z.string().trim().max(8000).nullish(),
  timeToResolution: z.string().trim().max(120).nullish(),
  incidentState: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  lessonsLearned: z.string().trim().max(4000).nullish(),
  rootCause: z.string().trim().max(4000).nullish(),
  actionTaken: z.string().trim().max(4000).nullish(),
  downtimeMinutes: z.number().int().min(0).max(525600).nullish(),
  checklist: z.record(z.boolean()).optional(),
  chronology: z.array(chronologyRow).max(200).optional(),
  approvedBy: z.string().trim().max(120).nullish(),
  checkedBy: z.string().trim().max(120).nullish(),
  preparedBy: z.string().trim().max(120).nullish(),
});

/** Status transition plus the MIS receipt/approval block of each paper form. */
const statusSchema = z.object({
  status: z.enum(SERVICE_STATUSES),
  misEngineer: z.string().trim().max(120).nullish(),
  receivedBy: z.string().trim().max(120).nullish(),
  approved: z.boolean().nullish(),
  rejectReason: z.string().trim().max(1000).nullish(),
  assignedIp: z.string().trim().max(60).nullish(),
  issuedPassword: z.string().trim().max(120).nullish(),
  approvedAccess: z.enum(SHARE_ACCESS).nullish(),
  macAction: z.enum(['REGISTER', 'DELETE']).nullish(),
});

type StatusEvent = { status: string; at: string; by: string };
type AuditEvent = { at: string; by: string; action: string; detail?: string };

const auditRow = (by: string, action: string, detail?: string): AuditEvent =>
  ({ at: new Date().toISOString(), by, action, ...(detail ? { detail } : {}) });

const parseDate = (v: string | null | undefined, field: string): Date | null => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, `${field} is not a valid date/time`);
  return d;
};

const history = (by: string): StatusEvent[] => [{ status: 'PENDING', at: new Date().toISOString(), by }];

export const formsRouter = Router();

// --- MIS-FORM-010 Wi-Fi -------------------------------------------------------
formsRouter.post(
  '/wifi',
  asyncHandler(async (req, res) => {
    const b = wifiSchema.parse(req.body ?? {});
    const { reference: requestNumber, result: rec } = await withNumberRetry(
      () =>
        allocateNumber(
          'WIFI',
          (startsWith) =>
            prisma.wifiRequest.findMany({ where: { requestNumber: { startsWith } }, select: { requestNumber: true } }),
          'requestNumber',
        ),
      (reference) =>
        prisma.wifiRequest.create({
          data: {
            requestNumber: reference,
            deviceName: b.deviceName,
            computerModel: b.computerModel ?? null,
            computerId: b.computerId ?? null,
            macAddress: b.macAddress ?? null,
            location: b.location ?? null,
            usePeriodFrom: parseDate(b.usePeriodFrom, 'Use period from'),
            usePeriodTo: parseDate(b.usePeriodTo, 'Use period to'),
            purpose: b.purpose ?? null,
            justification: b.justification ?? null,
            employeeNo: b.employeeNo ?? null,
            requesterName: b.requesterName ?? null,
            requesterEmail: b.requesterEmail ?? null,
            globalId: b.globalId ?? null,
            department: b.department ?? null,
            branchName: b.branchName ?? null,
            statusHistory: history(b.requesterName ?? 'portal') as never,
          },
        }),
    );
    const osticket = await createOsTicket({
      name: b.requesterName || 'MIS INFRA FORM',
      email: b.requesterEmail || 'mis-noreply@seid.sharp-world.com',
      subject: `WiFi Request - ${b.deviceName}`,
      message: ticketMessage(`MIS-FORM-010 Wi-Fi ${requestNumber}`, [
        ['Request', requestNumber], ['Device', b.deviceName], ['Computer model', b.computerModel],
        ['Computer ID', b.computerId], ['MAC address', b.macAddress], ['Location', b.location],
        ['Use period', [b.usePeriodFrom, b.usePeriodTo].filter(Boolean).join(' → ')],
        ['Purpose', b.purpose ?? b.justification], ['Applicant', b.requesterName],
        ['Employee no.', b.employeeNo], ['Global ID', b.globalId], ['Dept', b.department],
        ['Branch', b.branchName], ['E-mail', b.requesterEmail],
      ]),
    });
    if (osticket.created && osticket.ticketId) await prisma.wifiRequest.update({ where: { id: rec.id }, data: { osTicketId: osticket.ticketId } });
    res.status(201).json({ ...rec, osTicketId: osticket.ticketId, notification: { osticket } });
  }),
);

// --- MIS-FORM-027 Share Folder --------------------------------------------------
formsRouter.post(
  '/share-folder',
  asyncHandler(async (req, res) => {
    const b = shareSchema.parse(req.body ?? {});
    if (b.bulk && (!b.accessList || b.accessList.length === 0)) {
      throw new ApiError(400, 'Bulk modification needs at least one row on the access list');
    }
    const { reference: requestNumber, result: rec } = await withNumberRetry(
      () =>
        allocateNumber(
          'SF',
          (startsWith) =>
            prisma.shareFolderRequest.findMany({ where: { requestNumber: { startsWith } }, select: { requestNumber: true } }),
          'requestNumber',
        ),
      (reference) =>
        prisma.shareFolderRequest.create({
          data: {
            requestNumber: reference,
            directoryPath: b.directoryPath,
            folderName: b.folderName ?? null,
            accessType: b.accessType,
            bulk: b.bulk ?? false,
            accessList: (b.accessList ?? null) as never,
            targetName: b.targetName ?? null,
            targetDept: b.targetDept ?? null,
            targetGlobalId: b.targetGlobalId ?? null,
            justification: b.justification ?? null,
            requesterName: b.requesterName ?? null,
            requesterEmail: b.requesterEmail ?? null,
            globalId: b.globalId ?? null,
            department: b.department ?? null,
            branchName: b.branchName ?? null,
            statusHistory: history(b.requesterName ?? 'portal') as never,
          },
        }),
    );
    const permLabel = { READ_ONLY: 'Read Only', WRITE_ONLY: 'Write Only', FULL_ACCESS: 'Full Access' }[b.accessType];
    const osticket = await createOsTicket({
      name: b.requesterName || 'MIS INFRA FORM',
      email: b.requesterEmail || 'mis-noreply@seid.sharp-world.com',
      subject: `Share Folder Access - ${b.directoryPath}`,
      message: ticketMessage(`MIS-FORM-027 Share Folder ${requestNumber}`, [
        ['Request', requestNumber], ['Folder address', b.directoryPath], ['Folder name', b.folderName],
        ['Permission requested', permLabel], ['Bulk modification', b.bulk ? `yes (${b.accessList?.length ?? 0} people)` : 'no'],
        ['Individual target', [b.targetName, b.targetDept, b.targetGlobalId].filter(Boolean).join(' / ')],
        ['Access list', b.accessList?.map((r) => `${r.name}${r.globalId ? ` (${r.globalId})` : ''}: ${r.permission}`).join('; ')],
        ['Purpose', b.justification], ['Applicant', b.requesterName], ['Global ID', b.globalId],
        ['Dept', b.department], ['Branch', b.branchName], ['E-mail', b.requesterEmail],
      ]),
    });
    if (osticket.created && osticket.ticketId) await prisma.shareFolderRequest.update({ where: { id: rec.id }, data: { osTicketId: osticket.ticketId } });
    res.status(201).json({ ...rec, osTicketId: osticket.ticketId, notification: { osticket } });
  }),
);

// --- MIS-FORM-012 Network connection (non-SEID) --------------------------------
formsRouter.post(
  '/net',
  asyncHandler(async (req, res) => {
    const b = netSchema.parse(req.body ?? {});
    const { reference: requestNumber, result: rec } = await withNumberRetry(
      () =>
        allocateNumber(
          'NET',
          (startsWith) =>
            prisma.networkConnectionRequest.findMany({
              where: { requestNumber: { startsWith } },
              select: { requestNumber: true },
            }),
          'requestNumber',
        ),
      (reference) =>
        prisma.networkConnectionRequest.create({
          data: {
            requestNumber: reference,
            venue: b.venue,
            companyName: b.companyName ?? null,
            purpose: b.purpose ?? null,
            usePeriodFrom: parseDate(b.usePeriodFrom, 'Use period from'),
            usePeriodTo: parseDate(b.usePeriodTo, 'Use period to'),
            employeeNo: b.employeeNo ?? null,
            needPrinter: b.needPrinter ?? false,
            needEmail: b.needEmail ?? false,
            needInternet: b.needInternet ?? false,
            qtyUtpCable: b.qtyUtpCable ?? null,
            qtyHub: b.qtyHub ?? null,
            guests: (b.guests ?? null) as never,
            requesterName: b.requesterName ?? null,
            requesterEmail: b.requesterEmail ?? null,
            department: b.department ?? null,
            branchName: b.branchName ?? null,
            statusHistory: history(b.requesterName ?? 'portal') as never,
          },
        }),
    );
    const needs = [b.needPrinter && 'Printer', b.needEmail && 'Email', b.needInternet && 'Internet'].filter(Boolean).join(', ');
    const osticket = await createOsTicket({
      name: b.requesterName || 'MIS INFRA FORM',
      email: b.requesterEmail || 'mis-noreply@seid.sharp-world.com',
      subject: `Network Connection (non-SEID) - ${b.venue}`,
      message: ticketMessage(`MIS-FORM-012 Network connection ${requestNumber}`, [
        ['Request', requestNumber], ['Company', b.companyName], ['Venue', b.venue],
        ['Use period', [b.usePeriodFrom, b.usePeriodTo].filter(Boolean).join(' → ')],
        ['Needs', needs], ['UTP cable qty', b.qtyUtpCable], ['Hub qty', b.qtyHub],
        ['Non-SEID users', b.guests.map((g) => `${g.name}${g.macAddress ? ` [${g.macAddress}]` : ''}${g.antivirus ? ' (AV ok)' : ''}`).join('; ')],
        ['Purpose', b.purpose], ['Applicant', b.requesterName], ['Employee no.', b.employeeNo],
        ['Dept', b.department], ['Branch', b.branchName], ['E-mail', b.requesterEmail],
      ]),
    });
    if (osticket.created && osticket.ticketId) await prisma.networkConnectionRequest.update({ where: { id: rec.id }, data: { osTicketId: osticket.ticketId } });
    res.status(201).json({ ...rec, osTicketId: osticket.ticketId, notification: { osticket } });
  }),
);

// --- MIS-FORM-024 FortiClient VPN ------------------------------------------------
formsRouter.post(
  '/vpn',
  asyncHandler(async (req, res) => {
    const b = vpnSchema.parse(req.body ?? {});
    const { reference: requestNumber, result: rec } = await withNumberRetry(
      () =>
        allocateNumber(
          'VPN',
          (startsWith) =>
            prisma.forticlientRequest.findMany({
              where: { requestNumber: { startsWith } },
              select: { requestNumber: true },
            }),
          'requestNumber',
        ),
      (reference) =>
        prisma.forticlientRequest.create({
          data: {
            requestNumber: reference,
            mode: b.mode,
            targetGlobalId: b.targetGlobalId ?? null,
            purpose: b.purpose ?? null,
            usePeriodFrom: parseDate(b.usePeriodFrom, 'Use period from'),
            usePeriodTo: parseDate(b.usePeriodTo, 'Use period to'),
            employeeNo: b.employeeNo ?? null,
            requesterName: b.requesterName ?? null,
            requesterEmail: b.requesterEmail ?? null,
            globalId: b.globalId ?? null,
            department: b.department ?? null,
            branchName: b.branchName ?? null,
            statusHistory: history(b.requesterName ?? 'portal') as never,
          },
        }),
    );
    const osticket = await createOsTicket({
      name: b.requesterName || 'MIS INFRA FORM',
      email: b.requesterEmail || 'mis-noreply@seid.sharp-world.com',
      subject: `FortiClient VPN - ${b.mode === 'CREATE_NEW' ? 'new ID' : `activate ${b.targetGlobalId ?? 'ID'}`}`,
      message: ticketMessage(`MIS-FORM-024 FortiClient ${requestNumber}`, [
        ['Request', requestNumber], ['Category', b.mode === 'CREATE_NEW' ? 'Create new ID' : 'Activate existing ID'],
        ['Global ID', b.targetGlobalId], ['Use period', [b.usePeriodFrom, b.usePeriodTo].filter(Boolean).join(' → ')],
        ['Purpose', b.purpose], ['Applicant', b.requesterName], ['Employee no.', b.employeeNo],
        ['Dept', b.department], ['Branch', b.branchName], ['E-mail', b.requesterEmail],
      ]),
    });
    if (osticket.created && osticket.ticketId) await prisma.forticlientRequest.update({ where: { id: rec.id }, data: { osTicketId: osticket.ticketId } });
    res.status(201).json({ ...rec, osTicketId: osticket.ticketId, notification: { osticket } });
  }),
);

// --- MIS-FORM-28 Accident / incident report (admin only) -------------------------
formsRouter.post(
  '/accident',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const b = accidentSchema.parse(req.body ?? {});
    const start = parseDate(b.incidentStart, 'Incident start');
    const end = parseDate(b.incidentEnd ?? null, 'Incident end');
    if (!start) throw new ApiError(400, 'Incident start time is required');
    if (end && end.getTime() < start.getTime()) throw new ApiError(400, 'Incident end must be after the start');
    const by = (req as AuthedRequest).account?.name ?? 'admin';
    // MIS-FORM-28 incident id: {YY}F{DDMMYY} of the report date
    const p2 = (n: number) => String(n).padStart(2, '0');
    const incidentId = `${p2(start.getFullYear() % 100)}F${p2(start.getDate())}${p2(start.getMonth() + 1)}${p2(start.getFullYear() % 100)}`;
    const { reference: reportNumber, result: rec } = await withNumberRetry(
      () =>
        allocateNumber(
          'ACC',
          (startsWith) =>
            prisma.accidentReport.findMany({ where: { reportNumber: { startsWith } }, select: { reportNumber: true } }),
          'reportNumber',
        ),
      (reference) =>
        prisma.accidentReport.create({
          data: {
            reportNumber: reference,
            incidentId,
            incidentStart: start,
            incidentEnd: end,
            affectedSystem: b.affectedSystem,
            description: b.description ?? null,
            incidentType: b.incidentType ?? 'HARDWARE',
            severity: b.severity,
            initialActions: b.initialActions ?? null,
            assignedOwner: b.assignedOwner ?? null,
            resolutionSteps: b.resolutionSteps ?? null,
            timeToResolution: b.timeToResolution ?? null,
            incidentState: b.incidentState ?? 'OPEN',
            lessonsLearned: b.lessonsLearned ?? null,
            rootCause: b.rootCause ?? null,
            actionTaken: b.actionTaken ?? null,
            downtimeMinutes:
              b.downtimeMinutes ?? (end ? Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000)) : null),
            checklist: (b.checklist ?? null) as never,
            chronology: (b.chronology ?? null) as never,
            approvedBy: b.approvedBy ?? null,
            checkedBy: b.checkedBy ?? null,
            preparedBy: b.preparedBy ?? by,
            reportedBy: by,
            history: [auditRow(by, 'created', `severity ${b.severity} · ${b.affectedSystem}`)] as never,
          },
        }),
    );
    const account = (req as AuthedRequest).account;
    const sevLabel = { CRITICAL: 'Critical (P1)', HIGH: 'High (P2)', MEDIUM: 'Medium (P3)', LOW: 'Low (P4)' }[b.severity];
    const osticket = await createOsTicket({
      name: by,
      email: account?.email || 'mis-noreply@seid.sharp-world.com',
      subject: `Accident Report - ${b.affectedSystem}`,
      message: ticketMessage(`MIS-FORM-28 Incident ${reportNumber} (${incidentId})`, [
        ['Report', reportNumber], ['Incident ID', incidentId], ['Reported', start.toLocaleString()],
        ['Resolved/ended', end?.toLocaleString() ?? 'ongoing'], ['System affected', b.affectedSystem],
        ['Description', b.description], ['Incident type', b.incidentType ?? 'HARDWARE'], ['Severity', sevLabel],
        ['Initial actions', b.initialActions], ['Assigned owner', b.assignedOwner],
        ['Resolution steps', b.resolutionSteps], ['Time to resolution', b.timeToResolution],
        ['State', b.incidentState ?? 'OPEN'], ['Root cause', b.rootCause], ['Action taken', b.actionTaken],
        ['Lessons learned', b.lessonsLearned],
        ['Downtime (minutes)', rec.downtimeMinutes],
        ['Chronology', b.chronology?.map((c) => `${c.time} — ${c.note}`).join(' | ')],
        ['Prepared by', b.preparedBy ?? by],
      ]),
      priority: b.severity === 'CRITICAL' || b.severity === 'HIGH' ? 'High' : 'Normal',
    });
    if (osticket.created && osticket.ticketId) await prisma.accidentReport.update({ where: { id: rec.id }, data: { osTicketId: osticket.ticketId } });
    res.status(201).json({ ...rec, osTicketId: osticket.ticketId, notification: { osticket } });
  }),
);

// --- Queues -----------------------------------------------------------------------
formsRouter.get('/wifi', requireAuth, requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (_req, res) => res.json(await prisma.wifiRequest.findMany({ orderBy: { requestDate: 'desc' } }))));
formsRouter.get('/share-folder', requireAuth, requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (_req, res) => res.json(await prisma.shareFolderRequest.findMany({ orderBy: { requestDate: 'desc' } }))));
formsRouter.get('/net', requireAuth, requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (_req, res) => res.json(await prisma.networkConnectionRequest.findMany({ orderBy: { requestDate: 'desc' } }))));
formsRouter.get('/vpn', requireAuth, requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (_req, res) => res.json(await prisma.forticlientRequest.findMany({ orderBy: { requestDate: 'desc' } }))));
formsRouter.get('/accident', requireAuth, requireRole('ADMIN'),
  asyncHandler(async (_req, res) => res.json(await prisma.accidentReport.findMany({ orderBy: { incidentStart: 'desc' } }))));

// --- Status workflow + MIS receipt/approval block ---------------------------------
type QueueKind = 'wifi' | 'share' | 'net' | 'vpn';

const patchStatus = (kind: QueueKind) =>
  asyncHandler(async (req, res) => {
    const body = statusSchema.parse(req.body ?? {});
    const by = (req as AuthedRequest).account?.name ?? 'MIS';
    const id = String(req.params.id);
    const current =
      kind === 'wifi' ? await prisma.wifiRequest.findUnique({ where: { id } })
      : kind === 'share' ? await prisma.shareFolderRequest.findUnique({ where: { id } })
      : kind === 'net' ? await prisma.networkConnectionRequest.findUnique({ where: { id } })
      : await prisma.forticlientRequest.findUnique({ where: { id } });
    if (!current) throw new ApiError(404, 'Request not found');
    const hist = [...(Array.isArray(current.statusHistory) ? (current.statusHistory as StatusEvent[]) : []), { status: body.status, at: new Date().toISOString(), by }];
    const mis = {
      status: body.status,
      statusHistory: hist as never,
      misEngineer: body.misEngineer ?? current.misEngineer,
      receivedDate: body.status !== 'PENDING' && !current.receivedDate ? new Date() : current.receivedDate,
      receivedBy: body.receivedBy ?? current.receivedBy ?? (body.status !== 'PENDING' ? by : current.receivedBy),
      approved: body.approved ?? current.approved,
      rejectReason: body.rejectReason ?? current.rejectReason,
    };
    const updated =
      kind === 'wifi'
        ? await prisma.wifiRequest.update({
            where: { id },
            data: { ...mis, assignedIp: body.assignedIp ?? (current as { assignedIp?: string | null }).assignedIp ?? null, issuedPassword: body.issuedPassword ?? (current as { issuedPassword?: string | null }).issuedPassword ?? null, registeredAt: body.assignedIp && !(current as { registeredAt?: Date | null }).registeredAt ? new Date() : (current as { registeredAt?: Date | null }).registeredAt ?? null },
          })
        : kind === 'share'
          ? await prisma.shareFolderRequest.update({ where: { id }, data: { ...mis, approvedAccess: body.approvedAccess ?? (current as { approvedAccess?: typeof body.approvedAccess }).approvedAccess ?? null } })
          : kind === 'net'
            ? await prisma.networkConnectionRequest.update({ where: { id }, data: { ...mis, macAction: body.macAction ?? (current as { macAction?: string | null }).macAction ?? null } })
            : await prisma.forticlientRequest.update({ where: { id }, data: { ...mis, activatedAt: body.status === 'COMPLETED' && !(current as { activatedAt?: Date | null }).activatedAt ? new Date() : (current as { activatedAt?: Date | null }).activatedAt ?? null } });
    res.json(updated);
  });

formsRouter.patch('/wifi/:id/status', requireAuth, requireRole('ENGINEER', 'ADMIN'), patchStatus('wifi'));
formsRouter.patch('/share-folder/:id/status', requireAuth, requireRole('ENGINEER', 'ADMIN'), patchStatus('share'));
formsRouter.patch('/net/:id/status', requireAuth, requireRole('ENGINEER', 'ADMIN'), patchStatus('net'));
formsRouter.patch('/vpn/:id/status', requireAuth, requireRole('ENGINEER', 'ADMIN'), patchStatus('vpn'));

// --- MIS-FORM-28 incident state / narrative update (admin) --------------------------
formsRouter.patch(
  '/accident/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const b = accidentSchema.partial().parse(req.body ?? {});
    const id = String(req.params.id);
    const current = await prisma.accidentReport.findUnique({ where: { id } });
    if (!current) throw new ApiError(404, 'Incident not found');
    const start = b.incidentStart ? parseDate(b.incidentStart, 'Incident start') : current.incidentStart;
    const end = b.incidentEnd !== undefined ? parseDate(b.incidentEnd, 'Incident end') : current.incidentEnd;
    if (start && end && end.getTime() < start.getTime()) throw new ApiError(400, 'Incident end must be after the start');

    // Audit trail: every state change, checklist tick and field edit is
    // appended with actor + timestamp so the incident log answers "who
    // changed what, when" without external tooling.
    const by = (req as AuthedRequest).account?.name ?? 'admin';
    const events: AuditEvent[] = [];
    const field = (key: string, next: unknown, prev: unknown) => {
      if (next === undefined || next === prev) return;
      events.push(auditRow(by, `edit ${key}`, String(next ?? '').slice(0, 140)));
    };
    field('affectedSystem', b.affectedSystem, current.affectedSystem);
    field('description', b.description, current.description);
    field('incidentType', b.incidentType, current.incidentType);
    field('severity', b.severity, current.severity);
    field('initialActions', b.initialActions, current.initialActions);
    field('assignedOwner', b.assignedOwner, current.assignedOwner);
    field('resolutionSteps', b.resolutionSteps, current.resolutionSteps);
    field('timeToResolution', b.timeToResolution, current.timeToResolution);
    field('lessonsLearned', b.lessonsLearned, current.lessonsLearned);
    field('rootCause', b.rootCause, current.rootCause);
    field('actionTaken', b.actionTaken, current.actionTaken);
    field('downtimeMinutes', b.downtimeMinutes, current.downtimeMinutes);
    field('approvedBy', b.approvedBy, current.approvedBy);
    field('checkedBy', b.checkedBy, current.checkedBy);
    field('preparedBy', b.preparedBy, current.preparedBy);
    field('incidentStart', b.incidentStart ? start?.toISOString() : undefined, current.incidentStart.toISOString());
    field('incidentEnd', b.incidentEnd !== undefined ? end?.toISOString() ?? 'ongoing' : undefined, current.incidentEnd?.toISOString() ?? 'ongoing');
    if (b.incidentState && b.incidentState !== current.incidentState) {
      events.push(auditRow(by, `state ${current.incidentState} → ${b.incidentState}`));
    }
    if (b.checklist) {
      const prevC = (current.checklist ?? {}) as Record<string, boolean>;
      for (const [k, v] of Object.entries(b.checklist)) {
        if (!!v !== !!prevC[k]) events.push(auditRow(by, `checklist ${k} ${v ? 'ticked' : 'unticked'}`));
      }
    }
    if (b.chronology) events.push(auditRow(by, `chronology updated (${b.chronology.length} rows)`));

    const updated = await prisma.accidentReport.update({
      where: { id },
      data: {
        history: [...((current.history as AuditEvent[] | null) ?? []), ...events] as never,
        incidentStart: start ?? current.incidentStart,
        incidentEnd: end,
        affectedSystem: b.affectedSystem ?? current.affectedSystem,
        description: b.description !== undefined ? b.description : current.description,
        incidentType: b.incidentType ?? current.incidentType,
        severity: b.severity ?? current.severity,
        initialActions: b.initialActions !== undefined ? b.initialActions : current.initialActions,
        assignedOwner: b.assignedOwner !== undefined ? b.assignedOwner : current.assignedOwner,
        resolutionSteps: b.resolutionSteps !== undefined ? b.resolutionSteps : current.resolutionSteps,
        timeToResolution: b.timeToResolution !== undefined ? b.timeToResolution : current.timeToResolution,
        incidentState: b.incidentState ?? current.incidentState,
        lessonsLearned: b.lessonsLearned !== undefined ? b.lessonsLearned : current.lessonsLearned,
        rootCause: b.rootCause !== undefined ? b.rootCause : current.rootCause,
        actionTaken: b.actionTaken !== undefined ? b.actionTaken : current.actionTaken,
        downtimeMinutes: b.downtimeMinutes ?? (end && start ? Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000)) : current.downtimeMinutes),
        checklist: (b.checklist ?? current.checklist ?? undefined) as never,
        chronology: (b.chronology ?? current.chronology ?? undefined) as never,
        approvedBy: b.approvedBy !== undefined ? b.approvedBy : current.approvedBy,
        checkedBy: b.checkedBy !== undefined ? b.checkedBy : current.checkedBy,
        preparedBy: b.preparedBy !== undefined ? b.preparedBy : current.preparedBy,
      },
    });
    res.json(updated);
  }),
);

// --- Audit feed (MIS): every create / status change / approval across all forms ----------
export interface AuditFeedEvent extends AuditEvent {
  form: 'DMR' | 'Wi-Fi' | 'Share Folder' | 'Network' | 'FortiClient' | 'Incident';
  number: string;
}

formsRouter.get(
  '/audit',
  requireAuth,
  requireRole('ENGINEER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const form = typeof req.query.form === 'string' ? req.query.form : '';
    const from = typeof req.query.from === 'string' && req.query.from ? parseDate(req.query.from, 'from') : null;
    const to = typeof req.query.to === 'string' && req.query.to ? parseDate(req.query.to, 'to') : null;
    const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 500));

    const [dmr, wifi, share, net, vpn, acc] = await Promise.all([
      prisma.dmrRequest.findMany({ orderBy: { requestDate: 'desc' } }),
      prisma.wifiRequest.findMany({ orderBy: { requestDate: 'desc' } }),
      prisma.shareFolderRequest.findMany({ orderBy: { requestDate: 'desc' } }),
      prisma.networkConnectionRequest.findMany({ orderBy: { requestDate: 'desc' } }),
      prisma.forticlientRequest.findMany({ orderBy: { requestDate: 'desc' } }),
      prisma.accidentReport.findMany({ orderBy: { incidentStart: 'desc' } }),
    ]);

    const events: AuditFeedEvent[] = [];
    const statusForm = (
      f: AuditFeedEvent['form'], number: string, createdAt: string, creator: string | null,
      hist: { status: string; at: string; by: string }[] | null,
    ) => {
      events.push({ at: createdAt, by: creator ?? 'portal', form: f, number, action: 'created' });
      for (const h of hist ?? []) events.push({ at: h.at, by: h.by, form: f, number, action: `status → ${h.status}` });
    };
    for (const d of dmr) statusForm('DMR', d.requestNumber, d.requestDate.toISOString(), d.filledByName, (d.statusHistory as StatusEvent[] | null) ?? null);
    for (const w of wifi) statusForm('Wi-Fi', w.requestNumber, w.requestDate.toISOString(), w.requesterName, (w.statusHistory as StatusEvent[] | null) ?? null);
    for (const s of share) statusForm('Share Folder', s.requestNumber, s.requestDate.toISOString(), s.requesterName, (s.statusHistory as StatusEvent[] | null) ?? null);
    for (const n of net) statusForm('Network', n.requestNumber, n.requestDate.toISOString(), n.requesterName, (n.statusHistory as StatusEvent[] | null) ?? null);
    for (const v of vpn) statusForm('FortiClient', v.requestNumber, v.requestDate.toISOString(), v.requesterName, (v.statusHistory as StatusEvent[] | null) ?? null);
    for (const a of acc) {
      events.push({ at: a.createdAt.toISOString(), by: a.reportedBy ?? 'admin', form: 'Incident', number: a.reportNumber, action: 'created', detail: `severity ${a.severity} · ${a.affectedSystem}` });
      for (const h of (a.history as AuditEvent[] | null) ?? []) {
        if (h.action === 'created') continue; // already emitted above
        events.push({ at: h.at, by: h.by, form: 'Incident', number: a.reportNumber, action: h.action, detail: h.detail });
      }
    }

    const filtered = events
      .filter((e) => (!form || e.form === form)
        && (!from || new Date(e.at).getTime() >= from.getTime())
        && (!to || new Date(e.at).getTime() <= to.getTime() + 86399000))
      .sort((x, y) => y.at.localeCompare(x.at));
    res.json({ events: filtered.slice(0, limit), total: filtered.length });
  }),
);

// --- My requests (signed-in accounts) ------------------------------------------------
formsRouter.get(
  '/mine',
  requireAuth,
  asyncHandler(async (req, res) => {
    const account = (req as AuthedRequest).account!;
    const email = account.email?.toLowerCase() ?? '';
    const username = account.username.toLowerCase();
    const own = [
      ...(email ? [{ requesterEmail: { equals: email, mode: 'insensitive' as const } }] : []),
      { globalId: { equals: username, mode: 'insensitive' as const } },
    ];
    const [wifi, share, net, vpn, dmr] = await Promise.all([
      prisma.wifiRequest.findMany({ where: { OR: own }, orderBy: { requestDate: 'desc' } }),
      prisma.shareFolderRequest.findMany({ where: { OR: own }, orderBy: { requestDate: 'desc' } }),
      prisma.networkConnectionRequest.findMany({ where: { OR: own }, orderBy: { requestDate: 'desc' } }),
      prisma.forticlientRequest.findMany({ where: { OR: own }, orderBy: { requestDate: 'desc' } }),
      prisma.dmrRequest.findMany({
        where: {
          OR: [
            ...(email ? [{ requesterEmail: { equals: email, mode: 'insensitive' as const } }, { user: { email: { equals: email, mode: 'insensitive' as const } } }] : []),
            { user: { globalId: { equals: username, mode: 'insensitive' } } },
          ],
        },
        include: { asset: { select: { computerName: true } } },
        orderBy: { requestDate: 'desc' },
      }),
    ]);
    res.json({ wifi, share, net, vpn, dmr });
  }),
);
