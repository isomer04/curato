import { Router } from 'express';
import * as medicalRecordController from '../controllers/medical-record.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { requirePatient } from '../middleware/role.middleware';

import {
  createPhiAuditMiddleware,
  PhiAction,
  PhiResourceType,
} from '../middleware/phi-audit.middleware';
import { resolveOwnPatientId } from './phi-patient.resolvers';
import { getRecordsValidation } from '../dto/medical-record.dto';

const router = Router();

router.use(authMiddleware);

/**
 * @route   GET /api/v1/medical-records/my-records
 * @desc    Get current patient's medical records
 * @access  Private (Patient)
 */
router.get(
  '/my-records',
  requirePatient,
  validate(getRecordsValidation),
  createPhiAuditMiddleware({
    action: PhiAction.VIEW_MEDICAL_RECORDS,
    resourceType: PhiResourceType.MEDICAL_RECORD,
    resolvePatientId: resolveOwnPatientId,
  }),
  medicalRecordController.getMyRecords
);

/**
 * @route   GET /api/v1/medical-records/export/csv
 * @desc    Export current patient's medical records as CSV
 * @access  Private (Patient)
 */
router.get(
  '/export/csv',
  requirePatient,
  createPhiAuditMiddleware({
    action: PhiAction.EXPORT_RECORDS_CSV,
    resourceType: PhiResourceType.MEDICAL_RECORD,
    resolvePatientId: resolveOwnPatientId,
  }),
  medicalRecordController.exportMyRecordsCsv
);

/**
 * @route   GET /api/v1/medical-records/export/pdf
 * @desc    Export current patient's medical records as PDF
 * @access  Private (Patient)
 */
router.get(
  '/export/pdf',
  requirePatient,
  createPhiAuditMiddleware({
    action: PhiAction.EXPORT_RECORDS_PDF,
    resourceType: PhiResourceType.MEDICAL_RECORD,
    resolvePatientId: resolveOwnPatientId,
  }),
  medicalRecordController.exportMyRecordsPdf
);

export default router;
