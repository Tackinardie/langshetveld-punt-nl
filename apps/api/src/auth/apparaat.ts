/**
 * Besluit A6: apparaat en browser in gewone taal, bijv. "Chrome op Windows" of "Safari op iPhone".
 * Voor E05 en de actieve sessies in S21. Geen plaats en geen externe dienst.
 */
export function beschrijfApparaat(userAgent: string | undefined): string {
  const ua = userAgent ?? "";

  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser\//.test(ua)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS\//.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua) && /Version\//.test(ua)
              ? "Safari"
              : null;

  const systeem = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Macintosh|Mac OS X/.test(ua)
            ? "Mac"
            : /CrOS/.test(ua)
              ? "Chromebook"
              : /Linux/.test(ua)
                ? "Linux"
                : null;

  if (browser && systeem) return `${browser} op ${systeem}`;
  return browser ?? systeem ?? "Onbekend apparaat";
}
