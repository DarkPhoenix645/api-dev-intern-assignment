"use client";
import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useContext,
} from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Toaster, toast } from "sonner";
import {
  BarChart2,
  Users,
  Globe,
  RefreshCw,
  Filter,
  X,
  List,
} from "lucide-react";
import { getWsTicket } from "@/lib/analytics";
import { BASE_WS_URL } from "@/lib/api";
import { LayoutContext } from "@/app/layout";
import { useRouter, usePathname } from "next/navigation";

// Helper for formatting time
function formatTimeAgo(dateStr: any) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = Math.floor((Number(now) - Number(date)) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

// Add color maps for event types and pages
const EVENT_TYPE_COLORS: Record<string, string> = {
  pageview: "bg-blue-200 text-blue-800",
  filter_applied: "bg-green-200 text-green-800",
  click: "bg-purple-200 text-purple-800",
  login: "bg-yellow-200 text-yellow-800",
  logout: "bg-red-200 text-red-800",
  default: "bg-gray-200 text-gray-800",
};
const PAGE_COLORS: Record<string, string> = {
  "/": "bg-gray-200 text-gray-800",
  "/example-one": "bg-blue-100 text-blue-800",
  "/example-two": "bg-green-100 text-green-800",
  "/dashboard": "bg-purple-100 text-purple-800",
  default: "bg-gray-100 text-gray-800",
};

// Helper to compute currentPage and duration for a session
function getSessionComputedFields(session: any) {
  const pages = Array.isArray(session.pages) ? session.pages : [];
  const currentPage = pages.length > 0 ? pages[pages.length - 1] : null;
  let duration = null;
  if (session.startedAt && session.lastActive) {
    const start = new Date(session.startedAt).getTime();
    const end = new Date(session.lastActive).getTime();
    duration = Math.max(0, Math.floor((end - start) / 1000));
  }
  return { currentPage, duration };
}

export default function DashboardPage() {
  // Local state for dashboard data
  const [wsTicket, setWsTicket] = useState<string | null>(null);
  const [wsStatus, setWsStatus] = useState<string>("Connecting");
  const wsRef = useRef<WebSocket | null>(null);
  const wsRetryRef = useRef(0);
  const [totalDashboards, setTotalDashboards] = useState<number | null>(null);
  const [activeVisitors, setActiveVisitors] = useState<number>(0);
  const [totalToday, setTotalToday] = useState<number>(0);
  const [pagesVisited, setPagesVisited] = useState<any>({});
  const [visitorFeed, setVisitorFeed] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionInfo, setSessionInfo] = useState<Record<string, any>>({});
  const [miniChart, setMiniChart] = useState<any[]>([]);
  const [sessionJourneys, setSessionJourneys] = useState<
    Record<string, { page: string; timestamp?: string }[]>
  >({});
  const [filter, setFilter] = useState<{ country: string; page: string }>({
    country: "",
    page: "",
  });
  const [sessionModal, setSessionModal] = useState<any>(null);
  const [resetKey, setResetKey] = useState<number>(0);
  const layoutCtx = useContext(LayoutContext);
  // Add a ref to track if pageview has been sent
  const pageviewSentRef = useRef(false);

  // Add state and refs for dashboard-usage WebSocket
  const [usageWsTicket, setUsageWsTicket] = useState<string | null>(null);
  const usageWsRef = useRef<WebSocket | null>(null);
  const usageWsRetryRef = useRef(0);

  const pathname = usePathname();

  // Close WebSocket connections when navigating away from /dashboard
  useEffect(() => {
    if (pathname !== "/dashboard") {
      if (wsRef.current) wsRef.current.close();
      if (usageWsRef.current) usageWsRef.current.close();
    }
    // Also clean up on unmount
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (usageWsRef.current) usageWsRef.current.close();
    };
  }, [pathname]);

  // Get wsTicket on mount
  useEffect(() => {
    let isMounted = true;
    getWsTicket().then((ticket) => {
      if (isMounted) setWsTicket(ticket);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Get usageWsTicket on mount
  useEffect(() => {
    let isMounted = true;
    getWsTicket().then((ticket) => {
      if (isMounted) setUsageWsTicket(ticket);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Refactor analytics WebSocket connection logic
  useEffect(() => {
    if (!wsTicket) return;
    let ws: WebSocket | null = null;
    let isMounted = true;

    function connect() {
      ws = new window.WebSocket(
        `${BASE_WS_URL}/ws/analytics?wsTicket=${wsTicket}`
      );
      wsRef.current = ws;
      ws.onopen = () => {
        setWsStatus("Connected");
        wsRetryRef.current = 0;
      };
      ws.onclose = () => {
        setWsStatus("Reconnecting");
        if (isMounted) {
          setTimeout(connect, 2000);
        }
      };
      ws.onerror = () => {
        setWsStatus("Disconnected");
      };
      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data);
          // Show toast for server-issued alerts
          if (msg.event_type === "alert" && msg.data?.message) {
            let style = {};
            switch (msg.data.level) {
              case "info":
                style = { background: "#2563eb", color: "white" };
                break;
              case "warning":
                style = { background: "#facc15", color: "#1e293b" };
                break;
              case "milestone":
                style = { background: "#22c55e", color: "white" };
                break;
              default:
                style = { background: "#334155", color: "white" };
            }
            toast(msg.data.message, { style });
          }
          // Handle invalid/expired wsTicket
          if (
            msg.event_type === "alert" &&
            msg.data?.level === "warning" &&
            msg.data?.message ===
              "Invalid or expired wsTicket. Connection refused." &&
            wsRetryRef.current < 3
          ) {
            wsRetryRef.current++;
            const newTicket = await getWsTicket();
            if (newTicket) {
              if (wsRef.current) wsRef.current.close();
              setWsTicket(newTicket);
            }
            return;
          }
          switch (msg.event_type || msg.type) {
            case "initial_data":
              setTotalDashboards(msg.data.totalDashboards ?? null);
              setActiveVisitors(msg.data.stats?.totalActive ?? 0);
              setTotalToday(msg.data.stats?.totalToday ?? 0);
              setPagesVisited(msg.data.stats?.pagesVisited ?? {});
              setVisitorFeed(msg.data.visitorFeed ?? []);
              setMiniChart(msg.data.miniChart ?? []);
              setSessionInfo(msg.data.sessionInfo ?? {});
              setSessions(msg.data.sessions ?? []);
              // Populate sessionJourneys from sessions array
              if (Array.isArray(msg.data.sessions)) {
                const journeys: Record<string, { page: string }[]> = {};
                msg.data.sessions.forEach((session: any) => {
                  if (session.sessionId && Array.isArray(session.pages)) {
                    journeys[session.sessionId] = session.pages.map(
                      (page: string) => ({ page })
                    );
                  }
                });
                setSessionJourneys(journeys);
              }
              break;
            case "user_connected":
              setTotalDashboards(msg.data.totalDashboards ?? null);
              break;
            case "user_disconnected":
              setTotalDashboards(msg.data.totalDashboards ?? null);
              break;
            case "visitor_update": {
              setActiveVisitors(msg.data.stats.totalActive);
              setTotalToday(msg.data.stats.totalToday);
              setPagesVisited(msg.data.stats.pagesVisited);
              setVisitorFeed((prev) => [msg.data.event, ...prev].slice(0, 50));
              setMiniChart((prev) => {
                const now = Date.now();
                const newChart = [
                  ...prev,
                  { timestamp: now, count: msg.data.stats.totalActive },
                ];
                // Keep only last 10 minutes
                return newChart.filter(
                  (d) => now - d.timestamp < 10 * 60 * 1000
                );
              });
              // Update sessionJourneys with new event
              if (
                msg.data.event &&
                msg.data.event.sessionId &&
                msg.data.event.page
              ) {
                setSessionJourneys((prev) => {
                  const sid = msg.data.event.sessionId;
                  const timeline = prev[sid] ? [...prev[sid]] : [];
                  timeline.push({
                    page: msg.data.event.page,
                    timestamp: msg.data.event.timestamp,
                  });
                  return { ...prev, [sid]: timeline };
                });
              }
              break;
            }
            case "session_activity": {
              setSessions((prev) => {
                const idx = prev.findIndex(
                  (s) => s.sessionId === msg.data.sessionId
                );
                if (idx !== -1) {
                  const updated = [...prev];
                  updated[idx] = msg.data;
                  return updated;
                } else {
                  return [...prev, msg.data];
                }
              });
              // Also update sessionJourneys if journey array is present
              if (msg.data.sessionId && Array.isArray(msg.data.journey)) {
                setSessionJourneys((prev) => ({
                  ...prev,
                  [msg.data.sessionId]: msg.data.journey.map(
                    (page: string) => ({
                      page,
                    })
                  ),
                }));
              }
              break;
            }
            case "alert":
              // Optionally handle alerts globally
              break;
            default:
              break;
          }
        } catch (e) {
          // ignore
        }
      };
    }

    connect();
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, [wsTicket]);

  // Refactor usage WebSocket connection logic
  useEffect(() => {
    if (!usageWsTicket) return;
    let ws: WebSocket | null = null;
    let isMounted = true;

    function connect() {
      ws = new window.WebSocket(
        `${BASE_WS_URL}/ws/dashboard-usage?wsTicket=${usageWsTicket}`
      );
      usageWsRef.current = ws;
      ws.onopen = () => {
        usageWsRetryRef.current = 0;
      };
      ws.onclose = () => {
        if (isMounted) {
          setTimeout(connect, 2000);
        }
      };
      ws.onerror = () => {};
      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data);
          // Handle filter response: alert/info/Detailed stats
          if (
            msg.event_type === "alert" &&
            msg.data?.level === "info" &&
            msg.data?.message === "Detailed stats" &&
            msg.data?.details?.stats
          ) {
            const stats = msg.data.details.stats;
            setActiveVisitors(stats.totalActive ?? 0);
            setTotalToday(stats.totalToday ?? 0);
            setPagesVisited(stats.pagesVisited ?? {});
            if (Array.isArray(stats.visitorFeed))
              setVisitorFeed(stats.visitorFeed);
            if (Array.isArray(stats.sessions)) setSessions(stats.sessions);
            if (Array.isArray(stats.miniChart)) setMiniChart(stats.miniChart);
          }
          // Handle invalid/expired usageWsTicket
          if (
            msg.event_type === "alert" &&
            msg.data?.level === "warning" &&
            msg.data?.message ===
              "Invalid or expired wsTicket. Connection refused." &&
            usageWsRetryRef.current < 3
          ) {
            usageWsRetryRef.current++;
            const newTicket = await getWsTicket();
            if (newTicket) {
              if (usageWsRef.current) usageWsRef.current.close();
              setUsageWsTicket(newTicket);
            }
            return;
          }
        } catch (e) {
          // ignore
        }
      };
    }

    connect();
    return () => {
      isMounted = false;
      if (ws) ws.close();
    };
  }, [usageWsTicket]);

  // On mount, send dashboard usage pageview event using usageWsRef
  useEffect(() => {
    if (
      usageWsRef.current &&
      usageWsRef.current.readyState === 1 &&
      !pageviewSentRef.current
    ) {
      usageWsRef.current.send(
        JSON.stringify({
          event_type: "track_dashboard_action",
          action: "pageview",
          details: { page: "/dashboard" },
        })
      );
      pageviewSentRef.current = true;
    }
  }, [usageWsTicket, usageWsRef.current && usageWsRef.current.readyState]);

  // Set connection status and dashboard count in layout
  useEffect(() => {
    layoutCtx.setConnectionStatus(wsStatus);
    layoutCtx.setDashboardCount(totalDashboards);
  }, [wsStatus, totalDashboards]);

  // Keep window.dashboardWsRef in sync for navigation control
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.dashboardWsRef = wsRef.current ?? undefined;
    }
  }, [wsRef.current]);

  // Filtering handlers using usageWsRef
  const handleApplyFilter = () => {
    if (usageWsRef.current && usageWsRef.current.readyState === 1) {
      usageWsRef.current.send(
        JSON.stringify({
          event_type: "request_detailed_stats",
          filter: {
            country: filter.country || undefined,
            page: filter.page || undefined,
          },
        })
      );
      usageWsRef.current.send(
        JSON.stringify({
          event_type: "track_dashboard_action",
          action: "filter_applied",
          details: {
            filterType: filter.country ? "country" : "page",
            value: filter.country || filter.page,
          },
        })
      );
    }
  };
  const handleResetFilter = () => {
    setFilter({ country: "", page: "" });
    if (usageWsRef.current && usageWsRef.current.readyState === 1) {
      usageWsRef.current.send(
        JSON.stringify({
          event_type: "request_detailed_stats",
          filter: {},
        })
      );
      usageWsRef.current.send(
        JSON.stringify({
          event_type: "track_dashboard_action",
          action: "filter_applied",
          details: { filterType: "reset", value: "" },
        })
      );
    }
  };

  // Mini chart data
  const chartData = miniChart.map((d: any) => d.count);

  // Responsive layout
  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Move filter bar to the top, single row, icon-only buttons */}
      <div className="w-full flex flex-col items-center">
        <div className="w-full max-w-3xl flex flex-row items-center gap-2 mt-6 mb-0 px-2">
          <Input
            className="w-32 sm:w-40 flex-1"
            placeholder="Country"
            value={filter.country}
            onChange={(e) =>
              setFilter((prev) => ({ ...prev, country: e.target.value }))
            }
          />
          <Input
            className="w-32 sm:w-40 flex-1"
            placeholder="Page"
            value={filter.page}
            onChange={(e) =>
              setFilter((prev) => ({ ...prev, page: e.target.value }))
            }
          />
          <Button
            variant="outline"
            size="icon"
            onClick={handleApplyFilter}
            className="flex-shrink-0"
            aria-label="Apply Filter"
          >
            <Filter className="w-5 h-5" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={handleResetFilter}
            className="flex-shrink-0"
            aria-label="Reset Filter"
          >
            <RefreshCw className="w-5 h-5" />
          </Button>
        </div>
      </div>
      <div className="min-h-screen w-full bg-gradient-to-b from-[#090a1a] to-[#1e293b] text-foreground flex flex-col items-center p-2 md:p-8">
        <div className="w-full max-w-6xl flex flex-col md:flex-row gap-6 mt-8">
          {/* Left: Stats and Feed */}
          <div className="flex-1 flex flex-col gap-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Active Visitors</CardTitle>
                  <div className="text-4xl font-extrabold text-primary">
                    {activeVisitors}
                  </div>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Total Today</CardTitle>
                  <div className="text-4xl font-extrabold text-primary">
                    {totalToday}
                  </div>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center gap-2">
                  <CardTitle>Visit Count</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-col gap-1">
                    {Object.entries(pagesVisited).map(
                      ([page, count]: [any, any]) => (
                        <div
                          key={page}
                          className="flex justify-between items-center text-sm gap-2"
                        >
                          <span
                            className={`px-2 py-1 rounded-full font-semibold text-xs ${
                              PAGE_COLORS[page] || PAGE_COLORS.default
                            } truncate max-w-[120px] overflow-hidden`}
                          >
                            {page}
                          </span>
                          <span className="font-bold">{count}</span>
                        </div>
                      )
                    )}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center gap-2">
                  <CardTitle>Last 10 min</CardTitle>
                </CardHeader>
                <CardContent>
                  {/* Mini chart */}
                  <div className="h-16 flex items-end gap-1">
                    {chartData.length > 1 ? (
                      chartData.map((v: any, i: number) => (
                        <div
                          key={i}
                          className="bg-primary/60"
                          style={{
                            width: 6,
                            height: `${8 + v * 2}px`,
                            borderRadius: 2,
                          }}
                        />
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        No data
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
            {/* Filter Controls */}
            {/* Live Visitor Feed */}
            <Card className="mt-4">
              <CardHeader className="flex flex-row items-center gap-2">
                <List className="w-5 h-5 text-primary" />
                <CardTitle>Live Visitor Feed</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
                  {visitorFeed.length === 0 && (
                    <span className="text-muted-foreground">
                      No recent events.
                    </span>
                  )}
                  {visitorFeed.map((event: any, i: number) => (
                    <VisitorFeedDropdown key={i} event={event} />
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
          {/* Right: Active Sessions */}
          <div className="w-full md:w-96 flex flex-col gap-6">
            <Card>
              <CardHeader className="flex flex-row items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                <CardTitle>Active Sessions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-2 max-h-80 overflow-y-auto">
                  {sessions.length === 0 && (
                    <span className="text-muted-foreground">
                      No active sessions.
                    </span>
                  )}
                  {sessions.map((s: any) => {
                    const { currentPage, duration } =
                      getSessionComputedFields(s);
                    return (
                      <button
                        key={s.sessionId}
                        className="text-left p-2 rounded hover:bg-muted transition flex flex-col gap-1 border border-border"
                        onClick={() => setSessionModal(s)}
                      >
                        <span className="px-2 py-1 rounded-full bg-gray-100/70 text-gray-700 font-semibold text-xs max-w-max">
                          {s.sessionId}
                        </span>
                        <span
                          className={`inline-block px-2 py-1 rounded-full font-semibold text-xs ${
                            PAGE_COLORS[currentPage] || PAGE_COLORS.default
                          } truncate max-w-fit overflow-hidden`}
                          title={currentPage}
                        >
                          {currentPage}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {duration !== null ? `${duration}s` : "-"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
        {/* Session Modal */}
        {sessionModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
            onClick={() => setSessionModal(null)}
          >
            <div
              className="bg-background rounded-xl shadow-xl p-8 max-w-md w-full relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="absolute right-4 top-4 text-muted-foreground hover:text-foreground"
                onClick={() => setSessionModal(null)}
              >
                <X className="w-6 h-6" />
              </button>
              <h2 className="text-2xl font-bold mb-4">Session Journey</h2>
              <div className="flex flex-col gap-2">
                <span className="font-semibold">
                  Session: {sessionModal.sessionId}
                </span>
                {(() => {
                  const sessionData =
                    sessions.find(
                      (s) => s.sessionId === sessionModal.sessionId
                    ) || sessionModal;
                  const { currentPage, duration } =
                    getSessionComputedFields(sessionData);
                  return (
                    <>
                      <span>
                        Current Page: <b>{currentPage}</b>
                      </span>
                      <span>
                        Duration: {duration !== null ? `${duration}s` : "-"}
                      </span>
                    </>
                  );
                })()}
                <div className="mt-2">
                  <span className="font-semibold">Journey:</span>
                  <div className="flex flex-col gap-2 mt-1 border-l-2 border-primary pl-4 relative max-h-60 overflow-y-auto">
                    {(sessionJourneys[sessionModal.sessionId] || []).map(
                      (step: any, i: number, arr: any[]) => (
                        <div
                          key={i}
                          className="flex items-center gap-2 relative"
                        >
                          <span className="w-3 h-3 bg-primary rounded-full absolute -left-5 top-1.5 border-2 border-background" />
                          <span
                            className={`px-2 py-1 rounded-full font-semibold text-xs ${
                              PAGE_COLORS[step.page] || PAGE_COLORS.default
                            } truncate max-w-[120px] overflow-hidden`}
                          >
                            {step.page}
                          </span>
                          {step.timestamp && (
                            <span className="text-xs text-muted-foreground ml-2">
                              {new Date(step.timestamp).toLocaleString()}
                            </span>
                          )}
                          {i < arr.length - 1 && (
                            <span className="ml-2 text-primary">→</span>
                          )}
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* Extra bottom padding for mobile to prevent content being hidden under the bottom bar */}
        <div className="h-20 sm:h-0" />
      </div>
    </div>
  );
}

function VisitorFeedDropdown({ event }: { event: any }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-border pb-2 last:border-b-0">
      <button
        className="w-full flex flex-col md:flex-row md:items-center text-left focus:outline-none"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {/* Responsive layout: mobile = stacked, desktop = row */}
        <div className="w-full flex flex-col md:flex-row md:items-center md:justify-between gap-1 md:gap-0">
          {/* Left group */}
          <div className="flex flex-row items-center gap-2">
            <span className="flex items-center">
              <span
                className={`transition-transform duration-200 inline-block ${
                  open ? "rotate-90" : "rotate-0"
                }`}
                style={{ display: "inline-block" }}
                aria-hidden="true"
              >
                ▶
              </span>
            </span>
            <span className="px-2 py-1 rounded-full bg-gray-100/70 text-gray-700 font-semibold text-xs">
              {event.sessionId}
            </span>
            <span
              className={`px-2 py-1 rounded-full font-semibold text-xs ${
                EVENT_TYPE_COLORS[event.type] || EVENT_TYPE_COLORS.default
              } w-max`}
            >
              {event.type}
            </span>
          </div>
          {/* Path chip row (mobile only) */}
          <div className="flex flex-row md:hidden">
            <span
              className={`px-2 py-1 rounded-full font-semibold text-xs ${
                PAGE_COLORS[event.page] || PAGE_COLORS.default
              } w-auto truncate`}
              style={{ maxWidth: "100%" }}
            >
              {event.page}
            </span>
          </div>
          {/* Right group: country, time, device */}
          <div className="flex flex-row gap-2 items-center md:ml-auto md:flex-nowrap md:items-center">
            {/* Path chip (desktop only) */}
            <span
              className={`hidden md:inline-block px-2 py-1 rounded-full font-semibold text-xs ${
                PAGE_COLORS[event.page] || PAGE_COLORS.default
              } w-auto md:max-w-[120px] truncate md:mx-4`}
              style={{ maxWidth: "100%" }}
            >
              {event.page}
            </span>
            <span className="text-xs text-muted-foreground text-right min-w-[40px]">
              {event.country}
            </span>
            <span className="text-xs text-muted-foreground text-right min-w-[60px]">
              {formatTimeAgo(event.timestamp)}
            </span>
            {event.metadata && (
              <span className="text-xs text-muted-foreground">
                {event.metadata.device}
              </span>
            )}
          </div>
        </div>
      </button>
      {open && (
        <div
          className="mt-2 p-2 bg-muted rounded text-xs overflow-x-auto"
          style={{ fontFamily: "monospace", maxWidth: "100%" }}
        >
          <pre
            className="whitespace-pre overflow-x-auto"
            style={{ minWidth: 0 }}
          >
            {JSON.stringify(event, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
