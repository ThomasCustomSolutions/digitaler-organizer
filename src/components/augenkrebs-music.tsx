"use client";

import { useT } from "@/components/i18n-provider";
import { useEffect, useRef, useState } from "react";
import { Music, VolumeX } from "lucide-react";

/**
 * Passende Musik zum Augenkrebs-Theme: komplett im Browser erzeugt (Web Audio API),
 * keine Audiodateien. Startet nur auf Klick, Stopp-Knopf bleibt sichtbar.
 * Schräge Ganzton-Basslinie mit Wobble, verstimmtes Arpeggio, Kick und Rauschen.
 */

const BPM = 152;
const STEP = 60 / BPM / 4; // Sechzehntel
// Ganztonleiter plus Tritonus-Sprünge: klingt absichtlich falsch
const SCALE = [0, 2, 4, 6, 8, 10, 12, 13, 18];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

function createEngine() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0.22;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);

  // Rauschen für Snare und Hi-Hat
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  function kick(t: number) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(35, t + 0.25);
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.3);
  }

  function hiss(t: number, len: number, freq: number, vol: number) {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + len);
  }

  function bass(t: number, note: number) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 14;
    // Wobble: Filter schwingt im Achteltakt
    f.frequency.setValueAtTime(200, t);
    for (let i = 0; i < 4; i++) {
      f.frequency.linearRampToValueAtTime(1800, t + STEP * (i * 2 + 1));
      f.frequency.linearRampToValueAtTime(200, t + STEP * (i * 2 + 2));
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.setTargetAtTime(0, t + STEP * 7, 0.03);
    for (const detune of [-25, 0, 31]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = hz(note);
      o.detune.value = detune;
      o.connect(f);
      o.start(t);
      o.stop(t + STEP * 8.5);
    }
    f.connect(g).connect(master);
  }

  function lead(t: number, note: number) {
    const o = ctx.createOscillator();
    o.type = pick(["square", "sawtooth", "triangle"] as const);
    o.frequency.setValueAtTime(hz(note), t);
    // gelegentlich ein Pitch-Bend ins Nirgendwo
    if (Math.random() < 0.25) o.frequency.exponentialRampToValueAtTime(hz(note + pick([-12, 7, 11, 24])), t + STEP);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.13, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + STEP * 0.95);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    o.connect(g).connect(pan).connect(master);
    o.start(t);
    o.stop(t + STEP);
  }

  let step = 0;
  let next = ctx.currentTime + 0.1;
  let root = 38;
  function schedule() {
    while (next < ctx.currentTime + 0.15) {
      const s = step % 16;
      if (s === 0 && step % 32 === 0) root = 36 + pick(SCALE.slice(0, 6));
      if (s % 4 === 0 || (s === 14 && Math.random() < 0.5)) kick(next);
      if (s === 4 || s === 12) hiss(next, 0.18, 1500, 0.5);
      if (s % 2 === 1) hiss(next, 0.04, 7000, 0.18);
      if (s % 8 === 0) bass(next, root + (s === 8 && Math.random() < 0.4 ? 6 : 0));
      if (Math.random() < 0.8) lead(next, root + 24 + pick(SCALE));
      step++;
      // leichtes Leiern im Tempo
      next += STEP * (1 + (Math.random() - 0.5) * 0.08);
    }
  }
  const timer = window.setInterval(schedule, 25);
  schedule();

  return () => {
    window.clearInterval(timer);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    window.setTimeout(() => void ctx.close(), 300);
  };
}

export function AugenkrebsMusic() {
  const tr = useT();
  const [active, setActive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const stop = useRef<(() => void) | null>(null);

  // Theme-Wechsel ohne Neuladen beobachten (der Theme-Schalter setzt data-theme direkt)
  useEffect(() => {
    const root = document.documentElement;
    const check = () => {
      const on = root.getAttribute("data-theme") === "augenkrebs";
      setActive(on);
      if (!on && stop.current) {
        stop.current();
        stop.current = null;
        setPlaying(false);
      }
    };
    check();
    const mo = new MutationObserver(check);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      mo.disconnect();
      stop.current?.();
      stop.current = null;
    };
  }, []);

  if (!active) return null;

  function toggle() {
    if (stop.current) {
      stop.current();
      stop.current = null;
      setPlaying(false);
    } else {
      stop.current = createEngine();
      setPlaying(true);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={playing}
      className="fixed right-4 bottom-24 z-50 flex items-center gap-2 rounded-full border-2 border-text bg-surface px-4 py-2 text-sm font-bold shadow-lg md:bottom-4"
    >
      {playing ? <VolumeX className="size-5" /> : <Music className="size-5" />}
      {playing ? tr("Musik aus") : tr("Musik an")}
    </button>
  );
}
