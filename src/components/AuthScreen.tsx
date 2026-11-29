import { useState, type FormEvent } from 'react';
import { ShieldCheck, ToothbrushSparkles, User } from 'lucide-react';
import type { UserRole } from '../types/calendar';

interface AuthScreenProps {
  onLogin: (identifier: string, password: string, role: UserRole) => void;
  onRegister: (details: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => void;
}

export default function AuthScreen({ onLogin, onRegister }: AuthScreenProps) {
  const [role, setRole] = useState<UserRole>('patient');
  const [isRegistering, setIsRegistering] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      if (isRegistering) {
        onRegister({ firstName, lastName, email: identifier, password });
      } else {
        onLogin(identifier, password, role);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zalogować.');
    }
  };

  const changeRole = (nextRole: UserRole) => {
    setRole(nextRole);
    setIsRegistering(false);
    setIdentifier('');
    setPassword('');
    setError(null);
  };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-card__brand">
          <div className="clinic-brand-mark" aria-hidden="true">
            <ToothbrushSparkles size={25} />
          </div>
          <div>
            <h1 id="auth-title">DentCare</h1>
            <p>Klinika Stomatologiczna</p>
          </div>
        </div>

        <div className="auth-role-switch" role="group" aria-label="Rodzaj konta">
          <button
            type="button"
            className={role === 'patient' ? 'active' : ''}
            onClick={() => changeRole('patient')}
          >
            <User size={16} />
            Pacjent
          </button>
          <button
            type="button"
            className={role === 'admin' ? 'active' : ''}
            onClick={() => changeRole('admin')}
          >
            <ShieldCheck size={16} />
            Recepcja
          </button>
        </div>

        <h2>{isRegistering ? 'Utwórz konto pacjenta' : 'Zaloguj się'}</h2>
        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegistering && (
            <div className="booking-form__fields">
              <label>
                Imię
                <input
                  autoComplete="given-name"
                  required
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                />
              </label>
              <label>
                Nazwisko
                <input
                  autoComplete="family-name"
                  required
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                />
              </label>
            </div>
          )}

          <label>
            {role === 'admin' ? 'Login' : 'E-mail'}
            <input
              type={role === 'admin' ? 'text' : 'email'}
              autoComplete={isRegistering ? 'email' : 'username'}
              required
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder={role === 'admin' ? 'admin' : 'jan@example.com'}
            />
          </label>

          <label>
            Hasło
            <input
              type="password"
              autoComplete={isRegistering ? 'new-password' : 'current-password'}
              minLength={isRegistering ? 8 : undefined}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>

          {role === 'admin' && !isRegistering && (
            <p className="auth-form__hint">
              Konto demonstracyjne: <strong>admin</strong> / <strong>admin123</strong>
            </p>
          )}

          {error && (
            <p className="booking-form__error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn-primary auth-form__submit">
            {isRegistering ? 'Utwórz konto' : 'Zaloguj się'}
          </button>
        </form>

        {role === 'patient' && (
          <button
            type="button"
            className="auth-card__toggle"
            onClick={() => {
              setIsRegistering(!isRegistering);
              setError(null);
            }}
          >
            {isRegistering ? 'Mam już konto — zaloguj się' : 'Nie masz konta? Zarejestruj się'}
          </button>
        )}

        <p className="auth-card__demo-note">
          Logowanie demonstracyjne działa tylko w tej przeglądarce i nie zabezpiecza danych
          produkcyjnych.
        </p>
      </section>
    </main>
  );
}
