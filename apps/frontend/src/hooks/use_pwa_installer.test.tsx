import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePwaInstaller } from "./use_pwa_installer";

function InstallButton() {
  const install = usePwaInstaller();

  return install ? <button onClick={install}>Install</button> : null;
}

describe("usePwaInstaller", () => {
  const installedApp = {
    platform: "webapp",
    id: new URL("/", window.location.origin).href,
  };

  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  async function renderInstaller(
    getInstalledRelatedApps?: Navigator["getInstalledRelatedApps"],
  ) {
    const install = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { install, getInstalledRelatedApps });

    await act(async () => {
      root.render(<InstallButton />);
    });

    return install;
  }

  it("keeps the button hidden while checking and when this app is installed", async () => {
    const check = Promise.withResolvers<RelatedApplication[]>();
    await renderInstaller(() => check.promise);
    expect(container.querySelector("button")).toBeNull();

    await act(async () => {
      check.resolve([installedApp]);
    });
    expect(container.querySelector("button")).toBeNull();
  });

  it("offers installation when only a different app is installed", async () => {
    await renderInstaller(async () => [
      { platform: "webapp", id: `${window.location.origin}/other-app` },
    ]);

    expect(container.querySelector("button")).not.toBeNull();
  });

  it.each([undefined, () => Promise.reject(new Error("Detection disabled"))])(
    "still offers installation when detection is unavailable (%s)",
    async (detect) => {
      const install = await renderInstaller(detect);

      container.querySelector("button")?.click();
      expect(install).toHaveBeenCalledExactlyOnceWith();
    },
  );

  it("updates a normal tab after installation or on return after uninstalling", async () => {
    const detect = vi.fn().mockResolvedValue([]);
    await renderInstaller(detect);
    expect(container.querySelector("button")).not.toBeNull();

    detect.mockResolvedValue([installedApp]);
    await act(async () => {
      window.dispatchEvent(new Event("appinstalled"));
    });
    expect(container.querySelector("button")).toBeNull();

    detect.mockResolvedValue([]);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(container.querySelector("button")).not.toBeNull();
  });
});
