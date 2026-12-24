"use client";

import React from "react";
import { Group, LogOut, Play, Sparkles } from "lucide-react";
import {
  CATALOG,
  COMBINATIONS,
  EASING_OPTIONS,
  findAnimation,
  pickAnimation,
  readAnimation,
  TIME_LIMITS,
  type AnimationPhase,
  type OptionSpec,
  type ReadAnimation,
} from "@/lib/animations";
import type {
  AnimationEasing,
  BoardElement,
  ElementAnimationConfig,
} from "@/types/board";
import { CustomColorPicker } from "./ui/CustomColorPicker";
import { CustomSelect } from "./ui/CustomSelect";
import { CustomSlider } from "./ui/CustomSlider";

export interface AnimationPanelProps {
  selectedElements: BoardElement[];
  /** Set when the selection is exactly one whole group, topmost member first. */
  animationGroup: { id: string; name: string; members: BoardElement[] } | null;
  canEdit: boolean;
  onBatchPatch: (
    patches: Array<{ elementId: string; patch: Partial<BoardElement> }>
  ) => void;
  onGroup: () => void;
  onPreviewExit: (target: { scope: "own" | "group"; id: string }) => void;
}

const PHASES: Array<{ phase: AnimationPhase; title: string; color: string }> = [
  { phase: "entrance", title: "Entrada", color: "text-sky-300" },
  { phase: "loop", title: "Movimiento", color: "text-emerald-300" },
  { phase: "light", title: "Luz", color: "text-violet-300" },
  { phase: "exit", title: "Salida (al ocultar en OBS)", color: "text-amber-300" },
];

type TimeKey = keyof typeof TIME_LIMITS;

const TIMES: Record<
  AnimationPhase,
  Array<{ key: TimeKey; label: string; min: number; max: number; step: number }>
> = {
  entrance: [
    { key: "entranceDurationMs", label: "Duración", min: 150, max: 2000, step: 50 },
    { key: "entranceDelayMs", label: "Retraso", min: 0, max: 2000, step: 50 },
  ],
  loop: [
    { key: "loopDurationMs", label: "Ciclo", min: 300, max: 10000, step: 100 },
    { key: "loopPauseMs", label: "Pausa entre ciclos", min: 0, max: 10000, step: 100 },
  ],
  light: [
    { key: "lightDurationMs", label: "Ciclo", min: 300, max: 10000, step: 100 },
    { key: "lightPauseMs", label: "Pausa entre ciclos", min: 0, max: 10000, step: 100 },
  ],
  exit: [
    { key: "exitDurationMs", label: "Duración", min: 150, max: 1500, step: 50 },
  ],
};

const Notice: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <div className="py-12 text-center space-y-2 text-zinc-500">
    <Sparkles className="w-7 h-7 mx-auto text-sky-400/60" />
    <p className="text-xs font-medium text-zinc-300">{title}</p>
    {children}
  </div>
);

export const AnimationPanel: React.FC<AnimationPanelProps> = ({
  selectedElements,
  animationGroup,
  canEdit,
  onBatchPatch,
  onGroup,
  onPreviewExit,
}) => {
  const single = selectedElements.length === 1 ? selectedElements[0] : null;

  if (!animationGroup && !single) {
    return selectedElements.length === 0 ? (
      <Notice title="Selecciona un elemento">
        <p className="text-[11px] leading-relaxed">
          Configura la entrada, el movimiento, la luz y la salida en OBS de
          cualquier elemento o grupo.
        </p>
      </Notice>
    ) : (
      <Notice title={`${selectedElements.length} elementos seleccionados`}>
        <p className="text-[11px] leading-relaxed">
          Agrúpalos para animarlos como una pieza.
        </p>
        {canEdit && (
          <button
            type="button"
            onClick={onGroup}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold transition-colors"
          >
            <Group className="w-3 h-3" />
            <span>Agrupar</span>
          </button>
        )}
      </Notice>
    );
  }

  const animation = readAnimation(
    animationGroup ? animationGroup.members[0].groupAnimation : single!.animation
  );

  const save = (next: ElementAnimationConfig, replay = false) => {
    if (!canEdit) return;
    const value = replay ? { ...next, triggerKey: Date.now() } : next;
    onBatchPatch(
      animationGroup
        ? animationGroup.members.map((el) => ({
            elementId: el.id,
            patch: { groupAnimation: value },
          }))
        : [{ elementId: single!.id, patch: { animation: value } }]
    );
  };

  const setOption = (
    phase: AnimationPhase,
    key: string,
    value: number | string
  ) => {
    const options = { ...animation[`${phase}Options`], [key]: value };
    // The weakest glow never passes the strongest: moving one pushes the other
    if (animation.light === "glow" && phase === "light") {
      if (key === "min") options.max = Math.max(Number(value), Number(options.max));
      if (key === "max") options.min = Math.min(Number(value), Number(options.min));
    }
    save({ ...animation, [`${phase}Options`]: options });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-zinc-200 truncate">
          {animationGroup
            ? `${animationGroup.name} · grupo de ${animationGroup.members.length}`
            : single!.name}
        </span>
        {canEdit && (
          <button
            type="button"
            onClick={() => save(animation, true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold transition-colors"
          >
            <Play className="w-3 h-3" />
            <span>Probar</span>
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <span className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
          Combinaciones
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {COMBINATIONS.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={!canEdit}
              onClick={() => save(readAnimation(c.animation), true)}
              className="py-1.5 px-2 rounded-lg bg-studio-950 hover:bg-studio-800 border border-white/[0.08] hover:border-sky-400/50 text-[11px] text-zinc-300 truncate transition-colors disabled:opacity-45"
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {PHASES.map(({ phase, title, color }) => {
        const spec = findAnimation(phase, animation[phase]);
        const isNone = spec.id === "none";
        const options = animation[`${phase}Options`];
        const times = TIMES[phase].filter(
          ({ key }) =>
            !(spec.noCycle && key.endsWith("DurationMs")) &&
            !(spec.noPause && key.endsWith("PauseMs"))
        );
        const easingKey =
          phase === "entrance" ? "entranceEasing" : phase === "exit" ? "exitEasing" : null;

        return (
          <section
            key={phase}
            aria-label={title}
            className="space-y-2 rounded-xl bg-studio-950/75 border border-white/[0.07] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[10px] uppercase tracking-wider font-semibold ${color}`}
              >
                {title}
              </span>
              {phase === "exit" && !isNone && (
                <button
                  type="button"
                  onClick={() =>
                    onPreviewExit(
                      animationGroup
                        ? { scope: "group", id: animationGroup.id }
                        : { scope: "own", id: single!.id }
                    )
                  }
                  title="Solo se ve en tu pantalla"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-white/[0.08] text-[10px] text-zinc-300 hover:border-amber-300/50 transition-colors"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Ver salida</span>
                </button>
              )}
            </div>
            <CustomSelect
              disabled={!canEdit}
              ariaLabel={title}
              value={spec.id}
              onChange={(id) =>
                save(pickAnimation(animation, phase, id), phase === "entrance")
              }
              options={CATALOG[phase].map((a) => ({ value: a.id, label: a.label }))}
            />
            {!isNone && (
              <>
                {spec.options.map((option) =>
                  option.kind === "color" && options.colorMode !== "one" ? null : (
                    <OptionControl
                      key={`${spec.id}-${option.key}`}
                      option={option}
                      value={options[option.key]}
                      disabled={!canEdit}
                      onChange={(value) => setOption(phase, option.key, value)}
                    />
                  )
                )}
                {times.map(({ key, ...slider }) => (
                  <CustomSlider
                    key={key}
                    {...slider}
                    unit="ms"
                    disabled={!canEdit}
                    value={animation[key]}
                    onChange={(value) => save({ ...animation, [key]: value })}
                  />
                ))}
                {easingKey && !spec.fixedEasing && (
                  <CustomSelect
                    disabled={!canEdit}
                    ariaLabel={`Tipo de movimiento: ${title}`}
                    value={animation[easingKey]}
                    onChange={(value) =>
                      save(
                        { ...animation, [easingKey]: value as AnimationEasing },
                        phase === "entrance"
                      )
                    }
                    options={EASING_OPTIONS.map((e) => ({
                      value: e.id,
                      label: e.label,
                    }))}
                  />
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
};

const OptionControl: React.FC<{
  option: OptionSpec;
  value: ReadAnimation["loopOptions"][string];
  disabled: boolean;
  onChange: (value: number | string) => void;
}> = ({ option, value, disabled, onChange }) => {
  if (option.kind === "range") {
    return (
      <CustomSlider
        label={option.label}
        disabled={disabled}
        min={option.min}
        max={option.max}
        step={option.step}
        unit={option.unit}
        value={Number(value)}
        onChange={onChange}
      />
    );
  }
  if (option.kind === "color") {
    return (
      <CustomColorPicker
        label={option.label}
        disabled={disabled}
        value={String(value)}
        onChange={onChange}
      />
    );
  }
  if (option.key !== "colorMode") {
    return (
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-zinc-300">{option.label}</span>
        <CustomSelect
          disabled={disabled}
          ariaLabel={option.label}
          value={String(value)}
          onChange={onChange}
          options={option.choices}
        />
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <div role="group" aria-label={option.label} className="grid grid-cols-2 gap-1.5">
        {option.choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            disabled={disabled}
            aria-pressed={choice.value === value}
            onClick={() => onChange(choice.value)}
            className={`py-1.5 px-1.5 rounded-lg border text-[11px] transition-colors disabled:opacity-45 ${
              choice.value === value
                ? "bg-sky-500/15 border-sky-400/60 text-sky-200"
                : "bg-studio-950 border-white/[0.08] text-zinc-300 hover:bg-studio-800"
            }`}
          >
            {choice.label}
          </button>
        ))}
      </div>
      {value === "own" && (
        <p className="text-[10px] leading-relaxed text-zinc-500">
          Las partes negras o muy oscuras casi no brillan.
        </p>
      )}
    </div>
  );
};
