import { env } from '../src/config/env';
import { toDateOnly } from '../src/utils/date.util';
import { assertSeedAllowed } from '../src/utils/seed-guard.util';
import { sequelize } from '../src/config/database';
import { initializeAssociations, User, Doctor, Patient, Appointment, MedicalRecord, DoctorAvailability, Prescription } from '../src/models';
import { UserRole, Gender, AppointmentStatus, MedicalRecordType, DayOfWeek } from '../src/types/constants';

const seedDatabase = async () => {
    try {
        assertSeedAllowed('ALLOW_DESTRUCTIVE_SEED', env);
        initializeAssociations();

        await sequelize.sync({ force: true });

        const admin = await User.create({
            email: 'admin@test.com',
            password: 'Password123!',
            role: UserRole.ADMIN,
            firstName: 'System',
            lastName: 'Admin',
            isEmailVerified: true
        });

        const doctorUser = await User.create({
            email: 'doctor@test.com',
            password: 'Password123!',
            role: UserRole.DOCTOR,
            firstName: 'John',
            lastName: 'Doe',
            isEmailVerified: true
        });

        const patientUser = await User.create({
            email: 'patient@test.com',
            password: 'Password123!',
            role: UserRole.PATIENT,
            firstName: 'Jane',
            lastName: 'Smith',
            isEmailVerified: true
        });

        const doctor = await Doctor.create({
            userId: doctorUser.id,
            specialization: 'General Practice',
            licenseNumber: 'MD12345',
            yearsOfExperience: 10,
            consultationFee: 150,
            bio: 'Experienced general practitioner.',
            isApproved: true,
        });

        const patient = await Patient.create({
            userId: patientUser.id,
            dateOfBirth: '1990-01-01',
            gender: Gender.FEMALE,
            bloodGroup: 'A+',
            emergencyContactName: 'John Smith',
            emergencyContactPhone: '555-0100',
        });

        const days = Object.values(DayOfWeek);
        const effectiveFrom = new Date().toISOString().slice(0, 10);
        const effectiveTo = new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10);

        for (const day of days) {
            await DoctorAvailability.create({
                doctorId: doctor.id,
                dayOfWeek: day,
                startTime: '09:00:00',
                endTime: '17:00:00',
                slotDuration: 30,
                isActive: ([DayOfWeek.SATURDAY, DayOfWeek.SUNDAY] as DayOfWeek[]).includes(day) ? false : true,
                effectiveFrom,
                effectiveTo,
            });
        }

        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);

        const appointment = await Appointment.create({
            patientId: patient.id,
            doctorId: doctor.id,
            appointmentDate: toDateOnly(tomorrow),
            startTime: '10:00:00',
            endTime: '10:30:00',
            status: AppointmentStatus.SCHEDULED,
            reasonForVisit: 'Annual checkup'
        });

        const pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 10);

        const pastAppointment = await Appointment.create({
            patientId: patient.id,
            doctorId: doctor.id,
            appointmentDate: toDateOnly(pastDate),
            startTime: '14:00:00',
            endTime: '14:30:00',
            status: AppointmentStatus.COMPLETED,
            reasonForVisit: 'Flu symptoms'
        }, { validate: false }); // a past visit, which the API refuses

        const record = await MedicalRecord.create({
            patientId: patient.id,
            doctorId: doctor.id,
            appointmentId: pastAppointment.id,
            recordType: MedicalRecordType.CONSULTATION,
            diagnosis: 'Common Flu',
            notes: 'Patient advised to rest and drink plenty of fluids.',
            isConfidential: false
        });

        await Prescription.create({
                    medicalRecordId: record.id,
                    medication: 'Ibuprofen',
                    dosage: '400mg',
                    frequency: 'every 6 hours',
                    duration: '3 days',
                    startDate: pastDate.toISOString().split('T')[0],
                });

        process.exit(0);
    } catch (error) {
            console.error('[seed] Failed:', error);
        process.exit(1);
    }
};

seedDatabase();
