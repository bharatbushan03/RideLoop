import { ApiError } from '@/lib/api';
import type { TranslatorAudio } from '@/services/translator-audio';
import type { TranslatedAudio, TranslationMessage, TranslationTurn, TranslatorSession, TranslatorStart } from '@/types/translator';

export type TranslatorState = {
  phase: 'idle' | 'connecting' | 'listening' | 'processing' | 'muted' | 'stopped';
  permission: 'not_requested' | 'granted' | 'denied' | 'unavailable';
  message: string;
  connected: boolean;
};

type Dependencies = {
  audio: TranslatorAudio;
  start(input: TranslatorStart, signal: AbortSignal): Promise<TranslatorSession>;
  heartbeat(id: string, signal: AbortSignal): Promise<TranslatorSession>;
  end(id: string): Promise<void>;
  turn(id: string, input: TranslationTurn, signal: AbortSignal): Promise<TranslationMessage>;
  connect(session: TranslatorSession, onMessage: (message: TranslationMessage) => void, onDisconnect: () => void, signal: AbortSignal): Promise<() => void>;
  onState(state: TranslatorState): void;
  onMessage(message: TranslationMessage): void;
  onClear(): void;
};

const initialState: TranslatorState = { phase: 'idle', permission: 'not_requested', message: 'Ready to verify this ride.', connected: false };

/** One foreground session owns all capture/playback/network resources. No storage. */
export class TranslatorSessionController {
  state = initialState;
  private generation = 0;
  private micGeneration = 0;
  private session: TranslatorSession | null = null;
  private controller: AbortController | null = null;
  private disconnect: (() => void) | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private heartbeatPending = false;
  private muted = true;
  private running = false;
  private busy = false;
  private withAudio = false;

  constructor(private readonly deps: Dependencies) {}

  private update(patch: Partial<TranslatorState>) {
    this.state = { ...this.state, ...patch };
    this.deps.onState(this.state);
  }
  private errorMessage(error: unknown) {
    return error instanceof ApiError && error.status > 0 ? error.message :
      'The translator connection or audio was interrupted. Check permission and connection, then retry.';
  }

  stop(message = 'Translation stopped. Microphone and audio released.') {
    this.generation += 1;
    this.micGeneration += 1;
    this.muted = true;
    this.controller?.abort();
    this.controller = null;
    this.disconnect?.();
    this.disconnect = null;
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
    this.deps.audio.stop();
    const session = this.session;
    this.session = null;
    this.running = false;
    this.busy = false;
    this.heartbeatPending = false;
    if (session) this.deps.end(session.id).catch(() => undefined);
    this.deps.onClear();
    this.update({ phase: 'stopped', message, connected: false });
  }

  async start(input: TranslatorStart, microphone: boolean, withAudio: boolean) {
    this.stop();
    const generation = this.generation;
    const controller = new AbortController();
    this.controller = controller;
    this.withAudio = withAudio;
    this.update({ phase: 'connecting', message: 'Verifying pickup and connecting…', permission: 'not_requested' });
    const timer = setTimeout(() => { if (generation === this.generation) this.stop('Translator setup timed out. Please retry.'); }, 30_000);
    try {
      const session = await this.deps.start(input, controller.signal);
      if (generation !== this.generation) { await this.deps.end(session.id); return; }
      this.session = session;
      const disconnect = await this.deps.connect(session, (message) => {
        if (generation === this.generation && message.requestId === session.requestId) this.deps.onMessage(message);
      }, () => this.stop('Live connection lost. Translation stopped; reopen it to reconnect.'), controller.signal);
      if (generation !== this.generation) { disconnect(); return; }
      this.disconnect = disconnect;
      let permitted = false;
      if (microphone) {
        if (!this.deps.audio.available) this.update({ permission: 'unavailable' });
        else {
          permitted = await this.deps.audio.requestPermission();
          if (generation !== this.generation) return;
          this.update({ permission: permitted ? 'granted' : 'denied' });
        }
      }
      // Permission dialogs can take time. Reauthorize again before the first capture.
      await this.deps.heartbeat(session.id, controller.signal);
      if (generation !== this.generation) return;
      this.muted = !permitted;
      this.update({ connected: true, phase: permitted ? 'listening' : 'muted', message: permitted
        ? 'Listening in short turns. Pause while each phrase is processed.'
        : microphone ? 'Microphone unavailable or denied. You can use typed phrases.' : 'Text mode. Microphone is off.' });
      this.heartbeatTimer = setInterval(() => {
        if (this.heartbeatPending || generation !== this.generation) return;
        this.heartbeatPending = true;
        const timeout = setTimeout(() => { if (generation === this.generation) this.stop('Ride eligibility could not be refreshed. Translation stopped.'); }, 8000);
        this.deps.heartbeat(session.id, controller.signal)
          .catch((error: unknown) => { if (generation === this.generation) this.stop(this.errorMessage(error)); })
          .finally(() => { clearTimeout(timeout); if (generation === this.generation) this.heartbeatPending = false; });
      }, 10_000);
      this.captureLoop().catch(() => undefined);
    } catch (error) {
      if (generation === this.generation) this.stop(this.errorMessage(error));
    } finally { clearTimeout(timer); }
  }

  mute() {
    this.muted = true;
    this.micGeneration += 1;
    this.deps.audio.stop();
    if (this.session) this.update({ phase: 'muted', message: 'Microphone muted. You can still read incoming translations.' });
  }

  async unmute() {
    const session = this.session;
    const controller = this.controller;
    const generation = this.generation;
    if (!session || !controller || !this.state.connected || !this.deps.audio.available) return;
    try {
      await this.deps.heartbeat(session.id, controller.signal);
      const permitted = await this.deps.audio.requestPermission();
      if (generation !== this.generation) return;
      this.update({ permission: permitted ? 'granted' : 'denied' });
      if (!permitted) { this.mute(); return; }
      this.muted = false;
      this.captureLoop().catch(() => undefined);
    } catch (error) { if (generation === this.generation) this.stop(this.errorMessage(error)); }
  }

  private async captureLoop() {
    if (this.running || this.muted || !this.session || !this.state.connected) return;
    const generation = this.generation;
    this.running = true;
    try {
      while (!this.muted && generation === this.generation && this.session) {
        if (this.busy) break;
        const micGeneration = this.micGeneration;
        this.update({ phase: 'listening', message: 'Listening… speak a short phrase.' });
        let audio = await this.deps.audio.capture();
        if (generation !== this.generation || this.muted || micGeneration !== this.micGeneration) { audio = null; break; }
        if (!audio) { this.mute(); break; }
        try { await this.send({ audio, withAudio: this.withAudio }); }
        finally { audio = null; }
      }
    } catch (error) { if (generation === this.generation) this.stop(this.errorMessage(error)); }
    finally {
      if (generation === this.generation) {
        this.running = false;
        if (!this.muted && this.session && !this.busy) this.captureLoop().catch(() => undefined);
      }
    }
  }

  async sendText(text: string) {
    if (!text.trim() || text.length > 1000 || this.busy) return;
    this.mute();
    await this.send({ text: text.trim(), withAudio: this.withAudio });
  }

  private async send(input: TranslationTurn) {
    const session = this.session;
    const controller = this.controller;
    const generation = this.generation;
    if (!session || !controller || !this.state.connected || this.busy) return;
    this.busy = true;
    this.update({ phase: 'processing', message: 'Processing your phrase…' });
    const timer = setTimeout(() => { if (generation === this.generation) this.stop('Translation timed out. Please retry.'); }, 35_000);
    try {
      const result = await this.deps.turn(session.id, input, controller.signal);
      if (generation !== this.generation) return;
      this.deps.onMessage(result);
      this.update({ phase: this.muted ? 'muted' : 'listening', message: 'Phrase translated.' });
    } catch (error) { if (generation === this.generation) this.stop(this.errorMessage(error)); }
    finally {
      clearTimeout(timer);
      input.audio = undefined;
      if (generation === this.generation) {
        this.busy = false;
        if (!this.running && !this.muted) this.captureLoop().catch(() => undefined);
      }
    }
  }

  async play(audio: TranslatedAudio) {
    if (!this.session || !this.state.connected) return;
    const generation = this.generation;
    this.mute(); // Do not transcribe synthesized speech back into the conversation.
    try { await this.deps.audio.play(audio); }
    catch {
      if (generation === this.generation) {
        this.deps.audio.stop();
        this.update({ message: 'Audio playback failed. The translated text is still available.' });
      }
    }
  }
}
