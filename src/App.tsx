import {
  useState,
  useMemo,
  useEffect,
  useRef,
  type FormEvent,
  type ComponentProps,
} from 'react';
import FullCalendar from '@fullcalendar/react';
import classicThemePlugin from '@fullcalendar/react/themes/classic';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import plLocale from '@fullcalendar/react/locales/pl';
import { Calendar, Users, ShieldCheck, User, RotateCcw } from 'lucide-react';

import AuthScreen from './components/AuthScreen';
import { DOCTORS } from './data/doctors';
import { useDemoAuth, type DemoUser } from './hooks/useDemoAuth';
import { useAppointments } from './hooks/useAppointments';
import {
  buildPatientCalendarEvents,
  isDoctorAvailableForService,
  type CalendarEventItem,
} from './utils/availability';
import { CLINIC_TIMEZONE, toZonedISODateTime } from './utils/time';
import type {
  Appointment,
  AppointmentStatus,
  DentalService,
  Doctor,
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

interface AdminAppointmentForm {
  doctorId: string;
  serviceId: string;
  startLocal: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  patientNote: string;
  adminNote: string;
}

const EMPTY_BOOKING_FORM: BookingFormState = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  note: '',
};

const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  confirmed: 'Potwierdzona',
  urgent: 'Pilna',
  cancelled: 'Anulowana',
};

function toLocalDateTimeInput(value: string): string {
  const date = new Date(value);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function toAdminAppointmentForm(appointment: Appointment): AdminAppointmentForm {
  return {
    doctorId: appointment.doctorId,
    serviceId: appointment.serviceId,
    startLocal: toLocalDateTimeInput(appointment.start),
    firstName: appointment.patient.firstName,
    lastName: appointment.patient.lastName,
    email: appointment.patient.email,
    phone: appointment.patient.phone,
    patientNote: appointment.patientNote ?? '',
    adminNote: appointment.adminNote ?? '',
  };
}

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

interface AuthenticatedAppProps {
  user: DemoUser;
  onLogout: () => void;
}

export default function App() {
  const { user, login, registerPatient, logout } = useDemoAuth();

  if (!user) {
    return <AuthScreen onLogin={login} onRegister={registerPatient} />;
  }

  return <AuthenticatedApp user={user} onLogout={logout} />;
}

function AuthenticatedApp({ user, onLogout }: AuthenticatedAppProps) {
  const {
    appointments,
    isLoading,
    error,
    resetDemoData,
    addAppointment,
    updateAppointment,
    cancelAppointment,
  } = useAppointments();

  const role = user.role;
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  const currentTimeRef = useRef<number | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | 'all'>('all');
  const [visibleRange, setVisibleRange] = useState(getInitialWeekRange);

  const [selectedSlot, setSelectedSlot] = useState<SelectedPatientSlot | null>(null);
  const [selectedAdminAppointment, setSelectedAdminAppointment] = useState<Appointment | null>(null);
  const [adminAppointmentForm, setAdminAppointmentForm] =
    useState<AdminAppointmentForm | null>(null);
  const [isEditingAdminAppointment, setIsEditingAdminAppointment] = useState(false);
  const [isSavingAdminAppointment, setIsSavingAdminAppointment] = useState(false);
  const [adminAppointmentError, setAdminAppointmentError] = useState<string | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedBookingDoctorId, setSelectedBookingDoctorId] = useState('');
  const [bookingForm, setBookingForm] = useState<BookingFormState>(EMPTY_BOOKING_FORM);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingConfirmation, setBookingConfirmation] = useState<Appointment | null>(null);

  useEffect(() => {
    let lastPublishedMinute = -1;
    const updateCurrentTime = () => {
      const now = Date.now();
      currentTimeRef.current = now;
      const minute = Math.floor(now / 60_000);
      if (minute !== lastPublishedMinute) {
        lastPublishedMinute = minute;
        setCurrentTime(now);
      }
    };
    updateCurrentTime();
    const intervalId = window.setInterval(updateCurrentTime, 1_000);
    return () => window.clearInterval(intervalId);
  }, []);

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

  const adminAppointments = useMemo(
    () =>
      appointments
        .filter((appointment) =>
          selectedDoctorId === 'all' || appointment.doctorId === selectedDoctorId
        )
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
    [appointments, selectedDoctorId]
  );

  const patientAppointments = useMemo(
    () =>
      appointments
        .filter((appointment) => appointment.patient.email.toLowerCase() === user.email.toLowerCase())
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
    [appointments, user.email]
  );
  const canPatientModifySelectedAppointment = Boolean(
    selectedAdminAppointment &&
      selectedAdminAppointment.status !== 'cancelled' &&
    currentTime !== null &&
    Date.parse(selectedAdminAppointment.start) > currentTime
  );
  const canEditSelectedAppointment =
    role === 'admin' || canPatientModifySelectedAppointment;
  const canCancelSelectedAppointment =
    selectedAdminAppointment?.status !== 'cancelled' &&
    (role === 'admin' || canPatientModifySelectedAppointment);

  const calendarEvents: CalendarEventItem[] = useMemo(() => {
    if (role === 'patient') {
      return buildPatientCalendarEvents(
        appointments,
        visibleRange.start,
        visibleRange.end,
        selectedDoctorId,
        currentTime ?? Number.MAX_SAFE_INTEGER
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
          color: doctor?.color ?? '#2563eb',
          contrastColor: '#ffffff',
          className: isCancelled ? 'fc-event-cancelled' : undefined,
          extendedProps: {
            appointment: apt,
          },
        };
      });
  }, [role, appointments, visibleRange, selectedDoctorId, currentTime]);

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

  const openAdminAppointment = (appointment: Appointment) => {
    setSelectedSlot(null);
    setSelectedAdminAppointment(appointment);
    setAdminAppointmentForm(toAdminAppointmentForm(appointment));
    setIsEditingAdminAppointment(false);
    setAdminAppointmentError(null);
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
      setBookingForm({
        ...EMPTY_BOOKING_FORM,
        firstName: user.role === 'patient' ? user.firstName : '',
        lastName: user.role === 'patient' ? user.lastName : '',
        email: user.role === 'patient' ? user.email : '',
      });
      setBookingError(null);
      setBookingConfirmation(null);
    } else {
      const { appointment } = arg.event.extendedProps as { appointment?: Appointment };
      if (appointment) {
        openAdminAppointment(appointment);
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

    const now = currentTimeRef.current;
    if (now === null || selectedSlot.start.getTime() <= now) {
      setBookingError('Nie można zarezerwować terminu, który już się rozpoczął.');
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

  const handleAdminAppointmentUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedAdminAppointment || !adminAppointmentForm) return;
    if (
      role === 'patient' &&
      (selectedAdminAppointment.status === 'cancelled' ||
        currentTimeRef.current === null ||
        Date.parse(selectedAdminAppointment.start) <= currentTimeRef.current)
    ) {
      setAdminAppointmentError('Tylko przyszłe, aktywne wizyty można edytować.');
      return;
    }

    const doctor = DOCTORS.find((item) => item.id === adminAppointmentForm.doctorId);
    const service = doctor?.services.find(
      (item) => item.id === adminAppointmentForm.serviceId
    );
    const start = new Date(adminAppointmentForm.startLocal);

    if (!doctor || !service || Number.isNaN(start.getTime())) {
      setAdminAppointmentError('Wybierz prawidłowego lekarza, usługę i termin.');
      return;
    }

    if (
      !adminAppointmentForm.firstName.trim() ||
      !adminAppointmentForm.lastName.trim() ||
      !adminAppointmentForm.email.trim()
    ) {
      setAdminAppointmentError('Imię, nazwisko i e-mail są wymagane.');
      return;
    }

    const originalStart = new Date(selectedAdminAppointment.start);
    const scheduleChanged =
      doctor.id !== selectedAdminAppointment.doctorId ||
      service.id !== selectedAdminAppointment.serviceId ||
      start.getTime() !== originalStart.getTime();

    if (
      scheduleChanged &&
      currentTimeRef.current !== null &&
      start.getTime() < currentTimeRef.current &&
      selectedAdminAppointment.status !== 'cancelled'
    ) {
      setAdminAppointmentError('Nie można przenieść aktywnej wizyty w przeszłość.');
      return;
    }

    if (
      scheduleChanged &&
      selectedAdminAppointment.status !== 'cancelled' &&
      !isDoctorAvailableForService(
        appointments,
        doctor.id,
        start,
        service.durationMinutes,
        selectedAdminAppointment.id
      )
    ) {
      setAdminAppointmentError('Lekarz nie jest dostępny przez cały czas trwania tej usługi.');
      return;
    }

    const updatedAppointment: Appointment = {
      ...selectedAdminAppointment,
      doctorId: doctor.id,
      serviceId: service.id,
      serviceName: service.name,
      start: toZonedISODateTime(start),
      end: toZonedISODateTime(
        new Date(start.getTime() + service.durationMinutes * 60_000)
      ),
      timeZone: CLINIC_TIMEZONE,
      patient: {
        firstName: adminAppointmentForm.firstName.trim(),
        lastName: adminAppointmentForm.lastName.trim(),
        email:
          role === 'patient'
            ? selectedAdminAppointment.patient.email
            : adminAppointmentForm.email.trim(),
        phone: adminAppointmentForm.phone.trim(),
      },
      patientNote: adminAppointmentForm.patientNote.trim() || undefined,
      adminNote:
        role === 'admin'
          ? adminAppointmentForm.adminNote.trim() || undefined
          : selectedAdminAppointment.adminNote,
    };

    setIsSavingAdminAppointment(true);
    setAdminAppointmentError(null);
    try {
      await updateAppointment(updatedAppointment);
      setSelectedAdminAppointment(updatedAppointment);
      setAdminAppointmentForm(toAdminAppointmentForm(updatedAppointment));
      setIsEditingAdminAppointment(false);
    } catch (err) {
      setAdminAppointmentError(
        err instanceof Error ? err.message : 'Nie udało się zapisać zmian.'
      );
    } finally {
      setIsSavingAdminAppointment(false);
    }
  };

  const handleAdminAppointmentCancel = async () => {
    if (!selectedAdminAppointment || selectedAdminAppointment.status === 'cancelled') return;
    if (
      role === 'patient' &&
      (currentTimeRef.current === null ||
        Date.parse(selectedAdminAppointment.start) <= currentTimeRef.current)
    ) {
      return;
    }
    const patientName = `${selectedAdminAppointment.patient.firstName} ${selectedAdminAppointment.patient.lastName}`;
    const confirmation =
      role === 'admin'
        ? `Czy na pewno anulować wizytę pacjenta ${patientName}?`
        : 'Czy na pewno anulować tę wizytę?';
    if (!window.confirm(confirmation)) return;

    setIsSavingAdminAppointment(true);
    setAdminAppointmentError(null);
    try {
      await cancelAppointment(selectedAdminAppointment.id);
      setSelectedAdminAppointment({ ...selectedAdminAppointment, status: 'cancelled' });
    } catch (err) {
      setAdminAppointmentError(
        err instanceof Error ? err.message : 'Nie udało się anulować wizyty.'
      );
    } finally {
      setIsSavingAdminAppointment(false);
    }
  };

  const closeAdminAppointment = () => {
    if (isSavingAdminAppointment) return;
    setSelectedAdminAppointment(null);
    setAdminAppointmentForm(null);
    setIsEditingAdminAppointment(false);
    setAdminAppointmentError(null);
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
          <div className="current-user">
            {role === 'admin' ? <ShieldCheck size={16} /> : <User size={16} />}
            <span>
              {role === 'admin' ? 'Recepcja' : 'Pacjent'}: {user.firstName} {user.lastName}
            </span>
          </div>
          {role === 'admin' && (
            <button type="button" className="btn-secondary" onClick={resetDemoData}>
              <RotateCcw size={15} />
              Resetuj dane demo
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onLogout}>
            Wyloguj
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
                      {role === 'patient' && (
                        <span className="booking-form__hint">
                          Zmiana terminu wymaga dostępności lekarza przez cały czas trwania usługi.
                        </span>
                      )}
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

      {isLoading || (role === 'patient' && currentTime === null) ? (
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

      {role === 'admin' && !isLoading && (
        <section className="appointments-panel" aria-labelledby="appointments-list-title">
          <header className="appointments-panel__header">
            <div>
              <h2 id="appointments-list-title">Rezerwacje</h2>
              <p>{adminAppointments.length} wizyt</p>
            </div>
          </header>

          {adminAppointments.length === 0 ? (
            <p className="appointments-panel__empty">Brak rezerwacji dla wybranego lekarza.</p>
          ) : (
            <div className="appointments-table-wrap">
              <table className="appointments-table">
                <thead>
                  <tr>
                    <th scope="col">Termin</th>
                    <th scope="col">Pacjent</th>
                    <th scope="col">Usługa</th>
                    <th scope="col">Lekarz</th>
                    <th scope="col">Status</th>
                    <th scope="col">Akcje</th>
                  </tr>
                </thead>
                <tbody>
                  {adminAppointments.map((appointment) => {
                    const doctor = DOCTORS.find((item) => item.id === appointment.doctorId);
                    return (
                      <tr
                        key={appointment.id}
                        className={
                          appointment.status === 'cancelled'
                            ? 'appointments-table__row--cancelled'
                            : undefined
                        }
                      >
                        <td>{appointmentDateTime(appointment)}</td>
                        <td>
                          <strong>
                            {appointment.patient.firstName} {appointment.patient.lastName}
                          </strong>
                          <span className="appointments-table__secondary">
                            {appointment.patient.email}
                          </span>
                        </td>
                        <td>{appointment.serviceName}</td>
                        <td>{doctor?.name ?? 'Nieznany lekarz'}</td>
                        <td>
                          <span
                            className={`appointment-status appointment-status--${appointment.status}`}
                          >
                            {APPOINTMENT_STATUS_LABELS[appointment.status]}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary appointments-table__action"
                            onClick={() => openAdminAppointment(appointment)}
                          >
                            Zarządzaj
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {role === 'patient' && !isLoading && (
        <section className="appointments-panel" aria-labelledby="my-appointments-title">
          <header className="appointments-panel__header">
            <div>
              <h2 id="my-appointments-title">Moje wizyty</h2>
              <p>{patientAppointments.length} rezerwacji</p>
            </div>
          </header>

          {patientAppointments.length === 0 ? (
            <p className="appointments-panel__empty">
              Nie masz jeszcze zarezerwowanych wizyt. Wybierz wolny termin w kalendarzu.
            </p>
          ) : (
            <div className="appointments-table-wrap">
              <table className="appointments-table">
                <thead>
                  <tr>
                    <th scope="col">Termin</th>
                    <th scope="col">Usługa</th>
                    <th scope="col">Lekarz</th>
                    <th scope="col">Status</th>
                    <th scope="col">Akcje</th>
                  </tr>
                </thead>
                <tbody>
                  {patientAppointments.map((appointment) => {
                    const doctor = DOCTORS.find((item) => item.id === appointment.doctorId);
                    return (
                      <tr
                        key={appointment.id}
                        className={
                          appointment.status === 'cancelled'
                            ? 'appointments-table__row--cancelled'
                            : undefined
                        }
                      >
                        <td>{appointmentDateTime(appointment)}</td>
                        <td>{appointment.serviceName}</td>
                        <td>{doctor?.name ?? 'Nieznany lekarz'}</td>
                        <td>
                          <span
                            className={`appointment-status appointment-status--${appointment.status}`}
                          >
                            {APPOINTMENT_STATUS_LABELS[appointment.status]}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary appointments-table__action"
                            onClick={() => openAdminAppointment(appointment)}
                          >
                            Szczegóły
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {selectedAdminAppointment && adminAppointmentForm && (
        <div className="booking-modal-backdrop">
          <section
            className="booking-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-appointment-title"
          >
            <header className="booking-modal__header">
              <div>
                <h2 id="admin-appointment-title">
                  {isEditingAdminAppointment
                    ? 'Edytuj rezerwację'
                    : role === 'patient'
                      ? 'Moja wizyta'
                      : 'Szczegóły rezerwacji'}
                </h2>
                <p>{appointmentDateTime(selectedAdminAppointment)}</p>
              </div>
              <button
                type="button"
                className="booking-modal__close"
                aria-label="Zamknij szczegóły rezerwacji"
                onClick={closeAdminAppointment}
                disabled={isSavingAdminAppointment}
              >
                ×
              </button>
            </header>

            {isEditingAdminAppointment ? (
              <form className="booking-form" onSubmit={handleAdminAppointmentUpdate}>
                <label>
                  Lekarz
                  <select
                    required
                    value={adminAppointmentForm.doctorId}
                    onChange={(event) => {
                      const doctorId = event.target.value;
                      const doctor = DOCTORS.find((item) => item.id === doctorId);
                      const hasCurrentService = doctor?.services.some(
                        (service) => service.id === adminAppointmentForm.serviceId
                      );
                      setAdminAppointmentForm({
                        ...adminAppointmentForm,
                        doctorId,
                        serviceId: hasCurrentService
                          ? adminAppointmentForm.serviceId
                          : doctor?.services[0]?.id ?? '',
                      });
                    }}
                  >
                    {DOCTORS.map((doctor) => (
                      <option key={doctor.id} value={doctor.id}>
                        {doctor.name} ({doctor.room})
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Usługa
                  <select
                    required
                    value={adminAppointmentForm.serviceId}
                    onChange={(event) =>
                      setAdminAppointmentForm({
                        ...adminAppointmentForm,
                        serviceId: event.target.value,
                      })
                    }
                  >
                    {DOCTORS.find((doctor) => doctor.id === adminAppointmentForm.doctorId)
                      ?.services.map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.name} · {service.durationMinutes} min
                        </option>
                      ))}
                  </select>
                </label>

                <label>
                  Termin (data i godzina)
                  <input
                    type="datetime-local"
                    required
                    value={adminAppointmentForm.startLocal}
                    onChange={(event) =>
                      setAdminAppointmentForm({
                        ...adminAppointmentForm,
                        startLocal: event.target.value,
                      })
                    }
                  />
                </label>

                <div className="booking-form__fields">
                  <label>
                    Imię
                    <input
                      required
                      value={adminAppointmentForm.firstName}
                      onChange={(event) =>
                        setAdminAppointmentForm({
                          ...adminAppointmentForm,
                          firstName: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Nazwisko
                    <input
                      required
                      value={adminAppointmentForm.lastName}
                      onChange={(event) =>
                        setAdminAppointmentForm({
                          ...adminAppointmentForm,
                          lastName: event.target.value,
                        })
                      }
                    />
                  </label>
                </div>

                <label>
                  E-mail{role === 'patient' ? ' (nie można zmienić)' : ''}
                  <input
                    type="email"
                    required
                    value={adminAppointmentForm.email}
                    readOnly={role === 'patient'}
                    onChange={(event) =>
                      setAdminAppointmentForm({
                        ...adminAppointmentForm,
                        email: event.target.value,
                      })
                    }
                  />
                </label>

                <label>
                  Telefon
                  <input
                    type="tel"
                    value={adminAppointmentForm.phone}
                    onChange={(event) =>
                      setAdminAppointmentForm({
                        ...adminAppointmentForm,
                        phone: event.target.value,
                      })
                    }
                  />
                </label>

                <label>
                  Notatka pacjenta
                  <textarea
                    rows={2}
                    value={adminAppointmentForm.patientNote}
                    onChange={(event) =>
                      setAdminAppointmentForm({
                        ...adminAppointmentForm,
                        patientNote: event.target.value,
                      })
                    }
                  />
                </label>

                {role === 'admin' && (
                  <label>
                    Notatka recepcji
                    <textarea
                      rows={2}
                      value={adminAppointmentForm.adminNote}
                      onChange={(event) =>
                        setAdminAppointmentForm({
                          ...adminAppointmentForm,
                          adminNote: event.target.value,
                        })
                      }
                    />
                  </label>
                )}

                {adminAppointmentError && (
                  <p className="booking-form__error" role="alert">
                    {adminAppointmentError}
                  </p>
                )}

                <footer className="booking-form__actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setAdminAppointmentForm(toAdminAppointmentForm(selectedAdminAppointment));
                      setIsEditingAdminAppointment(false);
                      setAdminAppointmentError(null);
                    }}
                    disabled={isSavingAdminAppointment}
                  >
                    Wróć
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={isSavingAdminAppointment}
                  >
                    {isSavingAdminAppointment ? 'Zapisywanie…' : 'Zapisz zmiany'}
                  </button>
                </footer>
              </form>
            ) : (
              <div className="booking-form">
                <dl className="appointment-details">
                  <div>
                    <dt>Pacjent</dt>
                    <dd>
                      {selectedAdminAppointment.patient.firstName}{' '}
                      {selectedAdminAppointment.patient.lastName}
                    </dd>
                  </div>
                  <div>
                    <dt>E-mail</dt>
                    <dd>{selectedAdminAppointment.patient.email}</dd>
                  </div>
                  <div>
                    <dt>Telefon</dt>
                    <dd>{selectedAdminAppointment.patient.phone || '—'}</dd>
                  </div>
                  <div>
                    <dt>Usługa</dt>
                    <dd>{selectedAdminAppointment.serviceName}</dd>
                  </div>
                  <div>
                    <dt>Lekarz</dt>
                    <dd>
                      {DOCTORS.find((doctor) => doctor.id === selectedAdminAppointment.doctorId)
                        ?.name ?? 'Nieznany lekarz'}
                    </dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <span
                        className={`appointment-status appointment-status--${selectedAdminAppointment.status}`}
                      >
                        {APPOINTMENT_STATUS_LABELS[selectedAdminAppointment.status]}
                      </span>
                    </dd>
                  </div>
                  {selectedAdminAppointment.patientNote && (
                    <div>
                      <dt>Notatka pacjenta</dt>
                      <dd>{selectedAdminAppointment.patientNote}</dd>
                    </div>
                  )}
                  {role === 'admin' && selectedAdminAppointment.adminNote && (
                    <div>
                      <dt>Notatka recepcji</dt>
                      <dd>{selectedAdminAppointment.adminNote}</dd>
                    </div>
                  )}
                </dl>

                {adminAppointmentError && (
                  <p className="booking-form__error" role="alert">
                    {adminAppointmentError}
                  </p>
                )}

                <footer className="booking-form__actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={closeAdminAppointment}
                    disabled={isSavingAdminAppointment}
                  >
                    Zamknij
                  </button>
                  {canEditSelectedAppointment && (
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        setAdminAppointmentForm(toAdminAppointmentForm(selectedAdminAppointment));
                        setIsEditingAdminAppointment(true);
                        setAdminAppointmentError(null);
                      }}
                    >
                      Edytuj
                    </button>
                  )}
                  {canCancelSelectedAppointment && (
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={handleAdminAppointmentCancel}
                      disabled={isSavingAdminAppointment}
                    >
                      {isSavingAdminAppointment ? 'Zapisywanie…' : 'Anuluj rezerwację'}
                    </button>
                  )}
                </footer>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}