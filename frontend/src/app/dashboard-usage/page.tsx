"use client";
import { useEffect, useRef, useState, useCallback, useContext } from "react";
import { getWsTicket } from "@/lib/analytics";
import { BASE_WS_URL } from "@/lib/api";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { LayoutContext } from "@/app/layout";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";

const ACTION_TYPE_COLORS: Record<string, string> = {
  pageview: "bg-blue-200 text-blue-800",
  filter_applied: "bg-green-200 text-green-800",
  click: "bg-purple-200 text-purple-800",
  login: "bg-yellow-200 text-yellow-800",
  logout: "bg-red-200 text-red-800",
  // Add more as needed
  default: "bg-gray-200 text-gray-800",
};

export default function DashboardUsagePage() {
  // Local state for dashboard usage data
  const [wsTicket, setWsTicket] = useState<string | null>(null);
  const [wsStatus, setWsStatus] = useState<string>("Connecting");
  const wsRef = useRef<WebSocket | null>(null);
  const wsRetryRef = useRef(0);
  const [usageStats, setUsageStats] = useState<any>(null);
  const [recentActions, setRecentActions] = useState<any[]>([]);
  const [filter, setFilter] = useState<{ country: string; page: string }>({
    country: "",
    page: "",
  });

  const layoutCtx = useContext(LayoutContext);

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

  // Track if initial dashboard stats request has been sent
  const dashboardStatsRequestedRef = useRef(false);

  // Refactor WebSocket connection logic
  useEffect(() => {
    if (!wsTicket) return;
    let ws: WebSocket | null = null;
    let isMounted = true;

    function connect() {
      ws = new window.WebSocket(
        `${BASE_WS_URL}/ws/dashboard-usage?wsTicket=${wsTicket}`
      );
      wsRef.current = ws;
      ws.onopen = () => {
        setWsStatus("Connected");
        wsRetryRef.current = 0;
        dashboardStatsRequestedRef.current = false; // Reset on each open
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
          // Handle dashboard stats and detailed stats
          if (
            msg.event_type === "alert" &&
            msg.data?.level === "info" &&
            (msg.data?.message === "Dashboard stats" ||
              msg.data?.message === "Detailed stats") &&
            msg.data?.details?.stats
          ) {
            setUsageStats(msg.data.details.stats ?? null);
            setRecentActions(msg.data.details.stats?.recentActions ?? []);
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
  }, [wsTicket]);

  // useEffect to send initial dashboard stats request only when ws is open
  useEffect(() => {
    if (
      wsRef.current &&
      wsRef.current.readyState === 1 &&
      !dashboardStatsRequestedRef.current
    ) {
      wsRef.current.send(
        JSON.stringify({ event_type: "request_dashboard_stats" })
      );
      dashboardStatsRequestedRef.current = true;
    }
  }, [wsStatus, wsRef.current]);

  const pathname = usePathname();
  // Close WebSocket connection when navigating away from /dashboard-usage
  useEffect(() => {
    if (pathname !== "/dashboard-usage") {
      if (wsRef.current) wsRef.current.close();
    }
    // Also clean up on unmount
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, [pathname]);

  // Set connection status in layout
  useEffect(() => {
    layoutCtx.setConnectionStatus(wsStatus);
  }, [wsStatus]);

  // Keep window.dashboardUsageWsRef in sync for navigation control
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.dashboardUsageWsRef = wsRef.current ?? undefined;
    }
  }, [wsRef.current]);

  // Filtering handlers
  const handleApplyFilter = () => {
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(
        JSON.stringify({
          event_type: "request_detailed_stats",
          filter: {
            country: filter.country || undefined,
            page: filter.page || undefined,
          },
        })
      );
      wsRef.current.send(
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
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(
        JSON.stringify({
          event_type: "request_detailed_stats",
          filter: {},
        })
      );
      wsRef.current.send(
        JSON.stringify({
          event_type: "track_dashboard_action",
          action: "filter_applied",
          details: { filterType: "reset", value: "" },
        })
      );
    }
  };

  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  return (
    <div className="relative min-h-screen flex flex-col items-center bg-gradient-to-b from-[#090a1a] to-[#1e293b] text-foreground p-2 md:p-8">
      <div className="w-full max-w-4xl flex flex-col gap-6 mt-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Total Actions</CardTitle>
              <div className="text-5xl font-extrabold text-primary">
                {usageStats ? usageStats.totalActions : 0}
              </div>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Actions by Type</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2 items-center">
                {usageStats && usageStats.actionsByType ? (
                  Object.entries(usageStats.actionsByType).map(
                    ([type, count]) => (
                      <span
                        key={type}
                        className={`flex items-center gap-2 px-3 py-1 rounded-full font-semibold text-sm shadow-sm ${
                          ACTION_TYPE_COLORS[type] || ACTION_TYPE_COLORS.default
                        } w-max`}
                      >
                        {type}
                        <span className="ml-2 bg-background/80 text-foreground rounded px-2 py-0.5 font-bold">
                          {count as any}
                        </span>
                      </span>
                    )
                  )
                ) : (
                  <span className="text-muted-foreground">No data</span>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
        <Card className="w-full mb-8">
          <CardHeader>
            <CardTitle>Recent Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-3">
              {recentActions.length > 0 ? (
                recentActions.map((action: any, i: number) => {
                  const color =
                    ACTION_TYPE_COLORS[action.action] ||
                    ACTION_TYPE_COLORS.default;
                  const isOpen = expanded[i];
                  return (
                    <div
                      key={i}
                      className="border rounded-lg shadow bg-card flex flex-col"
                    >
                      <button
                        className="flex items-center gap-2 px-4 py-2 w-full text-left focus:outline-none"
                        onClick={() =>
                          setExpanded((prev) => ({ ...prev, [i]: !prev[i] }))
                        }
                      >
                        {isOpen ? (
                          <ChevronDown className="w-5 h-5 mr-2" />
                        ) : (
                          <ChevronRight className="w-5 h-5 mr-2" />
                        )}
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-semibold ${color} truncate max-w-[120px] overflow-hidden`}
                        >
                          {action.action}
                        </span>
                        <span className="ml-4 text-xs text-muted-foreground">
                          {new Date(action.timestamp).toLocaleString()}
                        </span>
                      </button>
                      {isOpen && (
                        <div className="px-6 pb-4 text-sm">
                          <pre className="bg-muted rounded p-2 overflow-x-auto">
                            {JSON.stringify(action.details, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="text-muted-foreground">No recent actions</div>
              )}
            </div>
          </CardContent>
        </Card>
        {/* Extra bottom padding for mobile to prevent content being hidden under the bottom bar */}
        <div className="h-20 sm:h-0" />
      </div>
    </div>
  );
}
