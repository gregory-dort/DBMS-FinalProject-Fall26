import { useState } from "react";
import { errorMessage } from "../api/http";

/**
 * State for one button/form that changes data (the write-side twin of useApi).
 *
 *   const sell = useAction(sellProduct);
 *   const result = await sell.run({ productId, quantity });   // undefined if it failed
 *   {sell.error && <p>{sell.error}</p>}
 */
export function useAction<A extends unknown[], R>(action: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(...args: A): Promise<R | undefined> {
    setPending(true);
    setError(null);
    try {
      return await action(...args);
    } catch (err) {
      setError(errorMessage(err));
      return undefined;
    } finally {
      setPending(false);
    }
  }

  return { run, pending, error, setError };
}
