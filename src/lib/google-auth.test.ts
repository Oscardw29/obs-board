import assert from "node:assert/strict";
import test from "node:test";
import { isGoogleEnabled, loginErrorMessage } from "./google-auth.ts";

test("cada código muestra su texto", () => {
  assert.equal(
    loginErrorMessage("google_disabled"),
    "El acceso con Google no está activado en Supabase."
  );
  assert.equal(
    loginErrorMessage("missing_config"),
    "Falta la configuración de Supabase en esta versión. Vuelve a desplegar la app con las variables de entorno."
  );
  assert.equal(
    loginErrorMessage("access_denied"),
    "Cancelaste el acceso con Google."
  );
  assert.equal(
    loginErrorMessage("google_start"),
    "No se pudo abrir el acceso con Google. Inténtalo de nuevo."
  );
  assert.equal(loginErrorMessage(null), null);
});

test("un código desconocido nunca se muestra tal cual", () => {
  const generic = "No se pudo completar el acceso. Inténtalo de nuevo.";
  for (const code of ["auth_callback", "<b>x</b>", "toString", ""]) {
    assert.equal(loginErrorMessage(code), generic);
  }
});

test("isGoogleEnabled solo dice que no cuando Supabase lo confirma", async (t) => {
  let answer: () => Promise<Response>;
  const calls: Array<[string, unknown]> = [];
  t.mock.method(globalThis, "fetch", (url: string, init?: RequestInit) => {
    calls.push([url, init?.headers]);
    return answer();
  });
  const check = (fn: typeof answer) => {
    answer = fn;
    return isGoogleEnabled("https://x.supabase.co", "clave");
  };

  assert.equal(
    await check(async () => Response.json({ external: { google: false } })),
    false
  );
  assert.deepEqual(calls[0], [
    "https://x.supabase.co/auth/v1/settings",
    { apikey: "clave" },
  ]);
  assert.equal(
    await check(async () => Response.json({ external: { google: true } })),
    true
  );
  assert.equal(await check(async () => new Response("no json")), true);
  assert.equal(
    await check(async () => {
      throw new TypeError("sin red");
    }),
    true
  );
});
