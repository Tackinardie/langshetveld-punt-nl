/**
 * De installatievraag van de browser (Android, Chrome en Edge). De browser geeft haar één keer, vaak nog voor
 * het inloggen; daarom vangt main.tsx haar op en bewaren we haar tot iemand erom vraagt (C03).
 */
type Installatievraag = Event & { prompt: () => Promise<unknown> };

let vraag: Installatievraag | null = null;

export function vangInstallatievraag() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    vraag = e as Installatievraag;
  });
  window.addEventListener("appinstalled", () => (vraag = null));
}

export const kanDirectInstalleren = () => vraag !== null;

export async function vraagInstallatie() {
  const v = vraag;
  vraag = null;
  await v?.prompt();
}
