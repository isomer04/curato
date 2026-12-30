import { patientRepository } from '../repositories/patient.repository';
import { AuthenticatedRequest } from '../types/express-augment';

/** Patient ID of the logged-in user, for the PHI audit log. Null when the user is not a patient. */
export const resolveOwnPatientId = async (req: AuthenticatedRequest): Promise<string | null> => {
  const patient = await patientRepository.findByUserId(req.user.userId);
  return patient?.id ?? null;
};
