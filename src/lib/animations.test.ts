import assert from "node:assert/strict";
import test from "node:test";
import {
  CATALOG,
  COMBINATIONS,
  entranceTrack,
  exitTrack,
  lightTrack,
  loopTrack,
  pickAnimation,
  readAnimation,
  readGlow,
  type AnimationPhase,
} from "./animations.ts";

test("el catálogo tiene lo acordado, sin repetidos", () => {
  const count = (p: AnimationPhase) => CATALOG[p].length - 1;
  assert.deepEqual(
    [count("entrance"), count("exit"), count("loop"), count("light")],
    [16, 13, 12, 6]
  );
  for (const list of Object.values(CATALOG)) {
    assert.equal(list[0].id, "none");
    assert.equal(new Set(list.map((a) => a.id)).size, list.length);
  }
});

test("la intensidad antigua se traduce y siempre cabe en los límites", () => {
  const read = readAnimation;
  assert.equal(read({ entrance: "slideUp", intensity: 2 }).entranceOptions.distance, 96);
  assert.equal(read({ entrance: "popIn", intensity: 2 }).entranceOptions.scale, 30);
  assert.equal(read({ loop: "float" }).loopOptions.distance, 10);
  for (const list of Object.values(CATALOG)) {
    for (const a of list) {
      for (const o of a.options) {
        if (o.kind !== "range" || !o.fromIntensity) continue;
        assert.ok(Math.abs(o.fromIntensity(1) - o.initial) < 1e-9, `${a.id}.${o.key}`);
        for (const amp of [0.3, 1, 2]) {
          const v = o.fromIntensity(amp);
          assert.ok(v >= o.min && v <= o.max, `${a.id}.${o.key}`);
        }
      }
    }
  }
});

test("resplandor y ciclo cromático antiguos pasan a luz", () => {
  const glow = readAnimation({ loop: "glowPulse", loopDurationMs: 2600, intensity: 1.5 });
  assert.deepEqual([glow.loop, glow.light, glow.lightDurationMs], ["none", "glow", 2600]);
  assert.deepEqual(glow.lightOptions, {
    colorMode: "one",
    color: "#38bdf8",
    size: 24,
    min: 35,
    max: 90,
  });
  assert.equal(readAnimation({ loop: "rainbowHue" }).light, "hueCycle");
});

test("leer lo ya leído no cambia nada", () => {
  for (const c of [
    { loop: "glowPulse", intensity: 2 },
    { entrance: "zoomBounce", intensity: 0.5, triggerKey: 3 },
    undefined,
  ] as const) {
    const once = readAnimation(c);
    assert.deepEqual(readAnimation(once), once);
    assert.ok(!("intensity" in once));
  }
});

test("lo desconocido es ninguna y lo que se sale se recorta", () => {
  const bad = readAnimation({
    entrance: "futura",
    light: "glow",
    lightOptions: { size: 900, min: "x", colorMode: "otro", extra: 1 },
    loopPauseMs: -5,
    exitEasing: "raro",
  } as never);
  assert.equal(bad.entrance, "none");
  assert.equal(bad.lightOptions.size, 40);
  assert.equal(bad.lightOptions.min, 35);
  assert.equal(bad.lightOptions.colorMode, "own");
  assert.ok(!("extra" in bad.lightOptions));
  assert.equal(bad.loopPauseMs, 0);
  assert.equal(bad.exitEasing, "cubic-bezier(0.23, 1, 0.32, 1)");
});

test("cambiar de animación pone sus valores iniciales y conserva los tiempos", () => {
  const next = pickAnimation(
    { loop: "float", loopDurationMs: 900, loopPauseMs: 500, loopOptions: { distance: 80 } },
    "loop",
    "bounce"
  );
  assert.deepEqual(
    [next.loop, next.loopDurationMs, next.loopPauseMs, next.loopOptions],
    ["bounce", 900, 500, { distance: 16 }]
  );
});

test("elegir una luz nueva sobre la antigua usa los colores del elemento", () => {
  const next = pickAnimation({ loop: "glowPulse", intensity: 2 }, "light", "steady");
  assert.equal(next.lightOptions?.colorMode, "own");
  assert.equal(next.loop, "none");
});

test("las combinaciones usan los colores del elemento", () => {
  assert.equal(COMBINATIONS.length, 6);
  for (const c of COMBINATIONS) {
    const read = readAnimation(c.animation);
    assert.notEqual(read.lightOptions.colorMode, "one");
    // A misspelled id would be read as "none"
    for (const phase of ["entrance", "loop", "light", "exit"] as const) {
      assert.equal(read[phase], c.animation[phase] ?? "none", `${c.id}.${phase}`);
    }
  }
});

test("la intensidad traducida no deja decimales largos", () => {
  assert.equal(readAnimation({ loop: "pulse", intensity: 1.1 }).loopOptions.growth, 7.7);
});

const box = { width: 400, height: 200 };

test("toda animación produce fotogramas ordenados y completos", () => {
  const build = { entrance: entranceTrack, loop: loopTrack, light: lightTrack, exit: exitTrack };
  for (const phase of Object.keys(CATALOG) as AnimationPhase[]) {
    for (const { id } of CATALOG[phase]) {
      const track = build[phase](readAnimation({ [phase]: id }), box);
      if (id === "none" || id === "steady") {
        assert.equal(track, null);
        continue;
      }
      const offsets = track!.keyframes.map((k) => k.offset as number);
      assert.equal(offsets[0], 0, id);
      assert.equal(offsets.at(-1), 1, id);
      assert.deepEqual(offsets, [...offsets].sort((a, b) => a - b), id);
      assert.ok(!/NaN|undefined/.test(JSON.stringify(track)), id);
    }
  }
});

test("la pausa alarga el ciclo sin cambiar el movimiento", () => {
  const t = loopTrack(
    readAnimation({ loop: "pulse", loopDurationMs: 1000, loopPauseMs: 3000 }),
    box
  )!;
  assert.equal(t.timing.duration, 4000);
  assert.deepEqual(t.keyframes.map((k) => k.offset), [0, 0.125, 0.25, 1]);
  assert.equal(t.keyframes[2].transform, t.keyframes[3].transform);
});

test("el bucle espera a la entrada", () => {
  const a = readAnimation({
    entrance: "fadeIn",
    entranceDurationMs: 400,
    entranceDelayMs: 100,
    loop: "float",
    light: "glow",
  });
  assert.equal(loopTrack(a, box)!.timing.delay, 500);
  assert.equal(lightTrack(a)!.timing.delay, 500);
  assert.equal(loopTrack(readAnimation({ loop: "float" }), box)!.timing.delay, 0);
});

test("lo antiguo conserva sus medidas", () => {
  const pop = entranceTrack(readAnimation({ entrance: "popIn", intensity: 2 }), box)!;
  assert.deepEqual(
    pop.keyframes.map((k) => k.transform),
    ["scale(0.3)", "scale(1.12)", "scale(1)"]
  );
  const beat = loopTrack(readAnimation({ loop: "heartbeat" }), box)!;
  assert.deepEqual(
    beat.keyframes.map((k) => [k.offset, k.transform]),
    [
      [0, "scale(1)"],
      [0.14, "scale(1.12)"],
      [0.28, "scale(1)"],
      [0.42, "scale(1.08)"],
      [0.7, "scale(1)"],
      [1, "scale(1)"],
    ]
  );
});

test("un giro 3D ancho queda siempre delante de la cámara", () => {
  const t = loopTrack(readAnimation({ loop: "spin3d" }), { width: 1920, height: 200 })!;
  assert.match(String(t.keyframes[0].transform), /^perspective\(2880px\)/);
});

test("el brillo en reposo usa el mínimo del resplandor y nada si no hay brillo", () => {
  assert.deepEqual(readGlow(readAnimation({ light: "glow" })), {
    own: true,
    color: "#38bdf8",
    size: 16,
    strength: 0.35,
  });
  assert.equal(readGlow(readAnimation({ light: "blink" })), null);
  assert.equal(readGlow(readAnimation(undefined)), null);
});

test("revelar no corta el texto que se sale por arriba o por abajo", () => {
  const clips = (direction: string) =>
    entranceTrack(
      readAnimation({ entrance: "revealIn", entranceOptions: { direction } }),
      box
    )!.keyframes.map((k) => k.clipPath);
  assert.deepEqual(clips("right"), [
    "inset(-2000px calc(100% + 150px) -2000px -150px)",
    "inset(-2000px -150px -2000px -150px)",
  ]);
  assert.deepEqual(clips("up"), [
    "inset(calc(100% + 150px) -2000px -150px -2000px)",
    "inset(-150px -2000px -150px -2000px)",
  ]);
});
