import { Router } from 'express';
import * as patientController from '../controllers/patient.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { requirePatient, requireDoctorOrAdmin } from '../middleware/role.middleware';
import {
  createPhiAuditMiddleware,
  PhiAction,
  PhiResourceType,
} from '../middleware/phi-audit.middleware';
import { resolveOwnPatientId } from './phi-patient.resolvers';
import { idParamValidation } from '../dto/common.dto';
import { patientProfileValidation } from '../dto/auth.dto';

const router = Router();

// All routes require authentication
router.use(authMiddleware);

/**
 * @route   GET /api/v1/patients/me
 * @desc    Get current patient profile
 * @access  Private (Patient)
 */
router.get(
  '/me',
  createPhiAuditMiddleware({
    action: PhiAction.VIEW_PATIENT_PROFILE,
    resourceType: PhiResourceType.PATIENT_PROFILE,
    resolvePatientId: resolveOwnPatientId,
  }),
  requirePatient,
  patientController.getMyProfile
);

/**
 * @route   PUT /api/v1/patients/profile
 * @desc    Update patient profile
 * @access  Private (Patient)
 */
router.put(
  '/profile',
  createPhiAuditMiddleware({
    action: PhiAction.UPDATE_PATIENT_PROFILE,
    resourceType: PhiResourceType.PATIENT_PROFILE,
    resolvePatientId: resolveOwnPatientId,
  }),
  requirePatient,
  validate(patientProfileValidation),
  patientController.updatePatientProfile
);

/**
 * @route   GET /api/v1/patients/:id
 * @desc    Get patient by ID (doctors and admins only)
 * @access  Private (Doctor/Admin)
 */
router.get(
  '/:id',
  validate(idParamValidation),
  createPhiAuditMiddleware({
    action: PhiAction.VIEW_PATIENT_PROFILE,
    resourceType: PhiResourceType.PATIENT_PROFILE,
    resolvePatientId: req => Promise.resolve(req.params['id']),
  }),
  requireDoctorOrAdmin,
  patientController.getPatientProfile
);

export default router;
