"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

// Page views only: no custom events, and nothing from a case (dispute, names,
// arguments, verdict) is ever passed here. The app keeps no case data in the
// URL, but the query string and hash are dropped anyway so a future link
// parameter can't leak into analytics.
export function redactAnalyticsUrl(event: BeforeSendEvent): BeforeSendEvent {
  const url = new URL(event.url);
  url.search = "";
  url.hash = "";
  return { ...event, url: url.toString() };
}

export default function SiteAnalytics() {
  return <Analytics beforeSend={redactAnalyticsUrl} />;
}
