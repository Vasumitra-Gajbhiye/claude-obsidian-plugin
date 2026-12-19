import { loudness, SAMPLE_RATE } from "../core/voice";
import { setTimeout } from "./timers";

// Runs on the browser's audio thread and passes sound on in pieces of 64 ms.
const WORKLET = `registerProcessor("pass-on", class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.piece = new Float32Array(1024); this.at = 0;
    this.port.onmessage = () => { this.port.postMessage(this.piece.slice(0, this.at)); this.port.postMessage(null); this.at = 0; };
  }
  process([[sound]]) {
    for (const s of sound ?? []) {
      this.piece[this.at++] = s;
      if (this.at === this.piece.length) { this.port.postMessage(this.piece.slice()); this.at = 0; }
    }
    return true;
  }
});`;

/** Records from the microphone in Obsidian's main window. The microphone is on from start() to stop(). */
export class Recorder {
  readonly pieces: Float32Array[] = [];
  private ended: () => void = () => {};

  private constructor(
    private stream: MediaStream,
    private context: AudioContext,
    private node: AudioWorkletNode,
  ) {}

  /** `onLevel` gets how loud it is, from 0 to 1. `onLost` is called if the microphone goes away. */
  static async start(microphone: string, onLevel: (level: number) => void, onLost: () => void): Promise<Recorder> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        // "ideal" falls back to the default when the chosen one is unplugged.
        ...(microphone ? { deviceId: { ideal: microphone } } : {}),
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    const context = new AudioContext({ sampleRate: SAMPLE_RATE });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    try {
      await context.audioWorklet.addModule(url);
      const node = new AudioWorkletNode(context, "pass-on", { numberOfOutputs: 0 });
      const recorder = new Recorder(stream, context, node);
      node.port.onmessage = ({ data }: MessageEvent<Float32Array | null>) => {
        if (!data) return recorder.ended();
        recorder.pieces.push(data);
        onLevel(loudness(data));
      };
      context.createMediaStreamSource(stream).connect(node);
      stream.getTracks().forEach((t) => t.addEventListener("ended", onLost));
      await context.resume();
      return recorder;
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      void context.close();
      throw e;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Turns the microphone off, then returns everything that was recorded. */
  async stop(): Promise<Float32Array[]> {
    this.stream.getTracks().forEach((t) => t.stop());
    await new Promise<void>((resolve) => {
      this.ended = resolve;
      this.node.port.postMessage(null);
      setTimeout(resolve, 200);
    });
    void this.context.close();
    return this.pieces;
  }
}
