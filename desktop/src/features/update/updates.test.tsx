// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import UpdateBanner from "./UpdateBanner";
import EngineUpdateBanner from "../engines/EngineUpdateBanner";
import EnginesSection from "../settings/EnginesSection";

const put = (api: unknown) => Object.assign(window, { dicelogin: api });
afterEach(() => {
  cleanup();
  put(undefined);
});

describe("app update banner", () => {
  it("shows the download, can be hidden, and comes back when the update is ready", async () => {
    let send: (s: unknown) => void = () => {};
    put({ update: { status: async () => null, onStatus: (cb: typeof send) => ((send = cb), () => {}), install: vi.fn() } });
    render(<UpdateBanner />);
    await act(async () => send({ state: "downloading", version: "1.0.0", next: "1.1.0", percent: 45 }));
    expect(screen.getByText(/Updating to DiceLogin 1\.1\.0… 45%/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Hide"));
    expect(screen.queryByText(/Updating to/)).toBeNull();
    await act(async () => send({ state: "ready", version: "1.0.0", next: "1.1.0" }));
    expect(screen.getByText("Restart now")).toBeTruthy();
  });
});

describe("browser update bar", () => {
  const status = (majors: number[]) => ({ checking: false, checkedAt: 1, failed: false, updates: majors.map((major) => ({ engine: "chromium", major, version: `${major}.0.0.1`, stealth: false })) });
  const engines = (majors: number[], engineUpdates = "ask") => {
    const on: { check: (c: unknown) => void; progress: (p: unknown) => void; done: (r: unknown) => void } = { check: () => {}, progress: () => {}, done: () => {} };
    return {
      on,
      settings: async () => ({ useSystemBrowsers: false, engineUpdates }),
      checkStatus: async () => ({ ok: true, data: status(majors) }),
      onCheck: (cb: typeof on.check) => ((on.check = cb), () => {}),
      onProgress: (cb: typeof on.progress) => ((on.progress = cb), () => {}),
      update: vi.fn(() => new Promise((r) => (on.done = r))),
    };
  };

  it("offers the new version, shows the download and goes away when it's done", async () => {
    localStorage.clear();
    const api = engines([160]);
    put({ engines: api });
    render(<EngineUpdateBanner />);
    expect(await screen.findByText("New browser version: DiceCore 160")).toBeTruthy();
    fireEvent.click(screen.getByText("Update"));
    await act(async () => api.on.progress({ engine: "chromium", major: 160, stage: "download", percent: 45 }));
    expect(screen.getByText(/DiceCore 160 · Downloading 45%|DiceCore 160 ·/).textContent).toContain("45%");
    await act(async () => {
      api.on.check(status([]));
      api.on.done({ ok: true, data: true });
    });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("Later hides that version, not the next one", async () => {
    localStorage.clear();
    put({ engines: engines([160]) });
    const first = render(<EngineUpdateBanner />);
    fireEvent.click(await screen.findByText("Later"));
    expect(screen.queryByRole("status")).toBeNull();
    first.unmount();
    const api = engines([160]);
    put({ engines: api });
    render(<EngineUpdateBanner />);
    await act(async () => {});
    expect(screen.queryByRole("status")).toBeNull();
    await act(async () => api.on.check(status([161])));
    expect(screen.getByText("New browser version: DiceCore 161")).toBeTruthy();
  });

  it("stays quiet when updates are automatic or off", async () => {
    localStorage.clear();
    put({ engines: engines([160], "auto") });
    render(<EngineUpdateBanner />);
    await act(async () => {});
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("Settings → Browser engines", () => {
  const engine = (version: string) => ({ major: 159, version, exe: "x", sizeMb: 1 });
  const api = (installed: string, first: object, after = installed) => {
    let have = installed;
    let last = first;
    return {
      list: async () => ({ ok: true, data: { installed: [engine(have)], available: [{ major: 159, version: "159.0.0.2", url: "", stable: true }] } }),
      settings: async () => ({ useSystemBrowsers: false, engineUpdates: "ask" }),
      checkStatus: async () => ({ ok: true, data: last }),
      check: vi.fn(async () => {
        have = after;
        last = { checking: false, checkedAt: 1, failed: false };
        return { ok: true, data: last };
      }),
      onProgress: () => () => {},
    };
  };

  it("offers an update, and says so when everything is up to date", async () => {
    const engines = api("159.0.0.1", { checking: false, checkedAt: null, failed: false }, "159.0.0.2");
    put({ engines });
    render(<EnginesSection />);
    expect(await screen.findByText("1 browser update is available.")).toBeTruthy();
    fireEvent.click(screen.getByText("Check for updates"));
    expect(await screen.findByText(/Your browsers are up to date/)).toBeTruthy();
    expect(engines.check).toHaveBeenCalledTimes(1);
  });

  it("waits for a check that was already running", async () => {
    put({ engines: api("159.0.0.2", { checking: true, checkedAt: null, failed: false }) });
    render(<EnginesSection />);
    expect(await screen.findByText(/Your browsers are up to date/)).toBeTruthy();
  });
});
