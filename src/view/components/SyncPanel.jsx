import { useCallback, useEffect, useRef, useState } from 'react';

import {
  GOOGLE_CLIENT_ID,
  deleteFamilyData,
  getFamily,
  getSession,
  inviteAdult,
  removeAdult,
  signIn,
  signOut,
  syncAvailable,
} from '../../controllers/syncController.js';

const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client';

/** Google's sign-in script, loaded only when an adult opens this section. */
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GOOGLE_SCRIPT;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error('offline'));
    };
    document.head.appendChild(script);
  });
}

/**
 * The family account, inside the adult panel.
 *
 * Each adult signs in with Google. Adults in one family see the same children,
 * ratings, favourites, corrections and stories on any device.
 *
 * Renders nothing when sync is not configured, so a build with no Worker behind
 * it shows no dead controls.
 */
export default function SyncPanel({ lang, session, onSessionChange }) {
  const [family, setFamily] = useState(null);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  const button = useRef(null);
  const t = LABELS[lang] ?? LABELS.es;
  const message = useCallback((error) => t.errors[error.message] ?? t.errors.other, [t]);

  const signedIn = Boolean(session);

  useEffect(() => {
    if (!syncAvailable() || signedIn) return undefined;
    let current = true;
    loadGoogle()
      .then(() => {
        if (!current || !button.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: ({ credential }) => {
            setStatus(t.working);
            signIn(credential)
              .then(() => {
                setStatus('');
                onSessionChange();
              })
              .catch((error) => setStatus(message(error)));
          },
        });
        window.google.accounts.id.renderButton(button.current, { theme: 'outline', size: 'large', locale: lang });
      })
      .catch((error) => current && setStatus(message(error)));
    return () => {
      current = false;
    };
  }, [signedIn, lang, t, message, onSessionChange]);

  useEffect(() => {
    if (!signedIn) {
      setFamily(null);
      return undefined;
    }
    let current = true;
    getFamily()
      .then((result) => current && setFamily(result))
      .catch((error) => {
        if (!current) return;
        setStatus(message(error));
        if (!getSession()) onSessionChange();
      });
    return () => {
      current = false;
    };
  }, [signedIn, message, onSessionChange]);

  if (!syncAvailable()) return null;

  /** Run a family change and show the family as it is afterwards. */
  function change(action) {
    setStatus(t.working);
    action
      .then((result) => {
        if (result?.members) setFamily(result);
        setStatus('');
      })
      .catch((error) => setStatus(message(error)))
      .finally(() => {
        if (!getSession()) onSessionChange();
      });
  }

  /** Sign out, then reload so no wiped data lingers in memory or gets saved back. */
  function signOutAndReset() {
    setStatus(t.working);
    signOut()
      .then(() => window.location.reload())
      .catch((error) => setStatus(message(error)));
  }

  function submit(event) {
    event.preventDefault();
    change(inviteAdult(email));
    setEmail('');
  }

  return (
    <fieldset className="adult-panel__group">
      <legend>{t.title}</legend>
      <p className="adult-panel__help">{t.help}</p>

      {!signedIn ? (
        <div ref={button} className="adult-panel__google" />
      ) : (
        <>
          <p className="adult-panel__help">{`${t.signedInAs} ${session.email}`}</p>

          {family ? (
            <ul className="adult-panel__corrections">
              {[
                ...family.members.map((m) => ({ email: m.email, note: m.name })),
                ...family.invites.map((invited) => ({ email: invited, note: t.pending })),
              ].map((adult) => (
                <li key={adult.email} className="adult-panel__correction adult-panel__correction--plain">
                  <span className="adult-panel__correction-word">{adult.email}</span>
                  <span className="adult-panel__correction-kind">{adult.note}</span>
                  {family.admin && adult.email !== session.email ? (
                    <button
                      type="button"
                      onClick={() => change(removeAdult(adult.email))}
                      aria-label={`${t.remove}: ${adult.email}`}
                    >
                      {t.remove}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}

          {family?.admin ? (
            <form onSubmit={submit}>
              <label className="adult-panel__slider-label" htmlFor="invite-email">
                {t.inviteLabel}
              </label>
              <input
                id="invite-email"
                type="email"
                className="adult-panel__text"
                autoComplete="off"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <button type="submit" disabled={!email.trim()}>
                {t.invite}
              </button>
            </form>
          ) : null}

          <div className="adult-panel__row">
            <button type="button" onClick={() => signOutAndReset()}>
              {t.signOut}
            </button>
            {family?.admin ? (
              <button type="button" onClick={() => window.confirm(t.confirmDelete) && change(deleteFamilyData())}>
                {t.deleteData}
              </button>
            ) : null}
          </div>
        </>
      )}

      <p className="adult-panel__help" aria-live="polite">
        {status}
      </p>
    </fieldset>
  );
}

const LABELS = {
  es: {
    title: 'Cuenta familiar',
    help: 'Inicia sesión para tener los niños, las valoraciones, los favoritos, las correcciones y los cuentos en cualquier dispositivo. Sin sesión todo funciona igual, solo en este.',
    signedInAs: 'Sesión iniciada:',
    pending: 'Invitación pendiente',
    inviteLabel: 'Invitar a otro adulto (su correo de Google)',
    invite: 'Invitar',
    remove: 'Quitar',
    signOut: 'Cerrar sesión',
    deleteData: 'Borrar los datos de la familia',
    confirmDelete:
      'Se borran los datos guardados en el servidor para toda la familia. Lo que hay en cada dispositivo se conserva. ¿Seguir?',
    working: 'Un momento...',
    errors: {
      not_invited: 'Ese correo no está invitado.',
      offline: 'No hay conexión. Todo sigue funcionando en este dispositivo.',
      signed_out: 'La sesión ha caducado. Vuelve a entrar.',
      bad_email: 'Ese correo no parece correcto.',
      sign_in_not_configured: 'El servidor todavía no está configurado.',
      other: 'No se pudo. Todo sigue funcionando en este dispositivo.',
    },
  },
  en: {
    title: 'Family account',
    help: 'Sign in to have the children, ratings, favourites, corrections and stories on any device. Signed out, everything works the same, on this one only.',
    signedInAs: 'Signed in:',
    pending: 'Invitation pending',
    inviteLabel: 'Invite another adult (their Google address)',
    invite: 'Invite',
    remove: 'Remove',
    signOut: 'Sign out',
    deleteData: "Delete the family's data",
    confirmDelete:
      'This deletes what is stored on the server for the whole family. Each device keeps its own copy. Continue?',
    working: 'One moment...',
    errors: {
      not_invited: 'That address has not been invited.',
      offline: 'No connection. Everything still works on this device.',
      signed_out: 'The session has expired. Sign in again.',
      bad_email: 'That does not look like an email address.',
      sign_in_not_configured: 'The server is not set up yet.',
      other: 'That did not work. Everything still works on this device.',
    },
  },
};
