const LOGIN_ERRORS = {
  google_disabled: "El acceso con Google no está activado en Supabase.",
  missing_config:
    "Falta la configuración de Supabase en esta versión. Vuelve a desplegar la app con las variables de entorno.",
  access_denied: "Cancelaste el acceso con Google.",
  auth_callback: "No se pudo completar el acceso. Inténtalo de nuevo.",
  google_start: "No se pudo abrir el acceso con Google. Inténtalo de nuevo.",
};

export type LoginErrorCode = keyof typeof LOGIN_ERRORS;

/** The code can come from the URL, so unknown values get a generic text. */
export function loginErrorMessage(code: string | null): string | null {
  if (code === null) return null;
  return Object.hasOwn(LOGIN_ERRORS, code)
    ? LOGIN_ERRORS[code as LoginErrorCode]
    : LOGIN_ERRORS.auth_callback;
}

/** False only when Supabase says so: a failed check must not block a login that could work. */
export async function isGoogleEnabled(
  url: string,
  key: string
): Promise<boolean> {
  try {
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(5000),
    });
    const settings = (await res.json()) as { external?: { google?: boolean } };
    return settings.external?.google !== false;
  } catch {
    return true;
  }
}
