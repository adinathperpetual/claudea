import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const Ctx = createContext(null);

/** Session-wide data: who is signed in, company settings, offices, holidays. */
export function AppProvider({ value, children }) {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const v = useMemo(() => ({ ...value, version, refresh }), [value, version, refresh]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  return c || { version: 0, refresh: () => {} };
}
