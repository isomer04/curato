import { ForbiddenError } from '../shared/errors';
import { UserRole } from '../types/constants';
import { appointmentRepository } from '../repositories/appointment.repository';

export interface Requester {
  userId: string;
  role: UserRole;
}

class PatientAccessService {
  /**
   * Staff access to one patient's data.
   *
   * Admins may see every patient. A doctor may see only patients who have, or
   * had, an appointment with them: the same rule as GET /doctors/patients.
   * Patients never pass, because their own routes resolve the patient from the
   * session and not from an ID in the URL.
   */
  async assertStaffCanAccess(requester: Requester, patientId: string): Promise<void> {
    if (requester.role === UserRole.ADMIN) {
      return;
    }
    if (
      requester.role === UserRole.DOCTOR &&
      (await appointmentRepository.existsForDoctorUser(requester.userId, patientId))
    ) {
      return;
    }
    throw new ForbiddenError('You can only access patients who have an appointment with you');
  }
}

export const patientAccessService = new PatientAccessService();
