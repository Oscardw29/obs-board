import type React from "react";
import type {
  AnimationEasing,
  AnimationOptions,
  ElementAnimationConfig,
  EntranceAnimation,
  ExitAnimation,
  LightAnimation,
  LoopAnimation,
  StylePreset,
} from "@/types/board";

export const ENTRANCE_ANIMATIONS: Array<{
  id: EntranceAnimation;
  label: string;
}> = [
  { id: "none", label: "Sin entrada" },
  { id: "fadeIn", label: "Desvanecer" },
  { id: "popIn", label: "Pop elástico" },
  { id: "slideUp", label: "Deslizar arriba" },
  { id: "slideDown", label: "Deslizar abajo" },
  { id: "slideLeft", label: "Desde derecha" },
  { id: "slideRight", label: "Desde izquierda" },
  { id: "zoomBounce", label: "Zoom rebote" },
  { id: "spinIn", label: "Giro suave" },
  { id: "blurIn", label: "Enfoque" },
  { id: "flipIn", label: "Volteo 3D" },
];

export const LOOP_ANIMATIONS: Array<{ id: LoopAnimation; label: string }> = [
  { id: "none", label: "Sin bucle" },
  { id: "float", label: "Flotar" },
  { id: "pulse", label: "Pulso" },
  { id: "glowPulse", label: "Resplandor" },
  { id: "wiggle", label: "Oscilar" },
  { id: "spinSlow", label: "Rotación continua" },
  { id: "bounce", label: "Rebote" },
  { id: "shake", label: "Vibrar" },
  { id: "heartbeat", label: "Latido" },
  { id: "rainbowHue", label: "Ciclo cromático" },
];

export const EXIT_ANIMATIONS: Array<{ id: ExitAnimation; label: string }> = [
  { id: "none", label: "Sin salida" },
  { id: "fadeOut", label: "Desvanecer" },
  { id: "popOut", label: "Encoger" },
  { id: "slideUpOut", label: "Salir arriba" },
  { id: "slideDownOut", label: "Salir abajo" },
  { id: "slideLeftOut", label: "Salir izquierda" },
  { id: "slideRightOut", label: "Salir derecha" },
  { id: "blurOut", label: "Desenfoque" },
];

export const EASING_OPTIONS: Array<{ id: AnimationEasing; label: string }> = [
  { id: "cubic-bezier(0.23, 1, 0.32, 1)", label: "Suave Pro" },
  { id: "cubic-bezier(0.34, 1.56, 0.64, 1)", label: "Rebote" },
  { id: "ease-out", label: "Ease Out" },
  { id: "ease-in-out", label: "Simétrico" },
  { id: "linear", label: "Lineal" },
];

export type AnimationPhase = "entrance" | "loop" | "light" | "exit";

export type OptionSpec =
  | {
      kind: "range";
      key: string;
      label: string;
      min: number;
      max: number;
      step: number;
      unit: string;
      initial: number;
      /** Value for a board saved when all animations shared one intensity. */
      fromIntensity?: (amp: number) => number;
    }
  | {
      kind: "choice";
      key: string;
      label: string;
      choices: Array<{ value: string; label: string }>;
      initial: string;
    }
  | { kind: "color"; key: string; label: string; initial: string };

export interface AnimationSpec {
  id: string;
  label: string;
  options: OptionSpec[];
  /** The motion has its own curve, so there is none to choose. */
  fixedEasing?: true;
  noCycle?: true;
  noPause?: true;
}

function range(
  key: string,
  label: string,
  [min, max, step]: [number, number, number],
  unit: string,
  initial: number,
  fromIntensity?: (amp: number) => number
): OptionSpec {
  return { kind: "range", key, label, min, max, step, unit, initial, fromIntensity };
}

function choice(
  key: string,
  label: string,
  choices: Record<string, string>
): OptionSpec {
  return {
    kind: "choice",
    key,
    label,
    choices: Object.entries(choices).map(([value, text]) => ({ value, label: text })),
    initial: Object.keys(choices)[0],
  };
}

const distance = (initial: number, scaled = true) =>
  range("distance", "Distancia", [10, 600, 1], "px", initial, scaled ? (a) => initial * a : undefined);
const longFall = (initial: number) =>
  range("distance", "Distancia", [50, 1200, 10], "px", initial);
const turnAngle = (initial: number, scaled = false) =>
  range("angle", "Ángulo", [10, 720, 5], "°", initial, scaled ? (a) => initial * a : undefined);
const flipAngle = (scaled = false) =>
  range("angle", "Ángulo", [10, 180, 1], "°", 75, scaled ? (a) => 75 * a : undefined);
const swingAngle = (initial: number, scaled = false) =>
  range("angle", "Ángulo", [0.5, 45, 0.5], "°", initial, scaled ? (a) => initial * a : undefined);
const blur = (initial: number, scaled = false) =>
  range("blur", "Desenfoque", [1, 40, 1], "px", initial, scaled ? (a) => initial * a : undefined);
const growth = (initial: number) =>
  range("growth", "Crecimiento", [1, 60, 1], "%", initial, (a) => initial * a);
const strength = (initial: number) =>
  range("strength", "Fuerza", [1, 30, 1], "%", initial);
const towards = choice("direction", "Dirección", {
  right: "Hacia la derecha",
  left: "Hacia la izquierda",
  up: "Hacia arriba",
  down: "Hacia abajo",
});
const turn = choice("turn", "Sentido", { cw: "Horario", ccw: "Antihorario" });
const colorMode = choice("colorMode", "Color", {
  own: "Colores del elemento",
  one: "Un color",
});
const glowColor: OptionSpec = {
  kind: "color",
  key: "color",
  label: "Color del brillo",
  initial: "#38bdf8",
};
const glowSize = range("size", "Tamaño", [4, 40, 1], "px", 16, (a) => 16 * a);
const glowStrength = (initial: number) =>
  range("strength", "Brillo", [5, 100, 1], "%", initial);

/** Every animation, with its settings. The first one of each phase is "none". */
export const CATALOG: Record<AnimationPhase, AnimationSpec[]> = {
  entrance: [
    { id: "none", label: "Sin entrada", options: [] },
    { id: "fadeIn", label: "Desvanecer", options: [] },
    {
      id: "popIn",
      label: "Pop elástico",
      options: [range("scale", "Tamaño inicial", [5, 95, 1], "%", 65, (a) => 100 - 35 * a)],
    },
    {
      id: "zoomBounce",
      label: "Zoom rebote",
      options: [
        range("scale", "Tamaño inicial", [5, 95, 1], "%", 40),
        range("bounce", "Rebote", [0, 40, 1], "%", 12, (a) => 12 * a),
      ],
    },
    { id: "slideUp", label: "Deslizar arriba", options: [distance(48)] },
    { id: "slideDown", label: "Deslizar abajo", options: [distance(48)] },
    { id: "slideLeft", label: "Desde derecha", options: [distance(56)] },
    { id: "slideRight", label: "Desde izquierda", options: [distance(56)] },
    { id: "spinIn", label: "Giro suave", options: [turnAngle(140, true)] },
    { id: "rollIn", label: "Rodar", options: [turnAngle(360)] },
    { id: "blurIn", label: "Enfoque", options: [blur(14, true)] },
    { id: "flipIn", label: "Volteo 3D", options: [flipAngle(true)] },
    { id: "flipSideIn", label: "Volteo lateral", options: [flipAngle()] },
    { id: "dropIn", label: "Caída con rebote", options: [longFall(300)], fixedEasing: true },
    { id: "revealIn", label: "Revelar", options: [towards] },
    { id: "stretchIn", label: "Estirar", options: [towards] },
    {
      id: "flashIn",
      label: "Destello",
      options: [range("strength", "Fuerza de la luz", [50, 500, 10], "%", 250)],
    },
  ],
  loop: [
    { id: "none", label: "Sin bucle", options: [] },
    {
      id: "float",
      label: "Flotar",
      options: [
        range("distance", "Distancia", [2, 100, 1], "px", 10, (a) => 10 * a),
        choice("direction", "Dirección", {
          vertical: "Vertical",
          horizontal: "Horizontal",
          diagonal: "Diagonal",
        }),
      ],
    },
    {
      id: "bounce",
      label: "Rebote",
      options: [range("distance", "Altura", [2, 200, 1], "px", 16, (a) => 16 * a)],
    },
    {
      id: "shake",
      label: "Vibrar",
      options: [
        range("distance", "Distancia", [1, 40, 1], "px", 5, (a) => 5 * a),
        choice("direction", "Dirección", {
          horizontal: "Horizontal",
          vertical: "Vertical",
        }),
      ],
    },
    { id: "wiggle", label: "Oscilar", options: [swingAngle(4.5, true)] },
    { id: "pulse", label: "Pulso", options: [growth(7)] },
    { id: "heartbeat", label: "Latido", options: [growth(12)] },
    { id: "spinSlow", label: "Rotación continua", options: [turn] },
    { id: "pendulum", label: "Péndulo", options: [swingAngle(8)] },
    {
      id: "orbit",
      label: "Órbita",
      options: [range("radius", "Radio", [2, 100, 1], "px", 12), turn],
    },
    { id: "jelly", label: "Gelatina", options: [strength(10)] },
    {
      id: "spin3d",
      label: "Giro 3D",
      options: [choice("axis", "Eje", { y: "Vertical", x: "Horizontal" }), turn],
    },
    { id: "attention", label: "Llamar la atención", options: [strength(8)] },
  ],
  light: [
    { id: "none", label: "Sin luz", options: [] },
    {
      id: "glow",
      label: "Resplandor",
      options: [
        colorMode,
        glowColor,
        glowSize,
        range("min", "Brillo mínimo", [0, 100, 1], "%", 35),
        range("max", "Brillo máximo", [0, 100, 1], "%", 90),
      ],
    },
    {
      id: "steady",
      label: "Brillo fijo",
      options: [colorMode, glowColor, glowSize, glowStrength(80)],
      noCycle: true,
      noPause: true,
    },
    {
      id: "neonFlicker",
      label: "Neón averiado",
      options: [colorMode, glowColor, glowSize, glowStrength(80)],
    },
    {
      id: "rainbow",
      label: "Brillo arcoíris",
      options: [glowSize, glowStrength(90)],
      noPause: true,
    },
    {
      id: "blink",
      label: "Aparecer y desaparecer",
      options: [range("min", "Opacidad mínima", [0, 95, 1], "%", 20)],
    },
    { id: "hueCycle", label: "Ciclo cromático", options: [], noPause: true },
  ],
  exit: [
    { id: "none", label: "Sin salida", options: [] },
    { id: "fadeOut", label: "Desvanecer", options: [] },
    {
      id: "popOut",
      label: "Encoger",
      options: [range("scale", "Tamaño final", [5, 95, 1], "%", 70)],
    },
    {
      id: "zoomOut",
      label: "Acercar y desaparecer",
      options: [range("scale", "Tamaño final", [105, 300, 1], "%", 140)],
    },
    { id: "slideUpOut", label: "Salir arriba", options: [distance(48)] },
    { id: "slideDownOut", label: "Salir abajo", options: [distance(48)] },
    { id: "slideLeftOut", label: "Salir izquierda", options: [distance(56)] },
    { id: "slideRightOut", label: "Salir derecha", options: [distance(56)] },
    { id: "spinOut", label: "Girar", options: [turnAngle(140)] },
    { id: "blurOut", label: "Desenfoque", options: [blur(12)] },
    { id: "flipOut", label: "Volteo 3D", options: [flipAngle()] },
    { id: "fallOut", label: "Caer", options: [longFall(600)] },
    { id: "hideOut", label: "Ocultar", options: [towards] },
    { id: "squashOut", label: "Aplastar", options: [towards] },
  ],
};

export const TIME_LIMITS = {
  entranceDurationMs: { min: 120, max: 10000, initial: 450 },
  entranceDelayMs: { min: 0, max: 10000, initial: 0 },
  loopDurationMs: { min: 300, max: 10000, initial: 2400 },
  loopPauseMs: { min: 0, max: 10000, initial: 0 },
  lightDurationMs: { min: 300, max: 10000, initial: 2400 },
  lightPauseMs: { min: 0, max: 10000, initial: 0 },
  exitDurationMs: { min: 120, max: 10000, initial: 320 },
} as const;

type TimeKey = keyof typeof TIME_LIMITS;

/** An animation with every setting present, valid and in the current format. */
export type ReadAnimation = Required<
  Omit<ElementAnimationConfig, "intensity" | "triggerKey">
> & { triggerKey?: number };

export function findAnimation(phase: AnimationPhase, id: unknown): AnimationSpec {
  return CATALOG[phase].find((a) => a.id === id) ?? CATALOG[phase][0];
}

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function readOptions(
  spec: AnimationSpec,
  saved: AnimationOptions | undefined,
  intensity: number
): AnimationOptions {
  const options: AnimationOptions = {};
  for (const o of spec.options) {
    const value = saved?.[o.key];
    if (o.kind === "range") {
      const fallback = o.fromIntensity
        ? Math.round(o.fromIntensity(intensity) * 100) / 100
        : o.initial;
      options[o.key] = clampNumber(value, o.min, o.max, fallback);
    } else if (o.kind === "choice") {
      options[o.key] = o.choices.some((c) => c.value === value) ? value! : o.initial;
    } else {
      options[o.key] = typeof value === "string" ? value : o.initial;
    }
  }
  return options;
}

/** Reads any saved animation, translating what older versions wrote. */
export function readAnimation(
  config: ElementAnimationConfig | undefined
): ReadAnimation {
  let c = config ?? {};
  if (c.loop === "glowPulse" || c.loop === "rainbowHue") {
    const isGlow = c.loop === "glowPulse";
    c = {
      ...c,
      loop: "none",
      light: isGlow ? "glow" : "hueCycle",
      lightDurationMs: c.loopDurationMs,
      lightOptions: isGlow ? { colorMode: "one" } : undefined,
    };
  }
  const intensity = clampNumber(c.intensity, 0.3, 2, 1);
  const time = (key: TimeKey) => {
    const { min, max, initial } = TIME_LIMITS[key];
    return clampNumber(c[key], min, max, initial);
  };
  const easing = (value: AnimationEasing | undefined) =>
    EASING_OPTIONS.find((e) => e.id === value)?.id ?? EASING_OPTIONS[0].id;
  const entrance = findAnimation("entrance", c.entrance);
  const loop = findAnimation("loop", c.loop);
  const light = findAnimation("light", c.light);
  const exit = findAnimation("exit", c.exit);

  return {
    entrance: entrance.id as EntranceAnimation,
    entranceDurationMs: time("entranceDurationMs"),
    entranceDelayMs: time("entranceDelayMs"),
    entranceEasing: easing(c.entranceEasing),
    entranceOptions: readOptions(entrance, c.entranceOptions, intensity),
    loop: loop.id as LoopAnimation,
    loopDurationMs: time("loopDurationMs"),
    loopPauseMs: time("loopPauseMs"),
    loopOptions: readOptions(loop, c.loopOptions, intensity),
    light: light.id as LightAnimation,
    lightDurationMs: time("lightDurationMs"),
    lightPauseMs: time("lightPauseMs"),
    lightOptions: readOptions(light, c.lightOptions, intensity),
    exit: exit.id as ExitAnimation,
    exitDurationMs: time("exitDurationMs"),
    exitEasing: easing(c.exitEasing),
    exitOptions: readOptions(exit, c.exitOptions, intensity),
    ...(c.triggerKey !== undefined && { triggerKey: c.triggerKey }),
  };
}

/** Changes one animation: its own settings start over, the times stay. */
export function pickAnimation(
  config: ElementAnimationConfig | undefined,
  phase: AnimationPhase,
  id: string
): ReadAnimation {
  return readAnimation({
    ...readAnimation(config),
    [phase]: id,
    [`${phase}Options`]: undefined,
  });
}

export const COMBINATIONS: Array<{
  id: string;
  name: string;
  animation: ElementAnimationConfig;
}> = [
  {
    id: "live",
    name: "Marcador en vivo",
    animation: { entrance: "slideDown", light: "steady", exit: "slideUpOut" },
  },
  {
    id: "alert",
    name: "Alerta",
    animation: {
      entrance: "zoomBounce",
      loop: "attention",
      loopDurationMs: 1000,
      loopPauseMs: 3000,
      light: "glow",
      exit: "popOut",
    },
  },
  {
    id: "elegant",
    name: "Título elegante",
    animation: { entrance: "revealIn", entranceDurationMs: 700, exit: "hideOut" },
  },
  {
    id: "neon",
    name: "Letrero de neón",
    animation: { entrance: "flashIn", light: "neonFlicker", exit: "fadeOut" },
  },
  {
    id: "sticker",
    name: "Pegatina",
    animation: { entrance: "popIn", loop: "wiggle", exit: "popOut" },
  },
  {
    id: "floating",
    name: "Flotante",
    animation: { entrance: "fadeIn", loop: "float", light: "glow", exit: "fadeOut" },
  },
];

export interface AnimationTrack {
  /** Layer that plays it: entrance and exit, loops, or the color of the glow. */
  target: "phase" | "loop" | "flood";
  keyframes: Keyframe[];
  timing: {
    duration: number;
    delay: number;
    iterations: number;
    fill: "none" | "backwards" | "forwards";
  };
}

export interface Box {
  width: number;
  height: number;
}

/** Time from 0 to 1, what it looks like then and, if it is special, the curve that follows. */
type Frame = [offset: number, look: Record<string, string | number>, easing?: string];

const n = (value: number) => Math.round(value * 10000) / 10000;
const scale = (x: number, y?: number) =>
  y === undefined ? `scale(${n(x)})` : `scale(${n(x)}, ${n(y)})`;
const rotate = (deg: number) => `rotate(${n(deg)}deg)`;
const shiftX = (px: number) => `translateX(${n(px)}px)`;
const shiftY = (px: number) => `translateY(${n(px)}px)`;

/** Far enough that no corner of the element ever passes behind the camera. */
function flip(axis: "X" | "Y", deg: number, box: Box, wide = true): string {
  const depth = Math.max(
    700,
    wide ? 1.5 * Math.max(box.width, box.height) : 0.65 * box.height
  );
  return `perspective(${n(depth)}px) rotate${axis}(${n(deg)}deg)`;
}

/** Room left around the element so that clipping never cuts its glow or strokes. */
const CLIP_ROOM = "-150px";
const CLIP_SHUT = "calc(100% + 150px)";
const SIDES = ["up", "right", "down", "left"];
const opposite = (side: unknown) => SIDES[(SIDES.indexOf(String(side)) + 2) % 4];

function clipFrom(side?: unknown): string {
  return `inset(${SIDES.map((s) => (s === side ? CLIP_SHUT : CLIP_ROOM)).join(" ")})`;
}

/** Flattened against one side. */
function squash(side: unknown, size: 0 | 1): Record<string, string> {
  const vertical = side === "up" || side === "down";
  return {
    transform: `scale${vertical ? "Y" : "X"}(${size})`,
    transformOrigin: { up: "50% 0%", down: "50% 100%", left: "0% 50%", right: "100% 50%" }[
      String(side)
    ]!,
  };
}

function entranceFrames(a: ReadAnimation, box: Box): Frame[] {
  const o = a.entranceOptions as Record<string, number>;
  const hiddenTo = (from: string, to: string): Frame[] => [
    [0, { opacity: 0, transform: from }],
    [1, { opacity: 1, transform: to }],
  ];
  switch (a.entrance) {
    case "fadeIn":
      return [[0, { opacity: 0 }], [1, { opacity: 1 }]];
    case "popIn": {
      const from = o.scale / 100;
      return [
        [0, { opacity: 0, transform: scale(from) }],
        [0.65, { opacity: 1, transform: scale(1 + ((1 - from) * 6) / 35) }],
        [1, { opacity: 1, transform: scale(1) }],
      ];
    }
    case "zoomBounce":
      return [
        [0, { opacity: 0, transform: scale(o.scale / 100) }],
        [0.55, { opacity: 1, transform: scale(1 + o.bounce / 100) }],
        [0.8, { transform: scale(1 - o.bounce / 300) }],
        [1, { opacity: 1, transform: scale(1) }],
      ];
    case "slideUp":
      return hiddenTo(shiftY(o.distance), shiftY(0));
    case "slideDown":
      return hiddenTo(shiftY(-o.distance), shiftY(0));
    case "slideLeft":
      return hiddenTo(shiftX(o.distance), shiftX(0));
    case "slideRight":
      return hiddenTo(shiftX(-o.distance), shiftX(0));
    case "spinIn":
      return hiddenTo(`${rotate(-o.angle)} scale(0.65)`, `${rotate(0)} scale(1)`);
    case "rollIn":
      return hiddenTo(`${shiftX(-160)} ${rotate(-o.angle)}`, `${shiftX(0)} ${rotate(0)}`);
    case "blurIn":
      return [
        [0, { opacity: 0, filter: `blur(${n(o.blur)}px)`, transform: scale(1.06) }],
        [1, { opacity: 1, filter: "blur(0px)", transform: scale(1) }],
      ];
    case "flipIn":
      return hiddenTo(flip("X", -o.angle, box, false), flip("X", 0, box, false));
    case "flipSideIn":
      return hiddenTo(flip("Y", -o.angle, box), flip("Y", 0, box));
    case "dropIn":
      return [
        [0, { opacity: 0, transform: shiftY(-o.distance) }, "ease-in"],
        [0.5, { opacity: 1, transform: shiftY(0) }, "ease-out"],
        [0.68, { transform: shiftY(-0.18 * o.distance) }, "ease-in"],
        [0.82, { transform: shiftY(0) }, "ease-out"],
        [0.92, { transform: shiftY(-0.05 * o.distance) }, "ease-in"],
        [1, { opacity: 1, transform: shiftY(0) }],
      ];
    case "revealIn":
      return [
        [0, { clipPath: clipFrom(a.entranceOptions.direction) }],
        [1, { clipPath: clipFrom() }],
      ];
    case "stretchIn": {
      const from = opposite(a.entranceOptions.direction);
      return [[0, squash(from, 0)], [1, squash(from, 1)]];
    }
    case "flashIn":
      return [
        [0, { opacity: 0, filter: `brightness(${n(1 + o.strength / 100)})` }],
        [0.3, { opacity: 1 }],
        [1, { opacity: 1, filter: "brightness(1)" }],
      ];
    default:
      return [];
  }
}

function exitFrames(a: ReadAnimation, box: Box): Frame[] {
  const o = a.exitOptions as Record<string, number>;
  const shownTo = (from: string, to: string): Frame[] => [
    [0, { opacity: 1, transform: from }],
    [1, { opacity: 0, transform: to }],
  ];
  switch (a.exit) {
    case "fadeOut":
      return [[0, { opacity: 1 }], [1, { opacity: 0 }]];
    case "popOut":
    case "zoomOut":
      return shownTo(scale(1), scale(o.scale / 100));
    case "slideUpOut":
      return shownTo(shiftY(0), shiftY(-o.distance));
    case "slideDownOut":
      return shownTo(shiftY(0), shiftY(o.distance));
    case "slideLeftOut":
      return shownTo(shiftX(0), shiftX(-o.distance));
    case "slideRightOut":
      return shownTo(shiftX(0), shiftX(o.distance));
    case "spinOut":
      return shownTo(`${rotate(0)} scale(1)`, `${rotate(o.angle)} scale(0.65)`);
    case "blurOut":
      return [
        [0, { opacity: 1, filter: "blur(0px)", transform: scale(1) }],
        [1, { opacity: 0, filter: `blur(${n(o.blur)}px)`, transform: scale(1.06) }],
      ];
    case "flipOut":
      return shownTo(flip("X", 0, box, false), flip("X", o.angle, box, false));
    case "fallOut":
      return [
        [0, { opacity: 1, transform: shiftY(0) }],
        [0.7, { opacity: 1 }],
        [1, { opacity: 0, transform: shiftY(o.distance) }],
      ];
    case "hideOut":
      return [
        [0, { clipPath: clipFrom() }],
        [1, { clipPath: clipFrom(opposite(a.exitOptions.direction)) }],
      ];
    case "squashOut":
      return [
        [0, squash(a.exitOptions.direction, 1)],
        [1, squash(a.exitOptions.direction, 0)],
      ];
    default:
      return [];
  }
}

function loopFrames(a: ReadAnimation, box: Box): Frame[] {
  const o = a.loopOptions as Record<string, number>;
  const { direction, turn: way, axis } = a.loopOptions;
  const sign = way === "ccw" ? -1 : 1;
  const at = (offset: number, transform: string, easing?: string): Frame => [
    offset,
    { transform },
    easing,
  ];
  switch (a.loop) {
    case "float": {
      const move = (d: number) =>
        direction === "diagonal"
          ? `translate(${n(0.7 * d)}px, ${n(-0.7 * d)}px)`
          : direction === "horizontal"
            ? shiftX(d)
            : shiftY(-d);
      return [at(0, move(0)), at(0.5, move(o.distance)), at(1, move(0))];
    }
    case "bounce":
      return [
        at(0, shiftY(0)),
        at(0.45, shiftY(-o.distance)),
        at(0.7, shiftY(-o.distance / 4)),
        at(1, shiftY(0)),
      ];
    case "shake": {
      const move = direction === "vertical" ? shiftY : shiftX;
      return [
        at(0, move(0)),
        at(0.2, move(-o.distance)),
        at(0.4, move(o.distance)),
        at(0.6, move(-0.8 * o.distance)),
        at(0.8, move(0.8 * o.distance)),
        at(1, move(0)),
      ];
    }
    case "wiggle":
      return [
        at(0, rotate(0)),
        at(0.25, rotate(-o.angle)),
        at(0.75, rotate(o.angle)),
        at(1, rotate(0)),
      ];
    case "pulse":
      return [at(0, scale(1)), at(0.5, scale(1 + o.growth / 100)), at(1, scale(1))];
    case "heartbeat":
      return [
        at(0, scale(1)),
        at(0.14, scale(1 + o.growth / 100)),
        at(0.28, scale(1)),
        at(0.42, scale(1 + o.growth / 150)),
        at(0.7, scale(1)),
        at(1, scale(1)),
      ];
    case "spinSlow":
      return [at(0, rotate(0), "linear"), at(1, rotate(360 * sign))];
    case "pendulum": {
      const hang = (offset: number, deg: number, easing?: string): Frame => [
        offset,
        { transform: rotate(deg), transformOrigin: "50% 0%" },
        easing,
      ];
      return [
        hang(0, 0, "ease-out"),
        hang(0.25, -o.angle, "ease-in-out"),
        hang(0.75, o.angle, "ease-in"),
        hang(1, 0),
      ];
    }
    case "orbit":
      return Array.from({ length: 17 }, (_, i) => {
        const t = (i / 16) * 2 * Math.PI;
        const x = sign * o.radius * Math.sin(t);
        const y = o.radius * (Math.cos(t) - 1);
        return at(i / 16, `translate(${n(x)}px, ${n(y)}px)`, "linear");
      });
    case "jelly": {
      const s = o.strength / 100;
      return [
        at(0, scale(1, 1)),
        at(0.3, scale(1 + s, 1 - s)),
        at(0.5, scale(1 - 0.6 * s, 1 + 0.6 * s)),
        at(0.7, scale(1 + 0.3 * s, 1 - 0.3 * s)),
        at(1, scale(1, 1)),
      ];
    }
    case "spin3d": {
      const side = axis === "x" ? "X" : "Y";
      return [
        at(0, flip(side, 0, box), "linear"),
        at(1, flip(side, 360 * sign, box)),
      ];
    }
    case "attention": {
      const s = o.strength / 100;
      const deg = o.strength / 2;
      const small = `${scale(1 - s / 2)} ${rotate(-deg)}`;
      const shakes = [3, 4, 5, 6, 7, 8, 9].map((i) =>
        at(i / 10, `${scale(1 + s)} ${rotate(i % 2 ? deg : -deg)}`)
      );
      const rest = `${scale(1)} ${rotate(0)}`;
      return [at(0, rest), at(0.1, small), at(0.2, small), ...shakes, at(1, rest)];
    }
    default:
      return [];
  }
}

function lightFrames(a: ReadAnimation): Frame[] {
  const o = a.lightOptions as Record<string, number>;
  switch (a.light) {
    case "glow":
      return [
        [0, { floodOpacity: n(o.min / 100) }],
        [0.5, { floodOpacity: n(o.max / 100) }],
        [1, { floodOpacity: n(o.min / 100) }],
      ];
    case "neonFlicker":
      return [
        [0, 1],
        [0.08, 1],
        [0.09, 0.15],
        [0.13, 1],
        [0.15, 0.1],
        [0.2, 1],
        [0.55, 1],
        [0.56, 0.3],
        [0.6, 1],
        [1, 1],
      ].map(([offset, power]) => [
        offset,
        { floodOpacity: n((power * o.strength) / 100) },
        "linear",
      ]);
    case "rainbow":
      return [0, 60, 120, 180, 240, 300, 360].map((hue) => [
        n(hue / 360),
        { floodColor: `hsl(${hue} 100% 60%)` },
        "linear",
      ]);
    case "blink":
      return [
        [0, { opacity: 1 }],
        [0.5, { opacity: n(o.min / 100) }],
        [1, { opacity: 1 }],
      ];
    case "hueCycle":
      return [
        [0, { filter: "hue-rotate(0deg)" }, "linear"],
        [1, { filter: "hue-rotate(360deg)" }],
      ];
    default:
      return [];
  }
}

/** The curve goes on every frame, so that it shapes each stretch as CSS does. */
function toKeyframes(frames: Frame[], easing: string, share = 1): Keyframe[] {
  const keyframes = frames.map(([offset, look, own]) => ({
    ...look,
    offset: n(offset * share),
    easing: own ?? easing,
  }));
  return share < 1
    ? [...keyframes, { ...keyframes[keyframes.length - 1], offset: 1 }]
    : keyframes;
}

function repeatTrack(
  target: AnimationTrack["target"],
  frames: Frame[],
  a: ReadAnimation,
  cycle: number,
  pause: number
): AnimationTrack | null {
  if (frames.length === 0) return null;
  return {
    target,
    keyframes: toKeyframes(frames, "ease-in-out", cycle / (cycle + pause)),
    timing: {
      duration: cycle + pause,
      delay: a.entrance === "none" ? 0 : a.entranceDelayMs + a.entranceDurationMs,
      iterations: Infinity,
      fill: "none",
    },
  };
}

export function entranceTrack(a: ReadAnimation, box: Box): AnimationTrack | null {
  if (a.entrance === "none") return null;
  return {
    target: "phase",
    keyframes: toKeyframes(entranceFrames(a, box), a.entranceEasing),
    timing: {
      duration: a.entranceDurationMs,
      delay: a.entranceDelayMs,
      iterations: 1,
      fill: "backwards",
    },
  };
}

export function exitTrack(a: ReadAnimation, box: Box): AnimationTrack | null {
  if (a.exit === "none") return null;
  return {
    target: "phase",
    keyframes: toKeyframes(exitFrames(a, box), a.exitEasing),
    timing: { duration: a.exitDurationMs, delay: 0, iterations: 1, fill: "forwards" },
  };
}

export function loopTrack(a: ReadAnimation, box: Box): AnimationTrack | null {
  return repeatTrack("loop", loopFrames(a, box), a, a.loopDurationMs, a.loopPauseMs);
}

export function lightTrack(a: ReadAnimation): AnimationTrack | null {
  const pause = findAnimation("light", a.light).noPause ? 0 : a.lightPauseMs;
  const target = a.light === "blink" || a.light === "hueCycle" ? "loop" : "flood";
  return repeatTrack(target, lightFrames(a), a, a.lightDurationMs, pause);
}

export interface Glow {
  /** Each part shines with its own color; otherwise all of it with `color`. */
  own: boolean;
  color: string;
  size: number;
  /** 0 to 1, while the light is not animating. */
  strength: number;
}

export function readGlow(a: ReadAnimation): Glow | null {
  const o = a.lightOptions as Record<string, number>;
  switch (a.light) {
    case "glow":
    case "steady":
    case "neonFlicker":
      return {
        own: a.lightOptions.colorMode === "own",
        color: String(a.lightOptions.color),
        size: o.size,
        strength: n((a.light === "glow" ? o.min : o.strength) / 100),
      };
    case "rainbow":
      return {
        own: false,
        color: "hsl(0 100% 60%)",
        size: o.size,
        strength: n(o.strength / 100),
      };
    default:
      return null;
  }
}

const ENTRANCE_KEYFRAMES: Partial<Record<EntranceAnimation, string>> = {
  none: "",
  fadeIn: "obFadeIn",
  popIn: "obPopIn",
  slideUp: "obSlideUp",
  slideDown: "obSlideDown",
  slideLeft: "obSlideLeft",
  slideRight: "obSlideRight",
  zoomBounce: "obZoomBounce",
  spinIn: "obSpinIn",
  blurIn: "obBlurIn",
  flipIn: "obFlipIn",
};

const LOOP_KEYFRAMES: Partial<Record<LoopAnimation, string>> = {
  none: "",
  float: "obFloat",
  pulse: "obPulse",
  glowPulse: "obGlowPulse",
  wiggle: "obWiggle",
  spinSlow: "obSpinSlow",
  bounce: "obBounce",
  shake: "obShake",
  heartbeat: "obHeartbeat",
  rainbowHue: "obRainbowHue",
};

const EXIT_KEYFRAMES: Partial<Record<ExitAnimation, string>> = {
  none: "",
  fadeOut: "obFadeOut",
  popOut: "obPopOut",
  slideUpOut: "obSlideUpOut",
  slideDownOut: "obSlideDownOut",
  slideLeftOut: "obSlideLeftOut",
  slideRightOut: "obSlideRightOut",
  blurOut: "obBlurOut",
};

export function buildAnimationStyle(
  config: ElementAnimationConfig | undefined,
  phase: "enter" | "exit"
): React.CSSProperties {
  if (!config) return {};

  const intensity = Math.min(2, Math.max(0.3, config.intensity ?? 1));
  const style: Record<string, string | number> = {
    "--anim-amp": intensity,
  };

  if (phase === "exit") {
    const exitKey = config.exit ?? "none";
    const kf = EXIT_KEYFRAMES[exitKey];
    if (!kf) return style as React.CSSProperties;
    const dur = Math.max(120, config.exitDurationMs ?? 320);
    return {
      ...style,
      animation: `${kf} ${dur}ms cubic-bezier(0.23, 1, 0.32, 1) forwards`,
    } as React.CSSProperties;
  }

  const parts: string[] = [];
  const entrance = config.entrance ?? "none";
  const entranceKf = ENTRANCE_KEYFRAMES[entrance];
  const entranceDur = Math.max(120, config.entranceDurationMs ?? 450);
  const entranceDelay = Math.max(0, config.entranceDelayMs ?? 0);
  const easing = config.entranceEasing ?? "cubic-bezier(0.23, 1, 0.32, 1)";

  if (entranceKf) {
    parts.push(`${entranceKf} ${entranceDur}ms ${easing} ${entranceDelay}ms both`);
  }

  const loop = config.loop ?? "none";
  const loopKf = LOOP_KEYFRAMES[loop];
  if (loopKf) {
    const loopDur = Math.max(400, config.loopDurationMs ?? 2400);
    const loopDelay = entranceKf ? entranceDur + entranceDelay : 0;
    const loopEase = loop === "spinSlow" || loop === "rainbowHue" ? "linear" : "ease-in-out";
    parts.push(`${loopKf} ${loopDur}ms ${loopEase} ${loopDelay}ms infinite`);
  }

  if (parts.length > 0) {
    style.animation = parts.join(", ");
  }

  return style as React.CSSProperties;
}

export const BUILT_IN_PRESETS: StylePreset[] = [
  {
    id: "preset_broadcast_blue",
    name: "OBoardS Azul",
    builtIn: true,
    category: "universal",
    style: {
      strokeColor: "#38bdf8",
      fillColor: "rgba(14, 165, 233, 0.16)",
      strokeWidth: 5,
      strokeStyle: "solid",
      borderRadius: 18,
      brushType: "neon",
      textColor: "#f0f9ff",
      textBgColor: "rgba(9, 11, 16, 0.84)",
      textShadow: true,
      animation: {
        entrance: "popIn",
        entranceDurationMs: 420,
        loop: "glowPulse",
        loopDurationMs: 2600,
        exit: "fadeOut",
        exitDurationMs: 260,
        intensity: 1,
      },
    },
  },
  {
    id: "preset_alert_live",
    name: "Alerta Directo",
    builtIn: true,
    category: "universal",
    style: {
      strokeColor: "#f43f5e",
      fillColor: "rgba(244, 63, 94, 0.2)",
      strokeWidth: 6,
      strokeStyle: "solid",
      borderRadius: 16,
      brushType: "marker",
      textColor: "#ffffff",
      textBgColor: "rgba(190, 18, 60, 0.88)",
      textShadow: true,
      animation: {
        entrance: "zoomBounce",
        entranceDurationMs: 520,
        loop: "pulse",
        loopDurationMs: 1600,
        exit: "popOut",
        exitDurationMs: 240,
        intensity: 1,
      },
    },
  },
  {
    id: "preset_glass_pill",
    name: "Pastilla Cristal",
    builtIn: true,
    category: "text",
    style: {
      strokeColor: "#e2e8f0",
      fillColor: "rgba(16, 19, 28, 0.78)",
      strokeWidth: 3,
      borderRadius: 20,
      fontFamily: "Plus Jakarta Sans",
      textColor: "#f8fafc",
      textBgColor: "rgba(16, 19, 28, 0.82)",
      textBorderRadius: 16,
      textShadow: false,
      animation: {
        entrance: "slideUp",
        entranceDurationMs: 380,
        loop: "none",
        exit: "slideDownOut",
        exitDurationMs: 260,
        intensity: 0.9,
      },
    },
  },
  {
    id: "preset_chalk_sketch",
    name: "Tiza Pizarra",
    builtIn: true,
    category: "brush",
    style: {
      strokeColor: "#fde047",
      fillColor: "transparent",
      strokeWidth: 8,
      brushType: "chalk",
      fontFamily: "Caveat",
      textColor: "#fef08a",
      textBgColor: "transparent",
      textShadow: true,
      animation: {
        entrance: "fadeIn",
        entranceDurationMs: 350,
        loop: "float",
        loopDurationMs: 3000,
        exit: "fadeOut",
        exitDurationMs: 250,
        intensity: 0.8,
      },
    },
  },
  {
    id: "preset_highlighter_gold",
    name: "Resaltador Oro",
    builtIn: true,
    category: "brush",
    style: {
      strokeColor: "#facc15",
      strokeWidth: 16,
      brushType: "highlighter",
      opacity: 0.85,
    },
  },
  {
    id: "preset_impact_title",
    name: "Título Impacto",
    builtIn: true,
    category: "text",
    style: {
      fontFamily: "Bebas Neue",
      fontSize: 72,
      fontWeight: "bold",
      textColor: "#ffffff",
      textStrokeColor: "#090b10",
      textStrokeWidth: 3,
      textBgColor: "transparent",
      textShadow: true,
      letterSpacing: 2,
      animation: {
        entrance: "slideRight",
        entranceDurationMs: 420,
        loop: "none",
        exit: "slideLeftOut",
        exitDurationMs: 280,
        intensity: 1,
      },
    },
  },
];
