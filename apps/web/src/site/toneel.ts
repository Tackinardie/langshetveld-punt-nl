/**
 * De opening van de website als 3D-scène: avond, regen, lampen aan, een bal in nat gras en de kop als
 * metershoge letters op het veld. Bij het scrollen vertrekt de bal en vliegt de camera mee tot recht
 * boven het veld. Alles wordt hier berekend; er zijn geen modellen, foto's of externe diensten.
 *
 * De wereld in meters: x over de breedte van het veld, y omhoog, -z in de speelrichting.
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import * as glsl from "./schaduwtaal";
import { bal as spelbal, plek, THUIS, UIT } from "./spel";
import { bovenaanzicht, klem, meng, vloei } from "./veldmaat";

export type Kleuren = { accent: string; opAccent: string };
export type Toneel = {
  /** Meet de kop opnieuw en past het beeld aan het scherm aan. */
  meet(): void;
  kleur(k: Kleuren): void;
  /** s = stand (0..2), tijd in seconden sinds de start, kijk = muis (-1..1). */
  teken(s: number, tijd: number, kijkX: number, kijkY: number): void;
  /** Lichter of zwaarder tekenen, als het apparaat het niet bijhoudt. */
  scherpte(factor: number): void;
  weg(): void;
};

const R = 0.11;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LAMPEN = [v3(-15, 14.5, -45), v3(18, 15.5, -45), v3(-24, 17, 30), v3(24, 17, 26)];
/** Wie met wie verbonden is in 1-3-3-1 (index in THUIS). */
const LINIES = [[0, 2], [1, 2], [2, 3], [1, 4], [2, 5], [3, 6], [4, 5], [5, 6], [4, 7], [5, 7], [6, 7]] as const;

function toeval(zaad: number) {
  let a = zaad;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Middens van de 32 vlakken van een voetbal, gedeeld door hun afstand; w = 1 bij een vijfhoek. */
function balvlakken(): THREE.Vector4[] {
  const g = (1 + Math.sqrt(5)) / 2;
  const uit: THREE.Vector4[] = [];
  const zet = (p: THREE.Vector3, h: number, w: number) => {
    p.normalize().divideScalar(h / 2.478);
    uit.push(new THREE.Vector4(p.x, p.y, p.z, w));
  };
  for (const a of [-1, 1]) for (const b of [-g, g]) for (const p of [v3(0, a, b), v3(a, b, 0), v3(b, 0, a)]) zet(p, 2.32744, 1);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    for (const c of [-1, 1]) zet(v3(a, b, c), 2.26728, 0);
    for (const p of [v3(0, a / g, b * g), v3(a / g, b * g, 0), v3(b * g, 0, a / g)]) zet(p, 2.26728, 0);
  }
  return uit;
}

export function maakToneel(doek: HTMLCanvasElement, kop: HTMLElement, kleuren: Kleuren): Toneel {
  const telefoon = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900;
  // Zonder snelle grafische kaart weigert de browser; dan blijft de gewone kop staan.
  const context = doek.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
  if (!context) throw new Error("Geen geschikte grafische kaart");
  const r = new THREE.WebGLRenderer({ canvas: doek, context, antialias: false });
  r.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, 1, 0.02, 400);
  const weg: { dispose(): void }[] = [];
  const bewaar = <T extends { dispose(): void }>(x: T): T => (weg.push(x), x);
  const kans = toeval(8);

  const u = {
    uLamp: { value: LAMPEN },
    uAan: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBal: { value: v3(0, R, 0) },
    uBalR: { value: R },
    uKleur: { value: new THREE.Color(kleuren.accent) },
    uTijd: { value: 0 },
    uHoog: { value: 0 },
    uTekst: { value: null as THREE.Texture | null },
    uTekstVak: { value: new THREE.Vector4() },
    uTekstZ: { value: -7 },
    uTekstAan: { value: 0 },
    uVeeg: { value: -1 },
    uBlijf: { value: 1 },
    uF: { value: 1000 },
  };
  const mat = (vertexShader: string, fragmentShader: string, extra: THREE.ShaderMaterialParameters = {}) =>
    bewaar(new THREE.ShaderMaterial({ vertexShader, fragmentShader, ...extra, uniforms: { ...u, ...extra.uniforms } }));
  const GLOEI = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
  const zet = <T extends THREE.Object3D>(m: T): T => {
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };

  // --- Lucht en veld ---
  const lucht = zet(new THREE.Mesh(bewaar(new THREE.SphereGeometry(1, 48, 32)), mat(glsl.LUCHT_V, glsl.LUCHT_F, { side: THREE.BackSide, depthWrite: false })));
  lucht.renderOrder = -10;
  const veld = zet(new THREE.Mesh(bewaar(new THREE.PlaneGeometry(260, 260)), mat(glsl.VELD_V, glsl.VELD_F)));
  veld.rotation.x = -Math.PI / 2;

  // --- Gras: een dicht stuk om de camera en een ruimer stuk daaromheen ---
  const grasveld = (aantal: number, vlak: number, breed: number, hoog: number) => {
    const delen = 4;
    const punten: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= delen; i++) {
      punten.push(-0.5, i / delen, 0, 0.5, i / delen, 0);
      if (i < delen) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = bewaar(new THREE.InstancedBufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(punten, 3));
    g.setIndex(index);
    const plaats = new Float32Array(aantal * 2);
    const gril = new Float32Array(aantal * 4);
    for (let i = 0; i < plaats.length; i++) plaats[i] = kans();
    for (let i = 0; i < gril.length; i++) gril[i] = kans();
    g.setAttribute("aPlek", new THREE.InstancedBufferAttribute(plaats, 2));
    g.setAttribute("aGril", new THREE.InstancedBufferAttribute(gril, 4));
    g.instanceCount = aantal;
    const midden = { value: new THREE.Vector2() };
    const m = zet(new THREE.Mesh(g, mat(glsl.GRAS_V, glsl.GRAS_F, { side: THREE.DoubleSide, uniforms: { uMidden: midden, uVlak: { value: vlak }, uMaat: { value: new THREE.Vector2(breed, hoog) } } })));
    return { m, midden, vlak };
  };
  const deel = telefoon ? 0.45 : 1;
  const gras = [grasveld(Math.round(110000 * deel), 2.6, 0.0042, 0.036), grasveld(Math.round(90000 * deel), telefoon ? 8 : 12, 0.013, 0.042)];

  // --- De bal ---
  const ruimte = new THREE.Scene();
  ruimte.background = new THREE.Color(0x030608);
  const paneel = (x: number, y: number, z: number, b: number, h: number, sterk: number, kleur = 0xdcecff) => {
    const m = new THREE.Mesh(bewaar(new THREE.PlaneGeometry(b, h)), bewaar(new THREE.MeshBasicMaterial({ color: new THREE.Color(kleur).multiplyScalar(sterk), side: THREE.DoubleSide })));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    ruimte.add(m);
  };
  paneel(-5, 5, -9, 3.6, 1.8, 17);
  paneel(6, 5.4, -9, 3.6, 1.8, 17);
  paneel(-9, 7, 7, 3.4, 1.6, 20, 0xfff0dc);
  paneel(9, 7, 6, 3.4, 1.6, 20, 0xfff0dc);
  paneel(0, 1.2, -11, 16, 1.0, 0.9);
  paneel(0, -8, 0, 40, 40, 0.028, 0x4fae5c);
  const pmrem = new THREE.PMREMGenerator(r);
  const omgeving = bewaar(pmrem.fromScene(ruimte, 0.012));
  pmrem.dispose();

  const balMat = bewaar(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, envMap: omgeving.texture, envMapIntensity: 0 }));
  const draai = { value: new THREE.Matrix3() };
  const vlakken = { value: balvlakken() };
  balMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uVlakken: vlakken, uKleur: u.uKleur, uDraai: draai, uNat: { value: 1 } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vObj;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj=position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${glsl.BAL_KOP}`)
      .replace(
        "#include <map_fragment>",
        `vec3 bn=normalize(vObj); balVlak(bn);
        float bw=fwidth(bNaad)+.0006; float naad=smoothstep(.020+bw,.004,bNaad);
        diffuseColor.rgb=bVijf>.5?vec3(.60,.61,.63):vec3(.0085,.009,.0105);
        float band=smoothstep(.030-bw,.030+bw,bNaad)*(1.-smoothstep(.052-bw,.052+bw,bNaad));
        if(bVijf<-.5) diffuseColor.rgb=mix(diffuseColor.rgb,uKleur*.85,band);
        diffuseColor.rgb*=1.-naad*.88;`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.44,.75,naad); roughnessFactor=mix(roughnessFactor,.06,bNat);")
      .replace(
        "#include <clearcoat_normal_fragment_maps>",
        `vec3 gr=bGrad-bn*dot(bGrad,bn);
        float hel=6.*(1.-smoothstep(.004,.040,bNaad))*smoothstep(-.002,.004,bNaad);
        vec3 kor=sin(bn*230.)*vec3(.045,.040,.045)*(1.-bNat)*(1.-smoothstep(.4,1.4,length(fwidth(bn*230.))));
        vec3 on=normalize(bn-gr*hel*.23+kor*(1.-naad));
        vec3 cn=normalize(bn-gr*hel*.20+bDruppel*.62+kor*.35);
        normal=normalize(normalMatrix*on); clearcoatNormal=normalize(normalMatrix*cn);`,
      )
      .replace("#include <emissivemap_fragment>", "if(bVijf<-.5) totalEmissiveRadiance+=uKleur*band*.05;")
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.rgb=min(gl_FragColor.rgb,vec3(mix(5.,1.6,bNat)));");
  };
  const bal = zet(new THREE.Mesh(bewaar(new THREE.SphereGeometry(R, 96, 64)), balMat));
  const rustStand = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.36, -0.5, 0.22));
  const zonnen = LAMPEN.map((p, i) => {
    const l = new THREE.DirectionalLight(i < 2 ? 0xd6e8ff : 0xfff1e0, 0);
    l.position.copy(p);
    scene.add(l);
    return l;
  });

  // --- Letters: dezelfde kop als in de pagina, op de plek waar die staat ---
  const letters = new THREE.Group();
  scene.add(letters);
  const LAGEN = telefoon ? 7 : 12;
  const letterVorm = bewaar(new THREE.PlaneGeometry(1, 1));
  for (let i = LAGEN; i >= 0; i--) {
    const m = new THREE.Mesh(letterVorm, mat(glsl.LETTER_V, glsl.LETTER_F, { alphaToCoverage: true, uniforms: { uLaag: { value: i / LAGEN } } }));
    m.position.z = -i * 0.028;
    m.frustumCulled = false;
    letters.add(m);
  }

  // --- Masten, doel, regen, druppels ---
  const donker = bewaar(new THREE.MeshBasicMaterial({ color: 0x030507, transparent: true }));
  const paal = bewaar(new THREE.CylinderGeometry(0.09, 0.17, 1, 10));
  const gloed = LAMPEN.map((p, i) => {
    const mast = zet(new THREE.Mesh(paal, donker));
    mast.scale.y = p.y;
    mast.position.set(p.x, p.y / 2, p.z);
    const kopMat = bewaar(new THREE.MeshBasicMaterial({ color: 0x000000 }));
    for (let k = 0; k < 6; k++) {
      const l = zet(new THREE.Mesh(bewaar(new THREE.CircleGeometry(0.25, 20)), kopMat));
      l.position.set(p.x + ((k % 3) - 1) * 0.72, p.y + (k < 3 ? 0.36 : -0.36), p.z);
      l.lookAt(0, 0, 0);
    }
    const sterk = { value: 0 };
    const g = zet(new THREE.Mesh(letterVorm, mat(glsl.UV_V, glsl.GLOED_F, { ...GLOEI, depthTest: true, uniforms: { uSterk: sterk } })));
    g.position.copy(p).multiplyScalar(0.985);
    g.scale.setScalar(i < 2 ? 26 : 16);
    return { g, sterk, kopMat };
  });
  const wit = bewaar(new THREE.MeshBasicMaterial({ color: 0x9aa5ad }));
  const lat = bewaar(new THREE.CylinderGeometry(0.06, 0.06, 1, 12));
  for (const z of [-32, 32]) {
    for (const x of [-2.5, 2.5]) {
      const p = zet(new THREE.Mesh(lat, wit));
      p.position.set(x, 1, z);
      p.scale.y = 2;
    }
    const l = zet(new THREE.Mesh(lat, wit));
    l.position.set(0, 2, z);
    l.rotation.z = Math.PI / 2;
    l.scale.y = 5.1;
    const net: number[] = [];
    const k = Math.sign(z);
    for (let i = 0; i <= 25; i++) net.push(-2.5 + i * 0.2, 0, z + k * 1.5, -2.5 + i * 0.2, 2, z + k * 0.6, -2.5 + i * 0.2, 2, z + k * 0.6, -2.5 + i * 0.2, 2, z);
    for (let i = 0; i <= 10; i++) net.push(-2.5, i * 0.2, z + k * (1.5 - 0.09 * i), 2.5, i * 0.2, z + k * (1.5 - 0.09 * i));
    zet(new THREE.LineSegments(bewaar(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(net, 3))), bewaar(new THREE.LineBasicMaterial({ color: 0x5a656c, transparent: true, opacity: 0.35 }))));
  }

  const regenVorm = bewaar(new THREE.InstancedBufferGeometry());
  regenVorm.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, -1, 1, 0, 1, 1, 0], 3));
  regenVorm.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  regenVorm.setAttribute("aZaad", new THREE.InstancedBufferAttribute(Float32Array.from({ length: (telefoon ? 1500 : 3600) * 3 }, kans), 3));
  const regen = zet(new THREE.Mesh(regenVorm, mat(glsl.REGEN_V, glsl.REGEN_F, { ...GLOEI, side: THREE.DoubleSide })));
  regen.renderOrder = 5;

  const worp = Float32Array.from({ length: 900 * 4 }, (_, i) => (i % 4 === 3 ? kans() : i % 4 === 1 ? kans() : kans() * 2 - 1));
  const drupVorm = bewaar(new THREE.BufferGeometry());
  drupVorm.setAttribute("position", new THREE.BufferAttribute(new Float32Array(900 * 3), 3));
  drupVorm.setAttribute("aWorp", new THREE.BufferAttribute(worp, 4));
  const trap = { value: 0 };
  const spoor = { value: 0 };
  zet(new THREE.Points(drupVorm, mat(glsl.DRUP_V, glsl.DRUP_F, { ...GLOEI, uniforms: { uTrap: trap, uSpoor: spoor } }))).renderOrder = 6;

  // --- De speeltijdring om de bal ---
  const vul = { value: 0 };
  const ringZicht = { value: 0 };
  const ring = zet(new THREE.Mesh(letterVorm, mat(glsl.UV_V, glsl.RING_F, { ...GLOEI, uniforms: { uVul: vul, uZicht: ringZicht } })));
  ring.renderOrder = 4;

  // --- Van boven: de teams als lichtpunten ---
  const team = new THREE.Group();
  scene.add(team);
  const penningen = [...THUIS, ...UIT].map((s, i) => {
    const eigen = i < THUIS.length;
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const t = bewaar(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const m = new THREE.Mesh(letterVorm, bewaar(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false })));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.1;
    m.renderOrder = 8;
    team.add(m);
    return { m, c, t, nr: s.nr, eigen };
  });
  const lijnen = LINIES.map(() => {
    const m = new THREE.Mesh(letterVorm, bewaar(new THREE.MeshBasicMaterial({ ...GLOEI, depthTest: false })));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.05;
    m.renderOrder = 7;
    team.add(m);
    return m;
  });
  const spelBal = new THREE.Mesh(bewaar(new THREE.CircleGeometry(0.5, 32)), bewaar(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3), transparent: true, depthTest: false })));
  spelBal.rotation.x = -Math.PI / 2;
  spelBal.renderOrder = 9;
  team.add(spelBal);

  // --- Nabewerking ---
  const doel = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const reeks = new EffectComposer(r, doel);
  reeks.addPass(new RenderPass(scene, cam));
  const waas = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.7, 0.95);
  reeks.addPass(waas);
  const eind = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uTijd: { value: 0 }, uRand: { value: 1 } }, vertexShader: glsl.UV_V, fragmentShader: glsl.EIND_F });
  reeks.addPass(eind);

  // --- Beeld en standpunten ---
  let b = 1;
  let h = 1;
  let f = 1;
  let factor = 1;
  let huidig = kleuren;
  type Stand = { p: THREE.Vector3; q: THREE.Quaternion; ox: number; oy: number };
  let standen: [Stand, Stand, Stand];
  /** Richting van de bal in beeld bij stand 1, per meter afstand, en die afstand zelf. */
  const balRicht = v3();
  let balVer = 1;
  const kijkNaar = (van: THREE.Vector3, naar: THREE.Vector3, op: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(van, naar, op));

  const tekenKop = () => {
    const vak = kop.getBoundingClientRect();
    const basis = doek.getBoundingClientRect();
    const stijl = getComputedStyle(kop);
    const maat = parseFloat(stijl.fontSize);
    const regels: { tekst: string; top: number; hoog: number; accent: boolean }[] = [];
    kop.querySelectorAll("span").forEach((s) => {
      const k = s.getBoundingClientRect();
      const laatste = regels.at(-1);
      const tekst = (s.textContent ?? "").toUpperCase();
      if (laatste && Math.abs(laatste.top - k.top) < maat * 0.3) laatste.tekst += ` ${tekst}`;
      else regels.push({ tekst, top: k.top, hoog: k.height, accent: regels.length > 0 });
    });
    const rand = maat * 0.12;
    const breed = vak.width + rand * 2;
    const hoog = vak.height + rand * 2;
    const schaal = Math.min(4096 / breed, 4096 / hoog, Math.max(2, (window.devicePixelRatio || 1) * 1.5));
    const c = document.createElement("canvas");
    c.width = Math.round(breed * schaal);
    c.height = Math.round(hoog * schaal);
    const x = c.getContext("2d")!;
    x.scale(schaal, schaal);
    x.font = `${stijl.fontWeight} ${maat}px ${stijl.fontFamily}`;
    x.textBaseline = "alphabetic";
    let onder = 0;
    regels.forEach((g) => {
      const m = x.measureText(g.tekst);
      const y = g.top - vak.top + rand + (g.hoog - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
      x.fillStyle = g.accent ? huidig.accent : "#F2F4F6";
      x.fillText(g.tekst, rand, y);
      onder = y;
    });
    u.uTekst.value?.dispose();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.premultiplyAlpha = true;
    u.uTekst.value = t;
    return { links: vak.left - basis.left - rand, boven: vak.top - basis.top - rand, breed, hoog, voet: vak.top - basis.top - rand + onder };
  };

  const meet = () => {
    b = doek.clientWidth || 1;
    h = doek.clientHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, telefoon ? 1.75 : 1.5) * factor;
    r.setPixelRatio(dpr);
    r.setSize(b, h, false);
    reeks.setPixelRatio(dpr);
    reeks.setSize(b, h);
    f = h * 1.32;
    u.uF.value = f * dpr;
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / 2 / f));
    cam.aspect = b / h;

    const t = tekenKop();
    const smal = b < 900;
    const D = 7.4;
    // Op een telefoon kijken we iets hoger, zodat de bal onder de kop ligt in plaats van ervoor.
    const oogH = smal ? 0.28 : 0.088;
    const horizon = Math.min(t.voet - (oogH * f) / D, h * 0.8);
    // De bal: rechts naast de laatste regel, op een telefoon kleiner en onder de kop.
    const balPx = smal ? Math.min(b * 0.44, h * 0.21) : Math.min(h * 0.46, b * 0.3);
    const d = (2 * R * f) / balPx;
    const balX = smal ? b * 0.7 : b * 0.775;
    const p0 = v3((-(balX - b / 2) * d) / f, oogH, d);
    const m = D / f;
    const br = t.breed * m;
    const ho = t.hoog * m;
    letters.scale.set(br, ho, 1);
    letters.position.set(p0.x + (t.links + t.breed / 2 - b / 2) * m, p0.y + (horizon - t.boven - t.hoog / 2) * m, p0.z - D);
    u.uTekstZ.value = letters.position.z;
    u.uTekstVak.value.set(letters.position.x - br / 2, letters.position.y - ho / 2, br, ho);

    const p1 = v3(1.9, 6.4, -7);
    const q1 = kijkNaar(p1, v3(0.6, 1.2, -32), v3(0, 1, 0));
    const o = bovenaanzicht(b, h, f);
    const p2 = v3(0, o.hoogte, 0);
    const q2 = kijkNaar(p2, v3(), o.staand ? v3(0, 0, -1) : v3(-1, 0, 0));
    standen = [
      { p: p0, q: new THREE.Quaternion(), ox: 0, oy: h / 2 - horizon },
      { p: p1, q: q1, ox: 0, oy: 0 },
      { p: p2, q: q2, ox: b / 2 - o.x, oy: h / 2 - o.y },
    ];
    // De bal in stand 1: rechts van de tekst, of boven het paneel op een telefoon.
    const px1 = smal ? Math.min(b * 0.4, h * 0.24) : h * 0.36;
    const d1 = (2 * R * f) / px1;
    const bx = smal ? b * 0.5 : b * 0.69;
    const by = smal ? h * 0.36 : h * 0.52;
    balRicht.set((bx - b / 2) / f, (h / 2 - by) / f, -1);
    balVer = d1;
    penningen.forEach(({ m: k, eigen }) => {
      k.scale.setScalar(Math.max(eigen ? 3 : 2.2, (eigen ? 30 : 20) / o.perMeter));
      k.rotation.z = o.staand ? 0 : Math.PI / 2;
    });
    spelBal.scale.setScalar(Math.max(1.1, 11 / o.perMeter));
  };

  const kleur = (k: Kleuren) => {
    huidig = k;
    u.uKleur.value.set(k.accent);
    penningen.forEach(({ c, t, nr, eigen }) => {
      const x = c.getContext("2d")!;
      x.clearRect(0, 0, 256, 256);
      x.beginPath();
      x.arc(128, 128, eigen ? 116 : 100, 0, 7);
      if (eigen) {
        x.fillStyle = k.accent;
        x.fill();
        x.fillStyle = k.opAccent;
        x.font = `800 150px ${getComputedStyle(kop).fontFamily}`;
        x.textAlign = "center";
        x.fillText(String(nr), 128, 181);
      } else {
        x.fillStyle = "rgba(4,8,10,.55)";
        x.fill();
        x.strokeStyle = "#EDEEF1";
        x.lineWidth = 20;
        x.stroke();
      }
      t.needsUpdate = true;
    });
    if (u.uTekst.value) meet();
  };

  /** Een lamp floept aan: twee keer haperen en dan vol. */
  const floep = (t: number, begin: number) => {
    const x = t - begin;
    if (x < 0) return 0;
    if (x < 0.07) return 0.7;
    if (x < 0.16) return 0.06;
    if (x < 0.22) return 0.5;
    if (x < 0.34) return 0.1;
    return 1 - 0.7 * Math.exp(-(x - 0.34) * 4);
  };
  const bezier = (uit: THREE.Vector3, a: THREE.Vector3, m: THREE.Vector3, c: THREE.Vector3, t: number) =>
    uit.set(0, 0, 0).addScaledVector(a, (1 - t) * (1 - t)).addScaledVector(m, 2 * t * (1 - t)).addScaledVector(c, t * t);
  const balKnik = v3(2.6, 1.7, -7.6);
  const balDoel = v3(1.6, 6, -11);
  const camKnik = v3(0.9, 0.7, -3.4);
  const begin = v3(0, R, 0);
  const spin = new THREE.Quaternion();
  const as = v3(-1, 0.25, 0.18).normalize();
  const hulp = v3();

  const teken = (s: number, tijd: number, kx: number, ky: number) => {
    const s1 = klem(s);
    const s2 = klem(s - 1);
    u.uTijd.value = tijd;
    u.uAan.value.set(floep(tijd, 0.75), floep(tijd, 1.15), floep(tijd, 1.6), floep(tijd, 1.75));
    const aan = u.uAan.value.toArray();
    u.uTekstAan.value = ((aan[2]! + aan[3]!) / 2) * (1 - vloei(s, 0.4, 0.8));
    u.uVeeg.value = tijd < 5 ? -0.5 + (tijd - 1.8) * 0.75 : 0.5 + kx * 0.9;
    u.uHoog.value = vloei(s, 1, 1.9);

    // Camera
    const [a, m, c] = standen;
    const uc = Math.pow(s1, 1.35);
    if (s <= 1) {
      bezier(cam.position, a.p, camKnik, m.p, uc);
      cam.quaternion.slerpQuaternions(a.q, m.q, vloei(s1, 0.15, 1));
    } else {
      cam.position.lerpVectors(m.p, c.p, s2);
      cam.position.y = Math.exp(meng(Math.log(m.p.y), Math.log(c.p.y), Math.pow(s2, 0.72)));
      cam.quaternion.slerpQuaternions(m.q, c.q, vloei(s2, 0, 0.92));
    }
    const vrij = 1 - vloei(s, 0, 0.5);
    cam.position.x += kx * 0.035 * vrij;
    cam.position.y += (Math.sin(tijd * 0.5) * 0.003 - ky * 0.012) * vrij;
    const [van, naar, w] = s <= 1 ? [a, m, vloei(s1, 0, 1)] : [m, c, vloei(s2, 0, 1)];
    cam.setViewOffset(b, h, meng(van.ox, naar.ox, w), meng(van.oy, naar.oy, w), b, h);
    cam.near = s > 1.3 ? 1 : 0.02;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    // Bal
    const ub = vloei(s1, 0, 0.95) * 0.6 + s1 * 0.4;
    bezier(bal.position, begin, balKnik, balDoel, ub);
    // Vanaf halverwege blijft de bal in beeld: de camera haalt hem in, en van boven loopt hij weer weg.
    hulp.copy(balRicht).multiplyScalar(balVer + 4 * (1 - vloei(s, 0.3, 0.95)) + s2 * s2 * 34).applyQuaternion(cam.quaternion).add(cam.position);
    bal.position.lerp(hulp, vloei(s, 0.1, 0.45));
    const zweef = vloei(s, 0.75, 1);
    bal.position.y += Math.sin(tijd * 0.9) * 0.004 * zweef;
    const [gx, gy] = spelbal(tijd);
    if (s2 > 0) {
      const w2 = vloei(s2, 0.4, 0.8);
      bal.position.lerp(hulp.set(gy - 21, 0.3, -gx), w2);
    }
    bal.scale.setScalar(1 + vloei(s2, 0.1, 0.7) * 4);
    bal.visible = s2 < 0.86;
    spin.setFromAxisAngle(as, ub * 9 + tijd * 0.35 * zweef);
    bal.quaternion.copy(spin).multiply(rustStand);
    u.uBal.value.copy(bal.position);
    u.uBalR.value = R * bal.scale.x;
    zonnen.forEach((l, i) => (l.intensity = aan[i]! * (i < 2 ? 2.6 : 1.5)));
    balMat.envMapIntensity = 0.04 + ((aan[0]! + aan[1]! + aan[2]! + aan[3]!) / 4) * 0.95;

    trap.value = vloei(s, 0.0, 0.02) * klem(s * 1.25);
    spoor.value = zweef * (1 - vloei(s, 1, 1.3));
    ring.visible = s > 0.55 && s < 1.5;
    ring.position.copy(bal.position);
    ring.quaternion.copy(cam.quaternion);
    ring.scale.setScalar(R * 2 * 1.75 * 1.3 * meng(1.35, 1, vloei(s, 0.6, 1)));
    ringZicht.value = vloei(s, 0.62, 0.95) * (1 - vloei(s, 1.05, 1.35));
    vul.value = vloei(s, 0.62, 1) * 0.68 + Math.min(0.3, vloei(s, 1, 1.3) * 0.3) + 0.0005;

    u.uBlijf.value = 1 - vloei(s, 0.76, 0.84);
    letters.visible = s < 0.84;
    const laag = cam.position.y < 5;
    gras.forEach((g, i) => {
      g.m.visible = laag && (i > 0 || cam.position.y < 1.6);
      g.midden.value.set(cam.position.x, cam.position.z - g.vlak * 0.36);
    });
    regen.visible = s < 1.8;
    donker.opacity = 1 - vloei(s, 1.1, 1.6);

    gloed.forEach((g, i) => {
      const knip = i < 2 ? 1 : vloei(s, 1, 1.5);
      g.g.quaternion.copy(cam.quaternion);
      g.sterk.value = aan[i]! * knip * (1 - u.uHoog.value);
      g.kopMat.color.setRGB(0.9, 1, 1.12).multiplyScalar(0.02 + aan[i]! * 7 * (1 - u.uHoog.value));
    });

    // Teams
    const op = vloei(s, 1.45, 1.9);
    team.visible = op > 0.01;
    if (team.visible) {
      const plekken = [...THUIS, ...UIT].map((x, i) => plek(x, i, tijd));
      penningen.forEach((p, i) => {
        const [x, y] = plekken[i]!;
        p.m.position.x = y - 21;
        p.m.position.z = -x;
        const na = vloei(s, 1.45 + (i % 8) * 0.03, 1.7 + (i % 8) * 0.035);
        (p.m.material as THREE.MeshBasicMaterial).opacity = na;
      });
      lijnen.forEach((l, i) => {
        const [p, q] = LINIES[i]!;
        const [ax, ay] = plekken[p]!;
        const [bx, by] = plekken[q]!;
        const lang = Math.hypot(bx - ax, by - ay);
        l.position.x = (ay + by) / 2 - 21;
        l.position.z = -(ax + bx) / 2;
        l.scale.set(lang, 0.16, 1);
        l.rotation.z = Math.atan2(bx - ax, by - ay);
        (l.material as THREE.MeshBasicMaterial).color.copy(u.uKleur.value).multiplyScalar(0.5 * vloei(s, 1.75, 2));
      });
      spelBal.position.set(gy - 21, 0.2, -gx);
      (spelBal.material as THREE.MeshBasicMaterial).opacity = vloei(s, 1.7, 1.86);
    }

    eind.uniforms.uTijd!.value = tijd;
    eind.uniforms.uRand!.value = 1 - u.uHoog.value * 0.5;
    reeks.render();
  };

  meet();
  kleur(kleuren);
  return {
    meet,
    kleur,
    teken,
    scherpte: (x) => {
      factor = x;
      meet();
    },
    weg: () => {
      weg.forEach((x) => x.dispose());
      u.uTekst.value?.dispose();
      waas.dispose();
      eind.dispose();
      reeks.dispose();
      doel.dispose();
      r.dispose();
    },
  };
}
