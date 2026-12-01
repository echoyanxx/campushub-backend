import { useState } from 'react';
import type { ChangeEvent, ReactElement, SubmitEvent } from 'react';
import type { Reservation, Resource } from '../../shared/api';
import { BookingForm } from './components/BookingForm';
import { ResourceList } from './components/ResourceList';
import { UserReservations } from './components/UserReservations';
import { useResources } from './hooks/useResources';
import shared from './components/Reservation.module.css';
import styles from './App.module.css';

export const App = (): ReactElement => {
  const [resourceRefreshKey, setResourceRefreshKey] = useState<number>(0);
  const [bookingRefreshKey, setBookingRefreshKey] = useState<number>(0);
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  const [tokenDraft, setTokenDraft] = useState<string>('');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [sessionVersion, setSessionVersion] = useState<number>(0);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const { resources, loading, error } = useResources(undefined, resourceRefreshKey);
  const selectedResource =
    resources.find((resource: Resource): boolean => resource.id === selectedResourceId) ?? null;

  const useToken = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const value = tokenDraft.trim();
    if (!value) {
      setTokenError('Enter your reservation access token.');
      return;
    }
    setTokenError(null);
    setTokenDraft('');
    setAccessToken(value);
    setSessionVersion((value: number): number => value + 1);
  };

  const clearToken = (): void => {
    setAccessToken(null);
    setTokenDraft('');
    setTokenError(null);
    setSessionVersion((value: number): number => value + 1);
  };

  const handleBooked = (_reservation: Reservation): void => {
    setBookingRefreshKey((value: number): number => value + 1);
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <a className={styles.brand} href="/" aria-label="CampusHub home">
          <span className={styles.mark} aria-hidden="true">
            C
          </span>
          CampusHub
        </a>
        <span className={styles.headerLabel}>Your campus, connected</span>
      </header>
      <main className={styles.main}>
        <p className={styles.eyebrow}>Campus resources</p>
        <h1>Make room for your next idea.</h1>
        <p className={styles.intro}>
          Find spaces and tools for studying, creating, and working together.
        </p>
        <section className={shared.panel} aria-labelledby="student-title">
          <h2 id="student-title">Reservation access</h2>
          <p className={shared.hint}>Enter the access token issued for your CampusHub account.</p>
          <form className={styles.studentForm} onSubmit={useToken} noValidate>
            <label htmlFor="access-token">Access token</label>
            <input
              id="access-token"
              type="password"
              value={tokenDraft}
              maxLength={4096}
              required
              spellCheck={false}
              autoComplete="off"
              aria-invalid={Boolean(tokenError)}
              aria-describedby={tokenError ? 'token-error' : undefined}
              onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                setTokenDraft(event.target.value);
                setTokenError(null);
              }}
            />
            <button type="submit">Use access token</button>
          </form>
          {tokenError && (
            <p id="token-error" className={shared.error} role="alert">
              {tokenError}
            </p>
          )}
          {accessToken && (
            <button type="button" onClick={clearToken}>
              Clear access token
            </button>
          )}
        </section>
        <div className={styles.workspace}>
          <ResourceList
            resources={resources}
            loading={loading}
            error={error}
            selectedResourceId={selectedResourceId}
            onRefresh={(): void => setResourceRefreshKey((value: number): number => value + 1)}
            onSelectResource={(resource: Resource): void => setSelectedResourceId(resource.id)}
          />
          <BookingForm
            key={sessionVersion}
            resource={selectedResource}
            accessToken={accessToken}
            onBooked={handleBooked}
          />
        </div>
        <UserReservations
          key={sessionVersion}
          accessToken={accessToken}
          resources={resources}
          refreshKey={bookingRefreshKey}
        />
      </main>
      <footer className={styles.footer}>CampusHub · Built for campus life</footer>
    </div>
  );
};
