import { buildUrl, loadStoredAuth } from "./api.js";

// Fetch-based SSE subscription (EventSource cannot send the Authorization header).
// Parses `event:`/`data:` line pairs and invokes onEvent(eventName, data).
// Returns an unsubscribe function backed by AbortController.
export function subscribeOrderEvents(onEvent) {
  const controller = new AbortController();
  const token = loadStoredAuth()?.token;

  (async () => {
    try {
      const response = await fetch(buildUrl("/api/student/notifications/stream"), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let eventName = null;

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:") && eventName) {
            onEvent(eventName, line.slice(5).trim());
            eventName = null;
          } else if (line === "") {
            eventName = null;
          }
        }
      }
    } catch {
      // Aborted (unmount/logout) or stream ended: nothing to surface to the user.
    }
  })();

  return () => controller.abort();
}
