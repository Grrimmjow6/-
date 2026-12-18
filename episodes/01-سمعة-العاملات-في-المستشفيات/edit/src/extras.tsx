// Extra sticker cutouts laid over the sections that were built before the cutout style,
// timed to the spoken word (voice/words.json) and placed in each beat's empty space.
import React from "react";
import { Sticker } from "./cutouts";
import type { Sfx } from "./scenes";

type St = { at: number; x: number; y: number; e: string; size?: number; out: number; label?: string; cross?: number; rot?: number };

const L: Record<string, St[]> = {
  "00": [
    { at: 0.9, x: 1740, y: 170, e: "💍", size: 170, out: 3.2, rot: 8 },
    { at: 9.8, x: 1440, y: 830, e: "⚖️", size: 190, out: 14.0, label: "تعميم؟" },
    { at: 12.4, x: 480, y: 830, e: "🔥", size: 190, out: 14.0 },
    { at: 14.4, x: 260, y: 260, e: "🤔", size: 190, out: 17.1, rot: -8 },
    { at: 16.0, x: 1660, y: 820, e: "👆", size: 170, out: 17.1, rot: 10 },
  ],
  "01": [
    { at: 3.7, x: 1620, y: 300, e: "🩹", size: 170, out: 9.3, rot: 10 },
    { at: 4.9, x: 300, y: 720, e: "⛺", size: 220, out: 9.3, label: "خيمة" },
    { at: 5.8, x: 1620, y: 720, e: "🕌", size: 220, out: 9.3, rot: 4 },
    { at: 10.3, x: 1100, y: 600, e: "🏅", size: 150, out: 14.2, rot: -8 },
    { at: 11.6, x: 1750, y: 600, e: "🤲", size: 150, out: 14.2, rot: 6 },
  ],
  "02": [
    { at: 1.3, x: 420, y: 820, e: "👥", size: 190, out: 3.6, label: "اختلاط" },
    { at: 2.0, x: 1500, y: 820, e: "🌙", size: 190, out: 3.6, label: "دوام ليلي" },
    { at: 4.0, x: 1720, y: 420, e: "🎬", size: 180, out: 6.9, rot: 8 },
    { at: 5.9, x: 1720, y: 760, e: "💘", size: 180, out: 6.9, rot: -6 },
    { at: 8.2, x: 1740, y: 420, e: "📱", size: 180, out: 12.8, rot: -8 },
    { at: 11.9, x: 1740, y: 770, e: "📈", size: 180, out: 12.8, label: "ملايين" },
    { at: 14.3, x: 1350, y: 820, e: "🤫", size: 160, out: 16.6 },
    { at: 15.6, x: 1700, y: 820, e: "📷", size: 160, out: 16.6, cross: 15.9 },
    { at: 18.2, x: 280, y: 820, e: "🧐", size: 180, out: 19.9, rot: -6 },
    { at: 18.9, x: 1650, y: 280, e: "🚨", size: 170, out: 19.9, rot: 6 },
  ],
  "03": [
    { at: 4.0, x: 1250, y: 930, e: "🧕", size: 140, out: 9.8 },
    { at: 5.9, x: 1500, y: 930, e: "💄", size: 140, out: 9.8, rot: -10 },
    { at: 7.2, x: 1750, y: 930, e: "🥼", size: 140, out: 9.8, rot: 8 },
    { at: 11.2, x: 300, y: 880, e: "😂", size: 150, out: 15.3 },
    { at: 12.1, x: 550, y: 880, e: "🤫", size: 150, out: 15.3 },
    { at: 13.1, x: 800, y: 880, e: "💬", size: 150, out: 15.3, rot: 6 },
  ],
  "03b": [
    { at: 3.9, x: 260, y: 860, e: "✂️", size: 170, out: 4.5, rot: -20, label: "مين؟" },
    { at: 19.3, x: 1760, y: 430, e: "👚", size: 150, out: 22.5 },
    { at: 20.2, x: 1760, y: 650, e: "📏", size: 150, out: 22.5, rot: 20 },
    { at: 21.4, x: 1760, y: 870, e: "🧵", size: 150, out: 22.5 },
  ],
  "04": [
    { at: 1.8, x: 1650, y: 420, e: "📢", size: 180, out: 4.4, rot: -10 },
    { at: 4.7, x: 1770, y: 330, e: "🧕", size: 140, out: 14.6 },
    { at: 7.5, x: 1770, y: 520, e: "👗", size: 140, out: 14.6, rot: 6 },
    { at: 10.2, x: 150, y: 560, e: "💄", size: 140, out: 14.6, cross: 10.6 },
    { at: 12.6, x: 150, y: 330, e: "🥼", size: 140, out: 14.6, rot: -6 },
    { at: 19.7, x: 1650, y: 800, e: "👀", size: 170, out: 20.6 },
  ],
  "05": [
    { at: 2.4, x: 300, y: 820, e: "📖", size: 170, out: 9.5, rot: -6 },
    { at: 15.0, x: 1620, y: 870, e: "🏃‍♀️", size: 160, out: 15.6 },
  ],
  "06a": [
    { at: 4.8, x: 300, y: 900, e: "🚑", size: 170, out: 6.9 },
    { at: 6.2, x: 1620, y: 900, e: "💪", size: 170, out: 6.9, rot: 8 },
  ],
  "06c": [
    { at: 2.4, x: 260, y: 880, e: "📝", size: 160, out: 5.7, rot: -6 },
    { at: 4.5, x: 1660, y: 880, e: "📖", size: 160, out: 5.7, rot: 6 },
    { at: 6.4, x: 1660, y: 880, e: "👀", size: 160, out: 12.6 },
    { at: 9.1, x: 260, y: 880, e: "🙈", size: 160, out: 12.6, rot: -6 },
    { at: 14.6, x: 1660, y: 900, e: "🤝", size: 150, out: 18.5 },
    { at: 17.0, x: 260, y: 900, e: "🚪", size: 150, out: 18.5, rot: -6 },
  ],
  "07": [
    { at: 2.3, x: 1720, y: 290, e: "🏢", size: 130, out: 7.4, rot: 8 },
    { at: 3.8, x: 1150, y: 290, e: "👥", size: 130, out: 7.4, rot: -6 },
    { at: 5.5, x: 580, y: 290, e: "👨", size: 130, out: 7.4, rot: 6 },
    { at: 11.0, x: 260, y: 820, e: "👗", size: 170, out: 14.1, rot: -8 },
    { at: 12.6, x: 1660, y: 820, e: "🚧", size: 170, out: 14.1, rot: 6 },
  ],
};

const make = (id: string): React.FC => () => (
  <>
    {(L[id] ?? []).map((s, i) => (
      <Sticker key={i} at={s.at} x={s.x} y={s.y} size={s.size ?? 170} rot={s.rot ?? 0} out={s.out} cross={s.cross} label={s.label}>{s.e}</Sticker>
    ))}
  </>
);

export const Extra: Record<string, React.FC> = Object.fromEntries(Object.keys(L).map((k) => [k, make(k)]));
export const ExtraSfx: Record<string, Sfx[]> = Object.fromEntries(
  Object.entries(L).map(([k, v]) => [k, v.flatMap((s): Sfx[] => [[s.at, "pop", 0.3], ...(s.cross ? [[s.cross, "marker", 0.35] as Sfx] : [])])]),
);
