import assert from "node:assert/strict";
import test from "node:test";
import type { ElementPatch } from "@/types/board";
import { BoardSyncQueue } from "./sync-queue.ts";

type Reply = number | "offline";
type Body = Record<string, unknown>;

/** Fake server: records what arrives and answers with `replies` (then always 200). */
function server(replies: Reply[] = []) {
  const bodies: Body[] = [];
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    const reply = replies.shift() ?? 200;
    await new Promise((r) => setTimeout(r, 5));
    if (reply === "offline") throw new TypeError("fetch failed");
    return new Response(JSON.stringify({ error: `HTTP ${reply}` }), {
      status: reply,
    });
  }) as typeof fetch;
  return bodies;
}

function setup(replies: Reply[] = []) {
  const bodies = server(replies);
  const errors: Array<string | null> = [];
  let rejected = 0;
  const queue = new BoardSyncQueue({
    boardId: "b",
    retryDelaysMs: [1],
    onError: (m) => errors.push(m),
    onRejected: () => rejected++,
  });
  const patch = (elementId: string, p: ElementPatch, delayMs?: number) =>
    queue.enqueue(
      {
        kind: "batchPatch",
        payload: { action: "batchPatch", patches: [{ elementId, patch: p }] },
      },
      { delayMs }
    );
  const audio = (elementId: string, currentTimeSec: number) =>
    queue.enqueue({
      kind: "controlAudio",
      elementId,
      payload: { action: "controlAudio", elementId, currentTimeSec },
    });
  return { queue, bodies, errors, patch, audio, rejected: () => rejected };
}

const patchesOf = (b: Body) => b.patches as unknown;

test("no adelanta cambios: gana el último valor", async () => {
  const { queue, bodies, patch, audio } = setup();
  patch("z", { x: 0 });
  patch("a", { x: 1 });
  audio("a", 7);
  patch("a", { x: 3 });
  assert.equal(await queue.whenIdle(1000), true);
  assert.deepEqual(
    bodies.map((b) => patchesOf(b) ?? b.action),
    [
      [{ elementId: "z", patch: { x: 0 } }],
      [{ elementId: "a", patch: { x: 1 } }],
      "controlAudio",
      [{ elementId: "a", patch: { x: 3 } }],
    ]
  );
});

test("agrupa lo que llega durante un envío", async () => {
  const { queue, bodies, patch } = setup();
  for (let i = 0; i < 6; i++) patch(`e${i}`, { x: i });
  await queue.whenIdle(1000);
  assert.equal(bodies.length, 2);
  assert.equal((patchesOf(bodies[1]) as unknown[]).length, 5);
});

test("solo une controles seguidos del mismo audio", async () => {
  const { queue, bodies, patch, audio } = setup();
  patch("z", { x: 0 });
  audio("a", 1);
  audio("a", 2);
  audio("b", 3);
  await queue.whenIdle(1000);
  assert.deepEqual(
    bodies.slice(1).map((b) => [b.elementId, b.currentTimeSec]),
    [
      ["a", 2],
      ["b", 3],
    ]
  );
});

test("no modifica la petición que ya está en vuelo", async () => {
  const { queue, bodies, patch } = setup(["offline"]);
  patch("a", { x: 1 });
  await new Promise((r) => setTimeout(r, 1));
  patch("a", { x: 2 });
  await queue.whenIdle(1000);
  assert.deepEqual(
    bodies.map((b) => (patchesOf(b) as Array<{ patch: Body }>)[0].patch.x),
    [1, 1, 2]
  );
});

test("conserva texto y alto enviados con retardo", async () => {
  const { queue, bodies, patch } = setup();
  patch("a", { text: "hola" }, 20);
  patch("a", { height: 90 }, 20);
  assert.equal(queue.hasPendingWork(), true);
  assert.equal(bodies.length, 0);
  await queue.whenIdle(1000);
  assert.deepEqual(bodies.map(patchesOf), [
    [{ elementId: "a", patch: { text: "hola", height: 90 } }],
  ]);
});

test("reintenta sin red y guarda todo en orden", async () => {
  const offline = Array<Reply>(6).fill("offline");
  const { queue, bodies, errors, patch, audio, rejected } = setup(offline);
  patch("a", { x: 1 });
  audio("a", 5);
  patch("a", { x: 2 });
  assert.equal(await queue.whenIdle(2000), true);
  assert.deepEqual(
    bodies.slice(6).map((b) => b.action),
    ["batchPatch", "controlAudio", "batchPatch"]
  );
  assert.equal(typeof errors[0], "string");
  assert.equal(errors.at(-1), null);
  assert.equal(rejected(), 0);
});

test("reintenta 500, 401, 408 y 429", async () => {
  const { queue, bodies, patch, rejected } = setup([500, 401, 408, 429]);
  patch("a", { x: 1 });
  await queue.whenIdle(1000);
  assert.equal(bodies.length, 5);
  assert.equal(rejected(), 0);
});

test("un 403 descarta solo ese cambio y avisa al vaciarse", async () => {
  const { queue, bodies, errors, patch, rejected } = setup([403]);
  patch("a", { x: 1 });
  patch("b", { x: 2 });
  await new Promise((r) => setTimeout(r, 7));
  assert.equal(rejected(), 0);
  await queue.whenIdle(1000);
  assert.equal(bodies.length, 2);
  assert.equal(rejected(), 1);
  assert.equal(errors.at(-1), "HTTP 403");
});

test("whenIdle devuelve false al agotar el tiempo y true al terminar", async () => {
  const { queue, patch } = setup();
  assert.equal(await queue.whenIdle(1), true);
  patch("a", { x: 1 });
  assert.equal(await queue.whenIdle(1), false);
  assert.equal(await queue.whenIdle(1000), true);
});

test("detach termina de enviar sin avisar", async () => {
  const { queue, bodies, errors, patch, rejected } = setup([200, 403]);
  patch("a", { x: 1 });
  patch("b", { x: 2 }, 20);
  queue.detach();
  await queue.whenIdle(1000);
  assert.equal(bodies.length, 2);
  assert.deepEqual(errors, []);
  assert.equal(rejected(), 0);
});

test("espera a beforeSend antes de cada envío", async () => {
  const bodies = server();
  let release = () => {};
  const queue = new BoardSyncQueue({
    boardId: "b",
    beforeSend: () => new Promise<void>((r) => (release = r)),
  });
  queue.enqueue({ kind: "delete", payload: { action: "delete" } });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(bodies.length, 0);
  release();
  await queue.whenIdle(1000);
  assert.equal(bodies.length, 1);
});

test("al cerrar reenvía lo que está en vuelo y lo pendiente", async () => {
  const { queue, bodies, patch, audio } = setup();
  patch("a", { x: 1 });
  await new Promise((r) => setTimeout(r, 1));
  audio("a", 5);
  queue.sendRemainingOnUnload();
  assert.deepEqual(
    bodies.map((b) => b.action),
    ["batchPatch", "batchPatch", "controlAudio"]
  );
  await queue.whenIdle(1000);
});

test("hasPendingField distingue los campos que aún no se han guardado", async (t) => {
  let answer = () => {};
  t.mock.method(
    globalThis,
    "fetch",
    () =>
      new Promise<Response>((resolve) => {
        answer = () => resolve(Response.json({ ok: true }));
      })
  );
  const queue = new BoardSyncQueue({ boardId: "b" });
  queue.enqueue({
    kind: "batchPatch",
    payload: {
      action: "batchPatch",
      senderId: "yo",
      patches: [{ elementId: "a", patch: { strokeColor: "red" } }],
    },
  });
  await new Promise((r) => setTimeout(r, 0));

  const conflict = (elementId: string, patch: object) =>
    queue.hasPendingField([{ elementId, patch }]);
  assert.equal(conflict("a", { strokeColor: "blue", x: 1 }), true);
  assert.equal(conflict("a", { x: 1 }), false);
  assert.equal(conflict("b", { strokeColor: "blue" }), false);

  answer();
  await queue.whenIdle(1000);
  assert.equal(conflict("a", { strokeColor: "blue" }), false);
});

test("protege la salida mientras quede algo pendiente, también sin editor", async () => {
  const page = new EventTarget();
  (globalThis as { window?: unknown }).window = page;
  try {
    const { queue, bodies, patch } = setup([500]);
    const asks = () => {
      const e = new Event("beforeunload", { cancelable: true });
      page.dispatchEvent(e);
      return e.defaultPrevented;
    };
    assert.equal(asks(), false);
    patch("a", { x: 1 });
    queue.detach();
    assert.equal(asks(), true);
    const before = bodies.length;
    page.dispatchEvent(new Event("pagehide"));
    assert.equal(bodies.length, before + 1);
    await queue.whenIdle(1000);
    assert.equal(asks(), false);
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
});

test("reabrir un tablero continúa la cola que quedó pendiente", async () => {
  const bodies = server();
  const patch = (x: number) => ({
    kind: "batchPatch" as const,
    payload: {
      action: "batchPatch",
      patches: [{ elementId: "a", patch: { x } }],
    },
  });
  const messages: Array<string | null> = [];
  const first = BoardSyncQueue.open({ boardId: "reabierto" });
  first.enqueue(patch(1));
  first.detach();
  const second = BoardSyncQueue.open({
    boardId: "reabierto",
    onError: (m) => messages.push(m),
  });
  assert.equal(second, first);
  second.enqueue(patch(2));
  assert.equal(await second.whenIdle(1000), true);
  assert.deepEqual(
    bodies.map((b) => patchesOf(b)),
    [
      [{ elementId: "a", patch: { x: 1 } }],
      [{ elementId: "a", patch: { x: 2 } }],
    ]
  );
  assert.ok(messages.length > 0);
  second.detach();
  assert.notEqual(BoardSyncQueue.open({ boardId: "reabierto" }), first);
});
