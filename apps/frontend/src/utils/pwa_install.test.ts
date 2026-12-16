import { afterEach, describe, expect, it, vi } from "vitest";

import { getPwaInstaller } from "./pwa_install";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getPwaInstaller", () => {
  it("does not offer installation without a navigator", () => {
    vi.stubGlobal("navigator", undefined);

    expect(getPwaInstaller()).toBeUndefined();
  });

  it.each([undefined, null, true])(
    "does not offer installation when install is %s",
    (install) => {
      vi.stubGlobal("navigator", { install });

      expect(getPwaInstaller()).toBeUndefined();
    },
  );

  it("installs the current page directly from the click handler", () => {
    const nativeInstall = vi.fn(function (this: Navigator) {
      expect(this).toBe(navigator);
      return Promise.resolve({});
    });
    vi.stubGlobal("navigator", { install: nativeInstall });

    const installPwa = getPwaInstaller();

    expect(installPwa).toBeTypeOf("function");
    expect(nativeInstall).not.toHaveBeenCalled();

    installPwa?.();

    expect(nativeInstall).toHaveBeenCalledExactlyOnceWith();
  });

  it.each(["AbortError", "DataError"])(
    "handles installation rejection with %s",
    async (name) => {
      const error = new DOMException("Installation did not complete", name);
      const nativeInstall = vi.fn().mockRejectedValue(error);
      const logError = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.stubGlobal("navigator", { install: nativeInstall });

      getPwaInstaller()?.();
      await Promise.resolve();

      expect(nativeInstall).toHaveBeenCalledExactlyOnceWith();
      if (name === "AbortError") {
        expect(logError).not.toHaveBeenCalled();
      } else {
        expect(logError).toHaveBeenCalledWith(
          "Failed to install application",
          error,
        );
      }
    },
  );
});
