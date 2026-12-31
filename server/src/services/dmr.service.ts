import { prisma } from '../lib/prisma.js';
import { ApiError } from '../lib/errors.js';
import type { DmrInput } from '../lib/validators.js';
import { createAsset, updateAsset, upsertUser } from './asset.service.js';
import { sendDmrConfirmation, sendHelpdeskTicket } from './mail.service.js';
import { createOsTicket, ticketMessage } from './osticket.service.js';
import { getSettings } from './settings.service.js';
import { logEvent } from './assetEvents.service.js';
import { allocateNumber, withNumberRetry } from '../lib/requestNumbers.js';

export interface StatusEvent {
  status: string;
  at: string;
  by: string;
}

/**
 * Create a full DMR submission (the digitized MIS-FORM-006):
 * user identity + asset record + request wrapper.
 * - New installation: `asset` payload creates the asset record.
 * - Repair / replacement: `existingAssetId` links the request to a registered
 *   asset and optionally updates its data from the same payload.
 */
export async function createDmr(input: DmrInput) {
  let assetId: string | null = input.existingAssetId ?? null;
  let userId: string | null = null;

  if (input.asset) {
    if (assetId) {
      const updated = await updateAsset(assetId, input.asset, input.filledByName ?? 'portal');
      userId = updated.userId;
    } else {
      const created = await createAsset(input.asset, input.filledByName ?? 'portal', 'Created from DMR portal');
      assetId = created.id;
      userId = created.userId;
    }
  } else if (assetId) {
    const asset = await prisma.asset.findUnique({ where: { id: assetId } });
    userId = asset?.userId ?? null;
  }

  if (!userId && input.asset?.user) {
    const u = await upsertUser(input.asset.user);
    userId = u?.id ?? null;
  }

  const initialStatus = input.status ?? 'PENDING';
  const history: StatusEvent[] = [
    { status: initialStatus, at: new Date().toISOString(), by: input.filledByName ?? 'portal' },
  ];
  const { result: dmr } = await withNumberRetry(
    () =>
      allocateNumber(
        'DMR',
        (startsWith) =>
          prisma.dmrRequest.findMany({ where: { requestNumber: { startsWith } }, select: { requestNumber: true } }),
        'requestNumber',
      ),
    (requestNumber) =>
      prisma.dmrRequest.create({
        data: {
          requestNumber,
          requestDate: input.requestDate ?? new Date(),
          requestType: input.requestType,
          problem: input.problem ?? null,
          specialRequest: input.specialRequest ?? null,
          requesterEmail: input.requesterEmail ?? null,
          filledByName: input.filledByName ?? null,
          misEngineer: input.misEngineer ?? null,
          misEngineerId: input.misEngineerId ?? null,
          status: initialStatus,
          statusHistory: history as never,
          signatureUser: input.signatureUser ?? null,
          signatureHeadDept: input.signatureHeadDept ?? null,
          signatureEngineer: input.signatureEngineer ?? null,
          signatureMisHead: input.signatureMisHead ?? null,
          result: input.result ?? null,
          assetId,
          userId,
        },
        include: { asset: { include: { branch: true } }, user: true },
      }),
  );

  if (assetId) {
    await logEvent(assetId, 'DMR', `${dmr.requestNumber} submitted (${dmr.requestType})`, input.filledByName ?? 'portal', {
      dmrId: dmr.id,
      status: dmr.status,
    });
  }

  // Notify whoever filled the form (portal requirement). Mail failure must
  // not roll back the submission, so it is reported instead of thrown.
  const to = input.requesterEmail ?? dmr.user?.email ?? null;
  let emailed = false;
  if (to) {
    emailed = await sendDmrConfirmation({
      to,
      requestNumber: dmr.requestNumber,
      requestType: dmr.requestType,
      filledByName: dmr.filledByName ?? dmr.user?.userName ?? '',
      computerName: dmr.asset?.computerName ?? '',
      branchName: dmr.asset?.branch?.name ?? '',
      problem: dmr.problem ?? '',
      specialRequest: dmr.specialRequest ?? '',
    });
  }

  // Job ticket for the MIS Helpdesk inbox (default helpdesk@sharp.co.id): the
  // helpdesk mail system opens the ticket from this message, Reply-To is the
  // requester so agents answer the right person.
  const settings = await getSettings();
  const helpdesk = settings['mail.helpdesk'] || 'helpdesk@sharp.co.id';
  const printerList = Array.isArray(dmr.asset?.printers)
    ? (dmr.asset?.printers as { name?: string | null; ip?: string | null; pin?: string | null }[])
        .map((p) => [p.name, p.ip, p.pin].filter(Boolean).join(' '))
        .filter(Boolean)
        .join('; ')
    : '';
  const ticketed = await sendHelpdeskTicket({
    to: helpdesk,
    replyTo: to ?? undefined,
    requestNumber: dmr.requestNumber,
    requestType: dmr.requestType,
    status: dmr.status,
    filledByName: dmr.filledByName ?? dmr.user?.userName ?? '',
    userName: dmr.user?.userName ?? '',
    department: dmr.user?.department ?? '',
    branchName: dmr.asset?.branch?.name ?? '',
    computerName: dmr.asset?.computerName ?? '',
    deviceType: dmr.asset?.deviceType ?? '',
    ipAddress: dmr.asset?.ipAddress ?? '',
    printers: printerList,
    problem: dmr.problem ?? '',
    specialRequest: dmr.specialRequest ?? '',
  });

  // osTicket job ticket (when OSTICKET_URL + OSTICKET_API_KEY are configured):
  // the same submission lands in the company helpdesk queue and the returned
  // ticket number is stored on the record for reference.
  const osticket = await createOsTicket({
    name: dmr.filledByName ?? dmr.user?.userName ?? 'MIS INFRA FORM',
    email: to ?? 'mis-noreply@seid.sharp-world.com',
    subject: `DMR Request - ${dmr.asset?.computerName ?? dmr.requestNumber}`,
    message: ticketMessage(`DMR ${dmr.requestNumber}`, [
      ['Request', dmr.requestNumber],
      ['Type', dmr.requestType],
      ['Status', dmr.status],
      ['Filled by', dmr.filledByName ?? dmr.user?.userName],
      ['User', dmr.user?.userName],
      ['Global ID', dmr.user?.globalId],
      ['Department', dmr.user?.department],
      ['Branch', dmr.asset?.branch?.name],
      ['Computer name', dmr.asset?.computerName],
      ['Device type', dmr.asset?.deviceType],
      ['Serial number', dmr.asset?.serialNumber],
      ['IP address', dmr.asset?.ipAddress],
      ['Printers', printerList],
      ['Problem', dmr.problem],
      ['Special request', dmr.specialRequest],
    ]),
  });
  if (osticket.created && osticket.ticketId) {
    await prisma.dmrRequest.update({ where: { id: dmr.id }, data: { osTicketId: osticket.ticketId } });
  }

  return { ...dmr, notification: { emailed, to, ticketed, helpdesk, osticket } };
}

export async function listDmr(page: number, pageSize: number) {
  const [total, items] = await prisma.$transaction([
    prisma.dmrRequest.count(),
    prisma.dmrRequest.findMany({
      include: { asset: true, user: true },
      orderBy: { requestDate: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getDmr(id: string) {
  const dmr = await prisma.dmrRequest.findUnique({
    where: { id },
    include: { asset: { include: { user: true, branch: true } }, user: true },
  });
  if (!dmr) throw new ApiError(404, `DMR ${id} not found`);
  return dmr;
}

/** Advance (or regress) a request and append to its timeline. */
export async function updateDmrStatus(
  id: string,
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED',
  by: string,
  extra: { result?: string | null; misEngineer?: string | null } = {},
) {
  const dmr = await getDmr(id);
  const history = Array.isArray(dmr.statusHistory) ? (dmr.statusHistory as unknown as StatusEvent[]) : [];
  history.push({ status, at: new Date().toISOString(), by });
  const updated = await prisma.dmrRequest.update({
    where: { id },
    data: {
      status,
      statusHistory: history as never,
      result: extra.result !== undefined ? extra.result : dmr.result,
      misEngineer: extra.misEngineer !== undefined ? extra.misEngineer : dmr.misEngineer,
    },
    include: { asset: true, user: true },
  });

  if (dmr.assetId && status !== dmr.status) {
    await logEvent(dmr.assetId, 'DMR', `${dmr.requestNumber} → ${status.replace('_', ' ')}`, by, { dmrId: id, status });
    // HAM: a finished repair/replacement DMR becomes a maintenance record.
    if (status === 'COMPLETED' && dmr.requestType !== 'NEW') {
      const exists = await prisma.maintenanceLog.findFirst({ where: { dmrRequestId: id } });
      if (!exists) {
        await prisma.maintenanceLog.create({
          data: {
            assetId: dmr.assetId,
            dmrRequestId: id,
            type: dmr.requestType === 'REPAIR' ? 'REPAIR' : 'UPGRADE',
            description: updated.result || dmr.problem || `${dmr.requestType} via ${dmr.requestNumber}`,
            performedBy: updated.misEngineer || by,
          },
        });
        await logEvent(dmr.assetId, 'MAINTENANCE', `${dmr.requestType} logged from ${dmr.requestNumber}`, by, { dmrId: id });
      }
    }
  }
  return updated;
}
