/**
 * How the speech layer gets permission to use Deepgram.
 *
 * The API key lives in the Worker, which hands anyone using the app a
 * short-lived token. main.jsx plugs that in here, so nothing under src/speech
 * knows about the Worker. With no token there is no microphone and no new
 * recordings, while typing, pictograms and the browser voice carry on.
 */

interface VoiceAccess {
  available: () => boolean;
  token: () => Promise<string>;
}

let access: VoiceAccess = { available: () => false, token: async () => '' };

export function setVoiceAccess(next: VoiceAccess): void {
  access = next;
}

export const hasVoiceAccess = (): boolean => access.available();

/** A token, or '' when there is none to be had. Never throws. */
export const voiceToken = (): Promise<string> => access.token().catch(() => '');
