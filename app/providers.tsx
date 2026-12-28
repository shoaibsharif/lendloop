"use client";
import {
  ConvexReactClient,
  ConvexProviderWithAuth,
  ConvexProvider,
} from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { useAuth } from "@clerk/nextjs";
import {
  useState,
  useEffect,
  useContext,
  createContext,
  useCallback,
} from "react";
import { demoAccounts } from "@/lib/catalog";

export const clerk = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
export const demo =
  !clerk &&
  process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_LOCAL_DEMO === "1";
const DemoUser = createContext<string | null | undefined>(undefined);

function useDemoAuth() {
  const account = useContext(DemoUser);
  const fetchAccessToken = useCallback(async () => {
    if (!account) return null;
    const res = await fetch(
      "/api/demo?account=" + encodeURIComponent(account),
      { method: "POST" },
    );
    return res.ok ? (await res.json()).token : null;
  }, [account]);
  return {
    isLoading: account === undefined,
    isAuthenticated: Boolean(account),
    fetchAccessToken,
  };
}

export function switchDemo(id: string | null) {
  if (id) sessionStorage.setItem("lendloop-user", id);
  else sessionStorage.removeItem("lendloop-user");
  location.reload();
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() =>
    process.env.NEXT_PUBLIC_CONVEX_URL
      ? new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL)
      : null,
  );
  const [account, setAccount] = useState<string | null>();
  useEffect(() => {
    if (demo)
      setAccount(
        demoAccounts.find(
          (a) => a.subject === sessionStorage.getItem("lendloop-user"),
        )?.subject ?? null,
      );
  }, []);
  if (!client)
    return (
      <main className="shell empty">
        Connect a Convex deployment to load the neighborhood board.
      </main>
    );
  if (clerk)
    return (
      <ConvexProviderWithClerk client={client} useAuth={useAuth}>
        {children}
      </ConvexProviderWithClerk>
    );
  if (!demo) return <ConvexProvider client={client}>{children}</ConvexProvider>;
  return (
    <DemoUser.Provider value={account}>
      <ConvexProviderWithAuth client={client} useAuth={useDemoAuth}>
        {children}
      </ConvexProviderWithAuth>
    </DemoUser.Provider>
  );
}
