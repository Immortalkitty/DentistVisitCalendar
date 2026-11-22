import type { Doctor } from '../types/calendar';
import { CLINIC_TIMEZONE } from '../utils/time';

export const DOCTORS: Doctor[] = [
  {
    id: 'doc-1',
    name: 'lek. dent. Anna Nowak',
    specialty: 'Stomatologia zachowawcza',
    room: 'Gabinet 1',
    color: '#2563eb',
    workingHours: {
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: '08:00',
      endTime: '16:00',
      timeZone: CLINIC_TIMEZONE,
    },
    services: [
      { id: 'srv-1', name: 'Przegląd stomatologiczny', durationMinutes: 30, pricePln: 150 },
      { id: 'srv-2', name: 'Leczenie próchnicy (wypełnienie)', durationMinutes: 60, pricePln: 300 },
      { id: 'srv-3', name: 'Higienizacja (skaling + piaskowanie)', durationMinutes: 60, pricePln: 350 },
    ],
  },
  {
    id: 'doc-2',
    name: 'dr n. med. Piotr Kowalski',
    specialty: 'Chirurgia stomatologiczna',
    room: 'Gabinet 2',
    color: '#059669',
    workingHours: {
      daysOfWeek: [1, 3, 5],
      startTime: '10:00',
      endTime: '18:00',
      timeZone: CLINIC_TIMEZONE,
    },
    services: [
      { id: 'srv-4', name: 'Konsultacja chirurgiczna', durationMinutes: 30, pricePln: 200 },
      { id: 'srv-5', name: 'Ekstrakcja zęba (ósemki)', durationMinutes: 60, pricePln: 550 },
      { id: 'srv-6', name: 'Wszczepienie implantu', durationMinutes: 90, pricePln: 3200 },
    ],
  },
  {
    id: 'doc-3',
    name: 'lek. dent. Maja Zielińska',
    specialty: 'Ortodoncja i stomatologia dziecięca',
    room: 'Gabinet 3',
    color: '#7c3aed',
    workingHours: {
      daysOfWeek: [2, 4, 6],
      startTime: '09:00',
      endTime: '17:00',
      timeZone: CLINIC_TIMEZONE,
    },
    services: [
      { id: 'srv-7', name: 'Wizyta adaptacyjna (dzieci)', durationMinutes: 30, pricePln: 150 },
      { id: 'srv-8', name: 'Wizyta kontrolna aparatu', durationMinutes: 30, pricePln: 200 },
      { id: 'srv-9', name: 'Założenie aparatu stałego', durationMinutes: 90, pricePln: 2500 },
    ],
  },
];