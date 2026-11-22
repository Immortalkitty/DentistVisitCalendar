import type { Appointment, ServiceDurationMinutes } from '../types/calendar';
import { CLINIC_TIMEZONE, toZonedISODateTime } from '../utils/time';

function createWeekSlot(
  dayOffsetFromMonday: number,
  hour: number,
  minute: number,
  durationMinutes: ServiceDurationMinutes
) {
  const now = new Date();
  const currentDay = now.getDay();
  const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;

  const start = new Date(now);
  start.setDate(now.getDate() + diffToMonday + dayOffsetFromMonday);
  start.setHours(hour, minute, 0, 0);

  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);

  return {
    start: toZonedISODateTime(start),
    end: toZonedISODateTime(end),
    timeZone: CLINIC_TIMEZONE,
  };
}

export const INITIAL_APPOINTMENTS: Appointment[] = [
  {
    id: 'apt-1',
    doctorId: 'doc-1',
    serviceId: 'srv-2',
    serviceName: 'Leczenie próchnicy (wypełnienie)',
    ...createWeekSlot(0, 10, 0, 60),
    status: 'confirmed',
    patient: {
      firstName: 'Jan',
      lastName: 'Kowalski',
      email: 'jan.kowalski@example.com',
      phone: '+48 501 234 567',
    },
    patientNote: 'Ból dolnej prawej szóstki przy nagryzaniu.',
    adminNote: 'Pacjent prosi o znieczulenie.',
  },
  {
    id: 'apt-2',
    doctorId: 'doc-2',
    serviceId: 'srv-4',
    serviceName: 'Konsultacja chirurgiczna',
    ...createWeekSlot(0, 10, 0, 30),
    status: 'urgent',
    patient: {
      firstName: 'Karolina',
      lastName: 'Nowicka',
      email: 'k.nowicka@example.com',
      phone: '+48 602 345 678',
    },
    patientNote: 'Opuchlizna przy zatrzymanej ósemce.',
    adminNote: 'Wizyta pilna — wykonać zdjęcie pantomograficzne przed wejściem.',
  },
  {
    id: 'apt-3',
    doctorId: 'doc-3',
    serviceId: 'srv-8',
    serviceName: 'Wizyta kontrolna aparatu',
    ...createWeekSlot(1, 11, 0, 30),
    status: 'confirmed',
    patient: {
      firstName: 'Michał',
      lastName: 'Wiśniewski',
      email: 'm.wisniewski@example.com',
      phone: '+48 703 456 789',
    },
    patientNote: 'Odkleił się zamek na górnej trójce.',
  },
  {
    id: 'apt-4',
    doctorId: 'doc-1',
    serviceId: 'srv-1',
    serviceName: 'Przegląd stomatologiczny',
    ...createWeekSlot(2, 14, 0, 30),
    status: 'confirmed',
    patient: {
      firstName: 'Ewa',
      lastName: 'Dąbrowska',
      email: 'ewa.dabrowska@example.com',
      phone: '+48 804 567 890',
    },
  },
  {
    id: 'apt-5',
    doctorId: 'doc-2',
    serviceId: 'srv-5',
    serviceName: 'Ekstrakcja zęba (ósemki)',
    ...createWeekSlot(4, 12, 0, 60),
    status: 'confirmed',
    patient: {
      firstName: 'Tomasz',
      lastName: 'Zając',
      email: 'tomasz.zajac@example.com',
      phone: '+48 512 987 654',
    },
    adminNote: 'Przygotować zestaw chirurgiczny.',
  },
];