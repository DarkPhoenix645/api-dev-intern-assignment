"use client";
import React, { useEffect, useRef, useState, useCallback } from "react";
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
  Link2,
  Activity,
  AlertTriangle,
  CheckCircle,
  Loader2,
} from "lucide-react";

// Helper for formatting time
function formatTimeAgo(dateStr: any) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = Math.floor((Number(now) - Number(date)) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

const WS_URL =
  typeof window !== "undefined"
    ? process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8080/ws/analytics"
    : "";

export default function DashboardPage() {
  // WebSocket state
  const wsRef = useRef<WebSocket | null>(null);
  const [wsStatus, setWsStatus] = useState<string>("Connecting"); // Connected, Reconnecting, Disconnected
  const [dashboards, setDashboards] = useState<number>(1);
  const [activeVisitors, setActiveVisitors] = useState<number>(0);
  const [totalToday, setTotalToday] = useState<number>(0);
  const [pagesVisited, setPagesVisited] = useState<any>({});
  const [visitorFeed, setVisitorFeed] = useState<any[]>([]); // newest first
  const [sessions, setSessions] = useState<any[]>([]); // [{sessionId, currentPage, journey, duration}]
  const [miniChart, setMiniChart] = useState<any[]>([]); // [{timestamp, count}]
  const [filter, setFilter] = useState<{ country: string; page: string }>({
    country: "",
    page: "",
  });
  const [sessionModal, setSessionModal] = useState<any>(null); // sessionId
  const [resetKey, setResetKey] = useState<number>(0); // for resetting stats

  // Sticky dashboards count
  useEffect(() => {
    const el = document.getElementById("dashboards-sticky");
    if (el) el.style.position = "sticky";
  }, []);

  // WebSocket connection and handlers
  const connectWS = useCallback(() => {
    setWsStatus("Connecting");
    const ws = new window.WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsStatus("Connected");
    };
    ws.onclose = () => {
      setWsStatus("Reconnecting");
      setTimeout(connectWS, 2000);
    };
    ws.onerror = () => {
      setWsStatus("Disconnected");
    };
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        switch (msg.event_type || msg.type) {
          case "user_connected":
            setDashboards(msg.data.totalDashboards);
            break;
          case "user_disconnected":
            setDashboards(msg.data.totalDashboards);
            break;
          case "visitor_update":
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
              return newChart.filter((d) => now - d.timestamp < 10 * 60 * 1000);
            });
            break;
          case "session_activity":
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
            break;
          case "alert":
            toast[
              msg.data.level === "warning"
                ? "warning"
                : msg.data.level === "milestone"
                ? "info"
                : "success"
            ](msg.data.message);
            break;
          default:
            break;
        }
      } catch (e) {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    connectWS();
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, [resetKey]);

  // Send filter to server
  const sendFilter = () => {
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(
        JSON.stringify({
          type: "request_detailed_stats",
          filter: {
            country: filter.country || undefined,
            page: filter.page || undefined,
          },
        })
      );
      wsRef.current.send(
        JSON.stringify({
          type: "track_dashboard_action",
          action: "filter_applied",
          details: {
            filterType: filter.country ? "country" : "page",
            value: filter.country || filter.page,
          },
        })
      );
    }
  };

  // Clear/reset stats
  const handleReset = () => {
    setActiveVisitors(0);
    setTotalToday(0);
    setPagesVisited({});
    setVisitorFeed([]);
    setSessions([]);
    setMiniChart([]);
    setFilter({ country: "", page: "" });
    setResetKey((k) => k + 1);
  };

  // Mini chart data
  const chartData = miniChart.map((d) => d.count);

  // Responsive layout
  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#090a1a] to-[#1e293b] text-foreground flex flex-col items-center p-2 md:p-8">
      {/* Sticky Dashboards Count */}
      <div
        id="dashboards-sticky"
        className="fixed top-4 right-4 z-50 flex items-center gap-2 bg-background/80 px-4 py-2 rounded-full shadow-lg border border-border"
      >
        <Activity className="w-5 h-5 text-primary" />
        <span className="font-semibold">Dashboards:</span>
        <span className="text-lg font-bold">{dashboards}</span>
        <span
          className={`ml-4 px-2 py-1 rounded text-xs font-semibold ${
            wsStatus === "Connected"
              ? "bg-green-200 text-green-800"
              : wsStatus === "Reconnecting"
              ? "bg-yellow-200 text-yellow-800"
              : "bg-red-200 text-red-800"
          }`}
        >
          {wsStatus}
        </span>
      </div>
      <Toaster richColors position="top-center" />
      <div className="w-full max-w-6xl flex flex-col md:flex-row gap-6 mt-20">
        {/* Left: Stats and Feed */}
        <div className="flex-1 flex flex-col gap-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                <CardTitle>Active Visitors</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{activeVisitors}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center gap-2">
                <BarChart2 className="w-5 h-5 text-primary" />
                <CardTitle>Total Today</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{totalToday}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center gap-2">
                <Globe className="w-5 h-5 text-primary" />
                <CardTitle>Pages Visited</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-1">
                  {Object.entries(pagesVisited).map(
                    ([page, count]: [any, any]) => (
                      <div key={page} className="flex justify-between text-sm">
                        <span>{page}</span>
                        <span className="font-semibold">{count}</span>
                      </div>
                    )
                  )}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center gap-2">
                <BarChart2 className="w-5 h-5 text-primary" />
                <CardTitle>Last 10 min</CardTitle>
              </CardHeader>
              <CardContent>
                {/* Mini chart */}
                <div className="h-16 flex items-end gap-1">
                  {chartData.length > 1 ? (
                    chartData.map((v, i) => (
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
          <div className="flex flex-wrap gap-2 items-center mt-2">
            <Input
              className="w-40"
              placeholder="Filter by country"
              value={filter.country}
              onChange={(e) =>
                setFilter((f) => ({ ...f, country: e.target.value }))
              }
            />
            <Input
              className="w-40"
              placeholder="Filter by page"
              value={filter.page}
              onChange={(e) =>
                setFilter((f) => ({ ...f, page: e.target.value }))
              }
            />
            <Button
              variant="outline"
              onClick={sendFilter}
              className="flex gap-2 items-center"
            >
              <Filter className="w-4 h-4" />
              Apply Filter
            </Button>
            <Button
              variant="ghost"
              onClick={handleReset}
              className="flex gap-2 items-center"
            >
              <RefreshCw className="w-4 h-4" />
              Reset
            </Button>
          </div>
          {/* Live Visitor Feed */}
          <Card className="mt-4">
            <CardHeader className="flex flex-row items-center gap-2">
              <Link2 className="w-5 h-5 text-primary" />
              <CardTitle>Live Visitor Feed</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
                {visitorFeed.length === 0 && (
                  <span className="text-muted-foreground">
                    No recent events.
                  </span>
                )}
                {visitorFeed.map((event, i) => (
                  <div
                    key={i}
                    className="flex flex-col md:flex-row md:items-center gap-1 md:gap-4 border-b border-border pb-2 last:border-b-0"
                  >
                    <span className="font-semibold">{event.sessionId}</span>
                    <span className="text-xs text-muted-foreground">
                      {event.type} on <b>{event.page}</b>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {event.country}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatTimeAgo(event.timestamp)}
                    </span>
                    {event.metadata && (
                      <span className="text-xs text-muted-foreground">
                        {event.metadata.device}{" "}
                        {event.metadata.referrer &&
                          `from ${event.metadata.referrer}`}
                      </span>
                    )}
                  </div>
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
                {sessions.map((s) => (
                  <button
                    key={s.sessionId}
                    className="text-left p-2 rounded hover:bg-muted transition flex flex-col gap-1 border border-border"
                    onClick={() => setSessionModal(s)}
                  >
                    <span className="font-semibold">{s.sessionId}</span>
                    <span className="text-xs text-muted-foreground">
                      {s.currentPage}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {s.duration}s
                    </span>
                  </button>
                ))}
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
              <span>
                Current Page: <b>{sessionModal.currentPage}</b>
              </span>
              <span>Duration: {sessionModal.duration}s</span>
              <div className="mt-2">
                <span className="font-semibold">Journey:</span>
                <div className="flex flex-wrap gap-2 mt-1">
                  {sessionModal.journey.map((page: any, i: number) => (
                    <span
                      key={i}
                      className="px-2 py-1 bg-muted rounded text-sm"
                    >
                      {page}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
