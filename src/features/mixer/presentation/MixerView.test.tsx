import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { MixerStore } from "../application/mixer-store";
import { InMemoryAudioGateway } from "../application/testing/in-memory-audio-gateway";
import type { AppKey } from "../domain/audio-app";
import { MixerView } from "./MixerView";

beforeEach(() => {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: query.includes("reduced-motion") }) as MediaQueryList,
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const spotify = {
  app: "spotify.exe" as AppKey,
  name: "Spotify",
  volume: 0.5,
  muted: false,
};

it("ajusta pelo teclado, silencia, e avisa quando nenhum app tem áudio", async () => {
  const gateway = new InMemoryAudioGateway([spotify]);
  const store = new MixerStore(gateway);
  render(() => <MixerView store={store} />);
  await store.start();

  const slider = screen.getByRole("slider", { name: "Volume de Spotify" });
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  fireEvent.keyDown(slider, { key: "PageUp" });
  expect(slider.getAttribute("aria-valuenow")).toBe("61");
  expect(screen.getByRole("slider")).toBe(slider);

  fireEvent.click(screen.getByRole("button", { name: "Silenciar Spotify" }));
  expect(slider.getAttribute("aria-valuetext")).toBe("61%, mudo");
  expect(screen.getByRole("button", { name: "Reativar o som de Spotify" })).toBeDefined();

  gateway.change([]);
  await vi.waitFor(() => expect(screen.getByText("Nenhum aplicativo com áudio")).toBeDefined());
});
