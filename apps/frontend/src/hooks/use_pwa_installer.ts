import { useEffect, useState } from "react";

import { getPwaInstaller } from "../utils/pwa_install";

export function usePwaInstaller() {
  const [installPwa] = useState(getPwaInstaller);
  const [getInstalledRelatedApps] = useState(() =>
    typeof navigator !== "undefined" &&
    typeof navigator.getInstalledRelatedApps === "function"
      ? navigator.getInstalledRelatedApps.bind(navigator)
      : undefined,
  );
  const [installed, setInstalled] = useState<boolean>();

  useEffect(() => {
    if (!installPwa || !getInstalledRelatedApps) return;

    const appId = new URL("/", window.location.origin).href;
    let latestCheck = 0;

    const checkInstallation = () => {
      const check = ++latestCheck;
      void getInstalledRelatedApps()
        .then(
          (apps) =>
            apps.some((app) => app.platform === "webapp" && app.id === appId),
          () => false,
        )
        .then((isInstalled) => {
          if (check === latestCheck) setInstalled(isInstalled);
        });
    };

    checkInstallation();
    window.addEventListener("appinstalled", checkInstallation);
    window.addEventListener("focus", checkInstallation);

    return () => {
      latestCheck++;
      window.removeEventListener("appinstalled", checkInstallation);
      window.removeEventListener("focus", checkInstallation);
    };
  }, [getInstalledRelatedApps, installPwa]);

  return !getInstalledRelatedApps || installed === false
    ? installPwa
    : undefined;
}
