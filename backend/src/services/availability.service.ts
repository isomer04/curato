import { logger } from '../config/logger';
import { NotFoundError, ConflictError } from '../shared/errors';
import {
  availabilityRepository,
  UpdateAvailabilityData as RepoUpdateData,
} from '../repositories/availability.repository';
import { DoctorAvailability } from '../models';
import { DayOfWeek } from '../types/constants';
import { sequelize } from '../config/database';
import { toDateOnly } from '../utils/date.util';

export interface CreateAvailabilityData {
  doctorId: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  slotDuration?: number;
  effectiveFrom: string | Date;
  effectiveTo?: string | Date;
}

export interface UpdateAvailabilityData {
  startTime?: string;
  endTime?: string;
  slotDuration?: number;
  isActive?: boolean;
  effectiveTo?: string;
}

class AvailabilityService {
  async create(data: CreateAvailabilityData): Promise<DoctorAvailability> {
    const {
      doctorId,
      dayOfWeek,
      startTime,
      endTime,
      slotDuration = 30,
      effectiveFrom,
      effectiveTo,
    } = data;

    const effectiveFromStr = toDateOnly(effectiveFrom);
    const effectiveToStr = effectiveTo ? toDateOnly(effectiveTo) : undefined;

    const doctorExists = await availabilityRepository.doctorExists(doctorId);
    if (!doctorExists) throw new NotFoundError('Doctor not found');

    const existing = await availabilityRepository.findOverlapping(
      doctorId,
      dayOfWeek,
      effectiveFromStr,
      effectiveToStr
    );
    if (existing) {
      throw new ConflictError(
        `Doctor already has availability set for ${dayOfWeek}. Please update the existing availability or set it as inactive first.`
      );
    }

    const availability = await availabilityRepository.create({
      doctorId,
      dayOfWeek,
      startTime,
      endTime,
      slotDuration,
      effectiveFrom: effectiveFromStr,
      effectiveTo: effectiveToStr,
    });

    logger.info(`Availability created for doctor ${doctorId} on ${dayOfWeek}`);
    return availability;
  }

  async getByDoctorId(doctorId: string): Promise<DoctorAvailability[]> {
    return availabilityRepository.findByDoctorId(doctorId);
  }

  async getById(id: string): Promise<DoctorAvailability> {
    const availability = await availabilityRepository.findById(id);
    if (!availability) throw new NotFoundError('Availability not found');
    return availability;
  }

  async update(id: string, data: UpdateAvailabilityData): Promise<DoctorAvailability> {
    const availability = await this.getById(id);

    const { effectiveTo, ...rest } = data;
    const payload: RepoUpdateData = { ...rest };
    if (effectiveTo) payload.effectiveTo = toDateOnly(effectiveTo);

    await availabilityRepository.update(availability, payload);
    logger.info(`Availability updated: ${id}`);
    return availability;
  }

  async delete(id: string): Promise<void> {
    const availability = await this.getById(id);
    await availabilityRepository.delete(availability);
    logger.info(`Availability deleted: ${id}`);
  }

  async setWeeklySchedule(
    doctorId: string,
    schedule: Array<{
      dayOfWeek: DayOfWeek;
      startTime: string;
      endTime: string;
      slotDuration?: number;
    }>,
    effectiveFrom: string
  ): Promise<DoctorAvailability[]> {
    const doctorExists = await availabilityRepository.doctorExists(doctorId);
    if (!doctorExists) throw new NotFoundError('Doctor not found');

    const effectiveFromDate = toDateOnly(effectiveFrom);

    // Build all slot records up-front so the transaction only runs DB operations
    const slotData = schedule.map(slot => ({
      doctorId,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      slotDuration: slot.slotDuration ?? 30,
      effectiveFrom: effectiveFromDate,
    }));

    // Wrap both operations in a transaction: if bulkCreate fails the
    // deactivation is rolled back, leaving the old schedule intact.
    const availabilities = await sequelize.transaction(async t => {
      await availabilityRepository.deactivateAll(doctorId, effectiveFromDate, t);
      return availabilityRepository.bulkCreate(slotData, t);
    });

    logger.info(`Weekly schedule set for doctor ${doctorId}`);
    return availabilities;
  }
}

export const availabilityService = new AvailabilityService();
