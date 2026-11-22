import { useState, useMemo, type ComponentProps } from 'react';
import FullCalendar from '@fullcalendar/react';
import classicThemePlugin from '@fullcalendar/react/themes/classic';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import plLocale from '@fullcalendar/react/locales/pl';
import { Calendar, Users, ShieldCheck, User, RotateCcw } from 'lucide-react';

import { DOCTORS } from './data/doctors';
import { useAppointments } from './hooks/useAppointments';
import { buildPatientCalendarEvents, type CalendarEventItem } from './utils/availability';
import { CLINIC_TIMEZONE } from './utils/time';
import type { Appointment, Doctor, UserRole } from './types/calendar';

type FullCalendarProps = ComponentProps<typeof FullCalendar>;
type DatesSetArg = Parameters<NonNullable<FullCalendarProps['datesSet']>>[0];
type EventClickArg = Parameters<NonNullable<FullCalendarProps['eventClick']>>[0];

interface SelectedPatientSlot {
  start: Date;
  end: Date;
  availableDoctors: Doctor[];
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
  const { appointments, isLoading, error, resetDemoData } = useAppointments();

  const [role, setRole] = useState<UserRole>('patient');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | 'all'>('all');
  const [visibleRange, setVisibleRange] = useState(getInitialWeekRange);

  const [selectedSlot, setSelectedSlot] = useState<SelectedPatientSlot | null>(null);
  const [selectedAdminAppointment, setSelectedAdminAppointment] = useState<Appointment | null>(null);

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
          backgroundColor: isCancelled ? '#94a3b8' : isUrgent ? '#ea580c' : doctor?.color ?? '#2563eb',
          borderColor: isCancelled ? '#64748b' : isUrgent ? '#c2410c' : doctor?.color ?? '#1d4ed8',
          textColor: '#ffffff',
          classNames: isCancelled ? ['fc-event-cancelled'] : [],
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
      setSelectedSlot({
        start: arg.event.start,
        end: arg.event.end,
        availableDoctors,
      });
    } else {
      const { appointment } = arg.event.extendedProps as { appointment?: Appointment };
      if (appointment) {
        setSelectedSlot(null);
        setSelectedAdminAppointment(appointment);
      }
    }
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

      {selectedSlot && (
        <div className="selection-banner">
          <span>
            Wybrano wolny termin:{' '}
            <strong>
              {selectedSlot.start.toLocaleDateString('pl-PL')}{' '}
              {selectedSlot.start.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}
            </strong>{' '}
            — dostępni lekarze w tym slocie:{' '}
            <strong>{selectedSlot.availableDoctors.map((d) => d.name).join(', ')}</strong>
          </span>
          <button type="button" onClick={() => setSelectedSlot(null)}>
            Zamknij
          </button>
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

      {error && <div className="status-box status-box--error">Błąd bazy danych: {error}</div>}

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
            hiddenDays={[0]}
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