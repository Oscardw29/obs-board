import assert from "node:assert/strict";
import test from "node:test";
import { isPermanentDbError } from "./db-errors.ts";

test("solo se descarta un cambio que nunca podría guardarse", () => {
  // Enlace demasiado largo, datos inválidos, clave repetida, permisos
  assert.equal(isPermanentDbError(414, undefined), true);
  assert.equal(isPermanentDbError(400, "22P02"), true);
  assert.equal(isPermanentDbError(409, "23505"), true);
  assert.equal(isPermanentDbError(403, "42501"), true);
  // Sin red, base caída, límite de uso, sesión caducada
  assert.equal(isPermanentDbError(0, ""), false);
  assert.equal(isPermanentDbError(503, undefined), false);
  assert.equal(isPermanentDbError(429, undefined), false);
  assert.equal(isPermanentDbError(401, "PGRST301"), false);
  // Falta ejecutar schema.sql: se guarda en cuanto se ejecute
  assert.equal(isPermanentDbError(404, "PGRST202"), false);
  assert.equal(isPermanentDbError(404, "42883"), false);
});
