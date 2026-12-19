import { captureName } from "../core/capture-file";
import { loudness, saidNothing, wav } from "../core/voice";
import { Recorder } from "./recorder";
import { Speech } from "./speech";
import { hasHelper, hasModel, voiceFolder } from "./speech-model";
import { remote, type CaptureBox } from "./windows";
import { clearTimeout, setInterval, setTimeout, type Timer } from "./timers";

/** Quick presses lasted up to 304 ms when this was measured, and real holds mostly more. */
const HOLD_MS = 350;
const KEYS_EVERY_MS = 400;
/** The end of the last word is often still being said when the key comes up. */
const TAIL_MS = 120;
/** Quieter than this throughout means nobody spoke. */
const SILENCE = 0.1;

export interface VoiceEvents {
  /** This is a hold, so it is about talking and nothing else. */
  listening(): void;
  /** Speech is being turned into text, or has stopped being. */
  writing(on: boolean): void;
  /** Must save the text before returning, because the recording is deleted afterwards. */
  heard(text: string, at: Date): Promise<void>;
  problem(message: string, canRetry?: boolean): void;
}

interface Session {
  recorder: Promise<Recorder> | null;
  listening: boolean;
  over: boolean;
  timers: Timer[];
}

/** Hold to talk: from the key going down to the words being handed over. */
export class Voice {
  readonly speech: Speech;
  /** The longest recording, and when to warn that it is close. */
  limits = { warnMs: 270_000, stopMs: 300_000 };
  private session: Session | null = null;
  private busy = new Set<string>();

  constructor(
    private box: CaptureBox,
    private events: VoiceEvents,
    private options: { microphone(): string; idleMinutes(): number; hints(): string[] },
  ) {
    this.speech = new Speech(options.idleMinutes);
  }

  /** The hotkey went down and the typing box is opening. Recording starts now, so no word is lost. */
  press(): void {
    this.cancel();
    const session: Session = { recorder: null, listening: false, over: false, timers: [] };
    this.session = session;
    if (microphoneAccess() === "granted" && hasModel() && hasHelper()) {
      this.speech.load().catch(() => {}); // Reported when the words are needed.
      session.recorder = Recorder.start(
        this.options.microphone(),
        (level) => session.listening && !session.over && this.box.level(level),
        () => void this.lost(session),
      );
      session.recorder.catch(() => {}); // Reported once it is clear this is a hold.
    }
    session.timers.push(setTimeout(() => void this.hold(session), HOLD_MS));
  }

  /** The key came up: a tap leaves the typing box open, and a hold is finished and filed. */
  release(): void {
    const session = this.session;
    if (session?.listening) void this.finish(session);
    else this.cancel();
  }

  isListening(): boolean {
    return !!this.session?.listening;
  }

  /** Throws away whatever is being recorded. */
  cancel(): void {
    const session = this.session;
    if (!session) return;
    this.close(session);
    session.recorder?.then((r) => r.stop()).catch(() => {});
    if (session.listening) this.box.hide();
  }

  /** Tries again with recordings that couldn't be turned into text, oldest first. */
  async retry(): Promise<void> {
    if (!hasModel() || !hasHelper()) return;
    for (const path of this.kept()) await this.file(path);
  }

  /** Recordings waiting for another try. */
  kept(): string[] {
    const fs = require("fs") as typeof import("fs");
    if (!fs.existsSync(recordings())) return [];
    const names = fs.readdirSync(recordings()).filter((f) => f.endsWith(".wav"));
    return names.map((f) => `${recordings()}/${f}`).filter((p) => !this.busy.has(p)).sort();
  }

  destroy(): void {
    this.cancel();
    this.speech.stop();
  }

  private async hold(session: Session): Promise<void> {
    if (!session.recorder) {
      this.close(session);
      this.box.hide();
      return this.explain();
    }
    session.listening = true;
    this.events.listening();
    // If the window was slow to open, the key may already be up again by the time it has.
    void this.box.listen().then(() => session.over && !this.session && this.box.hide());
    session.timers.push(
      setInterval(() => void this.checkKeys(session), KEYS_EVERY_MS),
      setTimeout(() => {
        void this.box.notice(`${Math.round((this.limits.stopMs - this.limits.warnMs) / 1000)} seconds left`);
      }, this.limits.warnMs),
      setTimeout(() => void this.finish(session), this.limits.stopMs),
    );
    try {
      await session.recorder;
    } catch (e) {
      console.error("Quick Capture Filing:", e);
      if (session.over) return;
      this.cancel();
      this.events.problem("Couldn't use the microphone. Check that one is connected.");
    }
  }

  /** The box sees the key come up, unless something else took the keyboard. Then this notices. */
  private async checkKeys(session: Session): Promise<void> {
    if ((await this.speech.keysHeld()) === false) void this.finish(session);
  }

  private async lost(session: Session): Promise<void> {
    if (session.over) return;
    this.events.problem("The microphone was disconnected. Anything you said before that is kept.");
    if (session.listening) await this.finish(session);
    else this.cancel();
  }

  private async finish(session: Session): Promise<void> {
    if (session.over) return;
    this.close(session);
    this.box.hide();
    let path = "";
    try {
      const recorder = await session.recorder!;
      await new Promise((r) => setTimeout(r, TAIL_MS));
      const pieces = await recorder.stop();
      if (!pieces.some((p) => loudness(p) > SILENCE)) return;
      path = this.keep(wav(pieces));
    } catch (e) {
      console.error("Quick Capture Filing:", e);
      return this.events.problem("Couldn't save that recording.");
    }
    await this.file(path);
  }

  /** Turns a saved recording into text. It is deleted only once the text is safe. */
  private async file(path: string): Promise<void> {
    const fs = require("fs") as typeof import("fs");
    this.busy.add(path);
    this.events.writing(true);
    try {
      const text = await this.speech.transcribe(path, this.options.hints());
      if (!saidNothing(text)) await this.events.heard(text, fs.statSync(path).mtime);
      fs.rmSync(path);
    } catch (e) {
      console.error("Quick Capture Filing:", e);
      this.events.problem("Couldn't turn that into text. The recording is kept.", true);
    } finally {
      this.events.writing(false);
      this.busy.delete(path);
    }
  }

  private keep(audio: Uint8Array): string {
    const fs = require("fs") as typeof import("fs");
    fs.mkdirSync(recordings(), { recursive: true });
    const path = `${recordings()}/${captureName(new Date()).replace(/\.md$/, ".wav")}`;
    this.busy.add(path);
    // Only this person can read it.
    fs.writeFileSync(path, audio, { mode: 0o600 });
    return path;
  }

  private close(session: Session): void {
    session.over = true;
    session.timers.forEach((t) => clearTimeout(t));
    if (this.session === session) this.session = null;
  }

  private async explain(): Promise<void> {
    if (!hasModel() || !hasHelper()) {
      return this.events.problem("Voice isn't set up yet. See Quick Capture Filing settings. Tap the hotkey to type.");
    }
    if (microphoneAccess() === "not-determined" && (await askForMicrophone())) {
      return this.events.problem("The microphone is ready. Hold the hotkey and talk.");
    }
    this.events.problem("Obsidian can't use the microphone. Allow it in System Settings, Privacy & Security, Microphone.");
  }
}

const recordings = () => `${voiceFolder()}/recordings`;

function microphoneAccess(): string {
  return remote().systemPreferences.getMediaAccessStatus("microphone");
}

function askForMicrophone(): Promise<boolean> {
  return remote().systemPreferences.askForMediaAccess("microphone");
}

/** Every ordinary English word, to tell names apart from them. Comes with macOS. */
export function dictionary(): Set<string> {
  try {
    const words = (require("fs") as typeof import("fs")).readFileSync("/usr/share/dict/words", "utf8");
    return new Set(words.toLowerCase().split("\n"));
  } catch {
    return new Set();
  }
}
