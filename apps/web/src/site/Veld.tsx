/**
 * De opening achter de eerste teksten. De 3D-scène laadt apart, zodat de pagina er meteen staat. Lukt dat
 * niet, dan blijft de gewone kop op een stilstaand beeld staan. Bij "beperk beweging" is er één stilstaand beeld.
 */
import { useEffect, useRef, type RefObject } from "react";
import type { Kleuren, Toneel } from "./toneel";
import { klem, standVan, zichtVan } from "./veldmaat";

export function Veld({ opening, kop, kleuren }: { opening: RefObject<HTMLElement | null>; kop: RefObject<HTMLElement | null>; kleuren: Kleuren }) {
  const doek = useRef<HTMLCanvasElement>(null);
  const kleur = useRef(kleuren);
  const verf = useRef<() => void>(() => {});
  useEffect(() => {
    kleur.current = kleuren;
    verf.current();
  }, [kleuren]);

  useEffect(() => {
    const c = doek.current;
    const sectie = opening.current;
    const h1 = kop.current;
    if (!c || !sectie || !h1) return;
    const rustig = window.matchMedia("(prefers-reduced-motion: reduce)");
    let toneel: Toneel | null = null;
    let klaar = false;
    let beeld = 0;
    let zichtbaar = true;
    let tijd = 0;
    let vorige = 0;
    let muis = [0, 0];
    const kijk = [0, 0];
    let stand = 0;
    // Snelheid bijhouden: is het beeld te zwaar, dan minder pixels.
    let traag = 0;
    let geteld = 0;
    let scherp = 1;
    let voorheen = 0;
    let klaarMetMeten = false;

    const waar = () => {
      const ruimte = sectie.offsetHeight - c.clientHeight;
      return rustig.matches || ruimte < 10 ? 0 : standVan(klem(-sectie.getBoundingClientRect().top / ruimte));
    };
    const teken = () => {
      const zicht = zichtVan(stand);
      sectie.querySelectorAll<HTMLElement>("[data-moment]").forEach((m, i) => {
        m.style.setProperty("--zicht", rustig.matches ? "1" : zicht[i]!.toFixed(3));
        m.toggleAttribute("data-weg", !rustig.matches && zicht[i]! < 0.02);
      });
      toneel?.teken(stand, rustig.matches ? 9 : tijd, kijk[0]!, kijk[1]!);
    };
    const lus = (nu: number) => {
      const stap = Math.max(0, nu - vorige);
      vorige = nu;
      if (toneel) tijd += Math.min(1, stap / 1000);
      for (const i of [0, 1]) kijk[i]! += (muis[i]! - kijk[i]!) * 0.045;
      const volgende = waar();
      stand += (volgende - stand) * (Math.abs(volgende - stand) > 0.8 ? 1 : 1 - Math.exp(-stap / 90));
      teken();
      if (toneel && stap < 200 && ++geteld > 20) {
        traag = traag * 0.95 + stap * 0.05;
        if (geteld === 21) traag = stap;
        if (geteld > 90 && !klaarMetMeten) {
          // Hielp minder scherpte niet, dan ligt het aan het scherm (30 beelden per seconde) en niet aan ons.
          const hielp = !voorheen || traag < voorheen * 0.92;
          if (!hielp) scherp /= 0.75;
          klaarMetMeten = !hielp || traag < 21 || scherp < 0.5;
          if (!klaarMetMeten) scherp *= 0.75;
          voorheen = traag;
          geteld = 0;
          toneel.scherpte(scherp);
        }
      }
      beeld = requestAnimationFrame(lus);
    };
    const start = () => {
      cancelAnimationFrame(beeld);
      stand = waar();
      if (zichtbaar && !rustig.matches) {
        vorige = performance.now();
        beeld = requestAnimationFrame(lus);
      } else teken();
    };
    const meet = () => {
      toneel?.meet();
      if (rustig.matches || !zichtbaar) teken();
    };
    const mislukt = () => {
      toneel?.weg();
      toneel = null;
      sectie.dataset.toneel = "uit";
    };
    verf.current = () => {
      toneel?.kleur(kleur.current);
      if (rustig.matches) teken();
    };

    void Promise.all([import("./toneel"), document.fonts?.load("800 100px 'Barlow Condensed'")])
      .then(([{ maakToneel }]) => {
        if (klaar) return;
        toneel = maakToneel(c, h1, kleur.current);
        toneel.teken(0, 0, 0, 0); // Eerst opwarmen, zodat de lampen niet haperen bij het aangaan.
        sectie.dataset.toneel = "aan";
        start();
      })
      .catch((e: unknown) => {
        console.warn("De 3D-opening kan hier niet worden getoond.", e);
        if (!klaar) mislukt();
      });

    const beweeg = (e: PointerEvent) => {
      if (e.pointerType === "mouse") muis = [(e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1];
    };
    const maat = new ResizeObserver(meet);
    maat.observe(c);
    maat.observe(h1);
    const inBeeld = new IntersectionObserver(([e]) => {
      zichtbaar = !!e?.isIntersecting;
      start();
    });
    inBeeld.observe(sectie);
    rustig.addEventListener("change", start);
    c.addEventListener("webglcontextlost", mislukt);
    window.addEventListener("pointermove", beweeg, { passive: true });
    return () => {
      klaar = true;
      cancelAnimationFrame(beeld);
      maat.disconnect();
      inBeeld.disconnect();
      rustig.removeEventListener("change", start);
      c.removeEventListener("webglcontextlost", mislukt);
      window.removeEventListener("pointermove", beweeg);
      toneel?.weg();
    };
  }, [opening, kop]);

  return <canvas ref={doek} className="site-veld" aria-hidden="true" />;
}
