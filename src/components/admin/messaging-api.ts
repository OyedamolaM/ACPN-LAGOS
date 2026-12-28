"use client";

export async function messagingApi(path: string, body?: unknown, method?: "POST" | "PUT" | "PATCH") {
  const response = await fetch(`/api/admin/messaging${path}`, body instanceof FormData
    ? { method: method ?? "POST", body }
    : body !== undefined ? { method: method ?? "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : { cache: "no-store" });
  const data = await response.json().catch(() => ({ error: "Unexpected server response. Please retry." }));
  if (!response.ok) throw new Error(data.error || "Messaging request failed.");
  return data;
}
