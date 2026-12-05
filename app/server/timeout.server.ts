// How long the server waits for the session, the database and other
// services.

// How long a request may wait for the session or the database.
export const accountStoreTimeout = 5000;

// Rejects if the work takes longer than the timeout.
export async function withTimeout<Result>(
  work: Promise<Result>,
  timeout: number,
): Promise<Result> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("timed out")), timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
