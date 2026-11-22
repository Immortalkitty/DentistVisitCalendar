import type { Appointment, DayOfWeek, Doctor, ServiceDurationMinutes } from '../types/calendar';
import { DOCTORS } from '../data/doctors';
import { toZonedISODateTime } from './time';

export interface CalendarEventItem {
  id: string;
  title: string;
  start: string;
  end: string;
  backgroundColor: string;
  borderColor: string;
  textColor: string;
  classNames?: string[];
  extendedProps: Record<string, unknown>;
}

export function isWithinDoctorWorkingHours(doctor: Doctor, start: Date, end: Date): boolean {
  const dayOfWeek = start.getDay() as DayOfWeek;
  if (!doctor.workingHours.daysOfWeek.includes(dayOfWeek)) {
    return false;
  }

  const [workStartH, workStartM] = doctor.workingHours.startTime.split(':').map(Number);
  const [workEndH, workEndM] = doctor.workingHours.endTime.split(':').map(Number);

  const workStart = new Date(start);
  workStart.setHours(workStartH, workStartM, 0, 0);

  const workEnd = new Date(start);
  workEnd.setHours(workEndH, workEndM, 0, 0);

  return start >= workStart && end <= workEnd;
}

export function getAvailableDoctorsForSlot(
  appointments: Appointment[],
  start: Date,
  end: Date,
  ignoreAppointmentId?: string
): Doctor[] {
  const startMs = start.getTime();
  const endMs = end.getTime();

  return DOCTORS.filter((doctor) => {
    if (!isWithinDoctorWorkingHours(doctor, start, end)) {
      return false;
    }

    const hasConflict = appointments.some((apt) => {
      if (apt.id === ignoreAppointmentId || apt.doctorId !== doctor.id || apt.status === 'cancelled') {
        return false;
      }
      const aptStart = Date.parse(apt.start);
      const aptEnd = Date.parse(apt.end);
      return startMs < aptEnd && endMs > aptStart;
    });

    return !hasConflict;
  });
}

/**
 * Validates if a specific doctor can accommodate a full 30/60/90 min service starting at `start`
 */
export function isDoctorAvailableForService(
  appointments: Appointment[],
  doctorId: string,
  start: Date,
  durationMinutes: ServiceDurationMinutes,
  ignoreAppointmentId?: string
): boolean {
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  const freeDoctors = getAvailableDoctorsForSlot(appointments, start, end, ignoreAppointmentId);
  return freeDoctors.some((doc) => doc.id === doctorId);
}

/**
 * Builds unified availability cells for the Patient calendar view.
 * When selectedDoctorId === 'all', a single cell represents the remaining pool of doctors.
 */
export function buildPatientCalendarEvents(
  appointments: Appointment[],
  rangeStart: Date,
  rangeEnd: Date,
  selectedDoctorId: string | 'all'
): CalendarEventItem[] {
  const events: CalendarEventItem[] = [];
  const cursor = new Date(rangeStart);
  cursor.setHours(0, 0, 0, 0);

  while (cursor < rangeEnd) {
    if (cursor.getDay() !== 0) {
      for (let hour = 8; hour < 18; hour++) {
        for (const minute of [0, 30]) {
          const slotStart = new Date(cursor);
          slotStart.setHours(hour, minute, 0, 0);
          const slotEnd = new Date(slotStart.getTime() + 30 * 60 * 1000);

          const workingDoctors = DOCTORS.filter(
            (doc) =>
              (selectedDoctorId === 'all' || doc.id === selectedDoctorId) &&
              isWithinDoctorWorkingHours(doc, slotStart, slotEnd)
          );

          if (workingDoctors.length === 0) continue;

          const freeDoctors = getAvailableDoctorsForSlot(appointments, slotStart, slotEnd)
            .filter((doc) => selectedDoctorId === 'all' || doc.id === selectedDoctorId)
            .filter((doctor) =>
              doctor.services.some((service) =>
                isDoctorAvailableForService(
                  appointments,
                  doctor.id,
                  slotStart,
                  service.durationMinutes
                )
              )
            );

          const zonedStart = toZonedISODateTime(slotStart);
          const zonedEnd = toZonedISODateTime(slotEnd);

          if (freeDoctors.length > 0) {
            events.push({
              id: `free-${zonedStart}`,
              title:
                selectedDoctorId === 'all'
                  ? `Wolne (${freeDoctors.length} lek.)`
                  : 'Wolny termin',
              start: zonedStart,
              end: zonedEnd,
              backgroundColor: '#dcfce7',
              borderColor: '#16a34a',
              textColor: '#14532d',
              extendedProps: {
                isAvailable: true,
                availableDoctors: freeDoctors,
              },
            });
          } else {
            events.push({
              id: `busy-${zonedStart}`,
              title: 'Brak miejsc',
              start: zonedStart,
              end: zonedEnd,
              backgroundColor: '#f1f5f9',
              borderColor: '#cbd5e1',
              textColor: '#64748b',
              extendedProps: {
                isAvailable: false,
                availableDoctors: [],
              },
            });
          }
        }
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return events;
}