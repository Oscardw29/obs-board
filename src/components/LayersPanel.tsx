"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Film,
  Group,
  Layers,
  Lock,
  Pause,
  Play,
  Trash2,
  Ungroup,
  Unlock,
  Zap,
} from "lucide-react";
import { buildBrushStrokeData } from "@/lib/geometry";
import {
  expandToGroups,
  layerRows,
  selectedGroupId,
  visibilityPatches,
} from "@/lib/groups";
import type { BoardElement, ElementPatchEntry } from "@/types/board";
import type { AudioControlUpdate } from "./AudioElementNode";

interface LayersPanelProps {
  elements: BoardElement[];
  selectedIds: string[];
  canEdit: boolean;
  onSelectElements: (ids: string[]) => void;
  onPatchElement: (id: string, patch: Partial<BoardElement>) => void;
  onDeleteElements: (ids: string[]) => void;
  onBatchPatch: (patches: ElementPatchEntry[]) => void;
  onDuplicateElements: (ids: string[]) => void;
  onGroup: () => void;
  onUngroup: () => void;
  /** Layers are named by element id or group id. */
  onMoveLayer: (key: string, direction: "up" | "down") => void;
  onReorderLayer: (draggedKey: string, targetKey: string) => void;
  onTriggerVideo: (
    id: string,
    opts?: { playing?: boolean; visible?: boolean; restart?: boolean }
  ) => void;
  onControlAudio?: (id: string, update: AudioControlUpdate) => void;
  onHideAllVideos: () => void;
  onShowAllLayers: () => void;
}

/**
 * Renders a miniature visual frame of the element (e.g. real freehand SVG stroke preview
 * instead of a generic yellow pencil icon).
 */
function LayerPreviewThumb({ element }: { element: BoardElement }) {
  const strokeColor = element.strokeColor ?? "#ffffff";
  const fillColor =
    element.fillColor && element.fillColor !== "transparent"
      ? element.fillColor
      : "none";

  if (element.type === "freehand") {
    const vbW = Math.max(1, element.viewBoxWidth ?? element.width);
    const vbH = Math.max(1, element.viewBoxHeight ?? element.height);
    const strokeData = buildBrushStrokeData(
      element.points ?? [],
      Math.max(4, element.strokeWidth ?? 6),
      element.brushType ?? "pen",
      element.id
    );

    return (
      <div className="w-9 h-6 rounded-md bg-studio-950 border border-white/[0.1] flex items-center justify-center p-1 shrink-0 overflow-hidden">
        <svg
          viewBox={`0 0 ${vbW} ${vbH}`}
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full overflow-visible"
        >
          {element.brushType === "dashed-ink" && strokeData.centerlinePath ? (
            <path
              d={strokeData.centerlinePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={Math.max(3, Math.min(vbW, vbH) * 0.1)}
              strokeLinecap="round"
              strokeDasharray="10 8"
            />
          ) : strokeData.path ? (
            <path d={strokeData.path} fill={strokeColor} />
          ) : (
            <line
              x1={2}
              y1={vbH - 2}
              x2={vbW - 2}
              y2={2}
              stroke={strokeColor}
              strokeWidth={Math.max(3, vbW * 0.12)}
              strokeLinecap="round"
            />
          )}
        </svg>
      </div>
    );
  }

  if (element.type === "rectangle") {
    return (
      <div className="w-9 h-6 rounded-md bg-studio-950 border border-white/[0.1] flex items-center justify-center p-1 shrink-0">
        <svg viewBox="0 0 32 20" className="w-full h-full">
          <rect
            x="3"
            y="3"
            width="26"
            height="14"
            rx="3"
            fill={fillColor}
            stroke={strokeColor}
            strokeWidth="2.5"
          />
        </svg>
      </div>
    );
  }

  if (element.type === "ellipse") {
    return (
      <div className="w-9 h-6 rounded-md bg-studio-950 border border-white/[0.1] flex items-center justify-center p-1 shrink-0">
        <svg viewBox="0 0 32 20" className="w-full h-full">
          <ellipse
            cx="16"
            cy="10"
            rx="12"
            ry="7"
            fill={fillColor}
            stroke={strokeColor}
            strokeWidth="2.5"
          />
        </svg>
      </div>
    );
  }

  if (element.type === "line" || element.type === "arrow") {
    return (
      <div className="w-9 h-6 rounded-md bg-studio-950 border border-white/[0.1] flex items-center justify-center p-1 shrink-0">
        <svg viewBox="0 0 32 20" className="w-full h-full">
          <line
            x1="4"
            y1="16"
            x2="27"
            y2="4"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {element.type === "arrow" && (
            <polyline
              points="20,4 27,4 26,11"
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
      </div>
    );
  }

  if (element.type === "text") {
    return (
      <div className="w-9 h-6 rounded-md bg-studio-950 border border-white/[0.1] flex items-center justify-center shrink-0">
        <span
          className="text-[11px] font-bold leading-none"
          style={{ color: element.textColor ?? "#ffffff" }}
        >
          Aa
        </span>
      </div>
    );
  }

  if (element.type === "image" && element.src) {
    return (
      <div className="w-9 h-6 rounded-md bg-studio-950 border border-white/[0.1] overflow-hidden shrink-0">
        <img
          src={element.src}
          alt=""
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (element.type === "document") {
    const activePage =
      element.documentPages?.[
        Math.max(0, (element.currentPage ?? 1) - 1)
      ];
    return (
      <div className="w-9 h-6 rounded-md bg-studio-950 border border-white/[0.1] overflow-hidden flex items-center justify-center shrink-0">
        {activePage ? (
          <img
            src={activePage.url}
            alt=""
            className="w-full h-full object-cover"
          />
        ) : (
          <FileText className="w-3.5 h-3.5 text-amber-400" />
        )}
      </div>
    );
  }

  if (element.type === "audio") {
    return (
      <div className="w-9 h-6 rounded-md bg-black border border-orange-400/35 flex items-center justify-center shrink-0">
        <AudioLines
          className="w-3.5 h-3.5"
          style={{ color: element.waveformColor ?? "#fb923c" }}
        />
      </div>
    );
  }

  return (
    <div className="w-9 h-6 rounded-md bg-studio-950 border border-white/[0.1] flex items-center justify-center shrink-0">
      <Film className="w-3.5 h-3.5 text-sky-400" />
    </div>
  );
}

interface LayerCardProps {
  layerKey: string;
  name: string;
  author?: string;
  /** How many elements the card stands for, if it is a group. */
  count?: number;
  preview: BoardElement;
  visible: boolean;
  locked: boolean;
  canEdit: boolean;
  isSelected: boolean;
  isDropTarget: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  expander?: React.ReactNode;
  mediaAction?: React.ReactNode;
  onSelect: (e: React.MouseEvent) => void;
  onRename: (name: string) => void;
  onMove: (direction: "up" | "down") => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggleLocked: () => void;
  onToggleVisible: () => void;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
}

function LayerCard({
  layerKey,
  name,
  author,
  count,
  preview,
  visible,
  locked,
  canEdit,
  isSelected,
  isDropTarget,
  canMoveUp,
  canMoveDown,
  expander,
  mediaAction,
  onSelect,
  onRename,
  onMove,
  onDuplicate,
  onDelete,
  onToggleLocked,
  onToggleVisible,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: LayerCardProps) {
  const [draftName, setDraftName] = useState<string | null>(null);
  const kind = count ? "grupo" : "elemento";

  const commitRename = () => {
    if (draftName?.trim()) onRename(draftName.trim());
    setDraftName(null);
  };

  return (
    <div
      draggable={canEdit && draftName === null}
      onDragStart={(e) => {
        onDragStart();
        e.dataTransfer.setData("application/x-oboards-layer", layerKey);
      }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onClick={onSelect}
      className={`group relative flex items-center gap-2 px-2 py-1.5 rounded-xl border transition-colors cursor-pointer ${
        isDropTarget
          ? "border-sky-400 bg-sky-500/20"
          : isSelected
            ? "bg-sky-500/15 border-sky-400/50 text-white"
            : visible
              ? "bg-studio-950/70 border-white/[0.06] hover:border-white/[0.15] text-zinc-300"
              : "bg-studio-950/35 border-white/[0.04] text-zinc-500 opacity-65"
      }`}
    >
      {expander}
      <LayerPreviewThumb element={preview} />

      <div
        className="flex-1 min-w-0"
        onDoubleClick={(e) => {
          if (!canEdit) return;
          e.stopPropagation();
          setDraftName(name);
        }}
      >
        {draftName !== null ? (
          <input
            autoFocus
            value={draftName}
            aria-label={`Nombre del ${kind}`}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitRename}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") setDraftName(null);
            }}
            className="w-full bg-studio-900 border border-sky-400 rounded px-1.5 py-0.5 text-xs text-white outline-none"
          />
        ) : (
          <p
            className="text-xs font-medium truncate"
            title={
              count
                ? `${name} (${count} elementos)`
                : author
                  ? `${name} (${author})`
                  : name
            }
          >
            <span>{name}</span>
            {count ? (
              <span className="ml-1 text-[10px] font-normal text-zinc-400 tabular-nums">
                · {count}
              </span>
            ) : (
              author && (
                <span className="ml-1 text-[10px] font-normal text-zinc-400">
                  ({author})
                </span>
              )
            )}
          </p>
        )}
      </div>

      {canEdit && (
        <div
          className="relative flex items-center gap-0.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Hover action pill floats left of pinned Eye/Lock so Eye NEVER shifts position */}
          <div className="opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity flex items-center gap-0.5 bg-studio-900/95 border border-white/[0.1] rounded-lg px-1 py-0.5 shadow-lg absolute right-full mr-1">
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={() => onMove("up")}
              title="Subir capa"
              aria-label="Subir capa"
              className="p-0.5 rounded text-zinc-400 hover:text-white disabled:opacity-25"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={() => onMove("down")}
              title="Bajar capa"
              aria-label="Bajar capa"
              className="p-0.5 rounded text-zinc-400 hover:text-white disabled:opacity-25"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onDuplicate}
              title="Duplicar"
              aria-label={`Duplicar ${kind}`}
              className="p-1 rounded text-zinc-400 hover:text-sky-300"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              title={`Eliminar ${kind}`}
              aria-label={`Eliminar ${kind}`}
              className="p-1 rounded text-zinc-400 hover:text-rose-400"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>

          {mediaAction}

          <button
            type="button"
            onClick={onToggleLocked}
            title={locked ? "Desbloquear" : `Bloquear ${count ? "grupo" : "capa"}`}
            aria-label={locked ? "Desbloquear" : "Bloquear"}
            className={`p-1 rounded-md transition-colors ${
              locked
                ? "text-amber-400 hover:bg-amber-500/15"
                : "text-zinc-500 hover:text-zinc-200 hover:bg-studio-800"
            }`}
          >
            {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={onToggleVisible}
            title={
              visible
                ? "Ocultar en OBS (semi-transparente aquí)"
                : "Mostrar en OBS"
            }
            aria-label={visible ? "Ocultar en OBS" : "Mostrar en OBS"}
            className={`p-1 rounded-md transition-colors ${
              visible
                ? "text-emerald-400 hover:bg-emerald-500/15"
                : "text-zinc-500 hover:text-zinc-200 hover:bg-studio-800"
            }`}
          >
            {visible ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}

/** A visible line of the panel: a whole group, or one element (maybe inside a group). */
interface LayerLine {
  key: string;
  ids: string[];
  memberOf?: string;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  elements,
  selectedIds,
  canEdit,
  onSelectElements,
  onPatchElement,
  onBatchPatch,
  onDeleteElements,
  onDuplicateElements,
  onGroup,
  onUngroup,
  onMoveLayer,
  onReorderLayer,
  onTriggerVideo,
  onControlAudio,
  onHideAllVideos,
  onShowAllLayers,
}) => {
  const [expanded, setExpanded] = useState<string[]>([]);
  const [dragLine, setDragLine] = useState<LayerLine | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  const rows = layerRows(elements);
  const selectedSet = new Set(selectedIds);
  const isWholeGroup = selectedGroupId(selectedIds, elements) !== null;

  const lines = rows.flatMap((row): LayerLine[] => {
    if (row.kind === "element") return [{ key: row.key, ids: [row.key] }];
    const members = row.members.map((el) => el.id);
    return [
      { key: row.key, ids: members },
      ...(expanded.includes(row.key)
        ? members.map((id) => ({ key: id, ids: [id], memberOf: row.key }))
        : []),
    ];
  });

  const handleSelect = (e: React.MouseEvent, line: LayerLine) => {
    const isSelected = line.ids.every((id) => selectedSet.has(id));
    if (e.ctrlKey || e.metaKey) {
      onSelectElements(
        isSelected
          ? selectedIds.filter((id) => !line.ids.includes(id))
          : Array.from(new Set([...selectedIds, ...line.ids]))
      );
      return;
    }

    if (e.shiftKey && selectedIds.length > 0) {
      const anchorId = selectedIds[selectedIds.length - 1];
      const from = lines.findIndex(
        (l) => l.ids.includes(anchorId) && l.ids.every((id) => selectedSet.has(id))
      );
      const to = lines.findIndex((l) => l.key === line.key);
      if (from >= 0) {
        const range = lines.slice(Math.min(from, to), Math.max(from, to) + 1);
        const ids = Array.from(new Set(range.flatMap((l) => l.ids)));
        const insideOneGroup =
          line.memberOf !== undefined &&
          range.every((l) => l.memberOf === line.memberOf);
        onSelectElements(insideOneGroup ? ids : expandToGroups(ids, elements));
        return;
      }
    }

    onSelectElements(line.ids);
  };

  /** Elements stay in their group, and a group can't be dropped on itself. */
  const canDropOn = (line: LayerLine) =>
    dragLine !== null &&
    dragLine.key !== line.key &&
    dragLine.key !== line.memberOf &&
    (!dragLine.memberOf || dragLine.memberOf === line.memberOf);

  const lineProps = (line: LayerLine) => ({
    layerKey: line.key,
    canEdit,
    isSelected: line.ids.every((id) => selectedSet.has(id)),
    isDropTarget: dropTargetKey === line.key,
    onSelect: (e: React.MouseEvent) => handleSelect(e, line),
    onMove: (direction: "up" | "down") => onMoveLayer(line.key, direction),
    onDuplicate: () => onDuplicateElements(line.ids),
    onDelete: () => onDeleteElements(line.ids),
    onToggleVisible: () => onBatchPatch(visibilityPatches(line.ids, elements)),
    onDragStart: () => setDragLine(line),
    onDragOver: (e: React.DragEvent) => {
      if (!canDropOn(line)) return;
      e.preventDefault();
      setDropTargetKey(line.key);
    },
    onDragLeave: () => {
      if (dropTargetKey === line.key) setDropTargetKey(null);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragLine && canDropOn(line)) onReorderLayer(dragLine.key, line.key);
      setDragLine(null);
      setDropTargetKey(null);
    },
    onDragEnd: () => {
      setDragLine(null);
      setDropTargetKey(null);
    },
  });

  const renderElement = (
    el: BoardElement,
    position: { index: number; total: number },
    memberOf?: string
  ) => (
    <LayerCard
      key={el.id}
      {...lineProps({ key: el.id, ids: [el.id], memberOf })}
      name={el.name}
      author={el.createdByName}
      preview={el}
      visible={el.visible}
      locked={el.locked}
      canMoveUp={position.index > 0}
      canMoveDown={position.index < position.total - 1}
      onRename={(name) => onPatchElement(el.id, { name })}
      onToggleLocked={() => onPatchElement(el.id, { locked: !el.locked })}
      mediaAction={
        el.type === "audio" && onControlAudio ? (
          <button
            type="button"
            onClick={() =>
              onControlAudio(el.id, { playing: !el.playing, commit: true })
            }
            title={el.playing ? "Pausar audio" : "Reproducir audio"}
            aria-label={el.playing ? "Pausar audio" : "Reproducir audio"}
            className="p-1 rounded-md text-orange-400 hover:bg-orange-500/20 transition-colors"
          >
            {el.playing ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
          </button>
        ) : el.type === "video" ? (
          <button
            type="button"
            onClick={() =>
              onTriggerVideo(el.id, {
                restart: true,
                playing: true,
                visible: true,
              })
            }
            title="Disparar clip desde 0:00 en OBS"
            aria-label="Disparar clip"
            className="p-1 rounded-md text-sky-400 hover:bg-sky-500/20 transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
          </button>
        ) : undefined
      }
    />
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 select-none animate-panel-enter">
      {canEdit && elements.length > 0 && (
        <div className="px-3 pt-2.5 pb-1.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onShowAllLayers}
            className="flex-1 py-1.5 px-2 rounded-lg bg-studio-950 hover:bg-studio-800 border border-white/[0.08] text-[10px] font-medium text-zinc-300 transition-colors"
          >
            Mostrar todo
          </button>
          <button
            type="button"
            onClick={onHideAllVideos}
            className="flex-1 py-1.5 px-2 rounded-lg bg-studio-950 hover:bg-studio-800 border border-white/[0.08] text-[10px] font-medium text-zinc-300 transition-colors"
          >
            Ocultar videos
          </button>
          {selectedIds.length > 1 && (
            <button
              type="button"
              onClick={isWholeGroup ? onUngroup : onGroup}
              title={
                isWholeGroup ? "Desagrupar (Ctrl+Mayús+G)" : "Agrupar (Ctrl+G)"
              }
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-[10px] font-medium text-sky-100 transition-colors"
            >
              {isWholeGroup ? (
                <Ungroup className="w-3 h-3" />
              ) : (
                <Group className="w-3 h-3" />
              )}
              {isWholeGroup ? "Desagrupar" : "Agrupar"}
            </button>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {rows.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-500 space-y-1.5">
            <Layers className="w-7 h-7 mx-auto text-zinc-600" />
            <p className="font-medium text-zinc-400">No hay capas todavía</p>
            <p className="text-[11px]">
              Dibuja en el marco 16:9 o añade archivos desde la Biblioteca.
            </p>
          </div>
        ) : (
          rows.map((row, index) => {
            const position = { index, total: rows.length };
            if (row.kind === "element") {
              return renderElement(row.element, position);
            }

            const { key, name, members } = row;
            const isOpen = expanded.includes(key);
            const locked = members.some((el) => el.locked);
            const cardsBehind = isOpen ? 0 : Math.min(2, members.length - 1);

            return (
              <div key={key}>
                <LayerCard
                  {...lineProps({ key, ids: members.map((el) => el.id) })}
                  name={name}
                  count={members.length}
                  preview={members[0]}
                  visible={members.some((el) => el.visible)}
                  locked={locked}
                  canMoveUp={index > 0}
                  canMoveDown={index < rows.length - 1}
                  onRename={(groupName) =>
                    onBatchPatch(
                      members.map((el) => ({
                        elementId: el.id,
                        patch: { groupName },
                      }))
                    )
                  }
                  onToggleLocked={() =>
                    onBatchPatch(
                      members.map((el) => ({
                        elementId: el.id,
                        patch: { locked: !locked },
                      }))
                    )
                  }
                  expander={
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-label={`Elementos de ${name}`}
                      title={isOpen ? "Plegar grupo" : "Desplegar grupo"}
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpanded((prev) =>
                          isOpen ? prev.filter((k) => k !== key) : [...prev, key]
                        );
                      }}
                      className="-ml-1 p-0.5 rounded text-zinc-400 hover:text-white transition-colors"
                    >
                      <ChevronRight
                        className={`w-3.5 h-3.5 transition-transform ${isOpen ? "rotate-90" : ""}`}
                      />
                    </button>
                  }
                />
                {/* Edges of the cards behind: decoration only, never more than two */}
                {Array.from({ length: cardsBehind }, (_, i) => (
                  <div
                    key={i}
                    aria-hidden
                    className="h-[7px] rounded-b-xl border border-t-0 border-white/20 bg-studio-800"
                    style={{ marginInline: (i + 1) * 7 }}
                  />
                ))}
                {isOpen && (
                  <div className="mt-1.5 ml-3 pl-2 border-l border-sky-400/25 space-y-1.5">
                    {members.map((el, i) =>
                      renderElement(el, { index: i, total: members.length }, key)
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
