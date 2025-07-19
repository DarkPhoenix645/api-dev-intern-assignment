"use client";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
// import DashboardPage from "./dashboard/page";
import { apiFetch } from "@/lib/api";
import { useRouter, usePathname } from "next/navigation";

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

export default function RootLayout({ children }: { children: any }) {
  const publicRoutes = ["/", "/login", "/register"];
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    async function checkAuth() {
      setLoading(true);
      try {
        const res = await apiFetch("/api/auth/me");
        if (res.ok) {
          const user = await res.json();
          setUser(user);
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
  }, []);
  useEffect(() => {
    if (!loading && user === null && !publicRoutes.includes(pathname)) {
      router.replace("/");
    }
    // No redirect for logged-in users on public routes
  }, [user, pathname, router, loading]);
  function AuthButtons() {
    if (!loading && user) {
      return (
        <button
          className="flex items-center gap-2 px-4 py-2 rounded bg-destructive text-destructive-foreground font-medium transition-transform hover:scale-105 active:scale-95"
          onClick={async () => {
            await apiFetch("/api/auth/logout", { method: "POST" });
            setUser(null);
          }}
        >
          <LogOut className="w-5 h-5" />
          <span>Logout</span>
        </button>
      );
    }
    return null;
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
          <div className="min-h-screen flex flex-col">
            {/* Top Bar */}
            <div className="sticky top-0 flex items-center justify-between px-6 py-4 border-b border-border bg-background/80 backdrop-blur z-10">
              <div className="flex items-center gap-2">
                <Link href="/" className="font-bold text-xl tracking-tight">
                  Visitor Analytics
                </Link>
              </div>
              <div className="flex gap-2 items-center">
                <AuthButtons />
              </div>
            </div>
            {/* Main Content */}
            <div className="flex flex-1 min-h-0">
              <main className="flex-1 flex flex-col min-h-0">{children}</main>
            </div>
          </div>
          <Toaster />
        </AuthContext.Provider>
      </body>
    </html>
  );
}
