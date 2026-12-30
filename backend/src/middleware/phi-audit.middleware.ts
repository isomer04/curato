/**
 * PHI Audit Middleware Factory (HIPAA Compliance - C-02)
 *
 * Returns a route-level middleware that records PHI access events after the
 * response is sent, so the log entry reflects the actual HTTP outcome
 * (2xx = success, 4xx/5xx = failure), not merely the fact that the route was
 * entered. A client that disconnects before the end is recorded as well.
 *
 * Put it before the role check, so that refused attempts are recorded too.
 *
 * Usage:
 *   router.get('/my-records', requirePatient, createPhiAuditMiddleware({
 *     action: PhiAction.VIEW_MEDICAL_RECORDS,
 *     resourceType: PhiResourceType.MEDICAL_RECORD,
 *     resolvePatientId: async (req) => resolvePatientIdFromUser(req.user!.userId),
 *   }), medicalRecordController.getMyRecords);
 */
import { Request, Response, NextFunction, RequestHandler } from 'express';
import { AuthenticatedRequest } from '../types/express-augment';
import {
  PhiAction,
  PhiResourceType,
  AuditOutcome,
  phiAuditService,
} from '../services/phi-audit.service';

// Options value object — no long parameter lists

export interface PhiAuditMiddlewareOptions {
  /** Which PHI action this route performs. */
  action: PhiAction;
  /** Which category of resource is being accessed. */
  resourceType: PhiResourceType;
  /**
   * Optional async function to derive the patient's ID from the request.
   * When omitted, `patientId` is logged as null (still a valid audit entry).
   *
   * Keep implementations lightweight — a single indexed DB lookup is fine.
   */
  resolvePatientId?: (req: AuthenticatedRequest) => Promise<string | null>;
}

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The record named in the URL. Anything that is not a UUID does not fit the column. */
const resolveResourceId = (req: Request): string | null => {
  const id: unknown = req.params?.['id'];
  return typeof id === 'string' && UUID_PATTERN.test(id) ? id : null;
};

// Factory

/**
 * Create a PHI audit middleware for a specific route.
 *
 * @param options - Describes the PHI action and how to resolve the patient.
 * @returns Express `RequestHandler` that logs after the response is sent.
 */
export const createPhiAuditMiddleware = (options: PhiAuditMiddlewareOptions): RequestHandler => {
  const { action, resourceType, resolvePatientId } = options;

  return (req: Request, res: Response, next: NextFunction): void => {
    // Cast is safe — this middleware is applied after authMiddleware
    // which guarantees req.user is populated on protected routes.
    const authenticatedReq = req as AuthenticatedRequest;
    // Read these now. A closed socket forgets its remote address, and Express
    // resets req.params before the error handler answers, which would leave
    // refused requests without a patient ID.
    const resourceId = resolveResourceId(req);
    const ipAddress = req.ip ?? null;
    const auditedReq = Object.create(authenticatedReq, {
      params: { value: { ...req.params } },
    }) as AuthenticatedRequest;

    let recorded = false;
    const record = (aborted: boolean): void => {
      if (recorded) {
        return;
      }
      recorded = true;

      // An aborted response still counts as access once data started to flow.
      const isSuccess = res.statusCode < 400 && (!aborted || res.headersSent);
      const outcome: AuditOutcome = isSuccess ? AuditOutcome.SUCCESS : AuditOutcome.FAILURE;

      const actor = authenticatedReq.user ?? null;

      // Resolve patient ID and then fire the log — fully async, never blocking.
      const runAudit = async (): Promise<void> => {
        const patientId = resolvePatientId
          ? await resolvePatientId(auditedReq).catch(() => null)
          : null;

        await phiAuditService.log({
          actorId: actor?.userId ?? null,
          actorRole: actor?.role ?? null,
          action,
          resourceType,
          patientId,
          resourceId,
          request: req,
          ipAddress,
          outcome,
          details: { statusCode: res.statusCode, ...(aborted && { aborted }) },
        });
      };

      void runAudit();
    };

    // 'finish' fires when the whole response was handed over. A client that
    // drops the connection part-way through a download only triggers 'close'.
    res.on('finish', () => record(false));
    res.on('close', () => record(true));

    next();
  };
};

// Re-export for convenience so route files only need one import.
export { PhiAction, PhiResourceType };
