# Animaciones: plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Más animaciones con ajustes propios, un movimiento y una luz a la vez, brillo con los colores del elemento, y grupos que se animan como una pieza.

**Architecture:** Un catálogo puro describe cada animación (ajustes, límites, fotogramas) y traduce los datos antiguos. `StageElement` lo reproduce con la Web Animations API sobre capas que existen siempre, así que nada se desmonta. Otro módulo puro calcula, para cada grupo, su cuadro y cuándo apareció u ocultó; cada pieza anima su propia capa del tamaño de ese cuadro.

**Tech Stack:** Next.js 15, React 19, TypeScript, Web Animations API, filtros SVG, `node --test`.

**Spec:** [2026-12-23-animaciones-design.md](../specs/2026-12-23-animaciones-design.md)

## Global Constraints

- Ninguna dependencia nueva ni cambios en `supabase/schema.sql`.
- Textos de interfaz en español; se conservan los estilos existentes.
- Lo guardado se traduce al leer. Solo se escribe el formato nuevo, y solo al editar.
- Tamaño del brillo: 4–40 px. Ciclo: 300–10000 ms. Pausa: 0–10000 ms.
- Un video o audio en marcha no se reinicia al agrupar, desagrupar, probar, ocultar ni cambiar ajustes.
- `mode="thumbnail"` no anima ni aplica filtros.
- Los módulos con pruebas importan valores con ruta `.ts` relativa y tipos con `import type`.
- Antes de cada commit: `npm test` y `npx tsc --noEmit` sin errores.
- Rama `bloque-3-animaciones`. Sin push ni publicación sin que Oscar lo pida.

## Review Focus

1. Datos de animación desconocidos o fuera de límites (versión más nueva, preset viejo): se tratan como "ninguna" o se recortan, sin error (Tarea 1).
2. Ocultar y volver a mostrar antes de que acabe la salida: el elemento se queda visible y completo (Tareas 3 y 4).
3. Agrupar piezas que ya se ven, o recibir de nuevo todo el tablero: no se repite ninguna entrada (Tarea 3).
4. Una pieza que llega tarde a un grupo visible: no repite sola la entrada del grupo y sigue su mismo ritmo (Tarea 3).
5. Grupo con audios o con todas las piezas ocultas menos una: el centro no salta (Tarea 3).

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/types/board.ts` | Tipos nuevos y `groupAnimation` |
| `src/lib/animations.ts` | Catálogo, traducción, fotogramas, combinaciones y presets |
| `src/lib/groups.ts` | Heredar, quitar y copiar la animación del grupo |
| `src/lib/group-stage.ts` (nuevo) | Cuadro, visibilidad y momento de cada grupo |
| `src/components/useElementAnimation.ts` (nuevo) | Reproducir los fotogramas en las capas |
| `src/components/StageElement.tsx`, `globals.css` | Capas y filtro de brillo; se retiran los `@keyframes ob*` |
| `BoardEditor.tsx`, `ObsStageClient.tsx` | Pasar a cada pieza su grupo |
| `src/components/AnimationPanel.tsx` (nuevo), `StyleInspectorPanel.tsx` | Pestaña Animación |

---

### Task 1: Catálogo y traducción de lo antiguo

**Files:** Modify `src/types/board.ts`, `src/lib/animations.ts`; Test `src/lib/animations.test.ts`

**Interfaces — Produces:**

```ts
// types/board.ts
// EntranceAnimation += "rollIn" | "flipSideIn" | "dropIn" | "revealIn" | "stretchIn" | "flashIn"
// ExitAnimation     += "zoomOut" | "spinOut" | "flipOut" | "fallOut" | "hideOut" | "squashOut"
// LoopAnimation     += "pendulum" | "orbit" | "jelly" | "spin3d" | "attention"  (glowPulse y rainbowHue quedan solo para leer)
export type LightAnimation = "none" | "glow" | "steady" | "neonFlicker" | "rainbow" | "blink" | "hueCycle";
export type AnimationOptions = Record<string, number | string>;
// ElementAnimationConfig += entranceOptions, loopPauseMs, loopOptions, light, lightDurationMs,
//   lightPauseMs, lightOptions, exitEasing, exitOptions. `intensity` queda solo para leer.
// BoardElement += groupAnimation?: ElementAnimationConfig

// animations.ts
export type AnimationPhase = "entrance" | "loop" | "light" | "exit";
export type OptionSpec =
  | { kind: "range"; key: string; label: string; min: number; max: number; step: number; unit: string; initial: number;
      fromIntensity?: (amp: number) => number }
  | { kind: "choice"; key: string; label: string; choices: { value: string; label: string }[]; initial: string }
  | { kind: "color"; key: string; label: string; initial: string };
export interface AnimationSpec { id: string; label: string; options: OptionSpec[]; fixedEasing?: true; noCycle?: true; noPause?: true }
export const CATALOG: Record<AnimationPhase, AnimationSpec[]>; // el primero de cada fase es "none"
export function readAnimation(config: ElementAnimationConfig | undefined): ReadAnimation;
export function pickAnimation(config: ElementAnimationConfig | undefined, phase: AnimationPhase, id: string): ElementAnimationConfig;
export const COMBINATIONS: { id: string; name: string; animation: ElementAnimationConfig }[];
```

`ReadAnimation` tiene todos los campos presentes (sin `intensity`), con las opciones completas y dentro de límites. Se puede guardar tal cual, y leerlo otra vez da lo mismo.

**Ajustes** (rango · inicial · desde la intensidad `a` guardada, limitada a 0,3–2):

| Animaciones | Clave | Rango | Inicial | Antiguo |
|---|---|---|---|---|
| `popIn` | `scale` % | 5–95 | 65 | `100 - 35a` |
| `zoomBounce` | `scale` %; `bounce` % "Rebote" | 5–95; 0–40 | 40; 12 | 40; `12a` |
| `slideUp/Down`, `slideUpOut/DownOut` | `distance` px | 10–600 | 48 | `48a` |
| `slideLeft/Right`, `slideLeftOut/RightOut` | `distance` px | 10–600 | 56 | `56a` |
| `spinIn`; `rollIn`; `spinOut` | `angle` ° | 10–720 | 140; 360; 140 | `140a` (`spinIn`) |
| `blurIn`; `blurOut` | `blur` px | 1–40 | 14; 12 | `14a`; 12 |
| `flipIn`; `flipSideIn`; `flipOut` | `angle` ° | 10–180 | 75 | `75a` (`flipIn`) |
| `dropIn`; `fallOut` | `distance` px | 50–1200 | 300; 600 | — |
| `revealIn`, `stretchIn`, `hideOut`, `squashOut` | `direction` right/left/up/down | — | right | — |
| `flashIn` | `strength` % "Fuerza de la luz" | 50–500 | 250 | — |
| `popOut`; `zoomOut` | `scale` % | 5–95; 105–300 | 70; 140 | 70 |
| `float` | `distance` px; `direction` vertical/horizontal/diagonal | 2–100 | 10; vertical | `10a` |
| `bounce` | `distance` px "Altura" | 2–200 | 16 | `16a` |
| `shake` | `distance` px; `direction` horizontal/vertical | 1–40 | 5; horizontal | `5a` |
| `wiggle`; `pendulum` | `angle` ° | 0,5–45 | 4,5; 8 | `4.5a` |
| `pulse`; `heartbeat` | `growth` % | 1–60 | 7; 12 | `7a`; `12a` |
| `spinSlow` | `turn` cw/ccw | — | cw | — |
| `orbit` | `radius` px; `turn` | 2–100 | 12; cw | — |
| `jelly`; `attention` | `strength` % | 1–30 | 10; 8 | — |
| `spin3d` | `axis` y/x; `turn` | — | y; cw | — |
| `glow` | `colorMode` own/one; `color`; `size` px; `min` %; `max` % | 4–40; 0–100 | own; #38bdf8; 16; 35; 90 | one; `16a` |
| `steady`, `neonFlicker` | `colorMode`; `color`; `size`; `strength` % | 4–40; 5–100 | own; #38bdf8; 16; 80 | — |
| `rainbow` | `size`; `strength` | igual | 16; 90 | — |
| `blink` | `min` % "Opacidad mínima" | 0–95 | 20 | — |

`fixedEasing`: `dropIn` y todos los bucles. `noCycle`: `steady`. `noPause`: `steady`, `rainbow`, `hueCycle`.
Duraciones iniciales: entrada 450, salida 320, bucle y luz 2400 ms; curva `cubic-bezier(0.23, 1, 0.32, 1)`. Los nombres salen del catálogo del diseño.

- [ ] **Step 1: Escribir las pruebas**

```ts
test("el catálogo tiene lo acordado, sin repetidos", () => {
  const count = (p: AnimationPhase) => CATALOG[p].length - 1;
  assert.deepEqual([count("entrance"), count("exit"), count("loop"), count("light")], [16, 13, 12, 6]);
  for (const list of Object.values(CATALOG)) assert.equal(new Set(list.map((a) => a.id)).size, list.length);
});
test("la intensidad antigua se traduce y siempre cabe en los límites", () => {
  assert.equal(readAnimation({ entrance: "slideUp", intensity: 2 }).entranceOptions.distance, 96);
  assert.equal(readAnimation({ entrance: "popIn", intensity: 2 }).entranceOptions.scale, 30);
  assert.equal(readAnimation({ loop: "float" }).loopOptions.distance, 10);
  for (const list of Object.values(CATALOG)) for (const a of list) for (const o of a.options)
    if (o.kind === "range" && o.fromIntensity) for (const amp of [0.3, 1, 2]) {
      const v = o.fromIntensity(amp);
      assert.ok(v >= o.min && v <= o.max, `${a.id}.${o.key}`);
    }
});
test("resplandor y ciclo cromático antiguos pasan a luz", () => {
  const glow = readAnimation({ loop: "glowPulse", loopDurationMs: 2600, intensity: 1.5 });
  assert.deepEqual([glow.loop, glow.light, glow.lightDurationMs], ["none", "glow", 2600]);
  assert.deepEqual(glow.lightOptions, { colorMode: "one", color: "#38bdf8", size: 24, min: 35, max: 90 });
  assert.equal(readAnimation({ loop: "rainbowHue" }).light, "hueCycle");
});
test("leer lo ya leído no cambia nada", () => {
  for (const c of [{ loop: "glowPulse", intensity: 2 }, { entrance: "zoomBounce", intensity: 0.5 }, undefined] as const) {
    const once = readAnimation(c);
    assert.deepEqual(readAnimation(once), once);
    assert.ok(!("intensity" in once));
  }
});
test("lo desconocido es ninguna y lo que se sale se recorta", () => {
  const bad = readAnimation({ entrance: "futura", light: "glow", lightOptions: { size: 900, min: "x", extra: 1 }, loopPauseMs: -5 } as never);
  assert.equal(bad.entrance, "none");
  assert.equal(bad.lightOptions.size, 40);
  assert.equal(bad.lightOptions.min, 35);
  assert.ok(!("extra" in bad.lightOptions));
  assert.equal(bad.loopPauseMs, 0);
});
test("cambiar de animación pone sus valores iniciales y conserva los tiempos", () => {
  const next = pickAnimation({ loop: "float", loopDurationMs: 900, loopPauseMs: 500, loopOptions: { distance: 80 } }, "loop", "bounce");
  assert.deepEqual([next.loop, next.loopDurationMs, next.loopPauseMs, next.loopOptions], ["bounce", 900, 500, { distance: 16 }]);
});
test("las combinaciones usan los colores del elemento", () => {
  assert.equal(COMBINATIONS.length, 6);
  for (const c of COMBINATIONS) assert.notEqual(readAnimation(c.animation).lightOptions.colorMode, "one");
});
```

- [ ] **Step 2:** `npm test` → falla porque `CATALOG` no existe.
- [ ] **Step 3:** Implementar. Una animación sin opciones guardadas usa `fromIntensity(a)` o el inicial. Las seis combinaciones son las de la tabla del diseño; "Alerta" usa ciclo 1000 y pausa 3000. `ENTRANCE_ANIMATIONS`, `LOOP_ANIMATIONS`, `EXIT_ANIMATIONS` y `buildAnimationStyle` siguen hasta las Tareas 4 y 6.
- [ ] **Step 4:** `npm test` → todo pasa.
- [ ] **Step 5:** Commit `Describe every animation in one catalog`.

### Task 2: Fotogramas

**Files:** Modify `src/lib/animations.ts`; Test `src/lib/animations.test.ts`

**Interfaces — Consumes:** `ReadAnimation`. **Produces:**

```ts
export interface AnimationTrack {
  target: "phase" | "loop" | "flood";
  keyframes: Keyframe[]; // cada uno con offset; la curva va en cada fotograma, como en CSS
  timing: { duration: number; delay: number; iterations: number; fill: "none" | "backwards" | "forwards" };
}
export interface Box { width: number; height: number }
export function entranceTrack(a: ReadAnimation, box: Box): AnimationTrack | null; // fill "backwards"
export function loopTrack(a: ReadAnimation, box: Box): AnimationTrack | null;      // iterations Infinity
export function lightTrack(a: ReadAnimation): AnimationTrack | null;               // iterations Infinity
export function exitTrack(a: ReadAnimation, box: Box): AnimationTrack | null;      // fill "forwards"
export interface Glow { own: boolean; color: string; size: number; strength: number } // strength 0–1, valor en reposo
export function readGlow(a: ReadAnimation): Glow | null; // glow, steady, neonFlicker, rainbow
```

**Fotogramas** (`o` = opacidad; los existentes copian sus `@keyframes` actuales con el ajuste en lugar de `--anim-amp`):

- `popIn`: pico en 65 % de `1 + (1 - scale) * 6/35`. `zoomBounce`: `1 + bounce` en 55 %, `1 - bounce/3` en 80 %. `bounce`: segundo salto, 1/4 de la altura. `shake`: 1, 1, 0,8, 0,8 de la distancia. `heartbeat`: segundo latido, 2/3.
- `rollIn`: `o 0, translateX(-160px) rotate(-angle)` → reposo. `flipSideIn`: como `flipIn` con `rotateY`.
- `dropIn`: `translateY` de `-d` (o 0) → 50 % 0 (o 1) → 68 % `-0.18d` → 82 % 0 → 92 % `-0.05d` → 0; `ease-in` al bajar y `ease-out` al subir.
- `revealIn`: `clipPath: inset(...)` con 100 % en el lado hacia el que avanza y `-150px` en los demás; acaba con `-150px` en los cuatro. `hideOut`: al revés; desaparece hacia esa dirección.
- `stretchIn`: `scaleX(0)` o `scaleY(0)` → 1 con `transformOrigin` en el lado de partida. `squashOut`: de 1 a 0 hacia esa dirección.
- `flashIn`: `o 0, brightness(1 + strength)` → `o 1` en 30 % → `brightness(1)`.
- `zoomOut`: `scale(s)`, o 0. `spinOut`: `rotate(angle) scale(0.65)`, o 0. `flipOut`: `rotateX(angle)`, o 0. `fallOut`: `translateY(d)`, o 1 hasta 70 % y luego 0.
- `float`: diagonal = `translate(0.7d, -0.7d)`; horizontal = `translate(d, 0)`.
- `pendulum`: `transformOrigin: 50% 0%`; 0 → 25 % `-angle` (`ease-out`) → 75 % `angle` (`ease-in-out`) → 0 (`ease-in`).
- `orbit`: 17 puntos lineales de `translate(±r·sin t, r·(cos t − 1))`; empieza en reposo.
- `jelly`: `scale(1+s, 1-s)` 30 % → `scale(1-0.6s, 1+0.6s)` 50 % → `scale(1+0.3s, 1-0.3s)` 70 % → 1.
- `attention`: 10–20 % `scale(1 - s/2) rotate(-s/2)`; 30–90 % `scale(1 + s)` alternando `rotate(±s/2)` cada 10 %; 100 % reposo. Grados = mitad del porcentaje.
- `spin3d`, `spinSlow`, `hueCycle`, `rainbow`: lineales, vuelta completa. `rainbow` anima `floodColor` por `hsl(0..360 100% 60%)` cada 60°.
- `glow`: `floodOpacity` min → max → min. `neonFlicker` (× fuerza): 0 1 · 8 % 1 · 9 % 0,15 · 13 % 1 · 15 % 0,1 · 20 % 1 · 55 % 1 · 56 % 0,3 · 60 % 1 · 100 % 1. `blink`: `opacity` 1 → min → 1 en la capa `loop`.
- **Perspectiva:** `flipIn` y `flipOut`, `max(700, 0.65·alto)`; `flipSideIn` y `spin3d`, `max(700, 1.5·lado mayor)`. Así un elemento de 1920 px no pasa por detrás de la cámara.
- **Pausa:** la duración es ciclo + pausa; los `offset` se multiplican por `ciclo / (ciclo + pausa)` y el último fotograma se repite en 1.

- [ ] **Step 1: Escribir las pruebas**

```ts
const box = { width: 400, height: 200 };
test("toda animación produce fotogramas ordenados y vuelve al reposo", () => {
  const build = { entrance: entranceTrack, loop: loopTrack, light: (a: ReadAnimation) => lightTrack(a), exit: exitTrack };
  for (const phase of Object.keys(CATALOG) as AnimationPhase[]) for (const { id } of CATALOG[phase]) {
    const track = build[phase](readAnimation({ [phase]: id }), box);
    if (id === "none" || id === "steady") { assert.equal(track, null); continue; }
    const offsets = track!.keyframes.map((k) => k.offset as number);
    assert.equal(offsets[0], 0, id); assert.equal(offsets.at(-1), 1, id);
    assert.deepEqual(offsets, [...offsets].sort((a, b) => a - b), id);
    assert.ok(!JSON.stringify(track).match(/NaN|undefined/), id);
  }
});
test("la pausa alarga el ciclo sin cambiar el movimiento", () => {
  const t = loopTrack(readAnimation({ loop: "pulse", loopDurationMs: 1000, loopPauseMs: 3000 }), box)!;
  assert.equal(t.timing.duration, 4000);
  assert.deepEqual(t.keyframes.map((k) => k.offset), [0, 0.125, 0.25, 1]);
  assert.equal(t.keyframes[2].transform, t.keyframes[3].transform);
});
test("el bucle espera a la entrada", () => {
  const a = readAnimation({ entrance: "fadeIn", entranceDurationMs: 400, entranceDelayMs: 100, loop: "float" });
  assert.equal(loopTrack(a, box)!.timing.delay, 500);
  assert.equal(loopTrack(readAnimation({ loop: "float" }), box)!.timing.delay, 0);
});
test("lo antiguo conserva sus medidas", () => {
  const pop = entranceTrack(readAnimation({ entrance: "popIn", intensity: 2 }), box)!;
  assert.deepEqual(pop.keyframes.map((k) => k.transform), ["scale(0.3)", "scale(1.12)", "scale(1)"]);
});
test("un giro 3D ancho queda siempre delante de la cámara", () => {
  const t = loopTrack(readAnimation({ loop: "spin3d" }), { width: 1920, height: 200 })!;
  assert.match(String(t.keyframes[0].transform), /^perspective\(2880px\)/);
});
test("el brillo en reposo usa el mínimo del resplandor y nada si no hay brillo", () => {
  assert.deepEqual(readGlow(readAnimation({ light: "glow" })), { own: true, color: "#38bdf8", size: 16, strength: 0.35 });
  assert.equal(readGlow(readAnimation({ light: "blink" })), null);
});
```

- [ ] **Step 2:** `npm test` → falla porque `entranceTrack` no existe.
- [ ] **Step 3:** Implementar. Los números de los `transform` se redondean a 4 decimales.
- [ ] **Step 4:** `npm test` → todo pasa.
- [ ] **Step 5:** Commit `Build animation keyframes from the catalog`.

### Task 3: Reglas de animación de los grupos

**Files:** Create `src/lib/group-stage.ts`, `src/lib/group-stage.test.ts`; Modify `src/lib/groups.ts`; Test `src/lib/groups.test.ts`

**Interfaces — Consumes:** `getGroups` (piezas de arriba abajo), `getGroupBounds`, `readAnimation`. **Produces:**

```ts
export interface GroupStage {
  id: string;
  frame: { left: number; top: number; width: number; height: number };
  animation: ReadAnimation; // la de la pieza de más arriba
  visible: boolean;         // alguna pieza visible que no sea audio
  changedAt: number;        // cuándo apareció, se ocultó o se pulsó Probar; -Infinity = nada que reproducir
  exitMs: number;           // 0 si el grupo no tiene salida; si no, la salida más larga entre grupo y piezas
}
export interface GroupTrack { groups: Map<string, GroupStage>; visibleIds: Set<string> }
export function trackGroups(prev: GroupTrack | null, elements: BoardElement[], now: number): GroupTrack;
export function exitHoldMs(own: ReadAnimation, group: GroupStage | undefined): number;
```

Reglas de `changedAt`:
- Mismo grupo: `now` si cambia `visible` o el `triggerKey` de su animación; si no, el valor anterior.
- Grupo nuevo: `-Infinity` si alguna de sus piezas ya se veía en `prev.visibleIds`; si no, `now`.

`exitHoldMs`: `group.exitMs` si el grupo está oculto y tiene salida; si no, la duración de la salida propia, o 0 sin salida. El cuadro excluye los audios, salvo que todas las piezas lo sean, e incluye las ocultas.

- [ ] **Step 1: Escribir las pruebas** en `group-stage.test.ts`: `el(id, extra)` crea un rectángulo de 100×100 visible, `hide(elements, ...ids)` devuelve una copia con esos ocultos, y `g` es un grupo `a` (x 0) y `b` (x 200, encima) con `groupAnimation: { entrance: "fadeIn", exit: "popOut", exitDurationMs: 300 }`.

```ts
test("el centro no cuenta los audios y sí lo oculto", () => {
  const song = el("s", { type: "audio", x: 5000, groupId: "g" });
  const stage = trackGroups(null, [...g, song], 0).groups.get("g")!;
  assert.deepEqual(stage.frame, { left: 0, top: 0, width: 300, height: 100 });
  assert.deepEqual(trackGroups(null, [{ ...g[0], visible: false }, g[1]], 0).groups.get("g")!.frame, stage.frame);
});
test("solo cuenta aparecer u ocultarse del todo", () => {
  const all = trackGroups(null, g, 10);
  const half = trackGroups(all, hide(g, "a"), 20);
  const none = trackGroups(half, hide(g, "a", "b"), 30);
  const back = trackGroups(none, g, 40);
  const at = (t: GroupTrack) => t.groups.get("g")!.changedAt;
  assert.deepEqual([all, half, none, back].map(at), [10, 10, 30, 40]);
  assert.equal(none.groups.get("g")!.visible, false);
});
test("agrupar lo que ya se ve o recargar el tablero no repite la entrada", () => {
  const loose = trackGroups(null, g.map(({ groupId, ...rest }) => rest), 10);
  assert.equal(trackGroups(loose, g, 20).groups.get("g")!.changedAt, -Infinity);
  const first = trackGroups(null, g, 10);
  assert.equal(trackGroups(first, structuredClone(g), 20).groups.get("g")!.changedAt, 10);
  assert.equal(trackGroups(first, [...g, el("late", { groupId: "g" })], 20).groups.get("g")!.changedAt, 10);
});
test("probar repite la entrada del grupo", () => {
  const first = trackGroups(null, g, 10);
  const tried = g.map((e) => ({ ...e, groupAnimation: { ...e.groupAnimation, triggerKey: 5 } }));
  assert.equal(trackGroups(first, tried, 20).groups.get("g")!.changedAt, 20);
});
test("al ocultar el grupo todas esperan a la salida más larga", () => {
  const slow = { ...g[0], animation: { exit: "fadeOut", exitDurationMs: 900 } } as BoardElement;
  const shown = trackGroups(null, [slow, g[1]], 0);
  const hidden = trackGroups(shown, hide([slow, g[1]], "a", "b"), 1);
  const none = readAnimation(undefined);
  assert.equal(exitHoldMs(none, hidden.groups.get("g")), 900);
  assert.equal(exitHoldMs(none, shown.groups.get("g")), 0);
  assert.equal(exitHoldMs(readAnimation(slow.animation), undefined), 900);
});
test("sin salida de grupo cada pieza usa la suya", () => {
  const plain = g.map((e) => ({ ...e, groupAnimation: undefined, visible: false }));
  assert.equal(exitHoldMs(readAnimation(undefined), trackGroups(null, plain, 0).groups.get("g")), 0);
});
```

En `groups.test.ts`:

```ts
test("la animación del grupo se hereda, se quita y se copia", () => {
  const top = { loop: "float" } as const, low = { loop: "pulse" } as const;
  let s = groupElements(board("a", "b", "c", "d", "x"), ["a", "b"], "g1");
  assert.ok(s.every((e) => !e.groupAnimation));
  s = groupElements(s, ["c", "d"], "g2").map((e) =>
    e.groupId ? { ...e, groupAnimation: e.groupId === "g2" ? top : low } : e);
  const joined = groupElements(s, ["a", "b", "c", "d", "x"], "g3");
  assert.ok(joined.every((e) => e.groupAnimation?.loop === "float"));
  let n = 0;
  const copies = duplicateElements(joined, joined.map((e) => e.id), () => `n${++n}`, {});
  assert.ok(copies.every((e) => e.groupAnimation?.loop === "float"));
  assert.ok(ungroupElements(joined, "g3").every((e) => !("groupAnimation" in e)));
});
test("sacar piezas de un grupo animado no se lleva su animación", () => {
  const s = groupElements(board("a", "b", "c", "x"), ["a", "b", "c"], "g").map((e) =>
    e.groupId ? { ...e, groupAnimation: { loop: "float" as const } } : e);
  const next = groupElements(s, ["a", "x"], "h").filter((e) => e.groupId === "h");
  assert.ok(next.length === 2 && next.every((e) => !("groupAnimation" in e)));
});
```

- [ ] **Step 2:** `npm test` → fallan las nuevas.
- [ ] **Step 3:** Implementar. Solo hereda de grupos que entran enteros. `withoutGroup` borra también `groupAnimation`.
- [ ] **Step 4:** `npm test` → todo pasa.
- [ ] **Step 5:** Commit `Track when each group appears and what it plays`.

### Task 4: Reproducción en el tablero y en OBS

**Files:** Create `src/components/useElementAnimation.ts`; Modify `src/components/StageElement.tsx`, `src/components/BoardEditor.tsx`, `src/components/ObsStageClient.tsx`, `src/lib/animations.ts`, `src/app/globals.css`

**Interfaces — Consumes:** Tareas 1–3. **Produces:**

```ts
// StageElement += group?: GroupStage; previewExit?: { scope: "own" | "group"; key: number }
export function useGroupStages(elements: BoardElement[]): Map<string, GroupStage>; // id de grupo → grupo
export function useElementAnimation(input: {
  element: BoardElement; group?: GroupStage; mode: "editor" | "obs" | "thumbnail";
  previewExit?: { scope: "own" | "group"; key: number };
}): { shown: boolean; glow: Glow | null; refs: { groupPhase; groupLoop; phase; loop; flood } };
```

**Capas**, de fuera adentro; existen siempre, también sin grupo:

1. `groupPhase`: `absolute`, `zIndex` del elemento, `pointer-events: none`, en el cuadro del grupo (sin grupo: 0, 0, 0×0).
2. `groupLoop`: ocupa todo el anterior, `pointer-events: none`.
3. El contenedor actual (`data-element-id`, giro, opacidad, clics), con `left/top` restando el origen del cuadro y sin `zIndex`.
4. `phase`: ocupa el contenedor. 5. `loop`: dentro, con el `filter` del brillo y el contenido actual, sin `key`.

**Reglas de reproducción:**
- Todo en `useLayoutEffect`, para que no se vea un fotograma sin animar. Cada efecto cancela las animaciones que creó.
- **Entrada propia:** al montar visible, al pasar a visible y al cambiar `triggerKey`. Cambiar otros ajustes no la repite.
- **Bucles propios:** `startTime` = inicio de la última entrada propia. Al cambiar un ajuste se recrean con ese mismo `startTime`, sin salto de ritmo.
- **Bucles y luz del grupo:** `startTime = 0`, el reloj de la página, sin `delay`.
- **Entrada y salida del grupo:** `startTime = changedAt`; no se reproducen si es `-Infinity`. Una pieza que llega tarde encuentra la entrada ya acabada.
- **Luz:** la propia si no es "none"; si no, la del grupo.
- **Salida:** solo en `mode="obs"`. `shown` sigue en `true` durante `exitHoldMs` y el elemento no se desmonta. Volver a mostrarlo cancela la salida y el temporizador. Sin salida, `shown` pasa a `false` antes de pintar.
- **`previewExit`:** reproduce la salida propia o la del grupo con `fill: "none"` cuando cambia `key`.

**Brillo:** un `<filter>` por elemento, `colorInterpolationFilters="sRGB"`: `feGaussianBlur` (`stdDeviation = size`) de `SourceGraphic` (colores propios) o `SourceAlpha` (un color) → `feFlood` con `flood-opacity = strength` → `feComposite operator="in"` (propios: el desenfoque dentro del color; un color: al revés) → `feMerge` con el original encima. Margen de la zona del filtro: `3·size + 4·strokeWidth + 50` px por lado, en fracciones de la caja.

- [ ] **Step 1:** Antes de tocar nada, copiar `.data` fuera del proyecto. Con la versión actual, guardar capturas del tablero de prueba (un elemento por animación antigua, a la mitad de la entrada y del bucle) y el tiempo por fotograma con 20 elementos animados.
- [ ] **Step 2:** Implementar el hook y las capas. `useGroupStages` guarda el resultado anterior en un `ref` y usa `document.timeline.currentTime ?? 0`. Borradores y miniaturas no reciben `group`.
- [ ] **Step 3:** Retirar los `@keyframes ob*`, `--anim-amp` y `buildAnimationStyle`. `grep -rn "anim-amp\|obFade\|buildAnimationStyle" src` → sin resultados.
- [ ] **Step 4:** `npm test && npx tsc --noEmit` → sin errores.
- [ ] **Step 5: Comprobar en el navegador**, leyendo medidas con `getAnimations()`:
  - Las animaciones antiguas coinciden con las capturas, salvo el resplandor.
  - Grupo de tres piezas giradas con péndulo, giro 3D, "Llamar la atención" y entrada con rodar: las distancias entre centros, divididas por la escala del grupo, varían menos de 0,5 px (el giro 3D se compara por su matriz, igual en todas).
  - Un video en marcha mantiene el mismo nodo y `currentTime` no retrocede al agrupar, desagrupar, probar, cambiar ajustes y empezar la salida.
  - Ocultar y mostrar a mitad de la salida: queda visible, con opacidad 1 y sin animaciones de salida.
  - Clics, borrador, doble clic y orden de capas funcionan igual con piezas agrupadas y superpuestas.
  - Rojo, verde y azul en un mismo elemento brillan cada uno con su color; con "un color", todo brilla igual.
- [ ] **Step 6:** Commit `Play animations without remounting elements`.

### Task 5: Panel de animación

**Files:** Create `src/components/AnimationPanel.tsx`; Modify `src/components/StyleInspectorPanel.tsx`, `src/components/BoardEditor.tsx`, `src/lib/animations.ts`

**Interfaces — Consumes:** `CATALOG`, `readAnimation`, `pickAnimation`, `COMBINATIONS`, `previewExit`. **Produces:**

```ts
interface AnimationPanelProps {
  selectedElements: BoardElement[];
  group: { id: string; name: string; members: BoardElement[] } | null; // si la selección es un grupo entero
  canEdit: boolean;
  onBatchPatch: StyleInspectorPanelProps["onBatchPatch"];
  onGroup: () => void;
  onPreviewExit: (target: { scope: "own" | "group"; id: string }) => void;
}
```

- [ ] **Step 1:** Mover la pestaña a `AnimationPanel.tsx` y dibujarla desde `CATALOG`, según el esquema del diseño:
  - Cuatro bloques: Entrada, Movimiento, Luz, Salida. Con "none" no hay ajustes. Los deslizadores salen de `options`; `color` solo se ve con `colorMode: "one"`.
  - Duración 150–2000 ms (salida 150–1500), retraso 0–2000, ciclo 300–10000 y pausa 0–10000, paso 50 o 100. Sin curva si `fixedEasing`, sin ciclo si `noCycle`, sin pausa si `noPause`.
  - En "Resplandor", mover el mínimo por encima del máximo empuja el máximo, y al revés.
  - Con `colorMode: "own"`: "Las partes negras o muy oscuras casi no brillan."
  - Título: nombre del elemento, o `Grupo · N elementos` precedido del nombre del grupo.
- [ ] **Step 2:** Guardar. Un elemento: `animation`. Un grupo: `groupAnimation` en todas sus piezas, con un solo `onBatchPatch`. Siempre a partir de `readAnimation(actual)`. Elegir entrada, combinación o "Probar" pone `triggerKey: Date.now()`.
- [ ] **Step 3:** Varios elementos sin agrupar: "Agrúpalos para animarlos como una pieza." y botón "Agrupar". Botón "Ver salida" junto al nombre de la salida, que solo llama a `onPreviewExit`; el editor lo pasa como `previewExit` a esas piezas.
- [ ] **Step 4:** Retirar `ENTRANCE_ANIMATIONS`, `LOOP_ANIMATIONS`, `EXIT_ANIMATIONS` y `updateAnimationConfig` si ya no se usan. `npm test && npx tsc --noEmit` → sin errores.
- [ ] **Step 5: Comprobar en el navegador**, a 1440 y 1024 px:
  - Cada animación muestra solo sus ajustes y cambiarlos se ve al momento.
  - Un tablero antiguo con intensidad 1,5 se abre sin guardar nada; al mover un ajuste se guarda sin `intensity` y no salta.
  - Un arrastre de deslizador es un solo Ctrl+Z, también en un grupo. Desagrupar y deshacer recupera la animación.
  - Las 6 combinaciones no cambian colores ni estilo. Los presets de estilo siguen funcionando.
  - Solo lectura: todo desactivado y "Ver salida" disponible. Teclado y nombres accesibles en todos los controles.
- [ ] **Step 6:** Commit `Edit every animation setting from one panel`.

### Task 6: Comprobación completa

**Files:** Modify `README.md` si menciona las animaciones antiguas.

- [ ] **Step 1:** `npm test`, `npx tsc --noEmit` y `npm run build` → sin errores.
- [ ] **Step 2:** Dos editores y OBS a la vez, con la versión de producción:
  - Ocultar y mostrar un grupo entero: todas las piezas salen y entran juntas en OBS, y ninguna desaparece antes.
  - Ocultar y mostrar una pieza: solo se anima esa, y al volver sigue el ritmo del grupo.
  - Los dos cambian la animación del grupo a la vez: tras 15 s, editores, OBS y lo guardado coinciden.
  - Una sincronización periódica (12 s) no repite entradas ni corta bucles.
- [ ] **Step 3:** Tiempo por fotograma con 10 brillos de 40 px y con un grupo de 20 piezas, comparado con el Step 1 de la Tarea 4. Si el trabajo de JavaScript por fotograma sube más de 2 ms, buscar la causa antes de seguir.
- [ ] **Step 4:** Restaurar `.data`, comprobar que es idéntica a la copia y cerrar los servidores propios.
- [ ] **Step 5:** Commit de lo que haya cambiado.

**Lo que solo puede comprobar Oscar:** la fluidez real en OBS y el comportamiento en su Supabase.
