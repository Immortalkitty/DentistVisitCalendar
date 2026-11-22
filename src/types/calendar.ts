export type UserRole = 'patient' | 'admin';

export type AppointmentStatus = 'confirmed' | 'urgent' | 'cancelled';

export type IANATimeZone = 'Europe/Warsaw' | (string & {});

type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
type Hour = `0${Digit}` | `1${Digit}` | `2${'0' | '1' | '2' | '3'}`;
type Minute = `${'0' | '1' | '2' | '3' | '4' | '5'}${Digit}`;

export type TimeOfDay = `${Hour}:${Minute}`;


export type ZonedISODateTime = (
  | `${number}-${string}-${string}T${string}Z`
  | `${number}-${string}-${string}T${string}+${string}:${string}`
  | `${number}-${string}-${string}T${string}-${string}:${string}`
) & { readonly __brand: 'ZonedISODateTime' };

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type ServiceDurationMinutes = 30 | 60 | 90;

export interface DentalService {
  id: string;
  name: string;
  durationMinutes: ServiceDurationMinutes;
  pricePln: number;
}

export interface WorkingHours {
  daysOfWeek: DayOfWeek[];
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  timeZone: IANATimeZone;
}

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  room: string;
  color: string;
  workingHours: WorkingHours;
  services: DentalService[];
}

export interface PatientInfo {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

export interface Appointment {
  id: string;
  doctorId: string;
  serviceId: string;
  serviceName: string;
  start: ZonedISODateTime;
  end: ZonedISODateTime;
  timeZone: IANATimeZone;
  status: AppointmentStatus;
  patient: PatientInfo;
  patientNote?: string;
  adminNote?: string;
}