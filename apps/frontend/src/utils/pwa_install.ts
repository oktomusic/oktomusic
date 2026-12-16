export function getPwaInstaller() {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.install !== "function"
  ) {
    return undefined;
  }

  const install = navigator.install.bind(navigator);

  return () => {
    void install().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      console.error("Failed to install application", error);
    });
  };
}
