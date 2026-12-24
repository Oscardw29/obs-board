# Guardado fiable, vistas previas y Google: plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que lo que se ve en el tablero sea lo que queda guardado, que cada tarjeta muestre su tablero y que Google funcione o explique por qué no.

**Architecture:** Un módulo puro calcula y aplica cambios por campos; de él dependen el editor, OBS, el historial y el modo local. La cola envía esos cambios en orden y los conserva hasta que el servidor responde. En la nube los combina una función SQL.

**Tech Stack:** Next.js 15, React 19, TypeScript, Supabase, `node --test`.

**Spec:** [2026-12-23-guardado-vistas-google-design.md](../specs/2026-12-23-guardado-vistas-google-design.md)

## Global Constraints

- Ninguna dependencia nueva en `package.json`.
- Textos de interfaz en español; se conservan los estilos existentes.
- `null` en un campo significa "quitar ese campo"; `undefined` se convierte en `null` al enviar.
- El historial guarda 40 acciones como máximo.
- La espera entre reintentos no pasa de 10 s; la espera al salir no pasa de 2 s.
- Vista previa: hasta 40 elementos visibles.
- Los mensajes de error nunca muestran texto tomado de la URL.
- Los archivos con pruebas usan solo TypeScript borrable (sin propiedades en el constructor ni `enum`) e importan tipos con `import type`.
- Antes de cada commit: `npm test` y `npx tsc --noEmit` sin errores.
- Trabajo en la rama `bloque-1-guardado`. No se hace push ni se publica sin que Oscar lo pida.

## Review Focus

1. Varias ediciones sin conexión y luego vuelve la red: se guardan todas, en orden (Tarea 2).
2. Deshacer sobre un elemento que otra persona ya borró: no da error ni lo resucita (Tarea 1).
3. La base de datos falla un momento: el cambio se reintenta y nadie ve "Acceso revocado" (Tareas 2 y 3).
4. Volver de una fuente propia a una integrada y recargar: se mantiene la integrada (Tareas 1 y 4).
5. Tablero con todas sus capas ocultas: la tarjeta dice "Todo está oculto", no "vacío" (Tarea 6).

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/element-changes.ts` (nuevo) | Diferencias, aplicar cambios, deshacer, historial |
| `src/lib/sync-queue.ts` | Orden, fusión, reintentos y espera de guardado |
| `src/components/useBoardElements.ts` (nuevo) | Elementos del editor: referencia, estado e historial |
| `src/lib/board-preview.ts` (nuevo) | Qué muestra cada tarjeta |
| `src/lib/google-auth.ts` (nuevo) | Comprobación de Google y mensajes de acceso |
| `supabase/schema.sql`, `src/lib/store.ts`, ruta `elements` | Combinar cambios y clasificar errores |
| `BoardEditor.tsx`, `ObsStageClient.tsx`, `DashboardClient.tsx` | Usar lo anterior |

---

### Task 1: Cambios por campos e historial

**Files:**
- Create: `src/lib/element-changes.ts`
- Test: `src/lib/element-changes.test.ts`
- Modify: `src/types/board.ts`, `package.json`, `tsconfig.json`

**Interfaces — Produces:**

```ts
// src/types/board.ts
export type ElementPatch = { [K in keyof BoardElement]?: BoardElement[K] | null };
export interface ElementPatchEntry { elementId: string; patch: ElementPatch }

// src/lib/element-changes.ts
export interface BoardOps { created: BoardElement[]; patches: ElementPatchEntry[]; deletedIds: string[] }
export interface BoardChange {
  created: BoardElement[];
  patches: Array<{ elementId: string; before: ElementPatch; after: ElementPatch }>;
  deleted: BoardElement[];
}
export interface HistoryEntry { change: BoardChange; at: number; coalesce: boolean }
export function toWirePatch(patch: Partial<BoardElement> | ElementPatch): ElementPatch;
export function applyPatch(el: BoardElement, patch: ElementPatch): BoardElement;
export function applyOps(elements: BoardElement[], ops: BoardOps): BoardElement[];
export function mergePatches(a: ElementPatchEntry[], b: ElementPatchEntry[]): ElementPatchEntry[];
export function diffElements(before: BoardElement[], after: BoardElement[]): BoardChange;
export function changeToOps(change: BoardChange): BoardOps;
export function invertChange(change: BoardChange): BoardChange;
export function planChange(change: BoardChange, current: BoardElement[]): BoardOps;
export function appendHistory(stack: HistoryEntry[], entry: HistoryEntry): HistoryEntry[];
```

- [ ] **Step 1: Crear la rama y guardar los documentos**

```bash
git checkout -b bloque-1-guardado
git add -- docs/superpowers && git commit -m "Add design and plan for reliable saving, previews and Google login"
```

- [ ] **Step 2: Preparar el ejecutor.** En `package.json`, `"test": "node --test \"src/**/*.test.ts\""`. En `tsconfig.json`, `"allowImportingTsExtensions": true`.

- [ ] **Step 3: Escribir las pruebas.** `el(id, extra)` crea un rectángulo mínimo con `x: 0, zIndex: 1, visible: true, updatedAt: 1`.

```ts
test("undefined viaja como null y null quita el campo", () => {
  const wire = toWirePatch({ customFontName: undefined, x: 5 });
  assert.deepEqual(wire, { customFontName: null, x: 5 });
  assert.deepEqual(JSON.parse(JSON.stringify(wire)), wire);
  const out = applyPatch(el("a", { customFontName: "Mi fuente" }), wire);
  assert.equal("customFontName" in out, false);
  assert.equal(out.x, 5);
});
test("un cambio no altera id ni boardId", () => {
  const out = applyPatch(el("a"), { id: "z", boardId: "z" });
  assert.deepEqual([out.id, out.boardId], ["a", el("a").boardId]);
});
test("diffElements envía solo lo que cambió e ignora updatedAt", () => {
  const c = diffElements([el("a"), el("b"), el("c")], [el("a", { zIndex: 2, updatedAt: 9 }), el("b", { updatedAt: 9 }), el("d")]);
  assert.deepEqual(c.patches, [{ elementId: "a", before: { zIndex: 1 }, after: { zIndex: 2 } }]);
  assert.deepEqual([c.created.map(e => e.id), c.deleted.map(e => e.id)], [["d"], ["c"]]);
});
test("un campo que no existía se deshace quitándolo", () => {
  const c = diffElements([el("a")], [el("a", { animation: { loop: "float" } })]);
  assert.deepEqual(c.patches[0].before, { animation: null });
});
test("deshacer respeta el campo que otra persona cambió después", () => {
  const c = diffElements([el("a", { strokeColor: "red" })], [el("a", { x: 10, strokeColor: "blue" })]);
  const ops = planChange(invertChange(c), [el("a", { x: 10, strokeColor: "green" })]);
  assert.deepEqual(ops.patches, [{ elementId: "a", patch: { x: 0 } }]);
});
test("deshacer omite elementos que otra persona borró", () => {
  const c = diffElements([el("a")], [el("a", { x: 10 })]);
  assert.deepEqual(planChange(invertChange(c), []), { created: [], patches: [], deletedIds: [] });
});
test("deshacer un borrado recrea y deshacer una creación borra", () => {
  assert.deepEqual(planChange(invertChange(diffElements([el("a")], [])), []).created.map(e => e.id), ["a"]);
  assert.deepEqual(planChange(invertChange(diffElements([], [el("a")])), [el("a")]).deletedIds, ["a"]);
});
test("rehacer tras deshacer vuelve al mismo estado", () => {
  const c = diffElements([el("a")], [el("a", { x: 10 })]);
  const undone = applyOps([el("a", { x: 10 })], planChange(invertChange(c), [el("a", { x: 10 })]));
  assert.equal(applyOps(undone, planChange(c, undone))[0].x, 10);
});
test("mergePatches conserva todos los campos y gana el último", () => {
  assert.deepEqual(
    mergePatches([{ elementId: "a", patch: { text: "hola", x: 1 } }], [{ elementId: "a", patch: { height: 90, x: 2 } }]),
    [{ elementId: "a", patch: { text: "hola", height: 90, x: 2 } }]);
});
test("el historial une ajustes seguidos del mismo control y se limita a 40", () => {
  const step = (from: number, to: number) => diffElements([el("a", { x: from })], [el("a", { x: to })]);
  let s = appendHistory([], { change: step(0, 1), at: 0, coalesce: true });
  s = appendHistory(s, { change: step(1, 2), at: 500, coalesce: true });
  assert.equal(s.length, 1);
  assert.deepEqual(s[0].change.patches[0], { elementId: "a", before: { x: 0 }, after: { x: 2 } });
  assert.equal(appendHistory(s, { change: step(2, 3), at: 600, coalesce: false }).length, 2);
  assert.equal(appendHistory(s, { change: step(2, 3), at: 2000, coalesce: true }).length, 2);
  for (let i = 0; i < 60; i++) s = appendHistory(s, { change: step(i, i + 1), at: 0, coalesce: false });
  assert.equal(s.length, 40);
});
```

- [ ] **Step 4: Ejecutar `npm test`.** Esperado: FAIL, módulo inexistente.
- [ ] **Step 5: Implementar las funciones.** `planChange` aplica un campo solo si el valor actual es igual a `before`, comparado en profundidad y tratando un campo ausente como `null`; omite creaciones ya presentes y borrados ausentes. Dos entradas se unen si ambas tienen `coalesce`, distan 800 ms o menos y tocan los mismos elementos y campos, sin creaciones ni borrados. Una entrada vacía no se añade.
- [ ] **Step 6: Cambiar a `ElementPatch`** los campos `patch` de los eventos `element:patch` y `elements:batchPatch` de `RealtimeEvent`. En `BoardEditor.tsx` y `ObsStageClient.tsx`, los casos que reciben esos eventos usan `applyPatch`.
- [ ] **Step 7: Ejecutar `npm test && npx tsc --noEmit`.** Esperado: PASS y sin errores.
- [ ] **Step 8: Commit** `Add field-level element changes and undo history`.

---

### Task 2: Cola en orden y que no descarta cambios

**Files:**
- Modify: `src/lib/sync-queue.ts`, `src/components/BoardEditor.tsx` (creación de la cola, `persistPatch`, `persistBatchPatch`)
- Test: `src/lib/sync-queue.test.ts`

**Interfaces**
- Consumes: `mergePatches`, `toWirePatch`, `ElementPatchEntry`.
- Produces:

```ts
export class BoardSyncQueue {
  constructor(o: { boardId: string; onError?: (m: string | null) => void; onRejected?: () => void;
                   beforeSend?: () => Promise<void>; retryDelaysMs?: number[] });
  readonly version: number;                 // sube en cada enqueue
  enqueue(action: QueuedBoardAction, opts?: { delayMs?: number }): void;
  hasPendingWork(): boolean;                // incluye lo que espera por delayMs
  whenIdle(timeoutMs: number): Promise<boolean>;
  sendRemainingOnUnload(): void;
  detach(): void;                           // deja de avisar, pero termina de enviar
}
```

`QueuedBoardAction` pierde `"patch"`; todo cambio de campos es `batchPatch` con `payload.patches`.

- [ ] **Step 1: Escribir las pruebas** con `globalThis.fetch` simulado que registra los cuerpos y permite elegir respuesta, y `retryDelaysMs: [1]`.

```ts
test("no adelanta cambios: gana el último valor", ...);
// patch z; patch a x=1; controlAudio a; patch a x=3 → el último cuerpo con "a" lleva x=3
// y controlAudio se envía entre x=1 y x=3
test("agrupa lo que llega durante un envío", ...);
// 1 envío en vuelo + 5 cambios → 2 peticiones en total; la segunda contiene los 5
test("no modifica la petición que ya está en vuelo", ...);
// el cuerpo 1 queda { x: 1 }; el cambio x=2 sale en el cuerpo 2
test("conserva texto y alto enviados con retardo", ...);
// enqueue text y luego height con delayMs 20 → hasPendingWork() === true y un cuerpo con ambos campos
test("reintenta sin red y guarda todo en orden", ...);
// fetch lanza 6 veces, luego responde 200 → orden intacto, onError(null) al final, onRejected nunca
test("reintenta 500, 401, 408 y 429", ...);
test("un 403 descarta solo ese cambio y avisa al vaciarse", ...);
// 403, 200 → ambos enviados una vez; onRejected llamado 1 vez, después del segundo
test("whenIdle devuelve false al agotar el tiempo y true al terminar", ...);
test("detach termina de enviar sin avisar", ...);
```

- [ ] **Step 2: Ejecutar `npm test`.** Esperado: FAIL en las pruebas nuevas.
- [ ] **Step 3: Implementar.** Fusionar solo con el último elemento de la cola: `batchPatch` con `batchPatch`, y `controlAudio` con `controlAudio` del mismo elemento. Esperas por defecto `[350, 950, 2500, 5000, 10000]`, repitiendo la última. Cada `fetch` lleva `AbortSignal.timeout(20000)`. Es definitivo todo 4xx salvo 401, 408 y 429. `sendRemainingOnUnload` reenvía lo que está en vuelo y lo pendiente con `keepalive: true`.
- [ ] **Step 4: Adaptar el editor.** `persistPatch(id, patch)` pasa a llamar a `persistBatchPatch([{ elementId: id, patch }])`, que aplica `toWirePatch` antes de emitir y encolar. Desaparece `patchDebounceRef`: con `immediate === false` se encola con `delayMs: 140`. La limpieza del efecto llama a `detach()`; `onRejected` sustituye a `onForceResync`.
- [ ] **Step 5: Ejecutar `npm test && npx tsc --noEmit`.** Esperado: PASS.
- [ ] **Step 6: Commit** `Keep save queue ordered and retry until saved`.

---

### Task 3: Combinar cambios en el servidor

**Files:**
- Modify: `supabase/schema.sql`, `src/lib/store.ts`, `src/app/api/boards/[id]/elements/route.ts`, `src/lib/local-db.ts`

**Interfaces**
- Consumes: `applyPatch`, `mergePatches`, `ElementPatchEntry`.
- Produces: `batchPatchElements(boardId, user, patches: ElementPatchEntry[])` y `patchElement(boardId, user, elementId, patch: ElementPatch)`. Los resultados con `ok: false` incluyen `status: 400 | 403 | 404 | 500 | 503`.

- [ ] **Step 1: Añadir las funciones SQL** antes de los permisos de `schema.sql`. La expresión usa `e.data` directamente para que Postgres la recalcule si otra persona acaba de cambiar la fila.

```sql
create or replace function public.merge_element_patch(current_data jsonb, patch jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select (current_data || patch) - coalesce(
    (select array_agg(key) from jsonb_each(patch) where value = 'null'::jsonb), '{}'::text[]);
$$;

create or replace function public.patch_board_elements(target_board_id text, patches jsonb)
returns setof jsonb language plpgsql security invoker set search_path = public as $$
begin
  return query
  update public.board_elements e
  set data = public.merge_element_patch(e.data, i.patch) || jsonb_build_object(
        'id', e.id, 'boardId', e.board_id,
        'updatedAt', floor(extract(epoch from clock_timestamp()) * 1000)::bigint),
      z_index = case when jsonb_typeof(i.patch -> 'zIndex') = 'number'
                     then (i.patch ->> 'zIndex')::numeric::integer else e.z_index end,
      visible = case when jsonb_typeof(i.patch -> 'visible') = 'boolean'
                     then (i.patch ->> 'visible')::boolean else e.visible end,
      updated_at = now()
  from (select p ->> 'elementId' as element_id, coalesce(p -> 'patch', '{}'::jsonb) as patch
        from jsonb_array_elements(patches) p) i
  where e.board_id = target_board_id and e.id = i.element_id
  returning e.data;

  update public.boards set updated_at = now() where id = target_board_id;
end;
$$;

revoke all on function public.merge_element_patch(jsonb, jsonb) from public, anon;
revoke all on function public.patch_board_elements(text, jsonb) from public, anon;
grant execute on function public.merge_element_patch(jsonb, jsonb) to authenticated, service_role;
grant execute on function public.patch_board_elements(text, jsonb) to authenticated, service_role;
```

- [ ] **Step 2: Probar el SQL en un Postgres temporal.** Instalar `@electric-sql/pglite` (paquete público de npm) en una carpeta temporal fuera del proyecto. Crear los roles `anon`, `authenticated`, `service_role` y las tablas `boards` y `board_elements` sin la referencia a `auth.users`; cargar las dos funciones. Comprobar:
  - `{x: 5}` y después `{strokeColor: "red"}` sobre el mismo elemento: quedan ambos.
  - `{customFontName: null}`: la clave desaparece.
  - `{id: "otro"}`: `id` no cambia. `{visible: false, zIndex: 7}`: cambian también las columnas.
  - Elemento inexistente: cero filas y ningún error.
  - Con `set role anon`, la llamada se deniega.
  - Cargar las funciones dos veces no da error.

  PGlite tiene una sola conexión, así que no prueba dos escrituras simultáneas; eso queda para la Tarea 8 en Supabase.
- [ ] **Step 3: `store.ts`.** En la nube, `batchPatchElements` une entradas repetidas con `mergePatches` y llama a `rpc("patch_board_elements", { target_board_id, patches })`. En local usa `applyPatch`. `patchElement` delega en ella; un elemento ausente devuelve `ok: true` sin `element`. `setElementsVisibilityByAuthor` lee los elementos, filtra por autor y llama a la misma función SQL.
- [ ] **Step 4: Clasificar errores.** Permiso: 403. Tablero inexistente: 404. Error de base de datos: 500. Supabase no disponible: 503. `getUserBoardAccess` y `getBoardForUser` lanzan si Supabase devuelve `error`, en vez de tratarlo como "sin acceso". La ruta usa `res.status`, responde 500 `"Error temporal del servidor. Reintentando…"` ante excepciones y 400 si `patches` no es una lista. `formatSupabaseError` traduce `PGRST202` y `42883` a: `"Falta la función patch_board_elements en Supabase. Ejecuta el archivo supabase/schema.sql actualizado en el SQL Editor."`
- [ ] **Step 5: `local-db.ts`.** `readLocalDb` lanza `"No se pudo leer .data/db.json. El archivo no se ha modificado."` si el archivo existe y no se puede leer. La demo solo se crea cuando no existe.
- [ ] **Step 6: Comprobar en local** con `curl` y la sesión demo: `batchPatch` con `{x: 5}` y otro con `{strokeColor}` conservan ambos; `null` quita el campo; elemento inexistente responde 200; usuario sin acceso, 403. Con una copia de `.data`, dañar `db.json` produce un 500 y deja el archivo igual; restaurar la copia.
- [ ] **Step 7: Ejecutar `npm test && npx tsc --noEmit`** y hacer **commit** `Merge element patches atomically on the server`.

---

### Task 4: El editor guarda lo que se ve

**Files:**
- Create: `src/components/useBoardElements.ts`
- Modify: `src/components/BoardEditor.tsx`, `src/components/ObsStageClient.tsx`, `src/lib/client-realtime.ts`, `src/types/board.ts`, `src/lib/store.ts`, ruta `elements`

**Interfaces**
- Consumes: todo lo de la Tarea 1; `BoardSyncQueue` de la Tarea 2.
- Produces:

```ts
export function useBoardElements(o: {
  initial: BoardElement[];
  send: (ops: BoardOps, opts?: { delayMs?: number }) => void;
}): {
  elements: BoardElement[];
  elementsRef: React.RefObject<BoardElement[]>;   // siempre al día, sin esperar al dibujado
  applyElements: (next: BoardElement[] | ((prev: BoardElement[]) => BoardElement[])) => void; // no guarda
  commit: (next: BoardElement[] | ((prev: BoardElement[]) => BoardElement[]),
           opts?: { coalesce?: boolean; delayMs?: number }) => void;   // guarda e historial
  commitFields: (before: ElementPatchEntry[]) => void;  // fin de arrastre: "después" = valor actual
  revertFields: (before: ElementPatchEntry[]) => void;  // cancelar arrastre
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean;
};
```

- [ ] **Step 1: Crear el hook.** `applyElements` calcula contra `elementsRef.current`, lo asigna y llama a `setElements` con el resultado. Se elimina la asignación `elementsRef.current = elements` durante el dibujado. El historial también vive en una referencia, para que dos Ctrl+Z seguidos funcionen.
- [ ] **Step 2: `send` en el editor** emite y encola, en este orden: borrados, `upsertMany` para los creados y `batchPatch`. Sustituye a los `persist*` individuales.
- [ ] **Step 3: Pasar todas las escrituras al hook.** Ninguna llamada directa a `setElements` queda en `BoardEditor.tsx`.
  - `applyElements`: eventos remotos, recarga, movimiento en vivo, audio y video, onda decodificada, y acciones por autor.
  - `commit`: crear, duplicar, borrar, reordenar, ocultar videos, mostrar todo, borrador y cambios múltiples.
  - `commit` con `coalesce: true`: inspector, flechas del teclado y texto. El texto añade `delayMs: 140`.
  - `commitFields`: fin de mover (`x, y`), redimensionar (`x, y, width, height, x1, y1, x2, y2`) y rotar (`rotation`).

  Desaparecen `pushUndoSnapshot`, `persistReplace`, `undoStack` y `redoStack`. Audio, video y acciones por autor siguen encolando su propia acción, fuera del historial.
- [ ] **Step 4: Interrupciones.** Cada interacción de mover, redimensionar y rotar guarda sus valores iniciales como `ElementPatchEntry[]`. Al perder el foco o la visibilidad se llama a `finishInteraction()`, salvo con el borrador, que se cancela. `cancelActiveInteraction` (Escape, pausa, expulsión, paso a lectura) usa `revertFields`.
- [ ] **Step 5: Eliminar el envío del tablero completo:** acción `replace`, evento `elements:replace`, `replaceElements` y sus casos en editor y OBS. `duplicateBoard` usa `upsertManyElements`.
- [ ] **Step 6: Orden en modo local.** En vez de numerar los mensajes, se evita el desorden en origen: la conexión local guarda las peticiones en vivo en curso y expone `settled(): Promise<void>`; la cola la espera mediante `beforeSend`. En la nube `settled` resuelve al momento, porque todo viaja en orden por el mismo canal.
- [ ] **Step 7: Comprobar en el navegador** con el servidor local, comparando pantalla y `GET /api/boards/:id`:
  - Arrastre con mover y soltar en el mismo instante: coinciden.
  - Arrastre y `blur`: coinciden. Arrastre y Escape: vuelve al inicio y no se guarda.
  - Trazo interrumpido por `blur`: se conserva.
  - Color y grosor cambiados seguidos: se guardan los dos.
  - Fuente propia a integrada y recarga: sigue la integrada.
  - Reordenar una capa: la petición solo contiene `zIndex`.
  - Crear, mover, colorear, borrar; cuatro deshacer y cuatro rehacer vuelven a cada estado.
  - Dos sesiones: A mueve un elemento, B lo colorea, A deshace: vuelve la posición y se mantiene el color de B.
- [ ] **Step 8: Ejecutar `npm test && npx tsc --noEmit`** y hacer **commit** `Save exactly what the editor shows and undo only own changes`.

---

### Task 5: Recargas y salida sin pérdidas

**Files:**
- Modify: `src/components/BoardEditor.tsx`

**Interfaces — Consumes:** `version`, `whenIdle`, `hasPendingWork`, `sendRemainingOnUnload` de la Tarea 2.

- [ ] **Step 1: `resyncBoardSnapshot`** anota `version` antes de pedir. Descarta los elementos si `version` cambió, hay trabajo pendiente o hay una interacción o texto en edición. `lastHashRef` solo se actualiza cuando los datos se aplican. `onRejected` vacía `lastHashRef` y pide la recarga.
- [ ] **Step 2: Enlace a "Tus tableros".** Con trabajo pendiente, el clic espera `whenIdle(2000)` y luego navega con `router.push("/")`; mientras tanto el botón indica `Guardando…`. Ctrl/Cmd+clic conserva su comportamiento.
- [ ] **Step 3: Cierre de pestaña.** `beforeunload` pide confirmación solo si `hasPendingWork()`; `pagehide` llama a `sendRemainingOnUnload()`.
- [ ] **Step 4: Comprobar en el navegador.** Con `fetch` retrasado 1 s en la página: mover y salir muestra el cambio en la tarjeta. Con una lectura lenta iniciada antes de mover: la posición no retrocede. Con el servidor detenido: aparece el aviso; al volver a arrancarlo, los cambios se guardan solos y el aviso desaparece.
- [ ] **Step 5: Ejecutar `npm test && npx tsc --noEmit`** y hacer **commit** `Protect pending changes on reload and exit`.

---

### Task 6: Vistas previas

**Files:**
- Create: `src/lib/board-preview.ts`
- Test: `src/lib/board-preview.test.ts`
- Modify: `src/lib/store.ts`, `src/types/board.ts`, `src/components/DashboardClient.tsx`

**Interfaces — Produces:** `BoardSummary.previewError?: boolean` y

```ts
export type PreviewState = "error" | "empty" | "hidden" | "content";
export function getPreviewState(b: Pick<BoardSummary, "elementCount" | "previewElements" | "background" | "previewError">): PreviewState;
```

- [ ] **Step 1: Escribir las pruebas**

```ts
const base = { elementCount: 0, previewElements: [], background: undefined };
test("estados de la tarjeta", () => {
  assert.equal(getPreviewState(base), "empty");
  assert.equal(getPreviewState({ ...base, elementCount: 3 }), "hidden");
  assert.equal(getPreviewState({ ...base, background: { imageUrl: "/f.png" } }), "content");
  assert.equal(getPreviewState({ ...base, elementCount: 1, previewElements: [el("a")] }), "content");
  assert.equal(getPreviewState({ ...base, previewError: true }), "error");
  assert.equal(getPreviewState({ ...base, background: { imageUrl: null } }), "empty");
});
```

- [ ] **Step 2: Ejecutar `npm test`** (FAIL), implementar y repetir (PASS).
- [ ] **Step 3: `listBoardsForUser` en la nube.** La lista pide `*, board_members(id, email, role, paused), board_elements(count)`. Los elementos de cada tablero se piden aparte, en paralelo: `data`, `visible = true`, orden `z_index`, límite 40. Si falla, `previewError: true` y `console.error`. Nube y local devuelven `background`; la conversión repetida del fondo pasa a una función. El límite de 25 pasa a 40.
- [ ] **Step 4: Tarjeta.** Escala = ancho medido con `ResizeObserver` / 1920. Fondo con su `fit` y `opacity`. Textos: `Tablero vacío · 1920×1080`, `Todo está oculto`, `No se pudo cargar la vista previa`.
- [ ] **Step 5: Datos al día.** `router.refresh()` al montar, en `pageshow` con `persisted` y al volver a ser visible; `boards` y `mediaCount` se actualizan cuando llegan datos nuevos.
- [ ] **Step 6: Comprobar en el navegador** a 375, 768 y 1280 px: vacío, oculto, solo fondo y con elementos; la vista llena la tarjeta. Editar y pulsar Atrás muestra el cambio.
- [ ] **Step 7: Ejecutar `npm test && npx tsc --noEmit`** y hacer **commit** `Show real board previews on the dashboard`.

---

### Task 7: Acceso con Google

**Files:**
- Create: `src/lib/google-auth.ts`
- Test: `src/lib/google-auth.test.ts`
- Modify: `src/app/login/page.tsx`, `src/app/auth/callback/route.ts`, `src/app/page.tsx`, `README.md`

**Interfaces — Produces:**

```ts
export type LoginErrorCode = "google_disabled" | "missing_config" | "access_denied" | "auth_callback" | "google_start";
export function loginErrorMessage(code: string | null): string | null;
export function isGoogleEnabled(url: string, key: string): Promise<boolean>;
```

| Código | Texto |
|---|---|
| `google_disabled` | El acceso con Google no está activado en Supabase. |
| `missing_config` | Falta la configuración de Supabase en esta versión. Vuelve a desplegar la app con las variables de entorno. |
| `access_denied` | Cancelaste el acceso con Google. |
| `auth_callback` | No se pudo completar el acceso. Inténtalo de nuevo. |
| `google_start` | No se pudo abrir el acceso con Google. Inténtalo de nuevo. |

- [ ] **Step 1: Escribir las pruebas:** cada código devuelve su texto; `null` devuelve `null`; `"<b>x</b>"` devuelve el texto de `auth_callback`. `isGoogleEnabled` consulta `${url}/auth/v1/settings` con la cabecera `apikey`; devuelve `false` con `{external:{google:false}}` y `true` con `true`, con error de red o con respuesta no válida, para no bloquear un acceso que podría funcionar.
- [ ] **Step 2: Ejecutar `npm test`** (FAIL), implementar y repetir (PASS).
- [ ] **Step 3: Login.** El botón se desactiva mientras trabaja, comprueba la configuración y `isGoogleEnabled`, llama a `signInWithOAuth` y muestra cualquier fallo. Al cargar, lee `error` de la URL, muestra su texto y limpia la URL.
- [ ] **Step 4: Regreso.** `/auth/callback` redirige con `access_denied` si recibe ese error; en otro caso, `auth_callback`. En `/`, un `code` se reenvía a `/auth/callback?code=…` y un `error` a `/login?error=auth_callback`.
- [ ] **Step 5: README.** Añadir los tres pasos de configuración del diseño y la orden de publicación: SQL, versión nueva, recargar editores y OBS.
- [ ] **Step 6: Comprobar en el navegador:** `/login?error=access_denied` y un código inventado muestran su texto; `/?code=abc` termina en `/login?error=auth_callback`.
- [ ] **Step 7: Ejecutar `npm test && npx tsc --noEmit`** y hacer **commit** `Explain Google login failures and document setup`.

---

### Task 8: Comprobación completa

- [ ] **Step 1:** `npm test`, `npx tsc --noEmit` y `npm run build` sin errores.
- [ ] **Step 2: Uso simultáneo en local.** Dos editores con usuarios distintos y una salida OBS. Durante 30 s, ambos mueven, colorean, crean y borran a la vez. Al terminar, los dos editores, OBS y la base coinciden en elementos y campos, sin esperar a la recarga periódica.
- [ ] **Step 3: Fluidez.** Con 150 elementos, arrastrar uno antes y después de los cambios. El tiempo por movimiento no empeora de forma apreciable.
- [ ] **Step 4: Restaurar** `.data` como estaba antes de las pruebas y detener los servidores propios.
- [ ] **Step 5: Entregar a Oscar la lista para la nube:** ejecutar `schema.sql`, publicar, recargar editores y OBS, y configurar Google. Después: dos personas cambian posición y color del mismo elemento a la vez, revisar las tarjetas y entrar con Google. Hasta entonces, esos puntos se informan como **no comprobados**.
