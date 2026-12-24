const RETRYABLE_STATUS = new Set([401, 408, 429]);
/** Function missing from the database or from the API's cached schema. */
const MISSING_FUNCTION = new Set(["PGRST202", "42883"]);

/** True when sending the same change again can never succeed. */
export function isPermanentDbError(
  httpStatus: number,
  code: string | undefined
): boolean {
  return (
    httpStatus >= 400 &&
    httpStatus < 500 &&
    !RETRYABLE_STATUS.has(httpStatus) &&
    !MISSING_FUNCTION.has(code ?? "")
  );
}
