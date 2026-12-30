import { RequestHandler, Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  requirePatient,
  requireDoctorOrAdmin,
  requireAuthenticated,
} from '../middleware/role.middleware';

import {
  createInsurance,
  getMyInsurance,
  getInsuranceById,
  updateInsurance,
  verifyInsurance,
  deactivateInsurance,
  deleteInsurance,
  getActiveInsurance,
  getPatientInsurance,
} from '../controllers/insurance.controller';
import {
  createPhiAuditMiddleware,
  PhiAction,
  PhiResourceType,
} from '../middleware/phi-audit.middleware';
import { insuranceRepository } from '../repositories/insurance.repository';
import { resolveOwnPatientId } from './phi-patient.resolvers';
import { AuthenticatedRequest } from '../types/express-augment';
import { UserRole } from '../types/constants';
import {
  createInsuranceValidation,
  updateInsuranceValidation,
  verifyInsuranceValidation,
} from '../dto/insurance.dto';
import { patientIdParamValidation } from '../dto/common.dto';

const router = Router();

// All routes require authentication
router.use(authMiddleware);

/** The patient is the user for patients, and the owner of the record for staff. */
const resolveInsurancePatientId = async (req: AuthenticatedRequest): Promise<string | null> => {
  if (req.user.role === UserRole.PATIENT) {
    return resolveOwnPatientId(req);
  }
  const insurance = await insuranceRepository.findById(req.params['id']);
  return insurance?.patientId ?? null;
};

const auditView: RequestHandler = createPhiAuditMiddleware({
  action: PhiAction.VIEW_INSURANCE,
  resourceType: PhiResourceType.INSURANCE,
  resolvePatientId: resolveInsurancePatientId,
});

const auditModify: RequestHandler = createPhiAuditMiddleware({
  action: PhiAction.MODIFY_INSURANCE,
  resourceType: PhiResourceType.INSURANCE,
  resolvePatientId: resolveInsurancePatientId,
});

// Patient routes
router.post('/', auditModify, requirePatient, validate(createInsuranceValidation), createInsurance);
router.get('/', auditView, requirePatient, getMyInsurance);
router.get('/active', auditView, requirePatient, getActiveInsurance);
router.get('/:id', auditView, requireAuthenticated, getInsuranceById);
router.put(
  '/:id',
  auditModify,
  requirePatient,
  validate(updateInsuranceValidation),
  updateInsurance
);
router.post('/:id/deactivate', auditModify, requirePatient, deactivateInsurance);
router.delete('/:id', auditModify, requirePatient, deleteInsurance);

// Admin/Doctor routes
router.post(
  '/:id/verify',
  auditModify,
  requireDoctorOrAdmin,
  validate(verifyInsuranceValidation),
  verifyInsurance
);
router.get(
  '/patient/:patientId',
  validate(patientIdParamValidation),
  createPhiAuditMiddleware({
    action: PhiAction.VIEW_INSURANCE,
    resourceType: PhiResourceType.INSURANCE,
    resolvePatientId: req => Promise.resolve(req.params['patientId']),
  }),
  requireDoctorOrAdmin,
  getPatientInsurance
);

export default router;
