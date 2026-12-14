import type { Tone } from "@shared/activity/activity";
import { type Accessor, createEffect, createSignal, on, onCleanup } from "solid-js";

export interface Tint {
  readonly accent: string;
  readonly glow: string;
}

const TONES: Record<Tone, Tint> = {
  violet: { accent: "#ae95ff", glow: "#7045c488" },
  coral: { accent: "#ff9b76", glow: "#c4664588" },
  teal: { accent: "#78dfca", glow: "#3d9c8a88" },
};

const hsl = (h: number, s: number, l: number, alpha = 1) =>
  `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}% / ${alpha})`;

const vivid = (pixels: Uint8ClampedArray): Tint | null => {
  let x = 0;
  let y = 0;
  let weight = 0;
  let saturation = 0;

  for (let index = 0; index < pixels.length; index += 4) {
    const r = pixels[index]! / 255;
    const g = pixels[index + 1]! / 255;
    const b = pixels[index + 2]! / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    if (chroma < 0.08 || max < 0.15) continue;

    let hue = 0;
    if (max === r) hue = ((g - b) / chroma) % 6;
    else if (max === g) hue = (b - r) / chroma + 2;
    else hue = (r - g) / chroma + 4;
    const angle = (hue * Math.PI) / 3;
    const w = chroma * chroma;

    x += Math.cos(angle) * w;
    y += Math.sin(angle) * w;
    saturation += chroma * w;
    weight += w;
  }

  if (weight === 0) return null;

  const hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const strength = Math.min(Math.max(saturation / weight, 0.45), 0.9);

  return { accent: hsl(hue, strength, 0.78), glow: hsl(hue, strength * 0.7, 0.42, 0.53) };
};

const read = (src: string): Promise<Tint | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.addEventListener("load", () => {
      const canvas = document.createElement("canvas");
      canvas.width = 24;
      canvas.height = 24;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return resolve(null);

      context.drawImage(image, 0, 0, 24, 24);
      resolve(vivid(context.getImageData(0, 0, 24, 24).data));
    });
    image.addEventListener("error", () => resolve(null));
    image.src = src;
  });

const cache = new Map<string, Tint | null>();

export const createTint = (
  artwork: Accessor<string | undefined>,
  tone: Accessor<Tone | undefined>,
): Accessor<Tint> => {
  const fallback = () => TONES[tone() ?? "violet"];
  const [fromArtwork, setFromArtwork] = createSignal(cache.get(artwork() ?? "") ?? null);
  let current = 0;

  createEffect(
    on(artwork, (src) => {
      const request = ++current;
      if (!src) return setFromArtwork(null);

      const known = cache.get(src);
      if (known !== undefined) return setFromArtwork(known);

      void read(src).then((tint) => {
        if (cache.size >= 16) cache.delete(cache.keys().next().value!);
        cache.set(src, tint);
        if (request === current) setFromArtwork(tint);
      });
    }),
  );
  onCleanup(() => {
    current++;
  });

  return () => fromArtwork() ?? fallback();
};

export const tintStyle = (tint: Tint) => ({ "--tint": tint.accent, "--tint-glow": tint.glow });
