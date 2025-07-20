"use client";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { X } from "lucide-react";
// import DashboardPage from "./dashboard/page";
import { apiFetch } from "@/lib/api";
import { useRouter, usePathname } from "next/navigation";
import useMediaQuery from "@/lib/useMediaQuery";
import { Button } from "@/components/ui/button";
import { getWsTicket } from "@/lib/analytics";
import { BASE_WS_URL } from "@/lib/api";

type AuthContextType = {
  user: any;
  setUser: (u: any) => void;
  loading: boolean;
  selectedTab: string;
  setSelectedTab: (tab: string) => void;
  searchValue: string;
  setSearchValue: (v: string) => void;
  searchTags: string[];
  setSearchTags: (tags: string[]) => void;
};
const AuthContext = createContext<AuthContextType>({
  user: null,
  setUser: () => {},
  loading: false,
  selectedTab: "notes",
  setSelectedTab: () => {},
  searchValue: "",
  setSearchValue: () => {},
  searchTags: [],
  setSearchTags: () => {},
});
export function useAuth() {
  return useContext(AuthContext);
}

export const LayoutContext = createContext({
  setConnectionStatus: (_: string | null) => {},
  setDashboardCount: (_: number | null) => {},
});

declare global {
  interface Window {
    dashboardWsRef?: WebSocket;
    dashboardUsageWsRef?: WebSocket;
  }
}

export default function RootLayout({ children }: { children: any }) {
  const publicRoutes = ["/", "/login", "/register"];
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  // Responsive toast position
  const isMobile = useMediaQuery("(max-width: 640px)");
  const toastPosition = isMobile ? "top-center" : "top-right";

  // Connection status bar state (to be set by dashboard pages via context or props)
  // For now, just a placeholder. Will be set by dashboard pages.
  const [connectionStatus, setConnectionStatus] = useState<string | null>(null);
  const [dashboardCount, setDashboardCount] = useState<number | null>(null);

  useEffect(() => {
    async function checkAuth() {
      setLoading(true);
      try {
        const res = await apiFetch("/api/auth/me");
        if (res.ok) {
          const data = await res.json();
          setUser(data.redactedUser);
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    }
    checkAuth();
  }, [pathname]);
  useEffect(() => {
    if (!loading && user === null && !publicRoutes.includes(pathname)) {
      router.replace("/");
    }
    // No redirect for logged-in users on public routes
  }, [user, pathname, router, loading]);
  useEffect(() => {
    const origPush = router.push;
    router.push = async (url, ...args) => {
      const currentPath = pathname;
      let ws: WebSocket | undefined;
      if (currentPath === "/dashboard") {
        ws = window.dashboardWsRef;
      } else if (currentPath === "/dashboard-usage") {
        ws = window.dashboardUsageWsRef;
      }
      if (ws && ws.readyState === 1) {
        await new Promise<void>((resolve) => {
          ws.onclose = () => resolve();
          ws.close();
        });
      }
      return origPush(url, ...args);
    };
    // Intercept <a> clicks globally
    const handleClick = async (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === "A") {
        const href = (target as HTMLAnchorElement).getAttribute("href");
        if (!href) return;
        const currentPath = pathname;
        let ws: WebSocket | undefined;
        if (currentPath === "/dashboard") {
          ws = window.dashboardWsRef;
        } else if (currentPath === "/dashboard-usage") {
          ws = window.dashboardUsageWsRef;
        }
        if (ws && ws.readyState === 1) {
          e.preventDefault();
          await new Promise<void>((resolve) => {
            ws.onclose = () => resolve();
            ws.close();
          });
          window.location.href = href;
        }
      }
    };
    window.addEventListener("click", handleClick, true);
    return () => {
      window.removeEventListener("click", handleClick, true);
      router.push = origPush;
    };
  }, [pathname, router]);
  function AuthButtons() {
    if (!loading && user) {
      return (
        <Button
          variant="destructive"
          className="px-4 py-2 text-base font-medium rounded transition-colors hover:bg-red-600 hover:text-white h-auto"
          onClick={async () => {
            await apiFetch("/api/auth/logout", { method: "POST" });
            setUser(null);
          }}
        >
          <LogOut className="w-5 h-5 mr-2" />
          Logout
        </Button>
      );
    }
    return null;
  }

  // Top bar button logic
  let topBarButton = null;
  if (pathname === "/dashboard") {
    topBarButton = (
      <Button
        variant="outline"
        className="ml-4 px-4 py-2 text-base font-medium rounded transition-colors hover:bg-primary/10 hover:text-primary h-auto border-primary"
        onClick={async () => {
          // Try to access wsRef from window (set in dashboard/page.tsx)
          const ws =
            typeof window !== "undefined"
              ? (window.dashboardWsRef as WebSocket | undefined)
              : undefined;
          if (ws && ws.readyState === 1) {
            await new Promise<void>((resolve) => {
              ws.onclose = () => resolve();
              ws.close();
            });
          }
          router.push("/dashboard-usage");
        }}
      >
        Dash Usage
      </Button>
    );
  } else if (pathname === "/dashboard-usage") {
    topBarButton = (
      <Link href="/dashboard">
        <Button
          variant="outline"
          className="ml-4 px-4 py-2 text-base font-medium rounded transition-colors hover:bg-primary/10 hover:text-primary h-auto border-primary"
        >
          Dashboard
        </Button>
      </Link>
    );
  }

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>Visitor Analytics</title>
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body className={`antialiased bg-background text-foreground`}>
        <AuthContext.Provider
          value={{
            user,
            setUser,
            loading,
            selectedTab: "dashboard",
            setSelectedTab: () => {},
            searchValue: "",
            setSearchValue: () => {},
            searchTags: [],
            setSearchTags: () => {},
          }}
        >
          <LayoutContext.Provider
            value={{ setConnectionStatus, setDashboardCount }}
          >
            <div className="min-h-screen flex flex-col">
              {/* Top Bar */}
              <div className="sticky top-0 flex items-center justify-between px-6 py-4 border-b border-border bg-background/80 backdrop-blur z-10">
                <div className="flex items-center gap-2">
                  <Link href="/" className="font-bold text-xl tracking-tight">
                    Analytics
                  </Link>
                </div>
                <div className="flex gap-2 items-center">
                  {topBarButton}
                  <AuthButtons />
                </div>
              </div>
              {/* Main Content */}
              <div className="flex flex-1 min-h-0">
                <main className="flex-1 flex flex-col min-h-0">{children}</main>
              </div>
              {/* Floating Connection Status Bar */}
              {["/dashboard", "/dashboard-usage"].includes(pathname) &&
                connectionStatus && (
                  <div className="fixed bottom-0 left-0 w-full z-50 flex flex-col items-center px-2 pb-2 sm:pb-4">
                    <div
                      className={`
                      w-full sm:w-auto sm:inline-flex mx-auto
                      flex flex-row items-center justify-center gap-4
                      px-4 py-3 rounded-full shadow-2xl border border-border
                      bg-background/95 backdrop-blur
                      ${
                        connectionStatus === "Connected"
                          ? "ring-2 ring-green-400"
                          : connectionStatus === "Reconnecting"
                          ? "ring-2 ring-yellow-400"
                          : "ring-2 ring-red-400"
                      }
                    `}
                    >
                      {dashboardCount !== null && pathname === "/dashboard" && (
                        <span className="flex items-center gap-2 text-base sm:text-xl font-bold">
                          <span className="bg-primary/10 text-primary px-4 py-2 rounded-full">
                            {dashboardCount === null ||
                            dashboardCount === undefined
                              ? "-"
                              : dashboardCount}
                          </span>
                        </span>
                      )}
                      <span
                        className={`flex items-center gap-2 text-base sm:text-xl font-bold`}
                      >
                        <span
                          className={`px-4 py-2 rounded-full text-sm sm:text-lg font-semibold tracking-wide
                        ${
                          connectionStatus === "Connected"
                            ? "bg-green-200 text-green-800"
                            : connectionStatus === "Reconnecting"
                            ? "bg-yellow-200 text-yellow-800"
                            : "bg-red-200 text-red-800"
                        }
                      `}
                        >
                          {connectionStatus}
                        </span>
                      </span>
                    </div>
                  </div>
                )}
            </div>
            <Toaster
              position={isMobile ? "bottom-center" : "bottom-right"}
              toastOptions={{ className: "mb-18 sm:mb-4" }}
              closeButton={true}
            />
          </LayoutContext.Provider>
        </AuthContext.Provider>
      </body>
    </html>
  );
}
