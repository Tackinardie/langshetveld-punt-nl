/** Het bewegende veld achter de opening. Volgt het scrollen; staat stil als de gebruiker beweging beperkt. */
import { useEffect, useRef, type RefObject } from "react";
import { camera, klem, standVan, vloei } from "./camera";
import { tekenPark, type Kleuren } from "./tekenen";

export function Veld({ opening, tekst, kleuren }: { opening: RefObject<HTMLElement | null>; tekst: RefObject<HTMLElement | null>; kleuren: Kleuren }) {
  const doek = useRef<HTMLCanvasElement>(null);
  const kleur = useRef(kleuren);
  const opnieuw = useRef<() => void>(() => {});
  useEffect(() => {
    kleur.current = kleuren;
    opnieuw.current();
  }, [kleuren]);

  useEffect(() => {
    const c = doek.current;
    const ctx = c?.getContext("2d");
    const sectie = opening.current;
    if (!c || !ctx || !sectie) return;
    const rustig = window.matchMedia("(prefers-reduced-motion: reduce)");
    let b = 0;
    let h = 0;
    let horizon = 0;
    let beeld = 0;
    let zichtbaar = true;
    let kijk = 0;
    let kijkDoel = 0;
    let tijd = 6.2;
    let vorige = 0;

    const meet = () => {
      b = c.clientWidth;
      h = c.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, b < 900 ? 2 : 1.75);
      c.width = Math.round(b * dpr);
      c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const onder = tekst.current ? tekst.current.offsetTop + tekst.current.offsetHeight : h * 0.5;
      horizon = klem(onder + h * 0.115, h * 0.5, h * 0.82);
      teken();
    };
    const teken = () => {
      const ruimte = sectie.offsetHeight - h;
      const v = rustig.matches || ruimte < 10 ? 0 : klem(-sectie.getBoundingClientRect().top / ruimte);
      const s = standVan(v);
      const cam = camera(v, b, h, horizon);
      cam.x += kijk * (1 - klem(s - 1)) * 0.9;
      tekenPark(ctx, b, h, cam, s, tijd, kleur.current);
      // De teksten volgen dezelfde stand als de camera.
      const zicht = [1 - vloei(s, 0.05, 0.35), vloei(s, 0.7, 1) * (1 - vloei(s, 1.05, 1.35)), vloei(s, 1.7, 1.98)];
      sectie.querySelectorAll<HTMLElement>("[data-moment]").forEach((m, i) => {
        m.style.setProperty("--zicht", rustig.matches ? "1" : zicht[i]!.toFixed(3));
        m.toggleAttribute("data-weg", !rustig.matches && zicht[i]! < 0.02);
      });
    };
    const lus = (nu: number) => {
      tijd += Math.min(0.05, (nu - vorige) / 1000);
      vorige = nu;
      kijk += (kijkDoel - kijk) * 0.05;
      teken();
      beeld = requestAnimationFrame(lus);
    };
    const start = () => {
      cancelAnimationFrame(beeld);
      if (zichtbaar && !rustig.matches) {
        vorige = performance.now();
        beeld = requestAnimationFrame(lus);
      } else teken();
    };
    opnieuw.current = teken;
    const beweeg = (e: PointerEvent) => {
      if (e.pointerType === "mouse") kijkDoel = (e.clientX / window.innerWidth) * 2 - 1;
    };
    const maat = new ResizeObserver(meet);
    maat.observe(c);
    if (tekst.current) maat.observe(tekst.current);
    const inBeeld = new IntersectionObserver(([e]) => {
      zichtbaar = !!e?.isIntersecting;
      start();
    });
    inBeeld.observe(sectie);
    rustig.addEventListener("change", start);
    window.addEventListener("pointermove", beweeg, { passive: true });
    void document.fonts?.ready.then(meet);
    return () => {
      cancelAnimationFrame(beeld);
      maat.disconnect();
      inBeeld.disconnect();
      rustig.removeEventListener("change", start);
      window.removeEventListener("pointermove", beweeg);
    };
  }, [opening, tekst]);

  return <canvas ref={doek} className="site-veld" aria-hidden="true" />;
}
