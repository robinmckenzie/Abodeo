// PROTOTYPE, throwaway. Small chimes made with WebAudio, so that there are no
// sound files.
import { readDiscovery } from "./discovery-engine";

type Note = { pitch: number; at: number; length: number; volume?: number };

// Pitches in semitones from middle C.
const tunes: Record<string, Note[]> = {
  learned: [
    { pitch: 12, at: 0, length: 0.3 },
    { pitch: 16, at: 0.08, length: 0.3 },
    { pitch: 19, at: 0.16, length: 0.6 },
  ],
  secret: [
    { pitch: 18, at: 0, length: 0.25 },
    { pitch: 22, at: 0.09, length: 0.25 },
    { pitch: 25, at: 0.18, length: 0.25 },
    { pitch: 30, at: 0.27, length: 0.9 },
  ],
  level: [
    { pitch: 0, at: 0, length: 1.2, volume: 0.7 },
    { pitch: 7, at: 0.1, length: 1.1, volume: 0.7 },
    { pitch: 12, at: 0.2, length: 1.1 },
    { pitch: 16, at: 0.3, length: 1.1 },
    { pitch: 19, at: 0.42, length: 1.4 },
  ],
  boss: [
    { pitch: 12, at: 0, length: 0.2 },
    { pitch: 12, at: 0.12, length: 0.2 },
    { pitch: 16, at: 0.24, length: 0.3 },
    { pitch: 19, at: 0.4, length: 0.4 },
    { pitch: 24, at: 0.58, length: 1.2 },
  ],
  hint: [
    { pitch: 19, at: 0, length: 0.4, volume: 0.4 },
    { pitch: 24, at: 0.12, length: 0.6, volume: 0.4 },
  ],
  page: [
    { pitch: 7, at: 0, length: 0.5, volume: 0.5 },
    { pitch: 14, at: 0.12, length: 0.8, volume: 0.5 },
  ],
};

let context: AudioContext | null = null;

export function playSound(name: keyof typeof tunes) {
  if (readDiscovery()?.isMuted) return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") {
      // Until the page is first clicked, browsers play nothing. A chime saved
      // up for that click would be late, so it is dropped.
      void context.resume();
      return;
    }
    const start = context.currentTime + 0.01;
    for (const { pitch, at, length, volume = 1 } of tunes[name]) {
      const frequency = 261.63 * 2 ** (pitch / 12);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, start + at);
      gain.gain.linearRampToValueAtTime(0.07 * volume, start + at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + at + length);
      gain.connect(context.destination);
      for (const [multiple, level] of [
        [1, 1],
        [2, 0.25],
      ]) {
        const oscillator = context.createOscillator();
        const overtone = context.createGain();
        overtone.gain.value = level;
        oscillator.type = "sine";
        oscillator.frequency.value = frequency * multiple;
        oscillator.connect(overtone).connect(gain);
        oscillator.start(start + at);
        oscillator.stop(start + at + length + 0.05);
      }
    }
  } catch {
    // Silence is fine.
  }
}
