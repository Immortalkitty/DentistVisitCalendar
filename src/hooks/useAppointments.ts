import { useState, useEffect, useCallback } from 'react';
import type { Appointment } from '../types/calendar';
import { INITIAL_APPOINTMENTS } from '../data/initialAppointments';
import { isZonedISODateTime } from '../utils/time';

const API_URL = '/api/appointments';

async function saveAppointmentsToFile(appointments: Appointment[]): Promise<void> {
  const response = await fetch(API_URL, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(appointments),
  });

  if (!response.ok) {
    throw new Error(`Failed to save appointments (${response.status})`);
  }
}

export function useAppointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadFromDb() {
      try {
        setIsLoading(true);
        const response = await fetch(API_URL);
        if (!response.ok) {
          throw new Error(`Failed to load database (${response.status})`);
        }

        const rawData: unknown = await response.json();
        const validAppointments = Array.isArray(rawData)
          ? rawData.filter(
              (item): item is Appointment =>
                typeof item?.id === 'string' &&
                typeof item?.doctorId === 'string' &&
                isZonedISODateTime(item?.start) &&
                isZonedISODateTime(item?.end)
            )
          : [];

        if (validAppointments.length === 0) {
          // First run: populate db/appointments.json with current-week demo appointments
          await saveAppointmentsToFile(INITIAL_APPOINTMENTS);
          if (isMounted) setAppointments(INITIAL_APPOINTMENTS);
        } else if (isMounted) {
          setAppointments(validAppointments);
        }
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Database read error');
          // Fallback to in-memory seed data if needed
          setAppointments(INITIAL_APPOINTMENTS);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadFromDb();
    return () => {
      isMounted = false;
    };
  }, []);

  const persistUpdate = useCallback((updater: (prev: Appointment[]) => Appointment[]) => {
    setAppointments((prev) => {
      const next = updater(prev);
      saveAppointmentsToFile(next).catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to write to db/appointments.json');
      });
      return next;
    });
  }, []);

  const addAppointment = useCallback(
    async (newApt: Appointment) => {
      const next = [...appointments, newApt];
      setError(null);
      try {
        await saveAppointmentsToFile(next);
        setAppointments(next);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to save appointment';
        setError(message);
        throw new Error(message, { cause: err });
      }
    },
    [appointments]
  );

  const updateAppointment = useCallback(
    (updated: Appointment) => {
      persistUpdate((prev) => prev.map((apt) => (apt.id === updated.id ? updated : apt)));
    },
    [persistUpdate]
  );

  const cancelAppointment = useCallback(
    (id: string) => {
      persistUpdate((prev) =>
        prev.map((apt) => (apt.id === id ? { ...apt, status: 'cancelled' } : apt))
      );
    },
    [persistUpdate]
  );

  const resetDemoData = useCallback(async () => {
    setError(null);
    await saveAppointmentsToFile(INITIAL_APPOINTMENTS);
    setAppointments(INITIAL_APPOINTMENTS);
  }, []);

  return {
    appointments,
    isLoading,
    error,
    addAppointment,
    updateAppointment,
    cancelAppointment,
    resetDemoData,
  };
}