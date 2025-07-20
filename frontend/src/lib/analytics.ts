import { apiFetch, API_ROOT } from "./api";
import { getCookie, getCountry, getBrowserInfo, getReferrer } from "./utils";

// Send analytics event
export async function sendAnalyticsEvent({
  type,
  page,
  metadata = {},
}: {
  type: "pageview" | "click";
  page: string;
  metadata?: Record<string, any>;
}) {
  const sessionId = getCookie("sessionId");
  if (!sessionId) {
    console.log("No sessionId cookie, not sending analytics event");
    return;
  }
  const country = await getCountry();
  const timestamp = new Date().toISOString();
  let eventMetadata: Record<string, any> = { ...metadata };
  if (type === "pageview") {
    eventMetadata.referrer = getReferrer();
    eventMetadata.browser = getBrowserInfo();
  }
  await apiFetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type,
      page,
      sessionId,
      timestamp,
      country,
      metadata: eventMetadata,
    }),
  });
}

// Send heartbeat
export async function sendHeartbeat() {
  const sessionId = getCookie("sessionId");
  if (!sessionId) return;
  await apiFetch("/api/heartbeat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
}

// Generate a WebSocket ticket for admin dashboard
export async function getWsTicket(): Promise<string | null> {
  async function tryGenWsTicket(): Promise<{ ok: boolean; data: any }> {
    const res = await apiFetch("/api/auth/gen-ws-ticket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    let data = null;
    try {
      data = await res.json();
    } catch {}
    return { ok: res.ok, data };
  }

  let { ok, data } = await tryGenWsTicket();
  if (!ok) {
    // Try refresh
    await apiFetch("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    // Retry gen-ws-ticket
    ({ ok, data } = await tryGenWsTicket());
    if (!ok) return null;
  }
  if (
    data &&
    data.title === "OK" &&
    data.message === "WS ticket generated" &&
    typeof data.wsTicket === "string"
  ) {
    return data.wsTicket;
  }
  return null;
}
