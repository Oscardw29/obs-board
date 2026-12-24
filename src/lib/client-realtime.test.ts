import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import type { RealtimeEvent } from "@/types/board";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      return next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    if (/^\.{1,2}\//.test(specifier) && !/\.\w+$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const { connectBoardRealtime } = await import("./client-realtime.ts");

test("en local, devolver algo a su sitio espera a los movimientos en camino", async () => {
  const sent: string[] = [];
  const answers: Array<() => void> = [];
  globalThis.EventSource = class {
    addEventListener() {}
    close() {}
  } as unknown as typeof EventSource;
  globalThis.fetch = ((_url, init) => {
    sent.push(JSON.parse(String(init?.body)).elementId);
    return new Promise<Response>((resolve) => answers.push(() => resolve(new Response())));
  }) as typeof fetch;

  const conn = connectBoardRealtime({
    boardId: "b1",
    clientId: "c1",
    onEvent: () => {},
  });
  const event = (elementId: string) =>
    ({ type: "stroke:end", senderId: "c1", elementId }) as RealtimeEvent;
  const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

  conn.sendEphemeral(event("mueve"));
  conn.sendEphemeral(event("vuelve"), { afterPending: true });
  let settled = false;
  void conn.settled().then(() => (settled = true));
  await tick();
  assert.deepEqual(sent, ["mueve"]);

  answers[0]();
  await tick();
  assert.deepEqual(sent, ["mueve", "vuelve"]);
  assert.equal(settled, false, "guardar también espera al aviso de vuelta");

  answers[1]();
  await tick();
  assert.equal(settled, true);
});
