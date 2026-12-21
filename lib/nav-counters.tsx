"use client";

/**
 * Light-weight provider for the dynamic counters shown next to sidebar items
 * (renewals pending, future ones). It fetches on mount and exposes a
 * `refresh` callback so a page that changes data can trigger an update
 * without waiting for the next poll.
 */

import * as React from "react";
import { fetchPendingRenewalCount } from "@/lib/data/renewals";

interface NavCountersValue {
  pendingRenewals: number;
  refresh: () => void;
}

const NavCountersContext = React.createContext<NavCountersValue>({
  pendingRenewals: 0,
  refresh: () => {},
});

/** Poll interval — low enough to feel fresh, high enough to be free. */
const POLL_MS = 60_000;

export function NavCountersProvider({ children }: { children: React.ReactNode }) {
  const [pendingRenewals, setPendingRenewals] = React.useState(0);

  const refresh = React.useCallback(() => {
    fetchPendingRenewalCount()
      .then((n) => setPendingRenewals(n))
      .catch(() => {
        /* silent: a stale 0 is fine, nav badges must never crash the layout */
      });
  }, []);

  React.useEffect(() => {
    refresh();
    const t = setInterval(refresh, POLL_MS);
    return () => clearInterval(t);
  }, [refresh]);

  const value = React.useMemo(
    () => ({ pendingRenewals, refresh }),
    [pendingRenewals, refresh],
  );

  return (
    <NavCountersContext.Provider value={value}>
      {children}
    </NavCountersContext.Provider>
  );
}

export function useNavCounters(): NavCountersValue {
  return React.useContext(NavCountersContext);
}
