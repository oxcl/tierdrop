"use client";

export async function api<T = any>(path: string, method = "GET", body?: unknown, retry = true, ms = body instanceof Blob ? 60_000 : 30_000): Promise<T> {
  const blob = body instanceof Blob;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method, signal: AbortSignal.timeout(ms),
      headers: blob ? { "content-type": body.type } : body !== undefined ? { "content-type": "application/json" } : {},
      body: blob ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("You're offline. Check your connection and try again.");
  }
  if (res.status === 401 && retry) {
    await api("/session", "POST", {}, false);
    return api(path, method, body, false, ms);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Something broke. Try again.");
  if (data === null) throw new Error("That didn't arrive in one piece. Try again.");
  return data;
}
