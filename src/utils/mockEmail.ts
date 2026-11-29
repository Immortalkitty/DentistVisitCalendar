import type { Appointment } from '../types/calendar';
import { CLINIC_TIMEZONE } from './time';

export interface MockEmailConfirmation {
  to: string;
  subject: string;
  body: string;
}

export async function sendMockConfirmationToMailpit(
  confirmation: MockEmailConfirmation
): Promise<void> {
  const response = await fetch('/api/send-confirmation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(confirmation),
  });

  const result: unknown = await response.json();
  let message = `Email delivery failed (${response.status})`;
  if (
    typeof result === 'object' &&
    result !== null &&
    'error' in result &&
    typeof result.error === 'string'
  ) {
    message = result.error;
  }

  if (!response.ok) {
    throw new Error(message);
  }
}

export function createMockBookingConfirmation(
  appointment: Appointment,
  doctorName: string
): MockEmailConfirmation {
  const start = new Date(appointment.start);
  const date = start.toLocaleDateString('pl-PL', {
    timeZone: CLINIC_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const time = start.toLocaleTimeString('pl-PL', {
    timeZone: CLINIC_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
  });

  return {
    to: appointment.patient.email,
    subject: 'Potwierdzenie wizyty — DentCare',
    body: [
      `Dzień dobry ${appointment.patient.firstName},`,
      '',
      'Potwierdzamy rezerwację wizyty w klinice DentCare.',
      `Usługa: ${appointment.serviceName}`,
      `Lekarz: ${doctorName}`,
      `Termin: ${date}, godz. ${time}`,
      '',
      'Dziękujemy za rezerwację i do zobaczenia!',
      '',
      'Tryb testowy: wiadomość jest przechwytywana lokalnie przez Mailpit i nie trafia do zewnętrznego odbiorcy.',
    ].join('\n'),
  };
}
