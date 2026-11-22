import { useState } from 'react';
import type { UserRole } from '../types/calendar';

export interface DemoUser {
  id: string;
  role: UserRole;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface DemoAccount extends DemoUser {
  password: string;
}

const ACCOUNTS_KEY = 'dentist-calendar-demo-accounts';
const SESSION_KEY = 'dentist-calendar-demo-session';

const ADMIN_ACCOUNT: DemoAccount = {
  id: 'demo-admin',
  role: 'admin',
  username: 'admin',
  firstName: 'Recepcja',
  lastName: 'Administrator',
  email: 'admin@klinika.local',
  password: 'admin123',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isDemoAccount(value: unknown): value is DemoAccount {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.role === 'patient' &&
    typeof value.username === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    typeof value.email === 'string' &&
    typeof value.password === 'string'
  );
}

function isDemoUser(value: unknown): value is DemoUser {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    (value.role === 'patient' || value.role === 'admin') &&
    typeof value.username === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    typeof value.email === 'string'
  );
}

function readAccounts(): DemoAccount[] {
  const saved = localStorage.getItem(ACCOUNTS_KEY);
  if (!saved) return [];

  const parsed: unknown = JSON.parse(saved);
  if (!Array.isArray(parsed) || !parsed.every(isDemoAccount)) {
    throw new Error('Nie można odczytać lokalnych kont demonstracyjnych.');
  }
  return parsed;
}

function readSession(): DemoUser | null {
  const saved = localStorage.getItem(SESSION_KEY);
  if (!saved) return null;

  const parsed: unknown = JSON.parse(saved);
  if (!isDemoUser(parsed)) {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  return parsed;
}

export function useDemoAuth() {
  const [patientAccounts, setPatientAccounts] = useState(readAccounts);
  const [user, setUser] = useState<DemoUser | null>(readSession);

  const login = (identifier: string, password: string, role: UserRole) => {
    const normalizedIdentifier = identifier.trim().toLowerCase();
    const account =
      role === 'admin'
        ? ADMIN_ACCOUNT.username === normalizedIdentifier
          ? ADMIN_ACCOUNT
          : undefined
        : patientAccounts.find((item) => item.email.toLowerCase() === normalizedIdentifier);

    if (!account || account.password !== password) {
      throw new Error('Nieprawidłowy login lub hasło.');
    }

    const nextUser: DemoUser = {
      id: account.id,
      role: account.role,
      username: account.username,
      firstName: account.firstName,
      lastName: account.lastName,
      email: account.email,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const registerPatient = (details: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => {
    const firstName = details.firstName.trim();
    const lastName = details.lastName.trim();
    const email = details.email.trim().toLowerCase();
    if (!firstName || !lastName || !email || details.password.length < 8) {
      throw new Error('Uzupełnij dane. Hasło musi mieć co najmniej 8 znaków.');
    }
    if (patientAccounts.some((account) => account.email.toLowerCase() === email)) {
      throw new Error('Konto z tym adresem e-mail już istnieje.');
    }

    const account: DemoAccount = {
      id: crypto.randomUUID(),
      role: 'patient',
      username: email,
      firstName,
      lastName,
      email,
      password: details.password,
    };
    const nextAccounts = [...patientAccounts, account];
    const nextUser: DemoUser = {
      id: account.id,
      role: account.role,
      username: account.username,
      firstName: account.firstName,
      lastName: account.lastName,
      email: account.email,
    };

    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(nextAccounts));
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
    setPatientAccounts(nextAccounts);
    setUser(nextUser);
  };

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
  };

  return { user, login, registerPatient, logout };
}
