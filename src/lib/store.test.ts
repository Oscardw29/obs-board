import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import type { User } from "@/types/board";

// The app's imports have no extension and next/headers only exists inside Next
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/headers") return next("next/headers.js", context);
    if (specifier.startsWith("@/")) {
      return next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    if (/^\.{1,2}\//.test(specifier) && !/\.\w+$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.test";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test";
process.env.SUPABASE_SECRET_KEY = "test";

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {
  boards: [
    { id: "b1", title: "Ajeno", owner_id: "dueno", created_at: "", updated_at: "" },
  ],
  board_members: [
    { id: "m1", board_id: "b1", email: "axb@test.local", role: "editor", paused: false },
  ],
  board_elements: [],
  media_assets: [
    { id: "med1", owner_id: "ana", board_id: "b2", name: "logo", type: "image", url: "/logo.png" },
  ],
};

/** Applies the filters the way Postgres does, wildcards of ilike included. */
function matches(row: Row, column: string, filter: string): boolean {
  const value = String(row[column]);
  const [, op, arg] = /^(\w+)\.(.*)$/s.exec(filter)!;
  if (op === "eq") return value === arg;
  if (op === "neq") return value !== arg;
  if (op === "in") return arg.slice(1, -1).split(",").includes(value);
  assert.equal(op, "ilike");
  const pattern = arg
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/[%*]/g, ".*")
    .replace(/_/g, ".");
  return new RegExp(`^${pattern}$`, "i").test(value);
}

globalThis.fetch = async (input, init) => {
  const url = new URL(String(input));
  const table = tables[url.pathname.split("/").pop()!];
  if (init?.method === "POST") {
    const row = JSON.parse(String(init.body)) as Row;
    table.push(row);
    return Response.json(row, { status: 201 });
  }
  const filters = [...url.searchParams].filter(
    ([key]) => !["select", "order", "limit"].includes(key)
  );
  const rows = table.filter((row) => filters.every(([c, f]) => matches(row, c, f)));
  if (init?.method === "PATCH") {
    for (const row of rows) Object.assign(row, JSON.parse(String(init.body)));
  }
  const single = new Headers(init?.headers).get("accept")?.includes("pgrst.object");
  return Response.json(single ? rows[0] : rows);
};

const store = await import("./store.ts");
const person = (email: string): User => ({ id: email, email, name: email }) as User;

test("un correo con guion bajo no entra con el permiso de otro parecido", async () => {
  assert.equal(await store.getUserBoardAccess("b1", person("a_b@test.local")), null);
  assert.deepEqual(await store.listBoardsForUser(person("a_b@test.local")), []);
});

test("el miembro invitado entra aunque su correo llegue con mayúsculas", async () => {
  const member = person("AxB@Test.local");
  assert.deepEqual(await store.getUserBoardAccess("b1", member), {
    role: "editor",
    paused: false,
  });
  assert.deepEqual((await store.listBoardsForUser(member)).map((b) => b.id), ["b1"]);
});

test("invitar un correo parecido crea otro miembro en vez de cambiar el existente", async () => {
  const { member, error } = await store.inviteBoardMember(
    "b1",
    person("dueno"),
    "a_b@test.local",
    "viewer"
  );
  assert.equal(error, undefined);
  assert.equal(member?.email, "a_b@test.local");
  assert.equal(tables.board_members[0].role, "editor");
});

test("un archivo solo se mueve a un tablero que puedes editar", async () => {
  const [asset] = tables.media_assets;
  const ana = { ...person("ana@test.local"), id: "ana" };

  const denied = await store.updateMediaAsset(ana, "med1", { boardId: "b1" });
  assert.deepEqual(denied, {
    ok: false,
    error: "Sin permisos para mover el archivo a ese tablero.",
  });
  assert.equal(asset.board_id, "b2");

  // Same board or none: nothing is moved into someone else's board
  assert.equal((await store.updateMediaAsset(ana, "med1", { boardId: "b2" })).ok, true);
  assert.equal((await store.updateMediaAsset(ana, "med1", { boardId: null })).ok, true);
  assert.equal(asset.board_id, null);

  const editor = { ...person("axb@test.local"), id: "ana" };
  assert.equal((await store.updateMediaAsset(editor, "med1", { boardId: "b1" })).ok, true);
  assert.equal(asset.board_id, "b1");
});
