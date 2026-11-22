import { useState, useMemo, type FormEvent, type ComponentProps } from 'react';
import FullCalendar from '@fullcalendar/react';
import classicThemePlugin from '@fullcalendar/react/themes/classic';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import plLocale from '@fullcalendar/react/locales/pl';
import { Calendar, Users, ShieldCheck, User, RotateCcw } from 'lucide-react';

import { DOCTORS } from './data/doctors';
import { useAppointments } from './hooks/useAppointments';
import {
  buildPatientCalendarEvents,
  isDoctorAvailableForService,
  type CalendarEventItem,
} from './utils/availability';
import { CLINIC_TIMEZONE, toZonedISODateTime } from './utils/time';
import type {
  Appointment,
  DentalService,
  Doctor,
  UserRole,
} from './types/calendar';

type FullCalendarProps = ComponentProps<typeof FullCalendar>;
type DatesSetArg = Parameters<NonNullable<FullCalendarProps['datesSet']>>[0];
type EventClickArg = Parameters<NonNullable<FullCalendarProps['eventClick']>>[0];

interface SelectedPatientSlot {
  start: Date;
  end: Date;
  availableDoctors: Doctor[];
}

interface BookingServiceOption {
  service: DentalService;
  doctorIds: string[];
}

interface BookingFormState {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  note: string;
}

const EMPTY_BOOKING_FORM: BookingFormState = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  note: '',
};

function getBookingServiceOptions(
  slot: SelectedPatientSlot,
  appointments: Appointment[],
  selectedDoctorId: string | 'all'
): BookingServiceOption[] {
  const options = new Map<string, BookingServiceOption>();

  for (const doctor of DOCTORS) {
    for (const service of doctor.services) {
      const isAvailable =
        (selectedDoctorId === 'all' || doctor.id === selectedDoctorId) &&
        slot.availableDoctors.some((availableDoctor) => availableDoctor.id === doctor.id) &&
        isDoctorAvailableForService(
          appointments,
          doctor.id,
          slot.start,
          service.durationMinutes
        );

      const option = options.get(service.id) ?? { service, doctorIds: [] };
      if (isAvailable) option.doctorIds.push(doctor.id);
      options.set(service.id, option);
    }
  }

  return [...options.values()];
}

function getInitialWeekRange() {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(now);
  start.setDate(now.getDate() + diffToMonday);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return { start, end };
}

export default function App() {
  const { appointments, isLoading, error, resetDemoData, addAppointment } = useAppointments();

  const [role, setRole] = useState<UserRole>('patient');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | 'all'>('all');
  const [visibleRange, setVisibleRange] = useState(getInitialWeekRange);

  const [selectedSlot, setSelectedSlot] = useState<SelectedPatientSlot | null>(null);
  const [selectedAdminAppointment, setSelectedAdminAppointment] = useState<Appointment | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedBookingDoctorId, setSelectedBookingDoctorId] = useState('');
  const [bookingForm, setBookingForm] = useState<BookingFormState>(EMPTY_BOOKING_FORM);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingConfirmation, setBookingConfirmation] = useState<Appointment | null>(null);

  const bookingServiceOptions = useMemo(
    () =>
      selectedSlot
        ? getBookingServiceOptions(selectedSlot, appointments, selectedDoctorId)
        : [],
    [selectedSlot, appointments, selectedDoctorId]
  );
  const selectedBookingService = bookingServiceOptions.find(
    ({ service }) => service.id === selectedServiceId
  )?.service;
  const availableBookingDoctors = selectedSlot && selectedBookingService
    ? selectedSlot.availableDoctors.filter(
        (doctor) =>
          doctor.services.some((service) => service.id === selectedBookingService.id) &&
          isDoctorAvailableForService(
            appointments,
            doctor.id,
            selectedSlot.start,
            selectedBookingService.durationMinutes
          )
      )
    : [];
  const selectedBookingDoctor =
    availableBookingDoctors.find((doctor) => doctor.id === selectedBookingDoctorId) ??
    availableBookingDoctors[0] ??
    null;

  const selectedDoctor = useMemo(
    () => DOCTORS.find((doc) => doc.id === selectedDoctorId) ?? null,
    [selectedDoctorId]
  );

  const calendarEvents: CalendarEventItem[] = useMemo(() => {
    if (role === 'patient') {
      return buildPatientCalendarEvents(
        appointments,
        visibleRange.start,
        visibleRange.end,
        selectedDoctorId
      );
    }

    return appointments
      .filter((apt) => selectedDoctorId === 'all' || apt.doctorId === selectedDoctorId)
      .map((apt) => {
        const doctor = DOCTORS.find((d) => d.id === apt.doctorId);
        const isUrgent = apt.status === 'urgent';
        const isCancelled = apt.status === 'cancelled';

        return {
          id: apt.id,
          title: `${isUrgent ? '[PILNE] ' : ''}${apt.patient.firstName} ${apt.patient.lastName} – ${apt.serviceName}`,
          start: apt.start,
          end: apt.end,
          color: isCancelled ? '#94a3b8' : isUrgent ? '#ea580c' : doctor?.color ?? '#2563eb',
          contrastColor: '#ffffff',
          className: isCancelled ? 'fc-event-cancelled' : undefined,
          extendedProps: {
            appointment: apt,
          },
        };
      });
  }, [role, appointments, visibleRange, selectedDoctorId]);

  const businessHours = useMemo(() => {
    if (selectedDoctor) {
      return {
        daysOfWeek: selectedDoctor.workingHours.daysOfWeek,
        startTime: selectedDoctor.workingHours.startTime,
        endTime: selectedDoctor.workingHours.endTime,
      };
    }
    return {
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      startTime: '08:00',
      endTime: '18:00',
    };
  }, [selectedDoctor]);

  const handleDatesSet = (arg: DatesSetArg) => {
    setVisibleRange({ start: arg.start, end: arg.end });
  };

  const handleEventClick = (arg: EventClickArg) => {
    if (role === 'patient') {
      const { isAvailable, availableDoctors } = arg.event.extendedProps as {
        isAvailable?: boolean;
        availableDoctors?: Doctor[];
      };

      if (!isAvailable || !availableDoctors?.length || !arg.event.start || !arg.event.end) {
        return;
      }

      setSelectedAdminAppointment(null);
      const slot = {
        start: arg.event.start,
        end: arg.event.end,
        availableDoctors,
      };
      const serviceOptions = getBookingServiceOptions(slot, appointments, selectedDoctorId);
      const initialServiceOption = serviceOptions.find((option) => option.doctorIds.length > 0);
      setSelectedSlot(slot);
      setSelectedServiceId(initialServiceOption?.service.id ?? '');
      setSelectedBookingDoctorId(initialServiceOption?.doctorIds[0] ?? '');
      setBookingForm(EMPTY_BOOKING_FORM);
      setBookingError(null);
      setBookingConfirmation(null);
    } else {
      const { appointment } = arg.event.extendedProps as { appointment?: Appointment };
      if (appointment) {
        setSelectedSlot(null);
        setSelectedAdminAppointment(appointment);
      }
    }
  };

  const handleBookingSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !bookingForm.firstName.trim() ||
      !bookingForm.lastName.trim() ||
      !bookingForm.email.trim()
    ) {
      setBookingError('Podaj imię, nazwisko i adres e-mail.');
      return;
    }

    if (!selectedSlot || !selectedBookingService || !selectedBookingDoctor) {
      setBookingError('Wybierz usługę i lekarza dostępnych w tym terminie.');
      return;
    }

    if (
      !isDoctorAvailableForService(
        appointments,
        selectedBookingDoctor.id,
        selectedSlot.start,
        selectedBookingService.durationMinutes
      )
    ) {
      setBookingError('Ten termin nie jest już dostępny. Wybierz inny termin.');
      return;
    }

    const appointment: Appointment = {
      id: crypto.randomUUID(),
      doctorId: selectedBookingDoctor.id,
      serviceId: selectedBookingService.id,
      serviceName: selectedBookingService.name,
      start: toZonedISODateTime(selectedSlot.start),
      end: toZonedISODateTime(
        new Date(selectedSlot.start.getTime() + selectedBookingService.durationMinutes * 60_000)
      ),
      timeZone: CLINIC_TIMEZONE,
      status: 'confirmed',
      patient: {
        firstName: bookingForm.firstName.trim(),
        lastName: bookingForm.lastName.trim(),
        email: bookingForm.email.trim(),
        phone: bookingForm.phone.trim(),
      },
      patientNote: bookingForm.note.trim() || undefined,
    };

    setIsBooking(true);
    setBookingError(null);
    try {
      await addAppointment(appointment);
      setBookingConfirmation(appointment);
      setSelectedSlot(null);
      setBookingForm(EMPTY_BOOKING_FORM);
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Nie udało się zapisać rezerwacji.');
    } finally {
      setIsBooking(false);
    }
  };

  const closeBookingDialog = () => {
    if (isBooking) return;
    setSelectedSlot(null);
    setBookingError(null);
  };

  const appointmentDateTime = (appointment: Appointment) => {
    const start = new Date(appointment.start);
    return `${start.toLocaleDateString('pl-PL', {
      timeZone: CLINIC_TIMEZONE,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })}, ${start.toLocaleTimeString('pl-PL', {
      timeZone: CLINIC_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar__brand">
          <Calendar size={28} color="#2563eb" />
          <div>
            <h1>Klinika Stomatologiczna — System Rezerwacji</h1>
            <p>Strefa czasowa kliniki: {CLINIC_TIMEZONE}</p>
          </div>
        </div>

        <div className="top-bar__actions">
          <div className="role-switch" role="group" aria-label="Tryb widoku">
            <button
              type="button"
              className={role === 'patient' ? 'active' : ''}
              onClick={() => {
                setRole('patient');
                setSelectedAdminAppointment(null);
              }}
            >
              <User size={16} />
              Widok Pacjenta
            </button>
            <button
              type="button"
              className={role === 'admin' ? 'active' : ''}
              onClick={() => {
                setRole('admin');
                setSelectedSlot(null);
              }}
            >
              <ShieldCheck size={16} />
              Recepcja (Admin)
            </button>
          </div>

          <button type="button" className="btn-secondary" onClick={resetDemoData}>
            <RotateCcw size={15} />
            Resetuj dane demo
          </button>
        </div>
      </header>

      <section className="filter-bar" aria-label="Filtr lekarzy">
        <span className="filter-bar__label">
          <Users size={16} />
          Lekarz:
        </span>

        <button
          type="button"
          className={`doctor-pill ${selectedDoctorId === 'all' ? 'active' : ''}`}
          onClick={() => setSelectedDoctorId('all')}
        >
          Wszyscy lekarze (pula wolnych)
        </button>

        {DOCTORS.map((doc) => (
          <button
            key={doc.id}
            type="button"
            className={`doctor-pill ${selectedDoctorId === doc.id ? 'active' : ''}`}
            onClick={() => setSelectedDoctorId(doc.id)}
          >
            <span className="doctor-pill__dot" style={{ backgroundColor: doc.color }} />
            <span>{doc.name}</span>
            <span className="doctor-pill__sub">({doc.room})</span>
          </button>
        ))}
      </section>

      {role === 'patient' && (
        <div className="calendar-legend" aria-label="Legenda dostępności terminów">
          <span>
            <i className="calendar-legend__swatch calendar-legend__swatch--available" />
            Wolny termin — kliknij, aby zarezerwować
          </span>
          <span>
            <i className="calendar-legend__swatch calendar-legend__swatch--unavailable" />
            Brak miejsc
          </span>
        </div>
      )}

      {selectedAdminAppointment && (
        <div className="selection-banner">
          <span>
            Wizyta:{' '}
            <strong>
              {selectedAdminAppointment.patient.firstName} {selectedAdminAppointment.patient.lastName}
            </strong>{' '}
            ({selectedAdminAppointment.serviceName}) — Status:{' '}
            <strong>{selectedAdminAppointment.status}</strong>
          </span>
          <button type="button" onClick={() => setSelectedAdminAppointment(null)}>
            Zamknij
          </button>
        </div>
      )}

      {bookingConfirmation && (
        <div className="selection-banner selection-banner--success" role="status">
          <span>
            Rezerwacja potwierdzona: <strong>{bookingConfirmation.serviceName}</strong>,{' '}
            {appointmentDateTime(bookingConfirmation)} — {bookingConfirmation.patient.firstName}{' '}
            {bookingConfirmation.patient.lastName}. Wizyta jest zapisana w kalendarzu.
          </span>
          <button type="button" onClick={() => setBookingConfirmation(null)}>
            Zamknij
          </button>
        </div>
      )}

      {error && <div className="status-box status-box--error">Błąd bazy danych: {error}</div>}

      {selectedSlot && (
        <div className="booking-modal-backdrop">
          <section
            className="booking-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-modal-title"
          >
            <header className="booking-modal__header">
              <div>
                <h2 id="booking-modal-title">Rezerwacja wizyty</h2>
                <p>
                  {selectedSlot.start.toLocaleDateString('pl-PL', {
                    timeZone: CLINIC_TIMEZONE,
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}{' '}
                  o{' '}
                  {selectedSlot.start.toLocaleTimeString('pl-PL', {
                    timeZone: CLINIC_TIMEZONE,
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
              <button
                type="button"
                className="booking-modal__close"
                aria-label="Zamknij formularz"
                onClick={closeBookingDialog}
                disabled={isBooking}
              >
                ×
              </button>
            </header>

            <form className="booking-form" onSubmit={handleBookingSubmit}>
              {!bookingServiceOptions.some((option) => option.doctorIds.length > 0) ? (
                <p className="booking-form__error" role="alert">
                  Brak usług dostępnych przez wymagany czas w wybranym terminie. Wybierz inny slot.
                </p>
              ) : (
                <>
                  <label>
                    Usługa
                    <select
                      required
                      value={selectedBookingService?.id ?? ''}
                      onChange={(event) => {
                        const serviceId = event.target.value;
                        const option = bookingServiceOptions.find(
                          ({ service }) => service.id === serviceId
                        );
                        setSelectedServiceId(serviceId);
                        setSelectedBookingDoctorId(option?.doctorIds[0] ?? '');
                        setBookingError(null);
                      }}
                    >
                      {bookingServiceOptions.map(({ service, doctorIds }) => {
                        const doctorDoesNotOfferService =
                          selectedDoctorId !== 'all' &&
                          !selectedDoctor?.services.some(
                            (doctorService) => doctorService.id === service.id
                          );

                        return (
                          <option
                            key={service.id}
                            value={service.id}
                            disabled={doctorIds.length === 0}
                          >
                            {service.name} · {service.durationMinutes} min
                            {doctorDoesNotOfferService
                              ? ` — ${selectedDoctor?.name} nie wykonuje tej usługi`
                              : doctorIds.length === 0
                                ? ' — brak dostępnego terminu'
                                : ''}{' '}
                            ·{' '}
                            {new Intl.NumberFormat('pl-PL', {
                              style: 'currency',
                              currency: 'PLN',
                              maximumFractionDigits: 0,
                            }).format(service.pricePln)}
                          </option>
                        );
                      })}
                    </select>
                    <span className="booking-form__hint">
                      W widoku konkretnego lekarza wyszarzone usługi mogą nie być przez niego
                      wykonywane albo nie mieścić się w grafiku. Widok wszystkich lekarzy pokazuje
                      dostępność całej kliniki.
                    </span>
                  </label>

                  <label>
                    Lekarz
                    <select
                      required
                      value={selectedBookingDoctor?.id ?? ''}
                      onChange={(event) => setSelectedBookingDoctorId(event.target.value)}
                    >
                      {availableBookingDoctors.map((doctor) => (
                        <option key={doctor.id} value={doctor.id}>
                          {doctor.name} ({doctor.room})
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="booking-form__fields">
                    <label>
                      Imię
                      <input
                        autoComplete="given-name"
                        required
                        value={bookingForm.firstName}
                        onChange={(event) =>
                          setBookingForm({ ...bookingForm, firstName: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      Nazwisko
                      <input
                        autoComplete="family-name"
                        required
                        value={bookingForm.lastName}
                        onChange={(event) =>
                          setBookingForm({ ...bookingForm, lastName: event.target.value })
                        }
                      />
                    </label>
                  </div>

                  <label>
                    E-mail
                    <input
                      type="email"
                      autoComplete="email"
                      required
                      value={bookingForm.email}
                      onChange={(event) =>
                        setBookingForm({ ...bookingForm, email: event.target.value })
                      }
                    />
                  </label>

                  <label>
                    Telefon <span className="booking-form__optional">(opcjonalnie)</span>
                    <input
                      type="tel"
                      autoComplete="tel"
                      value={bookingForm.phone}
                      onChange={(event) =>
                        setBookingForm({ ...bookingForm, phone: event.target.value })
                      }
                    />
                  </label>

                  <label>
                    Notatka dla kliniki <span className="booking-form__optional">(opcjonalnie)</span>
                    <textarea
                      rows={3}
                      value={bookingForm.note}
                      onChange={(event) =>
                        setBookingForm({ ...bookingForm, note: event.target.value })
                      }
                    />
                  </label>
                </>
              )}

              {bookingError && (
                <p className="booking-form__error" role="alert">
                  {bookingError}
                </p>
              )}

              <footer className="booking-form__actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={closeBookingDialog}
                  disabled={isBooking}
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    isBooking ||
                      !bookingServiceOptions.some((option) => option.doctorIds.length > 0) ||
                    !selectedBookingService ||
                    !selectedBookingDoctor
                  }
                >
                  {isBooking ? 'Zapisywanie…' : 'Potwierdź rezerwację'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {isLoading ? (
        <div className="status-box">Ładowanie grafiku z db/appointments.json...</div>
      ) : (
        <main className="calendar-card">
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, classicThemePlugin]}
            locale={plLocale}
            timeZone={CLINIC_TIMEZONE}
            initialView={window.innerWidth < 768 ? 'timeGridDay' : 'timeGridWeek'}
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek,timeGridDay',
            }}
            slotMinTime="08:00:00"
            slotMaxTime="18:30:00"
            slotDuration="00:30:00"
            allDaySlot={false}
            weekends={true}
            businessHours={businessHours}
            events={calendarEvents}
            datesSet={handleDatesSet}
            eventClick={handleEventClick}
            height="auto"
          />
        </main>
      )}
    </div>
  );
}