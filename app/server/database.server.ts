// What the server's stores need of the database, and what is safe to report
// when it fails.

// The part of a Postgres pool that the stores use.
export type Queryable = {
  query(
    text: string,
    values: unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
};

// A short code from a database or network error, never its message, which
// can carry details of the connection.
export function readErrorCode(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[\w-]{1,40}$/.test(code)
    ? code
    : undefined;
}
