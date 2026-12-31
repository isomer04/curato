import { Insurance } from '../models';
import { InsuranceStatus, UserRole } from '../types/constants';
import { NotFoundError, ForbiddenError } from '../shared/errors';
import { logger } from '../config/logger';
import { patientRepository } from '../repositories/patient.repository';
import { insuranceRepository } from '../repositories/insurance.repository';
import { patientAccessService, Requester } from './patient-access.service';


export interface CreateInsuranceInput {
  providerName: string;
  policyNumber: string;
  groupNumber?: string;
  subscriberName: string;
  subscriberRelation?: string;
  planType?: string;
  coverageStartDate: string;
  coverageEndDate?: string;
  copayAmount?: number;
  deductibleAmount?: number;
}

export interface UpdateInsuranceInput {
  providerName?: string;
  policyNumber?: string;
  groupNumber?: string;
  subscriberName?: string;
  subscriberRelation?: string;
  planType?: string;
  coverageStartDate?: string;
  coverageEndDate?: string;
  copayAmount?: number;
  deductibleAmount?: number;
}

export interface VerifyInsuranceInput {
  status: InsuranceStatus;
  notes?: string;
}


class InsuranceService {

  /**
   * Resolve patientId from a JWT userId.
   * Used internally — controllers never touch the Patient model.
   */
  private async resolvePatientId(userId: string): Promise<string> {
    const patient = await patientRepository.findByUserId(userId);
    if (!patient) throw new NotFoundError('Patient profile not found');
    return patient.id;
  }


  /**
   * Create a new insurance record for the authenticated user.
   */
  async create(userId: string, input: CreateInsuranceInput): Promise<Insurance> {
    const patientId = await this.resolvePatientId(userId);

    const insurance = await insuranceRepository.create({
      patientId,
      providerName: input.providerName,
      policyNumber: input.policyNumber,
      groupNumber: input.groupNumber,
      subscriberName: input.subscriberName,
      subscriberRelation: input.subscriberRelation || 'self',
      planType: input.planType,
      coverageStartDate: input.coverageStartDate,
      coverageEndDate: input.coverageEndDate,
      copayAmount: input.copayAmount,
      deductibleAmount: input.deductibleAmount,
      verificationStatus: InsuranceStatus.PENDING,
    });

    logger.info(`Insurance created for patient ${patientId}: ${insurance.id}`);
    return insurance;
  }

  /**
   * Update an insurance record — scoped to the authenticated user's patient.
   */
  async update(id: string, userId: string, input: UpdateInsuranceInput): Promise<Insurance> {
    const patientId = await this.resolvePatientId(userId);
    const insurance = await this.findByIdOrFail(id);

    if (insurance.patientId !== patientId) {
      throw new ForbiddenError('Not authorized to update this insurance record');
    }

    const payload: Record<string, unknown> = {};
    if (input.providerName !== undefined) payload['providerName'] = input.providerName;
    if (input.policyNumber !== undefined) payload['policyNumber'] = input.policyNumber;
    if (input.groupNumber !== undefined) payload['groupNumber'] = input.groupNumber;
    if (input.subscriberName !== undefined) payload['subscriberName'] = input.subscriberName;
    if (input.subscriberRelation !== undefined)
      payload['subscriberRelation'] = input.subscriberRelation;
    if (input.planType !== undefined) payload['planType'] = input.planType;
    if (input.coverageStartDate !== undefined)
      payload['coverageStartDate'] = input.coverageStartDate;
    if (input.coverageEndDate !== undefined)
      payload['coverageEndDate'] = input.coverageEndDate;
    if (input.copayAmount !== undefined) payload['copayAmount'] = input.copayAmount;
    if (input.deductibleAmount !== undefined) payload['deductibleAmount'] = input.deductibleAmount;

    await insuranceRepository.update(insurance, payload as Partial<Insurance>);
    logger.info(`Insurance updated: ${id}`);
    return insurance;
  }

  /**
   * Verify an insurance record — admins, or a doctor who sees this patient.
   */
  async verify(id: string, input: VerifyInsuranceInput, requester: Requester): Promise<Insurance> {
    const insurance = await this.findByIdOrFail(id);
    await patientAccessService.assertStaffCanAccess(requester, insurance.patientId);

    await insuranceRepository.update(insurance, {
      verificationStatus: input.status,
      verificationDate: new Date(),
      verificationNotes: input.notes,
    } as Partial<Insurance>);

    logger.info(`Insurance ${id} verified with status: ${input.status}`);
    return insurance;
  }

  /**
   * Deactivate an insurance record — scoped to the authenticated user's patient.
   */
  async deactivate(id: string, userId: string): Promise<Insurance> {
    const patientId = await this.resolvePatientId(userId);
    const insurance = await this.findByIdOrFail(id);

    if (insurance.patientId !== patientId) {
      throw new ForbiddenError('Not authorized to deactivate this insurance record');
    }

    await insuranceRepository.update(insurance, { isActive: false } as Partial<Insurance>);
    logger.info(`Insurance deactivated: ${id}`);
    return insurance;
  }

  async delete(id: string, userId: string): Promise<void> {
    const patientId = await this.resolvePatientId(userId);
    const insurance = await this.findByIdOrFail(id);

    if (insurance.patientId !== patientId) {
      throw new ForbiddenError('Not authorized to delete this insurance record');
    }

    await insuranceRepository.delete(insurance);
    logger.info(`Insurance deleted: ${id}`);
  }


  /** All insurance records for the authenticated user. */
  async getAll(userId: string): Promise<Insurance[]> {
    const patientId = await this.resolvePatientId(userId);
    return insuranceRepository.findByPatientId(patientId);
  }

  /** Single record by ID — own records for patients, own patients' records for doctors. */
  async getById(id: string, requesterId: string, requesterRole: UserRole): Promise<Insurance> {
    const insurance = await this.findByIdOrFail(id);
    if (requesterRole === UserRole.PATIENT) {
      const patientId = await this.resolvePatientId(requesterId);
      if (insurance.patientId !== patientId) {
        throw new ForbiddenError('Not authorized to view this insurance record');
      }
    } else {
      await patientAccessService.assertStaffCanAccess(
        { userId: requesterId, role: requesterRole },
        insurance.patientId
      );
    }
    return insurance;
  }

  /** Active, verified insurance for the authenticated user. */
  async getActive(userId: string): Promise<Insurance | null> {
    const patientId = await this.resolvePatientId(userId);
    return insuranceRepository.findActive(patientId);
  }

  /** All insurance records for a specific patient — admins, or a doctor who sees this patient. */
  async getByPatientId(patientId: string, requester: Requester): Promise<Insurance[]> {
    await patientAccessService.assertStaffCanAccess(requester, patientId);
    return insuranceRepository.findByPatientId(patientId);
  }


  private async findByIdOrFail(id: string): Promise<Insurance> {
    const insurance = await insuranceRepository.findById(id);
    if (!insurance) throw new NotFoundError('Insurance record not found');
    return insurance;
  }
}

export const insuranceService = new InsuranceService();
