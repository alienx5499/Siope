"use client";
// The payout voice note in the site's paper style: play/pause, a seek bar and the time. The native <audio>
// element stays (hidden) so the browser still decodes and streams it; every control is a real button or range.
import { useRef, useState } from "react";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function VoiceNote({ src, label = "Hindi voice note" }: { src: string; label?: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const toggle = () => (audio.current?.paused ? audio.current.play() : audio.current?.pause());
  return (
    <span className="voice-note" role="group" aria-label={label}>
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
      />
      <button type="button" className="btn ghost voice-play" onClick={toggle} aria-label={playing ? `Pause ${label}` : `Play ${label}`}>
        <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
      </button>
      <input
        type="range"
        className="voice-seek"
        min={0}
        max={length || 0}
        step={0.1}
        value={time}
        aria-label={`Seek ${label}`}
        aria-valuetext={`${clock(time)} of ${clock(length)}`}
        onChange={(e) => audio.current && (audio.current.currentTime = Number(e.target.value))}
      />
      <span className="mono voice-time">{clock(time)} / {clock(length)}</span>
    </span>
  );
}
